//! IPC commands. Every path coming from the webview is checked against the access scope.

use crate::association::{self, AssociationStatus};
use crate::error::{AppError, AppResult};
use crate::fs::document::{check_unchanged, read_document, write_document, DocPayload, TextFormat};
use crate::links::{is_valid_stamp, resolve_markdown_link, unique_image_name, IMAGE_EXTENSIONS};
use crate::portable::DataLocation;
use crate::settings::{self, Settings};
use crate::state::AppState;
use crate::windows::open_doc_window;
use base64::Engine;
use std::path::{Path, PathBuf};
use tauri::{AppHandle, Emitter, Manager, State, WebviewWindow};
use tauri_plugin_dialog::DialogExt;

const MAX_IMAGE_BYTES: usize = 32 * 1024 * 1024;

pub fn focus_window(app: &AppHandle, label: &str) {
    if let Some(w) = app.get_webview_window(label) {
        let _ = w.unminimize();
        let _ = w.set_focus();
    }
}

fn allow_assets_in(app: &AppHandle, doc: &Path) {
    if let Some(dir) = doc.parent() {
        let _ = app.asset_protocol_scope().allow_directory(dir, true);
    }
}

/// Folder the dialogs fall back to: the one holding the exe, since the
/// portable exe usually sits next to the documents it edits.
fn exe_dir() -> Option<PathBuf> {
    std::env::current_exe().ok()?.parent().map(Path::to_path_buf)
}

/// Save dialogs start in the open document's folder, otherwise in `fallback`.
fn save_start_dir(document: Option<&Path>, fallback: Option<PathBuf>) -> Option<PathBuf> {
    document
        .and_then(Path::parent)
        .filter(|dir| !dir.as_os_str().is_empty())
        .map(Path::to_path_buf)
        .or(fallback)
}

fn file_dialog(app: &AppHandle, start: Option<PathBuf>) -> tauri_plugin_dialog::FileDialogBuilder<tauri::Wry> {
    let dialog = app.dialog().file();
    match start {
        Some(dir) => dialog.set_directory(dir),
        None => dialog,
    }
}

#[tauri::command]
pub async fn pick_open(app: AppHandle, state: State<'_, AppState>) -> AppResult<Option<String>> {
    let picked = file_dialog(&app, exe_dir()).add_filter("Markdown", &["md", "markdown", "mdown", "mkd"]).blocking_pick_file();
    Ok(picked.and_then(|f| f.into_path().ok()).map(|p| {
        state.scope.allow(&p);
        p.to_string_lossy().into_owned()
    }))
}

#[tauri::command]
pub async fn pick_save(
    app: AppHandle,
    state: State<'_, AppState>,
    suggested: String,
    current: Option<String>,
) -> AppResult<Option<String>> {
    // Only a document this app already opened may steer the dialog.
    let document = current.and_then(|p| state.scope.check(&p).ok());
    let picked = file_dialog(&app, save_start_dir(document.as_deref(), exe_dir()))
        .add_filter("Markdown", &["md"])
        .set_file_name(suggested)
        .blocking_save_file();
    Ok(picked.and_then(|f| f.into_path().ok()).map(|p| {
        state.scope.allow(&p);
        p.to_string_lossy().into_owned()
    }))
}

#[tauri::command]
pub fn open_document(app: AppHandle, window: WebviewWindow, state: State<'_, AppState>, path: String) -> AppResult<DocPayload> {
    let path = state.scope.check(&path)?;
    if let Some(owner) = state.open_docs.owner_other_than(&path, window.label()) {
        focus_window(&app, &owner);
        return Err(AppError::AlreadyOpen);
    }
    let doc = read_document(&path)?;
    state.open_docs.claim(window.label(), &path);
    allow_assets_in(&app, &path);
    state.watcher.watch(window.label(), &path, Some(doc.hash.clone()));
    Ok(doc)
}

