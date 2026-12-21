// Core logic for the MVP factory launch widget (browser + node tests).

const SUPPORTED_IMAGE_MIME = new Set([
  'image/png',
  'image/jpeg',
  'image/gif',
  'image/webp',
  'image/apng',
  'image/avif',
]);

const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
const MAX_TEXT_ATTACHMENT_BYTES = 200 * 1024;

function resolvePluginParam(params, key) {
  if (!params || key == null) return undefined;
  const raw = params[key];
  if (raw === undefined || raw === null) return undefined;
  if (typeof raw === 'object' && Object.prototype.hasOwnProperty.call(raw, 'value')) {
    return raw.value;
  }
  return raw;
}

function normalizePortApiBase(baseUrl) {
  if (!baseUrl || typeof baseUrl !== 'string') return null;
  let base = baseUrl.replace(/\/$/, '');
  if (!/\/v1$/i.test(base)) {
    base += '/v1';
  }
  return base;
}

/**
 * Build a Port app link to open the work item (relative path works inside the Port shell).
 */
function buildWorkItemPortUrl(workItemIdentifier, blueprintIdentifier) {
  if (!workItemIdentifier) return null;
  const bp = blueprintIdentifier || '_factory_work_item';
  const entityRoute = bp.replace(/[^A-Za-z0-9_]/g, '_') + 'Entity';
  return '/' + entityRoute + '?identifier=' + encodeURIComponent(workItemIdentifier);
}

function buildWorkItemPortAbsoluteUrl(portAppOrigin, workItemIdentifier, blueprintIdentifier) {
  const relative = buildWorkItemPortUrl(workItemIdentifier, blueprintIdentifier);
  if (!relative) return null;
  const origin =
    portAppOrigin && typeof portAppOrigin === 'string'
      ? portAppOrigin.replace(/\/$/, '')
      : 'https://app.port.io';
  return origin + relative;
}

function guessPortAppOrigin(apiBaseUrl) {
  if (!apiBaseUrl || typeof apiBaseUrl !== 'string') return 'https://app.port.io';
  try {
    const u = new URL(apiBaseUrl.replace(/\/v1\/?$/i, ''));
    if (u.hostname.includes('api.us.port.io')) return 'https://app.us.port.io';
    if (u.hostname.includes('api.port.io')) return 'https://app.port.io';
  } catch {
    /* ignore */
  }
  return 'https://app.port.io';
}

function validateLaunchForm(fields) {
  const errors = [];
  const title = (fields?.title ?? '').trim();
  const instructions = (fields?.instructions ?? '').trim();
  if (!title) errors.push('Title is required.');
  if (!instructions) errors.push('Instructions are required.');
  const factoryLine = (fields?.factoryLine ?? '').trim();
  if (!factoryLine) errors.push('Factory line is not configured.');
  return { ok: errors.length === 0, errors, title, instructions, factoryLine };
}

function buildCreateWorkItemBody({ title, instructions, descriptionMarkdown, factoryLine, requestedBy }) {
  const body = {
    line: factoryLine,
    title,
    description: descriptionMarkdown || instructions,
  };
  if (requestedBy) body.requested_by = requestedBy;
  return body;
}

function appendAttachmentSection(baseMarkdown, attachmentBlocks) {
  let md = baseMarkdown || '';
  if (!attachmentBlocks?.length) return md;
  md += '\n\n## Attachments\n\n';
  for (const block of attachmentBlocks) {
    md += block + '\n\n';
  }
  return md.trim();
}

function formatTextAttachmentMarkdown(fileName, textContent) {
  const safeName = fileName.replace(/`/g, "'");
  const fence = '```';
  return '### `' + safeName + '`\n\n' + fence + '\n' + textContent + '\n' + fence;
}

function classifyFileForAttachment({ name, type, size }) {
  const mime = type || 'application/octet-stream';
  if (SUPPORTED_IMAGE_MIME.has(mime)) {
    if (size > MAX_IMAGE_BYTES) {
      return {
        kind: 'skip',
        reason: name + ' exceeds the 10 MB image limit.',
      };
    }
    return { kind: 'image', mime };
  }
  const lower = (name || '').toLowerCase();
  const textLike =
    mime.startsWith('text/') ||
    mime === 'application/json' ||
    mime === 'application/xml' ||
    lower.endsWith('.md') ||
    lower.endsWith('.txt') ||
    lower.endsWith('.json') ||
    lower.endsWith('.yaml') ||
    lower.endsWith('.yml');
  if (textLike) {
    if (size > MAX_TEXT_ATTACHMENT_BYTES) {
      return {
        kind: 'skip',
        reason: name + ' is too large to embed as text (max 200 KB).',
      };
    }
    return { kind: 'text' };
  }
  return {
    kind: 'skip',
    reason:
      name +
      ' (' +
      mime +
      ') cannot be uploaded via the Port markdown image API. Use PNG/JPEG/GIF/WebP or paste text into Instructions.',
  };
}

function factoryCreateWorkItemPath() {
  return '/factory/work-items';
}

function markdownImageUploadUrlPath() {
  return '/assets/markdown/upload-url';
}

function markdownImageFinalizePath() {
  return '/assets/markdown/finalize';
}

const api = {
  SUPPORTED_IMAGE_MIME,
  MAX_IMAGE_BYTES,
  MAX_TEXT_ATTACHMENT_BYTES,
  resolvePluginParam,
  normalizePortApiBase,
  buildWorkItemPortUrl,
  buildWorkItemPortAbsoluteUrl,
  guessPortAppOrigin,
  validateLaunchForm,
  buildCreateWorkItemBody,
  appendAttachmentSection,
  formatTextAttachmentMarkdown,
  classifyFileForAttachment,
  factoryCreateWorkItemPath,
  markdownImageUploadUrlPath,
  markdownImageFinalizePath,
};

if (typeof module !== 'undefined' && module.exports) {
  module.exports = api;
} else {
  globalThis.LaunchMvpLogic = api;
}