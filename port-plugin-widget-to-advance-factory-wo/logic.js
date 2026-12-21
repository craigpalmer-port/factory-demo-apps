// Core logic for the factory work-item advance widget (browser + node tests).

const ACTIVE_STATES = new Set(['running', 'awaiting_input']);

function defaultApiBase(region) {
  if (region === 'us') return 'https://api.us.port.io/v1';
  return 'https://api.port.io/v1';
}

function findOutputSchemaCheckpoint(checkpoints) {
  if (!Array.isArray(checkpoints)) return null;
  for (const cp of checkpoints) {
    if (cp && cp.type === 'schema' && (!cp.on || cp.on === 'output')) return cp;
  }
  return null;
}

function buildFieldsFromSchema(schema) {
  if (!schema || typeof schema !== 'object') return [];
  const required = new Set(Array.isArray(schema.required) ? schema.required : []);
  const fields = [];
  const properties = schema.properties || {};
  for (const key of Object.keys(properties)) {
    const prop = properties[key] || {};
    const field = {
      key,
      type: prop.type || 'string',
      format: prop.format,
      title: prop.title || humanizeKey(key),
      description: prop.description || '',
      required: required.has(key),
      exposure: prop.exposure || 'userFacing',
    };
    fields.push(field);
  }
  return fields;
}

function humanizeKey(key) {
  return String(key)
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

function artifactFieldsFromStage(stage) {
  const cp = findOutputSchemaCheckpoint(stage && stage.checkpoints);
  if (!cp) return [];
  return buildFieldsFromSchema(cp.schema).filter((f) => f.exposure !== 'internal');
}

function artifactFieldsFromStageIncludingInternal(stage) {
  const cp = findOutputSchemaCheckpoint(stage && stage.checkpoints);
  if (!cp) return [];
  return buildFieldsFromSchema(cp.schema);
}

function getOutputSchema(stage) {
  const cp = findOutputSchemaCheckpoint(stage && stage.checkpoints);
  return cp && cp.schema ? cp.schema : null;
}

function pendingInputMode(pendingInput) {
  if (!pendingInput) return null;
  return pendingInput.kind || null;
}

function decisionFieldsFromPendingInput(pendingInput) {
  if (!pendingInput) {
    return { mode: null, fields: [], questions: [] };
  }
  const kind = pendingInput.kind;
  if (kind === 'approval') {
    return {
      mode: 'approval',
      fields: [
        {
          key: 'notes',
          type: 'string',
          format: 'markdown',
          title: 'Notes',
          description: 'Optional notes for the approver',
          required: false,
        },
      ],
      questions: [],
    };
  }
  if (kind === 'question') {
    const schema = pendingInput.schema || {};
    const fields = buildFieldsFromSchema(schema);
    const questions = Array.isArray(pendingInput.questions) ? pendingInput.questions : [];
    return { mode: 'question', fields, questions };
  }
  return { mode: kind, fields: [], questions: [] };
}

function coerceArtifactValue(field, raw) {
  if (raw === undefined || raw === null || raw === '') {
    return raw === '' ? '' : null;
  }
  switch (field.type) {
    case 'boolean':
      if (typeof raw === 'boolean') return raw;
      return raw === 'true' || raw === true;
    case 'number':
      return Number(raw);
    case 'array':
      if (Array.isArray(raw)) return raw;
      try {
        return JSON.parse(String(raw));
      } catch {
        return String(raw)
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean);
      }
    case 'object':
      if (typeof raw === 'object') return raw;
      try {
        return JSON.parse(String(raw));
      } catch {
        return null;
      }
    default:
      return String(raw);
  }
}

