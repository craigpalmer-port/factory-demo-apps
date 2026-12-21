# port-plugin-widget-to-advance-factory-wo

Small Port **custom plugin** UI for advancing factory work items using the **Port HTTP API only** (no MCP in the widget). It lists factory stages that currently hold a work item, shows work item details, builds the form from the stage output schema checkpoint, and posts `report` or `decision` calls.

GitHub Pages demo: https://craigpalmer-port.github.io/factory-demo-apps/port-plugin-widget-to-advance-factory-wo/

## Features

- Sign-in with Port **client ID / secret** (GitHub Pages and local use), or embedded **PORT_TOKEN** when run as a Port custom widget.
- Lists only stages with work items in `running` or `awaiting_input`.
- Loads each work item via `GET /v1/factory/work-items/:id`.
- Renders artifact fields from the stage **`schema` checkpoint** (`on: output`) so agent and workflow stages work the same way.
- Submits stage output via `POST /v1/factory/work-items/:id/report`.
- Answers approvals/questions via `POST /v1/factory/work-items/:id/decision` when `pendingInput` is set.

## Install as a Port plugin

1. Install the [Port plugins CLI](https://docs.port.io/interface-builder/port-interface/plugins/#port-plugins-cli) (`@port-labs/port-plugins-cli`).
2. From this folder, package a single HTML entry for upload (the app is already static). For example:

   ```bash
   mkdir -p dist
   cp index.html dist/index.html
   # Optional: inline logic + styles into dist/index.html for a single-file plugin artifact.
   ```

3. Configure Port credentials (see CLI docs), then upload:

   ```bash
   port-plugins upload \
     --identifier factory-work-item-advance \
     --title "Advance factory work items" \
     --description "Report stage artifacts for active factory work items" \
     --file dist/index.html
   ```

4. In Port: **Builder → Plugins Manager** to verify the upload.
5. On a dashboard or entity page: **+ Widget → Custom**, pick this plugin, create the widget.
6. Optional widget param: `line` (string) — factory line identifier to filter work items.

When the widget runs inside Port, it requests `REQUEST_PORT_TOKEN` over `postMessage` and uses the host `baseUrl` for API calls.

## Local development

```bash
# Serve the folder (any static server)
python3 -m http.server 8080

# Core logic tests
node tests.js
```

## API permissions

The credentials or user token need permission to search `_factory_work_item` entities and to call factory report/decision routes for work items you advance.

## Files

| File        | Purpose                                      |
| ----------- | -------------------------------------------- |
| `logic.js`  | Schema → form mapping, validation, API helpers |
| `app.js`    | Browser UI and Port API client               |
| `index.html`| Page structure                               |
| `styles.css`| Layout and theme                             |
| `tests.js`  | Node unit tests for `logic.js`               |