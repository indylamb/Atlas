(() => {
// ---------- setup ----------
const C = window.ATLAS;
const COLORS = ['#C2410C', '#2F7D4F', '#3B5BDB', '#7C3AED', '#0F766E', '#BE185D', '#A16207', '#475569', '#0E7490', '#9D174D'];
const ICONS = {
  eat: '<path d="M7 3v8M5 3v5a2 2 0 0 0 4 0V3M7 11v10M16 3c-2 2-2 7 0 8v10"/>',
  coffee: '<path d="M4 9h13v4a6 6 0 0 1-6 6h-1a6 6 0 0 1-6-6zM17 11h2a2 2 0 0 1 0 4h-2M8 3v3M12 3v3"/>',
  drink: '<path d="M6 4h12l-6 8zM12 12v8M8 20h8"/>',
  music: '<path d="M9 18V6l10-2v12M9 18a2 2 0 1 1-4 0 2 2 0 0 1 4 0zM19 16a2 2 0 1 1-4 0 2 2 0 0 1 4 0z"/>',
  beach: '<path d="M3 18c2 0 2-1.5 4.5-1.5S10 18 12 18s2-1.5 4.5-1.5S19 18 21 18M12 14V5M5 9a7 4 0 0 1 14 0z"/>',
  outdoors: '<path d="M3 19 9 9l4 6 3-4 5 8z"/>',
  culture: '<path d="M4 20h16M5 10h14M6 10v10M10 10v10M14 10v10M18 10v10M12 4l8 4H4z"/>',
  shop: '<path d="M5 8h14l-1 12H6zM9 8a3 3 0 0 1 6 0"/>',
  stay: '<path d="M3 20V10l9-6 9 6v10M9 20v-6h6v6"/>',
  other: '<circle cx="12" cy="12" r="3"/>'
};
const CAT_NAMES = { eat: 'Eat', coffee: 'Coffee', drink: 'Drinks', music: 'Music', beach: 'Beach', outdoors: 'Outdoors', culture: 'Culture', shop: 'Shop', stay: 'Stay', other: 'Spot' };
const wide = () => window.innerWidth >= 900;
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ls = { get: k => { try { return localStorage.getItem(k); } catch (e) { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} } };
const label = r => r == null ? ['Haven\'t been', 'none'] : r >= 4.5 ? ['Must hit', 'must'] : r >= 3 ? ['Good', 'good'] : ['Skip', 'skip'];
const initials = n => (n || '?').trim().split(/\s+/).map(w => w[0]).join('').slice(0, 2).toUpperCase();

let key = null;
const hm = location.hash.match(/k=([A-Za-z0-9_-]{8,})/);
if (hm) { key = hm[1]; ls.set('atlas.key', key); history.replaceState(null, '', location.pathname); } else key = ls.get('atlas.key');

const S = { group: null, people: [], places: [], takes: [], shares: [], items: [], me: ls.get('atlas.me'), filt: { rating: null, tag: null }, preview: null, sending: null, openId: null, markers: new Map() };
let db, map;

// ---------- boot ----------
if (!key) { screen(`<h1>Atlas</h1><p class="muted" style="margin:8px 0 0">Open the link from your group to join.</p>`); return; }
window.ATLAS.groupKey = key;
db = supabase.createClient(C.supabaseUrl, C.supabaseKey, { global: { headers: { 'x-atlas-key': key } }, auth: { persistSession: false } });

map = new maplibregl.Map({ container: 'map', style: 'https://tiles.openfreemap.org/styles/positron', center: [-44.6, -23.1], zoom: 7, attributionControl: { compact: true }, pitchWithRotate: false, dragRotate: false });
map.touchZoomRotate.disableRotation();
// Real places from the map data: small gray dots you can tap to save.
map.on('load', () => {
  try {
    map.addLayer({ id: 'atlas-poi', type: 'circle', source: 'openmaptiles', 'source-layer': 'poi', minzoom: 14,
      filter: ['has', 'name'], paint: { 'circle-radius': ['interpolate', ['linear'], ['zoom'], 14, 2, 17, 3.5], 'circle-color': '#9b9b97', 'circle-stroke-color': '#fff', 'circle-stroke-width': 1 } });
    map.addLayer({ id: 'atlas-poi-label', type: 'symbol', source: 'openmaptiles', 'source-layer': 'poi', minzoom: 16, filter: ['has', 'name'],
      layout: { 'text-field': ['get', 'name'], 'text-font': ['Noto Sans Regular'], 'text-size': 10, 'text-offset': [0, .9], 'text-anchor': 'top', 'text-max-width': 8 },
      paint: { 'text-color': '#6b6b68', 'text-halo-color': '#fff', 'text-halo-width': 1 } });
  } catch (e) {}
  map.on('click', 'atlas-poi', e => { S.poiTap = Date.now(); const f = e.features[0]; if (!f || S.sending) return;
    const pr = f.properties, [lng, lat] = f.geometry.coordinates; openPoi({ name: pr.name, lat, lng, category: AtlasImport.catOf([pr.class, pr.subclass, pr.name].join(' ')), source_id: 'omt' + (f.id ?? pr.name) }); });
  map.on('mouseenter', 'atlas-poi', () => map.getCanvas().style.cursor = 'pointer');
  map.on('mouseleave', 'atlas-poi', () => map.getCanvas().style.cursor = '');
});

load(true).then(() => {
  if (!S.group) { screen(`<h1>Atlas</h1><p class="muted" style="margin:8px 0 0">This link doesn't open your group. Ask for a new one.</p>`); return; }
  if (S.group.center_lat) map.jumpTo({ center: [S.group.center_lng, S.group.center_lat], zoom: S.group.zoom || 8 });
  if (!S.people.find(p => p.id === S.me)) whoScreen(); else render();
});
setInterval(() => !document.hidden && load(), 25000);
document.addEventListener('visibilitychange', () => !document.hidden && load());

async function load(first) {
  const q = t => db.from(t).select('*');
  const [tr, pe, pl, ta, sh, it] = await Promise.all([db.from('groups').select('*').limit(1), q('people').order('created_at'), q('places'), q('takes'), q('shares').order('created_at', { ascending: false }), q('share_items').order('position')]);
  if (tr.error) { if (first) toast('Can\'t reach Atlas. Check your connection.'); return; }
  S.group = tr.data[0] || null; S.people = pe.data || []; S.places = pl.data || []; S.takes = ta.data || []; S.shares = sh.data || []; S.items = it.data || [];
  if (!first) render();
}

// ---------- who are you ----------
function whoScreen() {
  const el = screen(`<h1>${esc(S.group.name)}</h1><div class="k" style="margin-top:24px">Who are you</div>
    <div>${S.people.map(p => `<button class="who" data-id="${p.id}"><span class="dot" style="background:${p.color}"></span>${esc(p.name)}</button>`).join('')}</div>
    <form id="newMe" class="row" style="margin-top:16px"><input class="f" id="myName" placeholder="Your name" autocomplete="given-name" maxlength="40"><button class="btn pri">Join</button></form>`);
  el.querySelectorAll('.who').forEach(b => b.onclick = () => { S.me = b.dataset.id; ls.set('atlas.me', S.me); el.remove(); render(); });
  el.querySelector('#newMe').onsubmit = async e => {
    e.preventDefault(); const name = el.querySelector('#myName').value.trim(); if (!name) return;
    const used = new Set(S.people.map(p => p.color)); const color = COLORS.find(c => !used.has(c)) || COLORS[S.people.length % COLORS.length];
    const { data, error } = await db.from('people').insert({ group_id: S.group.id, name, color }).select().single();
    if (error) return toast('Couldn\'t join. Try again.');
    S.people.push(data); S.me = data.id; ls.set('atlas.me', S.me); el.remove(); render(); toast('Tip: Share → Add to Home Screen');
  };
}
function screen(html) { const d = document.createElement('div'); d.className = 'screen'; d.innerHTML = html; document.body.appendChild(d); return d; }

// ---------- derived ----------
const person = id => S.people.find(p => p.id === id);
const me = () => person(S.me);
const takesOf = pid => S.takes.filter(t => t.place_id === pid);
const myTake = pid => S.takes.find(t => t.place_id === pid && t.person_id === S.me);
const best = ts => ts.reduce((m, t) => t.rating != null && (m == null || t.rating > m) ? t.rating : m, null);
function inbox() { return S.shares.filter(s => !s.dismissed && s.from_person_id !== S.me && (s.to_person_id === S.me || s.to_person_id == null) || (s.kind === 'import' && s.to_person_id === S.me && !s.dismissed)).filter((s, i, a) => a.indexOf(s) === i); }
const unsavedIn = s => S.items.filter(i => i.share_id === s.id && !myTake(i.place_id)).length;
function visible(p) {
  const mt = myTake(p.id); if (!mt) return false;
  const f = S.filt, r = mt.rating;
  if (f.rating === 'must' && !(r >= 4.5)) return false;
  if (f.rating === 'good' && !(r >= 3)) return false;
  if (f.rating === 'none' && r != null) return false;
  if (f.rating === 'skip') { if (!(r != null && r < 3)) return false; } else if (r != null && r < 3) return false;
  if (f.tag && !(mt.tags || []).includes(f.tag)) return false;
  return true;
}

// ---------- render ----------
function render() {
  if (!S.group || !me()) return;
  $('#meBtn').textContent = initials(me().name); $('#meBtn').style.color = me().color; $('#meBtn').style.borderColor = me().color;
  renderFilters(); renderPins();
  const n = inbox().filter(s => unsavedIn(s) > 0).length; const ic = $('#inboxCount'); ic.textContent = n; ic.classList.toggle('n', n > 0);
  if (S.openId && !$('#sheet').hidden && $('#sheet').dataset.kind === 'place' && !document.activeElement.closest?.('#sheet')) openPlace(S.openId, true);
}
function panelTop() { const f = $('#filters'); const h = f.children.length ? f.getBoundingClientRect().bottom : 56; document.documentElement.style.setProperty('--panel-top', Math.round(h + 12) + 'px'); }
window.addEventListener('resize', () => panelTop());
function renderFilters() {
  if (S.preview || S.sending) { $('#filters').innerHTML = ''; panelTop(); return; }
  const f = S.filt, tags = {};
  S.takes.filter(t => t.person_id === S.me).forEach(t => (t.tags || []).forEach(g => tags[g] = (tags[g] || 0) + 1));
  const top = Object.entries(tags).sort((a, b) => b[1] - a[1]).slice(0, 8).map(x => x[0]);
  const chip = (on, html, act, val) => `<button class="chip${on ? ' on' : ''}" data-a="${act}" data-v="${esc(val)}">${html}</button>`;
  $('#filters').innerHTML = S.people.filter(p => p.id !== S.me).map(p => chip(false, `<span class="dot" style="background:${p.color}"></span>${esc(p.name)}`, 'friend', p.id)).join('')
    + (S.people.length > 1 ? '<span style="flex:none;width:.5px;background:var(--rule);margin:4px 2px"></span>' : '')
    + [['must', 'Must hit'], ['good', 'Good'], ['none', 'Haven\'t been'], ['skip', 'Skip']].map(([v, l]) => chip(f.rating === v, l, 'rating', v)).join('')
    + top.map(t => chip(f.tag === t, esc(t), 'tag', t)).join('');
  $('#filters').querySelectorAll('.chip').forEach(b => b.onclick = () => {
    const { a, v } = b.dataset;
    if (a === 'friend') return openFriend(v);
    f[a] = f[a] === v ? null : v;
    render();
  });
  panelTop();
}
function pinEl(p, ts, preview) {
  const d = document.createElement('div');
  const order = ts.slice().sort((a, b) => (b.person_id === S.me) - (a.person_id === S.me));
  const cols = preview ? [] : [...new Set(order.map(t => person(t.person_id)?.color).filter(Boolean))];
  const r = preview ? null : (myTake(p.id)?.rating ?? null);
  d.className = 'pin' + (r == null && !preview ? ' unrated' : '') + (preview ? ' preview' : '') + (S.openId === p.id ? ' sel' : '');
  if (cols.length) { const g = 360 / cols.length; d.style.background = 'conic-gradient(' + cols.map((c, i) => `${c} ${i * g + (cols.length > 1 ? 4 : 0)}deg ${(i + 1) * g}deg`).join(',') + (cols.length > 1 ? ',#fff 0' : '') + ')'; if (cols.length > 1) d.style.background = 'conic-gradient(' + cols.map((c, i) => `#fff ${i * g}deg ${i * g + 6}deg, ${c} ${i * g + 6}deg ${(i + 1) * g}deg`).join(',') + ')'; }
  else d.style.background = preview ? 'transparent' : '#9b9b97';
  d.innerHTML = `<div class="in"><svg viewBox="0 0 24 24">${ICONS[p.category] || ICONS.other}</svg></div>`
    + (r >= 4.5 ? '<svg class="st" viewBox="0 0 24 24"><path d="M12 2.5l2.9 6 6.6.8-4.9 4.5 1.3 6.5L12 17l-5.9 3.3 1.3-6.5L2.5 9.3l6.6-.8z" fill="#F0A500" stroke="#fff" stroke-width="1.5"/></svg>' : '')
    + (cols.length >= 3 ? `<span class="ct">${cols.length}</span>` : '');
  d.onclick = e => { e.stopPropagation(); preview ? focusItem(p.id) : openPlace(p.id); };
  return d;
}
function renderPins() {
  S.markers.forEach(m => m.remove()); S.markers.clear();
  let list;
  if (S.preview) { const ids = S.preview.ids; list = S.places.filter(p => ids.includes(p.id)).map(p => [p, myTake(p.id) ? takesOf(p.id) : null]); }
  else list = S.places.filter(visible).map(p => [p, takesOf(p.id)]);
  for (const [p, ts] of list) {
    const m = new maplibregl.Marker({ element: pinEl(p, ts || [], !ts) }).setLngLat([p.lng, p.lat]).addTo(map);
    S.markers.set(p.id, m);
  }
}

// ---------- sheet ----------
function sheet(html, kind, tall) {
  const s = $('#sheet'); s.hidden = false; s.dataset.kind = kind || ''; s.classList.toggle('tall', !!tall);
  $('#sheetBody').innerHTML = html; $('#sheetBody').scrollTop = 0; return $('#sheetBody');
}
function closeSheet() { $('#sheet').hidden = true; S.openId = null; renderPins(); }
map.on('click', () => { if (Date.now() - (S.poiTap || 0) < 300) return; if (!S.preview && !S.sending) closeSheet(); });
async function openPoi(c) {
  const ex = S.places.find(p => Math.abs(p.lat - c.lat) < .0004 && Math.abs(p.lng - c.lng) < .0004 && p.name.toLowerCase() === String(c.name).toLowerCase());
  if (ex && takesOf(ex.id).length) return openPlace(ex.id);
  const b = sheet(`<div class="row between" style="align-items:flex-start"><div><h1>${esc(c.name)}</h1><div class="muted sm" style="margin-top:4px">${esc(CAT_NAMES[c.category] || 'Spot')}</div></div><button class="x" id="cls">✕</button></div>
    <div class="row" style="margin-top:14px;gap:8px"><button class="btn pri" id="sv">Save to my map</button>
    <a class="btn sm" style="display:inline-flex;align-items:center;text-decoration:none;color:inherit" href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(c.name)}%20${c.lat},${c.lng}" target="_blank" rel="noopener">Google</a></div>`, 'poi');
  b.querySelector('#cls').onclick = closeSheet;
  b.querySelector('#sv').onclick = async () => { const p = ex || await ensurePlace(c); if (!p) return toast('Couldn\'t add.'); await upsertTake(p.id, {}); openPlace(p.id); };
}
let dragY = null; $('#sheet .grab').addEventListener('touchstart', e => dragY = e.touches[0].clientY);
$('#sheet .grab').addEventListener('touchend', e => { if (dragY != null && e.changedTouches[0].clientY - dragY > 40 && !S.preview && !S.sending) closeSheet(); dragY = null; });

function starsHtml(r) {
  let h = '<div class="stars" id="stars">';
  for (let i = 1; i <= 5; i++) {
    const fill = r >= i ? 1 : r >= i - .5 ? .5 : 0;
    h += `<span class="star"><svg viewBox="0 0 24 24"><defs><clipPath id="c${i}"><rect x="0" y="0" width="${fill * 24}" height="24"/></clipPath></defs><path d="M12 2.5l2.9 6 6.6.8-4.9 4.5 1.3 6.5L12 17l-5.9 3.3 1.3-6.5L2.5 9.3l6.6-.8z" fill="none" stroke="#c9c9c4" stroke-width="1"/><path clip-path="url(#c${i})" d="M12 2.5l2.9 6 6.6.8-4.9 4.5 1.3 6.5L12 17l-5.9 3.3 1.3-6.5L2.5 9.3l6.6-.8z" fill="#F0A500"/></svg>
      <button aria-label="${i - .5} stars" data-r="${i - .5}" style="position:absolute;left:0;top:0;width:50%;height:100%"></button><button aria-label="${i} stars" data-r="${i}" style="position:absolute;right:0;top:0;width:50%;height:100%"></button></span>`;
  }
  const [l, c] = label(r);
  return h + `<span class="rlabel ${c}">${l}</span></div>`;
}

function openPlace(id, keepScroll) {
  const p = S.places.find(x => x.id === id); if (!p) return closeSheet();
  S.openId = id; renderPins();
  const ts = takesOf(id), mine = myTake(id), others = ts.filter(t => t.person_id !== S.me);
  const sc = keepScroll ? $('#sheetBody').scrollTop : 0;
  const allTags = [...new Set(S.takes.flatMap(t => t.tags || []))];
  const b = sheet(`
    <div class="row between" style="align-items:flex-start"><div><h1>${esc(p.name)}</h1>
      <div class="muted sm" style="margin-top:4px">${esc([CAT_NAMES[p.category], p.area].filter(Boolean).join(' · '))}</div></div>
      <button class="x" id="cls" aria-label="Close">✕</button></div>
    ${ts.length ? `<div class="row sm" style="margin-top:10px;gap:12px;flex-wrap:wrap">${ts.map(t => { const q = person(t.person_id); return q ? `<span class="row" style="gap:5px"><span class="dot" style="background:${q.color}"></span>${esc(q.name)}</span>` : ''; }).join('')}</div>` : ''}
    <div class="k">You</div>
    ${mine ? starsHtml(mine.rating) + `
      <div class="tagrow" style="margin-top:10px">${(mine.tags || []).map(t => `<span class="tag">${esc(t)}<button data-rm="${esc(t)}" aria-label="Remove ${esc(t)}"><b>✕</b></button></span>`).join('')}
        <input class="f" id="tagIn" list="tagList" placeholder="+ tag" style="width:96px;height:26px;padding:0 8px;font-size:13px;border-radius:6px"><datalist id="tagList">${allTags.map(t => `<option value="${esc(t)}">`).join('')}</datalist></div>
      <textarea class="f" id="noteIn" placeholder="Note" style="margin-top:10px;min-height:60px">${esc(mine.note || '')}</textarea>
      ${mine.via ? `<div class="muted sm" style="margin-top:6px">via ${esc(mine.via)}</div>` : ''}`
      : `<button class="btn pri" id="saveBtn">Save to my map</button>`}
    ${others.length ? `<div class="k">Friends</div><div class="list">${others.map(t => { const q = person(t.person_id) || {}; const [l, c] = label(t.rating); return `<div>
      <div class="row sm" style="gap:6px"><span class="dot" style="background:${q.color}"></span><b style="font-weight:500">${esc(q.name)}</b><span class="rlabel ${c}" style="margin:0">${l}</span></div>
      ${t.note ? `<div class="quote" style="margin-top:4px">${esc(t.note)}</div>` : ''}
      ${(t.tags || []).length ? `<div class="muted sm" style="margin-top:4px">${t.tags.map(esc).join(' · ')}</div>` : ''}</div>`; }).join('')}</div>` : ''}
    <div class="row" style="margin-top:18px;gap:8px">
      <a class="btn sm" style="display:inline-flex;align-items:center;text-decoration:none;color:inherit" href="https://maps.apple.com/?daddr=${p.lat},${p.lng}&q=${encodeURIComponent(p.name)}" target="_blank" rel="noopener">Directions</a>
      <a class="btn sm" style="display:inline-flex;align-items:center;text-decoration:none;color:inherit" href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(p.name + ' ' + (p.address || p.area || ''))}" target="_blank" rel="noopener">Google</a>
      ${mine ? '<button class="btn sm" id="rmBtn" style="margin-left:auto;color:var(--muted)">Remove</button>' : ''}
    </div>`, 'place');
  b.scrollTop = sc;
  b.querySelector('#cls').onclick = closeSheet;
  b.querySelector('#saveBtn') && (b.querySelector('#saveBtn').onclick = async () => { await upsertTake(id, {}); openPlace(id); });
  b.querySelectorAll('#stars button').forEach(x => x.onclick = async () => { const r = +x.dataset.r; await upsertTake(id, { rating: mine.rating === r ? null : r }); openPlace(id, true); });
  b.querySelectorAll('[data-rm]').forEach(x => x.onclick = async () => { await upsertTake(id, { tags: mine.tags.filter(t => t !== x.dataset.rm) }); openPlace(id, true); });
  const ti = b.querySelector('#tagIn');
  if (ti) ti.onkeydown = async e => { if (e.key === 'Enter' || e.key === ',') { e.preventDefault(); const v = ti.value.trim().toLowerCase().slice(0, 24); if (v && !mine.tags.includes(v)) { await upsertTake(id, { tags: [...mine.tags, v] }); openPlace(id, true); setTimeout(() => $('#tagIn')?.focus(), 50); } } };
  if (ti) ti.onchange = () => ti.onkeydown({ key: 'Enter', preventDefault() {} });
  const ni = b.querySelector('#noteIn'); if (ni) ni.onblur = () => ni.value !== (mine.note || '') && upsertTake(id, { note: ni.value.trim() || null });
  b.querySelector('#rmBtn') && (b.querySelector('#rmBtn').onclick = async () => {
    await db.from('takes').delete().eq('id', mine.id); S.takes = S.takes.filter(t => t.id !== mine.id);
    closeSheet(); render(); toast('Removed from your map');
  });
}
async function upsertTake(placeId, patch) {
  const cur = myTake(placeId);
  const row = Object.assign({ group_id: S.group.id, place_id: placeId, person_id: S.me, rating: cur?.rating ?? null, note: cur?.note ?? null, tags: cur?.tags ?? [], via: cur?.via ?? null }, patch, { updated_at: new Date().toISOString() });
  const { data, error } = await db.from('takes').upsert(row, { onConflict: 'place_id,person_id' }).select().single();
  if (error) { toast('Didn\'t save. Try again.'); return null; }
  S.takes = S.takes.filter(t => t.id !== data.id && !(t.place_id === placeId && t.person_id === S.me)).concat(data); render(); return data;
}
async function ensurePlace(c) {
  const near = S.places.find(p => (c.source_id && p.source_id === c.source_id) || (p.name.toLowerCase() === c.name.toLowerCase() && Math.abs(p.lat - c.lat) < .002 && Math.abs(p.lng - c.lng) < .002));
  if (near) return near;
  const { data, error } = await db.from('places').insert({ group_id: S.group.id, name: c.name.slice(0, 80), lat: c.lat, lng: c.lng, address: c.address || null, area: c.area || null, category: c.category || 'other', source: c.source_id ? 'osm' : null, source_id: c.source_id || null }).select().single();
  if (error) return null; S.places.push(data); return data;
}

// ---------- search & add ----------
$('#searchBtn').onclick = () => {
  const b = sheet(`<div class="row"><input class="f" id="q" placeholder="Search spots or places" autocomplete="off"><button class="x" id="cls">✕</button></div><div id="res" class="list" style="margin-top:8px"></div>`, 'search', true);
  b.querySelector('#cls').onclick = closeSheet;
  const q = b.querySelector('#q'); setTimeout(() => q.focus(), 50); let t;
  q.oninput = () => { clearTimeout(t); t = setTimeout(() => runSearch(q.value.trim()), 300); };
};
async function runSearch(q) {
  const res = $('#res'); if (!res) return; if (!q) { res.innerHTML = ''; return; }
  const n = q.toLowerCase();
  const local = S.places.filter(p => takesOf(p.id).length && (p.name.toLowerCase().includes(n) || takesOf(p.id).some(t => (t.tags || []).some(g => g.includes(n)) || (t.note || '').toLowerCase().includes(n)))).slice(0, 8);
  const row = (title, sub, attrs) => `<button class="row" style="width:100%;text-align:left" ${attrs}><span style="flex:1"><span style="display:block;font-weight:500">${esc(title)}</span><span class="muted sm">${esc(sub)}</span></span></button>`;
  res.innerHTML = local.map(p => row(p.name, [p.area, takesOf(p.id).map(t => person(t.person_id)?.name).filter(Boolean).join(', ')].filter(Boolean).join(' · '), `data-p="${p.id}"`)).join('') + '<div class="muted sm" id="ext">Searching…</div>';
  res.querySelectorAll('[data-p]').forEach(x => x.onclick = () => { const p = S.places.find(y => y.id === x.dataset.p); map.flyTo({ center: [p.lng, p.lat], zoom: Math.max(map.getZoom(), 14) }); openPlace(p.id); });
  try {
    const c = map.getCenter();
    const r = await fetch(`https://photon.komoot.io/api/?limit=6&q=${encodeURIComponent(q)}&lat=${c.lat}&lon=${c.lng}`).then(r => r.json());
    if ($('#q')?.value.trim() !== q) return;
    const ext = (r.features || []).map(f => { const pr = f.properties; return { name: pr.name || q, lat: f.geometry.coordinates[1], lng: f.geometry.coordinates[0], area: pr.district || pr.locality || pr.city || '', address: [pr.street, pr.district || pr.locality, pr.city].filter(Boolean).join(', '), source_id: pr.osm_type + pr.osm_id, category: AtlasImport.catOf([pr.name, pr.osm_value, pr.osm_key].join(' ')) }; }).filter(x => x.name);
    $('#ext').outerHTML = ext.map((x, i) => row(x.name, [x.area, x.address && x.address !== x.area ? x.address : ''].filter(Boolean).join(' · ').slice(0, 80), `data-x="${i}"`)).join('') || '';
    res.querySelectorAll('[data-x]').forEach(el => el.onclick = async () => { const x = ext[+el.dataset.x]; const p = await ensurePlace(x); if (!p) return toast('Couldn\'t add.'); await upsertTake(p.id, {}); map.flyTo({ center: [p.lng, p.lat], zoom: Math.max(map.getZoom(), 14) }); openPlace(p.id); });
  } catch (e) { const x = $('#ext'); if (x) x.textContent = ''; }
}
let pressT; map.on('touchstart', e => { if (e.originalEvent.touches.length !== 1) return; pressT = setTimeout(() => addHere(e.lngLat), 600); });
['touchend', 'touchmove', 'dragstart', 'zoomstart'].forEach(ev => map.on(ev, () => clearTimeout(pressT)));
map.on('contextmenu', e => addHere(e.lngLat));
function addHere(ll) {
  if (S.preview || S.sending) return;
  const b = sheet(`<div class="row between"><h2>Add a spot here</h2><button class="x" id="cls">✕</button></div>
    <form id="addF" class="row" style="margin-top:12px"><input class="f" id="nm" placeholder="Name"><button class="btn pri">Add</button></form>`, 'add');
  b.querySelector('#cls').onclick = closeSheet; setTimeout(() => b.querySelector('#nm').focus(), 50);
  b.querySelector('#addF').onsubmit = async e => { e.preventDefault(); const name = b.querySelector('#nm').value.trim(); if (!name) return;
    const p = await ensurePlace({ name, lat: ll.lat, lng: ll.lng, category: AtlasImport.catOf(name) }); if (!p) return toast('Couldn\'t add.'); await upsertTake(p.id, {}); openPlace(p.id); };
}
$('#locateBtn').onclick = () => navigator.geolocation?.getCurrentPosition(p => map.flyTo({ center: [p.coords.longitude, p.coords.latitude], zoom: 15 }), () => toast('Location is off for this site.'));

// ---------- me ----------
$('#meBtn').onclick = () => {
  const link = location.origin + location.pathname + '#k=' + key;
  const b = sheet(`<div class="row between"><h2>${esc(S.group.name)}</h2><button class="x" id="cls">✕</button></div>
    <div class="k">People</div><div class="list">${S.people.map(p => `<div class="row" style="gap:8px"><span class="dot" style="background:${p.color}"></span>${esc(p.name)}${p.id === S.me ? ' <span class="muted sm">· you</span>' : ''}<span class="muted sm" style="margin-left:auto">${S.takes.filter(t => t.person_id === p.id).length}</span></div>`).join('')}</div>
    <div class="k">Invite</div><div class="row"><input class="f" readonly value="${esc(link)}" id="lnk"><button class="btn" id="cp">Copy</button></div>
    <div class="row" style="margin-top:18px"><button class="btn sm" id="sw" style="color:var(--muted)">Not ${esc(me().name)}?</button></div>`, 'me');
  b.querySelector('#cls').onclick = closeSheet;
  b.querySelector('#cp').onclick = async () => { try { await navigator.clipboard.writeText(link); toast('Copied'); } catch (e) { b.querySelector('#lnk').select(); } };
  b.querySelector('#sw').onclick = () => { closeSheet(); S.me = null; ls.set('atlas.me', ''); whoScreen(); };
};

// ---------- inbox & shared maps (shares and imports land the same way) ----------
$('#inboxBtn').onclick = () => {
  const list = inbox();
  const b = sheet(`<div class="row between"><h2>Shared with you</h2><button class="x" id="cls">✕</button></div>
    <div class="list" style="margin-top:8px">${list.length ? list.map(s => { const f = person(s.from_person_id); const n = S.items.filter(i => i.share_id === s.id).length, u = unsavedIn(s);
      return `<button class="row" data-s="${s.id}" style="width:100%;text-align:left"><span class="dot" style="background:${f ? f.color : 'var(--ink)'}"></span><span style="flex:1"><span style="display:block;font-weight:500">${esc(s.label)}</span><span class="muted sm">${n} spots${u && u < n ? ' · ' + u + ' new' : ''}</span></span></button>`; }).join('') : '<div class="muted sm">Nothing yet.</div>'}</div>`, 'inbox');
  b.querySelector('#cls').onclick = closeSheet;
  b.querySelectorAll('[data-s]').forEach(x => x.onclick = () => openShare(x.dataset.s));
};
function openShare(id, unplaced) {
  const s = S.shares.find(x => x.id === id); const from = person(s.from_person_id);
  const rows = S.items.filter(i => i.share_id === id).map(i => ({ key: i.id, place: S.places.find(p => p.id === i.place_id), note: i.note, rating: i.rating, section: i.section, color: from?.color,
    save: () => upsertTake(i.place_id, { note: s.kind === 'import' ? (i.note || null) : null, tags: i.tags || [], via: s.kind === 'import' ? s.label : (from ? from.name : s.label) }) })).filter(r => r.place);
  openList({ title: s.label, rows, unplaced, done: () => endShare(id), reopen: () => openShare(id, unplaced) });
}
function openFriend(pid) {
  const f = person(pid); if (!f) return;
  const rows = S.takes.filter(t => t.person_id === pid).map(t => ({ key: t.id, place: S.places.find(p => p.id === t.place_id), note: t.note, rating: t.rating, section: CAT_NAMES[S.places.find(p => p.id === t.place_id)?.category] || '', color: f.color,
    save: () => upsertTake(t.place_id, { via: f.name }) })).filter(r => r.place && !(r.rating != null && r.rating < 3));
  rows.sort((a, b) => a.section.localeCompare(b.section) || (b.rating ?? 0) - (a.rating ?? 0));
  if (!rows.length) return toast(f.name + ' hasn\'t saved anything yet.');
  openList({ title: f.name, rows, color: f.color, done: endPreview, reopen: () => openFriend(pid) });
}
function openList(o) {
  const first = !S.preview; S.preview = { ids: o.rows.map(r => r.place.id) }; S.openId = null;
  renderFilters(); renderPins();
  if (first && o.rows.length) { const bb = new maplibregl.LngLatBounds(); o.rows.forEach(r => bb.extend([r.place.lng, r.place.lat])); map.fitBounds(bb, { padding: wide() ? { top: 60, bottom: 60, left: 450, right: 80 } : { top: 90, bottom: window.innerHeight * .52, left: 40, right: 40 }, maxZoom: 15, duration: 600 }); }
  const sections = [...new Set(o.rows.map(r => r.section || ''))];
  const left = o.rows.filter(r => !myTake(r.place.id)).length;
  const b = sheet(`<div class="row between"><div class="row" style="gap:8px">${o.color ? `<span class="dot" style="background:${o.color}"></span>` : ''}<h2>${esc(o.title)}</h2><span class="muted sm">${o.rows.length}</span></div>
      <div class="row" style="gap:6px">${left ? '<button class="btn sm pri" id="all">Save all</button>' : ''}<button class="btn sm" id="done">Done</button></div></div>
    ${sections.map(sec => `${sec ? `<div class="k">${esc(sec)}</div>` : '<div style="height:8px"></div>'}<div class="list">${o.rows.filter(r => (r.section || '') === sec).map((r, k) => {
      const saved = !!myTake(r.place.id), [l, c] = label(r.rating); return `<div class="row" data-f="${r.place.id}"><span class="ico" style="width:20px"><svg viewBox="0 0 24 24">${ICONS[r.place.category] || ICONS.other}</svg></span>
        <span style="flex:1"><span style="display:block;font-weight:500">${esc(r.place.name)}${r.rating != null ? ` <span class="rlabel ${c}" style="margin-left:4px">${l}</span>` : ''}</span>${r.note ? `<span class="quote" style="font-size:13px;display:block">${esc(r.note)}</span>` : ''}</span>
        <button class="btn sm${saved ? ' done' : ''}" data-sv="${esc(r.key)}" ${saved ? 'disabled' : ''}>${saved ? 'Saved' : 'Save'}</button></div>`; }).join('')}</div>`).join('')}
    ${o.unplaced && o.unplaced.length ? `<div class="k">Couldn't place</div><div class="list">${o.unplaced.map((u, k) => `<div class="row"><span style="flex:1">${esc(u.name)}</span><button class="btn sm" data-u="${k}">Find</button></div>`).join('')}</div>` : ''}`, 'list', true);
  b.querySelector('#done').onclick = o.done;
  b.querySelector('#all') && (b.querySelector('#all').onclick = async () => { for (const r of o.rows) if (!myTake(r.place.id)) await r.save(); o.reopen(); toast('Saved'); });
  b.querySelectorAll('[data-sv]').forEach(x => x.onclick = async e => { e.stopPropagation(); const r = o.rows.find(y => String(y.key) === x.dataset.sv); await r.save(); o.reopen(); });
  b.querySelectorAll('[data-f]').forEach(x => x.onclick = () => focusItem(x.dataset.f));
  b.querySelectorAll('[data-u]').forEach(x => x.onclick = () => { o.done(); $('#searchBtn').onclick(); setTimeout(() => { $('#q').value = o.unplaced[+x.dataset.u].name; runSearch($('#q').value); }, 80); });
}
function focusItem(pid) { const p = S.places.find(x => x.id === pid); if (!p) return; map.flyTo({ center: [p.lng, p.lat], zoom: Math.max(map.getZoom(), 14.5), offset: wide() ? [210, 0] : [0, -window.innerHeight * .22] }); document.querySelectorAll('[data-f]').forEach(e => e.style.background = e.dataset.f === pid ? 'var(--raised)' : ''); }
function endShare(id) {
  const s = S.shares.find(x => x.id === id);
  if (s && unsavedIn(s) === 0 && s.to_person_id === S.me) { s.dismissed = true; db.from('shares').update({ dismissed: true }).eq('id', id).then(() => {}); }
  endPreview();
}
function endPreview() { S.preview = null; closeSheet(); render(); }

// ---------- send what's on screen ----------
$('#sendBtn').onclick = () => {
  const bnd = map.getBounds();
  const ids = S.places.filter(p => visible(p) && bnd.contains([p.lng, p.lat])).map(p => p.id);
  if (!ids.length) return toast('No spots on screen to send.');
  S.sending = { ids: new Set(ids), to: null };
  const frame = document.createElement('div'); frame.className = 'frame'; frame.id = 'frame'; document.body.appendChild(frame);
  renderFilters(); drawSend();
};
function drawSend() {
  const sd = S.sending, others = S.people.filter(p => p.id !== S.me);
  const b = sheet(`<div class="row between"><h2>Send ${sd.ids.size} spot${sd.ids.size === 1 ? '' : 's'}</h2><button class="x" id="cls">✕</button></div>
    <div class="k">To</div><div class="tagrow"><button class="chip${sd.to === null ? ' on' : ''}" data-to="">Everyone</button>${others.map(p => `<button class="chip${sd.to === p.id ? ' on' : ''}" data-to="${p.id}"><span class="dot" style="background:${p.color}"></span>${esc(p.name)}</button>`).join('')}</div>
    <input class="f" id="ttl" placeholder="Name it (optional)" style="margin-top:12px">
    <button class="btn pri" id="go" style="width:100%;margin-top:12px">Send</button>`, 'send');
  b.querySelector('#cls').onclick = endSend;
  b.querySelectorAll('[data-to]').forEach(x => x.onclick = () => { sd.to = x.dataset.to || null; drawSend(); });
  b.querySelector('#go').onclick = async () => {
    const lbl = b.querySelector('#ttl').value.trim() || `${me().name}'s ${areaName([...sd.ids])} spots`;
    const { data: sh, error } = await db.from('shares').insert({ group_id: S.group.id, kind: 'share', from_person_id: S.me, to_person_id: sd.to, label: lbl.slice(0, 80) }).select().single();
    if (error) return toast('Didn\'t send. Try again.');
    const rows = [...sd.ids].map((pid, k) => { const t = myTake(pid) || {}; return { group_id: S.group.id, share_id: sh.id, place_id: pid, note: t.note || null, tags: t.tags || [], rating: t.rating ?? null, position: k }; });
    await db.from('share_items').insert(rows);
    endSend(); load(); toast('Sent');
  };
}
function endSend() { S.sending = null; $('#frame')?.remove(); closeSheet(); render(); }
function areaName(ids) { const a = {}; ids.forEach(id => { const p = S.places.find(x => x.id === id); p?.area && (a[p.area] = (a[p.area] || 0) + 1); }); return Object.entries(a).sort((x, y) => y[1] - x[1])[0]?.[0] || 'trip'; }

// ---------- import ----------
$('#importBtn').onclick = () => {
  const b = sheet(`<div class="row between"><h2>Import</h2><button class="x" id="cls">✕</button></div>
    <textarea class="f" id="txt" placeholder="Paste a list of spots" style="margin-top:12px;min-height:150px"></textarea>
    <div class="row" style="margin-top:8px"><label class="btn sm" style="display:inline-flex;align-items:center">Attach a doc<input type="file" id="file" accept=".txt,.md,.pdf,.docx,.csv,text/*" hidden></label><span class="muted sm" id="fname"></span></div>
    <input class="f" id="from" placeholder="From (e.g. Ana's Rio list)" style="margin-top:10px">
    <button class="btn pri" id="go" style="width:100%;margin-top:12px">Find spots</button>
    <div id="st" style="margin-top:12px"></div>`, 'import', true);
  b.querySelector('#cls').onclick = closeSheet;
  b.querySelector('#file').onchange = async e => { const f = e.target.files[0]; if (!f) return; b.querySelector('#fname').textContent = 'Reading…';
    try { b.querySelector('#txt').value = await AtlasImport.readFile(f); b.querySelector('#fname').textContent = f.name; if (!b.querySelector('#from').value) b.querySelector('#from').value = f.name.replace(/\.[^.]+$/, ''); } catch (er) { b.querySelector('#fname').textContent = 'Couldn\'t read that file.'; } };
  b.querySelector('#go').onclick = async () => {
    const text = b.querySelector('#txt').value.trim(); if (!text) return;
    const go = b.querySelector('#go'); go.disabled = true; const st = b.querySelector('#st');
    st.innerHTML = '<div class="muted sm">Reading…</div>';
    const { items } = await AtlasImport.parse(text);
    if (!items.length) { st.innerHTML = '<div class="muted sm">No spots found. Try one per line.</div>'; go.disabled = false; return; }
    st.innerHTML = `<div class="muted sm" id="pl">Placing ${items.length} spots…</div><div class="prog" style="margin-top:6px"><i id="pb"></i></div>`;
    const c = map.getCenter();
    const located = await AtlasImport.locate(items, [c.lat, c.lng], (d, n) => { const pb = $('#pb'); if (pb) pb.style.width = (100 * d / n) + '%'; });
    const placed = located.filter(x => x.lat != null), unplaced = located.filter(x => x.lat == null);
    const lbl = (b.querySelector('#from').value.trim() || 'Imported list').slice(0, 80);
    const { data: sh, error } = await db.from('shares').insert({ group_id: S.group.id, kind: 'import', from_person_id: null, to_person_id: S.me, label: lbl }).select().single();
    if (error) { st.innerHTML = '<div class="muted sm">Didn\'t save. Try again.</div>'; go.disabled = false; return; }
    const rows = [];
    for (const [k, x] of placed.entries()) { const p = await ensurePlace(x); if (p) rows.push({ group_id: S.group.id, share_id: sh.id, place_id: p.id, note: x.note ? x.note.slice(0, 400) : null, tags: x.tags || [], section: x.section ? x.section.slice(0, 60) : null, position: k }); }
    const ins = rows.length ? await db.from('share_items').insert(rows).select() : { data: [] };
    S.shares.unshift(sh); S.items.push(...(ins.data || []));
    openShare(sh.id, unplaced);
  };
};

// ---------- toast ----------
let tt; function toast(m) { const t = $('#toast'); t.textContent = m; t.hidden = false; clearTimeout(tt); tt = setTimeout(() => t.hidden = true, 2600); }
})();
