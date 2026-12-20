// Import: turn pasted text or a doc into spots. AI first (if the parse-spots function is set up), then a local parser.
(function () {
  const PLACES = {
    'rio de janeiro': [-22.9068, -43.1729], 'rio': [-22.9068, -43.1729],
    'leme': [-22.9634, -43.1717], 'copacabana': [-22.9711, -43.1822], 'ipanema': [-22.9838, -43.2096],
    'leblon': [-22.9847, -43.2236], 'botafogo': [-22.9519, -43.1844], 'santa teresa': [-22.9214, -43.1883],
    'lapa': [-22.9133, -43.1800], 'gavea': [-22.9789, -43.2306], 'jardim botanico': [-22.9670, -43.2240],
    'urca': [-22.9500, -43.1660], 'flamengo': [-22.9330, -43.1760], 'centro': [-22.9035, -43.1780],
    'paraty': [-23.2178, -44.7131], 'trindade': [-23.3510, -44.7250],
    'ilha grande': [-23.1431, -44.2283], 'abraao': [-23.1347, -44.1683], 'lopes mendes': [-23.1700, -44.1340],
    'sao paulo': [-23.5505, -46.6333], 'sp': [-23.5505, -46.6333], 'pinheiros': [-23.5667, -46.6917],
    'vila madalena': [-23.5530, -46.6910], 'ubatuba': [-23.4336, -45.0838]
  };
  const CATS = [
    ['music', /\b(samba|live music|roda|forr[oó]|bossa|jazz|club|dj|dance|dancing|baile|pagode)\b/i],
    ['drink', /\b(bar|bars|boteco|botequim|cocktail|caipirinha|wine|beer|cerveja|pub|rooftop|drinks?)\b/i],
    ['coffee', /\b(caf[eé]|coffee|bakery|padaria|pastry|brunch|breakfast|a[cç]a[ií])\b/i],
    ['beach', /\b(beach|praia|lagoon|lagoa|cove|island|snorkel|swim)\b/i],
    ['outdoors', /\b(hike|trail|trilha|waterfall|cachoeira|viewpoint|mirante|park|parque|boat|kayak|surf|sunset)\b/i],
    ['culture', /\b(museum|museu|gallery|church|igreja|theater|teatro|market|feira|historic|tour|stairs|escadaria)\b/i],
    ['shop', /\b(shop|store|loja|boutique|market)\b/i],
    ['stay', /\b(hotel|pousada|hostel|airbnb|stay)\b/i],
    ['eat', /\b(restaurant|restaurante|eat|food|dinner|lunch|seafood|feijoada|churrasc|pizza|sushi|moqueca|steak|tasting|chef|kitchen|cozinha)\b/i]
  ];
  const TAGS = [
    ['live music', /\blive music|samba|roda|bossa|jazz|pagode/i], ['sunset', /sunset|p[oô]r do sol/i], ['view', /\bview|mirante|vista/i],
    ['seafood', /seafood|fish|peixe|oyster|moqueca|camar[aã]o/i], ['cocktails', /cocktail|caipirinha/i], ['beach', /beach|praia/i],
    ['late night', /late night|late-night|after hours|madrugada/i], ['reservation', /reserv|book ahead/i], ['local', /\blocal(s)?\b/i],
    ['cheap', /\bcheap|budget|barato/i], ['splurge', /splurge|fancy|expensive|tasting menu/i], ['hike', /hike|trail|trilha/i]
  ];
  const W = re => new RegExp(re.source.replace(/^\\b\(/, '(?<![\\wÀ-ÿ])(').replace(/\)\\b$/, ')(?![\\wÀ-ÿ])'), re.flags);
  CATS.forEach(c => c[1] = W(c[1]));
  const norm = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const strip = s => s.replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}★☆✓✔]/gu, '').replace(/\*\*|__|`/g, '').trim();

  function placeHint(s) {
    const n = norm(s); let best = null;
    for (const k of Object.keys(PLACES)) {
      const re = new RegExp('(^|[^a-z])' + k.replace(/ /g, '\\s+') + '([^a-z]|$)');
      if (re.test(n) && (!best || k.length > best.length)) best = k;
    }
    return best;
  }
  const catOf = s => (CATS.find(([, re]) => re.test(s)) || ['other'])[0];
  const tagsOf = s => TAGS.filter(([, re]) => re.test(s)).map(([t]) => t);

  function localParse(text) {
    const lines = text.replace(/\r/g, '').split('\n').map(l => l.replace(/\s+$/, ''));
    let section = '', items = [];
    const hasBullets = lines.some(l => /^\s*([-*•·–—>]|\d{1,2}[.)])\s+/.test(l));
    for (let raw of lines) {
      let l = strip(raw); if (!l) continue;
      const bullet = /^\s*([-*•·–—>]|\d{1,2}[.)])\s+/.test(l);
      const header = !bullet && (/^#+\s/.test(l) || (/:$/.test(l) && l.length < 60) || (l.length < 40 && l === l.toUpperCase() && /[A-Z]/.test(l)));
      if (header) { section = l.replace(/^#+\s*/, '').replace(/:$/, '').trim(); continue; }
      l = l.replace(/^\s*([-*•·–—>]|\d{1,2}[.)])\s+/, '');
      let name = l, note = '', area = '';
      const m = l.match(/^(.{2,70}?)(\s+[–—-]\s+|:\s+|\s+\(|,\s+|\s+—)/);
      if (m) { name = m[1]; note = l.slice(m[0].length - (m[2].trim() === '(' ? 1 : 0)); }
      const p = note.match(/^\(([^)]{2,40})\)\s*[–—:-]?\s*/);
      if (p) { area = p[1]; note = note.slice(p[0].length); }
      const np = name.match(/\(([^)]{2,40})\)/); if (np) { area = area || np[1]; name = name.replace(np[0], ''); }
      name = name.replace(/^(go to|try|check out|visit|hit|don'?t miss)\s+/i, '').replace(/[.,;:!]+$/, '').trim();
      if (!bullet && !m && l.split(' ').length > 8) continue; // a sentence, not a spot
      if (hasBullets && !bullet && !m) { if (l.length < 50) section = l; continue; } // a title line in a bulleted list
      if (name.length < 2 || name.length > 70 || /^(and|or|also|note|tip|p\.?s)\b/i.test(name)) continue;
      const ctx = [section, area, note, name].join(' ');
      items.push({ name, note: note.trim(), section, area, city: placeHint(area) || placeHint(name + ' ' + note) || placeHint(section), category: catOf(name + ' ' + note + ' ' + section), tags: tagsOf(ctx) });
    }
    return items;
  }

  async function aiParse(text) {
    try {
      const r = await fetch(window.ATLAS.supabaseUrl + '/functions/v1/parse-spots', {
        method: 'POST', headers: { 'content-type': 'application/json', apikey: window.ATLAS.supabaseKey, 'x-atlas-key': window.ATLAS.groupKey || '' },
        body: JSON.stringify({ text: text.slice(0, 40000) })
      });
      if (!r.ok) return null;
      const j = await r.json();
      if (!Array.isArray(j.items) || !j.items.length) return null;
      return j.items.map(i => ({ name: String(i.name || '').slice(0, 80), note: String(i.note || ''), section: String(i.section || ''), area: String(i.area || ''),
        city: placeHint(String(i.city || '') + ' ' + String(i.area || '')) || placeHint(String(i.section || '')), category: i.category || catOf(i.name + ' ' + i.note), tags: Array.isArray(i.tags) ? i.tags.slice(0, 5).map(String) : tagsOf(i.note || '') })).filter(i => i.name);
    } catch (e) { return null; }
  }

  const dist = (a, b) => { const R = 6371, dLa = (b[0] - a[0]) * Math.PI / 180, dLo = (b[1] - a[1]) * Math.PI / 180;
    const x = Math.sin(dLa / 2) ** 2 + Math.cos(a[0] * Math.PI / 180) * Math.cos(b[0] * Math.PI / 180) * Math.sin(dLo / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(x)); };

  async function geocode(q, bias, maxKm) {
    const u = 'https://photon.komoot.io/api/?limit=5&q=' + encodeURIComponent(q) + (bias ? '&lat=' + bias[0] + '&lon=' + bias[1] : '');
    const r = await fetch(u); if (!r.ok) return null;
    const j = await r.json();
    for (const f of j.features || []) {
      const [lng, lat] = f.geometry.coordinates;
      if (bias && dist(bias, [lat, lng]) > maxKm) continue;
      const pr = f.properties || {};
      return { lat, lng, address: [pr.housenumber && pr.street ? pr.street + ' ' + pr.housenumber : pr.street, pr.district || pr.locality, pr.city].filter(Boolean).join(', '),
        area: pr.district || pr.locality || pr.city || '', osm: pr.osm_type ? pr.osm_type + pr.osm_id : null };
    }
    return null;
  }

  async function locate(items, center, onProgress) {
    let done = 0; const out = new Array(items.length);
    const work = items.map((it, idx) => async () => {
      const bias = it.city ? PLACES[it.city] : center;
      const near = it.city ? (it.city.length > 4 && !['rio de janeiro', 'sao paulo'].includes(it.city) ? 40 : 60) : 400;
      const cityName = it.city ? it.city.replace(/\b\w/g, c => c.toUpperCase()) : '';
      let g = null;
      try { g = await geocode([it.name, it.area, cityName].filter(Boolean).join(' '), bias, near) || await geocode(it.name, bias, near); } catch (e) {}
      out[idx] = Object.assign({}, it, g ? { lat: g.lat, lng: g.lng, address: g.address, area: it.area || g.area, source_id: g.osm } : { lat: null, lng: null });
      onProgress && onProgress(++done, items.length);
    });
    for (let i = 0; i < work.length; i += 3) await Promise.all(work.slice(i, i + 3).map(f => f()));
    return out;
  }

  async function readFile(file) {
    const n = file.name.toLowerCase();
    if (n.endsWith('.pdf')) {
      await loadScript('https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js');
      pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
      const pdf = await pdfjsLib.getDocument({ data: await file.arrayBuffer() }).promise; let t = '';
      for (let p = 1; p <= Math.min(pdf.numPages, 40); p++) {
        const c = await (await pdf.getPage(p)).getTextContent(); let y = null;
        for (const it of c.items) { if (y !== null && Math.abs(it.transform[5] - y) > 2) t += '\n'; t += it.str; y = it.transform[5]; }
        t += '\n';
      }
      return t;
    }
    if (n.endsWith('.docx')) {
      await loadScript('https://cdnjs.cloudflare.com/ajax/libs/mammoth/1.6.0/mammoth.browser.min.js');
      const r = await mammoth.extractRawText({ arrayBuffer: await file.arrayBuffer() }); return r.value;
    }
    return await file.text();
  }
  function loadScript(src) {
    return new Promise((ok, no) => { if (document.querySelector('script[src="' + src + '"]')) return ok(); const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = no; document.head.appendChild(s); });
  }

  window.AtlasImport = {
    async parse(text) { const ai = await aiParse(text); return { items: ai || localParse(text), ai: !!ai }; },
    locate, readFile, geocode, catOf, tagsOf, placeHint, PLACES
  };
})();
