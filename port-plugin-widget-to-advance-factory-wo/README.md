# port-plugin-widget-to-advance-factory-wo

Small Port-oriented widget that loads **open factory work items** on a line, shows only **stages that currently hold work**, and **advances** a work item using the **Port HTTP API** (no MCP).

It supports:

- **Human input checkpoints** — approve, reject, or answer questions (`POST .../decision`), using the form schema from `pendingInput`.
- **Agent / workflow stages** — **take over** the stage, then **report** required output artifacts (`POST .../take-over`, `POST .../report`).
- **Dynamic artifact forms** — built from each stage’s output `schema` checkpoints (fallback: parsed `outputs` markdown).

## Try on GitHub Pages

https://craigpalmer-port.github.io/factory-demo-apps/port-plugin-widget-to-advance-factory-wo/

## Local development

```bash
cd port-plugin-widget-to-advance-factory-wo
python3 -m http.server 8080
# open http://localhost:8080
```

## Tests

```bash
node tests.js
```

## Sign-in

On first load, enter:

| Field | Purpose |
| --- | --- |
| Port API base | `https://api.port.io/v1` (EU) or `https://api.us.port.io/v1` (US) |
| Client ID / secret | Port API credentials ([find credentials](https://docs.port.io/context-lake/ingestion/ingest-data-into-port/api/ingest-via-api-overview/#find-your-port-credentials)) |
| Factory line | Line identifier (e.g. `mvp_fast`) |

The credential must be allowed to read factory lines and work items and to **decide**, **take over**, and **report** on work items (typically **Admin** or a custom role with `_factory_work_item` update).

Credentials are kept in `sessionStorage` for the browser session only.

## Install as a Port plugin

Port plugins are single-file HTML bundles served inside Port custom widgets. This repo folder is plain HTML/CSS/JS for GitHub Pages; to register it in Port:

### 1. Build a single HTML artifact (optional)

For Port’s plugin host, concatenate into one `index.html` (inline CSS/JS) or use your own bundler. The [Port plugins documentation](https://docs.port.io/interface-builder/port-interface/plugins/) requires one self-contained HTML file (≤ 10 MB).

For a quick upload from this folder:

```bash
# Example: inline assets with a simple shell script or your bundler.
# Or upload index.html and rely on same-origin relative script tags if your packager inlines them.
```

### 2. Upload with Port plugins CLI

```bash
npm install -g @port-labs/port-plugins-cli
port-plugins config   # client ID + secret for your org
port-plugins upload \
  --file path/to/dist/index.html \
  --identifier factory-work-item-advance \
  --title "Factory work item advance" \
  --description "Advance factory work items by stage via the Port API" \
  --upsert
```

### 3. Add a custom widget in Port

1. Open a dashboard or entity page in Port.
2. **+ Widget** → **Custom**.
3. Choose **factory-work-item-advance** (or your identifier).
4. Optionally expand the widget to full page.

### 4. Plugin parameters (recommended next step)

To avoid hard-coding the factory line, add Port plugin `params` (line identifier, default API region) in `upload-params.json` and read them from the [@port-labs/plugins-sdk](https://www.npmjs.com/package/@port-labs/plugins-sdk) host context instead of the sign-in form.

## API surface used

| Action | Method and path |
| --- | --- |
| Auth | `POST /v1/auth/access_token` |
| Line definition | `GET /v1/factory/lines/:line` |
| Search open work items | `POST /v1/blueprints/_factory_work_item/entities/search` |
| Work item detail | `GET /v1/factory/work-items/:id` |
| Take over | `POST /v1/factory/work-items/:id/take-over` |
| Report try | `POST /v1/factory/work-items/:id/report` |
| Human decision | `POST /v1/factory/work-items/:id/decision` |

## Security

Do not commit API secrets. In production plugins, use the JWT Port injects into custom widgets rather than collecting client secrets in the UI.