#[tauri::command]
pub fn save_document(
    app: AppHandle,
    window: WebviewWindow,
    state: State<'_, AppState>,
    path: String,
    text: String,
    format: TextFormat,
    expected_hash: Option<String>,
) -> AppResult<String> {
    let path = state.scope.check(&path)?;
    if state.open_docs.owner_other_than(&path, window.label()).is_some() {
        return Err(AppError::AlreadyOpen);
    }
    check_unchanged(&path, expected_hash.as_deref())?;
    let hash = write_document(&path, &text, &format)?;
    state.open_docs.claim(window.label(), &path);
    allow_assets_in(&app, &path);
    state.watcher.watch(window.label(), &path, Some(hash.clone()));
    Ok(hash)
}

#[tauri::command]
pub fn save_image(state: State<'_, AppState>, doc_path: String, data: String, ext: String, stamp: String) -> AppResult<String> {
    let doc = state.scope.check(&doc_path)?;
    let ext = ext.to_ascii_lowercase();
    if !IMAGE_EXTENSIONS.contains(&ext.as_str()) || !is_valid_stamp(&stamp) {
        return Err(AppError::Invalid("지원하지 않는 이미지 형식입니다".into()));
    }
    let bytes = base64::engine::general_purpose::STANDARD
        .decode(data.as_bytes())
        .map_err(|_| AppError::Invalid("이미지 데이터가 손상되었습니다".into()))?;
    if bytes.len() > MAX_IMAGE_BYTES {
        return Err(AppError::Invalid("이미지가 너무 큽니다 (32MB 초과)".into()));
    }
    let dir = doc.parent().ok_or(AppError::NotAllowed)?.join("assets");
    std::fs::create_dir_all(&dir)?;
    let stem = doc.file_stem().map(|s| s.to_string_lossy().into_owned()).unwrap_or_else(|| "image".into());
    let name = unique_image_name(&dir, &stem, &stamp, &ext);
    crate::fs::atomic_write::write_atomic(&dir.join(&name), &bytes)?;
    Ok(format!("assets/{name}"))
}

fn mime_for(ext: &str) -> &'static str {
    match ext {
        "png" => "image/png",
        "jpg" | "jpeg" => "image/jpeg",
        "gif" => "image/gif",
        "webp" => "image/webp",
        "bmp" => "image/bmp",
        _ => "application/octet-stream",
    }
}

/// Lower-cases a path on Windows so containment checks ignore case.
fn containment_key(path: &Path) -> PathBuf {
    let norm = crate::scope::normalize(path);
    if cfg!(windows) {
        PathBuf::from(norm.to_string_lossy().to_lowercase())
    } else {
        norm
    }
}

/// True when `image` resolves to a location inside `dir` (no `..` escape).
fn within_dir(dir: &Path, image: &Path) -> bool {
    containment_key(image).starts_with(containment_key(dir))
}

/// Reads a raster image that lives inside the document's own directory and
/// returns it as a `data:` URI. Used to inline images when copying to the
/// clipboard. The document must be in scope; the image must stay within the
/// document's folder (no `..` escape, no absolute path elsewhere), be a raster
/// type (SVG and anything else are refused), and be within the size cap — so a
/// malicious document cannot copy arbitrary files off disk.
#[tauri::command]
pub fn read_image(state: State<'_, AppState>, doc_path: String, image_path: String) -> AppResult<String> {
    let doc = state.scope.check(&doc_path)?;
    let dir = doc.parent().ok_or(AppError::NotAllowed)?;
    let image = crate::scope::normalize(Path::new(&image_path));
    if !within_dir(dir, &image) {
        return Err(AppError::NotAllowed);
    }
    let ext = image.extension().and_then(|e| e.to_str()).unwrap_or("").to_ascii_lowercase();
    if !IMAGE_EXTENSIONS.contains(&ext.as_str()) {
        return Err(AppError::Invalid("이미지 형식이 아닙니다".into()));
    }
    let meta = std::fs::metadata(&image)?;
    if meta.len() as usize > MAX_IMAGE_BYTES {
        return Err(AppError::Invalid("이미지가 너무 큽니다 (32MB 초과)".into()));
    }
    let bytes = std::fs::read(&image)?;
    let b64 = base64::engine::general_purpose::STANDARD.encode(&bytes);
    Ok(format!("data:{};base64,{}", mime_for(&ext), b64))
}

