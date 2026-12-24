<p align="center">
  <img src="build/icon.svg" width="160" height="160" alt="MarkReader icon">
</p>

<h1 align="center">MarkReader</h1>

<p align="center">
  A fast, standalone desktop viewer for Markdown, source code, and plain-text files that renders like VS Code, with no editor required.
</p>

<p align="center">
  <a href="https://github.com/usamaiqb/markreader-desktop/releases/latest"><img src="https://img.shields.io/github/v/release/usamaiqb/markreader-desktop?label=release" alt="Latest release"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-GPL--3.0-blue" alt="License: GPL-3.0"></a>
  <img src="https://img.shields.io/badge/platforms-Windows%20%7C%20Linux-lightgrey" alt="Platforms">
  <img src="https://img.shields.io/badge/built%20with-Tauri-orange" alt="Built with Tauri">
</p>

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="metadata/screenshots/01-main-dark.png">
    <img src="metadata/screenshots/01-main-light.png" alt="MarkReader showing a folder of notes, with the file sidebar on the left, a rendered document with a table and task list, and the outline on the right" width="800">
  </picture>
</p>

## Download

Grab the latest installer from the **[Releases page](https://github.com/usamaiqb/markreader-desktop/releases/latest)**,
or see the [website](https://usamaiqb.github.io/markreader-desktop/).

| Platform | Format                  |
| -------- | ----------------------- |
| Windows  | `.exe` (NSIS installer) |
| Linux    | `.deb` and `.AppImage`  |

> **Windows note:** the installer is not yet code-signed, so SmartScreen may warn on first launch. Choose **More info → Run anyway**.

Once installed, MarkReader registers as a viewer for Markdown, plain-text, config, and source-code files.

## Why MarkReader?

- **Faithful Markdown rendering:** CommonMark, GFM tables, YAML front matter, syntax highlighting, KaTeX math, and Mermaid diagrams, using the same stylesheets as VS Code's preview
- **Source code and plain text:** 59 languages highlighted with VS Code's Dark+ and Light+ TextMate themes via Shiki, with line numbers, word wrap, and instant theme switching
- **Open from anywhere:** file picker, drag-and-drop, terminal, or OS file associations
- **Tabs** for every open document, with VS Code-style preview tabs while you browse, reopened where you left them on the next launch
- **Collapsible folder tree** with live filename filtering for browsing entire projects
- **Live reload** that keeps your scroll position
- **Outline, find, and themes** that follow your OS
- **Small and private:** a ~5MB executable, no telemetry, everything runs locally

## Screenshots

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="metadata/screenshots/02-rendering-dark.png">
    <img src="metadata/screenshots/02-rendering-light.png" alt="A mermaid flowchart, KaTeX equations and syntax-highlighted Rust code rendered in MarkReader" width="800">
  </picture>
</p>

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="metadata/screenshots/03-code-dark.png">
    <img src="metadata/screenshots/03-code-light.png" alt="A Rust source file highlighted with VS Code TextMate colors alongside the collapsible folder tree in MarkReader" width="800">
  </picture>
</p>

## Usage

| Action | How |
| --- | --- |
| Open files | `Ctrl+O`, **Open** button, or drag-and-drop — several at once each get a tab |
| Open a folder | `Ctrl+Shift+O`, or **Folder** button |
| Close / reopen a tab | `Ctrl+W` / `Ctrl+Shift+T` |
| Switch tabs | `Ctrl+Tab` (most recent), `Ctrl+PgDn` / `Ctrl+PgUp`, `Ctrl+1`…`Ctrl+9` |
| Keep a preview tab | Double-click it, or the file in the sidebar |
| Toggle sidebar | `Ctrl+B` |
| Toggle outline | `Ctrl+Shift+B` |
| Find in document | `Ctrl+F` (`Enter` / `Shift+Enter` for next / previous) |
| Toggle light/dark | `Ctrl+K` |
| Reload document | `Ctrl+R` |
| Zoom | `Ctrl+=` / `Ctrl+-` / `Ctrl+0` |
| Full screen | `F11` |

Open documents from the terminal — each file named gets a tab:

| Platform | Command |
| --- | --- |
| Linux (`.deb`) | `markreader notes.md todo.md` |
| Windows | `& "$env:LOCALAPPDATA\MarkReader\MarkReader.exe" notes.md todo.md` |

A second launch doesn't start a second app — it hands its files to the running window, as new tabs.

## Project documentation

- [CONTRIBUTING.md](.github/CONTRIBUTING.md) — build from source, test, release
- [ARCHITECTURE.md](docs/ARCHITECTURE.md) — how the app is put together
- [KNOWN_ISSUES.md](docs/KNOWN_ISSUES.md) — platform-specific quirks and workarounds
- [CHANGELOG.md](CHANGELOG.md) — release history
- [SECURITY.md](.github/SECURITY.md) — how to report a vulnerability
- [CODE_OF_CONDUCT.md](.github/CODE_OF_CONDUCT.md) — the standards expected of everyone taking part

## Privacy

MarkReader runs locally with no telemetry. It only makes network requests when a document you open references remote images or media, or when you click an external link to open it in your browser.

## License

GPL-3.0-only. Portions are derived from Visual Studio Code, © Microsoft Corporation, which
remain under the MIT License — see `licenses/NOTICE.md` and `licenses/vscode.txt`.
