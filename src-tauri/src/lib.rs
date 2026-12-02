pub mod association;
pub mod commands;
pub mod error;
pub mod fs;
pub mod links;
pub mod open_docs;
pub mod portable;
pub mod scope;
pub mod settings;
pub mod state;
pub mod watcher;
pub mod windows;

use state::AppState;
use tauri::{AppHandle, DragDropEvent, Emitter, Manager, WindowEvent};
use watcher::DocWatcher;

fn open_files(app: &AppHandle, argv: &[String], cwd: &std::path::Path) {
    let files = windows::files_from_args(argv, cwd);
    if files.is_empty() {
        let _ = windows::open_doc_window(app, None);
    }
    for file in files {
        let _ = windows::open_doc_window(app, Some(&file));
    }
}

fn on_window_event(window: &tauri::Window, event: &WindowEvent) {
    let state = window.state::<AppState>();
    match event {
        WindowEvent::DragDrop(DragDropEvent::Drop { paths, .. }) => {
            let files: Vec<String> = paths
                .iter()
                .filter(|p| links::is_markdown(p))
                .map(|p| {
                    state.scope.allow(p);
                    p.to_string_lossy().into_owned()
                })
                .collect();
            if !files.is_empty() {
                let _ = window.emit_to(window.label(), "open-files", files);
            }
        }
        WindowEvent::Destroyed => {
            state.watcher.unwatch_window(window.label());
            state.open_docs.release_window(window.label());
        }
        _ => {}
    }
}

pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, argv, cwd| {
            open_files(app, &argv, std::path::Path::new(&cwd));
        }))
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .setup(|app| {
            let location = portable::current();
            let handle = app.handle().clone();
            let watcher = DocWatcher::new(move |changes| {
                for (window, event) in changes {
                    let _ = handle.emit_to(window.as_str(), "doc-changed", event);
                }
            });
            app.manage(AppState {
                scope: scope::AccessScope::default(),
                open_docs: open_docs::OpenDocs::default(),
                settings: std::sync::Mutex::new(settings::load(&location.settings_file())),
                location,
                watcher,
            });
            let argv: Vec<String> = std::env::args().collect();
            let cwd = std::env::current_dir().unwrap_or_default();
            open_files(app.handle(), &argv, &cwd);
            Ok(())
        })
        .on_window_event(on_window_event)
        .invoke_handler(tauri::generate_handler![
            commands::pick_open,
            commands::pick_save,
            commands::open_document,
            commands::save_document,
            commands::save_image,
            commands::read_image,
            commands::open_window,
            commands::open_link,
            commands::get_settings,
            commands::set_settings,
            commands::data_location,
            commands::association_status,
            commands::association_register,
            commands::association_unregister,
        ])
        .run(tauri::generate_context!())
        .expect("mditor failed to start");
}