#[tauri::command]
pub fn open_window(app: AppHandle, state: State<'_, AppState>, path: Option<String>) -> AppResult<()> {
    let checked: Option<PathBuf> = path.map(|p| state.scope.check(&p)).transpose()?;
    open_doc_window(&app, checked.as_deref()).map_err(|e| AppError::Invalid(e.to_string()))
}

#[tauri::command]
pub fn open_link(app: AppHandle, state: State<'_, AppState>, base: String, href: String) -> AppResult<()> {
    let base = state.scope.check(&base)?;
    let target = resolve_markdown_link(&base, &href)?;
    if !target.is_file() {
        return Err(AppError::NotFound);
    }
    open_doc_window(&app, Some(&target)).map_err(|e| AppError::Invalid(e.to_string()))
}

#[tauri::command]
pub fn get_settings(state: State<'_, AppState>) -> Settings {
    state.settings.lock().expect("settings").clone()
}

#[tauri::command]
pub fn set_settings(app: AppHandle, state: State<'_, AppState>, settings: Settings) -> AppResult<()> {
    settings::save(&state.location.settings_file(), &settings)?;
    *state.settings.lock().expect("settings") = settings.clone();
    let _ = app.emit("settings-changed", settings);
    Ok(())
}

#[tauri::command]
pub fn data_location(state: State<'_, AppState>) -> DataLocation {
    state.location.clone()
}

fn exe_path() -> AppResult<String> {
    Ok(std::env::current_exe()?.to_string_lossy().into_owned())
}

#[tauri::command]
pub fn association_status() -> AppResult<AssociationStatus> {
    Ok(association::status(&exe_path()?))
}

#[tauri::command]
pub fn association_register(app: AppHandle) -> AppResult<()> {
    association::register(&exe_path()?)?;
    use tauri_plugin_opener::OpenerExt;
    let _ = app.opener().open_url("ms-settings:defaultapps", None::<&str>);
    Ok(())
}

#[tauri::command]
pub fn association_unregister() -> AppResult<()> {
    Ok(association::unregister()?)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn dialogs_fall_back_to_the_exe_folder() {
        let exe = std::env::current_exe().unwrap();
        assert_eq!(exe_dir().as_deref(), exe.parent());
    }

    #[test]
    fn save_starts_in_the_document_folder() {
        let fallback = Some(PathBuf::from("C:/tools"));
        let doc = PathBuf::from("D:/notes/plan.md");
        assert_eq!(save_start_dir(Some(&doc), fallback.clone()), Some(PathBuf::from("D:/notes")));
        assert_eq!(save_start_dir(None, fallback.clone()), fallback);
        assert_eq!(save_start_dir(Some(Path::new("plan.md")), fallback.clone()), fallback);
    }

    #[test]
    fn mime_rejects_non_raster() {
        assert_eq!(mime_for("png"), "image/png");
        assert_eq!(mime_for("jpeg"), "image/jpeg");
        assert_eq!(mime_for("svg"), "application/octet-stream");
    }

    #[test]
    fn within_dir_contains_children_but_not_escapes() {
        let dir = Path::new("C:\\docs\\notes");
        assert!(within_dir(dir, &crate::scope::normalize(Path::new("C:\\docs\\notes\\assets\\p.png"))));
        assert!(within_dir(dir, &crate::scope::normalize(Path::new("C:\\docs\\notes\\p.png"))));
        // `..` escape and siblings/outside are refused.
        assert!(!within_dir(dir, &crate::scope::normalize(Path::new("C:\\docs\\notes\\..\\secret.png"))));
        assert!(!within_dir(dir, &crate::scope::normalize(Path::new("C:\\docs\\other\\p.png"))));
        assert!(!within_dir(dir, &crate::scope::normalize(Path::new("C:\\windows\\win.ini"))));
    }

    #[cfg(windows)]
    #[test]
    fn within_dir_ignores_case_on_windows() {
        let dir = Path::new("C:\\Docs\\Notes");
        assert!(within_dir(dir, &crate::scope::normalize(Path::new("c:\\docs\\notes\\p.png"))));
    }
}
