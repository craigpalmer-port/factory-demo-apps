// Run with: node tests.js
const assert = require('assert');
const {
  extractOutputArtifactSchema,
  parseOutputArtifactKeys,
  buildArtifactsFromForm,
  groupWorkItemsByStage,
  filterStagesWithWorkItems,
  determineAdvanceMode,
  buildReportPayload,
  buildDecisionPayload,
  coerceArtifactValue,
  resolvePluginParam,
  normalizePortApiBase,
  workItemActionPath,
  isHumanHeldOpenTry,
} = require('./logic');

const tests = [];
const test = (name, fn) => tests.push({ name, fn });

const sampleStage = {
  identifier: 'build_app',
  title: 'Build MVP',
  executor: 'cursor_managed_agent',
  allow_take_over: true,
  outputs:
    '- `repo_url` (url, required)\n- `preview_url` (url, required)\n- `tests_passed` (boolean, required)',
  checkpoints: [
    {
      identifier: 'build_shape',
      type: 'schema',
      on: 'output',
      schema: {
        properties: {
          repo_url: { type: 'string', format: 'uri' },
          preview_url: { type: 'string', format: 'uri' },
          tests_passed: { type: 'boolean' },
        },
        required: ['repo_url', 'preview_url', 'tests_passed'],
      },
    },
  ],
};

test('parseOutputArtifactKeys reads markdown output list', () => {
  const keys = parseOutputArtifactKeys(sampleStage.outputs);
  assert.deepStrictEqual(keys, ['repo_url', 'preview_url', 'tests_passed']);
});

test('extractOutputArtifactSchema merges output schema checkpoints', () => {
  const schema = extractOutputArtifactSchema(sampleStage);
  assert.ok(schema.properties.repo_url);
  assert.ok(schema.properties.tests_passed);
  assert.deepStrictEqual(schema.required.sort(), [
    'preview_url',
    'repo_url',
    'tests_passed',
  ]);
});

test('buildArtifactsFromForm coerces boolean and validates required', () => {
  const schema = extractOutputArtifactSchema(sampleStage);
  const artifacts = buildArtifactsFromForm(schema, {
    repo_url: 'https://github.com/org/repo',
    preview_url: 'https://example.com/app/',
    tests_passed: 'true',
  });
  assert.strictEqual(artifacts.tests_passed, true);
  assert.throws(() => buildArtifactsFromForm(schema, { repo_url: 'https://x' }));
});

test('coerceArtifactValue handles numbers', () => {
  assert.strictEqual(coerceArtifactValue({ type: 'number' }, '4.5'), 4.5);
});

test('groupWorkItemsByStage groups by stage id', () => {
  const grouped = groupWorkItemsByStage([
    { identifier: 'a', stageId: 'one' },
    { identifier: 'b', stageId: 'two' },
    { identifier: 'c', stageId: 'one' },
  ]);
  assert.strictEqual(grouped.get('one').length, 2);
  assert.strictEqual(grouped.get('two').length, 1);
});

test('filterStagesWithWorkItems preserves line order', () => {
  const grouped = groupWorkItemsByStage([
    { identifier: 'z', stageId: 'go_live' },
    { identifier: 'a', stageId: 'build_app' },
  ]);
  const stages = filterStagesWithWorkItems(
    ['idea_gate', 'build_app', 'go_live'],
    grouped
  );
  assert.deepStrictEqual(
    stages.map((s) => s.stageId),
    ['build_app', 'go_live']
  );
});

test('determineAdvanceMode returns decide when awaiting input', () => {
  const mode = determineAdvanceMode({
    workItem: { state: 'awaiting_input', pendingInput: { kind: 'approval' } },
    stageDef: sampleStage,
    takenOver: false,
  });
  assert.strictEqual(mode, 'decide');
});

test('determineAdvanceMode suggests take_over for running agent stage', () => {
  const mode = determineAdvanceMode({
    workItem: { state: 'running' },
    stageDef: sampleStage,
    takenOver: false,
  });
  assert.strictEqual(mode, 'take_over');
});

test('determineAdvanceMode allows report after take over', () => {
  const mode = determineAdvanceMode({
    workItem: { state: 'running' },
    stageDef: sampleStage,
    takenOver: true,
  });
  assert.strictEqual(mode, 'report');
});

test('buildReportPayload shapes factory report body', () => {
  const body = buildReportPayload({
    stageRun: 'wi-1-3',
    artifacts: { spec: 'done' },
  });
  assert.deepStrictEqual(body, {
    stage_run: 'wi-1-3',
    outcome: 'success',
    artifacts: { spec: 'done' },
  });
});

test('resolvePluginParam unwraps Port widget param objects', () => {
  assert.strictEqual(resolvePluginParam({ factory_line: { value: 'mvp_fast' } }, 'factory_line'), 'mvp_fast');
  assert.strictEqual(resolvePluginParam({ factory_line: 'bugs' }, 'factory_line'), 'bugs');
});

test('normalizePortApiBase ensures /v1 suffix', () => {
  assert.strictEqual(normalizePortApiBase('https://api.getport.io'), 'https://api.getport.io/v1');
  assert.strictEqual(normalizePortApiBase('https://api.us.port.io/v1'), 'https://api.us.port.io/v1');
});

test('workItemActionPath builds factory routes', () => {
  assert.strictEqual(workItemActionPath('wi-1', 'decision'), '/factory/work-items/wi-1/decision');
  assert.strictEqual(workItemActionPath('wi-1', 'report'), '/factory/work-items/wi-1/report');
});

test('isHumanHeldOpenTry detects person-held try', () => {
  const held = isHumanHeldOpenTry(
  {
      workItem: { identifier: 'a', latestStageRun: 'a-1' },
      stageRuns: [{ identifier: 'a-1', humanInterventions: 1, state: 'running' }],
    },
    'dev@example.com'
  );
  assert.strictEqual(held, true);
});

test('buildDecisionPayload includes checkpoint metadata', () => {
  const body = buildDecisionPayload({
    pendingInput: { stageRun: 'wi-2-1', checkpoint: 'product_approves_idea' },
    decision: 'approve',
    notes: 'Looks good',
  });
  assert.strictEqual(body.decision, 'approve');
  assert.strictEqual(body.checkpoint, 'product_approves_idea');
  assert.strictEqual(body.notes, 'Looks good');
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