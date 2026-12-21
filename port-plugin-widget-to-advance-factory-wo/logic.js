// Core logic for the factory work-item advance widget (browser + node tests).

const OPEN_STATES = new Set(['queued', 'running', 'awaiting_input', 'failed']);

function normalizeStage(stage) {
  if (!stage) return null;
  return {
    identifier: stage.identifier,
    title: stage.title || stage.identifier,
    executor: stage.executor,
    outputs: stage.outputs || null,
    checkpoints: stage.checkpoints || [],
    allow_take_over:
      stage.allow_take_over !== undefined
        ? stage.allow_take_over
        : stage.allowTakeOver !== false,
    max_tries: stage.max_tries ?? stage.maxTries,
  };
}

function parseOutputArtifactKeys(outputsMarkdown) {
  if (!outputsMarkdown || typeof outputsMarkdown !== 'string') return [];
  const keys = [];
  const re = /`([a-zA-Z0-9_-]+)`/g;
  let match;
  while ((match = re.exec(outputsMarkdown)) !== null) {
    keys.push(match[1]);
  }
  return [...new Set(keys)];
}

function mergeSchemaProperties(target, source) {
  if (!source || typeof source !== 'object') return;
  if (source.properties && typeof source.properties === 'object') {
    target.properties = { ...target.properties, ...source.properties };
  }
  if (Array.isArray(source.required)) {
    const set = new Set(target.required || []);
    for (const key of source.required) set.add(key);
    target.required = [...set];
  }
}

/**
 * Build a JSON Schema for artifacts this stage must hand over (output schema checkpoints).
 */
function extractOutputArtifactSchema(stage) {
  const normalized = normalizeStage(stage) || { checkpoints: [], outputs: null };
  const merged = { type: 'object', properties: {}, required: [] };

  for (const cp of normalized.checkpoints) {
    const on = cp.on;
    const type = cp.type;
    if (on === 'output' && type === 'schema' && cp.schema) {
      mergeSchemaProperties(merged, cp.schema);
    }
  }

  if (!Object.keys(merged.properties).length) {
    const keys = parseOutputArtifactKeys(normalized.outputs);
    for (const key of keys) {
      merged.properties[key] = { type: 'string', title: key };
    }
    merged.required = keys.slice();
  }

  return merged;
}

function coerceArtifactValue(schema, raw) {
  if (schema?.type === 'boolean') {
    if (raw === true || raw === false) return raw;
    if (raw === 'true') return true;
    if (raw === 'false') return false;
    return Boolean(raw);
  }
  if (schema?.type === 'number' || schema?.type === 'integer') {
    if (raw === '' || raw === null || raw === undefined) return null;
    const num = Number(raw);
    return Number.isFinite(num) ? num : raw;
  }
  return raw;
}

function buildArtifactsFromForm(schema, formValues) {
  const properties = schema?.properties || {};
  const required = schema?.required || [];
  const artifacts = {};

  for (const [key, propSchema] of Object.entries(properties)) {
    const raw = formValues[key];
    const empty =
      raw === undefined ||
      raw === null ||
      (typeof raw === 'string' && raw.trim() === '');
    if (empty) {
      if (required.includes(key)) {
        throw new Error('Missing required artifact: ' + key);
      }
      continue;
    }
    artifacts[key] = coerceArtifactValue(propSchema, raw);
  }

  return artifacts;
}

function groupWorkItemsByStage(workItems) {
  const map = new Map();
  for (const item of workItems) {
    const stageId =
      item.stageId ||
      item.stage ||
      item.relations?.stage?.identifier ||
      item.stageIdentifier ||
      'unknown';
    if (!map.has(stageId)) map.set(stageId, []);
    map.get(stageId).push(item);
  }
  return map;
}

function filterStagesWithWorkItems(stageOrder, workItemsByStage) {
  const order = Array.isArray(stageOrder) ? stageOrder : [];
  const seen = new Set();
  const result = [];

  for (const stageId of order) {
    const items = workItemsByStage.get(stageId);
    if (items && items.length) {
      result.push({ stageId, workItems: items });
      seen.add(stageId);
    }
  }

  for (const [stageId, items] of workItemsByStage.entries()) {
    if (!seen.has(stageId) && items.length) {
      result.push({ stageId, workItems: items });
    }
  }

  return result;
}

function isOpenWorkItemState(state) {
  return OPEN_STATES.has(state);
}

function findStageDefinition(factoryLine, stageId) {
  if (!factoryLine || !stageId) return null;
  const stages = factoryLine.stages || [];
  const raw = stages.find((s) => s.identifier === stageId);
  return normalizeStage(raw);
}

/**
 * What the UI should offer for advancing this work item.
 */
