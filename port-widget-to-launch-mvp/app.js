(function () {
  const {
    validateLaunchForm,
    buildCreateWorkItemBody,
    appendAttachmentSection,
    formatTextAttachmentMarkdown,
    classifyFileForAttachment,
    resolvePluginParam,
    normalizePortApiBase,
    buildWorkItemPortUrl,
    buildWorkItemPortAbsoluteUrl,
    guessPortAppOrigin,
    factoryCreateWorkItemPath,
    markdownImageUploadUrlPath,
    markdownImageFinalizePath,
  } = globalThis.LaunchMvpLogic;
  const PortHost = globalThis.LaunchMvpPortHost;

  const pluginLoading = document.getElementById('plugin-loading');
  const appScreen = document.getElementById('app-screen');
  const standaloneHint = document.getElementById('standalone-hint');
  const form = document.getElementById('launch-form');
  const titleInput = document.getElementById('title');
  const instructionsInput = document.getElementById('instructions');
  const fileInput = document.getElementById('attachments');
  const fileList = document.getElementById('file-list');
  const submitBtn = document.getElementById('submit-btn');
  const formError = document.getElementById('form-error');
  const successPanel = document.getElementById('success-panel');
  const successLink = document.getElementById('success-link');
  const successMeta = document.getElementById('success-meta');
  const lineLabel = document.getElementById('line-label');

  const state = {
    auth: null,
    factoryLine: null,
    workItemBlueprint: '_factory_work_item',
    pendingFiles: [],
    host: null,
  };

  function show(el, visible) {
    if (!el) return;
    el.hidden = !visible;
  }

  function setFormError(msg) {
    formError.textContent = msg || '';
    formError.style.display = msg ? 'block' : 'none';
  }

  function renderFileList() {
    fileList.innerHTML = '';
    for (let i = 0; i < state.pendingFiles.length; i += 1) {
      const file = state.pendingFiles[i];
      const li = document.createElement('li');
      const label = document.createElement('span');
      label.textContent = file.name + ' (' + Math.round(file.size / 1024) + ' KB)';
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.textContent = 'Remove';
      remove.addEventListener('click', () => {
        state.pendingFiles.splice(i, 1);
        renderFileList();
      });
      li.appendChild(label);
      li.appendChild(remove);
      fileList.appendChild(li);
    }
  }

  async function portFetch(path, options) {
    const base = state.auth.apiBase;
    const headers = {
      Authorization: 'Bearer ' + state.auth.accessToken,
      'Content-Type': 'application/json',
      ...(options?.headers || {}),
    };
    const res = await fetch(base + path, { ...options, headers });
    const text = await res.text();
    let data;
    try {
      data = text ? JSON.parse(text) : {};
    } catch {
      data = { raw: text };
    }
    if (!res.ok) {
      const msg = data?.message || data?.error || res.statusText || 'Request failed';
      throw new Error(msg);
    }
    return data;
  }

  async function uploadImageToMarkdown(file) {
    const init = await portFetch(markdownImageUploadUrlPath(), {
      method: 'POST',
      body: JSON.stringify({
        contentType: file.type,
        size: file.size,
      }),
    });
    const payload = init.data || init;
    const uploadUrl = payload.url || payload.uploadUrl;
    const fields = payload.fields || {};
    const key = payload.key;
    const name = payload.name;
    if (!uploadUrl || !key || !name) {
      throw new Error('Unexpected upload-url response for ' + file.name);
    }

    const formData = new FormData();
    for (const [k, v] of Object.entries(fields)) {
      formData.append(k, v);
    }
    formData.append('file', file);

    const uploadRes = await fetch(uploadUrl, { method: 'POST', body: formData });
    if (!uploadRes.ok) {
      throw new Error('Upload failed for ' + file.name + ' (' + uploadRes.status + ')');
    }

    const finalized = await portFetch(markdownImageFinalizePath(), {
      method: 'POST',
      body: JSON.stringify({
        key,
        name,
        altText: file.name,
      }),
    });
    const finData = finalized.data || finalized;
    if (finData.markdown) return finData.markdown;
    if (finData.url) return '![' + file.name + '](' + finData.url + ')';
    throw new Error('Finalize did not return markdown for ' + file.name);
  }

  async function readFileAsText(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result ?? ''));
      reader.onerror = () => reject(reader.error || new Error('Failed to read ' + file.name));
      reader.readAsText(file);
    });
  }

  async function buildDescriptionWithAttachments(instructions) {
    const blocks = [];
    const skips = [];
    for (const file of state.pendingFiles) {
      const kind = classifyFileForAttachment({
        name: file.name,
        type: file.type,
        size: file.size,
      });
      if (kind.kind === 'skip') {
        skips.push(kind.reason);
        continue;
      }
      if (kind.kind === 'image') {
        blocks.push(await uploadImageToMarkdown(file));
        continue;
      }
      if (kind.kind === 'text') {
        const text = await readFileAsText(file);
        blocks.push(formatTextAttachmentMarkdown(file.name, text));
      }
    }
    const md = appendAttachmentSection(instructions, blocks);
    return { markdown: md, skips };
  }

  async function createWorkItem(descriptionMarkdown, title, requestedBy) {
    const body = buildCreateWorkItemBody({
      title,
      instructions: instructionsInput.value,
      descriptionMarkdown,
      factoryLine: state.factoryLine,
      requestedBy,
    });
    return portFetch(factoryCreateWorkItemPath(), {
      method: 'POST',
      body: JSON.stringify(body),
    });
  }

  function applyHostConfig(hostState) {
    state.host = hostState;
    const line = resolvePluginParam(hostState.params, 'factory_line');
    const blueprint = resolvePluginParam(hostState.params, 'work_item_blueprint');
    if (blueprint) state.workItemBlueprint = blueprint;
    state.factoryLine = line || state.factoryLine;
    if (lineLabel) {
      lineLabel.textContent = line
        ? 'Requests launch on factory line “' + line + '”.'
        : 'Configure the factory_line widget parameter in Port.';
    }
    if (hostState.ready && hostState.token && hostState.portApiBaseUrl) {
      state.auth = {
        accessToken: hostState.token,
        apiBase: normalizePortApiBase(hostState.portApiBaseUrl),
      };
      show(pluginLoading, false);
      show(appScreen, true);
      show(standaloneHint, false);
    }
  }

  function initStandaloneDemo() {
    show(standaloneHint, true);
    show(pluginLoading, false);
    show(appScreen, true);
    state.factoryLine = state.factoryLine || 'mvp_fast';
    if (lineLabel) {
      lineLabel.textContent =
        'Standalone preview: filing is disabled until the plugin runs inside Port with a user token.';
    }
    submitBtn.disabled = true;
  }

  fileInput?.addEventListener('change', () => {
    const picked = [...(fileInput.files || [])];
    for (const file of picked) {
      state.pendingFiles.push(file);
    }
    fileInput.value = '';
    renderFileList();
  });

  form?.addEventListener('submit', async (event) => {
    event.preventDefault();
    setFormError('');
    show(successPanel, false);

    const validation = validateLaunchForm({
      title: titleInput.value,
      instructions: instructionsInput.value,
      factoryLine: state.factoryLine,
    });
    if (!validation.ok) {
      setFormError(validation.errors.join(' '));
      return;
    }
    if (!state.auth?.accessToken) {
      setFormError('Connect inside Port to submit (host token required).');
      return;
    }

    submitBtn.disabled = true;
    submitBtn.textContent = 'Launching…';

    try {
      const { markdown, skips } = await buildDescriptionWithAttachments(validation.instructions);
      const requestedBy = state.host?.user?.email || state.host?.user?.mainEmail;
      const result = await createWorkItem(markdown, validation.title, requestedBy);
      const workItem = result.workItem || result.data?.workItem;
      if (!workItem?.identifier) {
        throw new Error('Work item created but response had no identifier.');
      }

      const relativeUrl = buildWorkItemPortUrl(workItem.identifier, state.workItemBlueprint);
      const appOrigin = guessPortAppOrigin(state.auth.apiBase);
      const absoluteUrl = buildWorkItemPortAbsoluteUrl(
        appOrigin,
        workItem.identifier,
        state.workItemBlueprint
      );

      successLink.href = relativeUrl;
      successLink.textContent = workItem.title || workItem.identifier;
      let meta =
        'Work item **' +
        workItem.identifier +
        '** on line **' +
        (workItem.line || state.factoryLine) +
        '**.';
      if (skips.length) {
        meta += ' Some files were not attached: ' + skips.join(' ');
      }
      successMeta.textContent = meta.replace(/\*\*/g, '');
      show(successPanel, true);
      form.reset();
      state.pendingFiles = [];
      renderFileList();
    } catch (err) {
      setFormError(err.message || String(err));
    } finally {
      submitBtn.disabled = !state.auth?.accessToken;
      submitBtn.textContent = 'Launch request';
    }
  });

  if (PortHost.isEmbedded()) {
    show(pluginLoading, true);
    show(appScreen, false);
    PortHost.subscribe(applyHostConfig);
  } else {
    initStandaloneDemo();
  }
})();