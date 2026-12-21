# Factory work item advance

Port **custom widget** plugin that loads open **factory work items** on a line, shows only **stages that currently hold work**, and **advances** items through the **Port HTTP API** (no MCP in the widget).

- **Human input** — approve, reject, or answer (`POST …/decision`).
- **Agent / workflow stages** — take over the open try, then submit artifacts (`POST …/take-over` or documented `POST …/retry` with `do_it_myself`, then `POST …/report`).
- **Dynamic forms** — built from each stage’s output schema checkpoints (fallback: parsed `outputs` markdown).

## Try on GitHub Pages (standalone)

https://craigpalmer-port.github.io/factory-demo-apps/port-plugin-widget-to-advance-factory-wo/

On GitHub Pages the app runs in **standalone** mode: enter API credentials and a factory line in the sign-in form. That mode is for demos only.

## Local development

```bash
cd port-plugin-widget-to-advance-factory-wo
python3 -m http.server 8080
# open http://localhost:8080
```

For Port iframe development, use the **development toggle** in the custom widget preview (host points at `localhost:9000`). Serve this folder on port **9000**:

```bash
python3 -m http.server 9000
```

## Tests

```bash
node tests.js
```

## Install as a Port plugin

### 1. Build the single-file plugin

Port hosts one self-contained HTML file ([Plugins — technical limitations](https://docs.port.io/interface-builder/port-interface/plugins/#technical-limitations), max 10 MB).

From this folder:

```bash
node build-plugin.js
```

This writes **`dist/index.html`** with inlined CSS and JavaScript (`port-host.js`, `logic.js`, `app.js`, `styles.css`).

### 2. Upload with Port plugins CLI

```bash
npm install -g @port-labs/port-plugins-cli
port-plugins config   # client ID + secret for your org (admin)
port-plugins upload \
  --file dist/index.html \
  --identifier factory-work-item-advance \
  --title "Factory work item advance" \
  --description "Advance factory work items by stage via the Port API" \
  --params "$(cat upload-params.json)" \
  --upsert
```

Plugin parameter (configured on the widget in Port):

| Parameter | Type | Required | Purpose |
| --- | --- | --- | --- |
| `factory_line` | string | yes | Factory line identifier (e.g. `mvp_fast`) |

### 3. Add a custom widget

1. Open a dashboard or entity page in Port.
2. **+ Widget** → **Custom**.
3. Choose **factory-work-item-advance**.
4. Set **factory_line** (and expand to full page if you want a standalone-style layout).

### 4. Authentication inside Port

The plugin listens for the host [`postMessage` protocol](https://docs.port.io/interface-builder/port-interface/dashboards/custom-widgets/custom-widget/#how-port-communicates-with-your-plugin):

- Sends `{ "type": "REQUEST_PORT_TOKEN" }` on load.
- Reads `{ "type": "PORT_TOKEN" }` for the JWT used in `Authorization: Bearer …`.
- Reads `{ "type": "PLUGIN_DATA" }` for `params`, `baseUrl`, `user`, and optional theme CSS.

No client secret is collected in Port. The signed-in user’s permissions apply.

## Port API routes used

| Action | Method and path | Notes |
| --- | --- | --- |
| Line definition | `GET /v1/factory/lines/:line` | |
| Search open work items | `POST /v1/blueprints/_factory_work_item/entities/search` | |
| Work item detail | `GET /v1/factory/work-items/:id` | Includes `pendingInput` for human checkpoints |
| Human decision | `POST /v1/factory/work-items/:id/decision` | [API reference](https://docs.port.io/api-reference/decide-on-a-work-item/) |
| Retry (failed → do it yourself) | `POST /v1/factory/work-items/:id/retry` | Body `{ "do_it_myself": true, "guidance": "…" }` — [API reference](https://docs.port.io/api-reference/retry-a-work-item/) |
| Take over (running try) | `POST /v1/factory/work-items/:id/take-over` | Optional `{ "guidance": "…" }`. Same action as Port MCP `take_over_work_item`; not yet listed under public `api-reference` paths (unlike `retry` / `decision`). |
| Report stage outcome | `POST /v1/factory/work-items/:id/report` | Body `{ "stage_run", "outcome", "artifacts" }`. Same action as Port MCP `report_work_item`; not yet listed under public `api-reference` paths. |

Standalone sign-in uses `POST /v1/auth/access_token` (client credentials) only outside Port.

## Security

Do not commit API secrets. Prefer the Port plugin (host JWT) over pasting client secrets into the standalone GitHub Pages demo.