// Run with: node tests.js
const assert = require('assert');
const {
  artifactFieldsFromStage,
  validateArtifacts,
  artifactsFromForm,
  groupWorkItemsByStage,
  coerceArtifactValue,
  reportRequestBody,
  decisionRequestBody,
  buildActiveWorkItemsSearchBody,
  findOutputSchemaCheckpoint,
} = require('./logic');

const tests = [];
const test = (name, fn) => tests.push({ name, fn });

const sampleStage = {
  identifier: 'build_app',
  checkpoints: [
    {
      identifier: 'build_shape',
      type: 'schema',
      on: 'output',
      schema: {
        properties: {
          repo_url: { type: 'string', format: 'url' },
          preview_url: { type: 'string', format: 'url' },
          tests_passed: { type: 'boolean' },
          implementation: { type: 'string', format: 'markdown', exposure: 'internal' },
        },
        required: ['repo_url', 'preview_url', 'tests_passed'],
      },
    },
  ],
};

test('derives user-facing artifact fields from stage schema checkpoint', () => {
  const fields = artifactFieldsFromStage(sampleStage);
  assert.deepStrictEqual(
    fields.map((f) => f.key),
    ['repo_url', 'preview_url', 'tests_passed']
  );
  assert.strictEqual(fields[2].type, 'boolean');
});

test('validateArtifacts enforces required keys and URL format', () => {
  const schema = findOutputSchemaCheckpoint(sampleStage.checkpoints).schema;
  const errorsMissing = validateArtifacts({ repo_url: 'https://github.com/x/y' }, schema);
  assert.ok(errorsMissing.some((e) => e.includes('preview_url')));

  const errorsUrl = validateArtifacts(
    {
      repo_url: 'not-a-url',
      preview_url: 'https://example.com/',
      tests_passed: true,
    },
    schema
  );
  assert.ok(errorsUrl.some((e) => e.includes('repo_url')));

  const ok = validateArtifacts(
    {
      repo_url: 'https://github.com/org/repo',
      preview_url: 'https://example.com/app/',
      tests_passed: true,
    },
    schema
  );
  assert.deepStrictEqual(ok, []);
});

test('artifactsFromForm coerces boolean fields', () => {
  const fields = artifactFieldsFromStage(sampleStage);
  const artifacts = artifactsFromForm(fields, {
    repo_url: 'https://github.com/org/repo',
    preview_url: 'https://example.com/',
    tests_passed: 'true',
  });
  assert.strictEqual(artifacts.tests_passed, true);
});

test('coerceArtifactValue parses JSON arrays', () => {
  const field = { key: 'tags', type: 'array' };
  const value = coerceArtifactValue(field, '["a","b"]');
  assert.deepStrictEqual(value, ['a', 'b']);
});

test('groupWorkItemsByStage only includes active items', () => {
  const grouped = groupWorkItemsByStage([
    { identifier: 'a', stage: 'build_app', state: 'running' },
    { identifier: 'b', stage: 'build_app', state: 'done' },
    { identifier: 'c', stage: 'idea_gate', state: 'awaiting_input' },
  ]);
  assert.strictEqual(grouped.length, 2);
  const build = grouped.find((g) => g.stageId === 'build_app');
  assert.strictEqual(build.workItems.length, 1);
});

test('reportRequestBody maps stage_run and artifacts', () => {
  const body = reportRequestBody({
    stageRun: 'demo-1-3',
    outcome: 'success',
    artifacts: { tests_passed: true },
  });
  assert.deepStrictEqual(body, {
    stage_run: 'demo-1-3',
    outcome: 'success',
    artifacts: { tests_passed: true },
  });
});

test('decisionRequestBody maps approval decision', () => {
  const body = decisionRequestBody({
    stageRun: 'run-1',
    checkpoint: 'product_validates',
    decision: 'approve',
    notes: 'Looks good',
  });
  assert.strictEqual(body.decision, 'approve');
  assert.strictEqual(body.notes, 'Looks good');
});

test('buildActiveWorkItemsSearchBody adds line filter', () => {
  const query = buildActiveWorkItemsSearchBody('mvp_fast');
  assert.strictEqual(query.combinator, 'and');
  assert.ok(query.rules.some((r) => r.property === 'line' && r.value === 'mvp_fast'));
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