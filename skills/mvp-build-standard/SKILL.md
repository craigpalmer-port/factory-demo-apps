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

- **Target repository:** `https://github.com/craigpalmer-port/factory-demo-apps`, branch `main`. (Change this line when the skill is used for another repository.) A static app is published by GitHub Pages at `https://craigpalmer-port.github.io/factory-demo-apps/<folder>/`.
- Everything lives in its own folder at the repo root, named after the app (lowercase, hyphens). Use the app folder name given in the request prompt.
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
- The built file stays in the repo folder (`<folder>/dist/index.html`) and is uploaded to Port from there.
- Declare plugin parameters in `upload-params.json`: `{ "<param>": { "type": "...", "isRequired": true, "label": "..." } }`.
- The README must give the upload command, for example `port-plugins upload --file dist/index.html --identifier ... --title ... --description ... --params "$(cat upload-params.json)" --upsert`.

## 7. README standard

Every app folder has a README with:

1. What the app does, in two sentences.
2. **Installation / how to run**: exact steps, in order, that you have actually run. Step one is always how to get the code: the `git clone` of the target repository and a `cd` into this app's folder (give the real URL and folder name). Say that the published Pages link is for viewing only and cannot be cloned. Every later command assumes that folder. For a static app: how to open it locally and where it is published. For a plugin: prerequisites, build, upload and where it appears in Port.
3. How to run the tests.
4. What permissions or settings the user needs.
5. **Not verified**: anything you could not check.

A README that only describes the code, or lists steps nobody ran, is not acceptable.

## 8. Output format for the plan

The plan is a decision document for a non-developer, not a spec. **Hard limit: about 300 words, one page.** Write what to build and how to check it. Leave out how to code it: no algorithms, no test-case lists, no function names.

Use these headings, in this order, in Markdown:

1. **Goal** (one sentence)
2. **App type and standard applied** (one line: name this skill and the variant)
3. **Scope** (at most 4 bullets "In", at most 3 bullets "Out")
4. **Files** (the repository and folder path, for example `factory-demo-apps/<folder>/`, then a short comma-separated list of files, then where it will be found: the Pages URL for a static app, or the GitHub folder link for a plugin)
5. **Steps** (at most 6 short numbered steps)
6. **Acceptance checks** (at most 5, each something a person can verify)
7. **Effort** (small, medium or large, one phrase)
8. **Open questions** (at most 3, and only ones that change what gets built; if the build would not change, make a sensible assumption and state it in Scope instead)

Rules:
- Always make the README, the tests and "report real test results" part of the steps and checks, in one line each.
- If the request cannot be met by the MVP approach (for example, votes shared between people with browser-only storage), say so in one Open question, not in several places.

## 9. Revising after a rejection

When reviewer notes are present, change only what they ask for, keep everything else as it was, and say at the top what you changed.
