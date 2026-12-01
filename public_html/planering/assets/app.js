/* Planering: tavla + kalender för Reels. Kalle Levin / Dal Solutions */
(() => {
  'use strict';

  const rot = document.getElementById('app');
  if (!rot) return;
  const API = rot.dataset.api;
  const KUND = rot.dataset.kund;
  const SLUG = rot.dataset.slug;

  const STATUSAR = [
    { id: 'ide', namn: 'Idé' },
    { id: 'planerad', namn: 'Planerad' },
    { id: 'inspelad', namn: 'Inspelad' },
    { id: 'redigeras', namn: 'Redigeras' },
    { id: 'klar', namn: 'Klar att publicera' },
    { id: 'publicerad', namn: 'Publicerad' },
  ];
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
    const [, m, d] = s.split('-').map(Number);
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
    const datum = typ === 'insp' ? k.inspelning : k.publicering;
    return {
      uid: k.id + '-' + typ + '@kallelevin.se',
      titel: (typ === 'insp' ? 'Inspelning: ' : 'Publicering: ') + (k.titel || 'Utan titel') + ' (' + KUND + ')',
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
      if (k.inspelning) ut.push(handelse(k, 'insp'));
      if (k.publicering) ut.push(handelse(k, 'publ'));
    }
    return ut;
  }

  const hitta = (data, id) => data.kort.find((k) => k.id === id);
  const statusNamn = (id) => (STATUSAR.find((s) => s.id === id) || STATUSAR[0]).namn;

  /* ---------- tillstånd ---------- */
  const st = {
    data: null,
    sha: null,
    vy: 'kalender',
    manad: (() => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), 1); })(),
    jag: ls.get('jag'),
    oppet: false,
    valdDag: null,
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
  };
  const jagKnapp = h('button', { class: 'lank jag', onclick: () => valjJag() });
  const forslagBadge = h('span', { class: 'badge', hidden: true });
  const nyIdeKnapp = h('button', { class: 'knapp knapp-svart', onclick: () => oppnaNyIde() }, '+ Ny idé', forslagBadge);
  const huvud = h('header', { class: 'topp' },
    h('div', { class: 'topp-titel' },
      h('span', { class: 'overrubrik' }, 'Planering'),
      h('h1', {}, KUND)),
    h('nav', { class: 'flikar' }, vyKnappar.tavla, vyKnappar.kalender),
    h('div', { class: 'topp-hoger' },
      statusEl,
      jagKnapp,
      nyIdeKnapp),
    h('a', { class: 'lank logga-ut', href: rot.dataset.loggaUt }, 'Logga ut'));
  const yta = h('main', { class: 'yta' });
  rot.append(huvud, yta);

  function byttVy(vy) { st.vy = vy; rita(); }

  function rita() {
    vyKnappar.tavla.classList.toggle('aktiv', st.vy === 'tavla');
    vyKnappar.kalender.classList.toggle('aktiv', st.vy === 'kalender');
    jagKnapp.textContent = st.jag ? 'Du är: ' + st.jag : 'Vem är du?';
    const antalForslag = st.data && Array.isArray(st.data.forslag) ? st.data.forslag.length : 0;
    forslagBadge.hidden = !antalForslag;
    forslagBadge.textContent = antalForslag;
    nyIdeKnapp.title = antalForslag ? antalForslag + ' förslag från Claude väntar' : 'Ny idé';
    if (!st.data) { yta.replaceChildren(h('p', { class: 'laddar' }, 'Hämtar planeringen…')); return; }
    yta.replaceChildren(st.vy === 'kalender' ? ritaKalender() : ritaTavla());
  }

  /* ---------- tavla ---------- */
  function sortera(a, b) {
    const da = a.publicering || a.inspelning || '9999';
    const db = b.publicering || b.inspelning || '9999';
    return da.localeCompare(db) || (a.skapad || '').localeCompare(b.skapad || '');
  }

  const senasteDatum = (k) => [k.inspelning, k.publicering].filter(Boolean).sort().pop() || '';
  const arTidigare = (k) => ['planerad', 'inspelad'].includes(k.status) && !!senasteDatum(k) && senasteDatum(k) < idag();

  function ritaTavla() {
    const tavla = h('div', { class: 'tavla' });
    for (const s of STATUSAR) {
      const kort = st.data.kort.filter((k) => (k.status || 'ide') === s.id && !arTidigare(k)).sort(sortera);
      const lista = h('div', { class: 'kol-lista' }, kort.map((k) => ritaKortRad(k)));
      if (!kort.length) lista.append(h('p', { class: 'tom' }, s.id === 'ide' ? 'Inga idéer än. Lägg till en!' : 'Dra hit ett kort'));
      const kol = h('section', { class: 'kol kol-' + s.id },
        h('header', { class: 'kol-huvud' },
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
        if (!k || k.status === s.id) return;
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
          : h('p', { class: 'tom' }, 'Planerade och inspelade kort vars datum har passerat hamnar här.'))));
    return tavla;
  }

  function statRad(k) {
    const s = statSumma(k);
    if (!s.finns) return null;
    return h('p', { class: 'kort-stat' }, tal(s.visningar) + ' visningar · ' + tal(s.gilla) + ' gilla');
  }

  function ritaKortRad(k, visaStatus) {
    const antal = (k.kommentarer || []).length;
    const el = h('article', { class: 'kort', draggable: 'true', tabindex: '0', onclick: () => oppnaKort(k.id),
      onkeydown: (e) => { if (e.key === 'Enter') oppnaKort(k.id); } },
      h('h3', {}, k.titel || 'Utan titel'),
      (k.inspelning || k.publicering) ? h('p', { class: 'kort-datum' },
        k.inspelning ? h('span', { class: 'd-insp' }, 'Insp. ' + kortDatum(k.inspelning)) : null,
        k.publicering ? h('span', { class: 'd-publ' }, 'Publ. ' + kortDatum(k.publicering)) : null) : null,
      h('p', { class: 'kort-meta' },
        visaStatus ? h('span', { class: 'tagg tagg-status' }, statusNamn(k.status)) : null,
        k.ansvarig ? h('span', { class: 'tagg' }, k.ansvarig) : null,
        (k.kanaler || []).length ? h('span', { class: 'kanaler' }, k.kanaler.join(' · ')) : null,
        antal ? h('span', { class: 'kommentarer' }, antal + (antal === 1 ? ' kommentar' : ' kommentarer')) : null),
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
      if (k.inspelning) (handelser[k.inspelning] ||= []).push({ typ: 'insp', k });
      if (k.publicering) (handelser[k.publicering] ||= []).push({ typ: 'publ', k });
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
        onclick: (e) => { if (e.target.closest('.kal-chip')) return; st.valdDag = st.valdDag === iso ? null : iso; rita(); } },
        h('span', { class: 'kal-nr' }, d.getDate()),
        (handelser[iso] || []).map(({ typ, k }) => {
          const chip = h('button', { class: 'kal-chip chip-' + typ + ' status-' + (k.status || 'ide'), draggable: 'true', onclick: () => oppnaKort(k.id),
            title: (typ === 'insp' ? 'Inspelning: ' : 'Publicering: ') + (k.titel || '') + ' (dra till en annan dag för att flytta)' },
            h('b', {}, typ === 'insp' ? 'Insp' : 'Publ'), ' ', k.titel || 'Utan titel');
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
        const falt = typ === 'insp' ? 'inspelning' : typ === 'publ' ? 'publicering' : null;
        const k = falt && hitta(st.data, id);
        if (!k || k[falt] === iso) return;
        andra('Flyttade ' + (typ === 'insp' ? 'inspelningen' : 'publiceringen') + ' av "' + k.titel + '" till ' + kortDatum(iso), (data) => {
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
      for (const [typ, iso] of [['insp', k.inspelning], ['publ', k.publicering]]) {
        if (!iManaden(iso)) continue;
        if (st.valdDag && iso !== st.valdDag) continue;
        agendaRader.push({ typ, iso, k });
      }
    }
    agendaRader.sort((a, b) => a.iso.localeCompare(b.iso) || a.typ.localeCompare(b.typ));
    const dagText = (iso) => {
      const [y, m, dd] = iso.split('-').map(Number);
      const dt = new Date(y, m - 1, dd);
      return VECKODAGAR[(dt.getDay() + 6) % 7] + ' ' + dd + ' ' + MANADER[m - 1].slice(0, 3);
    };
    const agenda = h('section', { class: 'agenda' },
      h('div', { class: 'agenda-huvud' },
        h('h3', {}, st.valdDag ? dagText(st.valdDag) : 'Allt i ' + MANADER[man]),
        st.valdDag ? h('button', { class: 'lank', onclick: () => { st.valdDag = null; rita(); } }, 'Visa hela månaden') : null),
      agendaRader.length ? h('ul', { class: 'agenda-lista' }, agendaRader.map(({ typ, iso, k }) =>
        h('li', {}, h('button', { class: 'agenda-rad', onclick: () => oppnaKort(k.id) },
          h('span', { class: 'agenda-datum' }, dagText(iso)),
          h('span', { class: 'agenda-typ typ-' + typ }, typ === 'insp' ? 'Inspelning' : 'Publicering'),
          h('span', { class: 'agenda-titel' }, k.titel || 'Utan titel')))))
        : h('p', { class: 'tom' }, st.valdDag ? 'Inget planerat den här dagen.' : 'Inget planerat den här månaden.'));
    const odaterade = st.data.kort.filter((k) => !k.inspelning && !k.publicering && k.status !== 'publicerad');
    return h('div', { class: 'kalender' },
      h('div', { class: 'kal-huvud' },
        h('button', { class: 'knapp', onclick: () => flytta(-1), 'aria-label': 'Föregående månad' }, '‹'),
        h('h2', {}, MANADER[man][0].toUpperCase() + MANADER[man].slice(1) + ' ' + ar),
        h('button', { class: 'knapp', onclick: () => flytta(1), 'aria-label': 'Nästa månad' }, '›'),
        h('button', { class: 'lank', onclick: () => { const n = new Date(); st.manad = new Date(n.getFullYear(), n.getMonth(), 1); rita(); } }, 'Idag'),
        h('span', { class: 'kal-forklaring' }, h('i', { class: 'prick prick-insp' }), 'Inspelning', h('i', { class: 'prick prick-publ' }), 'Publicering',
          h('button', { class: 'lank kal-export', title: 'Ladda ner alla inspelningar och publiceringar som en kalenderfil',
            onclick: () => laddaNerIcs(allaHandelser(), filnamnFor(KUND + '-planering')) }, 'Alla till kalender (.ics)'))),
      rutnat,
      agenda,
      odaterade.length ? h('div', { class: 'odaterade' },
        h('h3', {}, 'Utan datum (' + odaterade.length + ')'),
        h('div', { class: 'odaterade-lista' }, odaterade.map((k) =>
          h('button', { class: 'kal-chip', onclick: () => oppnaKort(k.id) }, k.titel || 'Utan titel')))) : null);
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

    const taBort = (d, fid) => { d.forslag = (d.forslag || []).filter((x) => x.id !== fid); };
    function ritaForslag(fs) {
      const beskr = String(fs.beskrivning || '').replace(/^Förslag från Claude[^\n]*\n+/, '');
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
              if (x && !hitta(d, x.id)) d.kort.push({ ...x, status: 'ide', kommentarer: x.kommentarer || [], andrad: nu });
            });
            fyll();
          } }, 'Lägg till som idé')));
    }
    function fyll() {
      const f = st.data.forslag || [];
      rubrik.textContent = 'Förslag från Claude (' + f.length + ')';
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
        h('p', { class: 'forslag-intro' }, 'Trender och idéer som Claude har hittat. Lägg till det ni gillar, så hamnar det i kolumnen Idé. Nya förslag kommer varje måndag.'),
        lista));
    const bakgrund = h('div', { class: 'bakgrund', onmousedown: (e) => { if (e.target === bakgrund) stangModal(bakgrund); } }, modal);
    bakgrund._esc = (e) => { if (e.key === 'Escape') stangModal(bakgrund); };
    document.addEventListener('keydown', bakgrund._esc);
    document.body.append(bakgrund);
  }

  function oppnaKort(id) {
    const befintligt = id ? hitta(st.data, id) : null;
    if (id && !befintligt) return;
    const k = befintligt || { status: 'ide', kanaler: ['Instagram', 'Facebook'], ansvarig: '' };
    st.oppet = true;

    const f = {
      titel: h('input', { type: 'text', value: k.titel || '', placeholder: 'T.ex. Veckans erbjudande med frukt', required: true, maxlength: '140' }),
      beskrivning: h('textarea', { rows: '5', placeholder: 'Idé, manus, vad som ska filmas, vem som är med…' }),
      status: h('select', {}, STATUSAR.map((s) => h('option', { value: s.id, selected: (k.status || 'ide') === s.id }, s.namn))),
      inspelning: h('input', { type: 'date', value: k.inspelning || '' }),
      publicering: h('input', { type: 'date', value: k.publicering || '' }),
      ansvarig: h('select', {}, h('option', { value: '' }, 'Ingen vald'),
        ANSVARIGA.map((a) => h('option', { value: a, selected: k.ansvarig === a }, a))),
    };
    f.beskrivning.value = k.beskrivning || '';
    const kanalRutor = KANALER.map((kn) => {
      const cb = h('input', { type: 'checkbox', value: kn, checked: (k.kanaler || []).includes(kn) });
      return { kn, cb, el: h('label', { class: 'check' }, cb, kn) };
    });

    const falt = (etikett, el) => h('label', { class: 'falt' }, h('span', {}, etikett), el);

    // Publicerat inlägg: länk och statistik per plattform
    const statFalt = {};
    const lankFalt = {};
    const statBlock = PLATTFORMAR.map((pl) => {
      const tidigare = (k.statistik || {})[pl.id] || {};
      lankFalt[pl.id] = h('input', { type: 'url', value: (k.inlagg || {})[pl.id] || '', placeholder: 'Länk till inlägget på ' + pl.namn });
      statFalt[pl.id] = {};
      const rutor = pl.matt.map(([nyckel, namn]) => {
        const el = h('input', { type: 'number', min: '0', inputmode: 'numeric', value: tidigare[nyckel] ?? '' });
        statFalt[pl.id][nyckel] = el;
        return h('label', { class: 'stat-falt' }, h('span', {}, namn), el);
      });
      return h('div', { class: 'plattform' },
        h('h4', {}, pl.namn,
          tidigare.uppdaterad ? h('span', { class: 'stat-kalla' }, (tidigare.kalla === 'automatisk' ? 'Hämtad ' : 'Ifylld ') + kortDatum(tidigare.uppdaterad)) : null),
        lankFalt[pl.id],
        h('div', { class: 'stat-rutor' }, rutor));
    });
    const harPublicerat = () => f.status.value === 'publicerad' || Object.keys(k.inlagg || {}).length || Object.keys(k.statistik || {}).length;
    const publiceratSektion = h('section', { class: 'publicerat' },
      h('h3', {}, 'Publicerat inlägg'),
      h('p', { class: 'publicerat-intro' }, 'Klistra in länkarna. Siffrorna hämtas automatiskt varje vecka när kontona är kopplade, men kan också fyllas i för hand.'),
      statBlock);
    const visaPublicerat = () => { publiceratSektion.hidden = !harPublicerat(); };
    f.status.addEventListener('change', visaPublicerat);
    visaPublicerat();

    function lasVarden() {
      const inlagg = {};
      const statistik = {};
      for (const pl of PLATTFORMAR) {
        const url = lankFalt[pl.id].value.trim();
        if (url) inlagg[pl.id] = url;
        const tal = {};
        for (const [nyckel] of pl.matt) {
          const v = statFalt[pl.id][nyckel].value;
          if (v !== '' && !Number.isNaN(Number(v))) tal[nyckel] = Math.max(0, Math.round(Number(v)));
        }
        if (!Object.keys(tal).length) continue;
        const tidigare = (k.statistik || {})[pl.id] || {};
        const tidigareTal = {};
        for (const [nyckel] of pl.matt) if (tidigare[nyckel] != null) tidigareTal[nyckel] = tidigare[nyckel];
        statistik[pl.id] = JSON.stringify(tal) === JSON.stringify(tidigareTal)
          ? { ...tidigare }
          : { ...tal, uppdaterad: idag(), kalla: 'manuell' };
      }
      return {
        titel: f.titel.value.trim(),
        beskrivning: f.beskrivning.value.trim(),
        status: f.status.value,
        inspelning: f.inspelning.value,
        publicering: f.publicering.value,
        ansvarig: f.ansvarig.value,
        kanaler: kanalRutor.filter((r) => r.cb.checked).map((r) => r.kn),
        inlagg,
        statistik,
      };
    }
    const tomtVarde = (v) => (Array.isArray(v) ? [] : v && typeof v === 'object' ? {} : '');
    const startVarden = JSON.stringify(lasVarden());
    const forsokStang = () => {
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
            : Object.keys(andringar).every((n) => n === 'inlagg' || n === 'statistik')
              ? 'Uppdaterade statistik för "' + varden.titel + '"'
              : 'Ändrade "' + varden.titel + '"';
          andra(text, (d) => { const x = hitta(d, id); if (x) Object.assign(x, structuredClone(andringar), { andrad: nu }); });
        }
      }
      stangModal(bakgrund);
    } },
      h('div', { class: 'modal-huvud' },
        h('h2', {}, befintligt ? 'Redigera' : 'Ny idé'),
        h('button', { type: 'button', class: 'stang', 'aria-label': 'Stäng', onclick: forsokStang }, '×')),
      falt('Titel', f.titel),
      falt('Idé och beskrivning', f.beskrivning),
      h('div', { class: 'falt-rad' }, falt('Status', f.status), falt('Ansvarig', f.ansvarig)),
      h('div', { class: 'falt-rad' }, falt('Inspelning', f.inspelning), falt('Publicering', f.publicering)),
      h('div', { class: 'falt' }, h('span', {}, 'Kanaler'), h('div', { class: 'checkar' }, kanalRutor.map((r) => r.el))),
      publiceratSektion,
      h('div', { class: 'modal-knappar' },
        h('span', { class: 'flex' }),
        h('button', { type: 'button', class: 'knapp', onclick: forsokStang }, 'Avbryt'),
        h('button', { type: 'submit', class: 'knapp knapp-svart' }, befintligt ? 'Spara' : 'Lägg till')));

    const modal = h('div', { class: 'modal', role: 'dialog', 'aria-modal': 'true' }, form);
    const kalLankar = befintligt ? ritaKalenderLankar(befintligt) : null;
    if (kalLankar) modal.append(kalLankar);
    if (befintligt) modal.append(ritaKommentarer(befintligt));
    if (befintligt && (befintligt.skapad || befintligt.andrad)) {
      modal.append(h('p', { class: 'modal-fot' },
        befintligt.skapad ? 'Skapad ' + tidText(befintligt.skapad) + (befintligt.skapadAv ? ' av ' + befintligt.skapadAv : '') : '',
        befintligt.andrad && befintligt.andrad !== befintligt.skapad ? ' · Ändrad ' + tidText(befintligt.andrad) : ''));
    }
    if (taBortKnapp) modal.append(h('div', { class: 'ta-bort-sektion' }, taBortKnapp));
    const bakgrund = h('div', { class: 'bakgrund', onmousedown: (e) => { if (e.target === bakgrund) forsokStang(); } }, modal);
    bakgrund._esc = (e) => { if (e.key === 'Escape') forsokStang(); };
    document.addEventListener('keydown', bakgrund._esc);
    document.body.append(bakgrund);
    if (!befintligt) f.titel.focus();
  }

  function ritaKalenderLankar(k) {
    const typer = [['insp', 'Inspelning', k.inspelning], ['publ', 'Publicering', k.publicering]].filter((t) => t[2]);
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
          h('p', {}, 'Används för kommentarer och i historiken. Sparas bara i den här webbläsaren.'),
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
