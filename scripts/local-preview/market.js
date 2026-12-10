export const workplace = 'https://this8369.github.io/workplace-seoul/';

// The source has a 190px desktop navigation rail and a 56px mobile rail.
// Its mobile layout starts at an iframe viewport of 760px (704px of visible content).
const mobileContentWidth = 760 - 56;

export function renderMarket(app, content) {
  const workspace = content.parentElement;
  if (app.ui.view !== 'market' || workspace.querySelector('.workplace-market-host')) return;
  const host = document.createElement('div');
  host.className = 'workplace-market-host';
  workspace.append(host);

  const frame = document.createElement('iframe');
  frame.className = 'workplace-market-frame';
  frame.title = 'Workplace Seoul 시장정보';
  // Isolate the rail preference from separate visits to the Workplace site.
  frame.setAttribute('credentialless', '');
  frame.referrerPolicy = 'strict-origin-when-cross-origin';
  const entry = new URL(document.documentElement.dataset.workplaceMap || workplace, document.baseURI);
  entry.searchParams.set('status', 'development');
  entry.searchParams.set('embed', 'project-map');

  function mount(mobile) {
    host.dataset.layout = mobile ? 'mobile' : 'desktop';
    frame.src = entry.href;
  }

  mount(host.clientWidth <= mobileContentWidth);
  host.append(frame);
  const observer = new ResizeObserver(() => {
    if (!host.isConnected) { observer.disconnect(); return; }
    const mobile = host.clientWidth <= mobileContentWidth;
    // Workplace chooses the rail's initial expanded state on first render.
    if (mobile !== (host.dataset.layout === 'mobile')) mount(mobile);
  });
  observer.observe(host);
}
