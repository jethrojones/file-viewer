# File Viewer (view CSV, JSONL, JSON, VTT, Log, SRT, and more)

File Viewer lets you open common data, transcript, and text-based files directly in Obsidian with purpose-built views instead of raw plain text.

Use it to view and edit `.csv` files as formatted tables, edit `.json` files with validation and spacing controls, read `.jsonl` and `.ndjson` files as collapsible records you can filter with a jq expression and edit as raw text, inspect `.log` files with filters and highlighting, and read `.vtt` or `.srt` transcript files as searchable timestamped cues.

## Features

- **CSV Parsing** — RFC-compliant parser handling quoted fields, escaped quotes, and mixed line endings
- **Interactive Tables** — Click column headers to sort ascending/descending with smart numeric detection
- **Inline Editing** — Toggle edit mode to modify cells directly in the table. Changes auto-save on blur. Tab/Shift+Tab to navigate between cells, Escape to deselect.
- **CSV Search & Filter** — Real-time search across all columns with match highlighting
- **JSONL Viewer** — Open `.jsonl` and `.ndjson` files as one collapsed line per record (source line number and a short preview) that expands to pretty-printed JSON, with a record and invalid-line count, a jq filter bar (runs real jq 1.8 compiled to WebAssembly), and an Edit button for the raw text
- **JSON Editing** — Edit `.json` files in a monospace editor with live validation, friendly error locations, pretty formatting, and minifying
- **Log Viewer** — Open `.log` files (and `.txt` files, if you turn that option on) with line numbers, log level coloring, timestamp highlighting, level filters, search, and auto-scroll
- **Transcript Viewer** — Open `.vtt` and `.srt` files as readable cue lists with timestamps, multiline captions, and search highlighting
- **Theme Support** — Uses Obsidian's CSS variables so tables match your light or dark theme
- **Responsive Layout** — Sticky headers, horizontal scrolling, and text-overflow handling for wide data
- **Row & Column Counts** — Toolbar shows dataset dimensions and filtered result counts

## Installation

### From Community Plugins (recommended)

1. Open **Settings → Community Plugins → Browse**
2. Search for **File Viewer**
3. Click **Install**, then **Enable**

### Obsidian CLI

```bash
obsidian plugin:install id=csv-viewer enable
```

### Manual Installation

1. Download `main.js`, `manifest.json`, and `styles.css` from the [latest release](https://github.com/jethrojones/file-viewer/releases/latest)
2. Create a folder called `csv-viewer` in your vault's `.obsidian/plugins/` directory
3. Copy all three files into that folder
4. Reload Obsidian and enable the plugin in **Settings → Community Plugins**

## Usage

Once enabled, open any `.csv` file in your vault and it will render as a table automatically.

- **Sort** — Click any column header. Click again to reverse the sort direction.
- **Search** — Type in the search box to filter rows. Matching cells are highlighted.
- **Edit** — Click the Edit button in the toolbar to toggle edit mode. Click any cell to modify its contents. Changes save automatically when you click away. Sorting is disabled while editing.

Open any `.log` file in your vault to inspect it in the log viewer. `.txt` files open there only if you turn on **Open .txt files in the log viewer** in the plugin options (off by default).

- **Search** — Type in the filter box to show matching log lines.
- **Level filters** — Toggle Errors, Warnings, Info, and Debug to narrow the view.
- **Auto-scroll** — Keep the viewer pinned to the latest matching line when reading growing logs.

Open any `.vtt` or `.srt` file in your vault to read it in the transcript viewer.

- **Search** — Type in the filter box to show matching transcript cues.
- **Cue timing** — Each cue shows its number and start/end timestamp.
- **Multiline captions** — Wrapped captions preserve line breaks from the transcript file.

Open any `.jsonl` or `.ndjson` file in your vault to read it in the JSONL viewer.

- **Collapsed records** — Each record is one line: its source line number and a short preview. Click it to expand the pretty-printed JSON; the formatted view is only built when you expand, so long files open quickly. **Expand all** and **Collapse all** act on every record.
- **Counts** — The toolbar shows `N records, M invalid` (or `K results from N records, M invalid` while a jq filter is active). Blank lines are ignored.
- **Invalid lines** — A line that is not valid JSON stays visible, marked in red with the parser's message.
- **Edit** — Click Edit to switch to the raw text of the file. Changes save automatically exactly as you type them (nothing is reformatted); click Edit again to go back to the records.
- **jq filter** — Type any jq expression in the top bar. Each line is fed to jq separately, so `.level` or `select(.status == "error") | .msg` behaves exactly like `jq -c` on the file. Each result keeps the line number it came from, and filtered-out lines disappear.

Open any `.json` file in your vault to edit it in the JSON viewer.

- **Validate** — Check whether the current JSON is valid and see friendly line/column errors.
- **Format** — Pretty-print the document with 2-space or 4-space indentation.
- **Minify** — Collapse valid JSON to a compact single-line representation.

## Options

In the plugin options, you can enable or disable CSV, JSON, JSONL, log, VTT transcript, and SRT transcript viewing separately. `.txt` files are not opened by any viewer unless you turn on **Open .txt files in the log viewer**.
Each viewer also has an **Additional extensions** field: type your own extensions (comma-separated, e.g. `out, trace`)
and files with those extensions open in that viewer. Reload the plugin after changing any file type option.

## Privacy

File Viewer works entirely inside your vault. It does not make network requests, collect telemetry, show ads, require an account, or read files outside the CSV, JSON, log, or transcript file opened in Obsidian.

## Development

```bash
git clone https://github.com/jethrojones/file-viewer.git
cd file-viewer
npm install
npm run dev    # Watch mode with sourcemaps
npm run build  # Production build
```

## License

[MIT](LICENSE) — Copyright (c) 2026 Jethro Jones
