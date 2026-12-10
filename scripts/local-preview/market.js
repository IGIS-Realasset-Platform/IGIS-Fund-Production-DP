import * as L from './market-leaflet.js';
import { loadMarketAssets, MARKET_ASSET_SOURCE } from './market-data.js';

const number = new Intl.NumberFormat('ko-KR');
const seoul = [37.55, 126.99];

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  return node;
}

function locationOf(asset) {
  return asset.address || asset.district || '';
}

function hasPoint(asset) {
  return Number.isFinite(asset.lat) && Number.isFinite(asset.lng);
}

function particulars(asset) {
  const yearLabel = asset.status === 'development' ? '준공 예정' : '준공';
  const areaLabel = asset.areaBasis === 'planned' ? '계획 연면적' : '연면적';
  const area = Number.isFinite(asset.area) ? number.format(Math.round(asset.area / 3.305785)) + '평' : '—';
  const details = element('dl', 'market-facts');
  for (const [label, value] of [[yearLabel, asset.year ? asset.year + '년' : '—'], [areaLabel, area]]) {
    details.append(element('dt', '', label), element('dd', '', value));
  }
  return details;
}

export function renderMarket(app, content) {
  const host = content.querySelector('[data-market-root]');
  if (!host || host.firstElementChild) return;
  const panel = element('section', 'panel market-explorer');
  panel.setAttribute('aria-label', '오피스 개발사업 지도와 목록');
  panel.innerHTML = `
    <div class="panel-header market-header"><h2>오피스 개발 현황</h2>
      <a class="market-source" target="_blank" rel="noopener noreferrer">Workplace Seoul ↗</a></div>
    <div class="market-toolbar">
      <div class="market-switch" role="group" aria-label="자산 상태">
        <button type="button" data-status="development" aria-pressed="true">개발 중</button>
        <button type="button" data-status="completed" aria-pressed="false">준공 자산</button>
      </div>
      <input type="search" aria-label="사업명 또는 주소 검색" placeholder="사업명 또는 주소 검색">
      <select aria-label="권역"><option value="">전체 권역</option></select>
    </div>
    <div class="market-workspace">
      <div class="market-directory">
        <div class="market-list-head"><strong aria-live="polite">사업 목록</strong>
          <select aria-label="목록 정렬"><option value="area">연면적순</option><option value="year">준공 연도순</option></select></div>
        <div class="market-assets" aria-label="사업 목록"></div>
      </div>
      <div class="market-geography"><div class="market-map" aria-label="사업 위치 지도"></div>
        <button type="button" class="market-fit">전체 위치</button>
        <span class="market-map-notice" role="status" hidden></span>
      </div>
    </div>`;
  host.append(panel);
  panel.querySelector('.market-source').href = MARKET_ASSET_SOURCE.website;
  const search = panel.querySelector('input');
  const [district, sort] = panel.querySelectorAll('select');
  const count = panel.querySelector('.market-list-head strong');
  const list = panel.querySelector('.market-assets');
  const canvas = panel.querySelector('.market-map');
  const fit = panel.querySelector('.market-fit');
  const mapNotice = panel.querySelector('.market-map-notice');
  const buttons = [...panel.querySelectorAll('[data-status]')];
  const map = L.map(canvas, {zoomControl:false, scrollWheelZoom:false, zoomAnimation:false}).setView(seoul, 10);
  map.attributionControl.setPrefix(false);
  const tiles = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom:19, referrerPolicy:'origin',
    attribution:'© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a> contributors'
  }).addTo(map);
  tiles.on('load', () => {
    const images = [...canvas.querySelectorAll('.leaflet-tile')];
    mapNotice.hidden = !images.length || images.some(img => img.naturalWidth > 0);
    if (!mapNotice.hidden) mapNotice.textContent = '배경 지도를 불러오지 못했습니다.';
  });
  L.control.zoom({position:'topright',zoomInTitle:'지도 확대',zoomOutTitle:'지도 축소'}).addTo(map);
  const markers = L.layerGroup().addTo(map);
  let assets = [], visible = [], status = 'development', selected = null, ready = false;
  let rowById = new Map();
  const resize = new ResizeObserver(() => map.invalidateSize({pan:false}));
  resize.observe(canvas);
  const cleanup = new MutationObserver(() => {
    if (canvas.isConnected) return;
    // The shell redraws the current view when the sidebar opens or closes.
    const replacement = content.querySelector('[data-market-root]');
    if (app.ui.view === 'market' && replacement && !replacement.firstElementChild) {
      replacement.append(panel);
      return;
    }
    cleanup.disconnect();
    resize.disconnect();
    map.remove();
  });
  cleanup.observe(content,{childList:true,subtree:true});

  function selectAsset(asset, fromMap) {
    rowById.get(selected)?.removeAttribute('aria-current');
    selected = asset.id;
    const row = rowById.get(selected);
    row?.setAttribute('aria-current','true');
    if (fromMap && row) list.scrollTop += row.getBoundingClientRect().top - list.getBoundingClientRect().top;
    if (!hasPoint(asset)) return;
    if (!fromMap && window.matchMedia('(max-width:760px)').matches && canvas.getBoundingClientRect().top < 0) {
      canvas.scrollIntoView({block:'start'});
    }
    map.setView([asset.lat, asset.lng], Math.max(map.getZoom(), 15), {animate:false});
    const detail = element('div','market-detail');
    detail.append(element('strong','',asset.name), element('p','',locationOf(asset)), particulars(asset));
    L.popup({maxWidth:280,minWidth:160}).setLatLng([asset.lat,asset.lng]).setContent(detail).openOn(map);
  }

  function fitVisible() {
    const points = visible.filter(hasPoint).map(a => [a.lat, a.lng]);
    if (points.length) map.fitBounds(points,{padding:[32,32],maxZoom:15,animate:false});
    else map.setView(seoul,10,{animate:false});
    fit.disabled = !points.length;
  }

  function drawMarkers() {
    markers.clearLayers();
    const groups = new Map();
    for (const asset of visible.filter(hasPoint)) {
      const p = map.project([asset.lat,asset.lng],map.getZoom());
      const key = Math.floor(p.x / 38) + ',' + Math.floor(p.y / 38);
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(asset);
    }
    for (const group of groups.values()) {
      const center = L.latLngBounds(group.map(a => [a.lat,a.lng])).getCenter();
      const single = group.length === 1;
      const label = single ? group[0].name : group.length + '개 자산';
      const icon = L.divIcon({className:'market-pin' + (single ? ' single' : ''), iconSize:single ? [15,15] : [32,32], html:single ? '' : String(group.length)});
      const marker = L.marker(center,{icon,title:label,alt:label}).addTo(markers);
      marker.getElement().setAttribute('aria-label',label);
      marker.on('click', () => {
        if (single) return selectAsset(group[0],true);
        if (map.getZoom() < 18) {
          const bounds = L.latLngBounds(group.map(a => [a.lat,a.lng]));
          map.setView(center, Math.max(map.getZoom()+1, Math.min(18,map.getBoundsZoom(bounds))), {animate:false});
          return;
        }
        const choices = element('div','market-map-choices');
        for (const asset of group) {
          const button = element('button','',asset.name);
          button.type = 'button';
          button.onclick = () => selectAsset(asset,true);
          choices.append(button);
        }
        L.popup().setLatLng(center).setContent(choices).openOn(map);
      });
    }
  }
  map.on('zoomend',drawMarkers);

  function showResults(resetMap = true) {
    if (!ready) return;
    const needle = search.value.trim().toLowerCase();
    visible = assets.filter(asset => asset.status === status &&
      (!district.value || asset.district === district.value) &&
      (!needle || (asset.name + ' ' + locationOf(asset)).toLowerCase().includes(needle)));
    visible.sort((a,b) => {
      if (sort.value === 'year' && a.year !== b.year) {
        if (!a.year) return 1;
        if (!b.year) return -1;
        return status === 'development' ? a.year - b.year : b.year - a.year;
      }
      return (b.area || 0) - (a.area || 0) || a.name.localeCompare(b.name,'ko');
    });
    count.textContent = (status === 'development' ? '개발사업 ' : '준공 자산 ') + number.format(visible.length) + '건';
    map.closePopup();
    selected = null;
    rowById = new Map();
    const rows = document.createDocumentFragment();
    for (const asset of visible) {
      const row = element(hasPoint(asset) ? 'button' : 'div','market-asset');
      if (hasPoint(asset)) {
        row.type = 'button';
        row.onclick = () => selectAsset(asset,false);
      }
      row.append(element('strong','market-asset-name',asset.name));
      if (locationOf(asset)) row.append(element('span','market-address',locationOf(asset)));
      row.append(particulars(asset));
      if (!hasPoint(asset)) row.append(element('small','market-address','위치 미등록'));
      rowById.set(asset.id,row);
      rows.append(row);
    }
    if (!visible.length) rows.append(element('p','market-feedback','조건에 맞는 자산이 없습니다.'));
    list.replaceChildren(rows);
    list.scrollTop = 0;
    if (resetMap) fitVisible();
    drawMarkers();
  }

  for (const button of buttons) button.onclick = () => {
    status = button.dataset.status;
    for (const item of buttons) item.setAttribute('aria-pressed',String(item === button));
    showResults();
  };
  search.oninput = () => showResults();
  district.onchange = () => showResults();
  sort.onchange = () => showResults(false);
  fit.onclick = fitVisible;
  async function load() {
    list.replaceChildren(element('p','market-feedback','사업 목록을 불러오는 중입니다.'));
    try {
      assets = await loadMarketAssets();
      if (!canvas.isConnected) return;
      for (const name of [...new Set(assets.map(a => a.district).filter(Boolean))].sort()) district.add(new Option(name === 'Others' ? '서울 기타' : name,name));
      ready = true;
      showResults();
    } catch {
      if (!canvas.isConnected) return;
      const retry = element('button','btn','다시 불러오기');
      retry.type = 'button';
      retry.onclick = load;
      list.replaceChildren(element('p','market-feedback','Workplace Seoul 자료를 불러오지 못했습니다.'),retry);
    }
  }
  fit.disabled = true;
  load();
}
