# mditor — single-file WYSIWYG Markdown editor, no install

**English** · [한국어](README.ko.md)

**A WYSIWYG Markdown editor that runs from one HTML file (or one exe).** Edit like a word processor; it saves as Markdown, and the parts you didn't touch stay byte-for-byte as they were.

**▶ [Try it in your browser](https://bangbup.github.io/mditor/)** · [Download (mditor.html / mditor.exe)](https://github.com/BANGBUP/mditor/releases/latest)

![mditor in action](docs/demo.gif)

### What's different

1. **Paste tables from Confluence and keep them** — line breaks and lists inside cells survive as a Markdown table. Right-click a table to add/delete rows and columns, or to sum, average and count cells.
2. **Paste raw Markdown from an AI chat and get formatting** — Markdown from an AI chat's copy button or from VS Code turns into headings, lists and tables. Want the source kept as-is? Click "Convert to code block" next to the paste.
3. **One HTML file, nothing to install** — all code lives in a single HTML file that opens in Edge or Chrome with a double-click. No server, no CDN: your documents never leave the browser, and the file can be handed over where installing or running an exe isn't allowed.

---

Two builds come from the same code:

- **mditor.exe** — native Windows app (Tauri + WebView2), reads and writes files directly on disk.
- **mditor.html** — a single HTML file with all JS/CSS inlined. Runs in the browser; nothing to install or execute.

The UI follows your browser language (Korean or English); add `?lang=en` or `?lang=ko` to the URL to choose.

## Running

### Native (mditor.exe)

Copy `mditor.exe` anywhere and run it. Drop a `.md` file onto the exe or the window to open it.

- Settings and WebView data live next to the exe (`mditor.settings.json`, `mditor.data\`). If that folder isn't writable, `%APPDATA%\mditor` is used and the status bar says so.
- Uses the WebView2 runtime that ships with Windows 10/11.
- The exe is unsigned, so Windows SmartScreen may warn on first launch → **More info → Run anyway**.

### Browser (mditor.html)

Double-click `mditor.html` to open it in Edge or Chrome, or use the [hosted copy](https://bangbup.github.io/mditor/).

- Open/save: in browsers with the File System Access API (Edge, Chrome) local `.md` files are opened and saved in place. Elsewhere, files are opened via a file picker and saved as downloads.
- Settings are kept in `localStorage`. Pasted images are embedded as base64 so the document stays a single file.
- Native-only features (multiple windows, reading image files from the document folder, `.md` file association, external change watching) are missing or limited in the browser. Editing, HTML copy, find/replace and the symbol palette work the same.

## Shortcuts

| Key | Action |
|---|---|
| Ctrl+N / Ctrl+O | New window / Open |
| Ctrl+S / Ctrl+Shift+S | Save / Save as |
| Ctrl+/ | Toggle WYSIWYG ↔ Markdown source |
| Ctrl+, | Settings |
| Ctrl+F | Find & replace (both views) |
| Ctrl+C | Copy selection (or whole document) as rich HTML |
| Ctrl+Click | Open link (web links in the browser, .md links in a new window) |
| `/` on an empty line | Block menu (heading, table, code, math, …) |

Large documents (about 120 KB and up) are split into virtual pages of about 60 KB at heading boundaries (◀ ▶ at the top, or Ctrl+PageUp/PageDown). A 10 MB document opens in about 1.5 s. Source view always shows the whole document.

## Tables

- **∑ Sum**: drag across cells and press it to write each selected column's result in the cell right below the selection (an existing total row is updated; data is never overwritten). With the caret in an empty cell, it fills that cell from the values above. Choose sum / average / count in settings or from the right-click menu.
- **Right-click menu**: insert rows above/below and columns left/right, delete the selected rows/columns (the header row and the last row/column are kept).
- **Enter inside a cell** inserts a line break, saved as `<br>`; `<br>` in existing files is shown as a real line break.
- Effort units M/H, M/D and M/M (man-hours/days/months) are converted to a common unit when summed (1 day = 8 h, 1 month = 20 days by default — configurable). The **⇄ Convert** button opens a unit converter.

## Clipboard

- **Rich HTML paste** (Confluence, web pages) becomes Markdown, including tables.
- **Raw Markdown paste** (plain text that looks like Markdown, or a `.md` file copied from VS Code) is converted. A "Convert to code block" chip next to the paste turns just that paste back into a Markdown code block; it disappears after a few seconds, and Ctrl+Z undoes the paste.
- **Ctrl+C** puts formatted HTML on the clipboard for Confluence, Word and similar. Images inside the document folder are embedded as base64; files outside it and SVGs are not.

## Development

```powershell
npm install
npm run tauri dev        # native dev run
npm run dev:web          # browser dev run (Vite dev server)
npm test                 # unit tests (Vitest)
cd src-tauri; cargo test # Rust tests
npm run package          # build dist-portable\mditor.exe
npm run web:build        # build dist-web\index.html (single file)
```

Pushing a `v*` tag builds both files into a GitHub release and deploys the web build to GitHub Pages.

Known limitations:
- Files with mixed CRLF/LF line endings are normalized to the majority on save.
- Reference links `[a][ref]` inside an edited paragraph are saved as inline links; untouched paragraphs keep their original text.
- In a document split into pages, replace in the WYSIWYG view applies to the current page only.

## License

[MIT](LICENSE)
