// LOCAL-UI-394: read only the same anonymous catalog used by Workplace Seoul.
// Verified against its deployed index-lfounhc2.js and public catalog on 2026-12-10.
// This is a public browser publishable key, never an employee/service-role token.
export const MARKET_ASSET_SOURCE = Object.freeze({
  website: 'https://this8369.github.io/workplace-seoul/',
  api: 'https://hakttwxctqfxcqbwdavw.supabase.co/rest/v1/',
  areaUnit: '㎡',
  scope: 'Workplace Seoul 일반 열람: 단지 통합, 오피스, 이지스 자산 또는 1만 평 이상',
});
const publicKey = 'sb_publishable_fsazx3FgmN-eVFzwvrJf-w_FjXSG_rZ';
const pageSize = 500;
const columns = {
  catalog_buildings: 'id,name,status,latitude,longitude,gross_area_m2,area_basis,completion_year,address,standard_address,region,complex_id,is_igis,asset_category,is_mixed_use',
  catalog_complexes: 'id,name,representative_building_id,gross_area_m2,area_scope',
  catalog_developments: 'id,building_id,year,as_of',
  districts: 'key,address_patterns,membership_boundary,sort_order',
};
const text = value => typeof value === 'string' ? value.trim() : '';
const number = value => (typeof value === 'number' || typeof value === 'string' && value.trim() !== '') && Number.isFinite(Number(value)) ? Number(value) : null;
const year = value => { const n = number(value); return Number.isInteger(n) && n >= 1800 && n <= 2299 ? n : null; };
const error = (code, message) => Object.assign(new Error(message), { code });
const invalid = () => error('MARKET_DATA_INVALID', '공개 자산 자료의 형식을 확인하지 못했습니다. 다시 불러와 주세요.');

async function readPublicTable(table) {
  if (!Object.hasOwn(columns, table)) throw invalid();
  const rows = [], seen = new Set();
  for (let offset = 0; offset < 50000; offset += pageSize) {
    const url = new URL(table, MARKET_ASSET_SOURCE.api);
    url.search = new URLSearchParams({ select: columns[table], order: table === 'districts' ? 'sort_order' : 'id', limit: String(pageSize), offset: String(offset) });
    const controller = new AbortController(), timer = setTimeout(() => controller.abort(), 20000);
    let response, page;
    try {
      response = await fetch(url.href, { method: 'GET', credentials: 'omit', mode: 'cors', cache: 'no-store', headers: { apikey: publicKey, accept: 'application/json' }, signal: controller.signal });
      if (!response.ok) throw error('MARKET_DATA_HTTP', '공개 자산 자료를 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.');
      try { page = await response.json(); } catch { throw invalid(); }
    } catch (cause) {
      if (cause?.code?.startsWith('MARKET_DATA_')) throw cause;
      throw error('MARKET_DATA_NETWORK', '공개 자산 자료에 연결하지 못했습니다. 연결 상태를 확인하고 다시 시도해 주세요.');
    } finally { clearTimeout(timer); }
    if (!Array.isArray(page)) throw invalid();
    for (const row of page) {
      const id = text(row?.[table === 'districts' ? 'key' : 'id']);
      if (!id || seen.has(id)) throw invalid();
      seen.add(id); rows.push(row);
    }
    if (page.length < pageSize) return rows;
  }
  throw error('MARKET_DATA_INCOMPLETE', '공개 자산 목록 전체를 확인하지 못했습니다. 다시 불러와 주세요.');
}

