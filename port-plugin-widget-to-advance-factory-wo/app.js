(function () {
  const AUTH_KEY = 'factory-advance-auth';
  const {
    extractOutputArtifactSchema,
    buildArtifactsFromForm,
    groupWorkItemsByStage,
    filterStagesWithWorkItems,
    determineAdvanceMode,
    buildReportPayload,
    buildDecisionPayload,
    findStageDefinition,
    mapSearchEntityToWorkItemSummary,
    isOpenWorkItemState,
    resolvePluginParam,
    normalizePortApiBase,
    workItemActionPath,
    isHumanHeldOpenTry,
  } = globalThis.FactoryAdvanceLogic;
  const PortHost = globalThis.FactoryAdvancePortHost;

  const signInScreen = document.getElementById('sign-in-screen');
  const pluginLoading = document.getElementById('plugin-loading');
  const appScreen = document.getElementById('app-screen');
  const signInStandaloneHint = document.getElementById('sign-in-standalone-hint');
  const signInForm = document.getElementById('sign-in-form');
  const signInError = document.getElementById('sign-in-error');
  const signOutBtn = document.getElementById('sign-out-btn');
  const refreshBtn = document.getElementById('refresh-btn');
  const stageNav = document.getElementById('stage-nav');
  const noStages = document.getElementById('no-stages');
  const workItemList = document.getElementById('work-item-list');
  const stageTitle = document.getElementById('stage-title');
  const detailPanel = document.getElementById('detail-panel');
  const globalError = document.getElementById('global-error');
  const globalStatus = document.getElementById('global-status');
  const lineSubtitle = document.getElementById('line-subtitle');

  const state = {
    auth: null,
    factoryLine: null,
    stagesWithItems: [],
    summariesByStage: new Map(),
    selectedStageId: null,
    selectedWorkItemId: null,
    workItemDetail: null,
    takenOver: new Set(),
  };

  function loadAuth() {
    try {
      const raw = sessionStorage.getItem(AUTH_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }

  function saveAuth(auth) {
    sessionStorage.setItem(AUTH_KEY, JSON.stringify(auth));
  }

  function clearAuth() {
    sessionStorage.removeItem(AUTH_KEY);
  }

  function showGlobalError(msg) {
    globalError.textContent = msg || '';
    globalError.style.display = msg ? 'block' : 'none';
  }

  function showGlobalStatus(msg) {
    globalStatus.textContent = msg || '';
    globalStatus.style.display = msg ? 'block' : 'none';
  }

  async function portFetch(path, options) {
    const base = state.auth.apiBase.replace(/\/$/, '');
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

  async function authenticate(clientId, clientSecret, apiBase) {
    const res = await fetch(apiBase.replace(/\/$/, '') + '/auth/access_token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ clientId, clientSecret }),
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data?.message || 'Authentication failed');
    }
    return data.accessToken;
  }

  async function searchOpenWorkItems(lineId) {
    const query = {
      combinator: 'and',
      rules: [
        { relation: 'factory_line', operator: '=', value: lineId },
        {
          property: 'state',
          operator: 'in',
          value: ['queued', 'running', 'awaiting_input', 'failed'],
        },
      ],
    };
    const data = await portFetch('/blueprints/_factory_work_item/entities/search', {
      method: 'POST',
      body: JSON.stringify({
        query,
        limit: 200,
        include: ['$identifier', '$title', 'state', 'progress', 'stage'],
      }),
    });
    return (data.entities || [])
      .map(mapSearchEntityToWorkItemSummary)
      .filter((w) => isOpenWorkItemState(w.state));
  }

  async function getFactoryLine(lineId) {
    const data = await portFetch('/factory/lines/' + encodeURIComponent(lineId));
    return data.line || data;
  }

  async function getWorkItem(identifier) {
    const data = await portFetch('/factory/work-items/' + encodeURIComponent(identifier));
    return data;
  }

  async function takeOverWorkItem(identifier, guidance, workItemState) {
    const guidanceBody = guidance ? { guidance } : {};
    if (workItemState === 'failed') {
      return portFetch(workItemActionPath(identifier, 'retry'), {
        method: 'POST',
        body: JSON.stringify({ ...guidanceBody, do_it_myself: true }),
      });
    }
    return portFetch(workItemActionPath(identifier, 'takeOver'), {
      method: 'POST',
      body: JSON.stringify(guidanceBody),
    });
  }

  async function reportWorkItem(identifier, body) {
    return portFetch(workItemActionPath(identifier, 'report'), {
      method: 'POST',
      body: JSON.stringify(body),
    });
  }

  async function decideWorkItem(identifier, body) {
    return portFetch(workItemActionPath(identifier, 'decision'), {
      method: 'POST',
      body: JSON.stringify(body),
    });
  }

  function schemaFieldType(prop) {
    if (prop.type === 'boolean') return 'checkbox';
    if (prop.format === 'markdown') return 'textarea';
    if (prop.type === 'number' || prop.type === 'integer') return 'number';
    return 'text';
  }

  function renderSchemaForm(container, schema, prefix) {
    container.innerHTML = '';
    const properties = schema?.properties || {};
    const required = new Set(schema?.required || []);

    for (const [key, prop] of Object.entries(properties)) {
      const field = document.createElement('div');
      field.className = 'field';
      const label = document.createElement('label');
      const inputId = prefix + '-' + key;
      label.htmlFor = inputId;
      label.textContent =
        (prop.title || key) + (required.has(key) ? ' *' : '');
      field.appendChild(label);

      const inputType = schemaFieldType(prop);
      let input;
      if (inputType === 'checkbox') {
        input = document.createElement('input');
        input.type = 'checkbox';
        input.id = inputId;
        input.name = key;
      } else if (inputType === 'textarea') {
        input = document.createElement('textarea');
        input.id = inputId;
        input.name = key;
      } else {
        input = document.createElement('input');
        input.type = inputType;
        input.id = inputId;
        input.name = key;
      }
      if (prop.description) {
        input.placeholder = prop.description;
      }
      field.appendChild(input);
      if (prop.description) {
        const hint = document.createElement('p');
        hint.className = 'hint';
        hint.textContent = prop.description;
        field.appendChild(hint);
      }
      container.appendChild(field);
    }
  }

  function readFormValues(form) {
    const values = {};
    const elements = form.querySelectorAll('input, textarea, select');
    for (const el of elements) {
      if (!el.name) continue;
      if (el.type === 'checkbox') {
        values[el.name] = el.checked;
      } else {
        values[el.name] = el.value;
      }
    }
    return values;
  }

  function renderStageNav() {
    stageNav.innerHTML = '';
    if (!state.stagesWithItems.length) {
      noStages.hidden = false;
      return;
    }
    noStages.hidden = true;

    for (const block of state.stagesWithItems) {
      const li = document.createElement('li');
      const btn = document.createElement('button');
      const stageDef = findStageDefinition(state.factoryLine, block.stageId);
      const title = stageDef?.title || block.stageId;
      btn.textContent = title + ' (' + block.workItems.length + ')';
      btn.type = 'button';
      if (block.stageId === state.selectedStageId) btn.classList.add('active');
      btn.addEventListener('click', () => selectStage(block.stageId));
      li.appendChild(btn);
      stageNav.appendChild(li);
    }
  }

  function renderWorkItemList() {
    workItemList.innerHTML = '';
    const block = state.stagesWithItems.find((s) => s.stageId === state.selectedStageId);
    if (!block) {
      stageTitle.textContent = 'Select a stage';
      detailPanel.hidden = true;
      return;
    }
    const stageDef = findStageDefinition(state.factoryLine, block.stageId);
    stageTitle.textContent = (stageDef?.title || block.stageId) + ' — work items';

    for (const item of block.workItems) {
      const li = document.createElement('li');
      if (item.identifier === state.selectedWorkItemId) li.classList.add('selected');
      const title = document.createElement('p');
      title.className = 'work-item-title';
      title.textContent = item.title;
      const meta = document.createElement('p');
      meta.className = 'meta';
      meta.innerHTML =
        '<span class="status ' +
        item.state +
        '">' +
        item.state +
        '</span> · ' +
        item.identifier;
      if (item.progress) meta.textContent += ' — ' + item.progress;
      li.append(title, meta);
      li.addEventListener('click', () => selectWorkItem(item.identifier));
      workItemList.appendChild(li);
    }
  }

  async function selectWorkItem(identifier) {
    state.selectedWorkItemId = identifier;
    renderWorkItemList();
    detailPanel.hidden = false;
    showGlobalError('');
    showGlobalStatus('');

    const detail = await getWorkItem(identifier);
    state.workItemDetail = detail;
    renderWorkItemDetail();
  }

  function renderWorkItemDetail() {
    const data = state.workItemDetail;
    if (!data) return;
    const wi = data.workItem || data;
    const pendingInput = data.pendingInput;
    const stageInfo = data.stage || {};
    const stageId = wi.stage || stageInfo.identifier || state.selectedStageId;
    const stageDef = findStageDefinition(state.factoryLine, stageId);

    document.getElementById('detail-title').textContent = wi.title || wi.identifier;
    document.getElementById('detail-meta').textContent =
      wi.identifier +
      ' · state: ' +
      wi.state +
      (wi.progress ? ' · ' + wi.progress : '');
    document.getElementById('detail-progress').textContent = stageInfo.title
      ? 'Stage: ' + stageInfo.title + ' (try ' + (stageInfo.try || '?') + ')'
      : '';

    const review = document.getElementById('detail-review');
    if (pendingInput?.review) {
      review.hidden = false;
      review.textContent = pendingInput.review;
    } else {
      review.hidden = true;
    }

    const form = document.getElementById('advance-form');
    const actions = document.getElementById('detail-actions');
    const message = document.getElementById('detail-message');
    form.innerHTML = '';
    actions.innerHTML = '';
    message.textContent = '';

    const userEmail = state.auth.userEmail || null;
    const heldByPerson =
      state.takenOver.has(wi.identifier) || isHumanHeldOpenTry(data, userEmail);
    const mode = determineAdvanceMode({
      workItem: { ...wi, pendingInput },
      stageDef,
      takenOver: heldByPerson,
    });

    if (mode === 'decide' && pendingInput?.schema) {
      renderSchemaForm(form, pendingInput.schema, 'decide');
      if (pendingInput.kind === 'approval') {
        addActionButton(actions, 'Approve', 'primary', () =>
          submitDecision('approve', wi.identifier, pendingInput)
        );
        addActionButton(actions, 'Reject', 'danger', () =>
          submitDecision('reject', wi.identifier, pendingInput)
        );
      } else {
        addActionButton(actions, 'Submit answers', 'primary', () =>
          submitDecision('answer', wi.identifier, pendingInput)
        );
        addActionButton(actions, 'Continue without answering', 'secondary', () =>
          submitDecision('continue', wi.identifier, pendingInput)
        );
      }
      message.textContent = 'Respond to the open human input checkpoint.';
      return;
    }

    if (mode === 'take_over') {
      message.textContent =
        'This stage is run by an agent or workflow. Take it over to submit the required artifacts yourself.';
      addActionButton(actions, 'Take over stage', 'primary', () =>
        handleTakeOver(wi.identifier, wi.state)
      );
      return;
    }

    if (mode === 'report') {
      const schema = extractOutputArtifactSchema(stageDef);
      renderSchemaForm(form, schema, 'artifact');
      addActionButton(actions, 'Submit and advance', 'primary', () =>
        submitReport(wi, stageInfo, schema)
      );
      message.textContent = 'Fill in the artifacts this stage must hand over, then submit.';
      return;
    }

    if (mode === 'wait_executor') {
      message.textContent =
        'This work item is running under its stage executor. Wait for it to finish, or take over if the stage allows it.';
      if (stageDef?.allow_take_over !== false) {
        addActionButton(actions, 'Take over', 'secondary', () =>
          handleTakeOver(wi.identifier, wi.state)
        );
      }
      return;
    }

    if (mode === 'queued') {
      message.textContent = 'This work item is queued and will start when the line has capacity.';
      return;
    }

    if (mode === 'failed') {
      message.textContent =
        'This work item failed. Retry it from Port, or take over the stage if you can complete it.';
      if (stageDef?.allow_take_over !== false) {
        addActionButton(actions, 'Take over', 'secondary', () =>
          handleTakeOver(wi.identifier, wi.state)
        );
      }
      return;
    }

    message.textContent = 'No advance action is available for this work item in its current state.';
  }

  function addActionButton(container, label, className, handler) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = className;
    btn.textContent = label;
    btn.addEventListener('click', handler);
    container.appendChild(btn);
  }

  async function handleTakeOver(workItemId, workItemState) {
    try {
      showGlobalError('');
      const guidanceField = document.getElementById('takeover-guidance');
      const guidance = guidanceField ? guidanceField.value.trim() : '';
      await takeOverWorkItem(workItemId, guidance || undefined, workItemState);
      state.takenOver.add(workItemId);
      showGlobalStatus('Stage taken over. You can now submit artifacts.');
      const detail = await getWorkItem(workItemId);
      state.workItemDetail = detail;
      renderWorkItemDetail();
    } catch (err) {
      showGlobalError(err.message);
    }
  }

  async function submitReport(workItem, stageInfo, schema) {
    const form = document.getElementById('advance-form');
    try {
      const values = readFormValues(form);
      const artifacts = buildArtifactsFromForm(schema, values);
      const stageRun = stageInfo.openStageRun || workItem.latestStageRun;
      const body = buildReportPayload({ stageRun, artifacts, outcome: 'success' });
      await reportWorkItem(workItem.identifier, body);
      showGlobalStatus('Reported successfully. Refreshing…');
      state.takenOver.delete(workItem.identifier);
      await refreshBoard();
    } catch (err) {
      showGlobalError(err.message);
    }
  }

  async function submitDecision(decision, workItemId, pendingInput) {
    const form = document.getElementById('advance-form');
    try {
      const values = readFormValues(form);
      const notes = values.notes || undefined;
      const fields = { ...values };
      delete fields.notes;
      const body = buildDecisionPayload({
        pendingInput,
        decision,
        notes,
        fields: decision === 'answer' ? fields : undefined,
      });
      await decideWorkItem(workItemId, body);
      showGlobalStatus('Decision recorded. Refreshing…');
      await refreshBoard();
    } catch (err) {
      showGlobalError(err.message);
    }
  }

  async function refreshBoard() {
    showGlobalError('');
    const lineId = state.auth.lineId;
    const [line, summaries] = await Promise.all([
      getFactoryLine(lineId),
      searchOpenWorkItems(lineId),
    ]);
    state.factoryLine = line;
    lineSubtitle.textContent = 'Line: ' + (line.title || lineId) + ' (' + lineId + ')';

    const grouped = groupWorkItemsByStage(summaries);
    const order =
      line.stageOrder ||
      line.stage_order ||
      (line.stages || []).map((s) => s.identifier);
    state.stagesWithItems = filterStagesWithWorkItems(order, grouped);

    if (!state.selectedStageId && state.stagesWithItems[0]) {
      state.selectedStageId = state.stagesWithItems[0].stageId;
    }
    if (
      state.selectedStageId &&
      !state.stagesWithItems.some((s) => s.stageId === state.selectedStageId)
    ) {
      state.selectedStageId = state.stagesWithItems[0]?.stageId || null;
      state.selectedWorkItemId = null;
      detailPanel.hidden = true;
    }

    renderStageNav();
    renderWorkItemList();

    if (state.selectedWorkItemId) {
      await selectWorkItem(state.selectedWorkItemId);
    }
  }

  async function startApp(auth) {
    state.auth = auth;
    if (pluginLoading) pluginLoading.hidden = true;
    signInScreen.hidden = true;
    appScreen.hidden = false;
    await refreshBoard();
  }

  function authFromPortHost(hostState) {
    const lineId = resolvePluginParam(hostState.params, 'factory_line');
    if (!lineId) {
      throw new Error('Widget parameter factory_line is required.');
    }
    const apiBase = normalizePortApiBase(hostState.portApiBaseUrl);
    if (!apiBase || !hostState.token) {
      throw new Error('Waiting for Port host token and API base URL.');
    }
    return {
      apiBase,
      accessToken: hostState.token,
      lineId: String(lineId).trim(),
      userEmail: hostState.user?.email || hostState.user?.mainEmail || null,
      fromPortPlugin: true,
    };
  }

  function setupStandaloneUi() {
    if (signInStandaloneHint) signInStandaloneHint.hidden = false;
  }

  function setupPluginUi() {
    if (signInStandaloneHint) signInStandaloneHint.hidden = true;
    signInScreen.hidden = true;
    if (pluginLoading) pluginLoading.hidden = false;
    signOutBtn.hidden = true;
  }

  signInForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    signInError.style.display = 'none';
    const apiBase = document.getElementById('api-base').value;
    const clientId = document.getElementById('client-id').value.trim();
    const clientSecret = document.getElementById('client-secret').value;
    const lineId = document.getElementById('factory-line').value.trim();
    try {
      const accessToken = await authenticate(clientId, clientSecret, apiBase);
      const auth = { apiBase, clientId, clientSecret, lineId, accessToken };
      saveAuth(auth);
      await startApp(auth);
    } catch (err) {
      signInError.textContent = err.message;
      signInError.style.display = 'block';
    }
  });

  signOutBtn.addEventListener('click', () => {
    clearAuth();
    state.takenOver.clear();
    appScreen.hidden = true;
    signInScreen.hidden = false;
  });

  refreshBtn.addEventListener('click', () => {
    refreshBoard().catch((err) => showGlobalError(err.message));
  });

  function boot() {
    if (PortHost?.isEmbedded()) {
      setupPluginUi();
      PortHost.subscribe((hostState) => {
        if (!hostState.ready) return;
        try {
          const auth = authFromPortHost(hostState);
          startApp(auth).catch((err) => {
            showGlobalError(err.message);
          });
        } catch (err) {
          if (pluginLoading) {
            const sub = pluginLoading.querySelector('.subtitle');
            if (sub) sub.textContent = err.message;
          }
        }
      });
      return;
    }

    setupStandaloneUi();
    const existing = loadAuth();
    if (existing?.accessToken) {
      startApp(existing).catch(() => {
        clearAuth();
      });
    }
  }

  boot();
})();