# Launch MVP factory request

Port **custom widget** that lets non-developers file a new work item on a factory line with a title, instructions, and attachments (such as a UI sketch). It uses the Port HTTP API with the host-provided user token—no MCP in the widget. After a successful submit, the widget shows a link to the work item in Port (Port blocks `window.open`).

## Try on GitHub Pages (standalone)

https://craigpalmer-port.github.io/factory-demo-apps/port-widget-to-launch-mvp/

On GitHub Pages the form is visible but **submit is disabled** (there is no Port host token). Use the plugin inside Port to file real requests.

## Get the code

The Pages link above is for viewing only and cannot be cloned. The source is in the shared repo; this app is one folder in it:

```bash
git clone https://github.com/craigpalmer-port/factory-demo-apps
cd factory-demo-apps/port-widget-to-launch-mvp
```

Every command below is run from that folder.

## Local development

```bash
python3 -m http.server 8080
# open http://localhost:8080/
```

For Port iframe development, serve on port **9000** and point the widget development toggle at `localhost:9000`:

```bash
python3 -m http.server 9000
```

## Tests

Build the plugin bundle, then run tests:

```bash
node build.js
node tests.js
```

## Install as a Port plugin

### 1. Build the single-file plugin

```bash
node build.js
```

This writes **`dist/index.html`** with inlined CSS and JavaScript.

### 2. Upload with Port plugins CLI

```bash
npm install -g @port-labs/port-plugins-cli
port-plugins config   # client ID + secret for your org (admin)
port-plugins upload \
  --file dist/index.html \
  --identifier launch-mvp-factory-request \
  --title "Launch MVP factory request" \
  --description "File a factory work item with title, instructions, and attachments" \
  --params "$(cat upload-params.json)" \
  --upsert
```

Widget parameters:

| Parameter | Type | Required | Purpose |
| --- | --- | --- | --- |
| `factory_line` | string | yes | Line to file on (e.g. `mvp_fast`) |

The success link is built from the address of the Port page that hosts the widget (the iframe's referrer). If the browser hides it, the widget shows the work item title without a link.

### 3. Add a custom widget

1. Open a dashboard in Port.
2. **+ Widget** → **Custom**.
3. Choose **launch-mvp-factory-request**.
4. Set **factory_line**.

### 4. Permissions

To file a work item as the signed-in user you need **`register`** permission on the work item blueprint (default `_factory_work_item`). See [factory intake](https://docs.port.io/factory-lines/intake/).

## Port API routes used

| Action | Method and path | Notes |
| --- | --- | --- |
| Create work item | `POST /v1/factory/work-items` | [API reference](https://docs.port.io/api-reference/create-a-work-item/) |
| Markdown image upload (start) | `POST /v1/assets/markdown/upload-url` | Body `{ contentType, size }`. Returns presigned POST fields (same flow as Port MCP `create_markdown_image_upload`). **Not listed in the public OpenAPI download** as of this build. |
| Markdown image upload (finish) | `POST /v1/assets/markdown/finalize` | Body `{ key, name, altText? }`. Returns `markdown` snippet (same as MCP `finalize_markdown_image_upload`). **Not listed in the public OpenAPI download** as of this build. |

Images upload to Port storage, then embed in the work item `description` markdown. Small text attachments are embedded as fenced code blocks.

## Not verified

- Live `port-plugins upload` to a Port organization (CLI install and upload steps above were not run in the build agent environment).
- End-to-end filing and image upload inside a Port custom widget with a real user token.
- Exact JSON response shape for `POST /v1/assets/markdown/upload-url` and `POST /v1/assets/markdown/finalize` (implemented to match the Port MCP image upload flow; paths return `401` without auth but are absent from https://docs.port.io/openapi.json).
- GitHub Pages preview after push (URL is configured in the factory hand-off).