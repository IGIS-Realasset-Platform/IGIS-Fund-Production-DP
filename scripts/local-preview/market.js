import { createProjectMapSource } from './project-map-source.js';
export { mapProjects } from './project-map-source.js';
import { marketAssetId, isProjectAssetId } from './page-routes.js';
export const workplace = 'https://this8369.github.io/workplace-seoul/';

// The source has a 190px desktop navigation rail and a 56px mobile rail.
// Its mobile layout starts at an iframe viewport of 760px (704px of visible content).
const mobileContentWidth = 760 - 56;

export function renderMarket(app, content, rememberPage, source = createProjectMapSource(app)) {
  const workspace = content.parentElement;
  if (app.ui.view !== 'market') return;
  const existing = workspace.querySelector('.workplace-market-host');
  if (existing) return sessions.get(existing)?.();
  const host = document.createElement('div');
  host.className = 'workplace-market-host';
  workspace.append(host);

  const frame = document.createElement('iframe');
  frame.className = 'workplace-market-frame';
  frame.title = 'Workplace Seoul 시장정보';
  // Workplace isolates its rail and login in embed mode. Keep browser storage for financing history.
  frame.referrerPolicy = 'strict-origin-when-cross-origin';
  const entry = new URL(document.documentElement.dataset.workplaceMap || workplace, document.baseURI);
  entry.searchParams.set('status', 'development');
  entry.searchParams.set('embed', 'project-map');

  function mount(mobile) {
    host.dataset.layout = mobile ? 'mobile' : 'desktop';
    frame.src = entry.href;
  }

  connectMap(app, host, frame, rememberPage, source);
  mount(host.clientWidth <= mobileContentWidth);
  host.append(frame);
  const observer = new ResizeObserver(() => {
    if (!host.isConnected) {
      observer.disconnect();
      return;
    }
    const mobile = host.clientWidth <= mobileContentWidth;
    // Workplace chooses the rail's initial expanded state on first render.
    if (mobile !== (host.dataset.layout === 'mobile')) mount(mobile);
  });
  observer.observe(host);
}

const sessions = new WeakMap();
function connectMap(app, host, frame, rememberPage, source) {
  let port,
    previous = '';
  const allowed = new Set([new URL(workplace).origin]);
  if (location.hostname === '127.0.0.1') allowed.add('http://127.0.0.1:5173');
  function restoreAsset() {
    if (!port || !host.isConnected || app.ui.view !== 'market') return;
    const id = marketAssetId(new URL(location.href).searchParams.get('asset'));
    const allowed = !isProjectAssetId(id) || source.has(id);
    if (!allowed) rememberPage({ id: null, replace: true });
    port.postMessage({ type: 'restore-asset', id: allowed ? id : null, path: location.pathname });
  }
  host.addEventListener('restore-asset', restoreAsset);
  function refresh() {
    if (!port || !host.isConnected || app.ui.view !== 'market') return;
    const records = source.list();
    const next = JSON.stringify(records);
    if (next !== previous) {
      previous = next;
      port.postMessage(records);
      const id = new URL(location.href).searchParams.get('asset');
      if (isProjectAssetId(id) && !records.some((row) => row.id === id)) restoreAsset();
    }
  }
  function ready(event) {
    if (
      !host.isConnected ||
      event.source !== frame.contentWindow ||
      !allowed.has(event.origin) ||
      event.data !== 'workplace:project-map:ready'
    )
      return;
    port?.close();
    const channel = new MessageChannel();
    port = channel.port1;
    event.source.postMessage('idm:project-map:connect', event.origin, [channel.port2]);
    previous = '';
    channel.port1.onmessage = ({ data }) => {
      if (port !== channel.port1) return;
      if (!host.isConnected || app.ui.view !== 'market' || document.querySelector('dialog[open]')) return;
      if (data?.type === 'select-asset') {
        const id = marketAssetId(data.id);
        if (data.id !== null && !id) return;
        if (isProjectAssetId(id) && !source.has(id)) return;
        rememberPage({ id, replace: data.replace === true });
        return;
      }
      if (source.edit(data?.id, data?.key, host) === false) refresh();
    };
    refresh();
    restoreAsset();
  }
  window.addEventListener('message', ready);
  sessions.set(host, refresh);
  const observer = new MutationObserver(() => {
    if (host.isConnected) return;
    window.removeEventListener('message', ready);
    port?.close();
    observer.disconnect();
  });
  observer.observe(host.parentElement, { childList: true });
}
