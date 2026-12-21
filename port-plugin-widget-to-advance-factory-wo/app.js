(function () {
  const SESSION_KEY = 'factory-advance-session';
  const {
    defaultApiBase,
    artifactFieldsFromStage,
    getOutputSchema,
    decisionFieldsFromPendingInput,
    validateArtifacts,
    artifactsFromForm,
    groupWorkItemsByStage,
    mapEntityToWorkItemSummary,
    reportRequestBody,
    decisionRequestBody,
    inputControlType,
    pendingInputMode,
  } = globalThis.FactoryAdvanceLogic;

  const signInScreen = document.getElementById('sign-in-screen');
  const appScreen = document.getElementById('app-screen');
  const signInForm = document.getElementById('sign-in-form');
  const signInError = document.getElementById('sign-in-error');
  const signOutBtn = document.getElementById('sign-out-btn');
  const stageList = document.getElementById('stage-list');
  const stageEmpty = document.getElementById('stage-empty');
  const refreshBtn = document.getElementById('refresh-btn');
  const globalStatus = document.getElementById('global-status');
  const detailPanel = document.getElementById('detail-panel');
  const detailTitle = document.getElementById('detail-title');
  const detailSubtitle = document.getElementById('detail-subtitle');
  const detailMeta = document.getElementById('detail-meta');
  const formHeading = document.getElementById('form-heading');
  const formDescription = document.getElementById('form-description');
  const advanceForm = document.getElementById('advance-form');
  const artifactFormWrap = document.getElementById('artifact-form-wrap');
  const approvalWrap = document.getElementById('approval-wrap');
  const approvalMessage = document.getElementById('approval-message');
  const approvalForm = document.getElementById('approval-form');
  const approveBtn = document.getElementById('approve-btn');
  const rejectBtn = document.getElementById('reject-btn');
  const answerBtn = document.getElementById('answer-btn');
  const continueBtn = document.getElementById('continue-btn');
  const saveDraftBtn = document.getElementById('save-draft-btn');
  const submitSuccessBtn = document.getElementById('submit-success-btn');
  const submitFailedBtn = document.getElementById('submit-failed-btn');
  const formStatus = document.getElementById('form-status');
  const approvalStatus = document.getElementById('approval-status');

  let session = null;
  let stageGroups = [];
  let selectedStageId = null;
  let selectedWorkItemId = null;
  let currentWorkItem = null;
  let currentFields = [];

  function loadSession() {
    try {
      const raw = sessionStorage.getItem(SESSION_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }

  function saveSession(next) {
    session = next;
    if (next) {
      sessionStorage.setItem(SESSION_KEY, JSON.stringify(next));
    } else {
      sessionStorage.removeItem(SESSION_KEY);
    }
  }

  function showApp(signedIn) {
    signInScreen.hidden = signedIn;
    appScreen.hidden = !signedIn;
  }

  function setGlobalError(message) {
    if (!message) {
      globalStatus.hidden = true;
      globalStatus.textContent = '';
      return;
    }
    globalStatus.hidden = false;
    globalStatus.textContent = message;
  }

  function setInlineStatus(el, message, isError) {
    if (!message) {
      el.hidden = true;
      el.textContent = '';
      el.className = '';
      return;
    }
    el.hidden = false;
    el.textContent = message;
    el.className = isError ? 'error' : 'success';
  }

  async function portFetch(path, options) {
    const base = session.apiBase.replace(/\/$/, '');
    const url = path.startsWith('http') ? path : `${base}${path.startsWith('/') ? '' : '/'}${path}`;
    const headers = {
      Authorization: `Bearer ${session.accessToken}`,
      'Content-Type': 'application/json',
      ...(options && options.headers),
    };
    const res = await fetch(url, { ...options, headers });
    const text = await res.text();
    let data = null;
    try {
      data = text ? JSON.parse(text) : null;
    } catch {
      data = { raw: text };
    }
    if (!res.ok) {
      const msg =
        (data && (data.message || data.error)) ||
        `Request failed (${res.status})`;
      throw new Error(msg);
    }
    return data;
  }

  async function authenticateWithCredentials(region, clientId, clientSecret) {
    const apiBase = defaultApiBase(region);
    const res = await fetch(`${apiBase}/auth/access_token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ clientId, clientSecret }),
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.message || 'Authentication failed');
    }
    return { apiBase, accessToken: data.accessToken };
  }

  async function searchActiveWorkItems() {
    const stateQuery = {
      combinator: 'or',
      rules: [
        { property: 'state', operator: '=', value: 'running' },
        { property: 'state', operator: '=', value: 'awaiting_input' },
      ],
    };
    const rules = [
      { property: '$blueprint', operator: '=', value: '_factory_work_item' },
      stateQuery,
    ];
    if (session.lineFilter) {
      rules.push({ property: 'line', operator: '=', value: session.lineFilter });
    }

    const result = await portFetch('/entities/search', {
      method: 'POST',
      body: JSON.stringify({ query: { combinator: 'and', rules } }),
    });
    const entities = (result && result.entities) || [];
    return entities.map(mapEntityToWorkItemSummary);
  }

  async function fetchWorkItem(identifier) {
    return portFetch(`/factory/work-items/${encodeURIComponent(identifier)}`);
  }

  async function reportWorkItem(identifier, payload) {
    return portFetch(`/factory/work-items/${encodeURIComponent(identifier)}/report`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  async function decideWorkItem(identifier, payload) {
    return portFetch(`/factory/work-items/${encodeURIComponent(identifier)}/decision`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  function renderStageList() {
    stageList.innerHTML = '';
    if (!stageGroups.length) {
      stageEmpty.hidden = false;
      detailPanel.hidden = true;
      return;
    }
    stageEmpty.hidden = true;
    for (const group of stageGroups) {
      const li = document.createElement('li');
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'stage-btn' + (group.stageId === selectedStageId ? ' active' : '');
      const label = document.createElement('span');
      label.textContent = group.stageId;
      const badge = document.createElement('span');
      badge.className = 'badge';
      badge.textContent = String(group.workItems.length);
      btn.append(label, badge);
      btn.addEventListener('click', () => selectStage(group.stageId));
      li.appendChild(btn);
      stageList.appendChild(li);
    }
  }

  function stageGroup() {
    return stageGroups.find((g) => g.stageId === selectedStageId) || null;
  }

  function selectStage(stageId) {
    selectedStageId = stageId;
    const group = stageGroup();
    if (group && group.workItems.length) {
      selectWorkItem(group.workItems[0].identifier);
    } else {
      selectedWorkItemId = null;
      currentWorkItem = null;
      detailPanel.hidden = true;
    }
    renderStageList();
  }

  async function selectWorkItem(identifier) {
    selectedWorkItemId = identifier;
    setInlineStatus(formStatus, '', false);
    setInlineStatus(approvalStatus, '', false);
    detailPanel.hidden = false;
    detailTitle.textContent = 'Loading…';
    detailSubtitle.textContent = '';
    detailMeta.innerHTML = '';
    advanceForm.innerHTML = '';
    approvalForm.innerHTML = '';

    try {
      const payload = await fetchWorkItem(identifier);
      const wi = payload.workItem || payload;
      const stage = payload.stage;
      const artifacts = payload.artifacts || [];
      const pendingInput = payload.pendingInput;
      currentWorkItem = { wi, stage, artifacts, pendingInput, full: payload };

      detailTitle.textContent = wi.title || wi.identifier;
      detailSubtitle.textContent = `${wi.identifier} · ${wi.state}`;
      renderMeta(wi, stage, artifacts);

      renderWorkItemPicker();

      const pendingKind = pendingInputMode(pendingInput);
      if (pendingKind === 'approval' || pendingKind === 'question') {
        showApprovalForm(pendingInput, stage);
      } else {
        showArtifactForm(stage, artifacts);
      }
    } catch (err) {
      detailTitle.textContent = 'Failed to load work item';
      setInlineStatus(formStatus, err.message, true);
    }
    renderStageList();
  }

  function renderMeta(wi, stage, artifacts) {
    const rows = [
      ['Line', wi.line],
      ['Stage', wi.stage],
      ['State', wi.state],
      ['Assignee', wi.assignee || '—'],
      ['Requester', wi.requestedBy || '—'],
      ['Progress', wi.progress || '—'],
      ['Open try', stage && stage.openStageRun ? stage.openStageRun : '—'],
      ['Executor', stage && stage.executor ? stage.executor : '—'],
    ];
    detailMeta.innerHTML = '';
    for (const [label, value] of rows) {
      const dt = document.createElement('dt');
      dt.textContent = label;
      const dd = document.createElement('dd');
      dd.textContent = value == null ? '—' : String(value);
      detailMeta.append(dt, dd);
    }
    if (artifacts.length) {
      const dt = document.createElement('dt');
      dt.textContent = 'Artifacts';
      const dd = document.createElement('dd');
      dd.textContent = artifacts.map((a) => `${a.key} (${a.state})`).join(', ');
      detailMeta.append(dt, dd);
    }
  }

  function renderWorkItemPicker() {
    let existing = document.getElementById('work-item-pick');
    if (!existing) {
      existing = document.createElement('div');
      existing.id = 'work-item-pick';
      existing.className = 'work-item-pick';
      detailPanel.insertBefore(existing, detailMeta);
    }
    existing.innerHTML = '';
    const group = stageGroup();
    if (!group || group.workItems.length < 2) {
      existing.hidden = true;
      return;
    }
    existing.hidden = false;
    for (const item of group.workItems) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = item.identifier === selectedWorkItemId ? 'active' : '';
      btn.textContent = item.identifier;
      btn.addEventListener('click', () => selectWorkItem(item.identifier));
      existing.appendChild(btn);
    }
  }

  function artifactDefaults(artifacts, key) {
    const found = (artifacts || []).find((a) => a.key === key);
    if (!found || found.value == null) return '';
    if (typeof found.value === 'object') return JSON.stringify(found.value, null, 2);
    return String(found.value);
  }

  function renderField(parent, field, defaultValue) {
    const wrap = document.createElement('div');
    wrap.className = 'field';
    const lid = `field-${field.key}`;
    const label = document.createElement('label');
    label.setAttribute('for', lid);
    label.textContent = field.title + (field.required ? ' *' : '');
    wrap.appendChild(label);

    const controlType = inputControlType(field);
    let input;
    if (controlType === 'textarea') {
      input = document.createElement('textarea');
    } else if (controlType === 'checkbox') {
      input = document.createElement('input');
      input.type = 'checkbox';
      input.checked = defaultValue === 'true' || defaultValue === true;
    } else {
      input = document.createElement('input');
      input.type = controlType === 'number' ? 'number' : 'text';
    }
    input.id = lid;
    input.name = field.key;
    input.dataset.fieldKey = field.key;
    if (controlType !== 'checkbox') {
      input.value = defaultValue != null ? defaultValue : '';
    }
    wrap.appendChild(input);
    if (field.description) {
      const hint = document.createElement('p');
      hint.className = 'field-hint';
      hint.textContent = field.description;
      wrap.appendChild(hint);
    }
    parent.appendChild(wrap);
    return input;
  }

  function readFormValues(formEl, fields) {
    const values = {};
    for (const field of fields) {
      const el = formEl.querySelector(`[name="${CSS.escape(field.key)}"]`);
      if (!el) continue;
      if (el.type === 'checkbox') {
        values[field.key] = el.checked;
      } else {
        values[field.key] = el.value;
      }
    }
    return values;
  }

  function showArtifactForm(stage, artifacts) {
    approvalWrap.hidden = true;
    artifactFormWrap.hidden = false;
    currentFields = artifactFieldsFromStage(stage);
    const schema = getOutputSchema(stage);
    advanceForm.innerHTML = '';

    if (!currentFields.length) {
      formHeading.textContent = 'Report progress';
      formDescription.textContent =
        'This stage has no output schema checkpoint. You can still save progress or mark the try complete.';
      const notes = document.createElement('div');
      notes.className = 'field';
      notes.innerHTML =
        '<label for="freeform-notes">Notes (optional)</label><textarea id="freeform-notes" name="implementation"></textarea>';
      advanceForm.appendChild(notes);
      currentFields = [
        {
          key: 'implementation',
          type: 'string',
          format: 'markdown',
          title: 'Notes',
          required: false,
        },
      ];
    } else {
      formHeading.textContent = 'Artifacts for this stage';
      formDescription.textContent =
        'Fields are generated from the stage schema checkpoint so any agent or workflow stage is supported.';
      for (const field of currentFields) {
        renderField(advanceForm, field, artifactDefaults(artifacts, field.key));
      }
    }

    submitFailedBtn.hidden = false;
    advanceForm.dataset.schema = schema ? 'yes' : 'no';
  }

  function showApprovalForm(pendingInput, stage) {
    artifactFormWrap.hidden = true;
    approvalWrap.hidden = false;
    const { mode, fields } = decisionFieldsFromPendingInput(pendingInput);
    approvalMessage.textContent = pendingInput.review || pendingInput.title || stage.title || '';
    approvalForm.innerHTML = '';
    for (const field of fields) {
      renderField(approvalForm, field, '');
    }
    approveBtn.hidden = mode !== 'approval';
    rejectBtn.hidden = mode !== 'approval';
    answerBtn.hidden = mode !== 'question';
    continueBtn.hidden = mode !== 'question';
    approvalForm.dataset.checkpoint = pendingInput.checkpoint || '';
    approvalForm.dataset.stageRun = pendingInput.stageRun || (stage && stage.openStageRun) || '';
  }

  async function refreshStages() {
    setGlobalError('');
    try {
      const summaries = await searchActiveWorkItems();
      stageGroups = groupWorkItemsByStage(summaries);
      if (!stageGroups.length) {
        selectedStageId = null;
        selectedWorkItemId = null;
        renderStageList();
        return;
      }
      if (!selectedStageId || !stageGroups.some((g) => g.stageId === selectedStageId)) {
        selectedStageId = stageGroups[0].stageId;
      }
      renderStageList();
      const group = stageGroup();
      const stillThere =
        selectedWorkItemId &&
        group &&
        group.workItems.some((w) => w.identifier === selectedWorkItemId);
      const nextId = stillThere ? selectedWorkItemId : group.workItems[0].identifier;
      await selectWorkItem(nextId);
    } catch (err) {
      setGlobalError(err.message);
    }
  }

  async function submitReport(outcome) {
    if (!currentWorkItem) return;
    const wi = currentWorkItem.wi;
    const stage = currentWorkItem.stage;
    const stageRun = stage && stage.openStageRun;
    const raw = readFormValues(advanceForm, currentFields);
    const artifacts = artifactsFromForm(currentFields, raw);
    const schema = getOutputSchema(stage);

    if (outcome === 'success' && schema) {
      const errors = validateArtifacts(artifacts, schema);
      if (errors.length) {
        setInlineStatus(formStatus, errors.join(' '), true);
        return;
      }
    }

    let reason;
    if (outcome === 'failed') {
      reason = window.prompt('Reason for failure (required):');
      if (!reason) return;
    }

    const body = reportRequestBody({
      stageRun,
      outcome: outcome || undefined,
      artifacts,
      progress: outcome ? undefined : 'Draft saved from factory advance widget',
    });
    if (reason) body.reason = reason;

    saveDraftBtn.disabled = true;
    submitSuccessBtn.disabled = true;
    try {
      await reportWorkItem(wi.identifier, body);
      setInlineStatus(
        formStatus,
        outcome === 'success'
          ? 'Stage reported successfully.'
          : outcome === 'failed'
            ? 'Reported as failed.'
            : 'Draft saved.',
        false
      );
      await refreshStages();
    } catch (err) {
      setInlineStatus(formStatus, err.message, true);
    } finally {
      saveDraftBtn.disabled = false;
      submitSuccessBtn.disabled = false;
    }
  }

  async function submitDecision(decision) {
    if (!currentWorkItem) return;
    const wi = currentWorkItem.wi;
    const pending = currentWorkItem.pendingInput;
    const notesEl = approvalForm.querySelector('[name="notes"]');
    const notes = notesEl ? notesEl.value : '';
    const fields = {};
    for (const el of approvalForm.querySelectorAll('[data-field-key]')) {
      if (el.name === 'notes') continue;
      fields[el.name] = el.type === 'checkbox' ? String(el.checked) : el.value;
    }

    const body = decisionRequestBody({
      stageRun: approvalForm.dataset.stageRun || pending.stageRun,
      checkpoint: approvalForm.dataset.checkpoint || pending.checkpoint,
      decision,
      notes: notes || undefined,
      fields: Object.keys(fields).length ? fields : undefined,
    });

    try {
      await decideWorkItem(wi.identifier, body);
      setInlineStatus(approvalStatus, 'Decision sent.', false);
      await refreshStages();
    } catch (err) {
      setInlineStatus(approvalStatus, err.message, true);
    }
  }

  signInForm.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    signInError.hidden = true;
    const region = document.getElementById('api-region').value;
    const clientId = document.getElementById('client-id').value.trim();
    const clientSecret = document.getElementById('client-secret').value.trim();
    const lineFilter = document.getElementById('line-filter').value.trim();

    try {
      const auth = await authenticateWithCredentials(region, clientId, clientSecret);
      saveSession({
        apiBase: auth.apiBase,
        accessToken: auth.accessToken,
        lineFilter: lineFilter || null,
        source: 'credentials',
      });
      showApp(true);
      await refreshStages();
    } catch (err) {
      signInError.hidden = false;
      signInError.textContent = err.message;
    }
  });

  signOutBtn.addEventListener('click', () => {
    saveSession(null);
    showApp(false);
  });

  refreshBtn.addEventListener('click', () => refreshStages());
  saveDraftBtn.addEventListener('click', () => submitReport());
  submitSuccessBtn.addEventListener('click', () => submitReport('success'));
  submitFailedBtn.addEventListener('click', () => submitReport('failed'));
  approveBtn.addEventListener('click', () => submitDecision('approve'));
  rejectBtn.addEventListener('click', () => submitDecision('reject'));
  answerBtn.addEventListener('click', () => submitDecision('answer'));
  continueBtn.addEventListener('click', () => submitDecision('continue'));

  function initPortHostBridge() {
    window.addEventListener('message', (event) => {
      const data = event.data;
      if (!data || typeof data !== 'object') return;

      if (data.type === 'PLUGIN_DATA' && data.payload) {
        const payload = data.payload;
        const baseUrl = payload.baseUrl || payload.base_url;
        if (baseUrl && session) {
          session.apiBase = baseUrl.endsWith('/v1') ? baseUrl : `${baseUrl.replace(/\/$/, '')}/v1`;
          saveSession(session);
        }
        const params = payload.params || {};
        if (params.line && session) {
          session.lineFilter = params.line;
          saveSession(session);
        }
      }

      if (data.type === 'PORT_TOKEN' && data.payload && data.payload.token) {
        const token = data.payload.token;
        const apiBase =
          session && session.apiBase
            ? session.apiBase
            : defaultApiBase(document.getElementById('api-region').value);
        saveSession({
          apiBase,
          accessToken: token,
          lineFilter: (session && session.lineFilter) || null,
          source: 'port_host',
        });
        showApp(true);
        refreshStages();
      }
    });

    if (window.parent !== window) {
      window.parent.postMessage({ type: 'REQUEST_PORT_TOKEN' }, '*');
    }
  }

  session = loadSession();
  initPortHostBridge();
  if (session && session.accessToken) {
    showApp(true);
    refreshStages();
  } else {
    showApp(false);
  }
})();