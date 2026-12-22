#!/usr/bin/env node
/**
 * Inline CSS/JS into a single dist/index.html for Port plugin upload.
 * Also writes index.html at app root for GitHub Pages.
 * Run: node build.js
 */
const fs = require('fs');
const path = require('path');

const ROOT = __dirname;
const SRC_DIR = path.join(ROOT, 'src');
const SRC_HTML = path.join(SRC_DIR, 'index.html');
const OUT_DIR = path.join(ROOT, 'dist');
const OUT_HTML = path.join(OUT_DIR, 'index.html');
const PAGES_HTML = path.join(ROOT, 'index.html');

function readUtf8FromSrc(rel) {
  return fs.readFileSync(path.join(SRC_DIR, rel), 'utf8');
}

function inlineHtml(html) {
  let out = html;

  out = out.replace(/<link\s+rel="stylesheet"\s+href="([^"]+)"\s*\/?>/gi, (_match, href) => {
    const css = readUtf8FromSrc(href.replace(/^\.\//, '')).replace(/<\/style/gi, '<\\/style');
    return `<style>${css}</style>`;
  });

  const scriptTags = [...out.matchAll(/<script\s+src="([^"]+)"><\/script>/gi)];
  for (const tag of scriptTags) {
    const href = tag[1].replace(/^\.\//, '');
    const js = readUtf8FromSrc(href);
    out = out.replace(tag[0], `<script>${js}</script>`);
  }

  return out;
}

function main() {
  if (!fs.existsSync(SRC_HTML)) {
    console.error('Missing src/index.html');
    process.exit(1);
  }
  const html = fs.readFileSync(SRC_HTML, 'utf8');
  const bundled = inlineHtml(html);
  fs.mkdirSync(OUT_DIR, { recursive: true });
  fs.writeFileSync(OUT_HTML, bundled, 'utf8');
  fs.writeFileSync(PAGES_HTML, bundled, 'utf8');
  const kb = Math.round(fs.statSync(OUT_HTML).size / 1024);
  console.log('Wrote ' + OUT_HTML + ' and ' + PAGES_HTML + ' (' + kb + ' KB each)');
}

main();