(() => {
// ================= setup =================
const C = window.ATLAS;
const COLORS = ['#C2410C', '#2F7D4F', '#3B5BDB', '#7C3AED', '#0F766E', '#BE185D', '#A16207', '#475569', '#0E7490', '#9D174D'];
// Kedi's 7 map icon categories
const CATS = [
  ['eat', 'Eat', '<path d="M7 3v8M5 3v5a2 2 0 0 0 4 0V3M7 11v10M16 3c-2 2-2 7 0 8v10"/>', ['Date Night', 'Italian', 'Pizza', 'Japanese', 'Seafood', 'Brunch', 'Late Night']],
  ['coffee', 'Coffee & Bakery', '<path d="M4 9h13v4a6 6 0 0 1-6 6h-1a6 6 0 0 1-6-6zM17 11h2a2 2 0 0 1 0 4h-2"/>', ['Espresso', 'Bakery & Pastry', 'Work Friendly', 'Morning Bite']],
  ['drink', 'Drink & Nightlife', '<path d="M6 4h12l-6 8zM12 12v8M8 20h8"/>', ['Wine Bar', 'Cocktails', 'Live Music', 'Samba', 'Dancing', 'Rooftop', 'Late Night']],
  ['culture', 'Experience & Culture', '<path d="M12 3l2.6 5.6 6 .7-4.5 4 1.3 6L12 16.4 6.6 19.3l1.3-6-4.5-4 6-.7Z"/>', ['Museum', 'Gallery', 'Live Music', 'Market', 'Architecture', 'Tour']],
  ['shop', 'Shopping', '<path d="M5 8h14l-1 12H6zM9 8a3 3 0 0 1 6 0"/>', ['Vintage', 'Boutique', 'Design & Home', 'Records', 'Market']],
  ['outdoors', 'Outdoors & Activity', '<path d="M3 19 9 9l4 6 3-4 5 8z"/>', ['Beach', 'Hike', 'Waterfall', 'Viewpoint', 'Sunset', 'Boat', 'Surf']],
  ['stay', 'Stay', '<path d="M3 20V10l9-6 9 6v10M9 20v-6h6v6"/>', ['Boutique Hotel', 'Pousada', 'Weekend Escape']]
];
const CAT = Object.fromEntries(CATS.map(c => [c[0], { name: c[1], icon: c[2], subs: c[3] }]));
const cat7 = c => ({ music: 'drink', beach: 'outdoors' })[c] || (CAT[c] ? c : 'culture');
const icon = c => CAT[cat7(c)].icon;
const STAR = 'M12 2.5l2.9 6 6.6.8-4.9 4.5 1.3 6.5L12 17l-5.9 3.3 1.3-6.5L2.5 9.3l6.6-.8z';
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ls = { get: k => { try { return localStorage.getItem(k); } catch (e) { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} } };
const label = r => r == null ? ['Haven\'t been', 'none'] : r >= 4.5 ? ['Must hit', 'must'] : r >= 3 ? ['Good', 'good'] : ['Skip', 'skip'];
const initials = n => (n || '?').trim().split(/\s+/).map(w => w[0]).join('').slice(0, 2).toUpperCase();
const wide = () => window.innerWidth >= 900;
const ago = t => { const m = (Date.now() - new Date(t)) / 6e4; return m < 60 ? Math.max(1, Math.round(m)) + 'm' : m < 1440 ? Math.round(m / 60) + 'h' : Math.round(m / 1440) + 'd'; };

let key = null;
const hm = location.hash.match(/k=([A-Za-z0-9_-]{8,})/);
if (hm) { key = hm[1]; ls.set('atlas.key', key); history.replaceState(null, '', location.pathname); } else key = ls.get('atlas.key');

const S = { group: null, people: [], places: [], takes: [], shares: [], items: [], me: ls.get('atlas.me'),
  scope: 'mine', tab: 'map', filt: { rating: null, cat: null, tag: null }, preview: null, sending: null, openId: null, markers: new Map(), seen: +(ls.get('atlas.seen') || 0) };
let db, map;

if (!key) { screen(`<h1>ATLAS</h1><p style="color:#8e8e93;margin:0">Open the link from your group to join.</p>`); return; }
window.ATLAS.groupKey = key;
db = supabase.createClient(C.supabaseUrl, C.supabaseKey, { global: { headers: { 'x-atlas-key': key } }, auth: { persistSession: false } });

map = new maplibregl.Map({ container: 'map', style: 'https://tiles.openfreemap.org/styles/positron', center: [-44.6, -23.1], zoom: 7, attributionControl: { compact: true }, pitchWithRotate: false, dragRotate: false });
map.touchZoomRotate.disableRotation();
map.on('zoom', () => document.body.classList.toggle('labels', map.getZoom() >= 13));

// Real places from the map data: tap a gray dot to see it.
map.on('load', () => {
  try {
    map.addLayer({ id: 'atlas-poi', type: 'circle', source: 'openmaptiles', 'source-layer': 'poi', minzoom: 14, filter: ['has', 'name'],
      paint: { 'circle-radius': ['interpolate', ['linear'], ['zoom'], 14, 2, 17, 3.5], 'circle-color': '#9b9b97', 'circle-stroke-color': '#fff', 'circle-stroke-width': 1 } });
    map.addLayer({ id: 'atlas-poi-label', type: 'symbol', source: 'openmaptiles', 'source-layer': 'poi', minzoom: 16, filter: ['has', 'name'],
      layout: { 'text-field': ['get', 'name'], 'text-font': ['Noto Sans Regular'], 'text-size': 10, 'text-offset': [0, .9], 'text-anchor': 'top', 'text-max-width': 8 },
      paint: { 'text-color': '#73737a', 'text-halo-color': '#fff', 'text-halo-width': 1 } });
  } catch (e) {}
  map.on('click', 'atlas-poi', e => { S.poiTap = Date.now(); const f = e.features[0]; if (!f || S.sending || S.preview) return;
    const pr = f.properties, [lng, lat] = f.geometry.coordinates; peekPoi({ name: pr.name, lat, lng, category: cat7(AtlasImport.catOf([pr.class, pr.subclass, pr.name].join(' '))), source_id: 'omt' + (f.id ?? pr.name) }); });
  map.on('mouseenter', 'atlas-poi', () => map.getCanvas().style.cursor = 'pointer');
  map.on('mouseleave', 'atlas-poi', () => map.getCanvas().style.cursor = '');
});
map.on('click', () => { if (Date.now() - (S.poiTap || 0) < 300) return; $('#plusMenu').hidden = true; if (!S.preview && !S.sending) { closeSheet(); hidePeek(); } });

load(true).then(() => {
  if (!S.group) { screen(`<h1>ATLAS</h1><p style="color:#8e8e93;margin:0">This link doesn't open your group. Ask for a new one.</p>`); return; }
  if (S.group.center_lat) map.jumpTo({ center: [S.group.center_lng, S.group.center_lat], zoom: S.group.zoom || 8 });
  if (!S.people.find(p => p.id === S.me)) whoScreen(); else { render(); fitMine(); }
});
setInterval(() => !document.hidden && load(), 25000);
document.addEventListener('visibilitychange', () => !document.hidden && load());

async function load(first) {
  const q = t => db.from(t).select('*');
  const [gr, pe, pl, ta, sh, it] = await Promise.all([db.from('groups').select('*').limit(1), q('people').order('created_at'), q('places'), q('takes'), q('shares').order('created_at', { ascending: false }), q('share_items').order('position')]);
  if (gr.error) { if (first) toast('Can\'t reach Atlas. Check your connection.'); return; }
  S.group = gr.data[0] || null; S.people = pe.data || []; S.places = pl.data || []; S.takes = ta.data || []; S.shares = sh.data || []; S.items = it.data || [];
  if (!first) render(true);
}
function fitMine() { const mine = S.places.filter(p => myTake(p.id)); if (mine.length < 2) return; const bb = new maplibregl.LngLatBounds(); mine.forEach(p => bb.extend([p.lng, p.lat])); map.fitBounds(bb, { padding: 80, maxZoom: 14, duration: 0 }); }

// ================= join =================
function whoScreen() {
  const el = screen(`<h1>ATLAS</h1><div class="lbl" style="color:#8e8e93">WHO ARE YOU</div>
    <div>${S.people.map(p => `<button class="who" data-id="${p.id}"><span class="av" style="${p.avatar_url ? `background-image:url('${esc(p.avatar_url)}')` : 'background-color:#2c2c30'}">${p.avatar_url ? '' : esc(initials(p.name))}</span>${esc(p.name)}</button>`).join('')}</div>
    <form id="newMe" class="row" style="margin-top:16px"><input class="f" id="myName" placeholder="Your name" autocomplete="given-name" maxlength="40"><button class="btn pri" style="height:46px;padding:0 20px">Join</button></form>`);
  el.querySelectorAll('.who').forEach(b => b.onclick = () => { S.me = b.dataset.id; ls.set('atlas.me', S.me); el.remove(); render(); fitMine(); });
  el.querySelector('#newMe').onsubmit = async e => {
    e.preventDefault(); const name = el.querySelector('#myName').value.trim(); if (!name) return;
    const used = new Set(S.people.map(p => p.color)); const color = COLORS.find(c => !used.has(c)) || COLORS[S.people.length % COLORS.length];
    const { data, error } = await db.from('people').insert({ group_id: S.group.id, name, color }).select().single();
    if (error) return toast('Couldn\'t join. Try again.');
    S.people.push(data); S.me = data.id; ls.set('atlas.me', S.me); el.remove(); render(); toast('Tip: Share → Add to Home Screen');
  };
}
function screen(html) { const d = document.createElement('div'); d.className = 'screen'; d.innerHTML = `<div style="width:100%;max-width:380px;margin:0 auto">${html}</div>`; document.body.appendChild(d); return d; }

// ================= derived =================
const person = id => S.people.find(p => p.id === id);
const me = () => person(S.me);
const takesOf = pid => S.takes.filter(t => t.place_id === pid);
const myTake = pid => S.takes.find(t => t.place_id === pid && t.person_id === S.me);
const best = ts => ts.reduce((m, t) => t.rating != null && (m == null || t.rating > m) ? t.rating : m, null);
const inbox = () => S.shares.filter(s => !s.dismissed && s.from_person_id !== S.me && (s.to_person_id === S.me || s.to_person_id == null));
const unsavedIn = s => S.items.filter(i => i.share_id === s.id && !myTake(i.place_id)).length;
const newShares = () => inbox().filter(s => unsavedIn(s) > 0 && new Date(s.created_at) > S.seen).length;
function shownTakes(p) { return S.scope === 'mine' ? takesOf(p.id).filter(t => t.person_id === S.me) : takesOf(p.id); }
function visible(p) {
  const ts = shownTakes(p); if (!ts.length) return false;
  const f = S.filt, r = S.scope === 'mine' ? ts[0].rating : best(ts);
  if (f.rating === 'must' && !(r >= 4.5)) return false;
  if (f.rating === 'good' && !(r >= 3)) return false;
  if (f.rating === 'none' && r != null) return false;
  if (f.rating === 'skip') { if (!(r != null && r < 3)) return false; } else if (r != null && r < 3) return false;
  if (f.cat && cat7(p.category) !== f.cat) return false;
  if (f.tag && !ts.some(t => (t.tags || []).map(x => x.toLowerCase()).includes(f.tag.toLowerCase()))) return false;
  return true;
}

// ================= render =================
function render(fromPoll) {
  if (!S.group || !me()) return;
  const m = me(), av = $('#meBtn');
  av.style.backgroundImage = m.avatar_url ? `url('${m.avatar_url}')` : ''; av.textContent = m.avatar_url ? '' : initials(m.name);
  av.classList.toggle('dot', newShares() > 0);
  $('#scope').textContent = S.scope === 'mine' ? 'My Atlas' : 'Collective';
  renderChips(); renderPins();
  if (S.tab === 'moments') renderMoments();
  if (fromPoll && S.openId && !$('#sheet').hidden && $('#sheet').dataset.kind === 'place' && !document.activeElement.closest?.('#sheet')) openPlace(S.openId, true);
}
function renderChips() {
  const f = S.filt, n = ['rating', 'cat', 'tag'].filter(k => f[k]).length;
  const fc = $('#filterCount'); fc.textContent = n; fc.classList.toggle('n', n > 0);
  $('#mapTools').hidden = !!(S.preview || S.sending || S.tab !== 'map');
  const chip = (txt, k) => `<button class="chip on" data-k="${k}">${esc(txt)} <span style="opacity:.6">✕</span></button>`;
  $('#activeChips').innerHTML = (f.rating ? chip({ must: 'Must hit', good: 'Good+', none: 'Haven\'t been', skip: 'Skip' }[f.rating], 'rating') : '')
    + (f.cat ? chip(CAT[f.cat].name, 'cat') : '') + (f.tag ? chip(f.tag, 'tag') : '')
    + (S.scope === 'all' ? S.people.filter(p => p.id !== S.me).map(p => `<button class="chip" data-friend="${p.id}"><span class="dot" style="background:${p.color}"></span>${esc(p.name)}</button>`).join('') : '');
  $('#activeChips').querySelectorAll('[data-k]').forEach(b => b.onclick = () => { f[b.dataset.k] = null; if (b.dataset.k === 'cat') f.tag = null; render(); });
  $('#activeChips').querySelectorAll('[data-friend]').forEach(b => b.onclick = () => openFriend(b.dataset.friend));
}
function pinEl(p, ts, preview) {
  const d = document.createElement('div');
  const mine = myTake(p.id);
  const cols = preview ? [] : S.scope === 'mine' ? ['#000'] : [...new Set(ts.slice().sort((a, b) => (b.person_id === S.me) - (a.person_id === S.me)).map(t => t.person_id === S.me ? '#000' : person(t.person_id)?.color).filter(Boolean))];
  const r = preview ? null : (S.scope === 'mine' ? mine?.rating ?? null : best(ts));
  d.className = 'pin' + (r == null && !preview ? ' unrated' : '') + (preview ? ' preview' : '') + (S.openId === p.id ? ' sel' : '');
  let ring = '#000';
  if (cols.length > 1) { const g = 360 / cols.length; ring = 'conic-gradient(' + cols.map((c, i) => `#fff ${i * g}deg ${i * g + 6}deg, ${c} ${i * g + 6}deg ${(i + 1) * g}deg`).join(',') + ')'; }
  else if (cols.length) ring = cols[0];
  d.innerHTML = `<div class="disc" style="background:${ring}"><div class="in"><svg viewBox="0 0 24 24">${icon(p.category)}</svg></div>`
    + (r >= 4.5 ? `<svg class="st" viewBox="0 0 24 24"><path d="${STAR}" fill="#000" stroke="#fff" stroke-width="2"/></svg>` : '')
    + (cols.length >= 3 ? `<span class="ct">${cols.length}</span>` : '') + `</div><div class="lb">${esc(p.name)}</div>`;
  d.onclick = e => { e.stopPropagation(); preview ? focusItem(p.id) : peekPlace(p.id); };
  return d;
}
function renderPins() {
  S.markers.forEach(m => m.remove()); S.markers.clear();
  if (S.tab !== 'map') return;
  let list;
  if (S.preview) list = S.places.filter(p => S.preview.ids.includes(p.id)).map(p => [p, myTake(p.id) ? [myTake(p.id)] : null]);
  else list = S.places.filter(visible).map(p => [p, shownTakes(p)]);
  for (const [p, ts] of list) S.markers.set(p.id, new maplibregl.Marker({ element: pinEl(p, ts || [], !ts), anchor: 'top', offset: [0, -13] }).setLngLat([p.lng, p.lat]).addTo(map));
}

// ================= tabs, plus =================
$('#tabMoments').onclick = () => { S.tab = 'moments'; closeSheet(); hidePeek(); $('#moments').hidden = false; $('#tabMoments').classList.add('on'); $('#tabMap').classList.remove('on'); render(); };
$('#tabMap').onclick = () => {
  // Kedi: hold + slide to switch My Atlas / Collective. Web: tap Map again to switch.
  if (S.tab === 'map') { S.scope = S.scope === 'mine' ? 'all' : 'mine'; toast(S.scope === 'mine' ? 'My Atlas' : 'Collective: everyone\'s spots'); hidePeek(); }
  S.tab = 'map'; $('#moments').hidden = true; $('#tabMap').classList.add('on'); $('#tabMoments').classList.remove('on'); render();
};
$('#plusBtn').onclick = e => { e.stopPropagation(); $('#plusMenu').hidden = !$('#plusMenu').hidden; };
// Kedi: press-and-hold + then slide to a type. Web: tap + to open the menu, tap a type.
$('#plusMenu').onclick = e => { const a = e.target.dataset.act; if (!a) return; $('#plusMenu').hidden = true; if (S.tab !== 'map') $('#tabMap').onclick(); a === 'place' ? addPlace() : openImport(); };

// ================= peek (lower-third card) =================
function hidePeek() { $('#peek').hidden = true; if (S.openId && $('#sheet').hidden) { S.openId = null; renderPins(); } }
function peekPlace(id) {
  const p = S.places.find(x => x.id === id); if (!p) return;
  closeSheet(); S.openId = id; renderPins();
  const ts = takesOf(id), mine = myTake(id), r = mine ? mine.rating : best(ts), [l, c] = label(r);
  const who = ts.filter(t => t.person_id !== S.me).map(t => person(t.person_id)).filter(Boolean);
  const pk = $('#peek'); pk.hidden = false;
  pk.innerHTML = `<div class="grab"></div><div class="row"><button id="pkOpen" style="flex:1;text-align:left;min-width:0">
      <div class="row" style="gap:6px;align-items:baseline"><b style="font-size:15px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(p.name)}</b>${mine || r != null ? `<span class="rtag ${c}">${l}</span>` : ''}</div>
      <div class="muted" style="font-size:11.5px;margin-top:2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc([CAT[cat7(p.category)].name, p.area].filter(Boolean).join(' · '))}${who.length ? ' · ' + who.map(w => esc(w.name)).join(', ') : ''}</div></button>
    ${mine ? '' : '<button class="btn round" id="pkSave" aria-label="Save">+</button>'}<button class="btn" id="pkRate">Rate</button>
    <a class="btn pri" href="https://maps.apple.com/?daddr=${p.lat},${p.lng}&q=${encodeURIComponent(p.name)}" target="_blank" rel="noopener">Go</a></div>`;
  pk.querySelector('#pkOpen').onclick = () => openPlace(id);
  pk.querySelector('#pkSave') && (pk.querySelector('#pkSave').onclick = async () => { await upsertTake(id, { via: who[0]?.name || null }); toast('Saved to My Atlas'); peekPlace(id); });
  pk.querySelector('#pkRate').onclick = async () => { if (!mine) await upsertTake(id, { via: who[0]?.name || null }); openPlace(id); };
  swipeUp(pk, () => openPlace(id));
}
function peekPoi(c) {
  const ex = S.places.find(p => Math.abs(p.lat - c.lat) < .0004 && Math.abs(p.lng - c.lng) < .0004 && p.name.toLowerCase() === String(c.name).toLowerCase());
  if (ex && takesOf(ex.id).length) return peekPlace(ex.id);
  closeSheet(); S.openId = null; renderPins();
  const pk = $('#peek'); pk.hidden = false;
  pk.innerHTML = `<div class="grab"></div><div class="row"><div style="flex:1;min-width:0"><b style="font-size:15px">${esc(c.name)}</b>
      <div class="muted" style="font-size:11.5px;margin-top:2px">${esc(CAT[cat7(c.category)].name)}</div></div>
    <button class="btn round" id="pkSave" aria-label="Save">+</button><button class="btn" id="pkRate">Rate</button>
    <a class="btn pri" href="https://maps.apple.com/?daddr=${c.lat},${c.lng}&q=${encodeURIComponent(c.name)}" target="_blank" rel="noopener">Go</a></div>`;
  const save = async () => { const p = ex || await ensurePlace(c); if (!p) { toast('Couldn\'t add.'); return null; } await upsertTake(p.id, {}); return p; };
  pk.querySelector('#pkSave').onclick = async () => { const p = await save(); if (p) { toast('Saved to My Atlas'); peekPlace(p.id); } };
  pk.querySelector('#pkRate').onclick = async () => { const p = await save(); if (p) openPlace(p.id); };
}
function swipeUp(el, fn) { let y = null; el.ontouchstart = e => y = e.touches[0].clientY; el.ontouchend = e => { if (y != null && y - e.changedTouches[0].clientY > 40) fn(); y = null; }; }

// ================= sheets =================
function sheet(html, kind, tall) {
  hidePeek(); const s = $('#sheet'); s.hidden = false; s.dataset.kind = kind || ''; s.classList.toggle('tall', !!tall);
  $('#sheetBody').innerHTML = html; $('#sheetBody').scrollTop = 0; return $('#sheetBody');
}
function closeSheet() { if ($('#sheet').hidden) return; $('#sheet').hidden = true; S.openId = null; renderPins(); }
let dragY = null; $('#sheet .grab').addEventListener('touchstart', e => dragY = e.touches[0].clientY);
$('#sheet .grab').addEventListener('touchend', e => { if (dragY != null && e.changedTouches[0].clientY - dragY > 40 && !S.preview && !S.sending) closeSheet(); dragY = null; });

function starsHtml(r, id) {
  let h = `<div class="stars" id="${id || 'stars'}">`;
  for (let i = 1; i <= 5; i++) {
    const fill = r >= i ? 1 : r >= i - .5 ? .5 : 0;
    h += `<span class="star"><svg viewBox="0 0 24 24"><defs><clipPath id="c${id || 's'}${i}"><rect width="${fill * 24}" height="24"/></clipPath></defs><path d="${STAR}" fill="none" stroke="#b9b9be" stroke-width="1"/><path clip-path="url(#c${id || 's'}${i})" d="${STAR}" fill="#000"/></svg>
      <button aria-label="${i - .5} stars" data-r="${i - .5}" style="position:absolute;left:0;top:0;width:50%;height:100%"></button><button aria-label="${i} stars" data-r="${i}" style="position:absolute;right:0;top:0;width:50%;height:100%"></button></span>`;
  }
  const [l, c] = label(r); return h + `<span class="rl ${c}">${l}</span></div>`;
}

// ---------- spot detail ----------
function openPlace(id, keepScroll) {
  const p = S.places.find(x => x.id === id); if (!p) return closeSheet();
  S.openId = id; renderPins();
  const ts = takesOf(id), mine = myTake(id), others = ts.filter(t => t.person_id !== S.me);
  const photos = ts.flatMap(t => (t.photos || []).map(u => [u, t]));
  const sc = keepScroll ? $('#sheetBody').scrollTop : 0;
  const allTags = [...new Set(S.takes.flatMap(t => t.tags || []).concat(CAT[cat7(p.category)].subs.map(s => s.toLowerCase())))];
  const b = sheet(`
    <div class="sh"><h1>${esc(p.name)}</h1><button class="x" id="cls" aria-label="Close">✕</button></div>
    <div class="muted sm" style="margin-top:-6px">${esc([CAT[cat7(p.category)].name, p.area].filter(Boolean).join(' · '))}</div>
    ${photos.length || mine ? `<div class="photos" style="margin:14px -18px 0;padding:0 18px">${photos.map(([u]) => `<img src="${esc(u)}" alt="">`).join('')}${mine ? '<label class="add">+ Photo<input type="file" accept="image/*" id="ph" hidden></label>' : ''}</div>` : ''}
    ${mine ? `<div class="lbl">YOUR RATING</div>${starsHtml(mine.rating)}
      <div class="row" style="flex-wrap:wrap;gap:6px;margin-top:12px">${(mine.tags || []).map(t => `<button class="chip" data-rm="${esc(t)}">${esc(t)} <span style="opacity:.5">✕</span></button>`).join('')}
        <input class="f" id="tagIn" list="tagList" placeholder="+ tag" style="width:100px;height:30px;padding:0 10px;font-size:14px;border-radius:15px;border-style:dashed;background:#fff"><datalist id="tagList">${allTags.map(t => `<option value="${esc(t)}">`).join('')}</datalist></div>
      <textarea class="f" id="noteIn" placeholder="Write a note..." style="margin-top:12px;min-height:56px">${esc(mine.note || '')}</textarea>
      ${mine.via ? `<div class="muted sm" style="margin-top:6px">via ${esc(mine.via)}</div>` : ''}`
      : `<div style="margin-top:16px"><button class="btn pri" id="saveBtn" style="height:44px;padding:0 20px">+ Save to My Atlas</button></div>`}
    ${others.length ? `<div class="lbl">FRIENDS</div><div class="list">${others.map(t => { const q = person(t.person_id) || {}; const [l, c] = label(t.rating); return `<div style="font-size:13.5px;line-height:1.4">
      <b>${esc(q.name)}</b> <span class="rtag ${c}">${l}</span>${t.note ? ` · ${esc(t.note)}` : ''}${(t.tags || []).length ? `<div class="muted sm">${t.tags.map(esc).join(' · ')}</div>` : ''}</div>`; }).join('')}</div>` : ''}
    <div class="row" style="margin-top:18px;gap:8px">
      <a class="btn" href="https://maps.apple.com/?daddr=${p.lat},${p.lng}&q=${encodeURIComponent(p.name)}" target="_blank" rel="noopener">Directions</a>
      <a class="btn" href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(p.name + ' ' + (p.address || p.area || ''))}" target="_blank" rel="noopener">Google</a>
      ${mine ? '<button class="btn ghost" id="rmBtn" style="margin-left:auto">Remove</button>' : ''}</div>`, 'place', !!mine);
  b.scrollTop = sc;
  b.querySelector('#cls').onclick = closeSheet;
  b.querySelector('#saveBtn') && (b.querySelector('#saveBtn').onclick = async () => { await upsertTake(id, { via: others[0] ? person(others[0].person_id)?.name : null }); openPlace(id); });
  b.querySelectorAll('#stars button').forEach(x => x.onclick = async () => { const r = +x.dataset.r; await upsertTake(id, { rating: mine.rating === r ? null : r }); openPlace(id, true); });
  b.querySelectorAll('[data-rm]').forEach(x => x.onclick = async () => { await upsertTake(id, { tags: mine.tags.filter(t => t !== x.dataset.rm) }); openPlace(id, true); });
  const ti = b.querySelector('#tagIn');
  if (ti) { const add = async () => { const v = ti.value.trim().toLowerCase().slice(0, 24); if (v && !mine.tags.includes(v)) { await upsertTake(id, { tags: [...mine.tags, v] }); openPlace(id, true); setTimeout(() => $('#tagIn')?.focus(), 50); } };
    ti.onkeydown = e => { if (e.key === 'Enter' || e.key === ',') { e.preventDefault(); add(); } }; ti.onchange = add; }
  const ni = b.querySelector('#noteIn'); if (ni) ni.onblur = () => ni.value.trim() !== (mine.note || '') && upsertTake(id, { note: ni.value.trim() || null });
  const ph = b.querySelector('#ph'); if (ph) ph.onchange = async () => { const f = ph.files[0]; if (!f) return; toast('Uploading…'); const u = await uploadPhoto(f); if (u) { await upsertTake(id, { photos: [...(mine.photos || []), u] }); openPlace(id, true); } };
  b.querySelector('#rmBtn') && (b.querySelector('#rmBtn').onclick = async () => { await db.from('takes').delete().eq('id', mine.id); S.takes = S.takes.filter(t => t.id !== mine.id); closeSheet(); render(); toast('Removed from My Atlas'); });
}
async function upsertTake(placeId, patch) {
  const cur = myTake(placeId);
  const row = Object.assign({ group_id: S.group.id, place_id: placeId, person_id: S.me, rating: cur?.rating ?? null, note: cur?.note ?? null, tags: cur?.tags ?? [], via: cur?.via ?? null, photos: cur?.photos ?? [] }, patch, { updated_at: new Date().toISOString() });
  const { data, error } = await db.from('takes').upsert(row, { onConflict: 'place_id,person_id' }).select().single();
  if (error) { toast('Didn\'t save. Try again.'); return null; }
  S.takes = S.takes.filter(t => t.id !== data.id && !(t.place_id === placeId && t.person_id === S.me)).concat(data); render(); return data;
}
async function ensurePlace(c) {
  const near = S.places.find(p => (c.source_id && p.source_id === c.source_id) || (p.name.toLowerCase() === c.name.toLowerCase() && Math.abs(p.lat - c.lat) < .002 && Math.abs(p.lng - c.lng) < .002));
  if (near) return near;
  const { data, error } = await db.from('places').insert({ group_id: S.group.id, name: c.name.slice(0, 80), lat: c.lat, lng: c.lng, address: c.address || null, area: c.area || null, category: cat7(c.category || 'culture'), source: c.source_id ? 'osm' : null, source_id: c.source_id || null }).select().single();
  if (error) return null; S.places.push(data); return data;
}
async function uploadPhoto(file) {
  try {
    const img = await createImageBitmap(file); const k = Math.min(1, 1600 / Math.max(img.width, img.height));
    const cv = document.createElement('canvas'); cv.width = Math.round(img.width * k); cv.height = Math.round(img.height * k); cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
    const blob = await new Promise(r => cv.toBlob(r, 'image/jpeg', .82));
    const path = `${S.group.id}/${crypto.randomUUID()}.jpg`;
    const { error } = await db.storage.from('atlas').upload(path, blob, { contentType: 'image/jpeg' });
    if (error) throw error;
    return db.storage.from('atlas').getPublicUrl(path).data.publicUrl;
  } catch (e) { toast('Photo didn\'t upload. Try again.'); return null; }
}

// ---------- add place (Kedi's Add Place sheet) ----------
function addPlace(at) {
  const c = at || map.getCenter();
  let pick = null, mode = 'rate', rating = null, cat = null, tags = [], photos = [], cap = '';
  let nearby = [];
  try { nearby = map.queryRenderedFeatures({ layers: ['atlas-poi'] }).map(f => ({ name: f.properties.name, lat: f.geometry.coordinates[1], lng: f.geometry.coordinates[0], category: cat7(AtlasImport.catOf([f.properties.class, f.properties.subclass, f.properties.name].join(' '))), source_id: 'omt' + (f.id ?? f.properties.name) }))
    .filter((x, i, a) => x.name && a.findIndex(y => y.name === x.name) === i).sort((a, b) => Math.hypot(a.lat - c.lat, a.lng - c.lng) - Math.hypot(b.lat - c.lat, b.lng - c.lng)).slice(0, 10); } catch (e) {}
  const draw = () => {
    const typed = $('#nm')?.value;
    const b = sheet(`<div class="sh"><button class="btn ghost" id="cn" style="padding:0">Cancel</button><h2>Add Place</h2><button class="btn pri" id="ok">Add</button></div>
      ${nearby.length ? `<div class="lbl" style="margin-top:4px">PLACES NEARBY</div><div class="chips">${nearby.map((n, i) => `<button class="chip${pick && pick.name === n.name ? ' on' : ''}" data-n="${i}">${esc(n.name)}</button>`).join('')}</div>` : ''}
      <div class="lbl">PLACE NAME</div><input class="f" id="nm" placeholder="Search or type a name" autocomplete="off" style="font-weight:700">
      <div id="sug" class="list"></div>
      <div class="lbl">MAP ICON</div><div class="grid7">${CATS.map(([k, n, ic]) => `<button data-c="${k}" class="${cat === k ? 'on' : ''}" aria-label="${n}"><svg viewBox="0 0 24 24">${ic}</svg></button>`).join('')}</div>
      <div class="lbl">FILTERS</div><div class="row" style="flex-wrap:wrap;gap:6px">${(cat ? CAT[cat].subs : []).map(s => `<button class="chip${tags.includes(s.toLowerCase()) ? ' on' : ''}" data-t="${esc(s.toLowerCase())}">${esc(s)}</button>`).join('')}${tags.filter(t => !(cat ? CAT[cat].subs.map(s => s.toLowerCase()) : []).includes(t)).map(t => `<button class="chip on" data-t="${esc(t)}">${esc(t)}</button>`).join('')}<input class="f" id="tg" placeholder="+ tag" style="width:96px;height:30px;padding:0 10px;font-size:14px;border-radius:15px;border-style:dashed;background:#fff"></div>
      <div class="seg" style="margin-top:16px"><button data-m="rate" class="${mode === 'rate' ? 'on' : ''}">Rating</button><button data-m="want" class="${mode === 'want' ? 'on' : ''}">Want to Go</button></div>
      <div style="margin-top:10px">${mode === 'rate' ? starsHtml(rating, 'ar') : '<div class="muted sm" style="height:30px;display:flex;align-items:center">Saved as Haven\'t been</div>'}</div>
      <div class="row" style="margin-top:14px;align-items:flex-start"><textarea class="f" id="cap" placeholder="Write a note or caption..." style="min-height:44px;height:44px"></textarea><label class="btn" style="height:44px;border-radius:10px">+ Photos<input type="file" accept="image/*" id="aph" hidden></label></div>
      ${photos.length ? `<div class="photos" style="margin-top:8px">${photos.map(u => `<img src="${esc(u)}" alt="">`).join('')}</div>` : ''}`, 'add', true);
    const nm = b.querySelector('#nm'); nm.value = pick?.name || typed || '';
    const cp = b.querySelector('#cap'); cp.value = cap; cp.oninput = () => cap = cp.value;
    b.querySelector('#cn').onclick = closeSheet;
    b.querySelectorAll('[data-n]').forEach(x => x.onclick = () => { pick = nearby[+x.dataset.n]; $('#nm').value = pick.name; cat = cat || pick.category; draw(); });
    b.querySelectorAll('[data-c]').forEach(x => x.onclick = () => { cat = x.dataset.c; draw(); });
    b.querySelectorAll('[data-t]').forEach(x => x.onclick = () => { const t = x.dataset.t; tags = tags.includes(t) ? tags.filter(y => y !== t) : [...tags, t]; draw(); });
    b.querySelectorAll('[data-m]').forEach(x => x.onclick = () => { mode = x.dataset.m; if (mode === 'want') rating = null; draw(); });
    b.querySelectorAll('#ar button').forEach(x => x.onclick = () => { rating = rating === +x.dataset.r ? null : +x.dataset.r; draw(); });
    const tg = b.querySelector('#tg'); tg.onkeydown = e => { if (e.key === 'Enter' || e.key === ',') { e.preventDefault(); const v = tg.value.trim().toLowerCase(); if (v && !tags.includes(v)) { tags.push(v); draw(); } } };
    b.querySelector('#aph').onchange = async e => { const f = e.target.files[0]; if (!f) return; toast('Uploading…'); const u = await uploadPhoto(f); if (u) { photos.push(u); draw(); } };
    let t;
    nm.oninput = () => { pick = null; clearTimeout(t); t = setTimeout(async () => {
      const q = nm.value.trim(), sug = $('#sug'); if (!q || !sug) return;
      try { const r = await fetch(`https://photon.komoot.io/api/?limit=5&q=${encodeURIComponent(q)}&lat=${c.lat}&lon=${c.lng}`).then(r => r.json());
        const xs = (r.features || []).map(f => { const pr = f.properties; return { name: pr.name || q, lat: f.geometry.coordinates[1], lng: f.geometry.coordinates[0], area: pr.district || pr.locality || pr.city || '', address: [pr.street, pr.district || pr.locality, pr.city].filter(Boolean).join(', '), source_id: pr.osm_type + pr.osm_id, category: cat7(AtlasImport.catOf([pr.name, pr.osm_value, pr.osm_key].join(' '))) }; });
        if ($('#nm')?.value.trim() !== q) return;
        sug.innerHTML = xs.map((x, i) => `<button class="row" data-s="${i}" style="width:100%;text-align:left"><span style="flex:1"><b style="display:block;font-size:13.5px">${esc(x.name)}</b><span class="muted sm">${esc(x.address || x.area)}</span></span></button>`).join('');
        sug.querySelectorAll('[data-s]').forEach(el => el.onclick = () => { pick = xs[+el.dataset.s]; $('#nm').value = pick.name; cat = cat || pick.category; draw(); });
      } catch (e) {} }, 300); };
    b.querySelector('#ok').onclick = async () => {
      const name = (pick?.name || $('#nm').value).trim(); if (!name) return toast('Add a name');
      const p = await ensurePlace(pick ? { ...pick, category: cat || pick.category } : { name, lat: c.lat, lng: c.lng, category: cat || cat7(AtlasImport.catOf(name)) });
      if (!p) return toast('Couldn\'t add.');
      if (cat && p.category !== cat) { await db.from('places').update({ category: cat }).eq('id', p.id); p.category = cat; }
      await upsertTake(p.id, { rating: mode === 'rate' ? rating : null, tags, note: cap.trim() || null, photos });
      closeSheet(); map.flyTo({ center: [p.lng, p.lat], zoom: Math.max(map.getZoom(), 14) }); peekPlace(p.id); toast('Added to My Atlas');
    };
  };
  draw();
}
let pressT; map.on('touchstart', e => { if (e.originalEvent.touches.length !== 1) return; pressT = setTimeout(() => !S.preview && !S.sending && addPlace(e.lngLat), 600); });
['touchend', 'touchmove', 'dragstart', 'zoomstart'].forEach(ev => map.on(ev, () => clearTimeout(pressT)));
map.on('contextmenu', e => !S.preview && !S.sending && addPlace(e.lngLat));

// ---------- filters (Kedi's filter menu) ----------
$('#filterBtn').onclick = () => {
  const f = S.filt;
  const tagCount = {}; S.takes.filter(t => S.scope === 'all' || t.person_id === S.me).forEach(t => { const p = S.places.find(x => x.id === t.place_id); (t.tags || []).forEach(g => { const k = cat7(p?.category) + '|' + g.toLowerCase(); tagCount[k] = (tagCount[k] || 0) + 1; }); });
  const count = k => S.places.filter(p => cat7(p.category) === k && shownTakes(p).length).length;
  const draw = () => {
    const b = sheet(`<div class="sh"><h1 style="font-size:17px">Filters</h1><button class="btn" id="clr">Clear</button><button class="x" id="cls">✕</button></div>
      <div class="lbl" style="margin-top:4px">RATING</div><div class="row" style="flex-wrap:wrap;gap:6px">${[['must', 'Must hit'], ['good', 'Good+'], ['none', 'Haven\'t been'], ['skip', 'Skip']].map(([v, l]) => `<button class="chip${f.rating === v ? ' on' : ''}" data-r="${v}">${l}</button>`).join('')}</div>
      <div class="lbl">CATEGORY</div><div class="list" style="margin-top:-4px">${CATS.map(([k, n, ic, subs]) => {
        const mine = Object.keys(tagCount).filter(x => x.startsWith(k + '|')).map(x => x.split('|')[1]);
        const all = [...new Set(subs.map(s => s.toLowerCase()).concat(mine))];
        return `<div style="padding:0"><button class="row" data-c="${k}" style="width:100%;height:46px;text-align:left"><span class="ico"><svg viewBox="0 0 24 24">${ic}</svg></span><b style="flex:1;font-size:14px">${n}</b><span class="muted sm">${count(k)}</span><span class="muted" style="width:14px">${f.cat === k ? '−' : '+'}</span></button>
          ${f.cat === k ? `<div class="row" style="flex-wrap:wrap;gap:6px;padding:0 0 12px">${all.map(t => `<button class="chip${f.tag === t ? ' on' : ''}" data-t="${esc(t)}">${esc(t.replace(/\b\w/g, m => m.toUpperCase()))}</button>`).join('')}</div>` : ''}</div>`; }).join('')}</div>`, 'filters', true);
    b.querySelector('#cls').onclick = closeSheet;
    b.querySelector('#clr').onclick = () => { f.rating = f.cat = f.tag = null; render(); draw(); };
    b.querySelectorAll('[data-r]').forEach(x => x.onclick = () => { f.rating = f.rating === x.dataset.r ? null : x.dataset.r; render(); draw(); });
    b.querySelectorAll('[data-c]').forEach(x => x.onclick = () => { f.cat = f.cat === x.dataset.c ? null : x.dataset.c; f.tag = null; render(); draw(); });
    b.querySelectorAll('[data-t]').forEach(x => x.onclick = () => { f.tag = f.tag === x.dataset.t ? null : x.dataset.t; render(); draw(); });
  };
  draw();
};

// ---------- search (header turns into a field; results tray) ----------
$('#searchBtn').onclick = () => {
  const h = $('#hdr'); h.classList.add('searching');
  const inp = document.createElement('input'); inp.id = 'q'; inp.placeholder = 'Search spots or places'; inp.autocomplete = 'off';
  const x = document.createElement('button'); x.className = 'x'; x.textContent = '✕'; x.style.marginLeft = '8px'; x.setAttribute('aria-label', 'Close search');
  $('#searchBtn').hidden = true; h.insertBefore(inp, $('.hright')); h.insertBefore(x, $('.hright'));
  const end = () => { inp.remove(); x.remove(); $('#searchBtn').hidden = false; h.classList.remove('searching'); closeSheet(); };
  x.onclick = end; setTimeout(() => inp.focus(), 30); let t;
  inp.oninput = () => { clearTimeout(t); t = setTimeout(() => runSearch(inp.value.trim()), 280); };
  if (S.tab !== 'map') $('#tabMap').onclick();
  runSearch.end = end;
};
async function runSearch(q) {
  if (!q) return closeSheet();
  const n = q.toLowerCase(), match = p => p.name.toLowerCase().includes(n) || takesOf(p.id).some(t => (t.tags || []).some(g => g.toLowerCase().includes(n)) || (t.note || '').toLowerCase().includes(n));
  const mine = S.places.filter(p => myTake(p.id) && match(p)).slice(0, 6), friends = S.places.filter(p => !myTake(p.id) && takesOf(p.id).length && match(p)).slice(0, 6);
  const row = (p, who) => `<button class="row" data-p="${p.id}" style="width:100%;text-align:left"><span class="ico"><svg viewBox="0 0 24 24">${icon(p.category)}</svg></span><span style="flex:1"><b style="display:block;font-size:14px">${esc(p.name)}</b><span class="muted sm">${esc([p.area, who].filter(Boolean).join(' · '))}</span></span></button>`;
  const b = sheet(`${mine.length ? `<div class="lbl" style="margin-top:4px">MY ATLAS</div><div class="list">${mine.map(p => row(p, label(myTake(p.id).rating)[0])).join('')}</div>` : ''}
    ${friends.length ? `<div class="lbl">YOUR FRIENDS' SPOTS</div><div class="list">${friends.map(p => row(p, takesOf(p.id).map(t => person(t.person_id)?.name).filter(Boolean).join(', '))).join('')}</div>` : ''}
    <div class="lbl">PLACE</div><div class="list" id="ext"><div class="muted sm">Searching…</div></div>`, 'search');
  b.querySelectorAll('[data-p]').forEach(x => x.onclick = () => { const p = S.places.find(y => y.id === x.dataset.p); runSearch.end?.(); if (!myTake(p.id) && S.scope === 'mine') { S.scope = 'all'; render(); } map.flyTo({ center: [p.lng, p.lat], zoom: Math.max(map.getZoom(), 15) }); peekPlace(p.id); });
  try {
    const c = map.getCenter();
    const r = await fetch(`https://photon.komoot.io/api/?limit=6&q=${encodeURIComponent(q)}&lat=${c.lat}&lon=${c.lng}`).then(r => r.json());
    if ($('#q')?.value.trim() !== q) return;
    const ext = (r.features || []).map(f => { const pr = f.properties; return { name: pr.name || q, lat: f.geometry.coordinates[1], lng: f.geometry.coordinates[0], area: pr.district || pr.locality || pr.city || '', address: [pr.street, pr.district || pr.locality, pr.city].filter(Boolean).join(', '), source_id: pr.osm_type + pr.osm_id, category: cat7(AtlasImport.catOf([pr.name, pr.osm_value, pr.osm_key].join(' '))) }; });
    $('#ext').innerHTML = ext.map((x, i) => `<button class="row" data-x="${i}" style="width:100%;text-align:left"><span class="ico"><svg viewBox="0 0 24 24">${icon(x.category)}</svg></span><span style="flex:1"><b style="display:block;font-size:14px;font-weight:400">${esc(x.name)}</b><span class="muted sm">${esc(x.address || x.area)}</span></span></button>`).join('') || '<div class="muted sm">No places found</div>';
    $('#ext').querySelectorAll('[data-x]').forEach(el => el.onclick = () => { const x = ext[+el.dataset.x]; runSearch.end?.(); map.flyTo({ center: [x.lng, x.lat], zoom: Math.max(map.getZoom(), 15) }); peekPoi(x); });
  } catch (e) { const x = $('#ext'); if (x) x.innerHTML = ''; }
}
$('#locateBtn').onclick = () => navigator.geolocation?.getCurrentPosition(p => map.flyTo({ center: [p.coords.longitude, p.coords.latitude], zoom: 15 }), () => toast('Location is off for this site'));

// ---------- profile: photo, friends, shared with you, invite ----------
$('#meBtn').onclick = () => {
  S.seen = Date.now(); ls.set('atlas.seen', S.seen); render();
  const m = me(), link = location.origin + location.pathname + '#k=' + key, list = inbox();
  const b = sheet(`<div class="sh" style="gap:14px"><label class="av" style="width:56px;height:56px;border-radius:13px;font-size:16px;cursor:pointer;${m.avatar_url ? `background-image:url('${esc(m.avatar_url)}')` : ''}">${m.avatar_url ? '' : esc(initials(m.name))}<input type="file" accept="image/*" id="avIn" hidden></label>
      <div style="flex:1"><h1 style="font-size:20px">${esc(m.name)}</h1><label class="muted sm" style="cursor:pointer">${m.avatar_url ? 'Change photo' : 'Add a photo'}<input type="file" accept="image/*" id="avIn2" hidden></label></div><button class="x" id="cls">✕</button></div>
    <div class="lbl">SHARED WITH YOU</div><div class="list">${list.length ? list.map(s => { const f = person(s.from_person_id); const n = S.items.filter(i => i.share_id === s.id).length, u = unsavedIn(s);
      return `<button class="row" data-s="${s.id}" style="width:100%;text-align:left"><span class="dot" style="background:${f ? f.color : '#000'}"></span><span style="flex:1"><b style="display:block;font-size:14px">${esc(s.label)}</b><span class="muted sm">${n} spots${u ? ' · ' + u + ' new' : ''} · ${ago(s.created_at)}</span></span></button>`; }).join('') : '<div class="muted sm">Nothing yet</div>'}</div>
    <div class="lbl">FRIENDS (${S.people.length - 1})</div><div class="list">${S.people.filter(p => p.id !== S.me).map(p => `<button class="row" data-f="${p.id}" style="width:100%;text-align:left"><span class="av" style="${p.avatar_url ? `background-image:url('${esc(p.avatar_url)}')` : ''}">${p.avatar_url ? '' : esc(initials(p.name))}</span><span style="flex:1"><b style="display:block;font-size:14px">${esc(p.name)}</b><span class="muted sm">${S.takes.filter(t => t.person_id === p.id).length} spots</span></span><span class="dot" style="background:${p.color}"></span></button>`).join('') || '<div class="muted sm">Send the invite link to your group</div>'}</div>
    <div class="lbl">INVITE</div><div class="row"><input class="f" readonly value="${esc(link)}" id="lnk" style="font-size:13px"><button class="btn pri" id="cp" style="height:42px">Copy</button></div>
    <button class="btn ghost" id="sw" style="margin-top:14px;padding:0">Not ${esc(m.name)}?</button>`, 'me', true);
  b.querySelector('#cls').onclick = closeSheet;
  const av = async e => { const f = e.target.files[0]; if (!f) return; toast('Uploading…'); const u = await uploadPhoto(f); if (!u) return; await db.from('people').update({ avatar_url: u }).eq('id', S.me); m.avatar_url = u; render(); $('#meBtn').onclick(); };
  b.querySelector('#avIn').onchange = av; b.querySelector('#avIn2').onchange = av;
  b.querySelectorAll('[data-s]').forEach(x => x.onclick = () => openShare(x.dataset.s));
  b.querySelectorAll('[data-f]').forEach(x => x.onclick = () => openFriend(x.dataset.f));
  b.querySelector('#cp').onclick = async () => { try { await navigator.clipboard.writeText(link); toast('Copied'); } catch (e) { b.querySelector('#lnk').select(); } };
  b.querySelector('#sw').onclick = () => { closeSheet(); S.me = null; ls.set('atlas.me', ''); whoScreen(); };
};

// ---------- a list of spots on the map: a friend's map, a share, an import ----------
function openShare(id, unplaced) {
  const s = S.shares.find(x => x.id === id); const from = person(s.from_person_id);
  const rows = S.items.filter(i => i.share_id === id).map(i => ({ key: i.id, place: S.places.find(p => p.id === i.place_id), note: i.note, rating: i.rating, section: i.section,
    save: () => upsertTake(i.place_id, { note: s.kind === 'import' ? (i.note || null) : null, tags: i.tags || [], via: s.kind === 'import' ? s.label : (from ? from.name : s.label) }) })).filter(r => r.place);
  openList({ title: s.label, color: from?.color, rows, unplaced, done: () => endShare(id), reopen: () => openShare(id, unplaced) });
}
function openFriend(pid) {
  const f = person(pid); if (!f) return;
  const rows = S.takes.filter(t => t.person_id === pid).map(t => { const p = S.places.find(x => x.id === t.place_id); return { key: t.id, place: p, note: t.note, rating: t.rating, section: p ? CAT[cat7(p.category)].name : '', save: () => upsertTake(t.place_id, { via: f.name }) }; })
    .filter(r => r.place && !(r.rating != null && r.rating < 3)).sort((a, b) => a.section.localeCompare(b.section) || (b.rating ?? 0) - (a.rating ?? 0));
  if (!rows.length) return toast(f.name + ' hasn\'t saved anything yet');
  openList({ title: f.name + '\'s Atlas', color: f.color, rows, done: endPreview, reopen: () => openFriend(pid) });
}
function openList(o) {
  if (S.tab !== 'map') $('#tabMap').onclick();
  const first = !S.preview; S.preview = { ids: o.rows.map(r => r.place.id) }; S.openId = null;
  renderChips(); renderPins();
  if (first && o.rows.length) { const bb = new maplibregl.LngLatBounds(); o.rows.forEach(r => bb.extend([r.place.lng, r.place.lat])); map.fitBounds(bb, { padding: wide() ? { top: 80, bottom: 80, left: 450, right: 80 } : { top: 90, bottom: window.innerHeight * .55, left: 40, right: 40 }, maxZoom: 15, duration: 600 }); }
  const sections = [...new Set(o.rows.map(r => r.section || ''))], left = o.rows.filter(r => !myTake(r.place.id)).length;
  const b = sheet(`<div class="sh">${o.color ? `<span class="dot" style="background:${o.color}"></span>` : ''}<h1 style="font-size:17px">${esc(o.title)} <span class="muted" style="font-weight:400;font-size:13px">${o.rows.length}</span></h1>
      ${left ? '<button class="btn pri" id="all">Save all</button>' : ''}<button class="btn" id="done">Done</button></div>
    ${sections.map(sec => `${sec ? `<div class="lbl">${esc(sec.toUpperCase())}</div>` : ''}<div class="list">${o.rows.filter(r => (r.section || '') === sec).map(r => {
      const saved = !!myTake(r.place.id), [l, c] = label(r.rating); return `<div class="row" data-f="${r.place.id}"><span class="ico"><svg viewBox="0 0 24 24">${icon(r.place.category)}</svg></span>
        <span style="flex:1"><b style="font-size:14px">${esc(r.place.name)}</b>${r.rating != null ? ` <span class="rtag ${c}">${l}</span>` : ''}${r.note ? `<span class="muted" style="display:block;font-size:12.5px">${esc(r.note)}</span>` : ''}</span>
        <button class="btn${saved ? ' done' : ''}" data-sv="${esc(r.key)}" ${saved ? 'disabled' : ''}>${saved ? 'Saved' : '+ Save'}</button></div>`; }).join('')}</div>`).join('')}
    ${o.unplaced && o.unplaced.length ? `<div class="lbl">COULDN'T PLACE</div><div class="list">${o.unplaced.map((u, k) => `<div class="row"><span style="flex:1">${esc(u.name)}</span><button class="btn" data-u="${k}">Find</button></div>`).join('')}</div>` : ''}`, 'list', true);
  b.querySelector('#done').onclick = o.done;
  b.querySelector('#all') && (b.querySelector('#all').onclick = async () => { for (const r of o.rows) if (!myTake(r.place.id)) await r.save(); o.reopen(); toast('Saved to My Atlas'); });
  b.querySelectorAll('[data-sv]').forEach(x => x.onclick = async e => { e.stopPropagation(); await o.rows.find(y => String(y.key) === x.dataset.sv).save(); o.reopen(); });
  b.querySelectorAll('[data-f]').forEach(x => x.onclick = () => focusItem(x.dataset.f));
  b.querySelectorAll('[data-u]').forEach(x => x.onclick = () => { o.done(); $('#searchBtn').onclick(); setTimeout(() => { $('#q').value = o.unplaced[+x.dataset.u].name; runSearch($('#q').value); }, 80); });
}
function focusItem(pid) { const p = S.places.find(x => x.id === pid); if (!p) return; map.flyTo({ center: [p.lng, p.lat], zoom: Math.max(map.getZoom(), 14.5), offset: wide() ? [210, 0] : [0, -window.innerHeight * .24] }); document.querySelectorAll('[data-f]').forEach(e => e.style.background = e.dataset.f === pid ? 'var(--soft2)' : ''); }
function endShare(id) { const s = S.shares.find(x => x.id === id); if (s && unsavedIn(s) === 0 && s.to_person_id === S.me) { s.dismissed = true; db.from('shares').update({ dismissed: true }).eq('id', id).then(() => {}); } endPreview(); }
function endPreview() { S.preview = null; closeSheet(); render(); }

// ---------- send everything on the screen ----------
$('#sendBtn').onclick = () => {
  const bnd = map.getBounds(), ids = S.places.filter(p => visible(p) && myTake(p.id) && bnd.contains([p.lng, p.lat])).map(p => p.id);
  if (!ids.length) return toast('No spots of yours on screen');
  S.sending = { all: ids, on: new Set(ids), to: null };
  const fr = document.createElement('div'); fr.className = 'frame'; fr.id = 'frame'; document.body.appendChild(fr);
  renderChips(); drawSend();
};
function drawSend() {
  const sd = S.sending, others = S.people.filter(p => p.id !== S.me);
  const b = sheet(`<div class="sh"><h1 style="font-size:17px">Send everything on the screen</h1><button class="btn ghost" id="cls" style="padding:0">Done</button></div>
    <div class="list">${sd.all.map(id => { const p = S.places.find(x => x.id === id), on = sd.on.has(id), [l] = label(myTake(id)?.rating); return `<button class="row" data-id="${id}" style="width:100%;text-align:left">
      <span style="width:22px;height:22px;border-radius:6px;flex:none;display:grid;place-items:center;font-size:13px;font-weight:700;${on ? 'background:#000;color:#fff' : 'border:1.5px solid rgba(0,0,0,.25)'}">${on ? '✓' : ''}</span>
      <span style="flex:1"><b style="display:block;font-size:14px;${on ? '' : 'color:#a1a1a6'}">${esc(p.name)}</b><span class="muted sm">${esc(p.area || '')}</span></span><span class="muted sm">${l}</span></button>`; }).join('')}</div>
    <div class="lbl">TO</div><div class="row" style="flex-wrap:wrap;gap:6px"><button class="chip${sd.to === null ? ' on' : ''}" data-to="">Everyone</button>${others.map(p => `<button class="chip${sd.to === p.id ? ' on' : ''}" data-to="${p.id}"><span class="dot" style="background:${p.color}"></span>${esc(p.name)}</button>`).join('')}</div>
    <input class="f" id="ttl" placeholder="Note (optional)" style="margin-top:12px">
    <div class="row" style="margin-top:12px"><button class="btn" id="cpy" style="flex:1;height:46px;border-radius:23px">Copy</button><button class="btn pri" id="go" style="flex:2;height:46px;border-radius:23px">Send</button></div>`, 'send', true);
  b.querySelector('#cls').onclick = endSend;
  b.querySelectorAll('[data-id]').forEach(x => x.onclick = () => { sd.on.has(x.dataset.id) ? sd.on.delete(x.dataset.id) : sd.on.add(x.dataset.id); drawSend(); });
  b.querySelectorAll('[data-to]').forEach(x => x.onclick = () => { sd.to = x.dataset.to || null; drawSend(); });
  b.querySelector('#cpy').onclick = async () => { const txt = [...sd.on].map((id, i) => { const p = S.places.find(x => x.id === id), t = myTake(id); return `${i + 1}. ${p.name}${p.area ? ' (' + p.area + ')' : ''}${t?.rating != null ? ' · ' + label(t.rating)[0] : ''}${t?.note ? ' — ' + t.note : ''}`; }).join('\n'); try { await navigator.clipboard.writeText(txt); toast('Copied'); } catch (e) {} };
  b.querySelector('#go').onclick = async () => {
    if (!sd.on.size) return;
    const note = b.querySelector('#ttl').value.trim();
    const lbl = `${me().name}'s ${areaName([...sd.on])} spots`.replace(/\s+/g, ' ');
    const { data: sh, error } = await db.from('shares').insert({ group_id: S.group.id, kind: 'share', from_person_id: S.me, to_person_id: sd.to, label: lbl.slice(0, 80), note: note || null }).select().single();
    if (error) return toast('Didn\'t send. Try again.');
    await db.from('share_items').insert([...sd.on].map((pid, k) => { const t = myTake(pid) || {}; return { group_id: S.group.id, share_id: sh.id, place_id: pid, note: t.note || null, tags: t.tags || [], rating: t.rating ?? null, position: k }; }));
    endSend(); load(); toast('Sent');
  };
}
function endSend() { S.sending = null; $('#frame')?.remove(); closeSheet(); render(); }
function areaName(ids) { const a = {}; ids.forEach(id => { const p = S.places.find(x => x.id === id); p?.area && (a[p.area] = (a[p.area] || 0) + 1); }); return Object.entries(a).sort((x, y) => y[1] - x[1])[0]?.[0] || ''; }

// ---------- import (under +) ----------
function openImport() {
  const b = sheet(`<div class="sh"><button class="btn ghost" id="cls" style="padding:0">Cancel</button><h2>Import</h2><button class="btn pri" id="go">Find spots</button></div>
    <textarea class="f" id="txt" placeholder="Paste a list of spots" style="min-height:160px"></textarea>
    <div class="row" style="margin-top:8px"><label class="btn">Attach a doc<input type="file" id="file" accept=".txt,.md,.pdf,.docx,.csv,text/*" hidden></label><span class="muted sm" id="fname"></span></div>
    <input class="f" id="from" placeholder="From (e.g. Ana's Rio list)" style="margin-top:10px">
    <div id="st" style="margin-top:12px"></div>`, 'import', true);
  b.querySelector('#cls').onclick = closeSheet;
  b.querySelector('#file').onchange = async e => { const f = e.target.files[0]; if (!f) return; b.querySelector('#fname').textContent = 'Reading…';
    try { b.querySelector('#txt').value = await AtlasImport.readFile(f); b.querySelector('#fname').textContent = f.name; if (!b.querySelector('#from').value) b.querySelector('#from').value = f.name.replace(/\.[^.]+$/, ''); } catch (er) { b.querySelector('#fname').textContent = 'Couldn\'t read that file'; } };
  b.querySelector('#go').onclick = async () => {
    const text = b.querySelector('#txt').value.trim(); if (!text) return;
    const go = b.querySelector('#go'); go.disabled = true; const st = b.querySelector('#st');
    st.innerHTML = '<div class="muted sm">Reading…</div>';
    const { items } = await AtlasImport.parse(text);
    if (!items.length) { st.innerHTML = '<div class="muted sm">No spots found. Try one per line.</div>'; go.disabled = false; return; }
    st.innerHTML = `<div class="muted sm">Placing ${items.length} spots…</div><div class="prog" style="margin-top:6px"><i id="pb"></i></div>`;
    const c = map.getCenter();
    const located = await AtlasImport.locate(items, [c.lat, c.lng], (d, n) => { const pb = $('#pb'); if (pb) pb.style.width = (100 * d / n) + '%'; });
    const placed = located.filter(x => x.lat != null), unplaced = located.filter(x => x.lat == null);
    const lbl = (b.querySelector('#from').value.trim() || 'Imported list').slice(0, 80);
    const { data: sh, error } = await db.from('shares').insert({ group_id: S.group.id, kind: 'import', from_person_id: null, to_person_id: S.me, label: lbl }).select().single();
    if (error) { st.innerHTML = '<div class="muted sm">Didn\'t save. Try again.</div>'; go.disabled = false; return; }
    const rows = [];
    for (const [k, x] of placed.entries()) { const p = await ensurePlace({ ...x, category: cat7(x.category) }); if (p) rows.push({ group_id: S.group.id, share_id: sh.id, place_id: p.id, note: x.note ? x.note.slice(0, 400) : null, tags: x.tags || [], section: x.section ? x.section.slice(0, 60) : null, position: k }); }
    const ins = rows.length ? await db.from('share_items').insert(rows).select() : { data: [] };
    S.shares.unshift(sh); S.items.push(...(ins.data || []));
    openShare(sh.id, unplaced);
  };
}

// ---------- Moments ----------
function renderMoments() {
  const posts = S.takes.filter(t => t.rating != null || (t.photos || []).length || (t.note && !t.via)).sort((a, b) => new Date(b.updated_at) - new Date(a.updated_at)).slice(0, 80);
  $('#moments').innerHTML = posts.length ? posts.map(t => { const p = S.places.find(x => x.id === t.place_id), q = person(t.person_id); if (!p || !q) return ''; const [l, c] = label(t.rating);
    return `<article class="card" data-p="${p.id}"><div class="t"><b>${esc(p.name.toUpperCase())}</b><span class="rtag ${c}">${l}</span></div>
      ${(t.photos || []).length ? `<img src="${esc(t.photos[0])}" alt="" loading="lazy">` : ''}
      ${t.note ? `<div class="note">${esc(t.note)}</div>` : ''}
      <div class="by"><span class="dot" style="background:${q.color}"></span><b>${esc(q.name)}</b><span class="muted" style="flex:1">${esc(p.area || '')}</span><span class="muted sm">${ago(t.updated_at)}</span></div></article>`; }).join('')
    : '<div class="muted" style="text-align:center;margin-top:30vh">Rate a spot or add a note and it shows up here</div>';
  $('#moments').querySelectorAll('[data-p]').forEach(a => a.onclick = () => { const p = S.places.find(x => x.id === a.dataset.p); $('#tabMap').onclick(); if (!myTake(p.id) && S.scope === 'mine') { S.scope = 'all'; render(); } map.flyTo({ center: [p.lng, p.lat], zoom: 15 }); peekPlace(p.id); });
}

let tt; function toast(m) { const t = $('#toast'); t.textContent = m; t.hidden = false; clearTimeout(tt); tt = setTimeout(() => t.hidden = true, 2400); }
})();
