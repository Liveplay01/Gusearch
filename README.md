<div align="center">

<img src="docs/bilder/logo.png" width="96" alt="Gusearch logo">

# Gusearch

### The calm browser for Windows that belongs to you.

Protection out of the box, powered by Brave's blocking engine. An interface you put together yourself.<br>
Notes right beside the page. Open code, no telemetry, no account.

[![Version](https://img.shields.io/github/v/release/Liveplay01/Gusearch?label=Version&color=E8651A)](https://github.com/Liveplay01/Gusearch/releases/latest)
![Status](https://img.shields.io/badge/Status-Alpha-E8651A)
![Platform](https://img.shields.io/badge/Windows-10%20%7C%2011-555)
[![License](https://img.shields.io/badge/License-MPL%202.0-555)](LICENSE)
[![Check](https://github.com/Liveplay01/Gusearch/actions/workflows/check.yml/badge.svg)](https://github.com/Liveplay01/Gusearch/actions/workflows/check.yml)

## [⬇ Download for Windows](https://github.com/Liveplay01/Gusearch/releases/latest/download/Gusearch-Setup.exe)

[What sets us apart](#what-sets-us-apart) · [Speed](#speed-compared-with-chrome) · [Features](#all-features) · [Install](#install) · [Alpha status](#alpha-status) · [Changelog](CHANGELOG.md) · [Report a bug](https://github.com/Liveplay01/Gusearch/issues/new/choose)

<br>

<img src="docs/bilder/browser-dark.png" alt="Gusearch with sidebar, three tabs and an open page in the dark theme">

</div>

## In 20 seconds

<div align="center">
<img src="docs/bilder/tour.gif" alt="Tour: command bar, switching colors and layouts, writing a note, rearranging the interface">
<br><a href="docs/bilder/tour.mp4">Watch as video (MP4)</a>
</div>

## What sets us apart

<table>
<tr>
<td width="50%" valign="top">

### 🛡️ Protection with nothing to configure

Active from the first start:

- Ad and tracker blocker with **Brave's engine**
- Fingerprinting protection and third-party cookie blocking
- Tracking parameters (`utm_`, `fbclid`, `gclid`) are stripped from links
- HTTPS upgrade, popup blocker, "Global Privacy Control"
- Optional Tor tunnel, for the browser only

If the blocker breaks a website, you turn it off just for that site.

</td>
<td width="50%" valign="top">

### 🧩 Build your own interface

Not a fixed design, but a construction kit:

- **61 building blocks** for the sidebar, top bar and start page: buttons, links, clock, counters, search field, styles
- [Your own blocks](docs/14-bausteine.md) as a small text file, no programming
- Four layouts, light and dark, any accent color, window styles such as Mica and Acrylic
- Your own CSS for the browser and for individual websites
- Your own keyboard shortcuts and mouse gestures

</td>
</tr>
<tr>
<td width="50%" valign="top">

### 📝 Notes where you read

A full notebook inside the browser:

- A dedicated note tab with folders and search
- Checklists, tables, images and screenshots
- Notes **attached to highlighted text** on a web page
- A side panel for writing while you read
- You never type into the web page, so it cannot read along

</td>
<td width="50%" valign="top">

### 🔓 Full freedom, full transparency

- All code is open ([MPL 2.0](LICENSE))
- **No telemetry, no account**, no AI forced on you
- Your settings live in a readable file: `config.toml`
- AI summaries and APIs stay off until you turn them on
- [REST and MCP interface](docs/19-schnittstellen.md) for your own automation

</td>
</tr>
<tr>
<td width="50%" valign="top">

### 🎬 Streaming with DRM

**Widevine is built in**, the technology that Netflix, Spotify, Disney+ and similar services require. Many small browsers lack it.

</td>
<td width="50%" valign="top">

### 🍃 Calm and light

One field, your tabs, the page. Unused tabs go to sleep after 10 minutes. When memory runs low, Gusearch cleans up sooner.

</td>
</tr>
</table>

### What it looks like

<table>
<tr>
<td width="50%" valign="top"><img src="docs/bilder/notizen.png" alt="Notes"><br><p align="center"><b>Notes</b><br>Headings, checklists, tables</p></td>
<td width="50%" valign="top"><img src="docs/bilder/notiz-an-der-seite.png" alt="Note on a text passage"><br><p align="center"><b>Note on a passage</b><br>Highlight and write beside it</p></td>
</tr>
<tr>
<td width="50%" valign="top"><img src="docs/bilder/baukasten.png" alt="Construction kit"><br><p align="center"><b>Construction kit</b><br>Move elements, turn them on and off</p></td>
<td width="50%" valign="top"><img src="docs/bilder/website-info.png" alt="Per-site protection"><br><p align="center"><b>Per-site protection</b><br>Blocker, JavaScript, zoom and more</p></td>
</tr>
<tr>
<td width="50%" valign="top"><img src="docs/bilder/geteilte-ansicht.png" alt="Split view"><br><p align="center"><b>Split view</b><br>Two pages side by side</p></td>
<td width="50%" valign="top"><img src="docs/bilder/startseite.png" alt="Start page"><br><p align="center"><b>Start page</b><br>With background and clock</p></td>
</tr>
<tr>
<td width="50%" valign="top"><img src="docs/bilder/layout-oben.png" alt="Tabs on top"><br><p align="center"><b>Tabs on top</b><br>For those who like it classic</p></td>
<td width="50%" valign="top"><img src="docs/bilder/layout-rechts.png" alt="Tabs on the right"><br><p align="center"><b>Tabs on the right</b><br>With a strongly tinted sidebar</p></td>
</tr>
<tr>
<td width="50%" valign="top"><img src="docs/bilder/farbe-violett.png" alt="Violet, light"><br><p align="center"><b>Violet, light</b><br>Pick any accent color</p></td>
<td width="50%" valign="top"><img src="docs/bilder/farbe-rose.png" alt="Rosé, light"><br><p align="center"><b>Rosé, light</b><br>Tints the whole interface</p></td>
</tr>
</table>

### Inspired by Zen and Search

Gusearch takes its cues from two browsers we like very much: [**Zen**](https://zen-browser.app) (vertical tabs, Spaces, customizability) and [**Search**](https://searchbrowser.app) (small, calm, nothing superfluous). We bring these ideas to Windows. Gusearch is an independent project and is not affiliated with either of them.

## Speed compared with Chrome

| Measurement (median) | Chrome 158 | Gusearch | Result |
|---|---|---|---|
| Load a page with ads | 276 ms | **101 ms** | **2.7× faster** |
| Load a page with 340 files | 1197 ms | **1048 ms** | **12% faster** |
| Memory with 10 tabs, default settings | 851 MB | **494 MB** | **42% less** |
| JavaScript and DOM | 1064 ms | 1111 ms | about the same |
| Normal startup | **1045 ms** | 1182 ms | Chrome slightly faster |

<sub>Measured on 13 December 2026 with the packaged app on a Ryzen 3 5300U with 5.8 GB RAM, local test pages, fresh profiles. In the memory test, 5 of the 10 tabs are asleep in Gusearch; with all of them awake it is 796 MB against 860 MB. The pages themselves run on the same engine as in Chrome, so the lead comes from the blocker and from tab handling. Real websites vary a lot. To measure it yourself: <code>npm run bench</code>. All details, including where we are not ahead: <a href="docs/16-performance.md">docs/16-performance.md</a> (German).</sub>

## All features

<table>
<tr>
<td width="50%"><img src="docs/bilder/befehlsleiste.png" alt="Command bar with open tabs and history"></td>
<td width="50%"><img src="docs/bilder/einstellungen.png" alt="Settings for appearance and layout"></td>
</tr>
<tr>
<td align="center"><b>Command bar</b><br>Search, find tabs, commands, calculate</td>
<td align="center"><b>Settings</b><br>Everything in one place, searchable</td>
</tr>
</table>

| | |
|---|---|
| **Organize** | Tabs, tab groups, Spaces, pinned tabs, split view, saved sessions, "Tidy up" for old tabs |
| **Collect** | Bookmarks, history, downloads, reading list, notes and highlights |
| **Search** | Shortcuts such as `yt cats` or `@youtube cats` and over 13,000 bangs such as `!w cats` (handled by DuckDuckGo) |
| **Focus** | Reader mode, focus timer with blocked websites, local screen time, dimmed PDFs |
| **Extend** | Chrome extensions (Manifest V3, partially supported) |
| **Move in** | Bookmarks and history from Chrome, Edge, Brave, Vivaldi, Helium, Firefox and Zen, passwords as CSV, Arc sidebar |
| **Phone** | Scan a QR code: open tabs and reading list over the same Wi-Fi, no app and no account (unencrypted, use only on your own network) |

### Most important keyboard shortcuts

| Shortcut | Action |
|---|---|
| `Ctrl` + `L` | Command bar (`>` commands, `?` search tabs, `=` calculate) |
| `Ctrl` + `T` / `W` | New tab / close tab |
| `Ctrl` + `Shift` + `T` | Reopen closed tab |
| `Ctrl` + `Shift` + `E` | New note |
| `Ctrl` + `Shift` + `C` | Copy address |
| `Ctrl` + `B` | Show or hide the sidebar |
| `Ctrl` + `Alt` + `←` / `→` | Switch Space |
| `Ctrl` + `,` | Settings |

You can change the shortcuts in the settings.

## Install

1. Download [**Gusearch-Setup.exe**](https://github.com/Liveplay01/Gusearch/releases/latest/download/Gusearch-Setup.exe).
2. Run the file. Gusearch is installed for your user only, without administrator rights.
3. The installer is not signed yet. If Windows SmartScreen shows "Windows protected your PC", choose **More info → Run anyway**. Only do this for a file you downloaded from the [releases page](https://github.com/Liveplay01/Gusearch/releases). The SHA-256 checksum is in the release notes.

A new installation starts in English. To switch to German, open **Settings → General → Language**. Updates keep your choice.

Gusearch downloads updates in the background and does not restart on its own. To turn this off: Settings → About.

## Alpha status

Gusearch is an **alpha**. Expect bugs and changes between versions. Do not keep important data only here.

| Topic | State |
|---|---|
| Platform | Only Windows is tested. [macOS and Linux](docs/13-weitere-systeme.md) are prepared but untested. |
| Language | The interface is available in English (default) and German. The documentation is in German. |
| Chrome extensions | Only partially supported, no Manifest V2. [Tested state](docs/12-erweiterungen.md) |
| Streaming with DRM | Widevine is built in. Some services, Netflix above all, may still refuse to play. |
| Google sign-in | Google can change its rules at any time and block it. |
| Sync | The client is there, a server is not included. |
| Passwords | Saving and autofill come with the next version. |
| Memory use | Based on Electron. The savings come mainly from sleeping tabs. |

## Build it yourself

You need Windows, [Node.js](https://nodejs.org/) 22 or newer and Git.

```powershell
git clone https://github.com/Liveplay01/Gusearch.git
cd Gusearch/app
npm ci
npm run lists   # download the filter lists for the blocker
npm run brave   # build Brave's blocking engine (needs Rust and the C++ build tools, a few minutes)
npm start
```

Tests, code layout and contribution rules are in [CONTRIBUTING.md](CONTRIBUTING.md) (German).

## More

- [Documentation](docs/README.md) (German): manuals, architecture, research
- [CHANGELOG.md](CHANGELOG.md) (German): what has changed
- [SECURITY.md](SECURITY.md) (German): report security vulnerabilities

Gusearch is licensed under the [Mozilla Public License 2.0](LICENSE).

<sub>The screenshots show pages from <a href="https://de.wikivoyage.org/">Wikivoyage</a> (CC BY-SA).</sub>
