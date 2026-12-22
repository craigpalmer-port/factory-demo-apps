// Run with: node tests.js
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const {
  validateLaunchForm,
  buildCreateWorkItemBody,
  appendAttachmentSection,
  formatTextAttachmentMarkdown,
  classifyFileForAttachment,
  buildWorkItemPortUrl,
  buildWorkItemPortAbsoluteUrl,
  portOriginFromReferrer,
  resolvePluginParam,
  normalizePortApiBase,
  factoryCreateWorkItemPath,
  MAX_IMAGE_BYTES,
} = require('./logic');

const tests = [];
const test = (name, fn) => tests.push({ name, fn });

test('validateLaunchForm requires title and instructions', () => {
  const missing = validateLaunchForm({
    title: ' ',
    instructions: '',
    factoryLine: 'mvp_fast',
  });
  assert.strictEqual(missing.ok, false);
  assert.ok(missing.errors.some((e) => e.includes('Title')));
  assert.ok(missing.errors.some((e) => e.includes('Instructions')));

  const ok = validateLaunchForm({
    title: 'Ship it',
    instructions: 'Build the widget',
    factoryLine: 'mvp_fast',
  });
  assert.strictEqual(ok.ok, true);
  assert.strictEqual(ok.title, 'Ship it');
});

test('validateLaunchForm requires factory line', () => {
  const result = validateLaunchForm({
    title: 'T',
    instructions: 'I',
    factoryLine: '',
  });
  assert.strictEqual(result.ok, false);
});

test('buildCreateWorkItemBody maps factory fields', () => {
  const body = buildCreateWorkItemBody({
    title: 'My MVP',
    instructions: 'ignored when description passed',
    descriptionMarkdown: '## Details\nDo the thing',
    factoryLine: 'mvp_fast',
    requestedBy: 'pat@example.com',
  });
  assert.strictEqual(body.line, 'mvp_fast');
  assert.strictEqual(body.title, 'My MVP');
  assert.strictEqual(body.description, '## Details\nDo the thing');
  assert.strictEqual(body.requested_by, 'pat@example.com');
});

test('appendAttachmentSection adds blocks', () => {
  const md = appendAttachmentSection('Hello', ['![x](u)']);
  assert.ok(md.includes('Hello'));
  assert.ok(md.includes('## Attachments'));
  assert.ok(md.includes('![x](u)'));
});

test('formatTextAttachmentMarkdown wraps content', () => {
  const md = formatTextAttachmentMarkdown('notes.txt', 'line1');
  assert.ok(md.includes('notes.txt'));
  assert.ok(md.includes('line1'));
});

test('classifyFileForAttachment treats png as image', () => {
  const c = classifyFileForAttachment({ name: 'a.png', type: 'image/png', size: 100 });
  assert.strictEqual(c.kind, 'image');
});

test('classifyFileForAttachment rejects oversized images', () => {
  const c = classifyFileForAttachment({
    name: 'big.png',
    type: 'image/png',
    size: MAX_IMAGE_BYTES + 1,
  });
  assert.strictEqual(c.kind, 'skip');
});

test('classifyFileForAttachment treats txt as text', () => {
  const c = classifyFileForAttachment({ name: 'readme.md', type: 'text/markdown', size: 50 });
  assert.strictEqual(c.kind, 'text');
});

test('buildWorkItemPortUrl uses blueprint entity route', () => {
  const url = buildWorkItemPortUrl('demo-DEMO-1', '_factory_work_item');
  assert.strictEqual(url, '/_factory_work_itemEntity?identifier=demo-DEMO-1');
});

test('buildWorkItemPortAbsoluteUrl uses the Port origin, never a guess', () => {
  assert.strictEqual(
    buildWorkItemPortAbsoluteUrl('https://app.getport.io', 'wi-1'),
    'https://app.getport.io/_factory_work_itemEntity?identifier=wi-1',
  );
  assert.strictEqual(buildWorkItemPortAbsoluteUrl(null, 'wi-1'), null);
});

test('portOriginFromReferrer takes the origin of the parent Port page', () => {
  assert.strictEqual(
    portOriginFromReferrer('https://app.getport.io/org_x/dashboard?a=1'),
    'https://app.getport.io',
  );
  assert.strictEqual(portOriginFromReferrer(''), null);
  assert.strictEqual(portOriginFromReferrer('not a url'), null);
});

test('app.js does not use innerHTML (Port enforces Trusted Types)', () => {
  const src = fs.readFileSync(path.join(__dirname, 'app.js'), 'utf8');
  assert.ok(!/innerHTML|insertAdjacentHTML|outerHTML/.test(src));
});

test('resolvePluginParam unwraps widget values', () => {
  assert.strictEqual(resolvePluginParam({ factory_line: { value: 'mvp_fast' } }, 'factory_line'), 'mvp_fast');
});

test('normalizePortApiBase ensures /v1 suffix', () => {
  assert.strictEqual(normalizePortApiBase('https://api.getport.io'), 'https://api.getport.io/v1');
});

test('factoryCreateWorkItemPath matches public API', () => {
  assert.strictEqual(factoryCreateWorkItemPath(), '/factory/work-items');
});

test('dist/index.html is self-contained after build', () => {
  const distPath = path.join(__dirname, 'dist', 'index.html');
  assert.ok(fs.existsSync(distPath), 'run node build.js first');
  const html = fs.readFileSync(distPath, 'utf8');
  assert.ok(!/<script\s+src=/i.test(html), 'no external script tags');
  assert.ok(!/<link\s+rel="stylesheet"/i.test(html), 'no external stylesheets');
  assert.ok(html.includes('LaunchMvpLogic'));
});

(async () => {
  let failed = 0;
  for (const { name, fn } of tests) {
    try {
      await fn();
      console.log('PASS ' + name);
    } catch (error) {
      failed += 1;
      console.log('FAIL ' + name + ' - ' + error.message);
    }
  }
  console.log(failed ? failed + ' failing' : 'all passing');
  process.exit(failed ? 1 : 0);
})();