function validateArtifacts(artifacts, schema) {
  const errors = [];
  if (!schema) return errors;
  const required = Array.isArray(schema.required) ? schema.required : [];
  const properties = schema.properties || {};

  for (const key of required) {
    const val = artifacts[key];
    if (val === undefined || val === null || val === '') {
      errors.push(`Missing required field: ${key}`);
    }
  }

  for (const key of Object.keys(artifacts)) {
    const prop = properties[key];
    if (!prop) continue;
    const val = artifacts[key];
    if (val === undefined || val === null || val === '') continue;
    if (prop.format === 'url') {
      try {
        const parsed = new URL(String(val));
        if (!parsed.protocol.startsWith('http')) {
          errors.push(`${key} must be an http(s) URL`);
        }
      } catch {
        errors.push(`${key} must be a valid URL`);
      }
    }
    if (prop.type === 'boolean' && typeof val !== 'boolean') {
      errors.push(`${key} must be true or false`);
    }
    if (prop.type === 'number' && typeof val !== 'number') {
      errors.push(`${key} must be a number`);
    }
  }

  return errors;
}

function artifactsFromForm(fields, rawValues) {
  const artifacts = {};
  for (const field of fields) {
    const raw = rawValues[field.key];
    if (raw === undefined || raw === null || raw === '') continue;
    artifacts[field.key] = coerceArtifactValue(field, raw);
  }
  return artifacts;
}

function filterActiveWorkItemSummaries(items) {
  return (items || []).filter((item) => ACTIVE_STATES.has(item.state));
}

function groupWorkItemsByStage(items) {
  const groups = new Map();
  for (const item of items || []) {
    if (!item.stage || !ACTIVE_STATES.has(item.state)) continue;
    if (!groups.has(item.stage)) {
      groups.set(item.stage, { stageId: item.stage, workItems: [] });
    }
    groups.get(item.stage).workItems.push(item);
  }
  return [...groups.values()].sort((a, b) => a.stageId.localeCompare(b.stageId));
}

function buildActiveWorkItemsSearchBody(lineIdentifier) {
  const rules = [
    {
      combinator: 'or',
      rules: [
        { property: 'state', operator: '=', value: 'running' },
        { property: 'state', operator: '=', value: 'awaiting_input' },
      ],
    },
  ];
  if (lineIdentifier) {
    rules.push({ property: 'line', operator: '=', value: lineIdentifier });
  }
  return {
    combinator: 'and',
    rules,
  };
}

function mapEntityToWorkItemSummary(entity) {
  const p = entity.properties || {};
  return {
    identifier: entity.identifier,
    title: entity.title || entity.identifier,
    line: p.line,
    stage: p.stage,
    state: p.state,
    assignee: p.assignee,
    progress: p.progress,
  };
}

function reportRequestBody({ stageRun, outcome, artifacts, progress, reason }) {
  const body = {};
  if (stageRun) body.stage_run = stageRun;
  if (progress) body.progress = progress;
  if (outcome) body.outcome = outcome;
  if (reason) body.reason = reason;
  if (artifacts && Object.keys(artifacts).length > 0) body.artifacts = artifacts;
  return body;
}

function decisionRequestBody({ stageRun, checkpoint, decision, notes, fields }) {
  const body = {};
  if (stageRun) body.stage_run = stageRun;
  if (checkpoint) body.checkpoint = checkpoint;
  if (decision) body.decision = decision;
  if (notes != null && notes !== '') body.notes = notes;
  if (fields && Object.keys(fields).length > 0) body.fields = fields;
  return body;
}

function inputControlType(field) {
  if (field.type === 'boolean') return 'checkbox';
  if (field.format === 'markdown') return 'textarea';
  if (field.type === 'number') return 'number';
  if (field.type === 'array' || field.type === 'object') return 'textarea';
  return 'text';
}

const api = {
  ACTIVE_STATES,
  defaultApiBase,
  findOutputSchemaCheckpoint,
  buildFieldsFromSchema,
  artifactFieldsFromStage,
  artifactFieldsFromStageIncludingInternal,
  getOutputSchema,
  pendingInputMode,
  decisionFieldsFromPendingInput,
  coerceArtifactValue,
  validateArtifacts,
  artifactsFromForm,
  filterActiveWorkItemSummaries,
  groupWorkItemsByStage,
  buildActiveWorkItemsSearchBody,
  mapEntityToWorkItemSummary,
  reportRequestBody,
  decisionRequestBody,
  inputControlType,
};

if (typeof module !== 'undefined' && module.exports) {
  module.exports = api;
} else {
  globalThis.FactoryAdvanceLogic = api;
}