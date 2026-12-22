// Port custom-widget host bridge (same protocol as @port-labs/plugins-sdk).
(function () {
  const THEME_STYLE_ELEMENT_ID = 'port-plugin-theme';
  const ACCEPTED_ORIGIN_REGEX =
    /^(?:http:\/\/localhost(?::\d+)?|http:\/\/127\.0\.0\.1(?::\d+)?|https:\/\/localhost(?::\d+)?|https:\/\/(?:[a-z0-9-]+\.)*getport\.io(?::\d+)?|https:\/\/(?:[a-z0-9-]+\.)*port\.io(?::\d+)?)$/;

  let state = {
    params: {},
    page: undefined,
    user: undefined,
    entity: undefined,
    theme: undefined,
    token: null,
    portApiBaseUrl: null,
    ready: false,
  };

  const listeners = new Set();
  let listening = false;
  let requestedPortToken = false;

  function parseTheme(value) {
    if (value === null || typeof value !== 'object') return undefined;
    if (typeof value.mode !== 'string' || typeof value.css !== 'string') return undefined;
    return { mode: value.mode, css: value.css };
  }

  function notify() {
    for (const listener of listeners) {
      listener(state);
    }
  }

  function setState(partial) {
    state = { ...state, ...partial };
    if (state.token && state.portApiBaseUrl) {
      state.ready = true;
    }
    notify();
  }

  function applyThemeCss() {
    if (typeof document === 'undefined') return;
    const css = state.theme?.css;
    const existing = document.getElementById(THEME_STYLE_ELEMENT_ID);
    if (!css) {
      existing?.remove();
      return;
    }
    const styleEl = existing ?? document.createElement('style');
    styleEl.id = THEME_STYLE_ELEMENT_ID;
    styleEl.textContent = css;
    if (!existing) {
      document.head.appendChild(styleEl);
    }
  }

  function onMessage(event) {
    if (window.parent !== window && event.source !== window.parent) return;
    if (!ACCEPTED_ORIGIN_REGEX.test(event.origin)) return;

    if (event.data?.type === 'PORT_TOKEN') {
      setState({ token: event.data.token ?? null });
      return;
    }
    if (event.data?.type === 'PLUGIN_DATA') {
      setState({
        params: event.data.params ?? {},
        page: event.data.page ?? {},
        user: event.data.user ?? undefined,
        entity: event.data.entity ?? undefined,
        theme: parseTheme(event.data.theme),
        portApiBaseUrl: event.data.baseUrl ?? null,
      });
      applyThemeCss();
      if (state.theme?.mode) {
        document.documentElement.dataset.theme = state.theme.mode;
      }
    }
  }

  function init() {
    if (typeof window === 'undefined' || listening) return;
    listening = true;
    window.addEventListener('message', onMessage);
    if (window.parent !== window && !requestedPortToken) {
      requestedPortToken = true;
      window.parent.postMessage({ type: 'REQUEST_PORT_TOKEN' }, '*');
    }
  }

  function isEmbedded() {
    return typeof window !== 'undefined' && window.parent !== window;
  }

  function subscribe(listener) {
    init();
    listeners.add(listener);
    listener(state);
    return () => listeners.delete(listener);
  }

  function getSnapshot() {
    init();
    return state;
  }

  globalThis.SolitairePortHost = {
    init,
    subscribe,
    getSnapshot,
    isEmbedded,
    applyThemeCss,
  };
})();