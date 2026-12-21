---
name: mvp-build-standard
description: Standard for planning and building a small MVP app (static web app or Port plugin) in the factory-demo-apps repo. Use when writing a build plan for a coding agent, or reviewing one. Covers scope, folder layout, tests, README and honesty rules.
---

# MVP build standard

Use this when you turn a short request from a non-developer into a build plan for a coding agent. The plan is reviewed by a person before anything is built, so it must be easy to read and easy to check.

## 1. Read the request first

- Work only from the request title and description. Do not invent requirements.
- If something that changes the build is unclear, put it under **Open questions**. Do not guess silently.
- If the request mentions a UI sketch or other attachment, name its repo path in the plan and tell the build agent to read it. Also describe the layout in words, in case the image cannot be read.

## 2. Choose the app type

- **Static web app** (default): plain HTML, CSS and JavaScript, no build step, no server, no secrets. Works on GitHub Pages.
- **Port plugin**: only if the request asks for something to install inside Port. See section 6.

State the choice and the reason in one line.

## 3. Scope for an MVP

- One user goal, one screen where possible.
- List what is **in** and what is **out**. Keep "out" honest: auth, databases, accounts and integrations are out unless the request needs them.
- Data stays in the browser (localStorage) unless the request says otherwise.

## 4. Repo layout

- Everything lives in its own folder at the repo root, named after the app (lowercase, hyphens).
- If the folder already exists, update it in place. Do not create a second copy.
- Do not touch other apps' folders.
- Typical files: `index.html`, `app.js`, `styles.css`, `tests.js`, `README.md`.
- Never commit secrets, tokens or keys. Refer to a secret by name only.

## 5. Tests and honesty

- Put the logic in a testable file, and write tests that run with `node tests.js` (no dependencies).
- The build agent must run the tests and report the real result.
- Never report `tests_passed: true` unless the tests were run and passed.
- Anything not run or not verified (for example a live deployment) goes in the README under "Not verified".

## 6. Port plugin variant

- Output is **one self-contained file**, `dist/index.html`, produced by a build script. No external script or stylesheet references.
- Host protocol: the plugin sends `REQUEST_PORT_TOKEN`. The host replies with `PORT_TOKEN` (`{ token }`) and `PLUGIN_DATA` (`{ params, page, user, entity, baseUrl, theme }`).
- Call Port's REST API only (no MCP) using that token.
- Do not guess API routes. Use routes from Port's public API reference and list any route you could not confirm under "Not verified".
- Port blocks `window.open`. To send the user somewhere, show a link instead.
- Declare plugin parameters in `upload-params.json`: `{ "<param>": { "type": "...", "isRequired": true, "label": "..." } }`.
- The README must give the upload command, for example `port-plugins upload --file dist/index.html --identifier ... --title ... --description ... --params "$(cat upload-params.json)" --upsert`.

## 7. README standard

Every app folder has a README with:

1. What the app does, in two sentences.
2. **Installation / how to run**: exact steps, in order, that you have actually run. For a static app: how to open it locally and where it is published. For a plugin: prerequisites, build, upload and where it appears in Port.
3. How to run the tests.
4. What permissions or settings the user needs.
5. **Not verified**: anything you could not check.

A README that only describes the code, or lists steps nobody ran, is not acceptable.

## 8. Output format for the plan

Use these headings, in this order, in Markdown:

1. **Goal** (one sentence)
2. **App type and standard applied** (name this skill and the variant)
3. **Scope** (in / out)
4. **Files** (path and purpose)
5. **Steps** (numbered, small enough to check)
6. **Acceptance checks** (what a person can verify, including tests and README steps)
7. **Estimated effort** (small, medium or large, and why)
8. **Open questions**

Keep it short: a person should read it in two minutes.

## 9. Revising after a rejection

When reviewer notes are present, change only what they ask for, keep everything else as it was, and say at the top what you changed.