function determineAdvanceMode({ workItem, stageDef, takenOver }) {
  if (!workItem) return 'none';

  if (workItem.state === 'awaiting_input' && workItem.pendingInput) {
    return 'decide';
  }

  const stage = normalizeStage(stageDef);
  const schema = extractOutputArtifactSchema(stage);
  const hasArtifacts = Object.keys(schema.properties || {}).length > 0;
  const allowTakeOver = stage?.allow_take_over !== false;

  if (hasArtifacts) {
    if (takenOver || stage?.executor === 'human') return 'report';
    if (workItem.state === 'running' || workItem.state === 'failed') {
      if (allowTakeOver) return 'take_over';
    }
    if (workItem.state === 'failed') return 'take_over';
  }

  if (workItem.state === 'queued') return 'queued';
  if (workItem.state === 'running') return 'wait_executor';
  if (workItem.state === 'failed') return 'failed';
  return 'none';
}

function buildReportPayload({ stageRun, artifacts, outcome = 'success', reason }) {
  const body = {
    stage_run: stageRun,
    outcome,
    artifacts: artifacts || {},
  };
  if (outcome === 'failed' && reason) body.reason = reason;
  return body;
}

function buildDecisionPayload({ pendingInput, decision, notes, fields, stageRun }) {
  const body = {
    decision,
    stage_run: stageRun || pendingInput?.stageRun,
    checkpoint: pendingInput?.checkpoint,
  };
  if (notes) body.notes = notes;
  if (fields && Object.keys(fields).length) body.fields = fields;
  return body;
}

/** Port plugin params may be raw values or { type, value } wrappers from the host. */
function resolvePluginParam(params, key) {
  if (!params || key == null) return undefined;
  const raw = params[key];
  if (raw === undefined || raw === null) return undefined;
  if (typeof raw === 'object' && Object.prototype.hasOwnProperty.call(raw, 'value')) {
    return raw.value;
  }
  return raw;
}

/** Normalize host baseUrl to .../v1 for factory routes. */
function normalizePortApiBase(baseUrl) {
  if (!baseUrl || typeof baseUrl !== 'string') return null;
  let base = baseUrl.replace(/\/$/, '');
  if (!/\/v1$/i.test(base)) {
    base += '/v1';
  }
  return base;
}

/**
 * Factory HTTP paths (decision/retry are in public API reference; take-over/report match Port MCP factory tools).
 */
const FACTORY_WORK_ITEM_ACTIONS = {
  decision: 'decision',
  retry: 'retry',
  takeOver: 'take-over',
  report: 'report',
};

function workItemActionPath(workItemId, action) {
  const suffix = FACTORY_WORK_ITEM_ACTIONS[action];
  if (!suffix) throw new Error('Unknown factory action: ' + action);
  return '/factory/work-items/' + encodeURIComponent(workItemId) + '/' + suffix;
}

function isHumanHeldOpenTry(workItemDetail, userEmail) {
  if (!workItemDetail) return false;
  const wi = workItemDetail.workItem || workItemDetail;
  const stageRuns = workItemDetail.stageRuns || [];
  const openId =
    workItemDetail.stage?.openStageRun ||
    wi.latestStageRun ||
    workItemDetail.openStageRun;
  const openRun =
    stageRuns.find((sr) => sr.identifier === openId) ||
    (workItemDetail.stageRun?.identifier === openId ? workItemDetail.stageRun : null);
  if (!openRun) return false;
  if (openRun.humanInterventions > 0) return true;
  if (userEmail && openRun.workedBy === userEmail) return true;
  const stageDef = workItemDetail.stage;
  if (stageDef?.executor === 'human' && openRun.state === 'running') return true;
  return false;
}

function mapSearchEntityToWorkItemSummary(entity) {
  const relStage = entity.relations?.stage;
  const stageId =
    (relStage && typeof relStage === 'object' ? relStage.identifier : relStage) || null;
  const props = entity.properties || {};
  return {
    identifier: entity.identifier,
    title: entity.title || entity.identifier,
    state: props.state || entity.state,
    stageId,
    progress: props.progress || entity.progress,
  };
}

const api = {
  OPEN_STATES,
  FACTORY_WORK_ITEM_ACTIONS,
  normalizeStage,
  parseOutputArtifactKeys,
  extractOutputArtifactSchema,
  coerceArtifactValue,
  buildArtifactsFromForm,
  groupWorkItemsByStage,
  filterStagesWithWorkItems,
  isOpenWorkItemState,
  findStageDefinition,
  determineAdvanceMode,
  buildReportPayload,
  buildDecisionPayload,
  resolvePluginParam,
  normalizePortApiBase,
  workItemActionPath,
  isHumanHeldOpenTry,
  mapSearchEntityToWorkItemSummary,
};

if (typeof module !== 'undefined' && module.exports) {
  module.exports = api;
} else {
  globalThis.FactoryAdvanceLogic = api;
}