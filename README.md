# Citation Capture Bridge

Save citations from your browser into Obsidian as literature notes, with
duplicate detection.

This is the companion plugin for the **Citation Capture** browser extension. It
receives a citation over a loopback connection and writes it straight into your
vault, so nothing has to travel through the `obsidian://` link — which browsers
gate behind an external-protocol dialog on every new site.

## Why the bridge exists

Handing a note to Obsidian through `obsidian://new` works, but browsers treat the
scheme as a security boundary and ask permission per origin. A reader who
captures from a dozen publishers would see a dozen prompts, and the note is
silently dropped if Obsidian happens to be closed.

The bridge removes both problems. It listens on `127.0.0.1`, writes inside
Obsidian itself, and answers the extension with the file it saved.

## Requirements

- Obsidian **1.4.0** or later, on desktop.
- The Citation Capture browser extension.

Desktop only: the bridge uses Obsidian's Node runtime to open a local socket,
which mobile Obsidian does not provide.

## Install

1. Open your vault folder and create:
   `<vault>/.obsidian/plugins/citation-capture-bridge/`

   The folder name must match the plugin `id` in `manifest.json`, or Obsidian
   will not load it.

2. Copy `main.js`, `manifest.json`, and `styles.css` into that folder.

3. In Obsidian: **Settings** → **Community plugins** → reload → enable
   **Citation Capture Bridge**.

4. Open the plugin's settings. It shows the live bridge port, normally
   `127.0.0.1:27300`. This confirms the bridge is running.

The extension discovers the port by itself, so there is nothing to configure in
the browser. If the bridge is unavailable — plugin disabled, Obsidian closed —
the extension falls back to the `obsidian://` link rather than losing the
capture.

## Settings

- **Literature notes folder** — vault folder that receives the notes.
- **Duplicate resolution** — append highlights, overwrite, or create a copy when
  a citekey or DOI already exists.
- **Open note after capture** — surface the note once it is written.
- **Bridge port** — change only if `27300` conflicts with another app. The
  plugin walks to the next free port and the extension follows it.

## Disclosures

Required by the Obsidian Community directory, and worth stating plainly anyway:

- **No network use.** The plugin performs no outbound requests. It binds
  `127.0.0.1` and writes files inside your vault. Nothing is sent anywhere.
- **No account required.** A license key is used only by the browser extension's
  optional cloud AI summary feature, which the plugin never contacts.
- **Files outside the vault:** none are accessed. Only the vault folder you
  configure is written to.
- **No telemetry.**

## How it works

```
extension  ──POST /capture──▶  127.0.0.1:27300  ──▶  Obsidian vault
                              (this plugin)
```

- `GET /ping` reports the app id, protocol version, and vault name so the
  extension can confirm it found the right target.
- `POST /capture` writes the note and replies with the saved path and whether
  the note was opened.
- Requests whose `Origin` is not an extension scheme are rejected with `403`.
  Browsers always send `Origin` for cross-origin requests and a web page cannot
  forge it, so a random website cannot write to your vault.

## Development

```bash
npm install
npm run dev     # watch build
npm run build   # type-check + minified production build
```

## License

MIT — see [LICENSE](LICENSE).
