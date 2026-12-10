/* Planering: tavla + kalender för Reels. Kalle Levin / Dal Solutions */
(() => {
  'use strict';

  const rot = document.getElementById('app');
  if (!rot) return;
  const API = rot.dataset.api;
  const KUND = rot.dataset.kund;
  const SLUG = rot.dataset.slug;

  const STATUSAR = [
    { id: 'ide', namn: 'Idé', farg: '#d6428f' },
    { id: 'inspelning', namn: 'Inspelning', farg: '#2f6fde' },
    { id: 'publicering', namn: 'Publicering', farg: '#1f8a4c' },
    { id: 'handelse', namn: 'Händelse', farg: '#d9822b' },
  ];
  // Gamla statusar (före december 2026) översätts till de fyra nya
  const GAMLA_STATUSAR = { planerad: 'inspelning', inspelad: 'publicering', redigeras: 'publicering', klar: 'publicering', publicerad: 'handelse' };
  const statusAv = (k) => GAMLA_STATUSAR[k.status] || (STATUSAR.some((s) => s.id === k.status) ? k.status : 'ide');
  // De tre datumen ett kort kan ha
  const DATUMTYPER = [
    { typ: 'insp', falt: 'inspelning', namn: 'Inspelning', kort: 'Insp', bestamd: 'inspelningen' },
    { typ: 'publ', falt: 'publicering', namn: 'Publicering', kort: 'Publ', bestamd: 'publiceringen' },
    { typ: 'hand', falt: 'handelse', namn: 'Händelse', kort: '★', bestamd: 'händelsen' },
  ];
  const datumTyp = (typ) => DATUMTYPER.find((t) => t.typ === typ);
  const kortetsDatum = (k) => DATUMTYPER.map((t) => k[t.falt]).filter(Boolean);
  const KANALER = ['Instagram', 'Facebook', 'TikTok'];
  const PLATTFORMAR = [
    { id: 'instagram', namn: 'Instagram', matt: [['visningar', 'Visningar'], ['gilla', 'Gilla'], ['kommentarer', 'Kommentarer'], ['delningar', 'Delningar'], ['sparade', 'Sparade']] },
    { id: 'facebook', namn: 'Facebook', matt: [['visningar', 'Visningar'], ['gilla', 'Reaktioner'], ['kommentarer', 'Kommentarer'], ['delningar', 'Delningar']] },
  ];
  const tal = (n) => Number(n).toLocaleString('sv-SE');
  function statSumma(k) {
    const s = { visningar: 0, gilla: 0, finns: false };
    for (const pl of Object.values(k.statistik || {})) {
      if (pl.visningar != null) { s.visningar += pl.visningar; s.finns = true; }
      if (pl.gilla != null) { s.gilla += pl.gilla; s.finns = true; }
    }
    return s;
  }
  const ANSVARIGA = ['Kalle', KUND, 'Båda'];
  const MANADER = ['januari', 'februari', 'mars', 'april', 'maj', 'juni', 'juli', 'augusti', 'september', 'oktober', 'november', 'december'];
  const VECKODAGAR = ['Mån', 'Tis', 'Ons', 'Tor', 'Fre', 'Lör', 'Sön'];

  /* ---------- små hjälpare ---------- */
  const ls = {
    get(k) { try { return localStorage.getItem('planering:' + SLUG + ':' + k); } catch { return null; } },
    set(k, v) { try { localStorage.setItem('planering:' + SLUG + ':' + k, v); } catch { /* ok */ } },
  };

  function h(tagg, attr, ...barn) {
    const el = document.createElement(tagg);
    for (const [k, v] of Object.entries(attr || {})) {
      if (v === false || v == null) continue;
      if (k === 'class') el.className = v;
      else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
      else if (k === 'value') el.value = v;
      else if (v === true) el.setAttribute(k, '');
      else el.setAttribute(k, v);
    }
    for (const b of barn.flat()) {
      if (b == null || b === false) continue;
      el.append(b instanceof Node ? b : document.createTextNode(String(b)));
    }
    return el;
  }

  const nyttId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const idag = () => isoDatum(new Date());
  function isoDatum(d) {
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }
  function veckonr(d) {
    const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
    t.setUTCDate(t.getUTCDate() + 4 - (t.getUTCDay() || 7));
    return Math.ceil(((t - Date.UTC(t.getUTCFullYear(), 0, 1)) / 86400000 + 1) / 7);
  }
  function kortDatum(s) {
    if (!s) return '';
    const [, m, d] = String(s).slice(0, 10).split('-').map(Number);
    if (!m || !d || m < 1 || m > 12) return String(s);
    return d + ' ' + MANADER[m - 1].slice(0, 3);
  }
  function tidText(iso) {
    const d = new Date(iso);
    return d.toLocaleDateString('sv-SE', { day: 'numeric', month: 'short' }) + ' ' +
      d.toLocaleTimeString('sv-SE', { hour: '2-digit', minute: '2-digit' });
  }
  /* ---------- lägg till i kalender ---------- */
  const ymd = (s) => s.replace(/-/g, '');
  function nastaDag(s) { const [y, m, d] = s.split('-').map(Number); return isoDatum(new Date(y, m - 1, d + 1)); }
  const planLank = () => location.origin + '/planering/' + SLUG + '/';
  function handelse(k, typ) {
    const dt = datumTyp(typ);
    const datum = k[dt.falt];
    return {
      uid: k.id + '-' + typ + '@kallelevin.se',
      titel: dt.namn + ': ' + (k.titel || 'Utan titel') + ' (' + KUND + ')',
      text: (k.beskrivning ? k.beskrivning + '\n\n' : '') + 'Planering: ' + planLank(),
      start: datum,
      slut: nastaDag(datum),
    };
  }
  const icsText = (s) => String(s).replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
  function icsVik(rad) {
    const ut = [];
    let r = rad;
    while (r.length > 72) { ut.push(r.slice(0, 72)); r = ' ' + r.slice(72); }
    ut.push(r);
    return ut.join('\r\n');
  }
  function laddaNerIcs(handelser, filnamn) {
    const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
    const rader = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Kalle Levin//Planering//SV', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH'];
    for (const e of handelser) {
      rader.push('BEGIN:VEVENT', 'UID:' + e.uid, 'DTSTAMP:' + stamp,
        'DTSTART;VALUE=DATE:' + ymd(e.start), 'DTEND;VALUE=DATE:' + ymd(e.slut),
        'SUMMARY:' + icsText(e.titel), 'DESCRIPTION:' + icsText(e.text), 'URL:' + planLank(),
        'TRANSP:TRANSPARENT', 'END:VEVENT');
    }
    rader.push('END:VCALENDAR');
    const blob = new Blob([rader.map(icsVik).join('\r\n') + '\r\n'], { type: 'text/calendar;charset=utf-8' });
    const a = h('a', { href: URL.createObjectURL(blob), download: filnamn });
    document.body.append(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  }
  const googleLank = (e) => 'https://calendar.google.com/calendar/render?' +
    new URLSearchParams({ action: 'TEMPLATE', text: e.titel, dates: ymd(e.start) + '/' + ymd(e.slut), details: e.text });
  const outlookLank = (e) => 'https://outlook.office.com/calendar/0/deeplink/compose?' +
    new URLSearchParams({ path: '/calendar/action/compose', rru: 'addevent', subject: e.titel, body: e.text, startdt: e.start, enddt: e.slut, allday: 'true' });
  const filnamnFor = (s) => (s || 'planering').toLowerCase().replace(/[^a-z0-9åäö]+/g, '-').replace(/^-+|-+$/g, '') + '.ics';
  function allaHandelser() {
    const ut = [];
    for (const k of st.data.kort) {
      for (const t of DATUMTYPER) if (k[t.falt]) ut.push(handelse(k, t.typ));
    }
    return ut;
  }

  const hitta = (data, id) => data.kort.find((k) => k.id === id);
  const statusLegend = () => h('span', { class: 'status-legend' },
    STATUSAR.map((s) => h('span', { class: 'status-' + s.id }, h('i', { class: 'prick prick-status' }), s.namn)));
  const statusNamn = (id) => (STATUSAR.find((s) => s.id === (GAMLA_STATUSAR[id] || id)) || STATUSAR[0]).namn;

  /* ---------- tillstånd ---------- */
  const st = {
    data: null,
    sha: null,
    vy: 'kalender',
    manad: (() => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), 1); })(),
    jag: ls.get('jag'),
    oppet: false,
    valdDag: null,
    statFilter: { period: '30', rackvidd: 'organiska', fran: '', till: '', plattform: 'alla', typ: 'alla', sortering: 'visningar' },
  };

  /* ---------- API ---------- */
  async function anrop(metod, kropp) {
    const r = await fetch(API, {
      method: metod,
      headers: { 'X-Planering': '1', 'Content-Type': 'application/json' },
      body: kropp ? JSON.stringify(kropp) : undefined,
      credentials: 'same-origin',
      cache: 'no-store',
    });
    if (r.status === 401) { location.reload(); throw new Error('utloggad'); }
    return r;
  }

  async function hamta() {
    const r = await anrop('GET');
    if (!r.ok) throw new Error('Kunde inte hämta planeringen');
    const j = await r.json();
    if (!Array.isArray(j.data.kort)) j.data.kort = [];
    return j;
  }

  /* ---------- ändringar + sparkö ----------
     Varje ändring är en funktion som körs på datan. Om någon annan har sparat
     emellan (409) hämtas senaste versionen och alla väntande ändringar körs om. */
  let vantande = [];
  let sparar = false;

  function andra(meddelande, fn) {
    fn(st.data);
    vantande.push({ meddelande, fn });
    rita();
    tomKo();
  }

  async function tomKo() {
    if (sparar) return;
    sparar = true;
    visaStatus('sparar');
    try {
      while (vantande.length) {
        const omgang = vantande.slice();
        const meddelande = omgang.map((v) => v.meddelande).join('; ') + (st.jag ? ' (' + st.jag + ')' : '');
        const ok = await skicka(meddelande);
        if (!ok) { visaStatus('fel'); return; }
        vantande.splice(0, omgang.length);
      }
      visaStatus('sparat');
    } catch (e) {
      visaStatus('fel');
    } finally {
      sparar = false;
    }
  }

  async function skicka(meddelande) {
    for (let forsok = 0; forsok < 4; forsok++) {
      const r = await anrop('POST', { data: st.data, sha: st.sha, meddelande });
      if (r.ok) { st.sha = (await r.json()).sha; return true; }
      if (r.status !== 409) return false;
      const farsk = await hamta();
      st.data = farsk.data;
      st.sha = farsk.sha;
      for (const v of vantande) v.fn(st.data);
      rita();
    }
    return false;
  }

  async function synka() {
    if (sparar || vantande.length || st.oppet || document.visibilityState !== 'visible') return;
    try {
      const j = await hamta();
      if (j.sha !== st.sha && !sparar && !vantande.length) {
        st.data = j.data; st.sha = j.sha; rita();
      }
    } catch { /* försöker igen senare */ }
  }

  /* ---------- ramverk ---------- */
  const statusEl = h('span', { class: 'sync' });
  function visaStatus(lage) {
    statusEl.className = 'sync sync-' + lage;
    statusEl.replaceChildren();
    if (lage === 'sparar') statusEl.append('Sparar…');
    else if (lage === 'sparat') statusEl.append('Sparat');
    else if (lage === 'fel') {
      statusEl.append('Kunde inte spara. ', h('button', { class: 'lank', onclick: () => tomKo() }, 'Försök igen'));
    }
  }

  const vyKnappar = {
    tavla: h('button', { class: 'flik', onclick: () => byttVy('tavla') }, 'Tavla'),
    kalender: h('button', { class: 'flik', onclick: () => byttVy('kalender') }, 'Kalender'),
    bibliotek: h('button', { class: 'flik', onclick: () => byttVy('bibliotek') }, 'Bibliotek'),
    statistik: h('button', { class: 'flik', onclick: () => byttVy('statistik') }, 'Statistik'),
  };
  const jagKnapp = h('button', { class: 'lank jag', onclick: () => valjJag() });

  /* ---------- installera som app ---------- */
  const arIos = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const arInstallerad = () => window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  let installPrompt = null;
  const installKnapp = h('button', { type: 'button', class: 'lank install', hidden: true, onclick: () => installera() }, '📲 Installera appen');
  const visaInstall = () => {
    installKnapp.hidden = arInstallerad() || !(installPrompt || arIos || /android/i.test(navigator.userAgent));
  };
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installPrompt = e; visaInstall(); });
  window.addEventListener('appinstalled', () => { installPrompt = null; visaInstall(); });
  visaInstall();

  async function installera() {
    if (installPrompt) {
      installPrompt.prompt();
      try { await installPrompt.userChoice; } catch { /* avbrutet */ }
      installPrompt = null;
      visaInstall();
      return;
    }
    const steg = arIos
      ? [['1', 'Öppna sidan i Safari.'],
         ['2', 'Tryck på Dela-knappen, fyrkanten med en pil uppåt (längst ner eller uppe i adressfältet).'],
         ['3', 'Bläddra ner och välj "Lägg till på hemskärmen".'],
         ['4', 'Tryck "Lägg till". Appen ligger nu bland dina andra appar.']]
      : [['1', 'Öppna sidan i Chrome.'],
         ['2', 'Tryck på menyn med tre prickar uppe till höger.'],
         ['3', 'Välj "Installera app" eller "Lägg till på startskärmen".'],
         ['4', 'Bekräfta. Appen ligger nu bland dina andra appar.']];
    const bakgrund = h('div', { class: 'bakgrund', onclick: (e) => { if (e.target === bakgrund) bakgrund.remove(); } },
      h('div', { class: 'modal modal-liten install-modal' },
        h('h2', {}, 'Installera på telefonen'),
        h('p', {}, arIos ? 'Så lägger du ICA Content Planner som en app på din iPhone:' : 'Så lägger du ICA Content Planner som en app på din telefon:'),
        h('ol', { class: 'install-steg' }, steg.map(([n, t]) => h('li', {}, h('span', { class: 'install-nr' }, n), h('span', {}, t)))),
        h('p', { class: 'install-not' }, 'Första gången du öppnar appen loggar du in med samma lösenord som vanligt.'),
        h('div', { class: 'modal-knappar' }, h('span', { class: 'flex' }),
          h('button', { type: 'button', class: 'knapp knapp-svart', onclick: () => bakgrund.remove() }, 'Okej'))));
    document.body.append(bakgrund);
  }
  const forslagBadge = h('span', { class: 'badge', hidden: true });
  const nyIdeKnapp = h('button', { class: 'knapp knapp-svart', onclick: () => oppnaNyIde() }, '+', h('span', { class: 'ny-text' }, ' Ny idé'), forslagBadge);
  const huvud = h('header', { class: 'topp' },
    h('div', { class: 'topp-titel' },
      rot.dataset.logga ? h('img', { class: 'topp-logga', src: rot.dataset.logga, alt: '' }) : null,
      h('div', {},
        h('span', { class: 'overrubrik' }, KUND),
        h('h1', { class: 'verktygsnamn' }, 'ICA Content Planner'))),
    h('div', { class: 'flikrad' },
      h('nav', { class: 'flikar' }, vyKnappar.tavla, vyKnappar.kalender, vyKnappar.bibliotek, vyKnappar.statistik),
      nyIdeKnapp),
    h('div', { class: 'topp-hoger' },
      statusEl,
      installKnapp,
      jagKnapp),
    h('a', { class: 'lank logga-ut', href: rot.dataset.loggaUt }, 'Logga ut'));
  const yta = h('main', { class: 'yta' });
  rot.append(huvud, yta);

  function byttVy(vy) { st.vy = vy; rita(); }

  function rita() {
    vyKnappar.tavla.classList.toggle('aktiv', st.vy === 'tavla');
    vyKnappar.kalender.classList.toggle('aktiv', st.vy === 'kalender');
    vyKnappar.statistik.classList.toggle('aktiv', st.vy === 'statistik');
    vyKnappar.bibliotek.classList.toggle('aktiv', st.vy === 'bibliotek');
    jagKnapp.textContent = st.jag ? 'Inloggad som: ' + st.jag : 'Vem är du?';
    const antalForslag = st.data && Array.isArray(st.data.forslag) ? st.data.forslag.length : 0;
    forslagBadge.hidden = !antalForslag;
    forslagBadge.textContent = antalForslag;
    nyIdeKnapp.title = antalForslag ? antalForslag + ' idéförslag väntar' : 'Ny idé';
    if (!st.data) { yta.replaceChildren(h('p', { class: 'laddar' }, 'Hämtar planeringen…')); return; }
    yta.replaceChildren(st.vy === 'kalender' ? ritaKalender() : st.vy === 'statistik' ? ritaStatistik() : st.vy === 'bibliotek' ? ritaBibliotek() : ritaTavla());
  }

  /* ---------- tavla ---------- */
  function sortera(a, b) {
    const da = kortetsDatum(a).sort()[0] || '9999';
    const db = kortetsDatum(b).sort()[0] || '9999';
    return da.localeCompare(db) || (a.skapad || '').localeCompare(b.skapad || '');
  }

  const senasteDatum = (k) => kortetsDatum(k).sort().pop() || '';
  // Tidigare: kort där alla datum har passerat
  const arTidigare = (k) => !!senasteDatum(k) && senasteDatum(k) < idag();

  function ritaTavla() {
    const tavla = h('div', { class: 'tavla' });
    for (const s of STATUSAR) {
      const kort = st.data.kort.filter((k) => statusAv(k) === s.id && !arTidigare(k)).sort(sortera);
      // Idé-kolumnen: visa idéer utan datum och de närmaste 6 veckorna, resten bakom en knapp
      const grans = plusDagar(idag(), 42);
      const forsta = (k) => kortetsDatum(k).sort()[0] || '';
      const senare = s.id === 'ide' ? kort.filter((k) => forsta(k) > grans) : [];
      const synliga = st.visaSenareIdeer ? kort : kort.filter((k) => !senare.includes(k));
      const lista = h('div', { class: 'kol-lista' }, synliga.map((k) => ritaKortRad(k)));
      if (senare.length) {
        lista.append(h('button', { type: 'button', class: 'knapp knapp-bred kol-fler', onclick: () => { st.visaSenareIdeer = !st.visaSenareIdeer; rita(); } },
          st.visaSenareIdeer ? 'Dölj senare idéer' : 'Visa ' + senare.length + ' senare idéer (efter ' + kortDatum(grans) + ')'));
      }
      if (!kort.length) lista.append(h('p', { class: 'tom' }, s.id === 'ide' ? 'Inga idéer än. Lägg till en!' : 'Dra hit ett kort'));
      const kol = h('section', { class: 'kol kol-' + s.id },
        h('header', { class: 'kol-huvud status-' + s.id },
          h('i', { class: 'prick prick-status' }),
          h('h2', {}, s.namn),
          h('span', { class: 'antal' }, kort.length),
          s.id === 'ide' ? h('button', { class: 'kol-plus', title: 'Ny idé', onclick: () => oppnaNyIde() }, '+') : null),
        lista);
      kol.addEventListener('dragover', (e) => { e.preventDefault(); kol.classList.add('over'); });
      kol.addEventListener('dragleave', (e) => { if (!kol.contains(e.relatedTarget)) kol.classList.remove('over'); });
      kol.addEventListener('drop', (e) => {
        e.preventDefault();
        kol.classList.remove('over');
        const id = e.dataTransfer.getData('text/plain');
        const k = hitta(st.data, id);
        if (!k || statusAv(k) === s.id) return;
        andra('Flyttade "' + k.titel + '" till ' + s.namn, (d) => {
          const x = hitta(d, id);
          if (x) { x.status = s.id; x.andrad = new Date().toISOString(); }
        });
      });
      tavla.append(kol);
    }
    const gamla = st.data.kort.filter(arTidigare).sort((a, b) => senasteDatum(b).localeCompare(senasteDatum(a)));
    tavla.append(h('section', { class: 'kol kol-tidigare' },
      h('header', { class: 'kol-huvud' },
        h('h2', {}, 'Tidigare'),
        h('span', { class: 'antal' }, gamla.length)),
      h('div', { class: 'kol-lista' },
        gamla.length ? gamla.map((k) => ritaKortRad(k, true))
          : h('p', { class: 'tom' }, 'Kort vars datum har passerat hamnar här.'))));
    return tavla;
  }

  function statRad(k) {
    const s = statSumma(k);
    if (!s.finns) return null;
    return h('p', { class: 'kort-stat' }, tal(s.visningar) + ' visningar · ' + tal(s.gilla) + ' gilla');
  }

  function ritaKortRad(k, visaStatus) {
    const antal = (k.kommentarer || []).length;
    const el = h('article', { class: 'kort status-' + statusAv(k), draggable: 'true', tabindex: '0', onclick: () => oppnaKort(k.id),
      onkeydown: (e) => { if (e.key === 'Enter') oppnaKort(k.id); } },
      h('h3', {}, k.titel || 'Utan titel'),
      kortetsDatum(k).length ? h('p', { class: 'kort-datum' },
        DATUMTYPER.filter((t) => k[t.falt]).map((t) => h('span', { class: 'd-' + t.typ }, (t.typ === 'hand' ? '★ ' : t.kort + '. ') + kortDatum(k[t.falt])))) : null,
      h('p', { class: 'kort-meta' },
        visaStatus ? h('span', { class: 'tagg tagg-status' }, statusNamn(k.status)) : null,
        k.ansvarig ? h('span', { class: 'tagg' }, k.ansvarig) : null,
        (k.kanaler || []).length ? h('span', { class: 'kanaler' }, k.kanaler.join(' · ')) : null,
        antal ? h('span', { class: 'kommentarer' }, antal + (antal === 1 ? ' kommentar' : ' kommentarer')) : null,
        videoTagg(k)),
      statRad(k));
    el.addEventListener('dragstart', (e) => { e.dataTransfer.setData('text/plain', k.id); el.classList.add('drar'); });
    el.addEventListener('dragend', () => el.classList.remove('drar'));
    return el;
  }

  /* ---------- kalender ---------- */
  function ritaKalender() {
    const ar = st.manad.getFullYear();
    const man = st.manad.getMonth();
    const forsta = new Date(ar, man, 1);
    const start = new Date(ar, man, 1 - ((forsta.getDay() + 6) % 7));
    const handelser = {};
    for (const k of st.data.kort) {
      for (const t of DATUMTYPER) if (k[t.falt]) (handelser[k[t.falt]] ||= []).push({ typ: t.typ, k });
    }
    const rutnat = h('div', { class: 'kal-rutnat' }, h('div', { class: 'kal-veckodag kal-vecka-rubrik' }, 'V.'),
      VECKODAGAR.map((d) => h('div', { class: 'kal-veckodag' }, d)));
    const d = new Date(start);
    const iDag = idag();
    for (let i = 0; i < 42; i++) {
      const iso = isoDatum(d);
      const utanfor = d.getMonth() !== man;
      if (i >= 35 && utanfor && d.getDate() < 8 && i % 7 === 0) break;
      if (i % 7 === 0) rutnat.append(h('div', { class: 'kal-vecka' }, veckonr(d)));
      const dag = h('div', { class: 'kal-dag' + (utanfor ? ' utanfor' : '') + (iso === iDag ? ' idag' : '') + (iso === st.valdDag ? ' vald' : ''),
        onclick: (e) => {
          if (e.target.closest('.kal-chip')) return;
          if (arMobil()) { st.valdDag = st.valdDag === iso ? null : iso; rita(); return; }
          nyAktivitetMeny(iso, e.clientX, e.clientY);
        } },
        h('span', { class: 'kal-nr' }, d.getDate()),
        (handelser[iso] || []).map(({ typ, k }) => {
          const dt = datumTyp(typ);
          const chip = h('button', { class: 'kal-chip chip-' + typ + ' status-' + statusAv(k), draggable: 'true', onclick: () => oppnaKort(k.id),
            title: dt.namn + ': ' + (k.titel || '') + ' (dra till en annan dag för att flytta)' },
            h('b', {}, dt.kort), ' ', k.titel || 'Utan titel');
          chip.addEventListener('dragstart', (e) => { e.dataTransfer.setData('text/plain', k.id + '|' + typ); chip.classList.add('drar'); });
          chip.addEventListener('dragend', () => chip.classList.remove('drar'));
          return chip;
        }));
      dag.addEventListener('dragover', (e) => { e.preventDefault(); dag.classList.add('over'); });
      dag.addEventListener('dragleave', (e) => { if (!dag.contains(e.relatedTarget)) dag.classList.remove('over'); });
      dag.addEventListener('drop', (e) => {
        e.preventDefault();
        dag.classList.remove('over');
        const [id, typ] = e.dataTransfer.getData('text/plain').split('|');
        const dt = datumTyp(typ);
        const falt = dt && dt.falt;
        const k = falt && hitta(st.data, id);
        if (!k || k[falt] === iso) return;
        andra('Flyttade ' + dt.bestamd + ' av "' + k.titel + '" till ' + kortDatum(iso), (data) => {
          const x = hitta(data, id);
          if (x) { x[falt] = iso; x.andrad = new Date().toISOString(); }
        });
      });
      rutnat.append(dag);
      d.setDate(d.getDate() + 1);
    }
    const flytta = (n) => { st.manad = new Date(ar, man + n, 1); st.valdDag = null; rita(); };

    // Agenda: lista över månadens händelser (visas på mobil, där rutorna är för små för titlar)
    const iManaden = (iso) => iso && iso.slice(0, 7) === ar + '-' + String(man + 1).padStart(2, '0');
    const agendaRader = [];
    for (const k of st.data.kort) {
      for (const { typ, falt } of DATUMTYPER) {
        const iso = k[falt];
        if (!iManaden(iso)) continue;
        if (st.valdDag && iso !== st.valdDag) continue;
        agendaRader.push({ typ, iso, k });
      }
    }
    const typOrdning = (t) => DATUMTYPER.findIndex((x) => x.typ === t);
    agendaRader.sort((a, b) => a.iso.localeCompare(b.iso) || typOrdning(a.typ) - typOrdning(b.typ));
    const dagText = (iso) => {
      const [y, m, dd] = iso.split('-').map(Number);
      const dt = new Date(y, m - 1, dd);
      return VECKODAGAR[(dt.getDay() + 6) % 7] + ' ' + dd + ' ' + MANADER[m - 1].slice(0, 3);
    };
    const agenda = h('section', { class: 'agenda' },
      h('div', { class: 'agenda-huvud' },
        h('h3', {}, st.valdDag ? dagText(st.valdDag) : 'Allt i ' + MANADER[man]),
        st.valdDag ? h('button', { class: 'knapp knapp-svart agenda-ny', onclick: (e) => { const b = e.currentTarget.getBoundingClientRect(); nyAktivitetMeny(st.valdDag, b.left, b.bottom); } }, '+ Ny aktivitet') : null,
        st.valdDag ? h('button', { class: 'lank', onclick: () => { st.valdDag = null; rita(); } }, 'Visa hela månaden') : null),
      agendaRader.length ? h('ul', { class: 'agenda-lista' }, agendaRader.map(({ typ, iso, k }) =>
        h('li', {}, h('button', { class: 'agenda-rad status-' + statusAv(k), onclick: () => oppnaKort(k.id) },
          h('span', { class: 'agenda-datum' }, dagText(iso)),
          h('span', { class: 'agenda-typ typ-' + typ }, datumTyp(typ).namn + ' · ' + statusNamn(statusAv(k))),
          h('span', { class: 'agenda-titel' }, k.titel || 'Utan titel')))))
        : h('p', { class: 'tom' }, st.valdDag ? 'Inget planerat den här dagen.' : 'Inget planerat den här månaden.'));
    const odaterade = st.data.kort.filter((k) => !kortetsDatum(k).length && statusAv(k) !== 'handelse');
    return h('div', { class: 'kalender' },
      h('div', { class: 'kal-huvud' },
        h('button', { class: 'knapp', onclick: () => flytta(-1), 'aria-label': 'Föregående månad' }, '‹'),
        h('h2', {}, MANADER[man][0].toUpperCase() + MANADER[man].slice(1) + ' ' + ar),
        h('button', { class: 'knapp', onclick: () => flytta(1), 'aria-label': 'Nästa månad' }, '›'),
        h('button', { class: 'lank', onclick: () => { const n = new Date(); st.manad = new Date(n.getFullYear(), n.getMonth(), 1); rita(); } }, 'Idag'),
        h('span', { class: 'kal-forklaring' }, statusLegend(), h('span', { class: 'kal-typer' }, h('b', {}, 'Insp'), ' inspelning, ', h('b', {}, 'Publ'), ' publicering, ', h('b', {}, '★'), ' händelse'),
          h('button', { class: 'lank kal-export', title: 'Ladda ner alla datum som en kalenderfil',
            onclick: () => laddaNerIcs(allaHandelser(), filnamnFor(KUND + '-planering')) }, 'Alla till kalender (.ics)'))),
      rutnat,
      agenda,
      odaterade.length ? h('div', { class: 'odaterade' },
        h('h3', {}, 'Utan datum (' + odaterade.length + ')'),
        h('div', { class: 'odaterade-lista' }, odaterade.map((k) =>
          h('button', { class: 'kal-chip status-' + statusAv(k), onclick: () => oppnaKort(k.id) }, k.titel || 'Utan titel')))) : null);
  }

  const arMobil = () => window.matchMedia('(max-width: 760px)').matches;

  // Liten meny när man klickar på en dag: "Ny aktivitet" och vad datumet gäller
  function nyAktivitetMeny(iso, x, y) {
    document.querySelectorAll('.dag-meny').forEach((m) => m.remove());
    const stang = () => { meny.remove(); document.removeEventListener('mousedown', utanfor, true); document.removeEventListener('keydown', esc); };
    const utanfor = (e) => { if (!meny.contains(e.target)) stang(); };
    const esc = (e) => { if (e.key === 'Escape') stang(); };
    const meny = h('div', { class: 'dag-meny', role: 'menu' },
      h('p', { class: 'dag-meny-rubrik' }, 'Ny aktivitet ' + kortDatum(iso)),
      h('p', { class: 'dag-meny-fraga' }, 'Datumet gäller:'),
      DATUMTYPER.map((t) => h('button', { type: 'button', class: 'dag-meny-val chip-' + t.typ, role: 'menuitem',
        onclick: () => { stang(); oppnaKort(null, { [t.falt]: iso }); } },
        h('b', {}, t.typ === 'hand' ? '★' : t.kort), ' ', t.namn)));
    document.body.append(meny);
    const b = meny.getBoundingClientRect();
    meny.style.left = Math.max(8, Math.min(x, innerWidth - b.width - 8)) + 'px';
    meny.style.top = Math.max(8, Math.min(y, innerHeight - b.height - 8)) + 'px';
    setTimeout(() => { document.addEventListener('mousedown', utanfor, true); document.addEventListener('keydown', esc); }, 0);
    meny.querySelector('button').focus();
  }

  /* ---------- statistik ---------- */
  const STAT_KANALER = [
    { id: 'instagram', namn: 'Instagram', farg: '#f47230', ljus: '#f9b18d' },
    { id: 'facebook', namn: 'Facebook', farg: '#257de0', ljus: '#87b8ee' },
  ];
  const TYPNAMN = { reel: 'Reel', video: 'Video', bild: 'Bild', karusell: 'Karusell', text: 'Text' };
  const organiska = (p) => Math.max(0, (p.visningar || 0) - (p.betalda || 0));
  // Inläggstext för listor: tar bort "❌❌❌Bokningen avslutad❌❌❌" och liknande som läggs till i efterhand
  function inlaggText(t) {
    const org = String(t || '');
    const ren = org.replace(/[\u274C\u2716\u26D4\uFE0F]+\s*(bokningen|erbjudandet|tävlingen|beställningen)( är)? (avslutad|avslutat|slut|stängd)\s*[\u274C\u2716\u26D4\uFE0F]*/gi, ' ').replace(/\s+/g, ' ').trim();
    return ren || org.replace(/\s+/g, ' ').trim();
  }
  const interaktioner = (p) => (p.gilla || 0) + (p.kommentarer || 0) + (p.delningar || 0) + (p.sparade || 0);
  function lankNyckel(url) {
    const u = String(url || '');
    const ig = u.match(/instagram\.com\/(?:[^/]+\/)?(?:reel|reels|p|tv)\/([A-Za-z0-9_-]+)/);
    if (ig) return 'ig:' + ig[1];
    const fb = u.match(/facebook\.com\/(?:.*\/)?(?:reel|videos|posts)\/(\d+)/) || u.match(/[?&](?:story_fbid|fbid|v)=(\d+)/);
    if (fb) return 'fb:' + fb[1];
    return u ? 'url:' + u.replace(/[?#].*$/, '').replace(/\/$/, '') : '';
  }
  function procent(nu, fore) {
    if (!fore) return null;
    return Math.round(((nu - fore) / fore) * 100);
  }
  function isoVecka(d) {
    const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
    t.setUTCDate(t.getUTCDate() + 4 - (t.getUTCDay() || 7));
    return t.getUTCFullYear() + '-' + String(veckonr(d)).padStart(2, '0');
  }

  const PERIODER = [['30', 'Senaste 30 dagarna'], ['90', 'Senaste 90 dagarna'], ['365', 'Senaste 12 månaderna'], ['ar', 'I år'], ['allt', 'Allt'], ['egen', 'Eget intervall']];
  const plusDagar = (iso, n) => { const [y, m, d] = iso.split('-').map(Number); return isoDatum(new Date(y, m - 1, d + n)); };
  const dagarMellan = (a, b) => { const [y1, m1, d1] = a.split('-').map(Number); const [y2, m2, d2] = b.split('-').map(Number); return Math.round((Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) / 86400000); };
  function periodGranser(f, forsta) {
    const till = idag();
    if (f.period === 'allt') return { fran: forsta || till, till, fore: null };
    if (f.period === 'egen') {
      const fran = f.fran || forsta || till, t = f.till || till;
      const langd = dagarMellan(fran, t) + 1;
      return { fran, till: t, fore: { fran: plusDagar(fran, -langd), till: plusDagar(fran, -1) } };
    }
    if (f.period === 'ar') {
      const fran = till.slice(0, 4) + '-01-01';
      const ifjol = (Number(till.slice(0, 4)) - 1) + till.slice(4);
      return { fran, till, fore: { fran: (Number(till.slice(0, 4)) - 1) + '-01-01', till: ifjol } };
    }
    const n = Number(f.period) || 30;
    const fran = plusDagar(till, -(n - 1));
    return { fran, till, fore: { fran: plusDagar(fran, -n), till: plusDagar(fran, -1) } };
  }

  function ritaStatistik() {
    const ks = st.data.kontostatistik;
    const alla = [];
    for (const kn of STAT_KANALER) {
      for (const p of ((ks && ks[kn.id] && ks[kn.id].inlagg) || [])) alla.push({ ...p, kanal: kn.id });
    }
    if (!alla.length) {
      return h('div', { class: 'statistik' }, h('div', { class: 'stat-tom' },
        h('h2', {}, 'Ingen statistik hämtad än'),
        h('p', {}, 'Statistiken för Instagram och Facebook hämtas automatiskt varje måndag morgon och visas här.')));
    }
    const f = st.statFilter;
    const dag = (iso) => String(iso || '').slice(0, 10);
    const forsta = alla.map((p) => dag(p.datum)).filter(Boolean).sort()[0];
    // vilka visningar som räknas: organiska, betalda eller alla
    const RV = {
      organiska: { fn: organiska, rubrik: 'Organiska visningar', sma: 'organiska visningar' },
      sponsrade: { fn: (p) => p.betalda || 0, rubrik: 'Betalda visningar', sma: 'betalda visningar' },
      alla: { fn: (p) => p.visningar || 0, rubrik: 'Visningar totalt', sma: 'visningar totalt' },
    };
    const rv = RV[f.rackvidd] || RV.organiska;
    const vis = rv.fn;
    if (f.rackvidd === 'sponsrade') { const kvar = alla.filter((p) => p.betalda > 0); alla.length = 0; alla.push(...kvar); }
    const g = periodGranser(f, forsta);
    const iPeriod = (p, fran, till) => dag(p.datum) >= fran && dag(p.datum) <= till;

    // koppling inlägg -> kort via länkarna på korten
    const kortPerLank = {};
    for (const k of st.data.kort) for (const url of Object.values(k.inlagg || {})) { const n = lankNyckel(url); if (n) kortPerLank[n] = k; }
    const kortFor = (p) => kortPerLank[lankNyckel(p.lank)] || null;

    // nyckeltal för perioden, jämfört med lika lång period innan
    const summera = (lista) => ({
      inlagg: lista.length,
      visningar: lista.reduce((s, p) => s + vis(p), 0),
      interaktioner: lista.reduce((s, p) => s + interaktioner(p), 0),
    });
    const nuL = alla.filter((p) => iPeriod(p, g.fran, g.till));
    const foreL = g.fore ? alla.filter((p) => iPeriod(p, g.fore.fran, g.fore.till)) : [];
    const harFore = g.fore && foreL.length > 0;
    const sNu = summera(nuL), sFore = summera(foreL);
    const snitt = (lista) => { const r = lista.filter((p) => p.typ === 'reel'); return r.length ? Math.round(r.reduce((s, p) => s + vis(p), 0) / r.length) : null; };
    const snittReel = snitt(nuL), snittReelFore = snitt(foreL);
    const antalReels = nuL.filter((p) => p.typ === 'reel').length;
    const perKanal = (falt) => STAT_KANALER.map((kn) => {
      const v = summera(nuL.filter((p) => p.kanal === kn.id))[falt];
      return h('span', { class: 'ruta-kanal' }, h('i', { class: 'kanal-prick', style: 'background:' + kn.farg }), kn.namn + ' ' + tal(v));
    });
    const andring = (a, b) => {
      if (!harFore) return h('span', { class: 'ruta-andring' }, g.fore ? 'Ingen data för perioden innan' : 'Hela perioden');
      const pr = procent(a, b);
      if (pr === null) return h('span', { class: 'ruta-andring' }, 'Inget att jämföra med');
      return h('span', { class: 'ruta-andring' }, (pr > 0 ? '▲ +' : pr < 0 ? '▼ ' : '') + pr + ' % mot perioden innan');
    };
    const ruta = (rubrik, varde, under, extra) => h('div', { class: 'stat-ruta' },
      h('span', { class: 'ruta-rubrik' }, rubrik), h('span', { class: 'ruta-varde' }, varde), under, extra || null);
    const rutor = h('div', { class: 'stat-rutor-rad' },
      ruta(rv.rubrik, tal(sNu.visningar), andring(sNu.visningar, sFore.visningar), h('div', { class: 'ruta-kanaler' }, perKanal('visningar'))),
      ruta('Interaktioner', tal(sNu.interaktioner), andring(sNu.interaktioner, sFore.interaktioner), h('div', { class: 'ruta-kanaler' }, perKanal('interaktioner'))),
      ruta('Inlägg', tal(sNu.inlagg), andring(sNu.inlagg, sFore.inlagg), h('div', { class: 'ruta-kanaler' }, perKanal('inlagg'))),
      ruta('Snitt per Reel', snittReel === null ? 'Inga Reels' : tal(snittReel), snittReel === null ? null : andring(snittReel, snittReelFore || 0),
        h('div', { class: 'ruta-kanaler' }, h('span', { class: 'ruta-kanal' }, tal(antalReels) + ' Reels, ' + rv.sma))));

    // diagram: veckor för kortare perioder, månader för längre
    const langd = dagarMellan(g.fran, g.till) + 1;
    const perManad = langd > 190;
    const staplar = [];
    if (perManad) {
      let [y, m] = g.fran.split('-').map(Number);
      const [ty, tm] = g.till.split('-').map(Number);
      while (y < ty || (y === ty && m <= tm)) {
        staplar.push({ nyckel: y + '-' + String(m).padStart(2, '0'), etikett: MANADER[m - 1].slice(0, 3), rubrik: MANADER[m - 1][0].toUpperCase() + MANADER[m - 1].slice(1) + ' ' + y, varden: { instagram: 0, facebook: 0 }, betalda: { instagram: 0, facebook: 0 } });
        m++; if (m > 12) { m = 1; y++; }
      }
    } else {
      const [y, m, d] = g.fran.split('-').map(Number);
      const start = new Date(y, m - 1, d);
      start.setDate(start.getDate() - ((start.getDay() + 6) % 7));
      const [ty, tm, td] = g.till.split('-').map(Number);
      const slut = new Date(ty, tm - 1, td);
      for (const dt = new Date(start); dt <= slut; dt.setDate(dt.getDate() + 7)) {
        staplar.push({ nyckel: isoVecka(dt), etikett: 'v.' + veckonr(dt), rubrik: 'Vecka ' + veckonr(dt), varden: { instagram: 0, facebook: 0 }, betalda: { instagram: 0, facebook: 0 } });
      }
    }
    const sIndex = Object.fromEntries(staplar.map((v, i) => [v.nyckel, i]));
    for (const p of nuL) {
      const [y, m, dd] = dag(p.datum).split('-').map(Number);
      if (!y) continue;
      const i = sIndex[perManad ? y + '-' + String(m).padStart(2, '0') : isoVecka(new Date(y, m - 1, dd))];
      if (i !== undefined) { staplar[i].varden[p.kanal] += vis(p); staplar[i].betalda[p.kanal] += p.betalda || 0; }
    }
    const diagram = ritaVeckodiagram(staplar, f.rackvidd === 'alla');

    const topp = [...nuL].sort((a, b) => vis(b) - vis(a)).slice(0, 5);

    // filterrad
    const valj = (namn, alternativ, varde, nyckel) => h('label', { class: 'stat-filter' }, h('span', {}, namn),
      h('select', { onchange: (e) => { f[nyckel] = e.target.value; rita(); } },
        alternativ.map(([v, t]) => h('option', { value: v, selected: v === varde }, t))));
    const datumFalt = (nyckel, varde) => h('input', { type: 'date', value: varde, min: forsta, max: idag(),
      onchange: (e) => { f[nyckel] = e.target.value; rita(); } });
    const periodrad = h('div', { class: 'stat-periodrad' },
      valj('Period', PERIODER, f.period, 'period'),
      valj('Visningar', [['organiska', 'Organiska'], ['sponsrade', 'Sponsrade'], ['alla', 'Båda']], f.rackvidd || 'organiska', 'rackvidd'),
      f.period === 'egen' ? h('span', { class: 'stat-egen' }, datumFalt('fran', g.fran), h('span', {}, 'till'), datumFalt('till', g.till)) : null,
      h('span', { class: 'stat-intervall' }, kortDatum(g.fran) + ' ' + g.fran.slice(0, 4) + ' till ' + kortDatum(g.till) + ' ' + g.till.slice(0, 4)));

    let rader = nuL.filter((p) => (f.plattform === 'alla' || p.kanal === f.plattform) && (f.typ === 'alla' || (f.typ === 'reel' ? p.typ === 'reel' : p.typ !== 'reel')));
    const sortFn = {
      visningar: (a, b) => vis(b) - vis(a),
      interaktioner: (a, b) => interaktioner(b) - interaktioner(a),
      datum: (a, b) => String(b.datum).localeCompare(String(a.datum)),
    }[f.sortering];
    rader = rader.sort(sortFn);
    const kanalTagg = (id) => { const kn = STAT_KANALER.find((k) => k.id === id); return h('span', { class: 'kanal-tagg' }, h('i', { class: 'kanal-prick', style: 'background:' + kn.farg }), kn.namn); };
    const inlaggRad = (p, kompakt) => {
      const k = kortFor(p);
      return h('tr', {},
        h('td', { class: 'c-datum', 'data-etikett': 'Datum' }, kortDatum(dag(p.datum)) + (dag(p.datum).slice(0, 4) !== idag().slice(0, 4) ? ' ' + dag(p.datum).slice(0, 4) : '')),
        h('td', { class: 'c-kanal', 'data-etikett': 'Kanal' }, kanalTagg(p.kanal), ' ', h('span', { class: 'typ-tagg' }, TYPNAMN[p.typ] || p.typ || '')),
        h('td', { class: 'c-text', 'data-etikett': 'Inlägg' },
          p.lank ? h('a', { href: p.lank, target: '_blank', rel: 'noopener' }, inlaggText(p.text).slice(0, 90) || 'Öppna inlägget') : inlaggText(p.text).slice(0, 90),
          k ? h('button', { class: 'lank kort-lank', onclick: () => oppnaKort(k.id) }, 'Kort: ' + k.titel) : null),
        h('td', { class: 'c-tal', 'data-etikett': 'Visningar' }, tal(vis(p)),
          !p.betalda ? null
            : f.rackvidd === 'sponsrade' ? h('span', { class: 'betalda' }, '+ ' + tal(organiska(p)) + ' organiska')
            : f.rackvidd === 'alla' ? h('span', { class: 'betalda' }, 'varav ' + tal(p.betalda) + ' betalda')
            : h('span', { class: 'betalda' }, '+ ' + tal(p.betalda) + ' betalda')),
        kompakt ? null : h('td', { class: 'c-tal', 'data-etikett': 'Gilla' }, p.gilla == null ? '' : tal(p.gilla)),
        kompakt ? null : h('td', { class: 'c-tal', 'data-etikett': 'Komm.' }, p.kommentarer == null ? '' : tal(p.kommentarer)),
        kompakt ? null : h('td', { class: 'c-tal', 'data-etikett': 'Delningar' }, p.delningar == null ? '' : tal(p.delningar)),
        kompakt ? null : h('td', { class: 'c-tal', 'data-etikett': 'Sparade' }, p.sparade == null ? '' : tal(p.sparade)),
        kompakt ? h('td', { class: 'c-tal', 'data-etikett': 'Interaktioner' }, tal(interaktioner(p))) : null);
    };
    const tabell = (lista, kompakt) => h('table', { class: 'stat-tabell' + (kompakt ? ' kompakt' : '') },
      h('thead', {}, h('tr', {},
        h('th', {}, 'Datum'), h('th', {}, 'Kanal'), h('th', {}, 'Inlägg'), h('th', { class: 'c-tal' }, 'Visningar'),
        kompakt ? h('th', { class: 'c-tal' }, 'Interaktioner')
          : [h('th', { class: 'c-tal' }, 'Gilla'), h('th', { class: 'c-tal' }, 'Komm.'), h('th', { class: 'c-tal' }, 'Delningar'), h('th', { class: 'c-tal' }, 'Sparade')])),
      h('tbody', {}, lista.map((p) => inlaggRad(p, kompakt))));

    const periodNamn = (PERIODER.find(([v]) => v === f.period) || PERIODER[0])[1];
    return h('div', { class: 'statistik' },
      h('div', { class: 'stat-huvud' },
        h('h2', {}, periodNamn),
        h('p', { class: 'stat-kalla' }, 'Hämtat ' + (ks.uppdaterad ? tidText(ks.uppdaterad) : '') + ' från ContentStudio. Data finns från ' + kortDatum(forsta) + ' ' + forsta.slice(0, 4) + (f.rackvidd === 'sponsrade' ? '. Betald räckvidd finns bara för Facebook, sponsrade inlägg på Instagram syns inte i ContentStudio.' : '.'))),
      periodrad,
      rutor,
      h('section', { class: 'stat-sektion' },
        h('div', { class: 'sektion-huvud' }, h('h3', {}, rv.rubrik + ' per ' + (perManad ? 'månad' : 'vecka')),
          h('div', { class: 'legend' }, STAT_KANALER.flatMap((kn) => f.rackvidd === 'alla'
            ? [h('span', {}, h('i', { class: 'kanal-prick', style: 'background:' + kn.farg }), kn.namn + ' organiska'), h('span', {}, h('i', { class: 'kanal-prick', style: 'background:' + kn.ljus }), kn.namn + ' betalda')]
            : h('span', {}, h('i', { class: 'kanal-prick', style: 'background:' + kn.farg }), kn.namn)))),
        diagram),
      h('section', { class: 'stat-sektion' }, h('h3', {}, 'Topp 5, ' + rv.sma), topp.length ? tabell(topp, true) : h('p', { class: 'tom' }, 'Inga inlägg under perioden.')),
      h('section', { class: 'stat-sektion' },
        h('div', { class: 'sektion-huvud' }, h('h3', {}, 'Alla inlägg under perioden (' + rader.length + ')'),
          h('div', { class: 'stat-filterrad' },
            valj('Kanal', [['alla', 'Alla'], ['instagram', 'Instagram'], ['facebook', 'Facebook']], f.plattform, 'plattform'),
            valj('Typ', [['alla', 'Alla'], ['reel', 'Reels'], ['ovrigt', 'Övriga']], f.typ, 'typ'),
            valj('Sortera', [['visningar', 'Visningar'], ['interaktioner', 'Interaktioner'], ['datum', 'Senaste']], f.sortering, 'sortering'))),
        rader.length ? tabell(rader, false) : h('p', { class: 'tom' }, 'Inga inlägg matchar filtret.')));
  }

  function ritaVeckodiagram(veckor, delad) {
    const ram = h('div', { class: 'diagram-ram' });
    let senaste = 0;
    const ritaOm = () => {
      const b = Math.round(ram.clientWidth);
      if (!b || b === senaste) return;
      senaste = b;
      ram.replaceChildren(...ritaVeckodiagramSvg(veckor, b, delad));
    };
    if (window.ResizeObserver) new ResizeObserver(ritaOm).observe(ram);
    requestAnimationFrame(ritaOm);
    return ram;
  }

  function ritaVeckodiagramSvg(veckor, B, delad) {
    const NS = 'http://www.w3.org/2000/svg';
    const s = (tagg, attr) => { const el = document.createElementNS(NS, tagg); for (const [k, v] of Object.entries(attr)) el.setAttribute(k, v); return el; };
    const H = B < 500 ? 180 : 230, vansterM = 48, nedreM = 24, ovreM = 10;
    const smal = B < 500;
    const max = Math.max(1, ...veckor.flatMap((v) => Object.values(v.varden)));
    const steg = Math.pow(10, Math.floor(Math.log10(max)));
    const tak = Math.ceil(max / steg) * steg;
    const y = (v) => ovreM + (H - ovreM - nedreM) * (1 - v / tak);
    const svg = s('svg', { viewBox: '0 0 ' + B + ' ' + H, width: B, height: H, class: 'veckodiagram', role: 'img', 'aria-label': 'Visningar över tid, Instagram och Facebook' });
    for (let i = 0; i <= 4; i++) {
      const v = (tak / 4) * i;
      svg.append(s('line', { x1: vansterM, x2: B, y1: y(v), y2: y(v), class: 'rutnat' }));
      const t = s('text', { x: vansterM - 8, y: y(v) + 4, class: 'axel', 'text-anchor': 'end' }); t.textContent = tal(Math.round(v)); svg.append(t);
    }
    const grupp = (B - vansterM) / veckor.length;
    const bredd = Math.max(2, Math.min(18, (grupp - Math.min(10, grupp * 0.3)) / 2 - 1));
    const tips = h('div', { class: 'diagram-tips', hidden: true });
    veckor.forEach((v, i) => {
      const x0 = vansterM + i * grupp + (grupp - (bredd * 2 + 2)) / 2;
      STAT_KANALER.forEach((kn, j) => {
        const val = v.varden[kn.id];
        const bet = delad ? Math.min(val, v.betalda[kn.id] || 0) : 0;
        const x = x0 + j * (bredd + 2);
        // stapel med rundad topp; betalda ovanpå organiska i ljusare färg, med 2 px glipa
        const stapel = (fran, till, farg, rund) => {
          const top = y(till), bas = y(fran), hojd = bas - top;
          if (hojd <= 0) return;
          const r = rund ? Math.min(4, hojd, bredd / 2) : 0;
          const d = 'M' + x + ',' + bas + ' V' + (top + r) + ' Q' + x + ',' + top + ' ' + (x + r) + ',' + top +
            ' H' + (x + bredd - r) + ' Q' + (x + bredd) + ',' + top + ' ' + (x + bredd) + ',' + (top + r) + ' V' + bas + ' Z';
          svg.append(s('path', { d, fill: farg }));
        };
        const org = val - bet;
        if (bet > 0) {
          stapel(0, org, kn.farg, false);
          const glipa = org > 0 ? tak * 2 / (H - ovreM - nedreM) : 0;
          stapel(Math.min(val, org + glipa), val, kn.ljus, true);
        } else stapel(0, val, kn.farg, true);
      });
      const var_n = Math.max(1, Math.ceil(veckor.length / (smal ? 6 : 14)));
      if ((veckor.length - 1 - i) % var_n === 0) { const t = s('text', { x: vansterM + i * grupp + grupp / 2, y: H - 8, class: 'axel', 'text-anchor': 'middle' }); t.textContent = smal ? v.etikett.replace('v.', '') : v.etikett; svg.append(t); }
      const traff = s('rect', { x: vansterM + i * grupp, y: 0, width: grupp, height: H - nedreM, class: 'traffyta' });
      const visa = () => {
        tips.replaceChildren(h('b', {}, v.rubrik), ...STAT_KANALER.map((kn) => h('span', {}, h('i', { class: 'kanal-prick', style: 'background:' + kn.farg }),
          kn.namn + ': ' + tal(v.varden[kn.id]) + (delad && v.betalda[kn.id] ? ' (' + tal(v.varden[kn.id] - v.betalda[kn.id]) + ' organiska, ' + tal(v.betalda[kn.id]) + ' betalda)' : ''))));
        tips.hidden = false;
        const mitt = vansterM + i * grupp + grupp / 2;
        const halv = (tips.offsetWidth || 140) / 2;
        tips.style.left = Math.min(B - halv, Math.max(halv, mitt)) + 'px';
      };
      traff.addEventListener('mouseenter', visa);
      traff.addEventListener('click', visa);
      traff.addEventListener('mouseleave', () => { tips.hidden = true; });
      svg.append(traff);
    });
    svg.append(s('line', { x1: vansterM, x2: B, y1: y(0), y2: y(0), class: 'baslinje' }));
    return [svg, tips];
  }

  /* ---------- modal: kort ---------- */
  function stangModal(bakgrund) {
    bakgrund.remove();
    st.oppet = false;
    document.removeEventListener('keydown', bakgrund._esc);
  }

  /* ---------- ny idé + förslag från Claude ---------- */
  function medLankar(text) {
    return String(text).split(/(https?:\/\/[^\s)]+)/g).map((del, i) =>
      i % 2 ? h('a', { href: del, target: '_blank', rel: 'noopener' }, del.replace(/^https?:\/\/(www\.)?/, '').split('/')[0]) : del);
  }

  function oppnaNyIde() {
    if (!st.data || !(st.data.forslag || []).length) { oppnaKort(null); return; }
    st.oppet = true;
    const rubrik = h('h3', {});
    const lista = h('div', { class: 'forslag-lista' });

    const utanForslagsrad = (t) => String(t || '').replace(/^(Förslag från Claude|Idéförslag)[^\n]*\n+/, '');
    const taBort = (d, fid) => { d.forslag = (d.forslag || []).filter((x) => x.id !== fid); };
    function ritaForslag(fs) {
      const beskr = utanForslagsrad(fs.beskrivning);
      const text = h('p', { class: 'forslag-text' + (beskr.length > 160 ? '' : ' oppen') }, medLankar(beskr));
      const mer = beskr.length <= 160 ? null : h('button', { type: 'button', class: 'lank', onclick: () => {
        text.classList.toggle('oppen');
        mer.textContent = text.classList.contains('oppen') ? 'Visa mindre' : 'Visa mer';
      } }, 'Visa mer');
      return h('article', { class: 'forslag' },
        h('h4', {}, fs.titel || 'Utan titel'),
        fs.publicering ? h('p', { class: 'forslag-datum' }, 'Föreslagen publicering ' + kortDatum(fs.publicering)) : null,
        text,
        mer,
        h('div', { class: 'forslag-knappar' },
          h('button', { type: 'button', class: 'knapp', onclick: () => {
            andra('Avfärdade förslaget "' + fs.titel + '"', (d) => {
              taBort(d, fs.id);
              d.avfardade = d.avfardade || [];
              if (!d.avfardade.some((x) => x.id === fs.id)) d.avfardade.push({ id: fs.id, titel: fs.titel, datum: idag() });
            });
            fyll();
          } }, 'Inte intressant'),
          h('button', { type: 'button', class: 'knapp knapp-svart', onclick: () => {
            const nu = new Date().toISOString();
            andra('La till förslaget "' + fs.titel + '"', (d) => {
              const x = (d.forslag || []).find((y) => y.id === fs.id);
              taBort(d, fs.id);
              if (x && !hitta(d, x.id)) d.kort.push({ ...x, beskrivning: utanForslagsrad(x.beskrivning), status: 'ide', kommentarer: x.kommentarer || [], andrad: nu });
            });
            fyll();
          } }, 'Lägg till som idé')));
    }
    function fyll() {
      const f = st.data.forslag || [];
      rubrik.textContent = 'Idéförslag (' + f.length + ')';
      lista.replaceChildren(...(f.length ? f.map(ritaForslag)
        : [h('p', { class: 'tom' }, 'Inga fler förslag just nu. Nya kommer varje måndag.')]));
    }
    fyll();

    const modal = h('div', { class: 'modal', role: 'dialog', 'aria-modal': 'true' },
      h('div', { class: 'modal-huvud' },
        h('h2', {}, 'Ny idé'),
        h('button', { type: 'button', class: 'stang', 'aria-label': 'Stäng', onclick: () => stangModal(bakgrund) }, '×')),
      h('button', { type: 'button', class: 'knapp knapp-svart knapp-bred', onclick: () => { stangModal(bakgrund); oppnaKort(null); } }, 'Skriv en egen idé'),
      h('section', { class: 'forslag-sektion' },
        rubrik,
        h('p', { class: 'forslag-intro' }, 'Trender och idéer som passar butiken just nu. Lägg till det ni gillar, så hamnar det i kolumnen Idé. Nya förslag kommer varje måndag.'),
        lista));
    const bakgrund = h('div', { class: 'bakgrund', onmousedown: (e) => { if (e.target === bakgrund) stangModal(bakgrund); } }, modal);
    bakgrund._esc = (e) => { if (e.key === 'Escape') stangModal(bakgrund); };
    document.addEventListener('keydown', bakgrund._esc);
    document.body.append(bakgrund);
  }

  function oppnaKort(id, forval) {
    const befintligt = id ? hitta(st.data, id) : null;
    if (id && !befintligt) return;
    const k = befintligt || { status: 'ide', kanaler: ['Instagram', 'Facebook'], ansvarig: '', ...(forval || {}) };
    st.oppet = true;

    const f = {
      titel: h('input', { type: 'text', value: k.titel || '', placeholder: 'T.ex. Veckans erbjudande med frukt', required: true, maxlength: '140' }),
      beskrivning: h('textarea', { rows: '5', placeholder: 'Idé, manus, vad som ska filmas, vem som är med…' }),
      status: h('select', {}, STATUSAR.map((s) => h('option', { value: s.id, selected: statusAv(k) === s.id }, s.namn))),
      inspelning: h('input', { type: 'date', value: k.inspelning || '' }),
      publicering: h('input', { type: 'date', value: k.publicering || '' }),
      handelse: h('input', { type: 'date', value: k.handelse || '' }),
      ansvarig: h('select', {}, h('option', { value: '' }, 'Ingen vald'),
        ANSVARIGA.map((a) => h('option', { value: a, selected: k.ansvarig === a }, a))),
    };
    f.beskrivning.value = k.beskrivning || '';
    const kanalRutor = KANALER.map((kn) => {
      const cb = h('input', { type: 'checkbox', value: kn, checked: (k.kanaler || []).includes(kn) });
      return { kn, cb, el: h('label', { class: 'check' }, cb, kn) };
    });

    const falt = (etikett, el) => h('label', { class: 'falt' }, h('span', {}, etikett), el);

    function lasVarden() {
      return {
        titel: f.titel.value.trim(),
        beskrivning: f.beskrivning.value.trim(),
        status: f.status.value,
        inspelning: f.inspelning.value,
        publicering: f.publicering.value,
        handelse: f.handelse.value,
        ansvarig: f.ansvarig.value,
        kanaler: kanalRutor.filter((r) => r.cb.checked).map((r) => r.kn),
      };
    }
    const tomtVarde = (v) => (Array.isArray(v) ? [] : v && typeof v === 'object' ? {} : '');
    const startVarden = JSON.stringify(lasVarden());
    const forsokStang = () => {
      if (pagandeUppladdning) {
        if (!window.confirm('En video laddas upp just nu. Vill du avbryta uppladdningen?')) return;
        pagandeUppladdning.avbryt();
      }
      if (JSON.stringify(lasVarden()) !== startVarden &&
        !window.confirm('Du har ändringar som inte är sparade. Vill du stänga utan att spara?')) return;
      stangModal(bakgrund);
    };

    let taBortTimer = null;
    const taBortKnapp = befintligt ? h('button', { type: 'button', class: 'knapp-ta-bort', onclick: () => {
      if (!taBortKnapp.classList.contains('bekrafta')) {
        taBortKnapp.classList.add('bekrafta');
        taBortKnapp.textContent = 'Klicka igen för att ta bort kortet för gott';
        taBortTimer = setTimeout(() => { taBortKnapp.classList.remove('bekrafta'); taBortKnapp.textContent = 'Ta bort kortet'; }, 5000);
        return;
      }
      clearTimeout(taBortTimer);
      andra('Tog bort "' + k.titel + '"', (d) => { d.kort = d.kort.filter((x) => x.id !== id); });
      stangModal(bakgrund);
    } }, 'Ta bort kortet') : null;

    const form = h('form', { class: 'modal-form', onsubmit: (e) => {
      e.preventDefault();
      const varden = lasVarden();
      if (!varden.titel) { f.titel.focus(); return; }
      const nu = new Date().toISOString();
      if (!befintligt) {
        const nytt = { id: nyttId(), ...varden, kommentarer: [], skapad: nu, andrad: nu, skapadAv: st.jag || '' };
        andra('Ny: "' + nytt.titel + '"', (d) => { if (!hitta(d, nytt.id)) d.kort.push(structuredClone(nytt)); });
      } else {
        const andringar = {};
        for (const [nyckel, v] of Object.entries(varden)) {
          if (JSON.stringify(v) !== JSON.stringify(befintligt[nyckel] ?? tomtVarde(v))) andringar[nyckel] = v;
        }
        if (Object.keys(andringar).length) {
          const text = andringar.status && Object.keys(andringar).length === 1
            ? 'Flyttade "' + varden.titel + '" till ' + statusNamn(andringar.status)
            : 'Ändrade "' + varden.titel + '"';
          andra(text, (d) => { const x = hitta(d, id); if (x) Object.assign(x, structuredClone(andringar), { andrad: nu }); });
        }
      }
      stangModal(bakgrund);
    } },
      h('div', { class: 'modal-huvud' },
        h('h2', {}, befintligt ? 'Redigera' : forval ? 'Ny aktivitet' : 'Ny idé'),
        h('button', { type: 'button', class: 'stang', 'aria-label': 'Stäng', onclick: forsokStang }, '×')),
      falt('Titel', f.titel),
      falt('Idé och beskrivning', f.beskrivning),
      h('div', { class: 'falt-rad' }, falt('Status', f.status), falt('Ansvarig', f.ansvarig)),
      h('div', { class: 'falt-rad falt-rad-3' }, falt('Inspelning', f.inspelning), falt('Publicering', f.publicering), falt('Händelse', f.handelse)),
      h('div', { class: 'falt' }, h('span', {}, 'Kanaler'), h('div', { class: 'checkar' }, kanalRutor.map((r) => r.el))),
      h('div', { class: 'modal-knappar' },
        h('span', { class: 'flex' }),
        h('button', { type: 'button', class: 'knapp', onclick: forsokStang }, 'Avbryt'),
        h('button', { type: 'submit', class: 'knapp knapp-svart' }, befintligt ? 'Spara' : 'Lägg till')));

    const modal = h('div', { class: 'modal', role: 'dialog', 'aria-modal': 'true' }, form);
    if (befintligt) {
      // Har kortet en video visas den högst upp, annars under formuläret
      const video = ritaVideo(befintligt);
      if ((befintligt.videor || []).length) { video.classList.add('video-overst'); form.firstChild.after(video); } else modal.append(video);
    }
    const kalLankar = befintligt ? ritaKalenderLankar(befintligt) : null;
    if (kalLankar) modal.append(kalLankar);
    if (befintligt) modal.append(ritaKommentarer(befintligt));
    if (befintligt && (befintligt.skapad || befintligt.andrad)) {
      modal.append(h('p', { class: 'modal-fot' },
        befintligt.skapad ? 'Skapad ' + tidText(befintligt.skapad) + (befintligt.skapadAv ? (befintligt.skapadAv === 'Claude' ? ', från idéförslagen' : ' av ' + befintligt.skapadAv) : '') : '',
        befintligt.andrad && befintligt.andrad !== befintligt.skapad ? ' · Ändrad ' + tidText(befintligt.andrad) : ''));
    }
    if (taBortKnapp) modal.append(h('div', { class: 'ta-bort-sektion' }, taBortKnapp));
    const bakgrund = h('div', { class: 'bakgrund', onmousedown: (e) => { if (e.target === bakgrund) forsokStang(); } }, modal);
    bakgrund._esc = (e) => { if (e.key === 'Escape') forsokStang(); };
    document.addEventListener('keydown', bakgrund._esc);
    document.body.append(bakgrund);
    if (!befintligt) f.titel.focus();
  }

  /* ---------- färdig video (Reels) ---------- */
  const VIDEO_URL = '/planering/video.php?kund=' + encodeURIComponent(SLUG);
  const VIDEO_RENSA_DAGAR = 60;
  const VIDEO_STATUS = {
    vantar: { namn: 'Väntar på godkännande', klass: 'v-vantar' },
    godkand: { namn: 'Godkänd', klass: 'v-godkand' },
    andras: { namn: 'Ändringar önskas', klass: 'v-andras' },
  };
  let pagandeUppladdning = null;
  window.addEventListener('beforeunload', (e) => { if (pagandeUppladdning) { e.preventDefault(); e.returnValue = ''; } });

  const videorAv = (k) => (k.videor || []).slice().sort((a, b) => (b.version || 0) - (a.version || 0));
  const videoRensad = (k, v) => {
    const datum = k.publicering || k.handelse || String(v.uppladdad || '').slice(0, 10);
    return !!datum && plusDagar(datum, VIDEO_RENSA_DAGAR) < idag();
  };
  const mb = (b) => (b / 1024 / 1024).toLocaleString('sv-SE', { maximumFractionDigits: b < 10 * 1024 * 1024 ? 1 : 0 }) + ' MB';
  const videoFilnamn = (k, v) => ((k.titel || 'reel') + ' v' + v.version).replace(/[^\p{L}\p{N} ._-]+/gu, '').trim() + '.' + (v.ext || 'mp4');

  function videoTagg(k) {
    const v = videorAv(k)[0];
    if (!v) return null;
    const s = VIDEO_STATUS[v.status] || VIDEO_STATUS.vantar;
    return h('span', { class: 'tagg video-tagg ' + s.klass, title: s.namn }, '▶ v' + v.version + ' ' + (v.status === 'godkand' ? 'godkänd' : v.status === 'andras' ? 'ändras' : 'väntar'));
  }

  async function laddaUppVideo(fil, vidProgress) {
    const ext = (fil.name.split('.').pop() || '').toLowerCase();
    if (!['mp4', 'mov', 'm4v', 'webm'].includes(ext)) throw new Error('Filtypen stöds inte. Använd MP4, MOV, M4V eller WebM.');
    const post = async (atgard, extra, kropp, typ) => {
      const svar = await fetch(VIDEO_URL + '&atgard=' + atgard + (extra || ''), {
        method: 'POST', credentials: 'same-origin', signal: kontroll.signal,
        headers: { 'X-Planering': '1', 'Content-Type': typ || 'application/json' }, body: kropp });
      const j = await svar.json().catch(() => ({}));
      return { status: svar.status, j };
    };
    const kontroll = new AbortController();
    pagandeUppladdning = { avbryt: () => kontroll.abort() };
    try {
      const s = await post('start', '', JSON.stringify({ namn: fil.name, storlek: fil.size, typ: fil.type }));
      if (s.status !== 200) throw new Error(s.j.fel || 'Uppladdningen kunde inte starta.');
      const upp = s.j.uppladdning, bit = s.j.bit;
      let pos = 0, forsok = 0;
      while (pos < fil.size) {
        try {
          const b = await post('bit', '&uppladdning=' + upp + '&fran=' + pos, fil.slice(pos, pos + bit), 'application/octet-stream');
          if (b.status === 200 || b.status === 409) { pos = b.j.mottaget ?? pos; forsok = 0; vidProgress(pos / fil.size); continue; }
          throw new Error(b.j.fel || 'Fel vid uppladdning (' + b.status + ')');
        } catch (e) {
          if (kontroll.signal.aborted) throw new Error('Uppladdningen avbröts.');
          if (++forsok > 4) throw e;
          await new Promise((res) => setTimeout(res, 1500 * forsok));
        }
      }
      const k = await post('klar', '&uppladdning=' + upp, '');
      if (k.status !== 200) throw new Error(k.j.fel || 'Videon kunde inte sparas.');
      return k.j;
    } finally {
      pagandeUppladdning = null;
    }
  }

  /* ---------- bibliotek ---------- */
  const BIB_FILTER = [['alla', 'Alla'], ['vantar', 'Väntar på godkännande'], ['andras', 'Ändringar önskas'], ['godkand', 'Godkända']];
  function ritaBibliotek() {
    const poster = [];
    for (const k of st.data.kort) {
      const versioner = videorAv(k);
      const v = versioner[0];
      if (v && !videoRensad(k, v)) poster.push({ k, v, antal: versioner.length });
    }
    poster.sort((a, b) => String(b.v.uppladdad || '').localeCompare(String(a.v.uppladdad || '')));
    const filter = st.bibFilter || 'alla';
    const antal = (id) => (id === 'alla' ? poster.length : poster.filter((p) => (p.v.status || 'vantar') === id).length);
    const synliga = filter === 'alla' ? poster : poster.filter((p) => (p.v.status || 'vantar') === filter);

    const chips = h('div', { class: 'bib-filter' }, BIB_FILTER.map(([id, namn]) =>
      h('button', { type: 'button', class: 'bib-chip' + (filter === id ? ' aktiv' : ''), onclick: () => { st.bibFilter = id; rita(); } },
        namn, h('span', { class: 'bib-antal' }, antal(id)))));

    if (!poster.length) {
      return h('div', { class: 'bibliotek' }, h('div', { class: 'stat-tom' },
        h('h3', {}, 'Inga videor än'),
        h('p', {}, 'Färdiga videor som laddas upp på korten samlas här, med den senaste versionen först.')));
    }

    const ruta = ({ k, v, antal: n }) => {
      const s = VIDEO_STATUS[v.status] || VIDEO_STATUS.vantar;
      const datum = k.publicering ? 'Publiceras ' + kortDatum(k.publicering) : k.handelse ? 'Händelse ' + kortDatum(k.handelse) : null;
      return h('article', { class: 'bib-ruta' },
        h('button', { type: 'button', class: 'bib-bild', 'aria-label': 'Öppna ' + k.titel, onclick: () => oppnaKort(k.id) },
          h('video', { muted: true, playsinline: true, preload: 'metadata', src: VIDEO_URL + '&atgard=visa&id=' + v.id + '#t=0.5' }),
          h('span', { class: 'bib-spela' }, '▶'),
          h('span', { class: 'bib-version' }, 'v' + v.version)),
        h('div', { class: 'bib-text' },
          h('h3', {}, k.titel),
          h('span', { class: 'video-status ' + s.klass }, s.namn),
          h('p', { class: 'bib-info' }, [datum, 'Uppladdad ' + kortDatum(String(v.uppladdad || '').slice(0, 10)) + (v.uppladdadAv ? ' av ' + v.uppladdadAv : ''), n > 1 ? n + ' versioner' : null].filter(Boolean).join(' · ')),
          h('div', { class: 'bib-knappar' },
            h('button', { type: 'button', class: 'knapp', onclick: () => oppnaKort(k.id) }, 'Öppna'),
            h('a', { class: 'knapp knapp-ladda', href: VIDEO_URL + '&atgard=ladda&id=' + v.id + '&namn=' + encodeURIComponent(videoFilnamn(k, v)) }, '↓ Ladda ner'))));
    };

    return h('div', { class: 'bibliotek' },
      h('div', { class: 'bib-huvud' },
        h('div', {}, h('h2', {}, 'Bibliotek'), h('p', { class: 'bib-intro' }, 'Alla färdiga videor, senast uppladdade först. Videor rensas ' + VIDEO_RENSA_DAGAR + ' dagar efter publicering.')),
        chips),
      synliga.length ? h('div', { class: 'bib-rutnat' }, synliga.map(ruta))
        : h('p', { class: 'tom' }, 'Inga videor med den statusen just nu.'));
  }

  function ritaVideo(k) {
    const sektion = h('section', { class: 'video-sektion' });
    const filval = h('input', { type: 'file', accept: 'video/mp4,video/quicktime,video/x-m4v,video/webm,.mp4,.mov,.m4v,.webm', hidden: true });
    let laddar = null; // {andel}
    let fel = '';
    let visaAndra = false;

    const andraVideo = (vid, meddelande, fn, kommentar) => {
      andra(meddelande, (d) => {
        const x = hitta(d, k.id);
        const v = x && (x.videor || []).find((y) => y.id === vid);
        if (!v) return;
        fn(v, x);
        if (kommentar) {
          x.kommentarer = x.kommentarer || [];
          if (!x.kommentarer.some((c) => c.id === kommentar.id)) x.kommentarer.push({ ...kommentar });
        }
      });
      fyll();
    };
    const besluta = async (v, status, text) => {
      if (!st.jag) { await valjJag(); if (!st.jag) return; }
      const nu = new Date().toISOString();
      const kommentar = { id: nyttId(), av: st.jag, tid: nu,
        text: status === 'godkand' ? 'Godkände video v' + v.version + '.' : 'Vill ha ändringar i video v' + v.version + ': ' + text };
      andraVideo(v.id, (status === 'godkand' ? 'Godkände' : 'Bad om ändringar i') + ' video v' + v.version + ' av "' + k.titel + '"',
        (x) => { x.status = status; x.beslut = { av: st.jag, tid: nu, text: text || '' }; }, kommentar);
    };

    filval.addEventListener('change', async () => {
      const fil = filval.files[0];
      filval.value = '';
      if (!fil) return;
      if (!st.jag) { await valjJag(); if (!st.jag) return; }
      fel = ''; laddar = { andel: 0, namn: fil.name, storlek: fil.size }; fyll();
      try {
        const res = await laddaUppVideo(fil, (a) => { laddar.andel = a; uppdateraProgress(); });
        const aktuellt = hitta(st.data, k.id) || k;
        const version = Math.max(0, ...(aktuellt.videor || []).map((v) => v.version || 0)) + 1;
        const ny = { id: res.id, ext: res.ext, namn: fil.name, storlek: res.storlek, version, uppladdad: new Date().toISOString(), uppladdadAv: st.jag, status: 'vantar' };
        andra('Laddade upp video v' + version + ' till "' + k.titel + '"', (d) => {
          const x = hitta(d, k.id);
          if (!x) return;
          x.videor = x.videor || [];
          if (!x.videor.some((v) => v.id === ny.id)) x.videor.push({ ...ny });
        });
      } catch (e) {
        fel = e.message || 'Uppladdningen misslyckades.';
      }
      laddar = null; fyll();
    });

    let progressEl = null;
    const uppdateraProgress = () => {
      if (!progressEl || !laddar) return;
      progressEl.querySelector('.video-progress-fylld').style.width = Math.round(laddar.andel * 100) + '%';
      progressEl.querySelector('.video-progress-text').textContent = 'Laddar upp ' + laddar.namn + ' · ' + Math.round(laddar.andel * 100) + ' % av ' + mb(laddar.storlek);
    };

    function versionRad(v, aktuell) {
      const s = VIDEO_STATUS[v.status] || VIDEO_STATUS.vantar;
      const borta = videoRensad(k, v);
      return h('div', { class: 'video-version' + (aktuell ? ' aktuell' : '') },
        h('div', { class: 'video-rad' },
          h('b', {}, 'v' + v.version),
          h('span', { class: 'video-status ' + s.klass }, s.namn + (v.beslut && v.status !== 'vantar' ? ' av ' + v.beslut.av : '')),
          h('span', { class: 'video-info' }, (v.uppladdadAv ? v.uppladdadAv + ', ' : '') + tidText(v.uppladdad) + (v.storlek ? ' · ' + mb(v.storlek) : '')),
          !aktuell && !borta ? h('a', { class: 'lank', href: VIDEO_URL + '&atgard=visa&id=' + v.id, target: '_blank', rel: 'noopener' }, 'Visa') : null,
          !aktuell && !borta ? h('a', { class: 'lank', href: VIDEO_URL + '&atgard=ladda&id=' + v.id + '&namn=' + encodeURIComponent(videoFilnamn(k, v)) }, 'Ladda ner') : null),
        v.status === 'andras' && v.beslut && v.beslut.text ? h('p', { class: 'video-beslut' }, '”' + v.beslut.text + '”') : null);
    }

    function fyll() {
      const aktuellt = hitta(st.data, k.id) || k;
      const versioner = videorAv(aktuellt);
      const senaste = versioner[0];
      const delar = [h('div', { class: 'video-huvud' },
        h('h3', {}, 'Färdig video'),
        h('button', { type: 'button', class: 'knapp' + (senaste ? '' : ' knapp-svart'), disabled: !!laddar, onclick: () => filval.click() },
          senaste ? 'Ladda upp ny version' : 'Ladda upp video'))];
      if (laddar) {
        progressEl = h('div', { class: 'video-progress' },
          h('div', { class: 'video-progress-spar' }, h('div', { class: 'video-progress-fylld' })),
          h('div', { class: 'video-progress-rad' },
            h('span', { class: 'video-progress-text' }),
            h('button', { type: 'button', class: 'lank', onclick: () => pagandeUppladdning && pagandeUppladdning.avbryt() }, 'Avbryt')));
        delar.push(progressEl);
        setTimeout(uppdateraProgress, 0);
      }
      if (fel) delar.push(h('p', { class: 'video-fel' }, fel));
      if (!senaste && !laddar) delar.push(h('p', { class: 'tom' }, 'Ingen video uppladdad än. Ladda upp den färdiga Reelen här, så kan den förhandsvisas, godkännas och laddas ner för publicering.'));
      if (senaste) {
        const borta = videoRensad(aktuellt, senaste);
        delar.push(versionRad(senaste, true));
        if (borta) {
          delar.push(h('p', { class: 'tom' }, 'Videon är borttagen från servern. Videor rensas ' + VIDEO_RENSA_DAGAR + ' dagar efter publicering.'));
        } else {
          delar.push(h('video', { class: 'video-spelare', controls: true, playsinline: true, preload: 'metadata', src: VIDEO_URL + '&atgard=visa&id=' + senaste.id }));
          const knappar = h('div', { class: 'video-knappar' },
            senaste.status !== 'godkand' ? h('button', { type: 'button', class: 'knapp knapp-godkann', onclick: () => besluta(senaste, 'godkand') }, '✓ Godkänn') : null,
            h('button', { type: 'button', class: 'knapp', onclick: () => { visaAndra = !visaAndra; fyll(); } }, 'Begär ändringar'),
            h('a', { class: 'knapp knapp-ladda', href: VIDEO_URL + '&atgard=ladda&id=' + senaste.id + '&namn=' + encodeURIComponent(videoFilnamn(aktuellt, senaste)) }, '↓ Ladda ner'));
          delar.push(knappar);
          if (visaAndra) {
            const t = h('textarea', { rows: '2', placeholder: 'Vad ska ändras? T.ex. "Byt musik" eller "Kortare intro"' });
            delar.push(h('div', { class: 'video-andra' }, t,
              h('button', { type: 'button', class: 'knapp knapp-svart', onclick: () => {
                const text = t.value.trim();
                if (!text) { t.focus(); return; }
                visaAndra = false;
                besluta(senaste, 'andras', text);
              } }, 'Skicka')));
            setTimeout(() => t.focus(), 0);
          }
          let taBortTimer = null;
          const taBort = h('button', { type: 'button', class: 'lank video-ta-bort', onclick: () => {
            if (!taBort.classList.contains('bekrafta')) {
              taBort.classList.add('bekrafta'); taBort.textContent = 'Klicka igen för att ta bort v' + senaste.version;
              taBortTimer = setTimeout(() => { taBort.classList.remove('bekrafta'); taBort.textContent = 'Ta bort den här versionen'; }, 5000);
              return;
            }
            clearTimeout(taBortTimer);
            fetch(VIDEO_URL + '&atgard=radera&id=' + senaste.id, { method: 'POST', credentials: 'same-origin', headers: { 'X-Planering': '1' } }).catch(() => {});
            andra('Tog bort video v' + senaste.version + ' från "' + k.titel + '"', (d) => {
              const x = hitta(d, k.id);
              if (x) x.videor = (x.videor || []).filter((v) => v.id !== senaste.id);
            });
            fyll();
          } }, 'Ta bort den här versionen');
          delar.push(taBort);
        }
      }
      if (versioner.length > 1) {
        delar.push(h('details', { class: 'video-aldre' }, h('summary', {}, 'Tidigare versioner (' + (versioner.length - 1) + ')'),
          versioner.slice(1).map((v) => versionRad(v, false))));
      }
      sektion.replaceChildren(...delar, filval);
    }
    fyll();
    return sektion;
  }

  function ritaKalenderLankar(k) {
    const typer = DATUMTYPER.filter((t) => k[t.falt]).map((t) => [t.typ, t.namn, k[t.falt]]);
    if (!typer.length) return null;
    return h('section', { class: 'lagg-till' },
      h('h3', {}, 'Lägg till i kalender'),
      typer.map(([typ, namn, datum]) => {
        const e = handelse(k, typ);
        return h('div', { class: 'lagg-till-rad' },
          h('span', { class: 'lagg-till-namn' }, h('i', { class: 'prick prick-' + typ }), namn + ' ' + kortDatum(datum)),
          h('a', { class: 'knapp', href: outlookLank(e), target: '_blank', rel: 'noopener' }, 'Outlook'),
          h('a', { class: 'knapp', href: googleLank(e), target: '_blank', rel: 'noopener' }, 'Google'),
          h('button', { type: 'button', class: 'knapp', onclick: () => laddaNerIcs([e], filnamnFor(namn + '-' + k.titel)) }, 'Apple / .ics'));
      }));
  }

  function ritaKommentarer(k) {
    const lista = h('ul', { class: 'kommentar-lista' });
    const fyll = () => {
      const aktuellt = hitta(st.data, k.id) || k;
      const kom = aktuellt.kommentarer || [];
      lista.replaceChildren(...(kom.length ? kom.map((c) => h('li', {},
        h('p', { class: 'kommentar-av' }, h('b', {}, c.av || 'Okänd'), ' · ', tidText(c.tid)),
        h('p', { class: 'kommentar-text' }, c.text))) : [h('li', { class: 'tom' }, 'Inga kommentarer än.')]));
    };
    fyll();
    const text = h('textarea', { rows: '2', placeholder: 'Skriv en kommentar…' });
    const skicka = async () => {
      const t = text.value.trim();
      if (!t) return;
      if (!st.jag) { await valjJag(); if (!st.jag) return; }
      const c = { id: nyttId(), av: st.jag, text: t, tid: new Date().toISOString() };
      andra('Kommentar på "' + k.titel + '"', (d) => {
        const x = hitta(d, k.id);
        if (!x) return;
        x.kommentarer = x.kommentarer || [];
        if (!x.kommentarer.some((y) => y.id === c.id)) x.kommentarer.push({ ...c });
      });
      text.value = '';
      fyll();
    };
    text.addEventListener('keydown', (e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) skicka(); });
    return h('section', { class: 'kommentarer-sektion' },
      h('h3', {}, 'Kommentarer'),
      lista,
      h('div', { class: 'kommentar-ny' }, text, h('button', { type: 'button', class: 'knapp knapp-svart', onclick: skicka }, 'Skicka')));
  }

  /* ---------- vem är du? ---------- */
  function valjJag() {
    return new Promise((klar) => {
      const val = (namn) => { st.jag = namn; ls.set('jag', namn); bakgrund.remove(); rita(); klar(namn); };
      const bakgrund = h('div', { class: 'bakgrund' },
        h('div', { class: 'modal modal-liten' },
          h('h2', {}, 'Vem är du?'),
          h('p', {}, 'Ditt namn visas på kommentarer och ändringar. Du behöver bara välja en gång på den här enheten.'),
          h('div', { class: 'jag-val' },
            h('button', { class: 'knapp knapp-svart', onclick: () => val('Kalle') }, 'Kalle'),
            h('button', { class: 'knapp knapp-svart', onclick: () => val(KUND) }, KUND))));
      document.body.append(bakgrund);
    });
  }

  /* ---------- start ---------- */
  rita();
  hamta().then((j) => {
    st.data = j.data;
    st.sha = j.sha;
    rita();
    if (!st.jag) valjJag();
  }).catch(() => {
    yta.replaceChildren(h('p', { class: 'laddar' }, 'Kunde inte hämta planeringen. Ladda om sidan om en stund.'));
  });
  setInterval(synka, 45000);
  document.addEventListener('visibilitychange', synka);
  window.addEventListener('beforeunload', (e) => { if (vantande.length) { e.preventDefault(); e.returnValue = ''; } });
})();