function inRing([x, y], ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
function districtRules(rows) {
  if (!rows.length || new Set(rows.map(row => row.key)).size !== rows.length) throw invalid();
  return [...rows].sort((a, b) => a.sort_order - b.sort_order).map(row => {
    const boundary = row.membership_boundary;
    if (!text(row.key) || !Array.isArray(row.address_patterns) || boundary?.geometry?.type !== 'MultiPolygon' || !Array.isArray(boundary.bbox) || boundary.bbox.length !== 4 || !boundary.bbox.every(Number.isFinite)) throw invalid();
    if (!Array.isArray(boundary.geometry.coordinates) || !boundary.geometry.coordinates.every(polygon => Array.isArray(polygon) && polygon.length > 0 && polygon.every(ring => Array.isArray(ring) && ring.length >= 4 && ring.every(point => Array.isArray(point) && point.length === 2 && point.every(Number.isFinite))))) throw invalid();
    let patterns;
    try { patterns = row.address_patterns.map(pattern => { if (typeof pattern !== 'string') throw invalid(); return new RegExp(pattern); }); } catch { throw invalid(); }
    return { key: row.key, boundary, patterns };
  });
}
function regionFor(row, rules) {
  const address = text(row.standard_address) || text(row.address);
  const byAddress = rules.find(rule => rule.patterns.some(pattern => pattern.test(address)));
  if (byAddress) return byAddress.key;
  const seoul = /^서울(?:특별시|시)?\s/.test(address);
  if (seoul && /\s\S+동(?:\s|$)/.test(address)) return 'Others';
  const lat = number(row.latitude), lng = number(row.longitude);
  if (lat !== null && lng !== null) {
    const byPoint = rules.find(({ boundary: b }) => {
      const [west, south, east, north] = b.bbox;
      return lng >= west && lng <= east && lat >= south && lat <= north && b.geometry.coordinates.some(([outer, ...holes]) => inRing([lng, lat], outer) && !holes.some(hole => inRing([lng, lat], hole)));
    });
    if (byPoint) return byPoint.key;
  }
  return seoul ? 'Others' : text(row.region);
}

// Keep the source's explicit complex relation; never combine records by name or position.
function projectComplexes(buildings, complexes) {
  const metadata = new Map(complexes.map(row => [row.id, row])), grouped = new Map(), result = [];
  for (const row of buildings) {
    if (row.complex_id && metadata.has(row.complex_id)) {
      const members = grouped.get(row.complex_id) || []; members.push(row); grouped.set(row.complex_id, members);
    } else result.push({ ...row, memberIds: [row.id] });
  }
  for (const [id, members] of grouped) {
    const complex = metadata.get(id), representative = members.find(row => row.id === complex.representative_building_id) || members[0];
    if (!text(complex.name)) throw invalid();
    result.push({ ...representative, name: complex.name, gross_area_m2: complex.gross_area_m2, is_igis: members.some(row => row.is_igis === true), area_scope: complex.area_scope, memberIds: members.map(row => row.id) });
  }
  return result;
}
function developmentYears(rows) {
  const groups = new Map();
  for (const row of rows) {
    if (!text(row.building_id)) throw invalid();
    const records = groups.get(row.building_id) || []; records.push(row); groups.set(row.building_id, records);
  }
  return new Map([...groups].map(([id, records]) => {
    const latest = records.map(row => text(row.as_of)).sort().at(-1);
    const values = [...new Set(records.filter(row => text(row.as_of) === latest).map(row => year(row.year)))];
    return [id, values.length === 1 ? values[0] : null];
  }));
}

/** Returns the source's ordinary public browsing projection. area is m²; year is numeric or null. */
export function normalizeMarketAssets({ buildings, complexes, developments, districts }) {
  if (![buildings, complexes, developments, districts].every(Array.isArray)) throw invalid();
  const seen = new Set();
  for (const row of buildings) {
    if (!text(row?.id) || !text(row.name) || seen.has(row.id) || !['operating', 'development'].includes(row.status)) throw invalid();
    seen.add(row.id);
  }
  const rules = districtRules(districts), years = developmentYears(developments);
  return projectComplexes(buildings, complexes)
    .filter(row => (row.asset_category ?? 'office') === 'office' && (row.is_igis === true || number(row.gross_area_m2) !== null && number(row.gross_area_m2) * 121 >= 4000000))
    .map(row => {
      const latitude = number(row.latitude), longitude = number(row.longitude);
      // Match the source map's Korea coordinate bounds. A missing pair stays in the list.
      const validPoint = latitude !== null && longitude !== null && latitude >= 33 && latitude <= 39 && longitude >= 124 && longitude <= 132;
      const area = number(row.gross_area_m2), region = regionFor(row, rules), development = row.status === 'development';
      const completionYear = year(row.completion_year), plannedYear = years.get(row.id) ?? null;
      return {
        id: row.id, name: text(row.name), status: development ? 'development' : 'completed',
        lat: validPoint ? latitude : null, lng: validPoint ? longitude : null,
        area: area !== null && area >= 0 ? area : null, areaUnit: '㎡', areaBasis: row.area_basis ?? null,
        year: development ? plannedYear : completionYear, yearBasis: development ? 'planned' : 'completed',
        district: region, region, address: text(row.standard_address) || text(row.address),
        sourceStatus: row.status, sourceRegion: text(row.region), complexId: row.complex_id || null,
        memberIds: row.memberIds, areaScope: text(row.area_scope),
        sourceUrl: MARKET_ASSET_SOURCE.website + '?asset=' + encodeURIComponent(row.id),
      };
    });
}

let pending;
export async function loadMarketAssets() {
  if (!pending) {
    pending = Promise.all(Object.keys(columns).map(readPublicTable))
      .then(([buildings, complexes, developments, districts]) => normalizeMarketAssets({ buildings, complexes, developments, districts }))
      .finally(() => { pending = undefined; });
  }
  // No persistent cache, source writes, session tokens, or synthetic fallback records.
  const rows = await pending;
  return rows.map(row => ({ ...row, memberIds: [...row.memberIds] }));
}
