# Klondike Solitaire (Port widget)

Playable **Klondike solitaire** (draw 1) as a Port **custom widget** and as a static page on GitHub Pages: stock and waste, four foundations, seven tableau columns, move counter, **New game**, and a win message. The card table uses classic felt green (`#0b6623`). Click a card then a destination, drag and drop, or double-click a card to send it to a foundation when allowed.

## Installation / how to run

Get the code and enter this app folder:

```bash
git clone https://github.com/craigpalmer-port/factory-demo-apps
cd factory-demo-apps/create-solitaire-card-game
```

Build the single-file bundle (required for Port upload and for the checks below):

```bash
node build.js
```

Open the game locally:

```bash
# macOS
open dist/index.html
# Linux
xdg-open dist/index.html
```

Published copy on GitHub Pages (view only, not for clone):

https://craigpalmer-port.github.io/factory-demo-apps/create-solitaire-card-game/

## Tests

From this folder, after `node build.js`:

```bash
node tests.js
```

## Install as a Port plugin

### Prerequisites

- [Port plugins CLI](https://docs.port.io/custom-widgets/setup/port-plugins-cli/): `npm install -g @port-labs/port-plugins-cli`
- Port admin credentials: `port-plugins config`

### Build

```bash
node build.js
```

Produces **`dist/index.html`** (no external scripts or styles).

### Upload

```bash
port-plugins upload \
  --file dist/index.html \
  --identifier klondike-solitaire \
  --title "Klondike Solitaire" \
  --description "Klondike solitaire (draw 1) with click or drag-and-drop" \
  --params "$(cat upload-params.json)" \
  --upsert
```

This widget has **no parameters** (`upload-params.json` is `{}`).

### Add to a dashboard

1. Open a dashboard in Port.
2. **+ Widget** → **Custom**.
3. Choose **klondike-solitaire**.

The widget sends `REQUEST_PORT_TOKEN` and accepts `PORT_TOKEN` / `PLUGIN_DATA` (including host **theme** CSS). It does not call the Port API.

### Permissions

No Port API permissions are required for gameplay. Uploading the plugin needs org admin access for the plugins CLI.

## Not verified

- Rendering inside a **live Port iFrame** after upload was not checked in this build (plugin was not uploaded to a Port org from this session).
- **Drag-and-drop** on touch devices was not tested.
- **GitHub Pages** preview after push was not opened in a browser here; the same bundled `index.html` is written to the app root for Pages.