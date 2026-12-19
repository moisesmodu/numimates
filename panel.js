/* ===== Panell del docent · Numi Mates =====
   Una sola pàgina amb rutes al hash (#/resum, #/alumnes/<codi>, #/grups, #/informes/<pestanya>…).
   El docent veu els seus grups; el coordinador, tot el centre; l'administrador, tot i la gestió. */
const $ = (s, el = document) => el.querySelector(s), $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
// valor dins d'un onclick="…": literal JS (JSON) i després escapat per a l'atribut
const js = v => esc(JSON.stringify(v));
const store = { get: (k, d) => { try { return localStorage.getItem(k) ?? d; } catch (e) { return d; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch (e) { } } };
let LANG = store.get('numi-profe-lang', 'ca');
const L = (ca, es) => LANG === 'es' ? es : ca;
const tx = s => { const p = String(s || '').split('|'); return LANG === 'es' ? (p[1] || p[0]) : p[0]; };
const ico = (n, c = '') => `<svg class="i ${c}" aria-hidden="true"><use href="#i-${n}"/></svg>`;
const root = $('#root');

/* ---------- sessió ---------- */
// la sessió és sempre un testimoni signat (també la de l'administrador): la contrasenya no es guarda enlloc
const dtok = () => sessionStorage.getItem('dt'), wasAdmin = () => sessionStorage.getItem('adm') === '1';
const AUTH = () => dtok() ? { 'x-docent': dtok() } : null;
let D = null, ROWS = [], ADMIN = false, ME = null, GRUPS = [], G = store.get('numi-profe-g', '');
async function load() {
  const h = AUTH(); if (!h) return login();
  const r = await fetch('/api/profe', { headers: h }).catch(() => null);
  if (!r) return banner(L("No s'ha pogut carregar. Comprova la connexió.", 'No se ha podido cargar. Comprueba la conexión.'));
  if (r.status === 401 || r.status === 403) { const adm = wasAdmin(); sessionStorage.clear(); return login(L('La sessió ha caducat. Torna a entrar.', 'La sesión ha caducado. Vuelve a entrar.'), adm); }
  if (r.status !== 200) return banner(L("El servidor no respon ara mateix. Torna-ho a provar d'aquí a un moment.", 'El servidor no responde ahora mismo. Vuelve a intentarlo en un momento.'));
  D = await r.json(); ADMIN = !!D.admin; ME = D.me || null; GRUPS = D.grups || [];
  // el material de Numi Tech (guies i solucionari) només arriba amb sessió; la presentació i les fitxes s'obren en una altra pestanya
  try { localStorage.setItem('numi-dt', dtok()); } catch (e) { }
  if (typeof TGUIDE === 'undefined' && typeof TGUARD !== 'undefined') { if (await TGUARD.load(['c1', 'c2', 'c3', 'c4', 'c5', 'c6', 'c7'])) await TGUARD.load(['c8', 'c9']); }   // c8 (Tech IA) és opcional: si encara no hi és, la resta funciona
  if (G && G !== 'online' && !GRUPS.some(g => String(g.id) === G)) G = '';
  if (G === 'online' && !D.admin) G = '';
  ROWS = (D.rows || []).map(enrich);
  route.last = null; route();
}
async function act(action, extra = {}) {
  const r = await fetch('/api/profe', { method: 'POST', headers: { ...AUTH(), 'content-type': 'application/json' }, body: JSON.stringify({ action, ...extra }) });
  return r.json().catch(() => ({ error: 'xarxa' }));
}

/* ---------- dades de cada alumne ---------- */
const DAY = 864e5, iso = d => { const x = new Date(d); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`; };
const TODAY = iso(Date.now()), dayN = n => iso(Date.now() - n * DAY);
const daysAgo = d => d ? Math.round((new Date(TODAY + 'T12:00') - new Date(String(d).slice(0, 10) + 'T12:00')) / DAY) : null;
const ago = d => { const n = daysAgo(d); return n == null ? L('mai', 'nunca') : n <= 0 ? L('avui', 'hoy') : n === 1 ? L('ahir', 'ayer') : L(`fa ${n} dies`, `hace ${n} días`); };
const MES = { ca: ['gen.', 'febr.', 'març', 'abr.', 'maig', 'juny', 'jul.', 'ag.', 'set.', 'oct.', 'nov.', 'des.'], es: ['ene.', 'feb.', 'mar.', 'abr.', 'may.', 'jun.', 'jul.', 'ago.', 'sept.', 'oct.', 'nov.', 'dic.'] };
const fdate = d => { if (!d) return '—'; const x = new Date(String(d).slice(0, 10) + 'T12:00'); return `${x.getDate()} ${MES[LANG][x.getMonth()]}`; };
const CURS = ['1r primària|1.º primaria', '2n primària|2.º primaria', '3r primària|3.º primaria', '4t primària|4.º primaria', '5è primària|5.º primaria', '6è primària|6.º primaria', '1r ESO|1.º ESO', '2n ESO|2.º ESO', '3r ESO|3.º ESO', '4t ESO|4.º ESO'];
const curs = i => i == null ? '—' : tx(CURS[i] || '');
const SENT = { num: ['Numèric|Numérico', 'Sentit numèric|Sentido numérico'], mes: ['Mesura|Medida', 'Sentit de la mesura|Sentido de la medida'], esp: ['Espacial|Espacial', 'Sentit espacial|Sentido espacial'], alg: ['Algebraic|Algebraico', 'Sentit algebraic i pensament computacional|Sentido algebraico y pensamiento computacional'], est: ['Estocàstic|Estocástico', 'Sentit estocàstic|Sentido estocástico'] };
// mateix mapa habilitat → sentit que l'app (ex3.js, skillSent): si canvia allà, cal canviar-lo aquí
function skillSent(sk) {
  const n = sk.split(':')[0];
  if (/^v\.(balance|pattern|maze)$/.test(n)) return 'alg';
  if (n === 'v.frac') return 'num';
  if (/^v\./.test(n)) return 'esp';
  if (/^(me\.clock|me\.units|me\.money|me\.perim|g\.clock|g\.coins|g\.ruler|geo\.area|me\.cal|me\.time|me\.smd)$/.test(n)) return 'mes';
  if (/^(me\.shape|g\.shape|geo\.angle|vol|e\.|geo\.pyth|geo\.thales|trig|geo\.tri|geo\.quad|geo\.lines|geo\.poly)/.test(n)) return 'esp';
  if (/^(geo\.circle|geo\.vol2)$/.test(n)) return 'mes';
  if (/^(l\.|g\.seq|pc\.|g\.repeat|alg\.|fn\.|seq\.)/.test(n)) return 'alg';
  if (/^(stat|at\.|prob2)/.test(n)) return 'est';
  return 'num';
}
const band = (pct, n) => n == null || n < 20 || pct == null ? 'none' : pct >= 80 ? 'good' : pct >= 60 ? 'warn' : 'crit';
const BAND = { good: 'Domina|Domina', warn: 'En procés|En proceso', crit: 'Cal reforçar|Hay que reforzar', none: 'Poques dades|Pocos datos' };
const CURS_S = ['1r|1.º', '2n|2.º', '3r|3.º', '4t|4.º', '5è|5.º', '6è|6.º', '1r ESO|1.º ESO', '2n ESO|2.º ESO', '3r ESO|3.º ESO', '4t ESO|4.º ESO'];
// uid = "c4-3" → curs 4 (4t), unitat 3; amb withCourse davant hi posa el curs (per quan hi ha més d'un nivell)
const unitName = (uid, withCourse) => { const t = (typeof UNIT_T !== 'undefined' ? UNIT_T : {})[uid], [c, n] = uid.replace(/^c/, '').split('-'); const pre = withCourse && CURS_S[c - 1] ? tx(CURS_S[c - 1]) + ' · ' : ''; return t ? `${pre}U${n} · ${tx(t)}` : uid; };
const mixed = R => new Set(R.flatMap(r => r.exams.map(x => x.uid.split('-')[0]))).size > 1;
const to12 = p => Math.round((p || 0) * 12 / 100);
// Tot el que ve de l'estat de l'alumne (JSON escrit per l'app) es normalitza aquí: números com a números,
// dates com a dates i unitats amb el format c4-3. Així cap valor estrany pot acabar pintat com a HTML.
const nn = v => (v === '' || v == null || !Number.isFinite(+v)) ? null : +v, n0 = v => nn(v) ?? 0;
const isO = v => v && typeof v === 'object' && !Array.isArray(v), arr = v => Array.isArray(v) ? v : [];
const dstr = v => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}/.test(v)) ? v.slice(0, 10) : null;
function norm(r) {
  const o = { ...r };
  ['course', 'xp', 'streak', 'best', 'lessons', 'answers', 'correct', 'grup_id'].forEach(k => o[k] = nn(r[k]));
  ['xp', 'streak', 'best', 'lessons', 'answers', 'correct'].forEach(k => o[k] ??= 0);
  o.code = String(r.code || '').replace(/[^A-Z0-9-]/g, '');
  o.days = arr(r.days).map(dstr).filter(Boolean);
  o.sk = isO(r.sk) ? Object.fromEntries(Object.entries(r.sk).filter(([, v]) => Array.isArray(v)).map(([k, v]) => [k, [n0(v[0]), n0(v[1])]])) : {};
  o.tests = arr(r.tests).filter(t => isO(t) && nn(t.pct) != null).map(t => ({ date: dstr(t.date) || '', pct: Math.round(+t.pct), ok: n0(t.ok), n: n0(t.n), course: nn(t.course), kind: t.kind === 'evo' ? 'evo' : 'inicial' }));
  o.exams = isO(r.exams) ? Object.fromEntries(Object.entries(r.exams).filter(([k, x]) => /^c\d{1,2}-\d{1,2}$/.test(k) && isO(x)).map(([k, x]) => [k, { best: n0(x.best), last: n0(x.last), tries: n0(x.tries), d: dstr(x.d) || '' }])) : {};
  o.school = isO(r.school) && nn(r.school.ui) != null ? { ui: +r.school.ui, course: nn(r.school.course) } : null;
  o.week = isO(r.week) ? { xp: n0(r.week.xp) } : null;
  o.album_n = n0(r.album_n);
  // alta: data de registre; online = s'ha registrat sol a l'app i no és a cap grup (sense classe ni docent)
  o.alta = dstr(typeof r.created_at === 'string' ? r.created_at : r.created_at ? new Date(r.created_at).toISOString() : '') || '';
  o.alta_docent = isO(r.survey) && r.survey.curs === 'alta del docent';
  o.pla = ['free', 'premium', 'escola'].includes(r.pla) ? r.pla : 'free';
  o.pla_fins = dstr(r.pla_fins);
  o.crowns = arr(r.crowns);
  o.bwins = n0(r.bwins);
  o.reco = isO(r.reco) ? { items: arr(r.reco.items) } : null;
  o.survey = isO(r.survey) ? { result: typeof r.survey.result === 'string' ? r.survey.result.slice(0, 60) : null, feel: typeof r.survey.feel === 'string' ? r.survey.feel : null } : {};
  o.unlock_all = r.unlock_all === true;
  o.variant = ['mates', 'pro', 'ment', 'tech'].includes(r.variant) ? r.variant : null;
  o.apps = arr(r.apps).filter(a => ['mates', 'pro', 'ment', 'tech'].includes(a));
  // tasques: el progrés que desa l'app (P.deures[id] = { k, n, d }) i les estrelles de cada unitat (per al mapa de progrés)
  o.deures = isO(r.deures) ? Object.fromEntries(Object.entries(r.deures).filter(([k, v]) => /^\d+$/.test(k) && isO(v)).map(([k, v]) => [k, { k: n0(v.k), n: n0(v.n), d: dstr(v.d) }])) : {};
  o.miss = arr(r.miss).filter(isO).map(x => ({ sk: String(x.sk || '').slice(0, 40), q: String(x.q || '').slice(0, 110), a: String(x.a || '').slice(0, 40), c: String(x.c || '').slice(0, 40), d: dstr(x.d) || '' })).filter(x => x.sk && x.q);
  o.prog = isO(r.prog) ? Object.fromEntries(Object.entries(r.prog).filter(([k, v]) => /^c\d{1,2}-\d{1,2}$/.test(k) && isO(v) && Array.isArray(v.stars)).map(([k, v]) => [k, v.stars.slice(0, 60).map(n0)])) : {};
  // Numi Tech: sessions (fetes, a mitges, dia, minuts, com li ha anat), insígnies i projectes
  const tt = isO(r.tech) ? r.tech : {};
  o.tech = { c: typeof tt.c === 'string' ? tt.c.replace(/[^a-z]/g, '') : null,
    s: isO(tt.s) ? Object.fromEntries(Object.entries(tt.s).filter(([k, v]) => /^[a-z]\d{1,2}-\d{1,2}$/.test(k) && isO(v)).map(([k, v]) => [k, { done: !!v.done, i: n0(v.i), d: dstr(v.d) || '', n: n0(v.n), f: nn(v.f), ms: n0(v.ms) }])) : {},
    badges: isO(tt.badges) ? Object.fromEntries(Object.entries(tt.badges).filter(([k]) => /^[a-z0-9]{1,12}$/.test(k)).map(([k, v]) => [k, dstr(v) || ''])) : {} };
  o.tech_port = arr(r.tech_port).filter(isO).map(x => ({ t: typeof x.t === 'string' ? x.t : '', d: dstr(x.d) || '', sid: typeof x.sid === 'string' ? x.sid : '', k: ['stage', 'robo', 'model', 'ia'].includes(x.k) ? x.k : 'bit', lab: x.lab === 1 || (typeof x.sid === 'string' && x.sid.startsWith('lab:')) })).slice(-60);
  const mm = isO(r.ment) ? r.ment : {};
  o.ment = { days: isO(mm.days) ? Object.keys(mm.days).filter(dstr).length : 0, tests: arr(mm.tests).filter(isO).map(t => ({ d: dstr(t.d) || '', age: nn(t.age) })).filter(t => t.age != null).slice(-12), lvl: isO(mm.lvl) ? mm.lvl : {} };
  return o;
}
function enrich(r) {
  r = norm(r);
  const days = new Set(r.days);
  const d14 = Array.from({ length: 14 }, (_, i) => days.has(dayN(13 - i)));
  const act = n => { let c = 0; for (let i = 0; i < n; i++) if (days.has(dayN(i))) c++; return c; };
  const sent = {}; Object.keys(SENT).forEach(k => sent[k] = { c: 0, t: 0 });
  Object.entries(r.sk || {}).forEach(([k, v]) => { if (['sprint', 'flash', 'chain'].includes(k) || !Array.isArray(v)) return; const s = sent[skillSent(k)]; s.c += v[0] || 0; s.t += v[1] || 0; });
  Object.values(sent).forEach(s => s.pct = s.t ? Math.round(100 * s.c / s.t) : null);
  const tests = (r.tests || []).slice().sort((a, b) => String(a.date).localeCompare(String(b.date)));
  // l'evolució només es compara amb la prova anterior del mateix nivell
  const lt = tests[tests.length - 1], pt = lt ? tests.slice(0, -1).reverse().find(t => t.course === lt.course) : null, evoD = lt && pt ? lt.pct - pt.pct : null;
  const exams = Object.entries(r.exams || {}).map(([uid, x]) => ({ uid, ...x })).sort((a, b) => String(b.d || '').localeCompare(String(a.d || '')));
  const acc = r.answers ? Math.round(100 * r.correct / r.answers) : null;
  const reasons = [], add = (sev, txt) => reasons.push({ sev, txt });
  const idle = daysAgo(r.last_day);
  const tStarted = Object.keys(r.tech.s).length > 0;
  if (!r.lessons && !tStarted && !r.days.length && daysAgo(r.created_at) > 3) add('crit', L("No ha entrat mai", 'No ha entrado nunca'));
  else if (idle != null && idle > 14) add('crit', L(`Sense activitat fa ${idle} dies`, `Sin actividad hace ${idle} días`));
  // porta encallada: 2 intents o més sense aprovar, i l'últim fa menys de 30 dies
  const stuck = exams.find(x => (x.tries || 0) >= 2 && (x.best || 0) < 75 && x.d && daysAgo(x.d) <= 30);
  if (stuck) add('crit', L(`No supera la porta (U${stuck.uid.split('-')[1]}, ${stuck.tries} intents)`, `No supera la puerta (U${stuck.uid.split('-')[1]}, ${stuck.tries} intentos)`));
  if (idle != null && idle >= 8 && idle <= 14) add('warn', L(`Sense activitat fa ${idle} dies`, `Sin actividad hace ${idle} días`));
  if (r.answers >= 40 && acc < 60) add('warn', L(`Precisió baixa (${acc} %)`, `Precisión baja (${acc} %)`));
  if (evoD != null && evoD <= -10) add('warn', L(`Baixa a la prova d'evolució (${evoD})`, `Baja en la prueba de evolución (${evoD})`));
  const weak = Object.entries(sent).filter(([, s]) => s.t >= 20 && s.pct < 60).sort((a, b) => a[1].pct - b[1].pct)[0];
  if (weak) add('warn', L('Cal reforçar: ', 'Hay que reforzar: ') + tx(SENT[weak[0]][0]));
  // els alumnes online (sense grup) no tenen cap docent que els hagi de seguir: no entren a «Necessiten atenció»
  const online = !r.grup_id, sev = online ? 0 : reasons.some(x => x.sev === 'crit') ? 2 : reasons.length ? 1 : 0;
  const premium = r.pla === 'premium' && (!r.pla_fins || r.pla_fins >= TODAY), newd = daysAgo(r.alta);
  const tr = r.variant === 'tech' || tStarted ? techRow(r) : null;
  return { ...r, online, premium, newd, d14, act7: act(7), actPrev7: act(14) - act(7), act14: act(14), act30: act(30), sent, tests, lt, evoD, exams, acc, reasons, sev, idle, tr, started: !!r.lessons || tStarted };
}
// G: '' = tots · 'online' = registrats sols a l'app, sense grup (només l'admin en té) · id d'un grup
const scope = () => G === 'online' ? ROWS.filter(r => !r.grup_id) : G ? ROWS.filter(r => String(r.grup_id) === G) : ROWS;
const gName = id => (GRUPS.find(g => g.id === id) || {}).nom || '';
const scopeName = () => G === 'online' ? L('Alumnes online (sense grup)', 'Alumnos online (sin grupo)') : G ? gName(+G) : '';
const INIT_BG = ['#EDE3F4', '#E3EEF7', '#E6F2EA', '#F7EEDC', '#F6E4E8', '#E9E6EE'];
// l'avatar és el company que l'alumne ha triat a l'app (amb l'accessori que porta); si no en té, les inicials
const CHARS = ['numi', 'guida', 'vuit', 'tuga', 'flama', 'estel', 'cavaller'], CH_ACC = ['llacet', 'gorra', 'ulleres', 'barret', 'corona', 'medalla', 'auriculars', 'coronafoc'];
const charImg = r => { const c = String(r.companion || ''); if (!CHARS.includes(c)) return ''; const a = isO(r.acc) ? [r.acc.head, r.acc.eyes, r.acc.neck].find(k => CH_ACC.includes(k)) : null; return `img/chars/${c}${a ? '-' + a : ''}.webp`; };
const avatar = (r, cls = '') => { const im = charImg(r); if (im) return `<span class="av ch ${cls}"><img src="${im}" alt="" loading="lazy" decoding="async"></span>`; const p = String(r.name || '?').trim().split(/\s+/).filter(w => /^\p{L}/u.test(w)); const ini = ((p[0] || '?')[0] + (p[1] ? p[1][0] : '')).toUpperCase(); let h = 0; for (const c of String(r.code)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return `<span class="av ${cls}" style="background:${INIT_BG[h % 6]}">${esc(ini)}</span>`; };

/* ---------- entrada ---------- */
function login(err = '', admin = location.hash === '#admin') {
  document.title = 'Numi Mates · ' + L('Panell docent', 'Panel docente');
  root.innerHTML = `<div class="login-wrap"><div><form class="login-card" id="lf" novalidate>
      <img src="img/brand/logo-horitzontal.svg" alt="Numi Mates">
      <div><h1>${admin ? L('Administració', 'Administración') : L('Accedeix al panell docent', 'Accede al panel docente')}</h1><p class="t2">Numi Mates ${L('per a escoles', 'para escuelas')}</p></div>
      ${admin ? '' : `<label class="field"><span>${L('Correu electrònic o usuari', 'Correo electrónico o usuario')}</span><input id="lu" autocomplete="username" autocapitalize="off"></label>`}
      <label class="field"><span>${L('Contrasenya', 'Contraseña')}</span><div class="pw"><input id="lp" type="password" autocomplete="current-password"><button type="button" class="ib sm" aria-label="${L('Mostra la contrasenya', 'Mostrar la contraseña')}" onclick="const i=$('#lp');i.type=i.type==='password'?'text':'password'">${ico('eye')}</button></div></label>
      <div class="err-msg" id="le">${esc(err)}</div>
      <button class="btn primary lg full" id="lb">${L('Entra', 'Entra')}</button>
      <div class="login-foot"><span>${admin ? '' : L('Has oblidat la contrasenya? Demana-la a la coordinació del centre.', '¿Has olvidado la contraseña? Pídela a la coordinación del centro.')} <a href="https://numimates.com/privacitat?l=${LANG}" target="_blank" rel="noopener">${L('Privadesa', 'Privacidad')}</a></span>
        <span class="seg"><button type="button" class="${LANG === 'ca' ? 'on' : ''}" onclick="setLang('ca',true)">CA</button><button type="button" class="${LANG === 'es' ? 'on' : ''}" onclick="setLang('es',true)">ES</button></span></div>
    </form></div>
    <div class="login-side"><img src="img/brand/logo-blanc.svg" alt="" style="height:26px;width:auto;align-self:flex-start"><h2>${L('Veu qui avança i qui necessita un cop de mà.', 'Ve quién avanza y quién necesita una ayuda.')}</h2><p>${L('El progrés de cada alumne, els sentits del currículum i els resultats de la porta del Cavaller, a punt per a les tutories.', 'El progreso de cada alumno, los sentidos del currículo y los resultados de la puerta del Caballero, listos para las tutorías.')}</p>
      <div class="mini" aria-hidden="true"><b>${L('Sentits del currículum · exemple', 'Sentidos del currículo · ejemplo')}</b>${[['num', 84], ['mes', 71], ['esp', 78], ['alg', 66], ['est', 88]].map(([k, v]) => `<div><span>${tx(SENT[k][0])}</span><i><s style="width:${v}%"></s></i><span>${v} %</span></div>`).join('')}</div></div></div>`;
  ($('#lu') || $('#lp')).focus();
  $('#lf').onsubmit = async e => {
    e.preventDefault(); const b = $('#lb'); b.disabled = true; b.textContent = '…'; sessionStorage.clear();
    const data = admin ? { action: 'admin', password: $('#lp').value } : { action: 'login', email: $('#lu').value, password: $('#lp').value };
    const x = await fetch('/api/docent', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(data) }).catch(() => null);
    const r = x ? await x.json().catch(() => ({})) : {};
    if (!r.token) {
      b.disabled = false; b.textContent = L('Entra', 'Entra');
      $('#le').textContent = !x ? L("No hi ha connexió. Torna-ho a provar.", 'No hay conexión. Vuelve a intentarlo.')
        : x.status === 429 ? L('Massa intents seguits. Espera uns minuts i torna-ho a provar.', 'Demasiados intentos seguidos. Espera unos minutos y vuelve a intentarlo.')
        : admin ? L('Contrasenya incorrecta.', 'Contraseña incorrecta.') : L('Correu, usuari o contrasenya incorrectes.', 'Correo, usuario o contraseña incorrectos.');
      return;
    }
    sessionStorage.setItem('dt', r.token); if (admin) { sessionStorage.setItem('adm', '1'); if (location.hash === '#admin') history.replaceState(null, '', '#/resum'); }
    load();
  };
}
function logout() { sessionStorage.clear(); try { localStorage.removeItem('numi-dt'); } catch (e) { } D = null; ROWS = []; GRUPS = []; ME = null; ADMIN = false; closeDrawer(true); $$('.modal-s,.proj').forEach(x => x.remove()); clearInterval(PROJ_T); history.replaceState(null, '', location.pathname); login(); }
function setLang(l, onLogin) { LANG = l; store.set('numi-profe-lang', l); document.documentElement.lang = l; if (onLogin && !D) return login(); ROWS = (D?.rows || []).map(enrich); route.last = null; route(); }

/* ---------- carcassa ---------- */
const NAV = () => [['resum', 'layout-dashboard', L('Resum', 'Resumen')], ['material', 'graduation-cap', L('Material Tech', 'Material Tech')], ['alumnes', 'users', L('Alumnes', 'Alumnos'), scope().length], ['tasques', 'clipboard-check', L('Tasques', 'Tareas'), TASQ().filter(t => taskOpenNow(t)).length], ['directe', 'activity', L('Classe en directe', 'Clase en directo')], ['mapa', 'grid-3x3', L('Mapa de progrés', 'Mapa de progreso')], ['errors', 'triangle-alert', L('Errors freqüents', 'Errores frecuentes')], ['reforc', 'users', L('Grups de reforç', 'Grupos de refuerzo')], ['avaluacio', 'clipboard-check', L('Avaluació', 'Evaluación')],
  ...(ADMIN || (ME && ME.rol === 'admin_centre') ? [['escola', 'building-2', L("Panell d'escola", 'Panel de escuela')]] : []),
  ...(ADMIN ? [['online', 'globe', L('Alumnes online', 'Alumnos online'), ROWS.filter(r => r.online && r.newd != null && r.newd <= 7).length, true]] : []), ['grups', 'school', L('Grups', 'Grupos')], ['batalles', 'swords', L('Batalles', 'Batallas')], ['informes', 'chart-column', L('Informes', 'Informes')]];
const ADMIN_NAV = () => { const seen = +store.get('numi-profe-sol', 0), nou = (D.contacts || []).filter(c => new Date(c.created_at).getTime() > seen).length; return [['ia', 'sparkles', L('Assistent IA', 'Asistente IA')], ['usuaris', 'crown', L('Usuaris i Premium', 'Usuarios y Premium')], ['centres', 'building-2', L('Centres', 'Centros')], ['docents', 'graduation-cap', L('Docents', 'Docentes')], ['totsgrups', 'layout-grid', L('Tots els grups', 'Todos los grupos')], ['sollicituds', 'inbox', L('Sol·licituds', 'Solicitudes'), nou, true], ['activitat', 'activity', L('Activitat', 'Actividad')], ['correus', 'mail', L('Correus', 'Correos')]]; };
// el menú per seccions: què faig avui a classe, a qui, com van i amb quin material (abans era una llista de 17 enllaços)
function navSections() {
  const by = Object.fromEntries(NAV().map(n => [n[0], n])), pick = ks => ks.map(k => by[k]).filter(Boolean);
  return [['', pick(['resum'])],
    [L('A classe', 'En clase'), pick(['directe', 'tasques', 'batalles'])],
    [L('Alumnes i grups', 'Alumnos y grupos'), pick(['alumnes', 'grups', 'online'])],
    [L('Seguiment', 'Seguimiento'), pick(['mapa', 'errors', 'reforc', 'avaluacio', 'informes', 'escola'])],
    [L('Material', 'Material'), [...pick(['material']), ['guia', 'circle-help', L("Com funciona l'app", 'Cómo funciona la app')]]]].filter(([, it]) => it.length);
}
function shell(view, title, body, { acts = '', fluid = false, switcher = true } = {}) {
  const cur = view === 'alumnes' && G === 'online' ? 'online' : view;
  const na = ([k, ic, t, n, isNew]) => `<a href="#/${k}" class="${cur === k ? 'on' : ''}" ${k === 'alumnes' ? `onclick="if(G==='online')setG('')"` : ''} title="${esc(t)}${isNew && n ? ' · ' + L(`${n} nous aquesta setmana`, `${n} nuevos esta semana`) : ''}">${ico(ic, 'i20')}<span>${esc(t)}</span>${n ? `<i class="badge ${isNew ? 'new' : ''}">${n}</i>` : ''}</a>`;
  const who = ADMIN ? { nom: ME?.nom || L('Administració', 'Administración'), rol: 'Numi Mates · Pro · Ment · Tech' } : { nom: ME.nom, rol: ME.rol === 'admin_centre' ? L('Coordinació de centre', 'Coordinación de centro') : L('Docent', 'Docente') };
  root.innerHTML = `<div class="app" id="app"><aside class="side">
      <div class="brand"><img src="img/brand/icona.svg" alt=""><div><b>Numi</b><span>${esc(ADMIN ? L('Panell · tots els centres', 'Panel · todos los centros') : ME.centre || L('Panell', 'Panel'))}</span></div></div>
      <nav class="nav">${navSections().map(([t, items]) => `${t ? `<div class="lbl">${esc(t)}</div>` : ''}${items.map(na).join('')}`).join('')}
        ${ADMIN ? `<div class="lbl">${L('Administració', 'Administración')}</div>${ADMIN_NAV().map(na).join('')}` : ''}</nav>
      <div class="me"><div class="who"><b>${esc(who.nom)}</b><small>${esc(who.rol)}</small></div>
        <div class="row"><span class="seg"><button class="${LANG === 'ca' ? 'on' : ''}" onclick="setLang('ca')">CA</button><button class="${LANG === 'es' ? 'on' : ''}" onclick="setLang('es')">ES</button></span>
        ${ADMIN && !ME ? '' : `<a class="ib" href="#/compte" title="${L('Compte', 'Cuenta')}">${ico('user-cog')}</a>`}<button class="ib" title="${L('Tanca la sessió', 'Cerrar sesión')}" onclick="logout()">${ico('log-out')}</button></div></div>
    </aside><main class="main"><header class="top"><button class="ib menu-btn" onclick="$('#app').classList.toggle('open')" aria-label="Menu">${ico('menu')}</button>
      ${switcher ? switcherHTML() + '<span class="sep"></span>' : ''}<h1>${esc(title)}</h1><div class="acts">${acts}</div></header>
      <div class="content ${fluid ? 'fluid' : ''}">${body}</div></main>
    <div class="side-scrim" onclick="$('#app').classList.remove('open')"></div>
    <nav class="tabbar" aria-label="${L('Navegació', 'Navegación')}">${NAV().filter(n => ['resum', 'alumnes', 'grups', 'material'].includes(n[0])).map(([k, ic, t]) => `<a href="#/${k}" class="${view === k ? 'on' : ''}">${ico(ic, 'i20')}<span>${esc(t)}</span></a>`).join('')}<button class="${!NAV().some(n => n[0] === view) ? 'on' : ''}" onclick="$('#app').classList.add('open')">${ico('menu', 'i20')}<span>${L('Més', 'Más')}</span></button></nav></div>`;
  document.title = `${title} · Numi`;
  if (typeof bsPill === 'function') bsPill();
}
function switcherHTML() {
  const cur = G ? scopeName() : (ADMIN ? L('Tots els alumnes', 'Todos los alumnos') : ME?.rol === 'admin_centre' ? L('Tots els grups del centre', 'Todos los grupos del centro') : L('Tots els meus grups', 'Todos mis grupos'));
  return `<div class="gsw"><button onclick="toggleSw(event)"><span>${L('Grup:', 'Grupo:')}</span>${esc(cur)}${ico('chevron-down')}</button></div>`;
}
function toggleSw(e) {
  e.stopPropagation(); const w = e.currentTarget.parentElement; if ($('.pop', w)) return closePops();
  closePops(); const n = id => ROWS.filter(r => r.grup_id === id).length;
  const by = {}; GRUPS.forEach(g => { const k = ADMIN ? g.centre : (ME.rol === 'admin_centre' ? (g.docent || '—') : ''); (by[k] ||= []).push(g); });
  const nOn = ROWS.filter(r => !r.grup_id).length;
  w.insertAdjacentHTML('beforeend', `<div class="pop"><button class="${G ? '' : 'on'}" onclick="setG('')">${ADMIN ? L('Tots els alumnes', 'Todos los alumnos') : L('Tots els meus grups', 'Todos mis grupos')}<span class="n">${ROWS.length}</span></button>
    ${ADMIN ? `<button class="${G === 'online' ? 'on' : ''}" onclick="setG('online')">${ico('globe')}${L('Online (sense grup)', 'Online (sin grupo)')}<span class="n">${nOn}</span></button>` : ''}
    ${Object.entries(by).map(([k, gs]) => `${k ? `<div class="h">${esc(k)}</div>` : '<hr>'}${gs.map(g => `<button class="${String(g.id) === G ? 'on' : ''}" onclick="setG('${g.id}')">${esc(g.nom)}<span class="n">${n(g.id)}</span></button>`).join('')}`).join('')}</div>`);
}
function setG(id) { G = String(id); store.set('numi-profe-g', G); closePops(); SEL.clear(); AF.n = PAGE; if (G === 'online') AF.sort = ['alta', -1]; route.last = null; route(); }
function closePops() { $$('.pop').forEach(p => p.remove()); }
document.addEventListener('click', e => { if (!e.target.closest('.pop')) closePops(); });

/* ---------- rutes ---------- */
function route() {
  if (!D) return;
  const h = location.hash.replace(/^#\/?/, '').split('?')[0], [v, arg] = h.split('/');
  if (v === 'alumnes' && route.last === 'alumnes' && $('#tbl')) { if (arg) openDrawer(decodeURIComponent(arg), true); else if ($('.drawer')) closeDrawer(true); return; }
  route.last = v;
  const V = { resum: vResum, alumnes: vAlumnes, tasques: () => vTasques(arg ? +arg : null), mapa: vMapa, errors: vErrors, directe: vDirecte, reforc: vReforc, avaluacio: vAvaluacio, escola: vEscola, grups: vGrups, batalles: vBatalles, batalla: () => { vBatalles(); if (arg) batProj(decodeURIComponent(arg).toUpperCase()); }, informes: vInformes, guia: vGuia, compte: vCompte, material: () => vMaterial(arg ? decodeURIComponent(arg) : 'robot', h.split('/')[2] ? decodeURIComponent(h.split('/')[2]) : '') };
  if (ADMIN) V.online = () => { G = 'online'; store.set('numi-profe-g', G); SEL.clear(); AF.n = PAGE; AF.sort = ['alta', -1]; history.replaceState(null, '', '#/alumnes'); route.last = 'alumnes'; vAlumnes(); };
  if (ADMIN) Object.assign(V, { ia: () => vIA(arg ? decodeURIComponent(arg) : ''), usuaris: vUsuaris, centres: vCentres, docents: vDocents, totsgrups: vTotsGrups, sollicituds: vSol, activitat: vActivitat, correus: vCorreus });
  (V[v] || vResum)(arg);
  if (v === 'alumnes' && arg) openDrawer(decodeURIComponent(arg), true); else if ($('.drawer')) closeDrawer(true);
}
addEventListener('hashchange', () => { if (D) route(); });
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') { if ($('.modal-s')) return $('.modal-s').remove(); if ($('.bstage')) return bsClose(); if ($('.proj')) return $('.proj').remove(), clearInterval(PROJ_T); if ($('.drawer')) return closeDrawer(); }
  if (e.key === '/' && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName) && $('#q')) { e.preventDefault(); $('#q').focus(); }
});

/* ---------- Batalles del docent: en directe a classe (es projecten) i competicions; medalles ---------- */
const MEDS = { esforc: ['💪', 'Ha treballat de valent|Ha trabajado a fondo'], ajuda: ['🤝', 'Ha ajudat els companys|Ha ayudado a los compañeros'], idees: ['💡', 'Idees originals|Ideas originales'], millora: ['📈', 'Ha millorat molt|Ha mejorado mucho'],
  repte: ['🏔️', 'Ha superat un repte difícil|Ha superado un reto difícil'], atencio: ['👂', 'Molt atent i participatiu|Muy atento y participativo'], calcul: ['🧮', 'Màquina del càlcul mental|Máquina del cálculo mental'], constancia: ['🔥', 'Constància|Constancia'] };
const BQN = 10, BAT_NQ = [5, 10, 15, 20, 25, 30], batMin = n => Math.round(n * 0.6), bsecs = ms => (ms / 1000).toFixed(1).replace('.', ',') + ' s';
const unitsOf = c => Object.keys(UNIT_T).filter(k => k.startsWith(`c${c + 1}-`)).map(k => [+k.split('-')[1] - 1, tx(UNIT_T[k])]);
const bTop = (st, n = 5) => st.players.filter(p => p.pos).sort((a, b) => a.pos - b.pos).slice(0, n);
let BL = null;
async function vBatalles() {
  shell('batalles', L('Batalles', 'Batallas'), `<div class="card pad t3">${L('Carregant…', 'Cargando…')}</div>`, { switcher: false });
  BL = await act('bat_list', { grup: G || undefined });
  const list = BL.list || [], comps = list.filter(s => s.kind === 'comp'), live = list.filter(s => s.kind === 'classe' || s.kind === 'oberta');
  const compCard = s => `<div class="card pad bcard"><div class="bch"><div><b>${esc(s.title || L('Competició', 'Competición'))}</b><small class="t3">${esc(s.grupNom)} · ${esc(curs(s.course))}${s.unit != null ? ' · ' + esc(tx(UNIT_T[`c${s.course + 1}-${s.unit + 1}`] || '')) : ''}</small></div>
      <span class="chip ${s.over ? 'none' : 'good'}">${s.over ? L('Acabada', 'Terminada') : L(`Fins al ${fdate(s.endsAt)}`, `Hasta el ${fdate(s.endsAt)}`)}</span></div>
    <p class="t3" style="margin:6px 0 10px;font-size:13px">${s.players.length} ${L('han jugat', 'han jugado')} · ${s.nq || BQN} ${L('preguntes', 'preguntas')} · ${s.tries} ${L('intents per alumne', 'intentos por alumno')} · ${L('codi', 'código')} <span class="mono">${s.code}</span></p>
    ${bTop(s).length ? `<ol class="brank">${bTop(s).map(p => `<li><span>${['🥇', '🥈', '🥉'][p.pos - 1] || p.pos}</span><b>${esc(p.name)}</b><span class="num">${p.best.correct}/${s.nq || BQN} · ${bsecs(p.best.ms)}</span></li>`).join('')}</ol>` : `<p class="t3" style="margin:0">${L('Encara no ha jugat ningú.', 'Aún no ha jugado nadie.')}</p>`}
    <div style="display:flex;gap:8px;margin-top:12px;flex-wrap:wrap"><button class="btn sm primary" onclick="batProj('${s.code}')">${ico('monitor-play')}${L('Rànquing en directe', 'Ranking en directo')}</button><button class="btn sm" onclick="batRank('${s.code}')">${L('Classificació completa', 'Clasificación completa')}</button>${s.over ? '' : `<button class="btn sm" onclick="batEnd('${s.code}')">${L('Acaba-la ara', 'Terminarla ahora')}</button>`}</div></div>`;
  // batalles en directe que encara no s'han acabat: accés directe a la pantalla en directe (també en una pestanya nova, per al projector)
  const now = live.filter(s => !s.over && !s.expired);
  const nowCard = s => `<div class="card pad bnow"><span class="bnow-dot" aria-hidden="true"></span><div class="bnow-t"><b>${esc(s.title || L('Batalla de mates', 'Batalla de mates'))} <span class="mono t3">${s.code}</span></b>
      <small class="t3">${s.status === 'live' ? L('Jugant ara', 'Jugando ahora') : L('Sala oberta', 'Sala abierta')} · ${s.players.length} ${s.players.length === 1 ? L('jugador', 'jugador') : L('jugadors', 'jugadores')} · ${s.nq || BQN} ${L('preguntes', 'preguntas')}${s.mix ? ' · ' + L('ordre barrejat', 'orden mezclado') : ''}${s.kind === 'oberta' ? ' · ' + L('convidats', 'invitados') : ''}</small></div>
    <div class="bnow-a"><button class="btn primary" onclick="batProj('${s.code}')">${ico('monitor-play')}${L('Pantalla en directe', 'Pantalla en directo')}</button><button class="btn" onclick="batTab('${s.code}')" title="${L('Per projectar-la en una altra pantalla', 'Para proyectarla en otra pantalla')}">${ico('external-link')}${L('Pestanya nova', 'Pestaña nueva')}</button></div></div>`;
  shell('batalles', L('Batalles', 'Batallas'), `
    ${now.length ? `<div class="bnows">${now.map(nowCard).join('')}</div>` : ''}
    <p class="t2" style="margin:0 0 16px;max-width:760px">${L("Batalles de mates de Numi per a la classe. <b>En directe</b>: la projectes, els alumnes hi entren amb el codi des de l'app i tu decideixes quan comença; veus el rànquing en directe. <b>Competició</b>: dura uns dies, cadascú juga quan vol i compta el seu millor intent. <b>Per a convidats</b>: com la de classe, però hi entra qualsevol des del mòbil o l'ordinador només amb el codi i un nom, sense compte (portes obertes, classes de prova, famílies…).", 'Batallas de mates de Numi para la clase. <b>En directo</b>: la proyectas, los alumnos entran con el código desde la app y tú decides cuándo empieza; ves el ranking en directo. <b>Competición</b>: dura unos días, cada uno juega cuando quiere y cuenta su mejor intento. <b>Para invitados</b>: como la de clase, pero entra cualquiera desde el móvil o el ordenador solo con el código y un nombre, sin cuenta (puertas abiertas, clases de prueba, familias…).')}</p>
    <div class="sec-h"><h2>${L('Competicions', 'Competiciones')}</h2></div>
    ${comps.length ? `<div class="bgrid">${comps.map(compCard).join('')}</div>` : `<div class="card">${emptyState('swords', L('Cap competició', 'Ninguna competición'), L('Crea una competició per a un grup: dura els dies que triïs.', 'Crea una competición para un grupo: dura los días que elijas.'), `<button class="btn primary" onclick="batModal('comp')">${ico('plus')}${L('Nova competició', 'Nueva competición')}</button>`)}</div>`}
    <div class="sec-h" style="margin-top:22px"><h2>${L('Batalles en directe (últims 14 dies)', 'Batallas en directo (últimos 14 días)')}</h2></div>
    ${live.length ? `<div class="tw"><table><thead><tr><th>${L('Batalla', 'Batalla')}</th><th>${L('Grup', 'Grupo')}</th><th>${L('Estat', 'Estado')}</th><th class="r">${L('Jugadors', 'Jugadores')}</th><th>${L('Guanyador', 'Ganador')}</th><th></th></tr></thead><tbody>
      ${live.map(s => `<tr onclick="batProj('${s.code}')"><td><b>${esc(s.title || s.code)}</b> <span class="t3 mono">${s.code}</span>${s.kind === 'oberta' ? ` <span class="chip purple">${L('Convidats', 'Invitados')}</span>` : ''}</td><td>${esc(s.grupNom || '—')}</td><td>${s.over ? `<span class="chip none">${L('Acabada', 'Terminada')}</span>` : s.status === 'live' ? `<span class="chip good">${L('Jugant', 'Jugando')}</span>` : `<span class="chip purple">${L('A la sala', 'En la sala')}</span>`}</td><td class="r num">${s.players.length}</td><td>${s.over && bTop(s, 1)[0] ? '🥇 ' + esc(bTop(s, 1)[0].name) : '—'}</td><td class="r"><button class="btn sm" onclick="event.stopPropagation();batProj('${s.code}')">${ico('monitor-play')}${s.over ? L('Resultats', 'Resultados') : L('En directe', 'En directo')}</button></td></tr>`).join('')}</tbody></table></div>`
      : `<div class="card">${emptyState('swords', L('Cap batalla en directe', 'Ninguna batalla en directo'), L('Obre-ne una a classe: la projectes i els alumnes hi entren amb el codi.', 'Abre una en clase: la proyectas y los alumnos entran con el código.'), `<button class="btn primary" onclick="batModal('classe')">${ico('plus')}${L('Batalla en directe', 'Batalla en directo')}</button><button class="btn" onclick="batModal('oberta')">${ico('users')}${L('Batalla per a convidats', 'Batalla para invitados')}</button>`)}</div>`}`,
    { acts: `<button class="btn" onclick="batModal('comp')">${ico('plus')}${L('Nova competició', 'Nueva competición')}</button><button class="btn" onclick="batModal('oberta')">${ico('users')}${L('Per a convidats', 'Para invitados')}</button><button class="btn primary" onclick="batModal('classe')">${ico('swords')}${L('Batalla en directe', 'Batalla en directo')}</button>` });
}
function batModal(kind) {
  const guest = kind === 'oberta';
  if (!GRUPS.length && !guest) return toast(L('Primer crea un grup.', 'Primero crea un grupo.'));
  const g0 = GRUPS.find(g => String(g.id) === G) || (guest ? null : GRUPS[0]), c0 = g0 ? g0.curs ?? 3 : 3;
  modal(`<h3>${kind === 'comp' ? L('Nova competició', 'Nueva competición') : guest ? L('Batalla per a convidats', 'Batalla para invitados') : L('Batalla en directe', 'Batalla en directo')}</h3>
    ${guest ? `<p class="t3" style="font-size:13px;margin:0 0 10px">${L("Hi entra qualsevol des del mòbil o l'ordinador, només amb el codi i un nom (sense compte). Tu la projectes i veus el rànquing en directe.", 'Entra cualquiera desde el móvil o el ordenador, solo con el código y un nombre (sin cuenta). Tú la proyectas y ves el ranking en directo.')}</p>` : ''}
    <label class="field"><span>${L('Grup', 'Grupo')}${guest ? ' ' + L('(opcional)', '(opcional)') : ''}</span><select id="bt_g" onchange="const g=GRUPS.find(x=>x.id==this.value);if(g&&g.curs!=null){$('#bt_c').value=g.curs;batUnits()}">${guest ? `<option value="0">${L('Cap grup (convidats de fora)', 'Ningún grupo (invitados de fuera)')}</option>` : ''}${GRUPS.map(g => `<option value="${g.id}" ${g0 && g.id === g0.id ? 'selected' : ''}>${esc(g.nom)}</option>`).join('')}</select></label>
    <div style="display:flex;gap:10px;flex-wrap:wrap"><label class="field" style="flex:1;min-width:150px"><span>${L('Nivell de les preguntes', 'Nivel de las preguntas')}</span><select id="bt_c" onchange="batUnits()">${CURS.map((c, i) => `<option value="${i}" ${i === c0 ? 'selected' : ''}>${tx(c)}</option>`).join('')}</select></label>
      <label class="field" style="flex:2;min-width:200px"><span>${L('Tema', 'Tema')}</span><select id="bt_u"></select></label></div>
    <label class="field"><span>${L('Títol (opcional)', 'Título (opcional)')}</span><input id="bt_t" maxlength="60" placeholder="${kind === 'comp' ? L('p. ex. Lliga de les taules', 'p. ej. Liga de las tablas') : L('p. ex. Repte de divendres', 'p. ej. Reto del viernes')}"></label>
    ${kind === 'comp' ? `<div style="display:flex;gap:10px"><label class="field" style="flex:1"><span>${L('Durada (dies)', 'Duración (días)')}</span><input id="bt_d" type="number" min="1" max="60" value="7"></label><label class="field" style="flex:1"><span>${L('Intents per alumne', 'Intentos por alumno')}</span><input id="bt_n" type="number" min="1" max="10" value="3"></label></div>` : ''}
    <label class="field"><span>${L('Nombre de preguntes', 'Número de preguntas')}</span><select id="bt_q">${BAT_NQ.map(n => `<option value="${n}" ${n === (guest ? 20 : 10) ? 'selected' : ''}>${kind === 'comp' ? L(`${n} preguntes`, `${n} preguntas`) : L(`${n} preguntes (es tanca sola als ${batMin(n)} minuts)`, `${n} preguntas (se cierra sola a los ${batMin(n)} minutos)`)}</option>`).join('')}</select></label>
    <label class="switch" style="margin:2px 0 8px"><input type="checkbox" id="bt_x" checked><span>${L("Ordre diferent per a cada alumne (les mateixes preguntes, barrejades: així no es poden copiar)", 'Orden distinto para cada alumno (las mismas preguntas, mezcladas: así no se pueden copiar)')}</span></label>
    <p class="t3" style="font-size:13px;margin:0 0 8px">${L("Guanya qui n'encerta més i, si hi ha empat, el més ràpid.", 'Gana quien acierta más y, si hay empate, el más rápido.')}${kind === 'comp' ? '' : ' ' + L('També la pots acabar tu quan vulguis.', 'También la puedes terminar tú cuando quieras.')}</p>
    <div class="err-msg" id="bt_e"></div>
    <div class="acts"><button class="btn" onclick="closeModal()">${L('Cancel·la', 'Cancelar')}</button><button class="btn primary" onclick="batCreate('${kind}')">${kind === 'comp' ? L('Crea la competició', 'Crear la competición') : L('Obre la sala', 'Abrir la sala')}</button></div>`, 'w480');
  batUnits();
}
function batUnits() { const c = +$('#bt_c').value, el = $('#bt_u'); if (el) el.innerHTML = `<option value="">${L('Tot el curs (barreja)', 'Todo el curso (mezcla)')}</option>` + unitsOf(c).map(([i, t]) => `<option value="${i}">${i + 1}. ${esc(t)}</option>`).join(''); }
async function batCreate(kind) {
  const u = $('#bt_u').value, j = await act('bat_new', { kind, grup: +$('#bt_g').value, course: +$('#bt_c').value, unit: u === '' ? undefined : +u, titol: $('#bt_t').value, days: $('#bt_d')?.value, tries: $('#bt_n')?.value, nq: +$('#bt_q').value, mix: $('#bt_x').checked });
  if (!j.ok) return $('#bt_e').textContent = j.error === 'permís' ? L('No tens permís en aquest grup.', 'No tienes permiso en este grupo.') : L("No s'ha pogut crear.", 'No se ha podido crear.');
  closeModal();
  if (kind === 'comp') { toast(L(`Competició creada. Els alumnes la veuen a l'app, a Batalles. Codi: ${j.state.code}`, `Competición creada. Los alumnos la ven en la app, en Batallas. Código: ${j.state.code}`)); return vBatalles(); }
  batProj(j.state.code);
}
async function batEnd(code) { if (!await confirmBox(L('Acabar la competició ara?', '¿Terminar la competición ahora?'), L('La classificació queda tancada amb els resultats que hi ha.', 'La clasificación queda cerrada con los resultados que hay.'), L('Acaba-la', 'Terminarla'), false)) return; await act('bat_end', { bcode: code }); toast(L('Competició acabada.', 'Competición terminada.')); vBatalles(); }
async function batRank(code) {
  const j = await act('bat_state', { bcode: code }), s = j.state; if (!s) return;
  const rows = s.players.filter(p => p.pos).sort((a, b) => a.pos - b.pos), none = s.players.filter(p => !p.pos);
  modal(`<h3>${esc(s.title || L('Competició', 'Competición'))}</h3><div class="tw" style="max-height:60vh"><table><thead><tr><th>#</th><th>${L('Alumne', 'Alumno')}</th><th class="r">${L('Millor', 'Mejor')}</th><th class="r">${L('Temps', 'Tiempo')}</th><th class="r">${L('Intents', 'Intentos')}</th></tr></thead><tbody>
    ${rows.map(p => `<tr style="cursor:default"><td>${['🥇', '🥈', '🥉'][p.pos - 1] || p.pos}</td><td>${esc(p.name)}</td><td class="r num">${p.best.correct}/${s.nq || BQN}</td><td class="r num">${bsecs(p.best.ms)}</td><td class="r num">${p.tries}</td></tr>`).join('')}
    ${none.map(p => `<tr style="cursor:default"><td>—</td><td>${esc(p.name)}</td><td class="r t3" colspan="3">${L('jugant…', 'jugando…')}</td></tr>`).join('')}</tbody></table></div>
    <div class="acts"><button class="btn primary" onclick="closeModal()">${L('Tanca', 'Cerrar')}</button></div>`, 'w640');
}
// la sala projectada (batProj, batGo, batEndLive, JOIN_B) és a panel-batalla.js
// fitxa de l'alumne: batalles i medalles (i donar-ne una)
async function loadDrawerBat(code) {
  const el = $('#dbat'); if (!el) return;
  const j = await act('alumne_bat', { code }); if (!$('#dbat') || j.error) return;
  const st = j.stats || {};
  el.innerHTML = `<h3>${L('Batalles i medalles', 'Batallas y medallas')}</h3>
    <div class="stats4"><div><span>${L('Batalles', 'Batallas')}</span><b class="num">${st.played || 0}</b></div><div><span>${L('Victòries', 'Victorias')}</span><b class="num">${st.wins || 0}</b></div><div><span>${L('Encert', 'Acierto')}</span><b class="num">${st.accuracy != null ? st.accuracy + ' %' : '—'}</b></div><div><span>${L('Medalles', 'Medallas')}</span><b class="num">${j.medals.length}</b></div></div>
    ${j.recent && j.recent.length ? `<p class="t3" style="font-size:13px;margin:10px 0 4px">${L('Últimes batalles', 'Últimas batallas')}: ${j.recent.map(r => `${r.kind === 'comp' ? '🏆' : r.kind === 'classe' ? '📺' : '⚔️'} ${r.pos ? (r.pos === 1 ? '1r' : r.pos + 'è') : '—'} (${r.correct}/${r.nq || 10})`).join(' · ')}</p>` : ''}
    ${j.medals.length ? `<ul class="dmeds">${j.medals.map(m => `<li><span>${(MEDS[m.kind] || ['🏅'])[0]}</span><div><b>${tx((MEDS[m.kind] || [, 'Medalla|Medalla'])[1])}</b>${m.comment ? `<small>«${esc(m.comment)}»</small>` : ''}<small class="t3">${esc(m.docent_nom || '')} · ${fdate(m.created_at)}</small></div><button class="ib sm" title="${L('Treu', 'Quitar')}" onclick="medalDel(${m.id},${js(code)})">${ico('x')}</button></li>`).join('')}</ul>` : ''}
    <div class="dgive"><b>${L('Dona una medalla', 'Dar una medalla')}</b><div class="mpick">${Object.entries(MEDS).map(([k, [e, t]]) => `<button type="button" data-k="${k}" onclick="$$('.mpick button').forEach(b=>b.classList.toggle('on',b===this))">${e} ${tx(t)}</button>`).join('')}</div>
      <input id="mcom" maxlength="200" placeholder="${L("Per què? (opcional; ho veuran l'alumne i la família)", '¿Por qué? (opcional; lo verán el alumno y la familia)')}"><button class="btn primary sm" onclick="medalGive(${js(code)})">${L('Dona la medalla', 'Dar la medalla')}</button></div>`;
}
async function medalGive(code) {
  const k = $('.mpick button.on')?.dataset.k; if (!k) return toast(L('Tria quina medalla.', 'Elige qué medalla.'));
  const j = await act('medal_give', { code, kind: k, comment: $('#mcom').value });
  if (!j.ok) return toast(L("No s'ha pogut donar.", 'No se ha podido dar.'));
  toast(L("Medalla donada! L'alumne la veurà en obrir l'app.", '¡Medalla dada! El alumno la verá al abrir la app.')); loadDrawerBat(code);
}
async function medalDel(id, code) { if (!await confirmBox(L('Treure aquesta medalla?', '¿Quitar esta medalla?'), '', L('Treu-la', 'Quitarla'))) return; await act('medal_del', { id }); loadDrawerBat(code); }

/* ---------- Correus (només administració): esborranys HTML, prova, enviament ara o programat ---------- */
let MLS = null, MED = null;
const mapi = async (action, extra = {}) => { const r = await fetch('/api/mails', { method: 'POST', headers: { ...AUTH(), 'content-type': 'application/json' }, body: JSON.stringify({ action, ...extra }) }).catch(() => null); return r ? r.json().catch(() => ({ error: 'xarxa' })) : { error: 'xarxa' }; };
const MST = { esborrany: ['Esborrany|Borrador', 'none'], programat: ['Programat|Programado', 'purple'], preparant: ['Preparant…|Preparando…', 'gold'], enviant: ['Enviant…|Enviando…', 'gold'], enviat: ['Enviat|Enviado', 'good'] };
const mkpi = (l, v, m) => `<div class="kpi"><span class="kpi-l">${l}</span><span class="kpi-v">${v}</span><span class="kpi-m">${m}</span></div>`;
// destinataris possibles (LSSI art. 21): docents només per a avisos del servei; famílies i clients, només els que han dit que sí a les novetats
const MAUD = [['docents', 'Docents (només avisos del servei)|Docentes (solo avisos del servicio)'], ['families', 'Famílies que volen novetats|Familias que quieren novedades'], ['premium', 'Clients de Premium que volen novetats|Clientes de Premium que quieren novedades']];
const fdt = d => { if (!d) return '—'; const x = new Date(d); return `${x.getDate()} ${MES[LANG][x.getMonth()]} ${String(x.getHours()).padStart(2, '0')}:${String(x.getMinutes()).padStart(2, '0')}`; };
const audTxt = a => [...MAUD.filter(([k]) => a && a[k]).map(([, t]) => tx(t).split(' (')[0]), ...(a && a.extra ? [L('llista', 'lista')] : [])].join(' · ') || '—';
const MTPL = `<!doctype html>
<html><body style="margin:0;background:#F4EFE6;font-family:Arial,Helvetica,sans-serif;color:#1B2323">
<div style="max-width:600px;margin:0 auto;padding:24px 16px">
  <div style="background:#602B7A;border-radius:16px 16px 0 0;padding:22px 24px;text-align:center">
    <img src="https://numimates.com/img/brand/logo-numi-blanc.png" alt="Numi" width="87" height="34" style="height:34px;width:auto">
  </div>
  <div style="background:#ffffff;border-radius:0 0 16px 16px;padding:28px 24px;font-size:16px;line-height:1.6">
    <h1 style="font-size:24px;margin:0 0 14px;color:#1B2323">Hola, {{nom}}!</h1>
    <p style="margin:0 0 14px">Escriu aquí el missatge.</p>
    <p style="text-align:center;margin:26px 0 8px"><a href="https://numimates.com" style="background:#602B7A;color:#ffffff;text-decoration:none;font-weight:bold;padding:14px 26px;border-radius:12px;display:inline-block">Entra a Numi</a></p>
  </div>
</div>
</body></html>`;

/* ---------- Material del professor de Numi Tech: guia de cada sessió, presentació i fitxes ---------- */
const MFASE = { inici: ['Inici', 'Inicio', '#2F5BEA'], teoria: ['Teoria', 'Teoría', '#8B5CF6'], desconnectat: ['Sense pantalla', 'Sin pantalla', '#F08A24'], robot: ['Robot de veritat', 'Robot de verdad', '#E2574C'], ordinador: ["A l'ordinador", 'En el ordenador', '#14A3B8'], crea: ['Crea', 'Crea', '#1FA463'], tancament: ['Tancament', 'Cierre', '#E5489A'] };
// «vista d'alumne»: l'app de Numi Tech amb tot obert (tech-revisio.js comprova el testimoni del docent)
const stuView = (c, sid) => `index.html?v=tech&docent=1&curs=${encodeURIComponent(c)}${sid ? '&s=' + encodeURIComponent(sid) : ''}&l=${LANG}`;
const hasGuide = id => typeof TGUIDE !== 'undefined' && !!TGUIDE[id];
// accés dels alumnes a Numi Tech: l'adreça ben grossa, el QR per a la tauleta i els codis dels grups de Tech
const TECH_URL = 'https://tech.numimates.com';
const qrOf = (txt, cell = 6) => { if (!window.qrcode) return ''; const q = qrcode(0, 'M'); q.addData(txt); q.make(); return q.createSvgTag({ cellSize: cell, margin: 0, scalable: true }); };
function techAccess() {
  const gs = GRUPS.filter(g => hasTech(g));
  return `<section class="tacc"><div class="tacc-t"><span class="eyebrow">${L('Accés dels alumnes', 'Acceso de los alumnos')}</span>
      <h2><a href="${TECH_URL}" target="_blank" rel="noopener">tech.numimates.com</a></h2>
      <p>${L("Els alumnes hi entren amb el seu usuari i contrasenya (o amb el codi de classe, si encara no en tenen). Projecta-ho a la pissarra perquè escanegin el QR amb la tauleta.", 'Los alumnos entran con su usuario y contraseña (o con el código de clase, si aún no tienen). Proyéctalo en la pizarra para que escaneen el QR con la tableta.')}</p>
      <div class="tacc-b"><button class="btn primary" onclick="techProj()">${ico('maximize-2')}${L('Projecta a la pissarra', 'Proyectar en la pizarra')}</button><button class="btn" onclick="copyTxt(TECH_URL,L('Enllaç copiat','Enlace copiado'))">${ico('copy')}${L("Copia l'enllaç", 'Copiar el enlace')}</button><a class="btn" href="${TECH_URL}" target="_blank" rel="noopener">${ico('external-link')}${L('Obre-la', 'Abrirla')}</a></div>
      ${gs.length ? `<div class="tacc-g">${gs.map(g => `<button class="tcode" onclick="projectar(${g.id})" title="${L('Mostra el codi a la pissarra', 'Mostrar el código en la pizarra')}"><small>${esc(g.nom)}</small><code>${esc(g.codi)}</code></button>`).join('')}</div>` : ''}</div>
    <div class="tacc-qr">${qrOf(TECH_URL)}<small>${L('Escaneja per entrar', 'Escanea para entrar')}</small></div><img class="tacc-bot" src="img/ic/robot.webp" alt=""></section>`;
}
function techProj() {
  document.body.insertAdjacentHTML('beforeend', `<div class="proj"><button class="btn close" onclick="$('.proj').remove()">${ico('x')}${L('Tanca', 'Cerrar')}</button>
    <div><h2>${L('Entra a Numi Tech', 'Entra en Numi Tech')}</h2><ol><li>${L('Obre', 'Abre')} <b>tech.numimates.com</b></li><li>${L('Escriu el teu usuari i la teva contrasenya', 'Escribe tu usuario y tu contraseña')}</li></ol><code class="url">tech.numimates.com</code></div>
    <div class="qr">${qrOf(TECH_URL, 8)}<p>${L('O escaneja aquest codi amb la tauleta', 'O escanea este código con la tableta')}</p></div></div>`);
}
function vMaterial(c, sid) {
  const T = typeof TECH_T !== 'undefined' ? TECH_T : null; if (!T || !T.courses[c]) return shell('material', L('Material del professor', 'Material del profesor'), `<div class="card pad">${L('No hi ha aquest curs.', 'No existe este curso.')}</div>`, { switcher: false });
  const C = T.courses[c], sess = Object.entries(T.s).filter(([, x]) => x.c === c);
  const tabs = `<div class="mtabs">${Object.entries(T.courses).filter(([, x]) => x.ready).map(([k, x]) => `<a href="#/material/${k}" class="${k === c ? 'on' : ''}">${esc(tx(x.n))}</a>`).join('')}</div>`;
  if (sid && T.s[sid]) return matSession(c, sid, tabs);
  const units = {}; sess.forEach(([id, x]) => (units[x.u] ||= []).push([id, x]));
  const body = `${techAccess()}${tabs}<div class="mstu card pad"><div><b>${L('Vista d\'alumne', 'Vista de alumno')}</b><p class="t3" style="margin:2px 0 0">${L('Obre l\'app tal com la veu un alumne, amb totes les sessions obertes, per provar-les abans de la classe.', 'Abre la app tal como la ve un alumno, con todas las sesiones abiertas, para probarlas antes de la clase.')}</p></div><a class="btn primary" href="${stuView(c)}" target="_blank" rel="noopener">${ico('external-link')}${L('Obre la vista d\'alumne', 'Abre la vista de alumno')}</a></div><p class="t2" style="margin:4px 0 16px">${esc(tx(C.age))} · ${C.units} ${L('unitats', 'unidades')} · ${C.total} ${L('sessions de 60 minuts', 'sesiones de 60 minutos')}. ${L('Cada sessió té la guia (objectius, pla de la classe, errors típics i avaluació), la presentació per projectar i les fitxes per imprimir.', 'Cada sesión tiene la guía (objetivos, plan de la clase, errores típicos y evaluación), la presentación para proyectar y las fichas para imprimir.')}</p>
    ${Object.entries(units).map(([u, list]) => `<div class="card pad munit"><h3>${L('Unitat', 'Unidad')} ${u} · ${esc(tx(T.units[c + ':' + u] || ''))}</h3><div class="mlist">${list.map(([id, x]) => { const g = hasGuide(id);
      return `<a class="msess ${g ? '' : 'off'}" href="${g ? `#/material/${c}/${id}` : 'javascript:void 0'}"><span class="mn">${x.n}</span><span><b>${esc(tx(x.t))}</b><small>${x.proj ? L('Projecte · ', 'Proyecto · ') : ''}${g ? L('Guia, presentació i fitxes', 'Guía, presentación y fichas') : L('En preparació', 'En preparación')}</small></span>${g ? ico('chevron-right') : ''}</a>`; }).join('')}</div></div>`).join('')}`;
  shell('material', L('Material del professor', 'Material del profesor'), body, { switcher: false });
}
function matSession(c, sid, tabs) {
  const T = TECH_T, x = T.s[sid], G = typeof TGUIDE !== 'undefined' ? TGUIDE[sid] : null;
  if (!G) return shell('material', tx(x.t), `${tabs}<div class="card pad">${L('Aquesta sessió encara no té material.', 'Esta sesión aún no tiene material.')}</div>`, { switcher: false });
  const list = a => `<ul class="bullets">${(a || []).map(v => `<li>${tx(v)}</li>`).join('')}</ul>`;
  const sec = (t, b) => `<section class="card pad msec"><h3>${t}</h3>${b}</section>`;
  let t0 = 0;
  const plan = G.plan.map(p => { const f = MFASE[p.fase] || MFASE.inici, a = t0; t0 += p.min;
    return `<div class="mblk" style="--fc:${f[2]}"><div class="mt"><b>${a}′–${t0}′</b><span>${p.min} min</span></div><div class="mb"><span class="mf">${esc(LANG === 'es' ? f[1] : f[0])}</span><h4>${esc(tx(p.t))}</h4><p>${tx(p.fa)}</p>
      ${p.diu && p.diu.length ? `<div class="mdiu"><b>${L('Què podeu dir', 'Qué podéis decir')}</b><ul>${p.diu.map(d => `<li>«${tx(d)}»</li>`).join('')}</ul></div>` : ''}
      <div class="mmeta">${p.org ? `<span>👥 ${esc(tx(p.org))}</span>` : ''}${p.app ? `<span>💻 ${tx(p.app)}</span>` : ''}${p.slides && p.slides.length ? `<span>🖥️ ${L('Diapositives', 'Diapositivas')} ${p.slides.map(id => G.slides.findIndex(z => z.id === id) + 1).join(', ')}</span>` : ''}</div></div></div>`; }).join('');
  const href = n => `presenta.html?s=${sid}&l=${LANG}${n ? '&n=1' : ''}`;
  const body = `${tabs}<div class="mhead card pad"><div><p class="t3" style="margin:0">${esc(tx(T.courses[c].n))} · ${L('Unitat', 'Unidad')} ${x.u} · ${L('Sessió', 'Sesión')} ${x.n}${x.proj ? ' · ' + L('Projecte', 'Proyecto') : ''} · 60 min</p><h2>${esc(tx(x.t))}</h2></div>
      <div class="macts"><a class="btn" href="${stuView(c, sid)}" target="_blank" rel="noopener">${ico('external-link')}${L('Vista d\'alumne', 'Vista de alumno')}</a><a class="btn primary" href="${href(0)}" target="_blank" rel="noopener">${ico('maximize-2')}${L('Presenta', 'Presentar')}</a><a class="btn" href="${href(1)}" target="_blank" rel="noopener">${ico('eye')}${L('Presenta amb notes', 'Presentar con notas')}</a><a class="btn" href="imprimeix.html?s=${sid}&l=${LANG}" target="_blank" rel="noopener">${ico('printer')}${L('Fitxes per imprimir', 'Fichas para imprimir')}</a><a class="btn" href="imprimeix.html?s=${sid}&l=${LANG}&g=1" target="_blank" rel="noopener">${ico('download')}${L('Guia en PDF', 'Guía en PDF')}</a></div></div>
    ${G.intro ? sec(L('La sessió en breu', 'La sesión en breve'), `<p>${tx(G.intro)}</p>${G.claus ? `<b>${L('Idees clau que han d\'entendre', 'Ideas clave que deben entender')}</b>${list(G.claus)}` : ''}${G.prev ? `<b>${L('Què han de saber abans', 'Qué deben saber antes')}</b>${list(G.prev)}` : ''}`) : ''}
    <div class="mgrid">${sec(L('Objectius', 'Objetivos'), list(G.obj))}${sec(L('Competències i currículum', 'Competencias y currículo'), list(G.comp))}</div>
    ${sec(L('Pla de la classe (60 minuts)', 'Plan de la clase (60 minutos)'), `<div class="mbar">${G.plan.map(p => `<i style="flex:${p.min};background:${(MFASE[p.fase] || MFASE.inici)[2]}" title="${esc(tx(p.t))} · ${p.min} min"></i>`).join('')}</div>${plan}`)}
    ${G.panellHTML ? G.panellHTML() : ''}
    <div class="mgrid">${sec(L('Materials', 'Materiales'), `<b>${L('A l\'aula', 'En el aula')}</b>${list(G.mat.aula)}<b>${L('Per imprimir', 'Para imprimir')}</b>${list(G.mat.imprimir)}<b>${L('Abans de la classe', 'Antes de la clase')}</b>${list(G.mat.prep)}`)}
      ${sec(L('Vocabulari', 'Vocabulario'), `<dl class="dl">${G.vocab.map(([a, b]) => `<dt>${esc(tx(a))}</dt><dd>${tx(b)}</dd>`).join('')}</dl>`)}</div>
    ${sec(L('Errors típics i com ajudar', 'Errores típicos y cómo ayudar'), `<table class="mini-t"><thead><tr><th>${L('Error', 'Error')}</th><th>${L('Com ajudar (sense donar la resposta)', 'Cómo ayudar (sin dar la respuesta)')}</th></tr></thead><tbody>${G.errors.map(([a, b]) => `<tr><td>${tx(a)}</td><td>${tx(b)}</td></tr>`).join('')}</tbody></table>`)}
    <div class="mgrid">${sec(L('Atenció a la diversitat', 'Atención a la diversidad'), `<p><b>${L('Per als que acaben abans', 'Para los que acaban antes')}:</b> ${tx(G.diff.mes)}</p><p><b>${L('Per als que necessiten suport', 'Para los que necesitan apoyo')}:</b> ${tx(G.diff.menys)}</p>`)}
      ${sec(L('Avaluació', 'Evaluación'), `<b>${L('Tiquet de sortida', 'Ticket de salida')}</b>${list(G.aval.ticket)}<table class="mini-t"><thead><tr><th>${L('Criteri', 'Criterio')}</th><th>${L('Assolit', 'Logrado')}</th><th>${L('En procés', 'En proceso')}</th></tr></thead><tbody>${G.aval.rubric.map(([a, b, c2]) => `<tr><td>${tx(a)}</td><td>${tx(b)}</td><td>${tx(c2)}</td></tr>`).join('')}</tbody></table>`)}</div>
    ${G.faq ? sec(L('Preguntes que faran (i com respondre-les)', 'Preguntas que harán (y cómo responderlas)'), `<dl class="dl">${G.faq.map(([a, b]) => `<dt>${esc(tx(a))}</dt><dd>${tx(b)}</dd>`).join('')}</dl>`) : ''}
    ${G.tec ? sec(L('Si alguna cosa falla', 'Si algo falla'), `<table class="mini-t"><thead><tr><th>${L('Problema', 'Problema')}</th><th>${L('Què fer', 'Qué hacer')}</th></tr></thead><tbody>${G.tec.map(([a, b]) => `<tr><td>${tx(a)}</td><td>${tx(b)}</td></tr>`).join('')}</tbody></table>`) : ''}
    ${G.seg || G.extra || G.trans ? `<div class="mgrid">${G.seg ? sec(L('Seguretat i benestar', 'Seguridad y bienestar'), list(G.seg)) : ''}${G.extra ? sec(L('Per anar més enllà', 'Para ir más allá'), list(G.extra)) : ''}${G.trans ? sec(L('Connexions', 'Conexiones'), list(G.trans)) : ''}</div>` : ''}
    ${sec(L('A casa', 'En casa'), `<p>${tx(G.casa)}</p>`)}
    ${typeof TSOL !== 'undefined' && TSOL[sid] ? `<details class="card pad msec msol"><summary><h3>${L('Solucionari', 'Solucionario')}</h3><span class="t3">${L(`${TSOL[sid].length} respostes · toca per obrir`, `${TSOL[sid].length} respuestas · toca para abrir`)}</span></summary>
      <p class="t3">${L('La resposta de cada pas de l\'app, en ordre. Als reptes de programar és una solució possible: n\'hi pot haver d\'altres que també funcionin.', 'La respuesta de cada paso de la app, en orden. En los retos de programar es una solución posible: puede haber otras que también funcionen.')}</p>
      ${TSOL[sid].map(r => `<div class="sorow"><div class="son"><b>${r.n}</b><small>${esc(r.k[LANG === 'es' ? 1 : 0])}</small></div><div><p class="soq">${esc(r.q[LANG === 'es' ? 1 : 0])}</p>${r.a[LANG === 'es' ? 1 : 0]}</div></div>`).join('')}</details>`
      : typeof TSOL === 'undefined' ? `<section class="card pad msec"><h3>${L('Solucionari', 'Solucionario')}</h3><p class="t3">${L('Carregant…', 'Cargando…')}</p></section>` : ''}`;
  shell('material', tx(x.t), body, { switcher: false });
  if (G.panellStart) G.panellStart();
  if (typeof TSOL === 'undefined' && !matSession.loading && typeof TGUARD !== 'undefined') { matSession.loading = true; TGUARD.load(['sol']).then(ok => { if (ok && location.hash.includes(sid)) matSession(c, sid, tabs); }); }
}

/* ---------- Assistent amb IA (només administració): analitza les dades de totes les apps i redacta; no fa cap canvi ---------- */
const PIA = { msgs: [], code: '', busy: false };
function vIA(code) {
  if (code !== PIA.code) { PIA.msgs = []; PIA.code = code; }
  const r = code ? ROWS.find(x => x.code === code) : null;
  const quick = code ? [L("Com li va? Fes-me un resum per a la tutoria.", '¿Cómo le va? Hazme un resumen para la tutoría.'), L('Què li costa més i què li proposaries?', '¿Qué le cuesta más y qué le propondrías?'), L('Redacta un missatge per a la família (el revisaré abans d’enviar-lo).', 'Redacta un mensaje para la familia (lo revisaré antes de enviarlo).')]
    : [L('Com van les apps aquesta setmana?', '¿Cómo van las apps esta semana?'), L('On s’encallen més els alumnes?', '¿Dónde se atascan más los alumnos?'), L('Com va Numi Tech? Quines sessions costen més?', '¿Cómo va Numi Tech? ¿Qué sesiones cuestan más?'), L('Què faries aquest mes per tenir més alumnes actius?', '¿Qué harías este mes para tener más alumnos activos?')];
  shell('ia', L('Assistent IA', 'Asistente IA'), `<div class="card pad pia">
    <p class="t3" style="margin:0 0 10px">${code ? L(`Sobre l'alumne <b class="mono">${esc(code)}</b>${r ? ' (' + esc(r.name) + ')' : ''}. A la IA no li arriba el nom: només el codi i les xifres.`, `Sobre el alumno <b class="mono">${esc(code)}</b>${r ? ' (' + esc(r.name) + ')' : ''}. A la IA no le llega el nombre: solo el código y las cifras.`)
      : L('Té les xifres de totes les apps (comptes, activitat, Premium, famílies, portes, sessions de Numi Tech). No fa cap canvi: et diu què fer i on.', 'Tiene las cifras de todas las apps (cuentas, actividad, Premium, familias, puertas, sesiones de Numi Tech). No hace ningún cambio: te dice qué hacer y dónde.')}
      ${code ? ` <a href="#/ia">${L('Pregunta sobre tot Numi', 'Pregunta sobre todo Numi')}</a>` : ''}</p>
    <div class="pialog" id="pialog">${PIA.msgs.map(m => `<div class="pm ${m.role === 'user' ? 'me' : 'bot'}">${m.role === 'user' ? esc(m.content) : piaMd(m.content)}</div>`).join('') || `<div class="pquick">${quick.map(q => `<button class="btn" onclick="piaSend(${js(q)})">${esc(q)}</button>`).join('')}</div>`}</div>
    <form class="piain" onsubmit="event.preventDefault();piaSend()"><textarea id="piaq" rows="2" placeholder="${L('Pregunta el que vulguis sobre els alumnes i les apps…', 'Pregunta lo que quieras sobre los alumnos y las apps…')}"></textarea><button class="btn primary" id="piago">${ico('send')}${L('Envia', 'Enviar')}</button></form>
    <p class="t3" style="margin:8px 0 0;font-size:12.5px">${L('Assistent amb IA (Claude): pot equivocar-se. Comprova les xifres al panell abans de decidir res. Les converses no es guarden.', 'Asistente con IA (Claude): puede equivocarse. Comprueba las cifras en el panel antes de decidir nada. Las conversaciones no se guardan.')}</p></div>`, { switcher: false });
  const q = $('#piaq'); q.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); piaSend(); } });
}
const piaMd = t => esc(t).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/^#{1,3} (.+)$/gm, '<b>$1</b>').replace(/^[-•] (.+)$/gm, '• $1').replace(/\n/g, '<br>');
async function piaSend(text) {
  const q = $('#piaq'); const t = (text ?? (q ? q.value : '')).trim(); if (!t || PIA.busy) return;
  if (q) q.value = '';
  PIA.msgs.push({ role: 'user', content: t }); PIA.busy = true;
  const log = $('#pialog'); if (log.querySelector('.pquick')) log.innerHTML = '';
  log.insertAdjacentHTML('beforeend', `<div class="pm me">${esc(t)}</div><div class="pm bot typing" id="pianow">…</div>`); log.scrollTop = log.scrollHeight;
  const out = $('#pianow'); let txt = '';
  try {
    const r = await fetch('/api/panelai', { method: 'POST', headers: { ...AUTH(), 'content-type': 'application/json' }, body: JSON.stringify({ messages: PIA.msgs.slice(-12), code: PIA.code, lang: LANG }) });
    if (!r.ok) { const e = await r.json().catch(() => ({})); PIA.msgs.pop(); out.classList.remove('typing'); out.textContent = e.error === 'limit' ? L("Avui ja s'ha arribat al límit de preguntes de l'assistent.", 'Hoy ya se ha llegado al límite de preguntas del asistente.') : L("L'assistent no respon ara mateix. Torna-ho a provar d'aquí a una estona.", 'El asistente no responde ahora mismo. Vuelve a intentarlo dentro de un rato.'); return; }
    const rd = r.body.getReader(), dec = new TextDecoder(); out.classList.remove('typing');
    for (;;) { const { done, value } = await rd.read(); if (done) break; txt += dec.decode(value, { stream: true }); out.innerHTML = piaMd(txt); log.scrollTop = log.scrollHeight; }
    PIA.msgs.push({ role: 'assistant', content: txt || '…' });
    if (!txt) out.textContent = L("No s'ha rebut resposta.", 'No se ha recibido respuesta.');
  } catch (e) { PIA.msgs.pop(); out.textContent = L("No hi ha connexió.", 'No hay conexión.'); }
  finally { PIA.busy = false; out.removeAttribute('id'); }
}

/* ---------- Informe setmanal/mensual a les famílies (api/_informe.js). Apagat fins que l'administrador l'encén. ---------- */
let INF = null;
async function infLoad() {
  const el = $('#infcard'); if (!el) return;
  INF = await mapi('inf_state');
  if (INF.error) { el.innerHTML = esc(L("No s'ha pogut carregar l'informe a les famílies.", 'No se ha podido cargar el informe a las familias.')); return; }
  const last = (INF.last || []).map(r => `<li>${esc(r.periode)}: ${r.ok} ${L('enviats', 'enviados')}${r.ko ? `, <b style="color:var(--bad,#C2414A)">${r.ko} ${L('errors', 'errores')}</b>` : ''}</li>`).join('');
  el.innerHTML = `<div style="display:flex;justify-content:space-between;gap:16px;flex-wrap:wrap;align-items:flex-start">
    <div style="flex:1;min-width:260px"><h3 style="margin:0 0 6px">📬 ${L('Informe a les famílies', 'Informe a las familias')} <span class="chip ${INF.on ? 'ok' : ''}">${INF.on ? L('Encès', 'Encendido') : L('Apagat', 'Apagado')}</span></h3>
      <p class="t3" style="margin:0">${L(`Cada diumenge a partir de les 18 h (o el dia 1, el mensual), un correu per alumne a cada família que l'hagi confirmat. Ara: <b>${INF.fam || 0}</b> famílies, <b>${INF.fills || 0}</b> alumnes (${INF.setm || 0} setmanal, ${INF.mens || 0} mensual).`, `Cada domingo a partir de las 18 h (o el día 1, el mensual), un correo por alumno a cada familia que lo haya confirmado. Ahora: <b>${INF.fam || 0}</b> familias, <b>${INF.fills || 0}</b> alumnos (${INF.setm || 0} semanal, ${INF.mens || 0} mensual).`)}</p>
      ${INF.mail ? '' : `<p style="margin:6px 0 0;color:var(--warn,#C98217)">${ico('triangle-alert')} ${L('Sense la clau de Resend no sortirà cap informe.', 'Sin la clave de Resend no saldrá ningún informe.')}</p>`}
      ${last ? `<ul class="t3" style="margin:8px 0 0;padding-left:18px">${last}</ul>` : ''}</div>
    <div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn" onclick="infPreview()">${ico('eye')}${L('Mostra', 'Muestra')}</button><button class="btn" onclick="infTest()">${ico('mail')}${L("Envia'm una prova", 'Envíame una prueba')}</button>
      <button class="btn ${INF.on ? 'danger' : 'primary'}" onclick="infToggle()">${INF.on ? L('Apaga', 'Apagar') : L('Encén', 'Encender')}</button></div></div>`;
}
async function infPreview(code) {
  const kind = $('#infKind') ? $('#infKind').value : 'setmanal', lang = $('#infLang') ? $('#infLang').value : LANG, app = $('#infApp') ? $('#infApp').value : 'mates';
  code = code ?? ($('#infCode') ? $('#infCode').value.trim() : '');
  const r = await mapi('inf_preview', { code, kind, lang, app });
  if (r.error) return toast(r.error === 'alumne' ? L('No hi ha cap alumne amb aquest codi.', 'No hay ningún alumno con este código.') : L("No s'ha pogut fer la mostra.", 'No se ha podido hacer la muestra.'));
  modal(`<h3>${esc(r.subject)}</h3>${r.sample ? `<p class="t3" style="margin:0 0 8px">${L('Mostra amb dades inventades. Per veure la d’un alumne real, escriu-ne el codi.', 'Muestra con datos inventados. Para ver la de un alumno real, escribe su código.')}</p>` : ''}
    <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:10px"><input id="infCode" placeholder="${L("Codi d'alumne (opcional)", 'Código de alumno (opcional)')}" value="${esc(code || '')}" style="flex:1;min-width:160px">
      <select id="infKind"><option value="setmanal" ${kind === 'setmanal' ? 'selected' : ''}>${L('Setmanal', 'Semanal')}</option><option value="mensual" ${kind === 'mensual' ? 'selected' : ''}>${L('Mensual', 'Mensual')}</option></select>
      <select id="infLang"><option value="ca" ${lang === 'ca' ? 'selected' : ''}>CA</option><option value="es" ${lang === 'es' ? 'selected' : ''}>ES</option></select>
      <select id="infApp" title="${L('Mostra de quina app', 'Muestra de qué app')}"><option value="mates" ${app === 'mates' ? 'selected' : ''}>Numi Mates</option><option value="tech" ${app === 'tech' ? 'selected' : ''}>Numi Tech</option></select>
      <button class="btn" onclick="infPreview()">${L('Actualitza', 'Actualizar')}</button></div>
    <iframe id="infFrame" title="${L('Mostra de l’informe', 'Muestra del informe')}" style="width:100%;height:62vh;border:1px solid var(--line);border-radius:12px;background:#F3EFF7"></iframe>`, 'wide');
  $('#infFrame').srcdoc = r.html;
}
async function infTest() {
  const to = prompt(L('A quin correu envio la prova?', '¿A qué correo envío la prueba?'), localStorage.getItem('numi-inf-test') || '');
  if (!to) return;
  try { localStorage.setItem('numi-inf-test', to); } catch (e) { }
  const r = await mapi('inf_test', { to, kind: 'setmanal', lang: LANG });
  toast(r.ok ? L('Prova enviada.', 'Prueba enviada.') : r.error === 'resend' ? L('Falta la clau de Resend.', 'Falta la clave de Resend.') : L("No s'ha pogut enviar.", 'No se ha podido enviar.'));
}
async function infToggle() {
  const on = !INF.on;
  if (on && !(await confirmBox(L("Encendre l'informe a les famílies?", '¿Encender el informe a las familias?'), L("A partir del proper diumenge a les 18 h, totes les famílies que l'han confirmat rebran l'informe. Abans, mira'n la mostra.", 'A partir del próximo domingo a las 18 h, todas las familias que lo han confirmado recibirán el informe. Antes, mira la muestra.'), L('Encén', 'Encender'), false))) return;
  const r = await mapi('inf_set', { on });
  if (r.ok) { toast(on ? L('Informe encès.', 'Informe encendido.') : L('Informe apagat.', 'Informe apagado.')); infLoad(); } else toast(L("No s'ha pogut canviar.", 'No se ha podido cambiar.'));
}
async function vCorreus(arg) {
  if (arg) return vCorreu(arg);
  shell('correus', L('Correus', 'Correos'), `<div class="card pad t3">${L('Carregant…', 'Cargando…')}</div>`, { switcher: false });
  MLS = await mapi('list');
  if (MLS.error) return shell('correus', L('Correus', 'Correos'), `<div class="card">${emptyState('circle-alert', L("No s'han pogut carregar", 'No se han podido cargar'), MLS.error)}</div>`, { switcher: false });
  const warn = [!MLS.mail && L("Falta la clau de Resend (RESEND_API_KEY): no es pot enviar.", 'Falta la clave de Resend (RESEND_API_KEY): no se puede enviar.'), !MLS.cron && L('Falta CRON_SECRET: els correus programats no sortiran sols.', 'Falta CRON_SECRET: los correos programados no saldrán solos.')].filter(Boolean);
  shell('correus', L('Correus', 'Correos'), `
    ${warn.map(w => `<div class="card pad" style="border-color:var(--warn,#C98217);margin-bottom:12px">${ico('triangle-alert')} ${w}</div>`).join('')}
    <div class="card pad infcard" id="infcard">${L('Informe a les famílies: carregant…', 'Informe a las familias: cargando…')}</div>
    <div class="card kpis k3m">${mkpi(L('Enviats', 'Enviados'), MLS.list.filter(m => m.status === 'enviat').length, L(`${MLS.list.reduce((s, m) => s + (m.n_ok || 0), 0)} destinataris en total`, `${MLS.list.reduce((s, m) => s + (m.n_ok || 0), 0)} destinatarios en total`))}${mkpi(L('Programats', 'Programados'), MLS.list.filter(m => m.status === 'programat').length, '')}${mkpi(L('Baixes', 'Bajas'), MLS.baixes, L('no reben més correus', 'no reciben más correos'))}</div>
    <div class="sec-h" style="margin-top:20px"><h2>${L('Tots els correus', 'Todos los correos')}</h2></div>
    ${MLS.list.length ? `<div class="tw"><table><thead><tr><th>${L('Assumpte', 'Asunto')}</th><th>${L('Estat', 'Estado')}</th><th>${L('A qui', 'A quién')}</th><th>${L('Data', 'Fecha')}</th><th class="r">${L('Enviats', 'Enviados')}</th></tr></thead><tbody>
      ${MLS.list.map(m => `<tr onclick="location.hash='#/correus/${m.id}'"><td><b>${esc(m.subject || L('(sense assumpte)', '(sin asunto)'))}</b> <span class="t3">${m.lang.toUpperCase()}</span>${m.err ? `<br><small class="crit-t" style="color:var(--crit)">${esc(m.err)}</small>` : ''}</td><td><span class="chip ${MST[m.status][1]}">${tx(MST[m.status][0])}</span></td><td>${esc(audTxt(m.aud))}</td><td>${m.status === 'enviat' ? fdt(m.sent_at) : m.status === 'programat' ? `${ico('clock')} ${fdt(m.send_at)}` : fdt(m.updated_at)}</td><td class="r num">${m.n_total ? `${m.n_ok}/${m.n_total}${m.n_ko ? ` · <span class="crit-t" style="color:var(--crit)">${m.n_ko} ✗</span>` : ''}` : '—'}</td></tr>`).join('')}</tbody></table></div>`
      : `<div class="card">${emptyState('mail', L('Encara no hi ha cap correu', 'Aún no hay ningún correo'), L('Crea el primer: recordatoris, novetats, avisos… en HTML.', 'Crea el primero: recordatorios, novedades, avisos… en HTML.'), `<a class="btn primary" href="#/correus/nou">${ico('plus')}${L('Nou correu', 'Nuevo correo')}</a>`)}</div>`}`,
    { switcher: false, acts: `<a class="btn primary" href="#/correus/nou">${ico('plus')}${L('Nou correu', 'Nuevo correo')}</a>` });
  infLoad();
}
async function vCorreu(arg) {
  if (arg === 'nou') MED = { id: null, subject: '', html: MTPL, aud: { lang: 'tots' }, lang: LANG, status: 'esborrany' };
  else if (!MED || String(MED.id) !== String(arg)) { const r = await mapi('get', { id: +arg }); if (!r.mail) { location.hash = '#/correus'; return; } MED = r.mail; MED.aud = MED.aud || {}; }
  const ro = !['esborrany', 'programat'].includes(MED.status), a = MED.aud;
  const local = d => { const x = new Date(d - new Date().getTimezoneOffset() * 6e4); return x.toISOString().slice(0, 16); };
  shell('correus', MED.id ? L('Correu', 'Correo') : L('Nou correu', 'Nuevo correo'), `
    <a class="link" href="#/correus" style="display:inline-flex;gap:4px;align-items:center;margin-bottom:12px">${ico('chevron-left')}${L('Tots els correus', 'Todos los correos')}</a>
    ${MED.status !== 'esborrany' ? `<div class="card pad" style="margin-bottom:12px"><span class="chip ${MST[MED.status][1]}">${tx(MST[MED.status][0])}</span> ${MED.status === 'programat' ? L(`Sortirà el ${fdt(MED.send_at)}.`, `Saldrá el ${fdt(MED.send_at)}.`) : MED.status === 'enviat' ? L(`Enviat el ${fdt(MED.sent_at)} a ${MED.n_ok} de ${MED.n_total}.`, `Enviado el ${fdt(MED.sent_at)} a ${MED.n_ok} de ${MED.n_total}.`) : L(`${MED.n_ok} de ${MED.n_total} enviats; continua sol.`, `${MED.n_ok} de ${MED.n_total} enviados; continúa solo.`)}${MED.err ? `<br><span class="crit-t" style="color:var(--crit)">${esc(MED.err)}</span> <button class="btn sm" onclick="mResume()">${ico('refresh-cw')}${L('Torna-ho a provar', 'Reintentar')}</button>` : ''}</div>` : ''}
    <div class="grid12">
      <section class="c6"><div class="card pad" style="display:grid;gap:14px">
        <label class="field"><span>${L('Assumpte', 'Asunto')}</span><input id="msub" maxlength="200" value="${esc(MED.subject)}" ${ro ? 'disabled' : ''} oninput="MED.subject=this.value"></label>
        <div class="field"><span>${L('A qui', 'A quién')}</span><div style="display:grid;gap:6px;margin-top:4px">${MAUD.map(([k, t]) => `<label style="display:flex;gap:8px;align-items:center"><input type="checkbox" style="width:auto;height:auto" ${a[k] ? 'checked' : ''} ${ro ? 'disabled' : ''} onchange="MED.aud.${k}=this.checked;mCount()"> ${tx(t)}</label>`).join('')}</div></div>

        <div style="display:flex;gap:12px;flex-wrap:wrap"><label class="field" style="flex:1;min-width:160px"><span>${L('Idioma dels destinataris', 'Idioma de los destinatarios')}</span><select ${ro ? 'disabled' : ''} onchange="MED.aud.lang=this.value;mCount()">${[['tots', L('Tots', 'Todos')], ['ca', 'Català'], ['es', 'Castellano']].map(([v, t]) => `<option value="${v}" ${(a.lang || 'tots') === v ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
          <label class="field" style="flex:1;min-width:160px"><span>${L('Idioma del peu (baixa)', 'Idioma del pie (baja)')}</span><select ${ro ? 'disabled' : ''} onchange="MED.lang=this.value"><option value="ca" ${MED.lang !== 'es' ? 'selected' : ''}>Català</option><option value="es" ${MED.lang === 'es' ? 'selected' : ''}>Castellano</option></select></label></div>
        <p class="t3" id="mcount" style="margin:0">…</p>
        <label class="field"><span>HTML <small class="t3">· ${L('{{nom}} posa el nom de la persona (si el tenim) · el peu amb la baixa s\'afegeix sol', '{{nom}} pone el nombre de la persona (si lo tenemos) · el pie con la baja se añade solo')}</small></span><textarea id="mhtml" spellcheck="false" style="height:420px;padding:10px 12px;font:13px/1.5 ui-monospace,Menlo,monospace;white-space:pre" ${ro ? 'disabled' : ''} oninput="MED.html=this.value;clearTimeout(window._mpt);window._mpt=setTimeout(mPrev,300)">${esc(MED.html)}</textarea></label>
        ${ro ? '' : `<div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn" onclick="if(confirm('${L('Substituir el contingut per la plantilla?', '¿Sustituir el contenido por la plantilla?')}')){MED.html=MTPL;$('#mhtml').value=MTPL;mPrev()}">${L('Plantilla Numi', 'Plantilla Numi')}</button><button class="btn" onclick="mSave()">${ico('check')}${L('Desa', 'Guardar')}</button></div>`}
      </div></section>
      <section class="c6"><div class="sec-h"><h2>${L('Vista prèvia', 'Vista previa')}</h2><span class="r t3">${L('així es veurà', 'así se verá')}</span></div>
        <div class="card" style="padding:0;overflow:hidden"><iframe id="mprev" sandbox="allow-same-origin" style="width:100%;height:560px;border:0;background:#fff"></iframe></div>
        <div class="card pad" style="margin-top:12px;display:grid;gap:10px">
          <b>${L('Prova', 'Prueba')}</b><div style="display:flex;gap:8px"><input id="mto" type="email" placeholder="${L('el-teu@correu.com', 'tu@correo.com')}" value="${esc(store.get('numi-mail-test', ''))}"><button class="btn" onclick="mTest()">${ico('mail')}${L('Envia la prova', 'Enviar prueba')}</button></div>
          ${ro ? '' : `<hr style="width:100%"><b>${L('Enviament', 'Envío')}</b>
          <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center"><input id="mat" type="datetime-local" style="width:auto" value="${local(MED.send_at ? new Date(MED.send_at) : Date.now() + 3600e3)}"><button class="btn" onclick="mSchedule()">${ico('clock')}${MED.status === 'programat' ? L('Canvia la data', 'Cambiar la fecha') : L('Programa', 'Programar')}</button>${MED.status === 'programat' ? `<button class="btn" onclick="mCancel()">${L('Desprograma', 'Desprogramar')}</button>` : ''}</div>
          <button class="btn primary" onclick="mSendNow()">${ico('mail')}${L('Envia ara', 'Enviar ahora')}</button>`}
          <div style="display:flex;gap:8px;flex-wrap:wrap">${MED.id ? `<button class="btn sm" onclick="mDup()">${ico('copy')}${L('Duplica', 'Duplicar')}</button>` : ''}${MED.id && MED.status !== 'enviant' ? `<button class="btn sm danger" onclick="mDel()">${ico('trash-2')}${L('Esborra', 'Borrar')}</button>` : ''}</div>
        </div></section>
    </div>`, { switcher: false, fluid: true });
  mPrev(); mCount();
}
function mPrev() { const f = $('#mprev'); if (f) f.srcdoc = String(MED.html || '').replace(/\{\{\s*nom\s*\}\}/g, 'Moisés'); }
async function mCount() { const el = $('#mcount'); if (!el) return; el.textContent = L('Comptant destinataris…', 'Contando destinatarios…'); const r = await mapi('count', { aud: MED.aud }); if (!$('#mcount')) return; el.innerHTML = r.error ? esc(r.error) : `<b>${r.n}</b> ${L('destinataris', 'destinatarios')} ${L('(sense duplicats ni baixes)', '(sin duplicados ni bajas)')}${r.mostra && r.mostra.length ? `<br><small>${r.mostra.map(esc).join(', ')}${r.n > r.mostra.length ? '…' : ''}</small>` : ''}`; MED._n = r.n; }
async function mSave(quiet) {
  const r = await mapi('save', { id: MED.id, subject: MED.subject, html: MED.html, aud: MED.aud, lang: MED.lang });
  if (!r.ok) { toast(L("No s'ha pogut desar.", 'No se ha podido guardar.')); return false; }
  const nou = !MED.id; MED.id = r.id; if (!quiet) toast(L('Desat.', 'Guardado.')); if (nou) history.replaceState(null, '', '#/correus/' + r.id); return true;
}
async function mTest() {
  const to = $('#mto').value.trim(); if (!to) return $('#mto').focus(); store.set('numi-mail-test', to);
  const r = await mapi('test', { to, subject: MED.subject, html: MED.html, lang: MED.lang });
  toast(r.ok ? L(`Prova enviada a ${to}.`, `Prueba enviada a ${to}.`) : r.error === 'resend' ? L('Falta la clau de Resend.', 'Falta la clave de Resend.') : L("No s'ha pogut enviar la prova.", 'No se ha podido enviar la prueba.'));
}
async function mSchedule() {
  const v = $('#mat').value; if (!v) return; const at = new Date(v); if (at < Date.now() + 60e3) return toast(L('Tria una data i hora futures.', 'Elige una fecha y hora futuras.'));
  if (!(await mSave(true))) return;
  const r = await mapi('schedule', { id: MED.id, at: at.toISOString() });
  if (r.ok) { toast(L(`Programat per al ${fdt(at)}.`, `Programado para el ${fdt(at)}.`)); MED = null; location.hash = '#/correus'; } else toast(r.error === 'buit' ? L("Falta l'assumpte o el contingut.", 'Falta el asunto o el contenido.') : L("No s'ha pogut programar.", 'No se ha podido programar.'));
}
async function mSendNow() {
  if (!(await mSave(true))) return;
  await mCount();
  if (!await confirmBox(L(`Enviar ara a ${MED._n} ${MED._n === 1 ? 'persona' : 'persones'}?`, `¿Enviar ahora a ${MED._n} ${MED._n === 1 ? 'persona' : 'personas'}?`), L("Assumpte: «" + MED.subject + "». Un cop enviat no es pot desfer. Si no ho has fet, envia't primer una prova.", 'Asunto: «' + MED.subject + '». Una vez enviado no se puede deshacer. Si no lo has hecho, envíate antes una prueba.'), L('Envia', 'Enviar'), false)) return;
  toast(L('Enviant…', 'Enviando…'));
  const r = await mapi('send', { id: MED.id });
  if (r.ok) { toast(r.mail && r.mail.status === 'enviat' ? L(`Enviat a ${r.mail.n_ok} de ${r.mail.n_total}.`, `Enviado a ${r.mail.n_ok} de ${r.mail.n_total}.`) : L('Enviant: la resta sortirà en uns minuts.', 'Enviando: el resto saldrá en unos minutos.')); MED = null; location.hash = '#/correus'; }
  else toast(r.error === 'buit' ? L("Falta l'assumpte o el contingut.", 'Falta el asunto o el contenido.') : L("No s'ha pogut enviar.", 'No se ha podido enviar.'));
}
async function mCancel() { await mapi('cancel', { id: MED.id }); MED = null; location.hash = '#/correus'; }
async function mResume() { toast(L('Reprenent l\'enviament…', 'Reanudando el envío…')); await mapi('resume', { id: MED.id }); MED = null; vCorreus(); location.hash = '#/correus'; }
async function mDup() { const r = await mapi('dup', { id: MED.id }); if (r.ok) { MED = null; location.hash = '#/correus/' + r.id; } }
async function mDel() { if (!await confirmBox(L('Esborrar aquest correu?', '¿Borrar este correo?'), L("S'esborra l'esborrany o el registre de l'enviament.", 'Se borra el borrador o el registro del envío.'), L('Esborra', 'Borrar'))) return; await mapi('delete', { id: MED.id }); MED = null; location.hash = '#/correus'; }

/* ---------- Resum ---------- */
// capçalera del resum («l'aula viva»): salutació, la classe d'un cop d'ull (cada alumne amb el seu personatge i un halo
// segons com va) i les quatre coses que es fan cada dia, a un clic
const seatSt = r => r.reasons && r.reasons.some(x => x.sev === 'crit') ? 'crit' : r.reasons && r.reasons.length ? 'warn' : r.idle === 0 ? 'today' : r.act7 ? 'week' : 'none';
function todayHero() {
  const h = new Date().getHours(), nom = (ME && ME.nom ? ME.nom.split(' ')[0] : '');
  const hola = h < 14 ? L('Bon dia', 'Buenos días') : h < 21 ? L('Bona tarda', 'Buenas tardes') : L('Bona nit', 'Buenas noches');
  const dia = new Date().toLocaleDateString(LANG === 'es' ? 'es-ES' : 'ca-ES', { weekday: 'long', day: 'numeric', month: 'long' });
  const R = scope(), ord = { today: 0, week: 1, warn: 2, crit: 3, none: 4 };
  const seats = R.slice().sort((x, y) => ord[seatSt(x)] - ord[seatSt(y)] || x.name.localeCompare(y.name)), MAX = seats.length <= 32 ? 32 : 27, more = seats.length - MAX;
  const cnt = k => R.filter(r => seatSt(r) === k).length;
  const go = (href, ic, t, d) => `<a class="qa" href="${href}"><img class="qa-i" src="img/ic/${ic}.webp" alt=""><span><b>${t}</b><small>${d}</small></span><i class="qa-go">${ico('chevron-right')}</i></a>`;
  return `<section class="bento-top"><div class="b-hero"><div class="b-hero-h"><span class="eyebrow">${esc(dia)}</span><h2>${esc(hola)}${nom ? ', ' + esc(nom) : ''}</h2><p>${esc(G ? scopeName() : L('La teva classe, d\'un cop d\'ull', 'Tu clase, de un vistazo'))}</p></div>
      <div class="aula">${seats.slice(0, MAX).map((r, i) => `<a class="seat s-${seatSt(r)}" style="--d:${i * 28}ms" href="#/alumnes/${encodeURIComponent(r.code)}" title="${esc(r.name)} · ${esc(ago(r.last_day))}">${avatar(r, 'xl')}<span>${esc(String(r.name).split(' ')[0])}</span></a>`).join('')}${more > 0 ? `<a class="seat more" href="#/alumnes"><span class="av xl">+${more}</span><span>${L('tots', 'todos')}</span></a>` : ''}</div>
      <div class="aula-l"><span><i class="s-today"></i>${L('Avui', 'Hoy')} · ${cnt('today')}</span><span><i class="s-week"></i>${L('Aquesta setmana', 'Esta semana')} · ${cnt('week')}</span><span><i class="s-warn"></i>${L('Vigilar', 'Vigilar')} · ${cnt('warn')}</span><span><i class="s-crit"></i>${L('Cal atenció', 'Necesita atención')} · ${cnt('crit')}</span></div></div>
    <div class="b-qa">${go('#/directe', 'bolt', L('Classe en directe', 'Clase en directo'), L('Qui treballa ara mateix', 'Quién trabaja ahora mismo'))}
      ${go('#/batalles', 'swords', L('Batalla', 'Batalla'), L('Un repte per a tota la classe', 'Un reto para toda la clase'))}
      ${go('#/tasques', 'target', L('Tasca', 'Tarea'), L('Deures per a casa', 'Deberes para casa'))}
      ${go('#/grups', 'school', L('Alumnes', 'Alumnos'), L('Afegeix-ne o imprimeix targetes', 'Añade o imprime tarjetas'))}</div></section>`;
}
// anell de progrés per als indicadors
const ring = (pct, cls = '') => { const p = Math.max(0, Math.min(100, pct || 0)), c = 2 * Math.PI * 22; return `<svg class="ring ${cls}" viewBox="0 0 52 52" aria-hidden="true"><circle cx="26" cy="26" r="22" class="rt"/><circle cx="26" cy="26" r="22" class="rv" stroke-dasharray="${(c * p / 100).toFixed(1)} ${c.toFixed(1)}"/></svg>`; };
function vResum() {
  const R = scope(), n = R.length;
  const a7 = R.filter(r => r.act7).length, p7 = R.filter(r => r.actPrev7).length, dA = a7 - p7;
  const ans = R.reduce((s, r) => s + (r.answers || 0), 0), cor = R.reduce((s, r) => s + (r.correct || 0), 0);
  const ex = R.flatMap(r => r.exams), exOk = ex.filter(x => (x.best || 0) >= 75).length;
  const att = R.filter(r => r.sev).sort((a, b) => b.sev - a.sev || (b.idle || 0) - (a.idle || 0) || a.name.localeCompare(b.name));
  const kpi = (l, v, m, cls = '', ic = '', viz = '') => `<div class="kpi ${ic || viz ? 'has-ic' : ''} ${viz ? 'has-ring' : ''}">${viz ? `<span class="kpi-viz">${viz}<img src="img/ic/${ic}.webp" alt=""></span>` : ic ? `<img class="kpi-ic" src="img/ic/${ic}.webp" alt="">` : ''}<span class="kpi-l">${l}</span><span class="kpi-v ${cls}">${v}</span><span class="kpi-m">${m}</span></div>`;
  const byDay = Array.from({ length: 14 }, (_, i) => R.filter(r => r.d14[i]).length), mx = Math.max(1, n);
  const avg = Math.round(byDay.reduce((s, x) => s + x, 0) / 14);
  const sentRows = Object.keys(SENT).map(k => { const b = { good: 0, warn: 0, crit: 0, none: 0 }; let c = 0, t = 0; R.forEach(r => { const s = r.sent[k]; b[band(s.pct, s.t)]++; c += s.c; t += s.t; }); return { k, b, pct: t ? Math.round(100 * c / t) : null }; });
  const units = {}; R.forEach(r => r.exams.forEach(x => { const u = units[x.uid] ||= { ok: 0, ko: 0 }; (x.best >= 75 ? u.ok++ : u.ko++); }));
  const mx2 = mixed(R), topU = Object.entries(units).sort((a, b) => (b[1].ok + b[1].ko) - (a[1].ok + a[1].ko)).slice(0, 3);
  const w = v => `${n ? v / n * 100 : 0}%`;
  // altes noves (sobretot les online: web, anuncis…); a l'admin li surten al resum
  const nous = R.filter(r => r.newd != null && r.newd <= 7), nous30 = R.filter(r => r.newd != null && r.newd <= 30).length, nOn = nous.filter(r => r.online).length;
  const last = R.filter(r => r.alta).sort((a, b) => b.alta.localeCompare(a.alta) || a.name.localeCompare(b.name)).slice(0, 8);
  const showNew = ADMIN && G !== '' ? G === 'online' : ADMIN;
  if (!n) return shell('resum', L('Resum', 'Resumen'), emptyState('users', L('Encara no hi ha alumnes', 'Aún no hay alumnos'), L('Crea un grup i comparteix el codi amb la classe.', 'Crea un grupo y comparte el código con la clase.'), `<a class="btn" href="#/grups">${L('Ves als grups', 'Ir a los grupos')}</a>`));
  if (techScope()) return vResumTech(R, { kpi, a7, p7, dA, att, byDay, mx, avg });
  shell('resum', L('Resum', 'Resumen'), `${todayHero()}
    <div class="card kpis ${showNew ? 'k5' : ''}">
      ${showNew ? kpi(L('Altes noves (7 dies)', 'Altas nuevas (7 días)'), nous.length, `<a href="#/alumnes?f=nous">${G === 'online' ? L(`${nous30} en 30 dies`, `${nous30} en 30 días`) : L(`${nOn} online · ${nous.length - nOn} en grup`, `${nOn} online · ${nous.length - nOn} en grupo`)}</a>`, '', 'party') : ''}
      ${kpi(L('Actius aquesta setmana', 'Activos esta semana'), `${a7} <span class="t3" style="font-size:18px;font-weight:600">/ ${n}</span>`, p7 || a7 ? `${ico(dA >= 0 ? 'trending-up' : 'trending-down', dA >= 0 ? 'up' : 'down')}${dA >= 0 ? '+' : ''}${dA} ${L('respecte la setmana passada', 'respecto a la semana pasada')}` : L('Encara sense activitat', 'Aún sin actividad'), '', 'fire', ring(n ? a7 / n * 100 : 0))}
      ${kpi(L('Precisió mitjana', 'Precisión media'), ans ? Math.round(100 * cor / ans) + ' %' : '—', `${L("des de l'inici", 'desde el inicio')} · ${ans.toLocaleString(LANG)} ${L('respostes', 'respuestas')}`, '', 'target', ring(ans ? 100 * cor / ans : 0, 'good'))}
      ${kpi(L('Porta del Cavaller', 'Puerta del Caballero'), ex.length ? Math.round(100 * exOk / ex.length) + ' %' : '—', ex.length ? `${exOk} ${L('de', 'de')} ${ex.length} ${L('portes superades', 'puertas superadas')}` : L('Encara ningú no hi ha arribat', 'Aún nadie ha llegado'), '', 'castle', ring(ex.length ? 100 * exOk / ex.length : 0, 'gold'))}
      ${kpi(L('Necessiten atenció', 'Necesitan atención'), att.length, att.length ? `<a href="#/alumnes?f=att">${L('Veure la llista', 'Ver la lista')}</a>` : L('Tot en ordre', 'Todo en orden'), att.length ? 'crit' : '', att.length ? 'worried' : 'good')}
    </div>
    <div class="grid12">
      <section class="c8" id="att"><div class="sec-h"><h2>${L('Necessiten atenció', 'Necesitan atención')}</h2>${ADMIN && R.some(r => r.online) ? `<small>${L('alumnes en grup', 'alumnos en grupo')}</small>` : ''}</div><div class="card">
        ${att.length ? `<ul class="alist">${att.slice(0, 8).map(r => `<li onclick="location.hash='#/alumnes/${encodeURIComponent(r.code)}'">${avatar(r)}<div class="who"><b>${esc(r.name)}${!G && r.grup_id ? ` <span class="t3" style="font-weight:400">· ${esc(gName(r.grup_id))}</span>` : ''}</b><div class="why">${r.reasons.slice(0, 2).map(x => `<span><i class="dot ${x.sev}"></i>${esc(x.txt)}</span>`).join('')}</div></div><span class="when">${ago(r.last_day)}</span>${ico('chevron-right', 't3')}</li>`).join('')}</ul>
          ${att.length > 8 ? `<div class="card-foot"><a href="#/alumnes?f=att">${L(`Mostra'ls tots (${att.length})`, `Mostrarlos todos (${att.length})`)}</a></div>` : ''}`
          : emptyState('check', L('Tot en ordre', 'Todo en orden'), L('Cap alumne no necessita atenció ara mateix.', 'Ningún alumno necesita atención ahora mismo.'))}</div></section>
      <section class="c4"><div class="sec-h"><h2>${L('Activitat', 'Actividad')}</h2><small>${L('14 dies', '14 días')}</small></div><div class="card pad">
        <div class="bars14">${byDay.map((v, i) => { const d = new Date(Date.now() - (13 - i) * DAY), we = d.getDay() === 0 || d.getDay() === 6; return `<i class="${i === 13 ? 'today' : we ? 'we' : ''}" style="height:${v / mx * 100}%" title="${fdate(iso(d))} · ${v} ${L('alumnes', 'alumnos')}"></i>`; }).join('')}</div>
        <div class="bars14-x"><span>${fdate(dayN(13))}</span>${'<span></span>'.repeat(5)}<span>${fdate(dayN(7))}</span>${'<span></span>'.repeat(6)}<span>${L('avui', 'hoy')}</span></div>
        <p class="t3" style="margin:12px 0 0;font-size:12.5px">${L('Mitjana', 'Media')}: ${avg} ${L('alumnes/dia', 'alumnos/día')}</p></div></section>
      ${showNew && last.length ? `<section class="c12"><div class="sec-h"><h2>${L('Últimes altes', 'Últimas altas')}</h2><a class="r" href="#/alumnes?f=nous">${L('Veure-les totes', 'Verlas todas')}</a></div><div class="tw nw"><table><thead><tr><th>${L('Alumne', 'Alumno')}</th><th>${L('Alta', 'Alta')}</th><th>${L('On és', 'Dónde está')}</th><th class="hide-sm">App</th><th class="hide-sm">${L('Pla', 'Plan')}</th><th class="r">${L('Lliçons', 'Lecciones')}</th><th class="r hide-sm">${L('Última activitat', 'Última actividad')}</th></tr></thead><tbody>
        ${last.map(r => `<tr onclick="location.hash='#/alumnes/${encodeURIComponent(r.code)}'"><td><div class="nm">${avatar(r)}<div><b>${esc(r.name)}</b><small>${r.username ? '@' + esc(r.username) : esc(r.code)}</small></div></div></td><td>${altaTxt(r)} <small class="t3">${altaAgo(r)}</small></td><td>${r.online ? `<span class="orig on">${L('Online', 'Online')}</span>` : esc(gName(r.grup_id))}</td><td class="hide-sm">${esc(APPN[APPS_OF(r)])}</td><td class="hide-sm">${plaChip(r)}</td><td class="r num">${r.lessons}</td><td class="r hide-sm ${r.idle == null || r.idle > 7 ? 't3' : ''}">${ago(r.last_day)}</td></tr>`).join('')}</tbody></table></div></section>` : ''}
      <section class="c7"><div class="sec-h"><h2>${L('Sentits del currículum', 'Sentidos del currículo')}</h2><small>Decret 175/2022 · ${L("des de l'inici", 'desde el inicio')}</small></div><div class="card pad">
        <div class="legend">${['good', 'warn', 'crit', 'none'].map(b => `<span><i class="dot ${b}"></i>${tx(BAND[b])}</span>`).join('')}</div>
        ${sentRows.map(s => `<div class="srow" onclick="location.hash='#/informes/sentits'"><span>${tx(SENT[s.k][0])}</span><div class="sbar">${['good', 'warn', 'crit', 'none'].map(b => s.b[b] ? `<i class="${b}" style="width:${w(s.b[b])}" title="${tx(BAND[b])}: ${s.b[b]}"></i>` : '').join('')}</div><b class="num">${s.pct == null ? '—' : s.pct + ' %'}</b></div>`).join('')}</div></section>
      <section class="c5"><div class="sec-h"><h2>${L('Porta del Cavaller', 'Puerta del Caballero')}</h2><a class="r" href="#/informes/porta">${L('Totes les unitats', 'Todas las unidades')}</a></div><div class="card pad">
        ${topU.length ? topU.map(([uid, u]) => { const no = Math.max(0, n - u.ok - u.ko); return `<div style="display:grid;gap:6px;margin-bottom:14px"><div style="display:flex;justify-content:space-between;gap:8px"><span>${esc(unitName(uid, mx2))}</span><b class="num">${u.ok}/${n}</b></div><div class="sbar"><i class="good" style="width:${w(u.ok)}"></i><i class="crit" style="width:${w(u.ko)}"></i><i class="none" style="width:${w(no)}"></i></div></div>`; }).join('') + `<div class="legend" style="margin:0"><span><i class="dot good"></i>${L('Superada', 'Superada')}</span><span><i class="dot crit"></i>${L('No superada', 'No superada')}</span><span><i class="dot"></i>${L('Sense intentar', 'Sin intentar')}</span></div>`
          : `<p class="t3" style="margin:0">${L('Encara ningú no ha arribat a cap porta.', 'Aún nadie ha llegado a ninguna puerta.')}</p>`}</div></section>
    </div>`);
}
// el resum d'un grup de Numi Tech: sessions, progrés, projectes, on és cada alumne i com va cada unitat
function vResumTech(R, { kpi, a7, p7, dA, att, byDay, mx, avg }) {
  const n = R.length, trs = R.map(r => r.tr).filter(Boolean), T = typeof TECH_T !== 'undefined' ? TECH_T : null;
  const done = trs.reduce((a, t) => a + t.done, 0), wk = trs.reduce((a, t) => a + t.wk, 0), proj = R.reduce((a, r) => a + r.tech_port.length, 0);
  const avgP = trs.length ? Math.round(100 * trs.reduce((a, t) => a + t.done / (t.ready || t.total), 0) / trs.length) : null;
  const cs = [...new Set(trs.map(t => t.c))];
  // unitats del curs (o dels cursos): quants alumnes l'han acabada, quants hi són i quants no hi han arribat
  const units = T ? cs.flatMap(c => [...new Set(Object.values(T.s).filter(x => x.c === c).map(x => x.u))].map(u => {
    const ids = Object.entries(T.s).filter(([, x]) => x.c === c && x.u === u).map(([id]) => id), rs = R.filter(r => r.tr && r.tr.c === c);
    const fin = rs.filter(r => ids.every(id => r.tech.s[id] && r.tech.s[id].done)).length, en = rs.filter(r => ids.some(id => r.tech.s[id])).length - fin;
    return { c, u, t: tx(T.units[c + ':' + u] || ''), fin, en, no: rs.length - fin - en, tot: rs.length, prep: ids.every(id => T.s[id].prep) };
  })) : [];
  const w = (v, t) => `${t ? v / t * 100 : 0}%`, byP = R.slice().sort((a, b) => ((b.tr && b.tr.done) || 0) - ((a.tr && a.tr.done) || 0) || a.name.localeCompare(b.name));
  shell('resum', L('Resum', 'Resumen'), `${todayHero()}
    <div class="card kpis k5">
      ${kpi(L('Actius aquesta setmana', 'Activos esta semana'), `${a7} <span class="t3" style="font-size:18px;font-weight:600">/ ${n}</span>`, p7 || a7 ? `${ico(dA >= 0 ? 'trending-up' : 'trending-down', dA >= 0 ? 'up' : 'down')}${dA >= 0 ? '+' : ''}${dA} ${L('respecte la setmana passada', 'respecto a la semana pasada')}` : L('Encara sense activitat', 'Aún sin actividad'))}
      ${kpi(L('Sessions fetes', 'Sesiones hechas'), done, L(`${wk} aquesta setmana`, `${wk} esta semana`))}
      ${kpi(L('Progrés mitjà', 'Progreso medio'), avgP == null ? '—' : avgP + ' %', cs.length === 1 && T ? esc(tx(T.courses[cs[0]].n)) : L('del curs de cada alumne', 'del curso de cada alumno'))}
      ${kpi(L('Projectes', 'Proyectos'), proj, L('desats al portafoli', 'guardados en el portafolio'))}
      ${kpi(L('Necessiten atenció', 'Necesitan atención'), att.length, att.length ? `<a href="#/alumnes?f=att">${L('Veure la llista', 'Ver la lista')}</a>` : L('Tot en ordre', 'Todo en orden'), att.length ? 'crit' : '')}
    </div>
    <div class="grid12">
      <section class="c8"><div class="sec-h"><h2>${L('On és cada alumne', 'Dónde está cada alumno')}</h2><a class="r" href="#/alumnes">${L('Usuaris i contrasenyes', 'Usuarios y contraseñas')}</a></div><div class="tw nw"><table><thead><tr><th>${L('Alumne', 'Alumno')}</th><th>${L('Progrés', 'Progreso')}</th><th class="hide-sm">${L('On és', 'Dónde está')}</th><th class="r hide-sm">${L('Última activitat', 'Última actividad')}</th></tr></thead><tbody>
        ${byP.map(r => `<tr onclick="location.hash='#/alumnes/${encodeURIComponent(r.code)}'"><td><div class="nm">${avatar(r)}<div><b>${esc(r.name)}</b><small class="mono">${r.username ? esc(r.username) : esc(r.code)}</small></div></div></td><td class="c-tprog">${tProgHTML(r.tr)}</td><td class="hide-sm">${tNowHTML(r.tr)}</td><td class="r hide-sm ${r.idle == null || r.idle > 7 ? 't3' : ''}">${ago(r.last_day)}</td></tr>`).join('')}</tbody></table></div></section>
      <section class="c4"><div class="sec-h"><h2>${L('Activitat', 'Actividad')}</h2><small>${L('14 dies', '14 días')}</small></div><div class="card pad">
        <div class="bars14">${byDay.map((v, i) => { const d = new Date(Date.now() - (13 - i) * DAY), we = d.getDay() === 0 || d.getDay() === 6; return `<i class="${i === 13 ? 'today' : we ? 'we' : ''}" style="height:${v / mx * 100}%" title="${fdate(iso(d))} · ${v} ${L('alumnes', 'alumnos')}"></i>`; }).join('')}</div>
        <div class="bars14-x"><span>${fdate(dayN(13))}</span>${'<span></span>'.repeat(5)}<span>${fdate(dayN(7))}</span>${'<span></span>'.repeat(6)}<span>${L('avui', 'hoy')}</span></div>
        <p class="t3" style="margin:12px 0 0;font-size:12.5px">${L('Mitjana', 'Media')}: ${avg} ${L('alumnes/dia', 'alumnos/día')}</p></div>
        <div class="sec-h" style="margin-top:20px"><h2>${L('Necessiten atenció', 'Necesitan atención')}</h2></div><div class="card">
        ${att.length ? `<ul class="alist">${att.slice(0, 6).map(r => `<li onclick="location.hash='#/alumnes/${encodeURIComponent(r.code)}'">${avatar(r)}<div class="who"><b>${esc(r.name)}</b><div class="why">${r.reasons.slice(0, 2).map(x => `<span><i class="dot ${x.sev}"></i>${esc(x.txt)}</span>`).join('')}</div></div>${ico('chevron-right', 't3')}</li>`).join('')}</ul>`
          : emptyState('check', L('Tot en ordre', 'Todo en orden'), L('Cap alumne no necessita atenció ara mateix.', 'Ningún alumno necesita atención ahora mismo.'))}</div></section>
      ${units.length ? `<section class="c12"><div class="sec-h"><h2>${L('Unitats', 'Unidades')}</h2><small>${L("quants alumnes l'han acabada, hi són o encara no hi han arribat", 'cuántos alumnos la han acabado, están en ella o aún no han llegado')}</small></div><div class="card pad">
        <div class="legend">${[['good', L('Acabada', 'Acabada')], ['warn', L('Hi és', 'Está en ella')], ['none', L('Encara no', 'Aún no')]].map(([b, t]) => `<span><i class="dot ${b}"></i>${t}</span>`).join('')}</div>
        ${units.map(u => `<div class="srow tunit ${u.prep ? 'prep' : ''}"><span><b class="num">${cs.length > 1 && T ? esc(tx(T.courses[u.c].n)) + ' · ' : ''}U${u.u}</b> ${esc(u.t)}${u.prep ? ` <small class="t3">· ${L('en preparació', 'en preparación')}</small>` : ''}</span><div class="sbar">${u.fin ? `<i class="good" style="width:${w(u.fin, u.tot)}" title="${L('Acabada', 'Acabada')}: ${u.fin}"></i>` : ''}${u.en ? `<i class="warn" style="width:${w(u.en, u.tot)}" title="${L('Hi és', 'Está en ella')}: ${u.en}"></i>` : ''}${u.no ? `<i class="none" style="width:${w(u.no, u.tot)}"></i>` : ''}</div><b class="num">${u.fin}/${u.tot}</b></div>`).join('')}</div></section>` : ''}
    </div>`);
}
// pantalles buides amb la icona 3D de l'app (si n'hi ha una que hi encaixi) i, quan tot va bé, en Numi content
const EMPTY_3D = { 'building-2': 'school', 'chart-column': 'chart', check: 'good', 'circle-alert': 'worried', 'clipboard-check': 'target', globe: 'map', 'graduation-cap': 'cap', 'grid-3x3': 'puzzle', inbox: 'envelope', 'layout-grid': 'puzzle', 'lock-open': 'unlock', mail: 'envelope', repeat: 'refresh', school: 'school', search: 'magnifier', swords: 'swords', 'trending-up': 'chart', users: 'person' };
const emptyState = (ic, t, m, extra = '') => `<div class="empty">${ic === 'check' ? '<img class="empty-ch" src="img/chars/numi-happy.webp" alt="">' : EMPTY_3D[ic] ? `<img class="empty-ic" src="img/ic/${EMPTY_3D[ic]}.webp" alt="">` : ico(ic)}<b>${t}</b><span>${m}</span>${extra}</div>`;

/* ---------- Alumnes ----------
   Taula amb filtres, data d'alta i selecció múltiple (accions en bloc a la barra de sota).
   Amb molts alumnes online es pinta per pàgines (PAGE files i «Mostra'n més»). */
const PAGE = 150;
let AF = { f: 'all', q: '', lv: '', app: '', pla: '', org: '', sort: ['sev', -1], n: PAGE, compact: store.get('numi-profe-compact', '') === '1' };
let SEL = new Set(), SEL_LAST = null;
const APPS_OF = r => r.variant || 'mates';
const AFILT = () => [['all', L('Tots', 'Todos')], ['att', L('Necessiten atenció', 'Necesitan atención')], ['nous', L('Nous (7 dies)', 'Nuevos (7 días)')], ['idle', L('Sense activitat', 'Sin actividad')], ['new', L('Sense començar', 'Sin empezar')]];
const afMatch = (r, f) => f === 'all' || (f === 'att' && r.sev) || (f === 'nous' && r.newd != null && r.newd <= 7) || (f === 'idle' && (r.idle == null || r.idle > 7)) || (f === 'new' && !r.started);
const plaOf = r => r.grup_id || r.pla === 'escola' ? 'escola' : r.premium ? 'premium' : 'free';
const PLA_T = { free: 'Gratuït|Gratuito', premium: 'Premium|Premium', escola: 'Escola|Escuela' };
const plaChip = r => { const k = plaOf(r); return `<span class="chip ${{ free: 'none', premium: 'gold', escola: 'blue' }[k]}">${tx(PLA_T[k])}</span>`; };
const altaTxt = r => !r.alta ? '—' : `${fdate(r.alta)}${r.alta.slice(0, 4) !== TODAY.slice(0, 4) ? ' ' + r.alta.slice(0, 4) : ''}`;
const altaAgo = r => r.newd == null ? '' : r.newd <= 0 ? L('avui', 'hoy') : r.newd === 1 ? L('ahir', 'ayer') : L(`fa ${r.newd} dies`, `hace ${r.newd} días`);
function vAlumnes() {
  const qs = new URLSearchParams(location.hash.split('?')[1] || ''); if (qs.get('f')) { AF.f = qs.get('f'); if (AF.f === 'nous') AF.sort = ['alta', -1]; history.replaceState(null, '', '#/alumnes'); }
  const R = scope(), counts = Object.fromEntries(AFILT().map(([k]) => [k, R.filter(r => afMatch(r, k)).length]));
  const lvls = [...new Set(R.map(r => r.course).filter(x => x != null))].sort((a, b) => a - b), apps = [...new Set(R.map(APPS_OF))];
  const sel = (k, all, opts) => `<select style="width:auto" aria-label="${all}" onchange="AF.${k}=this.value;AF.n=PAGE;drawTable()"><option value="">${all}</option>${opts.map(([v, t]) => `<option value="${v}" ${String(v) === AF[k] ? 'selected' : ''}>${t}</option>`).join('')}</select>`;
  const mixGroups = ADMIN && !G && R.some(r => r.online) && R.some(r => !r.online);
  shell('alumnes', G === 'online' ? L('Alumnes online', 'Alumnos online') : L('Alumnes', 'Alumnos'), `
    ${G === 'online' ? `<p class="t2 intro">${L("S'han registrat sols a l'app (web, anuncis…) i no són a cap grup ni tenen docent. Els pots assignar a un grup, donar de baixa o esborrar marcant-los a la llista.", 'Se han registrado solos en la app (web, anuncios…) y no están en ningún grupo ni tienen docente. Puedes asignarlos a un grupo, darlos de baja o borrarlos marcándolos en la lista.')}</p>` : ''}
    <div class="toolbar"><div class="search">${ico('search')}<input id="q" placeholder="${L('Cerca per nom, usuari o codi', 'Busca por nombre, usuario o código')}" value="${esc(AF.q)}" oninput="AF.q=this.value;AF.n=PAGE;clearTimeout(window._qt);window._qt=setTimeout(drawTable,120)"><span class="kbd">/</span></div>
      <span class="seg">${AFILT().filter(([k]) => !(k === 'att' && G === 'online')).map(([k, t]) => `<button class="${AF.f === k ? 'on' : ''}" onclick="AF.f='${k}';AF.n=PAGE;${k === 'nous' ? "AF.sort=['alta',-1];" : ''}vAlumnes()">${t}<b>${counts[k]}</b></button>`).join('')}</span>
      ${lvls.length > 1 ? sel('lv', L('Tots els nivells', 'Todos los niveles'), lvls.map(l => [l, curs(l)])) : ''}
      ${apps.length > 1 ? sel('app', L('Totes les apps', 'Todas las apps'), ['mates', 'pro', 'ment', 'tech'].filter(a => apps.includes(a)).map(a => [a, APPN[a]])) : ''}
      ${ADMIN ? sel('pla', L('Tots els plans', 'Todos los planes'), Object.entries(PLA_T).map(([k, t]) => [k, tx(t)])) : ''}
      ${mixGroups ? sel('org', L('Online i en grup', 'Online y en grupo'), [['online', L('Només online', 'Solo online')], ['grup', L('Només en grup', 'Solo en grupo')]]) : ''}
      <select class="only-sm" style="width:auto" aria-label="${L('Ordena', 'Ordena')}" onchange="const [k,d]=this.value.split(',');AF.sort=[k,+d];drawTable()">${[['sev,-1', L('Primer, qui necessita atenció', 'Primero, quien necesita atención')], ['alta,-1', L('Alta més recent', 'Alta más reciente')], ['alta,1', L('Alta més antiga', 'Alta más antigua')], ['name,1', L('Per nom', 'Por nombre')], ['last,-1', L('Activitat més recent', 'Actividad más reciente')], ['last,1', L('Més dies sense entrar', 'Más días sin entrar')], ['acc,-1', L('Precisió més alta', 'Precisión más alta')], ['acc,1', L('Precisió més baixa', 'Precisión más baja')], ['les,-1', L('Més lliçons', 'Más lecciones')]].map(([v, t]) => `<option value="${v}" ${AF.sort.join(',') === v ? 'selected' : ''}>${t}</option>`).join('')}</select>
      <span class="count" id="cnt"></span>
      <span class="r">${ADMIN ? `<button class="btn" onclick="selTests()" title="${L('Marca els alumnes de mostra i de prova', 'Marca los alumnos de muestra y de prueba')}">${ico('list-filter')}<span>${L('Mostra i proves', 'Muestra y pruebas')}</span></button>` : ''}<button class="ib hide-sm ${AF.compact ? 'on' : ''}" title="${L('Compacte', 'Compacto')}" onclick="AF.compact=!AF.compact;store.set('numi-profe-compact',AF.compact?'1':'');drawTable()">${ico('rows-3')}</button><button class="btn" id="pwall" onclick="passAll()" title="${L("Mostra la contrasenya de tots els alumnes de la llista", 'Mostrar la contraseña de todos los alumnos de la lista')}">${ico(PASS_ON ? 'eye-off' : 'eye')}<span>${PASS_ON ? L('Amaga les contrasenyes', 'Ocultar las contraseñas') : L('Mostra les contrasenyes', 'Mostrar las contraseñas')}</span></button><button class="btn" onclick="accessCards(filtered())" title="${L("Imprimeix les targetes d'accés dels alumnes de la llista", 'Imprimir las tarjetas de acceso de los alumnos de la lista')}">${ico('printer')}<span>${L("Targetes d'accés", 'Tarjetas de acceso')}</span></button><button class="btn" onclick="csvResum()">${ico('download')}<span>${L('Exporta CSV', 'Exporta CSV')}</span></button></span></div>
    <div id="tbl"></div><div id="selbar"></div>`, { fluid: true });
  drawTable();
}
function filtered() {
  const q = AF.q.trim().toLowerCase();
  let R = scope().filter(r => afMatch(r, AF.f) && (!AF.lv || String(r.course) === AF.lv) && (!AF.app || APPS_OF(r) === AF.app || r.apps.includes(AF.app)) && (!AF.pla || plaOf(r) === AF.pla)
    && (!AF.org || (AF.org === 'online') === r.online) && (!q || (r.name + ' ' + (r.username || '') + ' ' + r.code).toLowerCase().includes(q)));
  const [k, d] = AF.sort, val = r => ({ sev: r.sev * 1e6 + Math.min(r.idle ?? 999, 999), name: r.name.toLowerCase(), course: r.course, alta: r.alta || '', last: -(r.idle ?? 1e4), act: r.act14, les: r.lessons, acc: r.acc ?? -1, evo: r.lt ? r.lt.pct : -1, gate: r.exams[0] ? r.exams[0].best : -1, tprog: r.tr ? r.tr.done : -1, user: r.username || '~' })[k];
  return R.sort((a, b) => { const x = val(a), y = val(b); return (x > y ? 1 : x < y ? -1 : a.name.localeCompare(b.name)) * (k === 'name' ? -d : d); });
}
function drawTable() {
  const R = filtered(), q = AF.q.trim(), shown = R.slice(0, AF.n), TT = techScope();
  $('#cnt').textContent = `${R.length} ${R.length === 1 ? L('alumne', 'alumno') : L('alumnes', 'alumnos')}`;
  const th = (k, t, cls = '') => `<th class="s ${cls} ${AF.sort[0] === k ? 'on' : ''}" onclick="AF.sort=['${k}',AF.sort[0]==='${k}'?-AF.sort[1]:-1];drawTable()" aria-sort="${AF.sort[0] === k ? ((k === 'name' ? -AF.sort[1] : AF.sort[1]) < 0 ? 'descending' : 'ascending') : 'none'}">${t} ${ico('chevron-down')}</th>`;
  const sevDot = r => `<i class="dot ${r.sev === 2 ? 'crit' : r.sev ? 'warn' : ''}" style="${r.sev ? '' : 'visibility:hidden'}"></i>`;
  const where = r => r.online ? G === 'online' ? '' : `<span class="orig on">${L('Online', 'Online')}</span>` : !G ? esc(gName(r.grup_id)) : '';
  const nSel = R.filter(r => SEL.has(r.code)).length;
  $('#tbl').innerHTML = !scope().length ? `<div class="card">${G === 'online' ? emptyState('globe', L('Cap alumne online', 'Ningún alumno online'), L("Aquí sortiran els que es registrin sols a l'app.", 'Aquí saldrán los que se registren solos en la app.')) : emptyState('users', L('Encara no hi ha alumnes', 'Aún no hay alumnos'), L('Comparteix el codi del grup perquè els alumnes hi entrin.', 'Comparte el código del grupo para que los alumnos entren.'), `<a class="btn" href="#/grups">${L('Ves als grups', 'Ir a los grupos')}</a>`)}</div>`
    : `<div class="tw al ${AF.compact ? 'compact' : ''} ${TT ? 'tt' : ''}"><table><thead><tr><th class="c-ck"><label class="ck" title="${L('Selecciona tots els de la llista', 'Selecciona todos los de la lista')}"><input type="checkbox" ${nSel && nSel === R.length ? 'checked' : ''} onchange="selAll(this.checked)" aria-label="${L('Selecciona-ho tot', 'Seleccionar todo')}"></label></th>${th('name', L('Alumne', 'Alumno'), 'stick')}${th('user', L('Usuari i contrasenya', 'Usuario y contraseña'), TT ? '' : 'hide-md')}${TT
      ? `<th class="hide-sm">${L('Curs', 'Curso')}</th>${th('tprog', L('Progrés', 'Progreso'))}<th class="hide-md">${L('On és', 'Dónde está')}</th>${th('last', L('Última activitat', 'Última actividad'), 'r')}${th('act', L('Dies actius (14 d)', 'Días activos (14 d)'), 'hide-xl')}`
      : `${th('alta', L('Alta', 'Alta'))}${th('course', L('Nivell', 'Nivel'), 'hide-sm')}${ADMIN ? `<th class="hide-md">${L('Pla', 'Plan')}</th>` : ''}${th('last', L('Última activitat', 'Última actividad'), 'r')}${th('act', L('Dies actius (14 d)', 'Días activos (14 d)'), 'hide-xl')}${th('les', L('Lliçons', 'Lecciones'), 'r hide-lg')}${th('acc', L('Precisió', 'Precisión'), 'r')}${th('evo', L('Evolució', 'Evolución'), 'r hide-xl')}${th('gate', L('Porta del Cavaller', 'Puerta del Caballero'), 'hide-xl')}`}<th></th></tr></thead><tbody>
    ${shown.map(r => { const x = r.exams[0], b = band(r.acc, r.answers), on = SEL.has(r.code), sub = [where(r), r.apps.length ? '+ ' + r.apps.map(a => esc(APPN[a])).join(', ') : '', q && r.code.toLowerCase().includes(q.toLowerCase()) ? esc(r.code) : ''].filter(Boolean).join(' · '); return `<tr tabindex="0" data-c="${esc(r.code)}" class="${on ? 'ck-on' : ''}" onclick="rowClick(event,this)" onkeydown="rowKey(event,this)">
      <td class="c-ck"><label class="ck"><input type="checkbox" ${on ? 'checked' : ''} aria-label="${L('Selecciona', 'Selecciona')} ${esc(r.name)}"></label></td>
      <td class="stick c-name"><div class="nm">${sevDot(r)}${avatar(r)}<div><b>${esc(r.name)}${r.variant && r.variant !== 'mates' && !TT ? ` <span class="varb ${r.variant}">${r.variant.toUpperCase()}</span>` : ''}</b>${sub ? `<small>${sub}</small>` : ''}</div></div></td>
      ${accCell(r).replace('class="c-accs"', `class="c-accs ${TT ? '' : 'hide-md'}"`)}
      ${TT ? `<td class="hide-sm">${esc(r.tr ? r.tr.n : '—')}</td>
      <td class="c-tprog" data-l="${L('Progrés', 'Progreso')}">${tProgHTML(r.tr)}</td>
      <td class="hide-md c-now" data-l="${L('On és', 'Dónde está')}">${tNowHTML(r.tr)}</td>
      <td class="r c-last ${r.idle > 7 || r.idle == null ? 't3' : ''}" data-l="${L('Última activitat', 'Última actividad')}">${ago(r.last_day)}</td>
      <td class="hide-xl c-act" data-l="${L('Dies actius (14 d)', 'Días activos (14 d)')}"><span class="d14">${r.d14.map(o => `<i class="${o ? 'on' : ''}"></i>`).join('')}</span><span class="num">${r.act14}</span></td>`
      : `<td class="c-alta" data-l="${L('Alta', 'Alta')}"><span class="${r.newd != null && r.newd <= 7 ? 'nou' : ''}">${altaTxt(r)}</span><small class="t3">${altaAgo(r)}</small></td>
      <td class="hide-sm">${cursOf(r)}</td>${ADMIN ? `<td class="hide-md">${plaChip(r)}</td>` : ''}<td class="r c-last ${r.idle > 7 || r.idle == null ? 't3' : ''}" data-l="${L('Última activitat', 'Última actividad')}">${ago(r.last_day)}</td>
      <td class="hide-xl c-act" data-l="${L('Dies actius (14 d)', 'Días activos (14 d)')}"><span class="d14">${r.d14.map(o => `<i class="${o ? 'on' : ''}"></i>`).join('')}</span><span class="num">${r.act14}</span></td>
      <td class="r num hide-lg">${r.lessons}</td>
      <td class="r num c-acc" data-l="${L('Precisió', 'Precisión')}" style="color:var(--${b === 'none' ? 'text-3' : b})">${r.answers >= 20 ? r.acc + ' %' : '—'}</td>
      <td class="r num hide-xl">${r.lt ? `${r.lt.pct} %${r.evoD != null ? ` <span class="${r.evoD >= 0 ? 'up' : 'down'}">${ico(r.evoD >= 0 ? 'trending-up' : 'trending-down')}${r.evoD >= 0 ? '+' : ''}${r.evoD}</span>` : ''}` : '<span class="t3">—</span>'}</td>
      <td class="hide-xl c-gate" data-l="${L('Porta', 'Puerta')}">${x ? `<span class="gate">U${x.uid.split('-')[1]} · ${to12(x.best)}/12 ${x.best >= 75 ? ico('check', 'ok') : ico('x', 'ko')}</span>` : '<span class="t3">—</span>'}</td>`}
      <td class="r c-menu"><button class="ib sm rowmenu" aria-label="${L('Accions', 'Acciones')}" onclick="rowMenu(event,${js(r.code)})">${ico('ellipsis')}</button></td></tr>`; }).join('') || `<tr><td colspan="12">${emptyState('search', L('Cap resultat', 'Ningún resultado'), L('Prova amb un altre filtre o una altra cerca.', 'Prueba con otro filtro u otra búsqueda.'))}</td></tr>`}
    </tbody></table></div>
    ${R.length > AF.n ? `<div class="more-rows"><button class="btn" onclick="AF.n+=PAGE*2;drawTable()">${L(`Mostra'n més (queden ${R.length - AF.n})`, `Mostrar más (quedan ${R.length - AF.n})`)}</button></div>` : ''}`;
  const old = PASS_ON ? R.filter(r => r.username && r.code in PASS && !PASS[r.code]) : [];
  if (old.length) $('#tbl').insertAdjacentHTML('afterbegin', `<div class="pwbanner">${ico('key-round')}<span>${L(`${old.length} ${old.length === 1 ? 'alumne té' : 'alumnes tenen'} una contrasenya d'abans que encara no es pot veure: sortirà quan tornin a entrar amb el seu usuari. Si no se'n recorden, posa'ls-en una de nova ara.`, `${old.length} ${old.length === 1 ? 'alumno tiene' : 'alumnos tienen'} una contraseña de antes que aún no se puede ver: saldrá cuando vuelvan a entrar con su usuario. Si no se acuerdan, ponles una nueva ahora.`)}</span><button class="btn sm primary" onclick='pwModal(${js(old.map(r => r.code))})'>${L(`Posa'ls-en de noves (${old.length})`, `Ponerles nuevas (${old.length})`)}</button></div>`);
  const hc = $('#tbl thead input'); if (hc) hc.indeterminate = nSel > 0 && nSel < R.length;
  const cur = decodeURIComponent((location.hash.match(/^#\/alumnes\/([^?]+)/) || [])[1] || ''); if (cur) $$('tbody tr').forEach(t => t.classList.toggle('sel', t.dataset.c === cur));
  selBar();
}
// clic a la fila: la casella marca/desmarca (amb Maj, tot el tram des de l'última); la resta obre la fitxa
function rowClick(e, tr) {
  if (e.target.closest('.rowmenu,.pop')) return;
  const c = tr.dataset.c;
  if (e.target.closest('.c-ck')) {
    if (e.target.tagName !== 'INPUT') return;
    const on = e.target.checked;
    if (e.shiftKey && SEL_LAST) { const L_ = filtered().slice(0, AF.n).map(r => r.code), i = L_.indexOf(SEL_LAST), j = L_.indexOf(c); if (i >= 0 && j >= 0) L_.slice(Math.min(i, j), Math.max(i, j) + 1).forEach(k => on ? SEL.add(k) : SEL.delete(k)); }
    on ? SEL.add(c) : SEL.delete(c); SEL_LAST = c; drawTable(); return;
  }
  if (SEL.size && !e.target.closest('.c-name')) { SEL.has(c) ? SEL.delete(c) : SEL.add(c); SEL_LAST = c; drawTable(); return; }
  location.hash = '#/alumnes/' + encodeURIComponent(c);
}
function selAll(on) { filtered().forEach(r => on ? SEL.add(r.code) : SEL.delete(r.code)); drawTable(); }
// alumnes de mostra i de prova (MOSTRA-…, ZZ…, «prova», «test»…), com a «Usuaris i Premium»
function selTests() { const T = scope().filter(r => uIsTest(r)); if (!T.length) return toast(L('No hi ha cap alumne de mostra ni de prova.', 'No hay ningún alumno de muestra ni de prueba.')); AF.f = 'all'; AF.q = ''; T.forEach(r => SEL.add(r.code)); vAlumnes(); toast(L(`${T.length} marcats. Revisa la llista abans de fer res.`, `${T.length} marcados. Revisa la lista antes de hacer nada.`)); }
const selRows = () => ROWS.filter(r => SEL.has(r.code));
function selBar() {
  const el = $('#selbar'); if (!el) return;
  [...SEL].forEach(c => { if (!ROWS.some(r => r.code === c)) SEL.delete(c); });
  const S = selRows(), n = S.length; document.body.classList.toggle('has-sel', !!n);
  if (!n) return el.innerHTML = '';
  const inG = S.filter(r => r.grup_id).length, hidden = S.filter(r => !filtered().some(x => x.code === r.code)).length, lock = S.every(r => r.unlock_all);
  el.innerHTML = `<div class="selbar2" role="toolbar" aria-label="${L('Accions amb la selecció', 'Acciones con la selección')}"><b>${n} ${n === 1 ? L('seleccionat', 'seleccionado') : L('seleccionats', 'seleccionados')}</b>${hidden ? `<small class="t3">${L(`(${hidden} fora del filtre)`, `(${hidden} fuera del filtro)`)}</small>` : ''}
    <span class="sp"></span>
    ${ADMIN && GRUPS.length ? `<div class="pw-rel"><button class="btn sm" onclick="selGrupPop(event)">${ico('user-plus')}<span>${L('Assigna a un grup', 'Asignar a un grupo')}</span></button></div>` : ''}
    ${inG ? `<button class="btn sm" onclick="bulk('treure')">${ico('user-minus')}<span>${L('Treu del grup', 'Quitar del grupo')}</span></button>` : ''}
    <button class="btn sm" onclick="bulk('unlock',{value:${!lock}})">${ico(lock ? 'lock' : 'lock-open')}<span>${lock ? L('Torna al camí normal', 'Volver al camino normal') : L('Obre totes les unitats', 'Abrir todas las unidades')}</span></button>
    ${S.every(r => r.grup_id && r.grup_id === S[0].grup_id) ? `<button class="btn sm" onclick='taskFrom(null,${js(S.map(r => r.code))})'>${ico('clipboard-check')}<span>${L("Posa'ls una tasca", 'Ponerles una tarea')}</span></button>` : ''}
    <button class="btn sm" onclick="pwModal(selRows().map(r=>r.code))">${ico('key-round')}<span>${L('Contrasenyes noves', 'Contraseñas nuevas')}</span></button>
    <button class="btn sm" onclick="accessCards(selRows())">${ico('printer')}<span>${L("Targetes d'accés", 'Tarjetas de acceso')}</span></button>
    <button class="btn sm" onclick="csvResum(selRows())">${ico('download')}<span>CSV</span></button>
    ${ADMIN ? `<button class="btn sm danger" onclick="bulk('off')">${ico('user-minus')}<span>${L('Dona de baixa', 'Dar de baja')}</span></button><button class="btn sm danger solid" onclick="bulk('esborra')">${ico('trash-2')}<span>${L('Esborra', 'Borrar')}</span></button>` : ''}
    <button class="ib sm" onclick="SEL.clear();drawTable()" title="${L('Desmarca', 'Desmarcar')}" aria-label="${L('Desmarca', 'Desmarcar')}">${ico('x')}</button></div>`;
}
function selGrupPop(e) {
  e.stopPropagation(); closePops();
  const by = {}; GRUPS.forEach(g => (by[g.centre || ''] ||= []).push(g));
  e.currentTarget.insertAdjacentHTML('afterend', `<div class="pop up">${Object.entries(by).map(([k, gs]) => `${k ? `<div class="h">${esc(k)}</div>` : ''}${gs.map(g => `<button onclick="bulk('assign',{grup_id:${g.id}})">${esc(g.nom)}<span class="n">${ROWS.filter(r => r.grup_id === g.id).length}</span></button>`).join('')}`).join('')}</div>`);
}
// accions en bloc: confirmació amb els noms i una sola petició al servidor
async function bulk(op, extra = {}) {
  closePops(); const S = selRows(), n = S.length; if (!n) return;
  const noms = S.slice(0, 12).map(r => r.name).join(', ') + (n > 12 ? ` ${L('i', 'y')} ${n - 12} ${L('més', 'más')}` : '');
  const g = op === 'assign' ? GRUPS.find(x => x.id === extra.grup_id) : null;
  const C = {
    assign: [L(`Assignar ${n} alumnes a ${g && g.nom}?`, `¿Asignar ${n} alumnos a ${g && g.nom}?`), L(`Passaran al pla escola del grup. ${noms}.`, `Pasarán al plan escuela del grupo. ${noms}.`), L('Assigna', 'Asignar'), false],
    treure: [L(`Treure ${n} alumnes del grup?`, `¿Quitar ${n} alumnos del grupo?`), L(`Tornaran al pla gratuït i quedaran com a alumnes online. ${noms}.`, `Volverán al plan gratuito y quedarán como alumnos online. ${noms}.`), L('Treu del grup', 'Quitar del grupo'), true],
    unlock: [extra.value ? L(`Obrir totes les unitats a ${n} alumnes?`, `¿Abrir todas las unidades a ${n} alumnos?`) : L(`Tornar ${n} alumnes al camí normal?`, `¿Devolver ${n} alumnos al camino normal?`), noms, L('Fes-ho', 'Hacerlo'), false],
    off: [L(`Donar de baixa ${n} alumnes?`, `¿Dar de baja a ${n} alumnos?`), L(`Deixaran d'aparèixer i no podran entrar. Es poden reactivar des de «Usuaris i Premium» → Baixa. ${noms}.`, `Dejarán de aparecer y no podrán entrar. Se pueden reactivar desde «Usuarios y Premium» → Baja. ${noms}.`), L('Dona de baixa', 'Dar de baja'), true],
    esborra: [L(`Esborrar ${n} alumnes i tot el seu progrés?`, `¿Borrar ${n} alumnos y todo su progreso?`), L(`No es pot desfer. Els que paguen amb Stripe no s'esborren. ${noms}.`, `No se puede deshacer. Los que pagan con Stripe no se borran. ${noms}.`), L('Esborra-ho tot', 'Borrarlo todo'), true]
  }[op];
  if (!await confirmBox(C[0], C[1], C[2], C[3], L('No', 'No'))) return;
  const j = await act('bulk', { op, codes: S.map(r => r.code), ...extra });
  if (!j.ok) return toast(L("No s'ha pogut fer. Torna-ho a provar.", 'No se ha podido hacer. Vuelve a intentarlo.'));
  toast(L(`Fet: ${j.n} de ${n}.`, `Hecho: ${j.n} de ${n}.`) + (j.subs ? L(` ${j.subs} paguen amb Stripe: cancel·leu-ne primer la subscripció.`, ` ${j.subs} pagan con Stripe: cancelad antes la suscripción.`) : ''));
  SEL.clear(); UD = null; await reload();
}
function rowKey(e, tr) { if (e.key === ' ' && e.target === tr) { e.preventDefault(); const c = tr.dataset.c; SEL.has(c) ? SEL.delete(c) : SEL.add(c); SEL_LAST = c; drawTable(); $(`tbody tr[data-c="${c}"]`)?.focus(); return; } if (e.key === 'Enter') location.hash = '#/alumnes/' + encodeURIComponent(tr.dataset.c); if (e.key === 'ArrowDown') tr.nextElementSibling?.focus(); if (e.key === 'ArrowUp') tr.previousElementSibling?.focus(); }
function rowMenu(e, code) {
  e.stopPropagation(); closePops(); const r = ROWS.find(x => x.code === code), c = js(code);
  e.currentTarget.parentElement.style.position = 'relative';
  e.currentTarget.insertAdjacentHTML('afterend', `<div class="pop right" style="top:40px">
    <a href="#/alumnes/${encodeURIComponent(code)}">${ico('users')}${L('Obre la fitxa', 'Abrir la ficha')}</a>
    <button onclick="printReport(${c})">${ico('printer')}${L("Imprimeix l'informe", 'Imprimir el informe')}</button>
    <button onclick="closePops();accessCards([ROWS.find(x=>x.code===${c})])">${ico('key-round')}${L("Targeta d'accés", 'Tarjeta de acceso')}</button>
    ${r.username ? `<button onclick="pwModal([${c}])">${ico('key-round')}${L('Canvia la contrasenya', 'Cambiar la contraseña')}</button>` : ''}
    <button onclick="doUnlock(${c},${!r.unlock_all})">${ico(r.unlock_all ? 'lock' : 'lock-open')}${r.unlock_all ? L('Torna al camí normal', 'Volver al camino normal') : L('Obre totes les unitats', 'Abrir todas las unidades')}</button>
    ${r.grup_id ? `<button onclick="doTreure(${c})">${ico('user-minus')}${L('Treu del grup', 'Quitar del grupo')}</button>` : ''}
    ${ADMIN ? `<hr><button class="danger" onclick="doBaixa(${c})">${ico('trash-2')}${L('Dona de baixa', 'Dar de baja')}</button>` : ''}</div>`);
}

/* ---------- fitxa de l'alumne ---------- */
function openDrawer(code, keep) {
  const r = ROWS.find(x => x.code === code); if (!r) return;
  if (!$('.drawer')) closeDrawer.from = document.activeElement; closeDrawer(true);
  const list = $('#tbl') ? filtered() : scope(), i = list.findIndex(x => x.code === code), prev = list[i - 1], next = list[i + 1];
  document.body.insertAdjacentHTML('beforeend', `<div class="scrim" onclick="closeDrawer()"></div><aside class="drawer" role="dialog" aria-modal="true" tabindex="-1" aria-label="${esc(r.name)}">
    <div class="dr-h s-${seatSt(r)}"><span class="dr-av">${avatar(r, 'xxl')}</span><div><span class="dr-st">${esc({ today: L('Ha treballat avui', 'Ha trabajado hoy'), week: L('Actiu aquesta setmana', 'Activo esta semana'), warn: L('Cal vigilar-lo', 'Hay que vigilarlo'), crit: L('Necessita atenció', 'Necesita atención'), none: L('Sense activitat recent', 'Sin actividad reciente') }[seatSt(r)])}</span><h2>${esc(r.name)}</h2><small>${[r.grup_id ? gName(r.grup_id) : L('Online, sense grup', 'Online, sin grupo'), cursOf(r), r.lang === 'es' ? 'Castellano' : 'Català'].filter(Boolean).map(esc).join(' · ')}</small></div>
      <div class="acts"><button class="ib" ${prev ? `onclick="location.hash='#/alumnes/${encodeURIComponent(prev.code)}'"` : 'disabled'} aria-label="${L('Anterior', 'Anterior')}">${ico('chevron-left')}</button><button class="ib" ${next ? `onclick="location.hash='#/alumnes/${encodeURIComponent(next.code)}'"` : 'disabled'} aria-label="${L('Següent', 'Siguiente')}">${ico('chevron-right')}</button>
      ${ADMIN ? `<button class="ib" title="${L('Pregunta a la IA', 'Pregunta a la IA')}" aria-label="${L('Pregunta a la IA', 'Pregunta a la IA')}" onclick="closeDrawer(true);location.hash='#/ia/${encodeURIComponent(r.code)}'">${ico('sparkles')}</button>` : ''}<button class="ib" title="${L("Imprimeix l'informe", 'Imprimir el informe')}" aria-label="${L("Imprimeix l'informe", 'Imprimir el informe')}" onclick="printReport(${js(r.code)})">${ico('printer')}</button><button class="ib" onclick="closeDrawer()" aria-label="${L('Tanca', 'Cerrar')}">${ico('x')}</button></div></div>
    <div class="dr-info"><span>${ico('calendar')}${L('Alta', 'Alta')} ${altaTxt(r)}${r.newd != null ? ` · ${altaAgo(r)}` : ''}</span><span>${r.alta_docent ? L("Donat d'alta pel docent", 'Dado de alta por el docente') : L("Registrat a l'app", 'Registrado en la app')}</span>${r.online ? `<span class="orig on">${L('Online', 'Online')}</span>` : ''}${ADMIN ? plaChip(r) : ''}
      ${ADMIN && r.online && GRUPS.length ? `<select class="dr-assign" aria-label="${L('Assigna a un grup', 'Asignar a un grupo')}" onchange="if(this.value)doAssign(${js(r.code)},this.value)"><option value="">${L('Assigna a un grup…', 'Asignar a un grupo…')}</option>${GRUPS.map(g => `<option value="${g.id}">${esc(g.nom)} · ${esc(g.centre)}</option>`).join('')}</select>` : ''}</div>
    <div class="dr-b">${reportHTML(r, false)}</div></aside>`);
  $$('tbody tr').forEach(t => t.classList.toggle('sel', t.dataset.c === code));
  loadDrawerBat(code);
  requestAnimationFrame(() => { const d = $('.drawer'); if (d && !d.contains(document.activeElement)) d.focus(); });
}
function closeDrawer(silent) { const had = $('.drawer'); $$('.drawer,.scrim').forEach(x => x.remove()); $$('tbody tr.sel').forEach(t => t.classList.remove('sel')); if (had && !silent && closeDrawer.from && document.contains(closeDrawer.from)) closeDrawer.from.focus(); if (!silent && /^#\/alumnes\/./.test(location.hash)) history.replaceState(null, '', '#/alumnes'); }
// Numi Tech a la fitxa: progrés per curs, sessions recents, temps, insígnies i projectes
const TFEEL = ['😎 Molt fàcil|😎 Muy fácil', '🙂 Bé|🙂 Bien', "🤔 Li ha costat|🤔 Le ha costado", '😵 Molt difícil|😵 Muy difícil'];
const techName = id => { const T = typeof TECH_T !== 'undefined' ? TECH_T : null, x = T && T.s[id]; return x ? `${tx(T.courses[x.c].n)} · U${x.u}.${x.n} · ${tx(x.t)}` : id; };
function techSecHTML(r, sec) {
  const T = typeof TECH_T !== 'undefined' ? TECH_T : null, S = r.tech.s, ids = Object.keys(S);
  if (!ids.length && r.variant !== 'tech') return '';
  const done = ids.filter(k => S[k].done), mins = Math.round(ids.reduce((a, k) => a + (S[k].ms || 0), 0) / 60000);
  const per = T ? Object.entries(T.courses).map(([c, x]) => [c, x, done.filter(k => T.s[k] && T.s[k].c === c).length]).filter(([, , n]) => n || 0) : [];
  const rec = ids.filter(k => S[k].d).sort((a, b) => S[b].d.localeCompare(S[a].d)).slice(0, 8);
  const part = ids.filter(k => !S[k].done && S[k].i);
  const feel = done.map(k => S[k].f).filter(v => v != null), hard = feel.filter(v => v >= 2).length;
  const bd = Object.entries(r.tech.badges);
  const body = `<div class="stats4"><div><span>${L('Sessions fetes', 'Sesiones hechas')}</span><b class="num">${done.length}</b></div><div><span>${L('A mitges', 'A medias')}</span><b class="num">${part.length}</b></div><div><span>${L('Temps', 'Tiempo')}</span><b class="num">${mins >= 60 ? `${Math.floor(mins / 60)} h ${mins % 60}` : `${mins} min`}</b></div><div><span>${L('Projectes', 'Proyectos')}</span><b class="num">${r.tech_port.length}</b></div></div>
    ${per.map(([c, x, n]) => `<div class="snt"><span>${esc(tx(x.n))}</span><div class="bar"><i style="width:${Math.round(100 * n / x.total)}%;background:#2F5BEA"></i></div><span class="p num">${n}/${x.total}</span></div>`).join('')}
    ${rec.length ? `<table class="mini-t" style="margin-top:10px"><thead><tr><th>${L('Sessió', 'Sesión')}</th><th>${L('Dia', 'Día')}</th><th>${L('Com li ha anat', 'Cómo le ha ido')}</th></tr></thead><tbody>${rec.map(k => `<tr><td>${esc(techName(k))}${S[k].done ? '' : ` <span class="t3">(${L('a mitges', 'a medias')})</span>`}</td><td>${fdate(S[k].d)}</td><td>${S[k].f != null ? esc(tx(TFEEL[S[k].f] || '')) : '—'}</td></tr>`).join('')}</tbody></table>` : `<p class="t3">${L('Encara no ha començat cap sessió.', 'Aún no ha empezado ninguna sesión.')}</p>`}
    ${hard >= 2 ? `<p class="t2" style="margin-top:8px">${L(`Ha marcat ${hard} sessions com a difícils: potser li convé repetir-ne alguna.`, `Ha marcado ${hard} sesiones como difíciles: quizá le convenga repetir alguna.`)}</p>` : ''}
    ${bd.length ? `<p style="margin-top:10px">${bd.map(([k, d]) => { const b = T && T.badges[k]; return `<span class="chip" title="${fdate(d)}">${b ? b.ico + ' ' + esc(tx(b.n)) : esc(k)}</span>`; }).join(' ')}</p>` : ''}
    ${r.tech_port.length ? `<details class="more" style="margin-top:10px"><summary>${ico('chevron-right')}${L('Projectes desats', 'Proyectos guardados')} (${r.tech_port.length})</summary><ul class="bullets">${r.tech_port.slice().reverse().map(p => `<li>${p.lab ? `<span class="chip">🧪 ${L('Laboratori', 'Laboratorio')} · ${p.k === 'stage' ? L('Escenari', 'Escenario') : p.k === 'robo' ? 'Maqueen' : p.k === 'model' ? L('Taller 3D', 'Taller 3D') : p.k === 'ia' ? 'IA' : 'Bit'}</span> ` : ''}${esc(tx(p.t))} · ${fdate(p.d)}</li>`).join('')}</ul></details>` : ''}`;
  return sec('Numi Tech', body);
}
function mentSecHTML(r, sec) {
  if (r.variant !== 'ment' && !r.ment.days) return '';
  const t = r.ment.tests, last = t[t.length - 1];
  return sec('Numi Ment', `<div class="stats4"><div><span>${L('Dies entrenats', 'Días entrenados')}</span><b class="num">${r.ment.days}</b></div><div><span>${L('Tests de la ment', 'Tests de la mente')}</span><b class="num">${t.length}</b></div><div><span>${L('Última edat de la ment', 'Última edad de la mente')}</span><b class="num">${last ? last.age : '—'}</b></div><div><span>${L('Jocs amb nivell', 'Juegos con nivel')}</span><b class="num">${Object.keys(r.ment.lvl).length}</b></div></div>`);
}
const APPN = { mates: 'Numi Mates', pro: 'Numi Pro', ment: 'Numi Ment', tech: 'Numi Tech' };
// el nivell que es mostra: a Numi Tech i Numi Ment no hi ha curs de primària/ESO
const cursOf = r => r.variant === 'tech' || r.variant === 'ment' ? APPN[r.variant] : curs(r.course);
/* ---------- Numi Tech a la llista: curs, progrés i on és cada alumne ---------- */
// el curs: el que té obert a l'app (si és del grup) o, si encara no n'ha fet res, el primer del seu grup
function techRow(r) {
  const T = typeof TECH_T !== 'undefined' ? TECH_T : null; if (!T) return null;
  const g = GRUPS.find(x => x.id === r.grup_id), gc = ((g && g.opts && g.opts.tech) || {}).courses || [];
  const c = r.tech.c && T.courses[r.tech.c] && (!gc.length || gc.includes(r.tech.c)) ? r.tech.c : gc[0] || r.tech.c;
  if (!c || !T.courses[c]) return null;
  const ss = Object.entries(T.s).filter(([, x]) => x.c === c), S = r.tech.s, isDone = id => S[id] && S[id].done;
  const done = ss.filter(([id]) => isDone(id)).length;
  // on és: la sessió a mitges més recent; si no n'hi ha, la primera que encara no ha fet
  const mid = ss.filter(([id]) => S[id] && !S[id].done && S[id].i).sort((a, b) => (S[b[0]].d || '').localeCompare(S[a[0]].d || ''))[0];
  const nx = mid || ss.find(([id, x]) => !x.prep && !isDone(id));
  const wk = ss.filter(([id]) => isDone(id) && daysAgo(S[id].d) != null && daysAgo(S[id].d) <= 6).length;
  return { c, n: tx(T.courses[c].n), total: ss.length, ready: T.courses[c].ready || ss.length, done, wk, now: nx ? { id: nx[0], u: nx[1].u, k: nx[1].n, t: tx(nx[1].t), mid: !!mid } : null };
}
// la llista és d'un grup de Numi Tech (o tots els alumnes que es veuen són de Tech): taula i resum de Tech
const techScope = () => { if (G && G !== 'online') { const g = GRUPS.find(x => String(x.id) === G); return !!(g && (g.opts || {}).app === 'tech'); } const R = scope(); return R.length > 0 && R.every(r => r.variant === 'tech'); };
const tProgHTML = t => !t ? '<span class="t3">—</span>' : `<span class="tpb" title="${t.done} / ${t.total}"><i style="width:${Math.round(100 * t.done / (t.ready || t.total))}%"></i></span><span class="num">${t.done}/${t.total}</span>`;
const tNowHTML = t => !t ? '<span class="t3">—</span>' : t.now ? `<b class="num">U${t.now.u}.${t.now.k}</b> ${esc(t.now.t)}${t.now.mid ? ` <span class="chip warn">${L('a mitges', 'a medias')}</span>` : ''}` : `<span class="chip good">${L('Curs acabat', 'Curso acabado')}</span>`;

/* ---------- Usuaris i contrasenyes ----------
   La contrasenya no ve amb la llista: es demana al servidor quan el docent la vol veure (fila, fitxa, «Mostra-les totes»)
   o imprimir les targetes. El servidor la té dels comptes d'escola (alta, canvi, o l'última vegada que l'alumne va entrar amb
   l'usuari); dels d'abans encara no: es veurà quan l'alumne torni a entrar, o el docent la pot canviar. */
const PASS = {}, PASS_SHOW = new Set(); let PASS_ON = false;
async function passLoad(codes) {
  const need = [...new Set(codes)].filter(c => !(c in PASS)); if (!need.length) return true;
  for (let i = 0; i < need.length; i += 300) {
    const part = need.slice(i, i + 300), j = await act('passos', { codes: part }); if (!j.ok) return false;
    j.rows.forEach(x => PASS[x.code] = x.password || null); part.forEach(c => { if (!(c in PASS)) PASS[c] = null; });
  }
  return true;
}
const passTxt = r => PASS[r.code] ? `<span class="mono pwv">${ico('key-round')}${esc(PASS[r.code])}</span>` : `<span class="t3" title="${L("És d'abans que el panell les desés. Es veurà quan l'alumne torni a entrar amb el seu usuari i contrasenya; si cal ara, canvia-la.", 'Es de antes de que el panel las guardara. Se verá cuando el alumno vuelva a entrar con su usuario y contraseña; si hace falta ya, cámbiala.')}">${L('es veurà quan torni a entrar', 'se verá cuando vuelva a entrar')}</span>`;
const pwEdit = r => `<button class="ib xs pwe" onclick="event.stopPropagation();pwModal([${js(r.code)}])" title="${L('Canvia la contrasenya', 'Cambiar la contraseña')}" aria-label="${L('Canvia la contrasenya', 'Cambiar la contraseña')}">${ico('pencil')}</button>`;
const passCell = r => !r.username ? `<span class="t3">${L('entra amb el codi', 'entra con el código')}</span>` : (PASS_ON || PASS_SHOW.has(r.code)) && r.code in PASS
  ? (PASS[r.code] ? passTxt(r) + pwEdit(r) : `<button class="pwnew" onclick="event.stopPropagation();pwModal([${js(r.code)}])" title="${L("És d'abans que el panell les desés: es veurà quan torni a entrar. Ara li'n pots posar una de nova.", 'Es de antes de que el panel las guardara: se verá cuando vuelva a entrar. Ahora le puedes poner una nueva.')}">${ico('key-round')}${L('Posa-li una', 'Ponle una')}</button>`)
  : `<button class="pwb" onclick="event.stopPropagation();passOne(${js(r.code)})" title="${L('Mostra la contrasenya', 'Mostrar la contraseña')}">•••••• ${ico('eye')}</button>`;
// nom i cognoms (docent o admin) i usuari d'entrada (només l'admin; si el nom el té un compte donat de baixa, el servidor l'allibera)
function editModal(code) {
  closePops(); const r = ROWS.find(x => x.code === code); if (!r) return; const u = ADMIN && r.username;
  modal(`<h3>${L('Edita', 'Editar')} ${esc(r.name)}</h3>
    <label class="field"><span>${L('Nom i cognoms', 'Nombre y apellidos')}</span><input id="ed_nom" value="${esc(r.name)}" maxlength="30"></label>
    ${u ? `<label class="field"><span>${L("Usuari per entrar", 'Usuario para entrar')}</span><input id="ed_user" class="mono" value="${esc(r.username)}" maxlength="20" autocomplete="off" autocapitalize="none" spellcheck="false"><small class="t3">${L("3-20 lletres sense accents, números, punt o guió. La contrasenya no canvia.", 'De 3 a 20 letras sin acentos, números, punto o guion. La contraseña no cambia.')}</small></label>` : ''}
    <div class="err-msg" id="ed_err"></div>
    <div class="acts"><button class="btn" onclick="closeModal()">${L('Cancel·la', 'Cancelar')}</button><button class="btn primary" id="ed_go" onclick="editSave(${js(code)})">${L('Desa', 'Guardar')}</button></div>`, 'w480');
  $('#ed_nom').focus();
}
async function editSave(code) {
  const r = ROWS.find(x => x.code === code), e = $('#ed_err'), go = $('#ed_go'); if (!r) return;
  const name = $('#ed_nom').value.trim(), ui = $('#ed_user'), user = ui ? ui.value.trim().toLowerCase() : r.username;
  if (!name) { e.textContent = L('Falta el nom.', 'Falta el nombre.'); return; }
  if (ui && !/^[a-z0-9._-]{3,20}$/.test(user)) { e.textContent = L('Usuari: 3-20 lletres sense accents, números, punt o guió.', 'Usuario: de 3 a 20 letras sin acentos, números, punto o guion.'); return; }
  go.disabled = true;
  if (ui && user !== r.username) {
    const j = await act('usuari', { code, username: user });
    if (!j.ok) { go.disabled = false; e.textContent = j.error === 'usuari-ocupat' ? L('Aquest usuari ja el fa servir un altre alumne.', 'Este usuario ya lo usa otro alumno.') : L("No s'ha pogut canviar l'usuari.", 'No se ha podido cambiar el usuario.'); return; }
  }
  if (name !== r.name) {
    const j = await act('nom', { code, name });
    if (!j.ok) { go.disabled = false; e.textContent = L("No s'ha pogut canviar el nom.", 'No se ha podido cambiar el nombre.'); return; }
  }
  closeModal(); toast(L('Alumne actualitzat.', 'Alumno actualizado.')); reload();
}
// posar contrasenyes noves (a un alumne o a molts): se'n proposen de fàcils, es poden canviar, i després es veuen i s'imprimeixen
function pwModal(codes) {
  closePops(); const R = codes.map(c => ROWS.find(x => x.code === c)).filter(r => r && r.username);
  if (!R.length) return toast(L('Cap dels seleccionats no té usuari (entren amb el codi).', 'Ninguno de los seleccionados tiene usuario (entran con el código).'));
  modal(`<h3>${R.length === 1 ? L(`Contrasenya nova per a ${esc(R[0].name)}`, `Contraseña nueva para ${esc(R[0].name)}`) : L(`Contrasenyes noves per a ${R.length} alumnes`, `Contraseñas nuevas para ${R.length} alumnos`)}</h3>
    <p class="t3" style="margin:-4px 0 12px">${L("Te'n proposem de fàcils per als nens; les pots canviar. Hauran de tornar a entrar amb la nova (a la tauleta on ja eren dins, també).", 'Te proponemos unas fáciles para los niños; las puedes cambiar. Tendrán que volver a entrar con la nueva (también en la tableta donde ya estaban dentro).')}</p>
    <div class="pwrows">${R.map(r => `<label class="pwr"><span><b>${esc(r.name)}</b><small class="mono">${esc(r.username)}</small></span><input class="mono" data-c="${esc(r.code)}" value="${esc(PASS[r.code] && R.length > 1 ? PASS[r.code] : altaPass())}" autocomplete="off" autocapitalize="off" spellcheck="false"></label>`).join('')}</div>
    <div class="err-msg" id="pwe"></div>
    <div class="acts"><button class="btn" onclick="closeModal()">${L('Cancel·la', 'Cancelar')}</button><button class="btn primary" id="pwgo" onclick="pwBulkGo()">${L('Desa', 'Guardar')}</button></div>`, 'w480');
  const i = $('.pwr input'); if (i) i.select();
}
async function pwBulkGo() {
  const rows = $$('.pwr input').map(i => ({ code: i.dataset.c, password: i.value.trim() }));
  if (rows.some(r => r.password.length < 4)) return $('#pwe').textContent = L('Cada contrasenya ha de tenir 4 caràcters o més.', 'Cada contraseña tiene que tener 4 caracteres o más.');
  $('#pwgo').disabled = true; $('#pwgo').textContent = L('Desant…', 'Guardando…');
  const j = await act('setpass_bulk', { rows }); if (!j.ok) { $('#pwgo').disabled = false; $('#pwgo').textContent = L('Desa', 'Guardar'); return $('#pwe').textContent = L("No s'ha pogut desar. Torna-ho a provar.", 'No se ha podido guardar. Vuelve a intentarlo.'); }
  const okc = j.rows.filter(x => x.ok).map(x => x.code); rows.forEach(r => { if (okc.includes(r.code)) { PASS[r.code] = r.password; PASS_SHOW.add(r.code); } });
  closeModal(); if ($('#tbl')) drawTable(); const cur = decodeURIComponent((location.hash.match(/^#\/alumnes\/([^?]+)/) || [])[1] || ''); if (cur && okc.includes(cur) && $('#dpw')) $('#dpw').innerHTML = passTxt(ROWS.find(x => x.code === cur));
  const R = okc.map(c => ROWS.find(x => x.code === c)).filter(Boolean), ko = j.rows.length - okc.length;
  modal(`<h3>${L(`Fet: ${okc.length} contrasenyes noves`, `Hecho: ${okc.length} contraseñas nuevas`)}</h3>${ko ? `<p class="err-msg">${L(`${ko} no s'han pogut canviar.`, `${ko} no se han podido cambiar.`)}</p>` : ''}
    <div class="tw" style="max-height:300px"><table><thead><tr><th>${L('Alumne', 'Alumno')}</th><th>${L('Usuari', 'Usuario')}</th><th>${L('Contrasenya', 'Contraseña')}</th></tr></thead><tbody>${R.map(r => `<tr style="cursor:default"><td>${esc(r.name)}</td><td class="mono">${esc(r.username)}</td><td class="mono"><b>${esc(PASS[r.code] || '')}</b></td></tr>`).join('')}</tbody></table></div>
    <div class="acts"><button class="btn" onclick='closeModal();accessCards(${js(okc)}.map(c=>ROWS.find(x=>x.code===c)))'>${ico('printer')}${L("Imprimeix les targetes", 'Imprimir las tarjetas')}</button><button class="btn primary" onclick="closeModal()">${L("D'acord", 'De acuerdo')}</button></div>`, 'w480');
}
const accCell = r => `<td class="c-accs" data-l="${L('Usuari i contrasenya', 'Usuario y contraseña')}"><span class="mono uname">${r.username ? esc(r.username) : esc(r.code)}</span><small>${passCell(r)}</small></td>`;
async function passOne(code) {
  if (!(await passLoad([code]))) return toast(L("No s'ha pogut carregar.", 'No se ha podido cargar.'));
  PASS_SHOW.add(code); if ($('#tbl')) drawTable(); const d = $('#dpw'); if (d) { const r = ROWS.find(x => x.code === code); d.innerHTML = passTxt(r); }
}
async function passAll() {
  if (PASS_ON) { PASS_ON = false; return vAlumnes(); }
  const b = $('#pwall'); if (b) b.disabled = true;
  const ok = await passLoad(filtered().filter(r => r.username).map(r => r.code)); if (b) b.disabled = false;
  if (!ok) return toast(L("No s'han pogut carregar.", 'No se han podido cargar.'));
  PASS_ON = true; vAlumnes();
}
// targetes d'accés per imprimir i repartir: nom, grup, web, usuari i contrasenya (o el codi del compte)
function cardsDoc(w, title, rows) {
  w.document.open();
  w.document.write(`<!doctype html><meta charset="utf-8"><title>${esc(title)}</title><style>body{font:14px system-ui,sans-serif;margin:0;padding:10mm}.g{display:grid;grid-template-columns:1fr 1fr;gap:6mm}.c{border:1.5px dashed #999;border-radius:10px;padding:6mm;break-inside:avoid}.c b{font-size:18px}.c dl{display:grid;grid-template-columns:auto 1fr;gap:2mm 4mm;margin:4mm 0 0}.c dt{color:#666}.c dd{margin:0;font:600 16px ui-monospace,Menlo,monospace}.c dd.n{font:13px system-ui,sans-serif;color:#666}.c small{color:#666}@page{size:A4;margin:10mm}</style>
    <div class="g">${rows.map(r => `<div class="c"><b>${esc(r.name)}</b><br><small>${esc(r.grup)} · ${esc(r.app)}</small><dl><dt>${L('Web', 'Web')}</dt><dd style="font-size:12px">${esc(r.url.replace('https://', ''))}</dd>${r.username ? `<dt>${L('Usuari', 'Usuario')}</dt><dd>${esc(r.username)}</dd><dt>${L('Contrasenya', 'Contraseña')}</dt>${r.password ? `<dd>${esc(r.password)}</dd>` : `<dd class="n">${L('la que ja tens', 'la que ya tienes')}</dd>`}` : `<dt>${L('Codi', 'Código')}</dt><dd>${esc(r.code)}</dd>`}</dl></div>`).join('')}</div><script>print()<\/script>`);
  w.document.close();
}
async function accessCards(rows, title) {
  rows = rows.filter(Boolean); if (!rows.length) return toast(L('No hi ha cap alumne a la llista.', 'No hay ningún alumno en la lista.'));
  // la finestra s'obre abans d'esperar el servidor (si no, el navegador la bloqueja)
  const w = window.open('', '_blank'); if (!w) return toast(L("El navegador ha bloquejat la finestra. Permet les finestres emergents d'aquest web.", 'El navegador ha bloqueado la ventana. Permite las ventanas emergentes de esta web.'));
  w.document.write(`<p style="font:15px system-ui;padding:20px">${L('Preparant les targetes…', 'Preparando las tarjetas…')}</p>`);
  await passLoad(rows.filter(r => r.username).map(r => r.code));
  cardsDoc(w, title || L("Targetes d'accés", 'Tarjetas de acceso'), rows.map(r => { const g = GRUPS.find(x => x.id === r.grup_id), tech = g ? isTechG(g) : r.variant === 'tech';
    return { name: r.name, code: r.code, username: r.username, password: PASS[r.code] || null, grup: g ? g.nom : '', app: tech ? 'Numi Tech' : APPN[APPS_OF(r)] || 'Numi Mates', url: g ? APPURL(g) : tech ? APPURL({ opts: { app: 'tech' } }) : 'https://app.numimates.com' }; }));
}
const grupCards = id => { const g = GRUPS.find(x => x.id === id); accessCards(ROWS.filter(r => r.grup_id === id).sort((a, b) => a.name.localeCompare(b.name)), `${L("Targetes d'accés", 'Tarjetas de acceso')} · ${g ? g.nom : ''}`); };
async function doApps(code) { const apps = $$('#dapps input:checked').map(i => i.value); const j = await act('apps', { code, apps }); if (j.ok) { toast(L('Apps actualitzades.', 'Apps actualizadas.')); reload(); } else toast(L("No s'ha pogut canviar.", 'No se ha podido cambiar.')); }
function reportHTML(r, print) {
  const s = r.sent, best = Object.entries(s).filter(([, x]) => x.t >= 20).sort((a, b) => b[1].pct - a[1].pct);
  const pts = [];
  if (best[0] && best[0][1].pct >= 80) pts.push(L(`Punt fort: ${tx(SENT[best[0][0]][0])} (${best[0][1].pct} %).`, `Punto fuerte: ${tx(SENT[best[0][0]][0])} (${best[0][1].pct} %).`));
  const worst = best[best.length - 1]; if (worst && worst[1].pct < 60) pts.push(L(`A reforçar: ${tx(SENT[worst[0]][0])} (${worst[1].pct} %).`, `A reforzar: ${tx(SENT[worst[0]][0])} (${worst[1].pct} %).`));
  pts.push(L(`Hàbit: ${r.act30} dies actius en els últims 30.`, `Hábito: ${r.act30} días activos en los últimos 30.`));
  if (r.evoD != null) pts.push(L(`Evolució: ${r.evoD >= 0 ? 'ha pujat' : 'ha baixat'} ${Math.abs(r.evoD)} punts a l'última prova.`, `Evolución: ${r.evoD >= 0 ? 'ha subido' : 'ha bajado'} ${Math.abs(r.evoD)} puntos en la última prueba.`));
  const passed = r.exams.filter(x => x.best >= 75).length; if (r.exams.length) pts.push(L(`Porta del Cavaller: ${passed} de ${r.exams.length} superades.`, `Puerta del Caballero: ${passed} de ${r.exams.length} superadas.`));
  const days = new Set(r.days || []), cal = Array.from({ length: 56 }, (_, i) => days.has(dayN(55 - i)));
  const wk = [0, 0, 0, 0, 0, 0, 0]; (r.days || []).forEach(d => wk[new Date(d + 'T12:00').getDay()]++);
  const WD = LANG === 'es' ? ['dom.', 'lun.', 'mar.', 'mié.', 'jue.', 'vie.', 'sáb.'] : ['dg.', 'dl.', 'dt.', 'dc.', 'dj.', 'dv.', 'ds.'];
  const topD = wk.map((v, i) => [v, i]).filter(x => x[0]).sort((a, b) => b[0] - a[0]).slice(0, 3).map(x => WD[x[1]]);
  const FEEL = { love: "M'encanten|Me encantan", good: 'Bé|Bien', meh: 'Normal|Normal', hard: 'Em costen|Me cuestan' };
  const sv = r.survey || {};
  const tests = r.tests;
  const chart = tests.length ? (() => { const W = 500, H = 140, P = 24, lo = Math.max(0, Math.min(50, Math.floor((Math.min(...tests.map(t => t.pct)) - 5) / 25) * 25)), GL = [lo, Math.round((lo + 100) / 2), 100], xs = i => P + (tests.length === 1 ? (W - 2 * P) / 2 : i * (W - 2 * P) / (tests.length - 1)), ys = v => H - 16 - (v - lo) / (100 - lo) * (H - 32);
    return `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="${L("Proves d'evolució", 'Pruebas de evolución')}"><g stroke="#E4E0EA">${GL.map(v => `<line x1="${P}" x2="${W - P}" y1="${ys(v)}" y2="${ys(v)}"/>`).join('')}</g><g font-size="10" fill="#857C90">${GL.map(v => `<text x="2" y="${ys(v) + 3}">${v}</text>`).join('')}</g>
      <polyline fill="none" stroke="#602B7A" stroke-width="2" points="${tests.map((t, i) => `${xs(i)},${ys(t.pct)}`).join(' ')}"/>${tests.map((t, i) => `<circle cx="${xs(i)}" cy="${ys(t.pct)}" r="4" fill="${t.kind === 'inicial' ? '#fff' : '#602B7A'}" stroke="#602B7A" stroke-width="2"/>`).join('')}</svg>`; })() : '';
  const sec = (t, body, cls = '') => `<section class="dsec ${cls}"><h3>${t}</h3>${body}</section>`;
  const onlyOther = (r.variant === 'tech' || r.variant === 'ment') && !r.answers && !r.exams.length && !r.tests.length;
  const access = print ? '' : sec(L('Accés', 'Acceso'), `<dl class="dl"><dt>${L("Codi de l'alumne", 'Código del alumno')}</dt><dd><span class="mono">${esc(r.code)}</span> <button class="ib sm" onclick="copyTxt(${js(r.code)})" aria-label="${L('Copia', 'Copiar')}">${ico('copy')}</button></dd>
      <dt>${L('Usuari', 'Usuario')}</dt><dd>${r.username ? `<span class="mono">${esc(r.username)}</span> <button class="ib sm" onclick="copyTxt(${js(r.username)})" aria-label="${L('Copia', 'Copiar')}">${ico('copy')}</button>` : L('Entra amb codi', 'Entra con código')}</dd>
      ${r.username ? `<dt>${L('Contrasenya', 'Contraseña')}</dt><dd id="dpw">${r.code in PASS ? passTxt(r) : `<button class="pwb" onclick="passOne(${js(r.code)})">•••••• ${ico('eye')} ${L('Mostra-la', 'Mostrarla')}</button>`}</dd>` : ''}<dt>${L('Alta', 'Alta')}</dt><dd>${altaTxt(r)}${r.newd != null ? ` · ${altaAgo(r)}` : ''}</dd><dt>${L('Grup', 'Grupo')}</dt><dd>${r.grup_id ? esc(gName(r.grup_id)) : L('Cap (alumne online)', 'Ninguno (alumno online)')}</dd><dt>App</dt><dd>${esc(APPN[r.variant] || 'Numi Mates')}${r.apps.length ? ' + ' + r.apps.map(a => esc(APPN[a])).join(', ') : ''}</dd></dl>
      ${ADMIN ? `<div id="dapps" style="margin-top:12px"><b style="font-weight:600">${L('Pot entrar també a', 'También puede entrar en')}</b><div style="display:flex;gap:12px;flex-wrap:wrap;margin-top:6px">${Object.entries(APPN).filter(([k]) => k !== (r.variant || 'mates')).map(([k, n]) => `<label class="switch"><input type="checkbox" value="${k}" ${r.apps.includes(k) ? 'checked' : ''} onchange="doApps(${js(r.code)})"><span>${n}</span></label>`).join('')}</div><small class="t3">${L('Amb el mateix usuari i el mateix Premium.', 'Con el mismo usuario y el mismo Premium.')}</small></div>` : ''}
      <div style="margin-top:12px;display:flex;gap:8px;flex-wrap:wrap"><button class="btn sm" onclick="editModal(${js(r.code)})">${ico('pencil')}${ADMIN && r.username ? L('Nom i usuari', 'Nombre y usuario') : L('Canvia el nom', 'Cambiar el nombre')}</button>${r.username ? `<button class="btn sm" onclick="pwModal([${js(r.code)}])">${ico('key-round')}${L('Canvia la contrasenya', 'Cambiar la contraseña')}</button>` : ''}<button class="btn sm" onclick="accessCards([ROWS.find(x=>x.code===${js(r.code)})])">${ico('printer')}${L("Targeta d'accés", 'Tarjeta de acceso')}</button></div>
      <label class="switch" style="margin-top:16px"><input type="checkbox" ${r.unlock_all ? 'checked' : ''} onchange="doUnlock(${js(r.code)},this.checked)"><span><b style="font-weight:600">${L('Mode mestre: obre totes les unitats', 'Modo maestro: abre todas las unidades')}</b><br><small class="t3">${L("L'alumne podrà fer qualsevol unitat sense passar la porta.", 'El alumno podrá hacer cualquier unidad sin pasar la puerta.')}</small></span></label>
      ${ADMIN ? `<div class="inline-form"><label class="field"><span>${L('Pla', 'Plan')}</span><select onchange="doPla(${js(r.code)},this.value)">${[['free', 'Gratuït|Gratuito'], ['premium', 'Premium|Premium'], ['escola', 'Escola|Escuela']].map(([k, t]) => `<option value="${k}" ${r.pla === k ? 'selected' : ''}>${tx(t)}</option>`).join('')}</select></label>${uInfo(r.code)}
        <label class="field"><span>${L('Grup', 'Grupo')}</span><select onchange="doAssign(${js(r.code)},this.value)"><option value="">${L('Sense grup', 'Sin grupo')}</option>${GRUPS.map(g => `<option value="${g.id}" ${g.id === r.grup_id ? 'selected' : ''}>${esc(g.nom)} · ${esc(g.centre)}</option>`).join('')}</select></label>
        <div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn danger sm" onclick="doBaixa(${js(r.code)})">${ico('user-minus')}${L('Dona de baixa', 'Dar de baja')}</button><button class="btn danger solid sm" onclick="uErase(${js(r.code)})">${ico('trash-2')}${L('Esborra les dades', 'Borrar los datos')}</button></div></div>` : r.grup_id ? `<button class="btn sm" style="margin-top:12px" onclick="doTreure(${js(r.code)})">${ico('user-minus')}${L('Treu del grup', 'Quitar del grupo')}</button>` : ''}`);
  if (onlyOther) return `${techSecHTML(r, sec)}${mentSecHTML(r, sec)}${access}
    ${sec(L('Hàbit', 'Hábito'), `<div style="display:flex;gap:16px;align-items:center;flex-wrap:wrap"><div class="cal">${cal.map(o => `<i class="${o ? 'on' : ''}"></i>`).join('')}</div></div>`)}`;
  return `${techSecHTML(r, sec)}${mentSecHTML(r, sec)}
    ${!print ? sec(L('Resum', 'Resumen'), `<div class="dstats">${[[L('Dies actius (30 d)', 'Días activos (30 d)'), r.act30, ring(r.act30 / 30 * 100), 'calendar'], [L('Lliçons fetes', 'Lecciones hechas'), r.lessons, '', 'book'], [L('Precisió', 'Precisión'), r.acc == null ? '—' : r.acc + ' %', ring(r.acc || 0, 'good'), 'target'], [L('Ratxa · millor', 'Racha · mejor'), `${r.idle != null && r.idle <= 1 ? r.streak : 0}<small> · ${r.best}</small>`, '', 'fire']].map(([t, v, rg, ic]) => `<div class="dstat">${rg ? `<span class="kpi-viz">${rg}<img src="img/ic/${ic}.webp" alt=""></span>` : `<img class="dstat-ic" src="img/ic/${ic}.webp" alt="">`}<span>${t}</span><b class="num">${v}</b></div>`).join('')}</div>`) : sec(L('Resum', 'Resumen'), `<div class="stats4"><div><span>${L('Dies actius (30 d)', 'Días activos (30 d)')}</span><b class="num">${r.act30}</b></div><div><span>${L('Lliçons fetes', 'Lecciones hechas')}</span><b class="num">${r.lessons}</b></div><div><span>${L('Precisió', 'Precisión')}</span><b class="num">${r.acc == null ? '—' : r.acc + ' %'}</b></div><div><span>${L('Ratxa · millor', 'Racha · mejor')}</span><b class="num">${r.idle != null && r.idle <= 1 ? r.streak : 0} · ${r.best} ${L('dies', 'días')}</b></div></div>`)}
    ${sec(L('Sentits del currículum', 'Sentidos del currículo'), Object.keys(SENT).map(k => { const x = s[k], b = band(x.pct, x.t); return `<div class="snt"><span>${tx(SENT[k][0])}</span><div class="bar"><i style="width:${x.pct || 0}%;background:var(--${b === 'none' ? 'none' : b}-fill)"></i></div><span class="p num">${x.pct == null ? '—' : x.pct + ' %'}</span><small class="t3 num">(${x.t} ${L('resp.', 'resp.')})</small><span class="chip ${b}">${tx(BAND[b])}</span></div>`; }).join(''))}
    ${sec(L("Proves d'evolució", 'Pruebas de evolución'), tests.length ? chart + `<p class="t2" style="margin:8px 0 0;font-size:13px">${tests.map((t, i) => `${fdate(t.date)} · ${t.pct} %${t.kind === 'inicial' ? ` (${L('inicial', 'inicial')})` : i ? ` (${t.pct - tests[i - 1].pct >= 0 ? '+' : ''}${t.pct - tests[i - 1].pct})` : ''}`).join(' · ')}</p>` : `<p class="t3" style="margin:0">${L("Encara no ha fet cap prova. La primera surt als 14 dies d'haver començat.", 'Aún no ha hecho ninguna prueba. La primera sale a los 14 días de empezar.')}</p>`)}
    ${sec(L('Porta del Cavaller', 'Puerta del Caballero'), r.exams.length ? `<table class="mini-t"><thead><tr><th>${L('Unitat', 'Unidad')}</th><th class="r">${L('Millor', 'Mejor')}</th><th class="r">${L('Últim', 'Último')}</th><th class="r">${L('Intents', 'Intentos')}</th><th>${L('Estat', 'Estado')}</th></tr></thead><tbody>${r.exams.map(x => `<tr><td style="white-space:normal">${esc(unitName(x.uid))}</td><td class="r num">${to12(x.best)}/12</td><td class="r num">${to12(x.last)}/12</td><td class="r num">${x.tries || 1}</td><td><span class="chip ${x.best >= 75 ? 'good' : 'warn'}">${x.best >= 75 ? L('Superada', 'Superada') : L('Pendent', 'Pendiente')}</span></td></tr>`).join('')}</tbody></table>` : `<p class="t3" style="margin:0">${L('Encara no ha arribat a cap porta.', 'Aún no ha llegado a ninguna puerta.')}</p>`)}
    ${sec(L('Hàbit', 'Hábito'), `<div style="display:flex;gap:16px;align-items:center;flex-wrap:wrap"><div class="cal">${cal.map(o => `<i class="${o ? 'on' : ''}"></i>`).join('')}</div><span class="t2" style="font-size:13px">${topD.length ? L(`Practica sobretot ${topD.join(', ')}`, `Practica sobre todo ${topD.join(', ')}`) : L('Encara sense dies de pràctica.', 'Aún sin días de práctica.')}<br><span class="t3">${L('Últimes 8 setmanes', 'Últimas 8 semanas')}</span></span></div>`)}
    ${print ? '' : `<section class="dsec" id="dbat"><h3>${L('Batalles i medalles', 'Batallas y medallas')}</h3><p class="t3">…</p></section>`}
    ${sec(L("Què diu l'alumne", 'Qué dice el alumno'), `<dl class="dl"><dt>${L('Resultat de la prova inicial', 'Resultado de la prueba inicial')}</dt><dd>${esc(sv.result || '—')}</dd><dt>${L('Com se sent amb les mates', 'Cómo se siente con las mates')}</dt><dd>${FEEL[sv.feel] ? tx(FEEL[sv.feel]) : '—'}</dd><dt>${L('Tema que diu que fa a classe', 'Tema que dice que da en clase')}</dt><dd>${r.school ? L(`Unitat ${r.school.ui + 1} de ${curs(r.school.course)}`, `Unidad ${r.school.ui + 1} de ${curs(r.school.course)}`) : '—'}</dd>${r.reco ? `<dt>${L('Missió recomanada pendent', 'Misión recomendada pendiente')}</dt><dd>${(r.reco.items || []).length} ${L('lliçons', 'lecciones')}</dd>` : ''}</dl>`)}
    ${sec(L('Punts per a la tutoria', 'Puntos para la tutoría'), `<ul class="bullets">${pts.map(p => `<li>${esc(p)}</li>`).join('')}</ul>${print ? `<div id="pnotes"></div>` : `<label class="field" style="margin-top:12px"><span>${L('Notes (només per imprimir)', 'Notas (solo para imprimir)')}</span><textarea id="notes" placeholder="${L('Apunts per a la reunió amb la família…', 'Apuntes para la reunión con la familia…')}"></textarea></label>`}`)}
    ${print ? '' : `<section class="dsec"><details class="more"><summary>${ico('chevron-right')}${L("Motivació a l'app", 'Motivación en la app')}</summary><dl class="dl" style="margin-top:12px"><dt>XP</dt><dd class="num">${r.xp}</dd><dt>${L('XP aquesta setmana', 'XP esta semana')}</dt><dd class="num">${r.week && r.week.xp ? r.week.xp : 0}</dd><dt>${L('Cartes', 'Cartas')}</dt><dd class="num">${r.album_n} / 100</dd><dt>${L('Batalles guanyades', 'Batallas ganadas')}</dt><dd class="num">${r.bwins || 0}</dd><dt>${L('Corones', 'Coronas')}</dt><dd class="num">${(r.crowns || []).length}</dd></dl></details></section>`}
    ${access}`;
}
function printReport(code) {
  const r = ROWS.find(x => x.code === code); if (!r) return; closePops();
  const notes = $('#notes')?.value || '';
  let p = $('#print'); if (!p) { p = document.createElement('div'); p.id = 'print'; document.body.appendChild(p); }
  const today = new Date().toLocaleDateString(LANG === 'es' ? 'es-ES' : 'ca-ES', { day: 'numeric', month: 'long', year: 'numeric' });
  p.innerHTML = `<div class="ph"><img src="img/brand/logo-horitzontal.svg" alt="Numi Mates"><div>${esc(ADMIN ? '' : ME.centre || '')}${r.grup_id ? ' · ' + esc(gName(r.grup_id)) : ''}<br>${L('Informe de tutoria', 'Informe de tutoría')} · ${today}</div></div>
    <h1>${esc(r.name)} <span style="font-weight:400;color:#574E62;font-size:12pt">· ${cursOf(r)}</span></h1>${reportHTML(r, true)}
    <div class="pf">${L(`Dades des de l'inici fins al ${fdate(TODAY)}`, `Datos desde el inicio hasta el ${fdate(TODAY)}`)} · Numi Mates</div>`;
  if (notes) $('#pnotes', p).innerHTML = `<p style="margin-top:8px;white-space:pre-wrap"><b>${L('Notes', 'Notas')}:</b> ${esc(notes)}</p>`;
  document.body.classList.add('printing'); setTimeout(() => { window.print(); document.body.classList.remove('printing'); }, 50);
}
async function doUnlock(code, v) { closePops(); await act('unlock', { code, value: v }); toast(v ? L('Totes les unitats obertes per a aquest alumne.', 'Todas las unidades abiertas para este alumno.') : L("L'alumne torna al camí normal.", 'El alumno vuelve al camino normal.')); reload(); }
async function doTreure(code) { closePops(); const r = ROWS.find(x => x.code === code); if (!await confirmBox(L(`Treure ${r.name} del grup?`, `¿Quitar a ${r.name} del grupo?`), L('Tornarà al pla gratuït.', 'Volverá al plan gratuito.'), L('Treu del grup', 'Quitar del grupo'))) return; await act('treure', { code }); closeDrawer(); toast(L('Alumne tret del grup.', 'Alumno quitado del grupo.')); reload(); }
async function doBaixa(code) { closePops(); const r = ROWS.find(x => x.code === code); if (!await confirmBox(L(`Donar de baixa ${r.name}?`, `¿Dar de baja a ${r.name}?`), L("Deixarà d'aparèixer i no podrà entrar.", 'Dejará de aparecer y no podrá entrar.'), L('Dona de baixa', 'Dar de baja'))) return; await act('off', { code }); closeDrawer(); toast(L('Alumne donat de baixa.', 'Alumno dado de baja.')); reload(); }
async function doPla(code, pla) { await act('pla', { code, pla }); toast(L('Pla actualitzat.', 'Plan actualizado.')); UD = null; reload(); }
async function doAssign(code, grup_id) { await act('assign', { code, grup_id }); toast(L('Grup actualitzat.', 'Grupo actualizado.')); reload(); }
async function reload() { const keep = location.hash; await load(); if (location.hash !== keep) location.hash = keep; }

/* ---------- Grups ---------- */
function grupCard(g) {
  const R = ROWS.filter(r => r.grup_id === g.id), n = R.length, act = R.filter(r => r.act7).length, att = R.filter(r => r.sev).length;
  const tech = isTechG(g), app = (g.opts || {}).app === 'both' ? 'Numi Mates + Tech' : tech ? 'Numi Tech' : g.curs >= 6 ? 'Numi Pro' : 'Numi Mates';
  const stat = (v, t, cls = '', href = '') => `<${href ? `a href="${href}" onclick="setG(${g.id})"` : 'div'} class="gstat ${cls}"><b class="num">${v}</b><span>${t}</span></${href ? 'a' : 'div'}>`;
  return `<article class="card gc ${tech ? 'tech' : ''}"><header class="r1"><img class="gc-ic" src="img/ic/${tech ? 'robot' : 'abacus'}.webp" alt=""><div><span class="gapp">${esc(app)}</span><b>${esc(g.nom)}</b>
      <div class="meta">${[g.curs != null && !tech ? curs(g.curs) : '', [g.docent, ...(g.codocents_nom || [])].filter(Boolean).join(' + '), ADMIN ? g.centre : ''].filter(Boolean).map(esc).join(' · ')}</div></div>
      <button class="ib" onclick="grupMenu(event,${g.id})" aria-label="${L('Accions', 'Acciones')}">${ico('ellipsis')}</button></header>
    ${n ? `<a class="gfaces" href="#/alumnes" onclick="setG(${g.id})" title="${L('Veure els alumnes', 'Ver los alumnos')}">${R.slice().sort((a, b) => a.name.localeCompare(b.name)).slice(0, 12).map(r => `<span class="gf s-${seatSt(r)}">${avatar(r)}</span>`).join('')}${n > 12 ? `<span class="gf more"><span class="av">+${n - 12}</span></span>` : ''}</a>` : ''}<div class="gstats">${stat(n, n === 1 ? L('alumne', 'alumno') : L('alumnes', 'alumnos'), '', '#/alumnes')}${stat(act, L('actius (7 dies)', 'activos (7 días)'))}${stat(att, L('necessiten atenció', 'necesitan atención'), att ? 'crit' : '', att ? '#/alumnes?f=att' : '')}</div>
    <div class="codebox"><span class="cl">${L('Codi de classe', 'Código de clase')}</span><code>${esc(g.codi)}</code><button class="ib" title="${L('Copia el codi', 'Copiar el código')}" onclick="copyTxt(${js(g.codi)},L('Codi copiat','Código copiado'))">${ico('copy')}</button><button class="ib" title="${L('Mostra el codi a la pissarra', 'Mostrar el código en la pizarra')}" onclick="projectar(${g.id})">${ico('qr-code')}</button></div>
    <div class="gacts">
      ${n ? `<a class="btn" href="#/alumnes" onclick="setG(${g.id})">${ico('users')}${L('Alumnes', 'Alumnos')}</a><button class="btn" onclick="grupCards(${g.id})">${ico('printer')}${L('Targetes', 'Tarjetas')} (${n})</button>` : `<button class="btn primary" onclick="altaModal(${g.id})">${ico('user-plus')}${L('Afegeix alumnes', 'Añadir alumnos')}</button>`}
      <button class="btn" onclick="copyInstr(${js(g.codi)},${g.id})">${ico('copy')}${L('Instruccions', 'Instrucciones')}</button>
      ${grupApps(g).map(([v, nm], i, all) => `<button class="btn galum" onclick="grupAlumne(${g.id},'${v}')">${ico('eye')}${L('Entra com a alumne', 'Entra como alumno')}${all.length > 1 ? ' · ' + nm : ''}</button>`).join('')}</div>
    <p class="foot">${tech ? L("Els alumnes l'escriuen a l'inici de Numi Tech: «Tinc un codi de classe»", 'Los alumnos lo escriben al inicio de Numi Tech: «Tengo un código de clase»') : L("Els alumnes l'escriuen a Perfil → Tinc un codi de classe", 'Los alumnos lo escriben en Perfil → Tengo un código de clase')}</p>
    ${hasTech(g) ? `<details class="more gopts" ${store.get('numi-gt-' + g.id, '') === '1' ? 'open' : ''} ontoggle="store.set('numi-gt-${g.id}', this.open ? '1' : '')"><summary>${ico('chevron-right')}${L('Cursos i sessions de Numi Tech', 'Cursos y sesiones de Numi Tech')}</summary>${techField(g)}</details>` : ''}
    <details class="more gopts" ${store.get('numi-gc-' + g.id, '') === '1' ? 'open' : ''} ontoggle="store.set('numi-gc-${g.id}', this.open ? '1' : '')"><summary>${ico('chevron-right')}${L('Configuració del grup', 'Configuración del grupo')}<small>${modeSummary(g)}</small></summary>
      ${appField(g)}${(g.opts || {}).app === 'tech' ? '' : temaField(g)}
      <p class="t3" style="margin:8px 0 4px;font-size:12.5px">${L("Mode escola: tria què poden fer els alumnes d'aquest grup a l'app. Les lliçons, els repassos i la porta sempre hi són.", 'Modo escuela: elige qué pueden hacer los alumnos de este grupo en la app. Las lecciones, los repasos y la puerta siempre están.')}</p>
      ${[['batalles', L('Batalles entre alumnes', 'Batallas entre alumnos')], ['intercanvis', L('Intercanvi de cartes', 'Intercambio de cartas')], ['xat', L('Assistent amb IA (Numi Pro) · apagat si no l\'enceneu', 'Asistente con IA (Numi Pro) · apagado si no lo encendéis')]].map(([k, t]) => `<label class="switch"><input type="checkbox" ${(k === 'xat' ? (g.opts || {}).xat === true : (g.opts || {})[k] !== false) ? 'checked' : ''} onchange="grupOpt(${g.id},'${k}',this.checked,this)"><span>${t}</span></label>`).join('')}
    </details></article>`;
}
// el professor entra a l'app com un alumne del grup (alumne-docent.js): veu el mateix que ells i pot guiar la classe
const grupApps = g => { const o = g.opts || {}, out = []; if (['tech', 'both'].includes(o.app)) out.push(['tech', 'Numi Tech']); if (o.app !== 'tech') out.push(g.curs >= 6 ? ['pro', 'Numi Pro'] : ['mates', 'Numi Mates']); return out; };
function grupAlumne(id, v) {
  const g = GRUPS.find(x => x.id === id); if (!g) return;
  try { localStorage.setItem('numi-alumne-grup', JSON.stringify({ id: g.id, nom: g.nom, centre: g.centre || '', curs: g.curs, tema: g.tema || null, opts: g.opts || {}, lang: LANG })); } catch (e) { }
  window.open(`/index.html?v=${v}&alumne=${id}`, '_blank');
}
// app del grup: Numi Mates (per defecte) o Numi Tech (extraescolars de programació i robòtica amb classe guiada)
function appField(g) {
  const app = ['tech', 'both'].includes((g.opts || {}).app) ? g.opts.app : 'mates';
  return `<label class="field"><span>${L('Apps del grup', 'Apps del grupo')}</span><select onchange="grupApp(${g.id},this.value)"><option value="mates" ${app === 'mates' ? 'selected' : ''}>Numi Mates</option><option value="tech" ${app === 'tech' ? 'selected' : ''}>Numi Tech</option><option value="both" ${app === 'both' ? 'selected' : ''}>Numi Mates + Numi Tech</option></select></label>`;
}
const hasTech = g => ['tech', 'both'].includes((g.opts || {}).app);
// Numi Tech: cursos assignats al grup i quines unitats i sessions hi ha obertes (el professor les obre a mesura que avancen)
const techSess = c => Object.entries(TECH_T.s).filter(([, x]) => x.c === c);
// sessions obertes d'un curs al grup: la mateixa regla que l'app (tSessOpen a tech.js)
const techNomes = g => ((g.opts || {}).tech || {}).nomes !== false;
function techOpen(g, c) {
  const t = (g.opts || {}).tech || {}, ob = (t.obert || {})[c], f = (t.fins || {})[c], all = techSess(c).map(([id]) => id);
  // «només les sessions que obre el professor»: només el que hi ha marcat (sense la unitat 1 per defecte)
  // (si encara no ha obert ni tancat res d'aquest curs, els alumnes tenen la unitat 1 com abans)
  if (techNomes(g) && Array.isArray(ob)) return new Set(ob);
  if (Array.isArray(ob)) return new Set(ob);
  if (f === 'tot') return new Set(all);
  if (!f) return new Set(techSess(c).filter(([, x]) => x.u === 1).map(([id]) => id));
  const j = all.indexOf(f); return new Set(j < 0 ? all : all.slice(0, j + 1));
}
// unitats i sessions d'un curs: cada unitat s'obre o es tanca sencera, i cada sessió a part
function techLocks(g, c) {
  const open = techOpen(g, c), ss = techSess(c), ready = ss.filter(([, x]) => !x.prep), n = ready.filter(([id]) => open.has(id)).length;
  const us = [...new Set(ss.map(([, x]) => x.u))];
  if (techNomes(g)) return techLocksNomes(g, c, open, ss, us);
  return `<details class="tlocks" ${techLocks.open === g.id + c ? 'open' : ''} ontoggle="if(this.open)techLocks.open=${js(g.id + c)}"><summary><b>${L('Unitats i sessions obertes', 'Unidades y sesiones abiertas')}</b><span class="chip ${n === ready.length ? 'good' : ''}">${n === ready.length ? L('Tot obert', 'Todo abierto') : L(`${n} de ${ready.length} obertes`, `${n} de ${ready.length} abiertas`)}</span></summary>
    <p class="t3">${L("Els alumnes només poden fer el que és obert; les sessions ja fetes sempre les poden repetir. Toca una sessió per obrir-la o tancar-la.", 'Los alumnos solo pueden hacer lo que está abierto; las sesiones ya hechas siempre las pueden repetir. Toca una sesión para abrirla o cerrarla.')}</p>
    <div class="tlact"><button class="btn sm primary" onclick="grupTechOpen(${g.id},${js(c)},'next')" ${n === ready.length ? 'disabled' : ''}>${ico('plus')}${L('Obre la següent sessió', 'Abre la siguiente sesión')}</button><button class="btn sm" onclick="grupTechOpen(${g.id},${js(c)},'all')">${L('Obre-ho tot', 'Ábrelo todo')}</button><button class="btn sm" onclick="grupTechOpen(${g.id},${js(c)},'none')">${L('Tanca-ho tot', 'Ciérralo todo')}</button></div>
    ${us.map(u => { const su = ss.filter(([, x]) => x.u === u), ru = su.filter(([, x]) => !x.prep), on = ru.filter(([id]) => open.has(id)).length;
      return `<div class="tlu"><div class="tlut"><b>U${u}</b> ${esc(tx(TECH_T.units[c + ':' + u] || ''))}</div>
        <div class="tls">${su.map(([id, x]) => `<button class="tlsb ${x.prep ? 'prep' : open.has(id) ? 'on' : ''}" ${x.prep ? `disabled title="${L('En preparació', 'En preparación')}"` : `onclick="grupTechOpen(${g.id},${js(c)},'s',${js(id)})" title="${esc(tx(x.t))}" aria-pressed="${open.has(id)}"`}>${open.has(id) && !x.prep ? ico('check') : ico('lock')}${u}.${x.n}${x.proj ? ' ★' : ''}</button>`).join('')}</div>
        ${ru.length ? `<button class="btn sm ${on === ru.length ? '' : 'primary'}" onclick="grupTechOpen(${g.id},${js(c)},'u',${u})">${on === ru.length ? L('Tanca la unitat', 'Cierra la unidad') : L('Obre la unitat', 'Abre la unidad')}</button>` : `<small class="t3">${L('En preparació', 'En preparación')}</small>`}</div>`; }).join('')}
  </details>`;
}
// mode «només el que obre el professor»: els alumnes només entren a les sessions obertes (ni a les que ja han fet);
// se'n poden obrir diverses o unitats senceres, i quan n'acaben una passen a la següent que sigui oberta
function techLocksNomes(g, c, open, ss, us) {
  const cur = ss.filter(([id, x]) => !x.prep && open.has(id)), nx = techNext(g, c), lbl = ([, x]) => `${x.u}.${x.n} ${tx(x.t)}`;
  return `<details class="tlocks" ${techLocks.open === g.id + c ? 'open' : ''} ontoggle="if(this.open)techLocks.open=${js(g.id + c)}"><summary><b>${L('Sessions obertes', 'Sesiones abiertas')}</b><span class="chip ${cur.length ? 'good' : ''}">${cur.length === 1 ? esc(lbl(cur[0])) : cur.length ? L(`${cur.length} obertes`, `${cur.length} abiertas`) : L('Cap', 'Ninguna')}</span></summary>
    ${Array.isArray(((g.opts || {}).tech || {}).obert?.[c]) ? '' : `<p class="t3" style="color:var(--warn)">${L('Encara no has obert cap sessió: de moment els alumnes tenen oberta la unitat 1. Quan n\'obris, només podran entrar a les que obris.', 'Aún no has abierto ninguna sesión: de momento los alumnos tienen abierta la unidad 1. Cuando abras, solo podrán entrar en las que abras.')}</p>`}
    <p class="t3">${L("Els alumnes només poden entrar a les sessions que obris (tampoc a les que ja han fet, si no les tornes a obrir). Toca una sessió per obrir-la o tancar-la, o obre una unitat sencera: quan acabin una sessió, continuaran amb la següent que sigui oberta. Els alumnes que són a l'inici de l'app ho veuen en uns segons.", 'Los alumnos solo pueden entrar en las sesiones que abras (tampoco en las que ya han hecho, si no las vuelves a abrir). Toca una sesión para abrirla o cerrarla, o abre una unidad entera: cuando acaben una sesión, seguirán con la siguiente que esté abierta. Los alumnos que están en el inicio de la app lo ven en unos segundos.')}</p>
    <div class="tlact">${nx ? `<button class="btn sm primary" onclick="grupTechOpen(${g.id},${js(c)},'nx',${js(nx[0])})">${ico('plus')}${L('Obre la següent', 'Abre la siguiente')}: ${esc(lbl(nx))}</button>` : ''}${cur.length ? `<button class="btn sm" onclick="grupTechOpen(${g.id},${js(c)},'none')">${ico('lock')}${cur.length > 1 ? L('Tanca-les totes', 'Ciérralas todas') : L('Tanca-la', 'Ciérrala')}</button>` : ''}</div>
    ${us.map(u => { const su = ss.filter(([, x]) => x.u === u), ru = su.filter(([, x]) => !x.prep), on = ru.filter(([id]) => open.has(id)).length;
      return `<div class="tlu"><div class="tlut"><b>U${u}</b> ${esc(tx(TECH_T.units[c + ':' + u] || ''))}</div>
        <div class="tls">${su.map(([id, x]) => `<button class="tlsb ${x.prep ? 'prep' : open.has(id) ? 'on' : ''}" ${x.prep ? `disabled title="${L('En preparació', 'En preparación')}"` : `onclick="grupTechOpen(${g.id},${js(c)},'s',${js(id)})" title="${esc(tx(x.t))}" aria-pressed="${open.has(id)}"`}>${open.has(id) && !x.prep ? ico('check') : ico('lock')}${u}.${x.n}${x.proj ? ' ★' : ''}</button>`).join('')}</div>
        ${ru.length ? `<button class="btn sm ${on === ru.length ? '' : 'primary'}" onclick="grupTechOpen(${g.id},${js(c)},'u',${u})">${on === ru.length ? L('Tanca la unitat', 'Cierra la unidad') : L('Obre la unitat', 'Abre la unidad')}</button>` : `<small class="t3">${L('En preparació', 'En preparación')}</small>`}</div>`; }).join('')}
  </details>`;
}
// la següent sessió per obrir: la que va després de l'oberta (o de l'última que s'ha obert)
function techNext(g, c) {
  const t = (g.opts || {}).tech || {}, ss = techSess(c).filter(([, x]) => !x.prep), open = techOpen(g, c);
  // (mentre no ha obert res, la unitat 1 per defecte no compta: la primera per obrir és la 1.1 o la que va després de l'última que va obrir)
  const ref = (Array.isArray((t.obert || {})[c]) ? [...ss].reverse().find(([id]) => open.has(id))?.[0] : null) || (t.ultima || {})[c], i = ss.findIndex(([id]) => id === ref);
  return ref ? ss[i + 1] || null : ss[0] || null;
}
function techField(g) {
  const T = typeof TECH_T !== 'undefined' ? TECH_T : null; if (!T) return '';
  const t = (g.opts || {}).tech || {}, cs = t.courses || [];
  const all = Object.keys(T.courses).every(c => cs.includes(c) && techSess(c).every(([id, x]) => x.prep || techOpen(g, c).has(id)));
  return `<div class="tfield"><div class="tfh"><span class="flbl">${L('Cursos de Numi Tech', 'Cursos de Numi Tech')}</span>${all ? `<span class="chip good">${L('Tot obert', 'Todo abierto')}</span>` : `<button class="btn sm primary" onclick="grupTechAll(${g.id})">${L('Obre-ho tot', 'Ábrelo todo')}</button>`}</div>
    <label class="switch" style="margin:2px 0 10px"><input type="checkbox" ${techNomes(g) ? 'checked' : ''} onchange="grupTech(${g.id},'nomes',null,this.checked)"><span><b style="font-weight:600">${L('Només les sessions que obre el professor', 'Solo las sesiones que abre el profesor')}</b> <small class="t3">${techNomes(g) ? L("Els alumnes només entren a les sessions que obris (una, unes quantes o unitats senceres), ni a les que ja han fet.", 'Los alumnos solo entran en las sesiones que abras (una, unas cuantas o unidades enteras), ni en las que ya han hecho.') : L('Desactivat: poden fer tot el que és obert i repetir les sessions fetes.', 'Desactivado: pueden hacer todo lo abierto y repetir las sesiones hechas.')}</small></span></label>
    <label class="switch" style="margin:0 0 10px"><input type="checkbox" ${((g.opts || {}).tech || {}).sol === true ? 'checked' : ''} onchange="grupTech(${g.id},'sol',null,this.checked)"><span><b style="font-weight:600">${L('Si s\'encallen molt, poden veure la solució', 'Si se atascan mucho, pueden ver la solución')}</b> <small class="t3">${((g.opts || {}).tech || {}).sol === true ? L('Després de dues pistes i de tornar-ho a provar, l\'app els ensenya la solució (i aquell repte només els dona 1 estrella).', 'Después de dos pistas y de volver a intentarlo, la app les enseña la solución (y ese reto solo les da 1 estrella).') : L('Desactivat: l\'app no dona mai la solució; després de les pistes els diu que t\'ho preguntin.', 'Desactivado: la app nunca da la solución; después de las pistas les dice que te lo pregunten.')}</small></span></label>
    ${Object.entries(T.courses).map(([c, x]) => `<div class="tcourse"><label class="switch"><input type="checkbox" ${cs.includes(c) ? 'checked' : ''} onchange="grupTech(${g.id},'course',${js(c)},this.checked)"><span><b style="font-weight:600">${esc(tx(x.n))}</b> <small class="t3">${esc(tx(x.age))} · ${x.ready ? L(`${x.ready} de ${x.total} sessions fetes`, `${x.ready} de ${x.total} sesiones hechas`) : L('en preparació', 'en preparación')}</small></span></label>
      ${cs.includes(c) ? `<div style="margin:6px 0 0 44px">${techLocks(g, c)}</div>
      ${c === 'ia' ? techIaOpts(g) : ''}<div style="margin:6px 0 0 44px"><a class="btn sm" href="#/material/${encodeURIComponent(c)}">${ico('graduation-cap')}${L('Material del professor', 'Material del profesor')}</a></div>` : ''}</div>`).join('')}
    <small class="t3">${L('Enllaç per als alumnes', 'Enlace para los alumnos')}: <span class="mono">${esc(JOIN(g.codi, { opts: { app: 'tech' } }).replace('https://', ''))}</span> <button class="ib sm" onclick="copyTxt(${js(JOIN(g.codi, { opts: { app: 'tech' } }))},L('Enllaç copiat','Enlace copiado'))">${ico('copy')}</button></small></div>`;
}
// Tech IA: amb quin xat d'IA real es fan els tallers (el del centre o el del docent a la pissarra) i el nivell PRO per defecte
function techIaOpts(g) {
  const t = (g.opts || {}).tech || {}, x = t.iaxat || '';
  const opt = (v, n) => `<button class="${x === v ? 'on' : ''}" onclick="grupTech(${g.id},'iaxat',null,${js(v)})">${n}</button>`;
  return `<div class="tfield" style="margin:8px 0 0 44px;padding:10px 12px"><span class="flbl">${L("Xat d'IA real dels tallers", 'Chat de IA real de los talleres')}</span>
    <span class="seg" style="margin:6px 0">${opt('', L("Que triï l'alumne", 'Que elija el alumno'))}${opt('gemini', 'Gemini')}${opt('copilot', 'Copilot')}${opt('docent', L('El projecto jo', 'Lo proyecto yo'))}</span>
    <small class="t3" style="display:block">${L("Gemini (Google Workspace for Education) o Copilot Chat (Microsoft 365 Education), sempre amb els comptes del centre i amb l'IA activada per l'administrador. Si l'alumnat no en pot fer servir, tria «El projecto jo»: ho feu junts a la pissarra.", 'Gemini (Google Workspace for Education) o Copilot Chat (Microsoft 365 Education), siempre con las cuentas del centro y con la IA activada por el administrador. Si el alumnado no puede usarlos, elige «Lo proyecto yo»: lo hacéis juntos en la pizarra.')}</small>
    <label class="switch" style="margin:8px 0 0"><input type="checkbox" ${t.iapro ? 'checked' : ''} onchange="grupTech(${g.id},'iapro',null,this.checked)"><span><b style="font-weight:600">${L('Nivell PRO per defecte (3r-4t d\'ESO)', 'Nivel PRO por defecto (3.º-4.º de ESO)')}</b></span></label></div>`;
}
// obre tots els cursos i totes les sessions de Numi Tech al grup (per provar-ho o si el grup va per lliure)
async function grupTechAll(id) {
  const g = GRUPS.find(x => x.id === id), o = { ...(g.opts || {}) }, T = TECH_T;
  o.app = o.app === 'tech' ? 'tech' : 'both'; o.tech = { courses: Object.keys(T.courses), fins: Object.fromEntries(Object.keys(T.courses).map(c => [c, 'tot'])), obert: {}, casa: true, nomes: false };
  const j = await act('grup_opts', { id, opts: o, app_canvi: true });
  if (!j.ok) return toast(L("No s'ha pogut desar.", 'No se ha podido guardar.'));
  g.opts = j.opts; vGrups(); toast(L('Tot Numi Tech obert per a aquest grup.', 'Todo Numi Tech abierto para este grupo.'));
}
async function grupApp(id, app) {
  const g = GRUPS.find(x => x.id === id), o = { ...(g.opts || {}) };
  if (app === 'tech' || app === 'both') { o.app = app; o.tech = o.tech || { courses: ['robot'], fins: {}, casa: true }; } else { delete o.app; delete o.tech; }
  const j = await act('grup_opts', { id, opts: o, app_canvi: true });
  if (!j.ok) return toast(L("No s'ha pogut desar.", 'No se ha podido guardar.'));
  g.opts = j.opts; vGrups(); toast(app === 'tech' ? L('El grup ara és de Numi Tech.', 'El grupo ahora es de Numi Tech.') : app === 'both' ? L('El grup ara té Numi Mates i Numi Tech.', 'El grupo ahora tiene Numi Mates y Numi Tech.') : L('El grup ara és de Numi Mates.', 'El grupo ahora es de Numi Mates.'));
}
async function grupTechSave(id, t, msg) {
  const g = GRUPS.find(x => x.id === id), o = { ...(g.opts || {}) };
  o.app = o.app === 'both' ? 'both' : 'tech'; o.tech = t;
  const j = await act('grup_opts', { id, opts: o });
  if (!j.ok) return toast(L("No s'ha pogut desar.", 'No se ha podido guardar.'));
  g.opts = j.opts; vGrups(); toast(msg || L("Desat. Els alumnes ho veuran en obrir l'app.", 'Guardado. Los alumnos lo verán al abrir la app.'));
}
async function grupTech(id, what, c, v) {
  const g = GRUPS.find(x => x.id === id), o = { ...(g.opts || {}) }, t = { courses: [], fins: {}, casa: true, ...(o.tech || {}) };
  if (what === 'course') t.courses = v ? [...new Set([...t.courses, c])] : t.courses.filter(x => x !== c);
  if (what === 'fins') t.fins = { ...t.fins, [c]: v };
  if (what === 'obert') t.obert = { ...(t.obert || {}), [c]: v };
  if (what === 'nomes') t.nomes = !!v;
  if (what === 'sol') t.sol = !!v;
  if (what === 'ultima') t.ultima = { ...(t.ultima || {}), [c]: v };
  if (what === 'iaxat') { if (v) t.iaxat = v; else delete t.iaxat; }
  if (what === 'iapro') { if (v) t.iapro = true; else delete t.iapro; }
  o.app = o.app === 'both' ? 'both' : 'tech'; o.tech = t;
  const j = await act('grup_opts', { id, opts: o });
  if (!j.ok) return toast(L("No s'ha pogut desar.", 'No se ha podido guardar.'));
  g.opts = j.opts; vGrups(); toast(L("Desat. Els alumnes ho veuran en obrir l'app.", 'Guardado. Los alumnos lo verán al abrir la app.'));
}
// obrir i tancar: la sessió següent, tot, res, una unitat sencera o una sessió
function grupTechOpen(id, c, what, x) {
  const g = GRUPS.find(y => y.id === id); if (!g) return;
  const ss = techSess(c).filter(([, s]) => !s.prep), open = techOpen(g, c), was = new Set(open);
  if (what === 'next') { const nx = ss.find(([sid]) => !open.has(sid)); if (nx) open.add(nx[0]); }
  if (what === 'nx') open.add(x);
  if (what === 'all') ss.forEach(([sid]) => open.add(sid));
  if (what === 'none') open.clear();
  if (what === 'u') { const su = ss.filter(([, s]) => s.u === x).map(([sid]) => sid), on = su.every(sid => open.has(sid)); su.forEach(sid => on ? open.delete(sid) : open.add(sid)); }
  if (what === 's') open.has(x) ? open.delete(x) : open.add(x);
  techLocks.open = id + c;
  const g2 = { ...g.opts }, t2 = { courses: [], fins: {}, casa: true, ...(g2.tech || {}) }, ids = techSess(c).map(([sid]) => sid).filter(sid => open.has(sid));
  // l'última sessió oberta (en l'ordre del curs): d'aquí surt «Obre la següent»
  const added = ids.filter(sid => !was.has(sid)), num = sid => { const v = techSess(c).find(([k]) => k === sid)[1]; return `${v.u}.${v.n}`; };
  if (added.length) t2.ultima = { ...(t2.ultima || {}), [c]: added[added.length - 1] };
  t2.obert = { ...(t2.obert || {}), [c]: ids };
  const msg = !techNomes(g) ? null
    : what === 'u' ? (added.length ? L(`Unitat ${x} oberta. Els alumnes la veuen en uns segons.`, `Unidad ${x} abierta. Los alumnos la ven en unos segundos.`) : L(`Unitat ${x} tancada.`, `Unidad ${x} cerrada.`))
    : what === 'none' ? L('Sessions tancades.', 'Sesiones cerradas.')
    : added.length ? L(`Oberta: ${num(added[0])}. Els alumnes la veuen en uns segons.`, `Abierta: ${num(added[0])}. Los alumnos la ven en unos segundos.`) : what === 's' ? L(`Tancada: ${num(x)}.`, `Cerrada: ${num(x)}.`) : null;
  grupTechSave(id, t2, msg);
}
// tema que es treballa a classe: l'app el mostra a la pantalla principal i en fa pràctiques (70 % tema, 30 % repàs)
function temaField(g) {
  const cs = g.curs != null ? [g.curs] : CURS.map((_, i) => i), opt = k => `<option value="${k}" ${g.tema === k ? 'selected' : ''}>${esc(unitName(k))}</option>`;
  const byC = c => Object.keys(UNIT_T).filter(k => k.startsWith(`c${c + 1}-`));
  return `<label class="field"><span>${L('Tema que treballeu ara', 'Tema que trabajáis ahora')}</span><select onchange="grupTema(${g.id},this.value)"><option value="">${L("Cap (cada alumne tria el seu)", 'Ninguno (cada alumno elige el suyo)')}</option>${cs.length === 1 ? byC(cs[0]).map(opt).join('') : cs.map(c => `<optgroup label="${esc(curs(c))}">${byC(c).map(opt).join('')}</optgroup>`).join('')}</select>
    <small>${g.tema ? L(`Marcat el ${fdate(localDay(g.tema_at))} · l'app el posa a la pantalla principal: 70 % del tema i 30 % de repàs.`, `Marcado el ${fdate(localDay(g.tema_at))} · la app lo pone en la pantalla principal: 70 % del tema y 30 % de repaso.`) : L("Si el marqueu, l'app el posarà a la pantalla principal de tots els alumnes del grup.", 'Si lo marcáis, la app lo pondrá en la pantalla principal de todos los alumnos del grupo.')}</small></label>`;
}
const localDay = d => { const x = d ? new Date(d) : new Date(); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`; };
const modeSummary = g => { const o = g.opts || {}, off = ['batalles', 'intercanvis', 'xat'].filter(k => k === 'xat' ? o.xat !== true : o[k] === false).length; return off ? L(` · ${off} apagat${off > 1 ? 's' : ''}`, ` · ${off} desactivado${off > 1 ? 's' : ''}`) : L(' · tot actiu', ' · todo activo'); };
async function grupTema(id, v) {
  const j = await act('grup_tema', { id, tema: v || null }), g = GRUPS.find(x => x.id === id);
  if (!j.ok) return toast(L("No s'ha pogut desar el tema.", 'No se ha podido guardar el tema.'));
  g.tema = j.tema; g.tema_at = j.tema ? new Date().toISOString() : null; vGrups();
  toast(j.tema ? L("Tema desat. Els alumnes el veuran la pròxima vegada que obrin l'app.", 'Tema guardado. Los alumnos lo verán la próxima vez que abran la app.') : L('Tema tret.', 'Tema quitado.'));
}
async function grupOpt(id, k, on, el) {
  const g = GRUPS.find(x => x.id === id), j = await act('grup_opts', { id, opts: { ...(g.opts || {}), [k]: on } });
  if (!j.ok) { toast(L("No s'ha pogut desar.", 'No se ha podido guardar.')); return vGrups(); }
  g.opts = j.opts; const sm = el && $('.gopts summary small', el.closest('.gc')); if (sm) sm.textContent = modeSummary(g);
  toast(on ? L('Activat per a aquest grup.', 'Activado para este grupo.') : L('Apagat per a aquest grup.', 'Desactivado para este grupo.'));
}
function vGrups() {
  const mine = GRUPS;
  shell('grups', L('Grups', 'Grupos'), mine.length ? `<div class="gcards">${mine.map(grupCard).join('')}</div>` : `<div class="card">${emptyState('school', L('Encara no tens cap grup', 'Aún no tienes ningún grupo'), L('Crea un grup i comparteix el codi amb els alumnes.', 'Crea un grupo y comparte el código con los alumnos.'), `<button class="btn primary" onclick="grupModal()">${ico('plus')}${L('Nou grup', 'Nuevo grupo')}</button>`)}</div>`,
    { acts: `${ADMIN || (ME && ME.rol === 'admin_centre') ? `<button class="btn" onclick="cursModal()">${ico('trending-up')}${L('Passa de curs', 'Pasar de curso')}</button>` : ''}<button class="btn primary" onclick="grupModal()">${ico('plus')}${L('Nou grup', 'Nuevo grupo')}</button>`, switcher: false });
}
function grupMenu(e, id) {
  e.stopPropagation(); closePops(); e.currentTarget.insertAdjacentHTML('beforeend', `<div class="pop right" onclick="event.stopPropagation()"><button onclick="altaModal(${id})">${ico('plus')}${L('Afegeix alumnes', 'Añadir alumnos')}</button><button onclick="grupModal(${id})">${ico('pencil')}${L('Edita', 'Editar')}</button><button onclick="grupCodi(${id})">${ico('refresh-cw')}${L('Genera un codi nou', 'Generar un código nuevo')}</button><hr><button class="danger" onclick="grupOff(${id})">${ico('trash-2')}${L('Tanca el grup', 'Cerrar el grupo')}</button></div>`);
}
function grupModal(id) {
  closePops(); const g = GRUPS.find(x => x.id === id) || {};
  const docs = (D.docents || []).filter(d => ADMIN || d.centre_id === ME?.centre_id);
  const T = typeof TECH_T !== 'undefined' ? TECH_T : null;
  modal(`<h3>${id ? L('Edita el grup', 'Editar el grupo') : L('Nou grup', 'Nuevo grupo')}</h3>
    <label class="field"><span>${L('Nom del grup', 'Nombre del grupo')}</span><input id="g_nom" value="${esc(g.nom || '')}" placeholder="${L('p. ex. Robòtica dimarts', 'p. ej. Robótica martes')}"></label>
    ${id ? '' : `<div class="field"><span>${L('App', 'App')}</span><div class="seg2"><label><input type="radio" name="g_app" value="tech" checked onchange="grupAppUI()"><b>Numi Tech</b><small>${L('Programació i robòtica (extraescolars)', 'Programación y robótica (extraescolares)')}</small></label><label><input type="radio" name="g_app" value="mates" onchange="grupAppUI()"><b>Numi Mates</b><small>${L('Matemàtiques de primària', 'Matemáticas de primaria')}</small></label></div></div>
      ${T ? `<div class="field" id="g_techw"><span>${L('Cursos del grup', 'Cursos del grupo')}</span><div class="chk">${Object.entries(T.courses).map(([c, x], i) => `<label><input type="checkbox" value="${c}" ${i === 0 ? 'checked' : ''}> ${esc(tx(x.n))} <small class="t3">${esc(tx(x.age))}</small></label>`).join('')}</div></div>` : ''}`}
    <label class="field" id="g_cursw" ${id && !isTechG(g) ? '' : 'style="display:none"'}><span>${L('Nivell (Numi Mates)', 'Nivel (Numi Mates)')}</span><select id="g_curs"><option value="">—</option>${CURS.map((c, i) => `<option value="${i}" ${g.curs === i ? 'selected' : ''}>${tx(c)}</option>`).join('')}</select></label>
    ${ADMIN && !id ? `<label class="field"><span>${L('Centre', 'Centro')}</span><select id="g_centre">${(D.centres || []).map(c => `<option value="${c.id}">${esc(c.nom)}</option>`).join('')}</select>${(D.centres || []).length ? '' : `<small>${L('Encara no hi ha cap centre: primer crea\'n un a «Centres».', 'Aún no hay ningún centro: primero crea uno en «Centros».')}</small>`}</label>` : ''}
    ${ADMIN || ME?.rol === 'admin_centre' ? `<label class="field"><span>${L('Docent titular', 'Docente titular')}</span><select id="g_doc" onchange="grupCoUI()"><option value="">${L('Sense docent', 'Sin docente')}</option>${docs.map(d => `<option value="${d.id}" ${g.docent_id === d.id ? 'selected' : ''}>${esc(d.nom)}</option>`).join('')}</select></label>
    ${id ? (() => { const co = docs.filter(d => d.centre_id === g.centre_id || (g.codocents || []).includes(d.id)); return co.length > 1 ? `<div class="field" id="g_cow"><span>${L('Altres docents del grup', 'Otros docentes del grupo')} <small class="t3">${L('(opcional: un substitut, una parella pedagògica…)', '(opcional: un sustituto, una pareja pedagógica…)')}</small></span>
      <div class="chk" id="g_co">${co.map(d => `<label data-id="${d.id}" ${g.docent_id === d.id ? 'style="display:none"' : ''}><input type="checkbox" value="${d.id}" ${(g.codocents || []).includes(d.id) ? 'checked' : ''}> ${esc(d.nom)}${d.usuari ? ` <small class="t3 mono">${esc(d.usuari)}</small>` : ''}</label>`).join('')}</div>
      <small class="t3">${L('Veuen i porten el grup igual que el titular: obrir sessions, alumnes, material…', 'Ven y llevan el grupo igual que el titular: abrir sesiones, alumnos, material…')}</small></div>` : ''; })() : ''}` : ''}
    <div class="err-msg" id="g_err"></div>
    <div class="acts"><button class="btn" onclick="closeModal()">${L('Cancel·la', 'Cancelar')}</button><button class="btn primary" onclick="grupSave(${id || 0})">${id ? L('Desa els canvis', 'Guardar los cambios') : L('Crea el grup i afegeix alumnes', 'Crear el grupo y añadir alumnos')}</button></div>`, 'w560');
  $('#g_nom').focus();
}
// el titular no surt a la llista dels altres docents del grup
function grupCoUI() { const t = $('#g_doc')?.value; $$('#g_co label').forEach(l => { const me = l.dataset.id === t; l.style.display = me ? 'none' : ''; if (me) l.querySelector('input').checked = false; }); }
function grupAppUI() { const t = ($('input[name=g_app]:checked') || {}).value === 'tech'; const a = $('#g_techw'), b = $('#g_cursw'); if (a) a.style.display = t ? '' : 'none'; if (b) b.style.display = t ? 'none' : ''; }
// alta d'alumnes: una fila per alumne (nom, usuari, contrasenya), amb usuari i contrasenya proposats automàticament.
// També es pot enganxar una llista (d'un full de càlcul o escrita: «Nom Cognom usuari contrasenya»). Es creen ja dins del grup.
let ALTA = [];
const ALW = ['sol', 'lluna', 'mar', 'riu', 'estel', 'bosc', 'cel', 'roca', 'vent', 'pluja', 'neu', 'flor', 'llum', 'ona', 'niu', 'pi', 'gat', 'drac', 'robot', 'bit'];
const altaPass = () => ALW[Math.floor(Math.random() * ALW.length)] + (10 + Math.floor(Math.random() * 90));
const altaUser = n => { const p = String(n || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9 ]/g, '').trim().split(/\s+/).filter(Boolean); return p.length ? (p[0] + (p[1] ? '.' + p[1][0] : '')).slice(0, 15) + (10 + Math.floor(Math.random() * 90)) : ''; };
const altaBad = r => !r.name ? L('falta el nom', 'falta el nombre') : !/^[a-z0-9._-]{3,20}$/.test(r.username) ? L('usuari: 3-20 lletres sense accents, números, punt o guió', 'usuario: 3-20 letras sin acentos, números, punto o guion') : r.password.length < 4 ? L('contrasenya: mínim 4 caràcters', 'contraseña: mínimo 4 caracteres') : '';
const isTechG = g => !!(g && g.opts && g.opts.app === 'tech');
function altaRow(r, i) {
  return `<div class="arow" data-i="${i}"><input class="an" placeholder="${L('Nom i cognom', 'Nombre y apellido')}" value="${esc(r.name)}" oninput="altaEdit(${i},'name',this.value)" onblur="altaAuto(${i})">
    <input class="au mono" placeholder="${L('usuari', 'usuario')}" value="${esc(r.username)}" autocapitalize="none" oninput="altaEdit(${i},'username',this.value.toLowerCase())">
    <input class="ap mono" placeholder="${L('contrasenya', 'contraseña')}" value="${esc(r.password)}" oninput="altaEdit(${i},'password',this.value)">
    <button class="ib" onclick="altaDel(${i})" aria-label="${L('Treu', 'Quitar')}" ${ALTA.length < 2 ? 'disabled' : ''}>${ico('x')}</button>
    <small class="aerr" id="ae${i}"></small></div>`;
}
function altaDraw() {
  const el = $('#al_rows'); if (!el) return;
  el.innerHTML = ALTA.map(altaRow).join(''); altaCheck();
}
function altaCheck() {
  let n = 0; ALTA.forEach((r, i) => { const e = $('#ae' + i), bad = (r.name || r.username || r.password) ? altaBad(r) : ''; if (e) e.textContent = bad; if (r.name && !bad) n++; });
  const go = $('#al_go'), bad = ALTA.some(r => (r.name || r.username) && altaBad(r));
  if (go) { go.disabled = !n || bad; go.textContent = n ? L(`Crea ${n} ${n === 1 ? 'alumne' : 'alumnes'}`, `Crear ${n} ${n === 1 ? 'alumno' : 'alumnos'}`) : L('Crea els alumnes', 'Crear los alumnos'); }
}
function altaEdit(i, k, v) { ALTA[i][k] = v.trim ? (k === 'name' ? v : v.trim()) : v; altaCheck(); }
function altaAuto(i) { const r = ALTA[i]; if (r.name && !r.username) { r.username = altaUser(r.name); if (!r.password) r.password = altaPass(); altaDraw(); const n = $(`.arow[data-i="${i + 1}"] .an`); n && n.focus(); } }
function altaAdd() { ALTA.push({ name: '', username: '', password: '' }); altaDraw(); const r = $$('.arow .an'); r[r.length - 1].focus(); }
function altaDel(i) { ALTA.splice(i, 1); if (!ALTA.length) ALTA.push({ name: '', username: '', password: '' }); altaDraw(); }
// enganxar una llista: tabulacions, punt i coma, comes o espais (les dues últimes paraules són usuari i contrasenya)
function altaPaste() {
  const t = ($('#al_txt').value || '').split(/\r?\n/).map(l => l.trim()).filter(Boolean), out = [];
  for (const l of t) {
    let c = l.includes('\t') ? l.split('\t') : /[;,]/.test(l) ? l.split(/\s*[;,]\s*/) : l.split(/\s+/);
    c = c.map(x => x.trim()).filter(Boolean); if (!c.length || /^(alumn|nom|nombre|name)$/i.test(c[0])) continue;
    if (c.length >= 3 && /^[a-z0-9._-]{3,20}$/i.test(c[c.length - 2])) out.push({ name: c.slice(0, -2).join(' '), username: c[c.length - 2].toLowerCase(), password: c[c.length - 1] });
    else { const name = c.join(' '); out.push({ name, username: altaUser(name), password: altaPass() }); }
  }
  ALTA = [...ALTA.filter(r => r.name), ...out]; if (!ALTA.length) ALTA.push({ name: '', username: '', password: '' });
  $('#al_txt').value = ''; $('#al_pastebox').hidden = true; altaDraw();
}
function altaModal(id) {
  closePops(); const g = GRUPS.find(x => x.id === id); if (!g) return; const tech = isTechG(g);
  ALTA = [{ name: '', username: '', password: '' }];
  modal(`<h3>${L('Afegeix alumnes a', 'Añadir alumnos a')} ${esc(g.nom)}</h3>
    <p class="t3" style="margin:-6px 0 12px">${tech ? 'Numi Tech' : 'Numi Mates'} · ${L("Escriu el nom: l'usuari i la contrasenya es proposen sols (els pots canviar).", 'Escribe el nombre: el usuario y la contraseña se proponen solos (los puedes cambiar).')}</p>
    <div class="ahead"><span>${L('Nom', 'Nombre')}</span><span>${L('Usuari', 'Usuario')}</span><span>${L('Contrasenya', 'Contraseña')}</span><span></span></div>
    <div id="al_rows" class="arows"></div>
    <div class="aacts"><button class="btn" onclick="altaAdd()">${ico('plus')}${L('Afegeix un altre alumne', 'Añadir otro alumno')}</button><label class="btn ghost" title="${L('CSV de secretaria o exportat de Google Classroom', 'CSV de secretaría o exportado de Google Classroom')}">${ico('download')}${L('Puja un CSV', 'Subir un CSV')}<input type="file" accept=".csv,text/csv,.txt" hidden onchange="altaCsv(this)"></label><button class="btn ghost" onclick="$('#al_pastebox').hidden=false;$('#al_txt').focus()">${ico('copy')}${L('Enganxa una llista', 'Pegar una lista')}</button></div>
    <div id="al_pastebox" hidden><label class="field"><span>${L('Una línia per alumne. Pot ser només el nom, o «nom usuari contrasenya».', 'Una línea por alumno. Puede ser solo el nombre, o «nombre usuario contraseña».')}</span><textarea id="al_txt" rows="5" style="height:auto;padding:8px 12px;font:13px/1.5 ui-monospace,Menlo,monospace" placeholder="Laia Puig&#10;Pau Serra pau.s 1234"></textarea></label><button class="btn primary sm" onclick="altaPaste()">${L('Afegeix-los', 'Añadirlos')}</button></div>
    <div style="display:flex;gap:12px;flex-wrap:wrap;margin-top:12px">
      ${tech ? '' : `<label class="field" style="flex:1;min-width:200px"><span>${L('Curs on comencen', 'Curso en el que empiezan')}</span><select id="al_mode" onchange="$('#al_refw').style.display=this.value==='prova'?'':'none'"><option value="prova" selected>🧭 ${L('Ho decideix la prova de nivell', 'Lo decide la prueba de nivel')}</option>${CURS.map((c, i) => `<option value="${i}">${tx(c)}</option>`).join('')}</select></label>
      <label class="field" id="al_refw" style="flex:1;min-width:200px"><span>${L('La prova parteix de', 'La prueba parte de')}</span><select id="al_curs">${CURS.map((c, i) => `<option value="${i}" ${(g.curs ?? 3) === i ? 'selected' : ''}>${tx(c)}</option>`).join('')}</select></label>`}
      <label class="field" style="flex:1;min-width:140px"><span>${L("Idioma de l'app", 'Idioma de la app')}</span><select id="al_lang"><option value="ca" ${LANG === 'ca' ? 'selected' : ''}>Català</option><option value="es" ${LANG === 'es' ? 'selected' : ''}>Castellano</option></select></label></div>
    <div class="err-msg" id="al_err"></div>
    <div class="acts"><button class="btn" onclick="closeModal()">${L('Cancel·la', 'Cancelar')}</button><button class="btn primary" id="al_go" disabled onclick="altaGo(${id})">${L('Crea els alumnes', 'Crear los alumnos')}</button></div>`, 'w720');
  altaDraw(); $('.arow .an').focus();
}
async function altaGo(id) {
  const rows = ALTA.filter(r => r.name && !altaBad(r)); if (!rows.length) return;
  $('#al_go').disabled = true; $('#al_go').textContent = L('Creant…', 'Creando…'); $('#al_err').textContent = '';
  const g = GRUPS.find(x => x.id === id), tech = isTechG(g), pv = !tech && $('#al_mode').value === 'prova';
  const j = await act('alta', { grup: id, rows, curs: tech ? 0 : pv ? +$('#al_curs').value : +$('#al_mode').value, lang: $('#al_lang').value, prova: pv });
  if (!j.ok) { $('#al_err').textContent = j.error === 'permís' ? L('No tens permís en aquest grup.', 'No tienes permiso en este grupo.') : L("No s'ha pogut fer. Torna-ho a provar.", 'No se ha podido hacer. Vuelve a intentarlo.'); altaCheck(); return; }
  j.rows.forEach(r => { const o = rows.find(x => x.username === r.username); if (o) r.password = o.password; });
  altaShow(j, g);
}
// resultat: qui s'ha creat i qui no (i per què), i les targetes d'accés per imprimir i repartir
const APPURL = g => isTechG(g) ? 'https://mates-numi.vercel.app/?v=tech' : 'https://app.numimates.com';
function altaShow(j, g) {
  const E = { 'usuari-ocupat': L('aquest usuari ja existeix: canvia-li el nom', 'este usuario ya existe: cámbiale el nombre'), 'usuari-format': L('usuari no vàlid', 'usuario no válido'), 'contrasenya-format': L('contrasenya no vàlida', 'contraseña no válida'), nom: L('falta el nom', 'falta el nombre') };
  const okR = j.rows.filter(r => r.ok), koR = j.rows.filter(r => !r.ok);
  ALTA = koR.map(r => ({ name: r.name || '', username: r.username || '', password: r.password || altaPass() }));
  ALTA.last = { rows: okR, g };
  modal(`<h3>${L(`${okR.length} de ${j.rows.length} alumnes creats`, `${okR.length} de ${j.rows.length} alumnos creados`)}</h3>
    ${okR.length ? `<div class="tw" style="max-height:300px"><table><thead><tr><th>${L('Alumne', 'Alumno')}</th><th>${L('Usuari', 'Usuario')}</th><th>${L('Contrasenya', 'Contraseña')}</th></tr></thead><tbody>${okR.map(r => `<tr style="cursor:default"><td>${esc(r.name)}</td><td class="mono">${esc(r.username)}</td><td class="mono">${esc(r.password || '')}</td></tr>`).join('')}</tbody></table></div>
      <p class="t3">${L(`Entren a ${esc(APPURL(g))} amb el seu usuari i contrasenya. Ja són dins del grup. Apunta't les contrasenyes o imprimeix les targetes ara: després no es tornen a mostrar.`, `Entran en ${esc(APPURL(g))} con su usuario y contraseña. Ya están dentro del grupo. Apúntate las contraseñas o imprime las tarjetas ahora: después no se vuelven a mostrar.`)}</p>` : ''}
    ${koR.length ? `<div class="err-box"><b>${L('No creats', 'No creados')}</b><ul>${koR.map(r => `<li>${esc(r.name || '')} (${esc(r.username || '')}): ${E[r.error] || r.error}</li>`).join('')}</ul></div>` : ''}
    <div class="acts">${koR.length ? `<button class="btn" onclick="altaRetry(${g.id})">${L('Corregeix els que falten', 'Corregir los que faltan')}</button>` : ''}${okR.length ? `<button class="btn" onclick="altaCards()">${ico('printer')}${L("Imprimeix les targetes d'accés", 'Imprimir las tarjetas de acceso')}</button>` : ''}<button class="btn primary" onclick="closeModal();reload()">${L('Fet', 'Hecho')}</button></div>`, 'w720');
}
function altaRetry(id) { const keep = ALTA.slice(); altaModal(id); ALTA = keep.length ? keep : ALTA; altaDraw(); }
function altaCards() {
  const { rows, g } = ALTA.last || {}; if (!rows) return;
  const w = window.open('', '_blank'); if (!w) return toast(L("El navegador ha bloquejat la finestra. Permet les finestres emergents d'aquest web.", 'El navegador ha bloqueado la ventana. Permite las ventanas emergentes de esta web.'));
  return cardsDoc(w, `${L("Targetes d'accés", 'Tarjetas de acceso')} · ${g.nom}`, rows.map(r => ({ name: r.name, code: r.code, username: r.username, password: r.password || null, grup: g.nom, app: isTechG(g) ? 'Numi Tech' : 'Numi Mates', url: APPURL(g) })));
}
async function grupSave(id) {
  if (ADMIN && !id && !(D.centres || []).length) return $('#g_err').textContent = L('Primer crea un centre (menú «Centres»).', 'Primero crea un centro (menú «Centros»).');
  const app = id ? null : ($('input[name=g_app]:checked') || {}).value || 'mates';
  const courses = $$('#g_techw input:checked').map(i => i.value);
  if (app === 'tech' && !courses.length) return $('#g_err').textContent = L('Tria almenys un curs.', 'Elige al menos un curso.');
  const j = await act('grup_save', { id: id || undefined, nom: $('#g_nom').value, curs: app === 'tech' ? '' : $('#g_curs').value, centre_id: $('#g_centre')?.value, docent_id: $('#g_doc')?.value,
    codocents: $('#g_co') ? $$('#g_co input:checked').map(i => +i.value) : undefined });
  if (!j.ok) return $('#g_err').textContent = j.error === 'nom' ? L('Posa un nom al grup.', 'Pon un nombre al grupo.') : j.error === 'centre' ? L('Tria el centre del grup.', 'Elige el centro del grupo.') : j.error === 'permís' ? L("No tens permís per editar aquest grup.", 'No tienes permiso para editar este grupo.') : L("No s'ha pogut desar.", 'No se ha podido guardar.');
  if (id) { closeModal(); toast(L('Grup desat.', 'Grupo guardado.')); return reload(); }
  let gid = j.grup && j.grup.id;
  if (app === 'tech' && gid) { const o = await act('grup_opts', { id: gid, opts: { app: 'tech', tech: { courses, fins: {}, casa: true } }, app_canvi: true }); if (o.ok) j.grup.opts = o.opts; }
  closeModal(); toast(L(`Grup creat. Codi: ${j.grup.codi}`, `Grupo creado. Código: ${j.grup.codi}`));
  await reload();
  if (gid && GRUPS.some(x => x.id === gid)) altaModal(gid);
}
async function grupCodi(id) { closePops(); if (!await confirmBox(L('Generar un codi nou?', '¿Generar un código nuevo?'), L("L'actual deixarà de funcionar. Els alumnes que ja són dins no en sortiran.", 'El actual dejará de funcionar. Los alumnos que ya están dentro no saldrán.'), L("Genera'n un de nou", 'Generar uno nuevo'), false)) return; const j = await act('grup_codi', { id }); toast(L(`Codi nou: ${j.codi}`, `Código nuevo: ${j.codi}`)); reload(); }
async function grupOff(id) { closePops(); const g = GRUPS.find(x => x.id === id); if (!await confirmBox(L(`Tancar el grup ${g.nom}?`, `¿Cerrar el grupo ${g.nom}?`), L('Els alumnes en sortiran i tornaran al pla gratuït.', 'Los alumnos saldrán y volverán al plan gratuito.'), L('Tanca el grup', 'Cerrar el grupo'))) return; await act('grup_off', { id }); toast(L('Grup tancat.', 'Grupo cerrado.')); reload(); }
// enllaç per entrar a la classe amb el codi ja escrit: els grups de Numi Tech van a la seva app (APPURL), la resta a Numi Mates
const JOIN = (c, g) => g && isTechG(g) ? APPURL(g) + (APPURL(g).includes('?') ? '&' : '?') + 'classe=' + c : `https://app.numimates.com/?classe=${c}`;
function copyInstr(c, id) {
  const g = GRUPS.find(x => x.id === id);
  if (g && isTechG(g)) return copyTxt(L(`Per entrar a la classe de Numi Tech:\n1. Obre ${JOIN(c, g)}\n2. Si no s'obre sol, toca «Tinc un codi de classe» i escriu el codi: ${c}\n3. Escriu el teu nom i inventa't un usuari i una contrasenya (apunta-te-les!)`, `Para entrar en la clase de Numi Tech:\n1. Abre ${JOIN(c, g)}\n2. Si no se abre solo, toca «Tengo un código de clase» y escribe el código: ${c}\n3. Escribe tu nombre e inventa un usuario y una contraseña (¡apúntalos!)`), L("Instruccions copiades. Enganxa-les al grup de la classe o a l'aula virtual.", 'Instrucciones copiadas. Pégalas en el grupo de la clase o en el aula virtual.'));
  copyTxt(L(`Per unir-te a la classe a Numi Mates:\n1. Obre ${JOIN(c)}\n2. Si no s'obre sol: Perfil → «Tinc un codi de classe»\n3. Escriu el codi: ${c}`, `Para unirte a la clase en Numi Mates:\n1. Abre ${JOIN(c)}\n2. Si no se abre solo: Perfil → «Tinc un codi de classe»\n3. Escribe el código: ${c}`), L("Instruccions copiades. Enganxa-les al grup de la classe o a l'aula virtual.", 'Instrucciones copiadas. Pégalas en el grupo de la clase o en el aula virtual.')); }
let PROJ_T;
function projectar(id) {
  const g = GRUPS.find(x => x.id === id), qr = window.qrcode ? (() => { const q = qrcode(0, 'M'); q.addData(JOIN(g.codi, g)); q.make(); return q.createSvgTag({ cellSize: 8, margin: 0, scalable: true }); })() : '';
  const cnt = () => `${ROWS.filter(r => r.grup_id === id).length} ${L('alumnes ja són dins', 'alumnos ya están dentro')}`;
  document.body.insertAdjacentHTML('beforeend', `<div class="proj"><button class="btn close" onclick="$('.proj').remove();clearInterval(PROJ_T)">${ico('x')}${L('Tanca', 'Cerrar')}</button>
    <div><h2>${L('Uneix-te a la classe', 'Únete a la clase')} ${esc(g.nom)}</h2><ol>${isTechG(g) ? `<li>${L('Obre', 'Abre')} <b>${esc(APPURL(g).replace('https://', ''))}</b></li><li>${L('Toca «Tinc un codi de classe»', 'Toca «Tengo un código de clase»')}</li>` : `<li>${L('Obre', 'Abre')} <b>app.numimates.com</b></li><li>${L('Ves a Perfil → Tinc un codi de classe', 'Ve a Perfil → Tengo un código de clase')}</li>`}<li>${L('Escriu aquest codi', 'Escribe este código')}</li></ol><code>${esc(g.codi)}</code><div class="cnt" id="pcnt">${cnt()}</div></div>
    <div class="qr">${qr}${qr ? `<p>${L('O escaneja aquest codi amb la tauleta', 'O escanea este código con la tableta')}</p>` : ''}</div></div>`);
  clearInterval(PROJ_T); PROJ_T = setInterval(async () => { if (!$('.proj')) return clearInterval(PROJ_T); const h = location.hash; await fetch('/api/profe', { headers: AUTH() }).then(r => r.json()).then(j => { if (!j || !Array.isArray(j.rows)) return; D = j; ROWS = j.rows.map(enrich); const e = $('#pcnt'); if (e) e.textContent = cnt(); }).catch(() => { }); }, 15000);
}

/* ---------- Informes ---------- */
function vInformes(tab = 'sentits') {
  const R = scope().slice().sort((a, b) => a.name.localeCompare(b.name)), tabs = [['sentits', L('Sentits', 'Sentidos')], ['porta', L('Porta del Cavaller', 'Puerta del Caballero')], ['evolucio', L('Evolució', 'Evolución')], ['exporta', L('Exporta', 'Exportar')]];
  let body = '';
  const HEAT = ['#F2EBF6', '#DCC6E8', '#B98FD0', '#8A55A8', '#602B7A'], hc = p => p == null ? null : HEAT[Math.min(4, Math.floor(p / 20))];
  if (tab === 'sentits') {
    const tot = k => { let c = 0, t = 0; R.forEach(r => { c += r.sent[k].c; t += r.sent[k].t; }); return t ? Math.round(100 * c / t) : null; };
    const glob = r => { let c = 0, t = 0; Object.values(r.sent).forEach(s => { c += s.c; t += s.t; }); return t >= 20 ? Math.round(100 * c / t) : null; };
    const cell = (p, n, who, k) => p == null || n < 20 ? `<td class="h t3" style="background:var(--none-bg)">—</td>` : `<td class="h num" style="background:${hc(p)};color:${p >= 60 ? '#fff' : 'var(--text)'}" title="${esc(who)} · ${esc(k)} · ${p} % (${n} ${L('respostes', 'respuestas')})">${p}</td>`;
    const weak = Object.keys(SENT).map(k => [k, tot(k)]).filter(x => x[1] != null).sort((a, b) => a[1] - b[1]).slice(0, 2);
    body = R.length ? `<div class="grid12"><div class="c8"><div class="tw"><table class="heat"><thead><tr><th class="stick">${L('Alumne', 'Alumno')}</th>${Object.keys(SENT).map(k => `<th class="r">${tx(SENT[k][0])}</th>`).join('')}<th class="r">Global</th></tr></thead><tbody>
      <tr class="avg"><td class="stick">${L('Mitjana del grup', 'Media del grupo')}</td>${Object.keys(SENT).map(k => { const p = tot(k); return p == null ? '<td class="h">—</td>' : `<td class="h num">${p}</td>`; }).join('')}<td class="h num">—</td></tr>
      ${R.map(r => `<tr onclick="location.hash='#/alumnes/${encodeURIComponent(r.code)}'"><td class="stick"><div class="nm">${avatar(r)}<b>${esc(r.name)}</b></div></td>${Object.keys(SENT).map(k => cell(r.sent[k].pct, r.sent[k].t, r.name, tx(SENT[k][0]))).join('')}${(() => { const g = glob(r); return g == null ? '<td class="h t3" style="background:var(--none-bg)">—</td>' : `<td class="h num" style="background:${hc(g)};color:${g >= 60 ? '#fff' : 'var(--text)'}">${g}</td>`; })()}</tr>`).join('')}</tbody></table></div></div>
      <aside class="c4"><div class="card pad"><div class="sec-h"><h2>${L('Punts febles del grup', 'Puntos débiles del grupo')}</h2></div>${weak.length ? weak.map(([k, p]) => `<div style="margin-bottom:14px"><b style="font-weight:600">${tx(SENT[k][1])}</b> <span class="t3">· ${p} %</span><p class="t2" style="margin:4px 0 0;font-size:13px">${R.filter(r => r.sent[k].t >= 20 && r.sent[k].pct < 60).map(r => esc(r.name)).join(', ') || L('Cap alumne per sota del 60 %.', 'Ningún alumno por debajo del 60 %.')}</p></div>`).join('') : `<p class="t3" style="margin:0">${L('Encara hi ha poques dades.', 'Aún hay pocos datos.')}</p>`}</div></aside></div>` : emptyState('chart-column', L('Encara no hi ha dades', 'Aún no hay datos'), '');
  } else if (tab === 'porta') {
    const U = {}; R.forEach(r => r.exams.forEach(x => (U[x.uid] ||= []).push({ r, x })));
    const rows = Object.entries(U).sort((a, b) => a[0].localeCompare(b[0], undefined, { numeric: true })); const mx = mixed(R);
    body = rows.length ? `<div class="tw"><table><thead><tr><th>${L('Unitat', 'Unidad')}</th><th class="r">${L('Han intentat', 'Han intentado')}</th><th class="r">${L('Superada', 'Superada')}</th><th class="r">${L('No superada', 'No superada')}</th><th class="r">${L('Mitjana', 'Media')}</th><th class="r">${L('Intents mitjans', 'Intentos medios')}</th></tr></thead><tbody>
      ${rows.map(([uid, l], i) => { const ok = l.filter(z => z.x.best >= 75).length, avgB = l.reduce((s, z) => s + (z.x.best || 0), 0) / l.length, avgT = l.reduce((s, z) => s + (z.x.tries || 1), 0) / l.length; return `<tr onclick="const e=document.getElementById('pu${i}');e.hidden=!e.hidden"><td>${ico('chevron-right', 't3')} ${esc(unitName(uid, mx))}</td><td class="r num">${l.length}</td><td class="r num">${ok} (${Math.round(100 * ok / l.length)} %)</td><td class="r num">${l.length - ok}</td><td class="r num">${to12(avgB)}/12</td><td class="r num">${avgT.toFixed(1).replace('.', LANG === 'es' || LANG === 'ca' ? ',' : '.')}</td></tr>
        <tr id="pu${i}" hidden><td colspan="6" style="height:auto;padding:8px 16px 12px 40px;background:var(--surface-2);white-space:normal">${l.map(z => `<span style="display:inline-flex;gap:6px;align-items:center;margin:4px 16px 4px 0"><i class="dot ${z.x.best >= 75 ? 'good' : 'crit'}"></i>${esc(z.r.name)} · ${to12(z.x.best)}/12 · ${z.x.tries || 1} ${L('intents', 'intentos')}</span>`).join('')}</td></tr>`; }).join('')}</tbody></table></div>` : `<div class="card">${emptyState('lock-open', L('Encara ningú no ha arribat a cap porta', 'Aún nadie ha llegado a ninguna puerta'), '')}</div>`;
  } else if (tab === 'evolucio') {
    const E = R.filter(r => r.tests.length);
    body = E.length ? `<div class="tw"><table><thead><tr><th>${L('Alumne', 'Alumno')}</th><th class="r">${L('Primera prova', 'Primera prueba')}</th><th class="r">${L('Última prova', 'Última prueba')}</th><th class="r">${L('Diferència', 'Diferencia')}</th><th class="r">${L('Proves', 'Pruebas')}</th></tr></thead><tbody>
      ${E.map(r => { const f = r.tests[0], l = r.lt, d = l.pct - f.pct; return `<tr onclick="location.hash='#/alumnes/${encodeURIComponent(r.code)}'"><td><div class="nm">${avatar(r)}<b>${esc(r.name)}</b></div></td><td class="r num">${f.pct} % <span class="t3">· ${fdate(f.date)}</span></td><td class="r num">${l.pct} % <span class="t3">· ${fdate(l.date)}</span></td><td class="r num ${r.tests.length < 2 ? 't3' : d >= 0 ? 'up' : 'down'}">${r.tests.length < 2 ? '—' : (d >= 0 ? '+' : '') + d}</td><td class="r num">${r.tests.length}</td></tr>`; }).join('')}</tbody></table></div>`
      : `<div class="card">${emptyState('trending-up', L("Encara no hi ha proves d'evolució", 'Aún no hay pruebas de evolución'), L("La primera surt als 14 dies d'haver començat.", 'La primera sale a los 14 días de empezar.'))}</div>`;
  } else {
    body = `<div class="card">${[['csvResum', L('Resum per alumne', 'Resumen por alumno'), L('Nivell, activitat, lliçons, precisió, evolució, porta, usuari, codi, XP i ratxa.', 'Nivel, actividad, lecciones, precisión, evolución, puerta, usuario, código, XP y racha.')], ['csvSentits', L('Sentits per alumne', 'Sentidos por alumno'), L('El percentatge i el nombre de respostes de cada sentit.', 'El porcentaje y el número de respuestas de cada sentido.')], ['csvPorta', L('Porta del Cavaller per unitat', 'Puerta del Caballero por unidad'), L('Una fila per alumne i unitat, amb la millor nota, l\'última i els intents.', 'Una fila por alumno y unidad, con la mejor nota, la última y los intentos.')]].map(([fn, t, d]) => `<div class="exp-row"><div><b>${t}</b><span>${d}</span></div><button class="btn" onclick="${fn}()">${ico('download')}${L('Descarrega CSV', 'Descargar CSV')}</button></div>`).join('')}</div>`;
  }
  shell('informes', L('Informes', 'Informes'), `<nav class="tabs">${tabs.map(([k, t]) => `<a href="#/informes/${k}" class="${tab === k ? 'on' : ''}">${t}</a>`).join('')}</nav>${body}`, { fluid: tab === 'sentits' || tab === 'porta' });
}
// cel·la de CSV: entre cometes i, si és text que comença per = + - @ (fórmula d'Excel), amb un apòstrof davant
const csvQ = v => `"${(typeof v === 'string' && /^[=+\-@\t\r]/.test(v) ? "'" + v : String(v ?? '')).replace(/"/g, '""')}"`;
function download(name, head, rows) {
  const s = '﻿' + [head, ...rows].map(r => r.map(csvQ).join(';')).join('\n');
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([s], { type: 'text/csv' }));
  const g = G === 'online' ? 'online' : G ? gName(+G).replace(/\W+/g, '-').toLowerCase() : 'tots'; a.download = `numi-${g}-${name}-${TODAY}.csv`; a.click();
}
function csvResum(rows) { download('resum', [L('Alumne', 'Alumno'), L('Usuari', 'Usuario'), L('Codi', 'Código'), L('Grup', 'Grupo'), L('Alta', 'Alta'), 'App', L('Pla', 'Plan'), L('Nivell', 'Nivel'), L('Última activitat', 'Última actividad'), L('Dies actius (14 d)', 'Días activos (14 d)'), L('Lliçons', 'Lecciones'), L('Precisió %', 'Precisión %'), L('Última prova %', 'Última prueba %'), L('Porta (última)', 'Puerta (última)'), 'XP', L('Ratxa', 'Racha')], (Array.isArray(rows) ? rows : filteredOrScope()).map(r => [r.name, r.username || '', r.code, r.grup_id ? gName(r.grup_id) : 'Online', r.alta, APPN[APPS_OF(r)], tx(PLA_T[plaOf(r)]), cursOf(r), r.last_day || '', r.act14, r.lessons, r.acc ?? '', r.lt ? r.lt.pct : '', r.exams[0] ? `${r.exams[0].uid} ${to12(r.exams[0].best)}/12` : '', r.xp, r.streak])); }
function csvSentits() { download('sentits', [L('Alumne', 'Alumno'), ...Object.keys(SENT).flatMap(k => [tx(SENT[k][0]) + ' %', tx(SENT[k][0]) + ' ' + L('respostes', 'respuestas')])], scope().map(r => [r.name, ...Object.keys(SENT).flatMap(k => [r.sent[k].pct ?? '', r.sent[k].t])])); }
function csvPorta() { download('porta', [L('Alumne', 'Alumno'), L('Unitat', 'Unidad'), L('Millor /12', 'Mejor /12'), L('Última /12', 'Última /12'), L('Intents', 'Intentos'), L('Superada', 'Superada')], scope().flatMap(r => r.exams.map(x => [r.name, unitName(x.uid), to12(x.best), to12(x.last), x.tries || 1, x.best >= 75 ? L('sí', 'sí') : 'no']))); }
const filteredOrScope = () => $('#tbl') ? filtered() : scope();

/* ---------- Com funciona l'app ---------- */
function vGuia() {
  const box = (t, rows) => `<div class="card pad"><h3>${t}</h3><dl>${rows.map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join('')}</dl></div>`;
  shell('guia', L("Com funciona l'app", 'Cómo funciona la app'), `<p class="t2" style="margin:0;max-width:70ch">${L("El que ha de saber un docent per acompanyar els alumnes: com s'avança, què es premia i quins límits hi ha.", 'Lo que debe saber un docente para acompañar a los alumnos: cómo se avanza, qué se premia y qué límites hay.')}</p>
    <div class="guide">
      ${box(L('El camí', 'El camino'), [[L('Unitat', 'Unidad'), L('Teoria + 3 nivells de 10 lliçons (5 del tema, 2 visuals, 2 de barreja, 1 enigma)', 'Teoría + 3 niveles de 10 lecciones (5 del tema, 2 visuales, 2 de mezcla, 1 enigma)')], [L('Per obrir la següent', 'Para abrir la siguiente'), L('Mínim 2 estrelles: com a màxim 2 errors de 8', 'Mínimo 2 estrellas: como máximo 2 errores de 8')], [L('Porta del Cavaller', 'Puerta del Caballero'), L('12 preguntes; cal 9 (més d\'un 7). Si no, repàs previ i preguntes sobre el que ha fallat', '12 preguntas; hacen falta 9 (más de un 7). Si no, repaso previo y preguntas sobre lo que ha fallado')], [L('Repàs espaiat', 'Repaso espaciado'), L('Cada lliçó torna als 2, 5, 12, 30 i 60 dies', 'Cada lección vuelve a los 2, 5, 12, 30 y 60 días')]])}
      ${box(L('Límits diaris', 'Límites diarios'), [[L('Lliçons noves', 'Lecciones nuevas'), L('Alumnes d\'escola i Premium: sense límit (només les 3 primeres del dia donen diamants i cartes). Pla gratuït: 1 al dia, sense batalles ni ruta de temporada', 'Alumnos de escuela y Premium: sin límite (solo las 3 primeras del día dan diamantes y cartas). Plan gratuito: 1 al día, sin batallas ni ruta de temporada')], [L('Sense límit', 'Sin límite'), L('Porta del Cavaller, repassos i entrenaments', 'Puerta del Caballero, repasos y entrenamientos')], [L('Mode mestre', 'Modo maestro'), L("El docent pot obrir totes les unitats a un alumne des de la seva fitxa", 'El docente puede abrir todas las unidades a un alumno desde su ficha')]])}
      ${box(L('Eines del docent', 'Herramientas del docente'), [[L('Tema de classe', 'Tema de clase'), L("A Grups, marqueu el tema que feu a classe: surt a la pantalla principal de tots els alumnes del grup, amb pràctiques de 10 preguntes (7 del tema i 3 de repàs del que més els costa)", 'En Grupos, marcad el tema que dais en clase: sale en la pantalla principal de todos los alumnos del grupo, con prácticas de 10 preguntas (7 del tema y 3 de repaso de lo que más les cuesta)')], [L('Mode escola', 'Modo escuela'), L('Per a cada grup podeu apagar les batalles i els intercanvis de cartes. Les lliçons, els repassos i la porta no es poden apagar', 'Para cada grupo podéis desactivar las batallas y los intercambios de cartas. Las lecciones, los repasos y la puerta no se pueden desactivar')], [L('Ajuda «Com es fa?»', 'Ayuda «¿Cómo se hace?»'), L("A les lliçons, l'alumne pot veure un exemple resolt del mateix tipus. No perd punts, però aquella pregunta no suma a la ratxa i la lliçó queda com a molt en 2 estrelles. No hi és a la porta ni a les proves", 'En las lecciones, el alumno puede ver un ejemplo resuelto del mismo tipo. No pierde puntos, pero esa pregunta no suma a la racha y la lección queda como máximo en 2 estrellas. No está en la puerta ni en las pruebas')]])}
      ${box(L('Proves', 'Pruebas'), [[L('Prova de nivell', 'Prueba de nivel'), L("En entrar, per saber on començar", 'Al entrar, para saber dónde empezar')], [L("Prova d'evolució", 'Prueba de evolución'), L('Cada 14 dies, 12 preguntes del seu nivell', 'Cada 14 días, 12 preguntas de su nivel')], [L('Precisió', 'Precisión'), L("Encerts sobre respostes des de l'inici", 'Aciertos sobre respuestas desde el inicio')]])}
      ${box(L('Motivació', 'Motivación'), [[L('Diamants', 'Diamantes'), L('Es guanyen fent lliçons, missions i ratxes; no es poden comprar', 'Se ganan haciendo lecciones, misiones y rachas; no se pueden comprar')], [L('Cartes', 'Cartas'), L('100 cartes de mitologia; un sobre en acabar cada lliçó amb premi', '100 cartas de mitología; un sobre al acabar cada lección con premio')], [L('Batalles', 'Batallas'), L('Duels i partides de fins a 10 amb les mateixes preguntes; només es guanyen diamants', 'Duelos y partidas de hasta 10 con las mismas preguntas; solo se ganan diamantes')], [L('Ruta de temporada', 'Ruta de temporada'), L('Cada mes, 25 trams i 3 cartes exclusives', 'Cada mes, 25 tramos y 3 cartas exclusivas')]])}
    </div>`, { switcher: false });
}

/* ---------- Compte ---------- */
function vCompte() {
  if (!ME) return vResum();
  shell('compte', L('Compte', 'Cuenta'), `
    <div class="card pad" style="max-width:720px"><div class="sec-h"><h2>${L('Perfil', 'Perfil')}</h2></div>
      ${[[L('Nom', 'Nombre'), ME.nom], [L('Correu', 'Correo'), ME.email], [L('Centre', 'Centro'), ME.centre], [L('Rol', 'Rol'), ME.rol === 'admin' ? L('Administració', 'Administración') : ME.rol === 'admin_centre' ? L('Coordinació de centre', 'Coordinación de centro') : L('Docent', 'Docente')]].map(([a, b]) => `<div class="rowcard"><span>${a}</span><b style="font-weight:600">${esc(b || '—')}</b></div>`).join('')}</div>
    <div class="card pad" style="max-width:720px"><div class="sec-h"><h2>${L('Contrasenya', 'Contraseña')}</h2></div>
      <div style="display:grid;gap:12px;max-width:360px"><label class="field"><span>${L('Contrasenya nova', 'Contraseña nueva')}</span><input id="cp1" type="password" autocomplete="new-password"><small>${L('Mínim 8 caràcters.', 'Mínimo 8 caracteres.')}</small></label><label class="field"><span>${L('Repeteix-la', 'Repítela')}</span><input id="cp2" type="password" autocomplete="new-password"></label><div class="err-msg" id="cpe"></div><button class="btn primary" style="justify-self:start" onclick="myPass()">${L('Desa la contrasenya', 'Guardar la contraseña')}</button></div></div>
    ${D.informe ? `<div class="card pad" style="max-width:720px"><div class="sec-h"><h2>${L('Informe setmanal per correu', 'Informe semanal por correo')}</h2></div>
      <p class="t2" style="margin:0 0 12px">${L('Cada dilluns, un resum de la setmana dels teus grups: qui ha entrat, com van les tasques, a qui cal vigilar i el que més costa a la classe.', 'Cada lunes, un resumen de la semana de tus grupos: quién ha entrado, cómo van las tareas, a quién hay que vigilar y lo que más cuesta a la clase.')}</p>
      ${ADMIN ? `<label class="switch" style="margin-bottom:12px"><input type="checkbox" ${D.informe.on ? 'checked' : ''} onchange="infOn(this.checked)"><span><b style="font-weight:600">${L('Enviar-lo a tots els docents', 'Enviarlo a todos los docentes')}</b><br><small class="t3">${L("Interruptor general (només l'administració). Si està apagat, no s'envia a ningú.", 'Interruptor general (solo la administración). Si está apagado, no se envía a nadie.')}</small></span></label>` : ''}
      ${D.informe.me != null ? `<label class="switch" style="margin-bottom:12px"><input type="checkbox" ${D.informe.me ? 'checked' : ''} onchange="infMe(this.checked)"><span><b style="font-weight:600">${L("Vull rebre l'informe", 'Quiero recibir el informe')}</b>${D.informe.on ? '' : `<br><small class="t3">${L("Encara no s'envia: l'administració l'ha d'encendre.", 'Aún no se envía: la administración tiene que encenderlo.')}</small>`}</span></label>` : ''}
      <div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn" onclick="infPrev()">${ico('eye')}${L('Vista prèvia', 'Vista previa')}</button>${ME && ME.email ? `<button class="btn" onclick="infDocTest()">${ico('send')}${L("Envia-me'n una mostra", 'Envíame una muestra')}</button>` : ''}</div><div id="infprev"></div></div>` : ''}
    <div class="card pad" style="max-width:720px"><div class="sec-h"><h2>${L('Sessió', 'Sesión')}</h2></div><p class="t2" style="margin:0 0 12px">${L('La sessió caduca al cap de 12 hores.', 'La sesión caduca a las 12 horas.')}</p><button class="btn" onclick="logout()">${ico('log-out')}${L('Tanca la sessió', 'Cerrar sesión')}</button></div>`, { switcher: false });
}
async function myPass() {
  const a = $('#cp1').value, b = $('#cp2').value;
  if (a.length < 8) return $('#cpe').textContent = L('Mínim 8 caràcters.', 'Mínimo 8 caracteres.');
  if (a !== b) return $('#cpe').textContent = L('Les contrasenyes no coincideixen.', 'Las contraseñas no coinciden.');
  const j = await fetch('/api/docent', { method: 'POST', headers: { ...AUTH(), 'content-type': 'application/json' }, body: JSON.stringify({ action: 'setpass', password: a }) }).then(r => r.json()).catch(() => ({}));
  if (!j.ok) return $('#cpe').textContent = L("No s'ha pogut canviar.", 'No se ha podido cambiar.');
  if (j.token) sessionStorage.setItem('dt', j.token);
  $('#cp1').value = $('#cp2').value = ''; $('#cpe').textContent = ''; toast(L('Contrasenya canviada.', 'Contraseña cambiada.'));
}

/* ---------- Tasques (deures del grup) ----------
   El docent posa una tasca al grup (fer les n primeres lliçons d'una unitat o superar-ne la porta) amb data límit.
   L'app la mostra a dalt de tot de la pantalla principal i desa el progrés a l'estat (deures[id] = { k, n, d }). */
const TASQ = () => (D && Array.isArray(D.tasques) ? D.tasques : []).filter(t => G === 'online' ? false : !G || String(t.grup_id) === G);
const taskOpenNow = t => !t.tancada && t.fins >= TODAY;
const tUnitName = uid => { const t = (typeof UNIT_T !== 'undefined' ? UNIT_T : {})[uid], [c, n] = String(uid).replace(/^c/, '').split('-'); return `${tx(CURS_S[c - 1] || '')} · U${n} · ${t ? tx(t) : uid}`; };
const tWhat = t => t.kind === 'gate' ? L('Superar la porta del Cavaller', 'Superar la puerta del Caballero') : L(`Les ${t.n} primeres lliçons`, `Las ${t.n} primeras lecciones`);
// estat d'un alumne en una tasca: feta / feta tard / en curs / pendent / no feta (ja ha vençut)
function tStat(t, r) {
  const x = r.deures[t.id] || { k: 0, n: t.kind === 'gate' ? 1 : t.n, d: null }, done = x.n && x.k >= x.n;
  if (done) return x.d && x.d > t.fins ? { k: 'late', c: 'warn', t: L('Feta tard', 'Hecha tarde'), x } : { k: 'done', c: 'good', t: L('Feta', 'Hecha'), x };
  if (t.fins < TODAY) return { k: 'miss', c: 'crit', t: L('No feta', 'No hecha'), x };
  return x.k ? { k: 'curs', c: 'blue', t: L(`En curs · ${x.k} de ${x.n}`, `En curso · ${x.k} de ${x.n}`), x } : { k: 'pend', c: 'none', t: L('Pendent', 'Pendiente'), x };
}
const tAlumnes = t => ROWS.filter(r => r.grup_id === t.grup_id && (!Array.isArray(t.alumnes) || !t.alumnes.length || t.alumnes.includes(r.code)));
function tCount(t) { const c = { done: 0, late: 0, curs: 0, pend: 0, miss: 0 }; tAlumnes(t).forEach(r => c[tStat(t, r).k]++); return c; }
let TF = 'obertes';
function vTasques(id) {
  const T = TASQ(), sel = id ? T.find(t => t.id === id) : null;
  const list = T.filter(t => TF === 'totes' || (TF === 'obertes' ? taskOpenNow(t) : !taskOpenNow(t)));
  const nOpen = T.filter(taskOpenNow).length;
  const card = t => { const c = tCount(t), n = tAlumnes(t).length, on = sel && sel.id === t.id;
    return `<a class="card tcard2 ${on ? 'on' : ''}" href="#/tasques/${t.id}"><div class="tc-m"><b>${esc(t.titol)}</b><small>${esc(tUnitName(t.unit))} · ${G ? '' : esc(gName(t.grup_id)) + ' · '}${taskOpenNow(t) ? L('fins al', 'hasta el') + ' ' + fdate(t.fins) : t.tancada ? L('tancada', 'cerrada') : L('va vèncer el', 'venció el') + ' ' + fdate(t.fins)}</small></div>
      <div class="tc-c"><span class="chip good">${c.done + c.late} ${L('de', 'de')} ${n}</span>${c.late ? `<span class="chip warn">${c.late} ${L('tard', 'tarde')}</span>` : ''}${c.miss ? `<span class="chip crit">${c.miss} ${L('no fetes', 'no hechas')}</span>` : c.pend + c.curs ? `<span class="chip none">${c.pend + c.curs} ${L('pendents', 'pendientes')}</span>` : ''}</div></a>`; };
  const detail = sel ? (() => { const R = tAlumnes(sel).map(r => ({ r, s: tStat(sel, r) })).sort((a, b) => ['miss', 'pend', 'curs', 'late', 'done'].indexOf(a.s.k) - ['miss', 'pend', 'curs', 'late', 'done'].indexOf(b.s.k) || a.r.name.localeCompare(b.r.name)), c = tCount(sel);
    return `<section class="card"><div class="pad tdet-h"><div style="flex:1;min-width:220px"><h2>${esc(sel.titol)}</h2><p class="t3" style="margin:2px 0 0;font-size:13px">${esc(tWhat(sel))} · ${esc(tUnitName(sel.unit))} · ${esc(gName(sel.grup_id))}<br>${L('Del', 'Del')} ${fdate(sel.inici)} ${L('al', 'al')} ${fdate(sel.fins)}${sel.docent_nom ? ' · ' + esc(sel.docent_nom) : ''}</p></div>
      <div class="tdet-a"><button class="btn sm" onclick="taskClose(${sel.id},${!sel.tancada})">${ico(sel.tancada ? 'lock-open' : 'lock')}${sel.tancada ? L('Torna-la a obrir', 'Volver a abrirla') : L('Tanca-la', 'Cerrarla')}</button><button class="btn sm" onclick="taskCsv(${sel.id})">${ico('download')}CSV</button><button class="btn sm danger" onclick="taskDel(${sel.id})">${ico('trash-2')}${L('Esborra', 'Borrar')}</button></div></div>
      <div class="pad" style="padding-top:0;display:flex;gap:6px;flex-wrap:wrap"><span class="chip good">${c.done} ${L('fetes', 'hechas')}</span><span class="chip warn">${c.late} ${L('tard', 'tarde')}</span><span class="chip blue">${c.curs} ${L('en curs', 'en curso')}</span><span class="chip none">${c.pend} ${L('sense començar', 'sin empezar')}</span>${c.miss ? `<span class="chip crit">${c.miss} ${L('no fetes', 'no hechas')}</span>` : ''}</div>
      <div class="tw" style="border:0;border-top:1px solid var(--border);border-radius:0;max-height:none"><table><thead><tr><th>${L('Alumne', 'Alumno')}</th><th>${L('Estat', 'Estado')}</th><th class="r">${L('Progrés', 'Progreso')}</th><th>${L('Acabada el', 'Terminada el')}</th><th class="r hide-sm">${L('Última activitat', 'Última actividad')}</th></tr></thead><tbody>
      ${R.map(({ r, s }) => `<tr onclick="location.hash='#/alumnes/${encodeURIComponent(r.code)}'"><td><div class="nm">${avatar(r)}<b>${esc(r.name)}</b></div></td><td><span class="chip ${s.c}">${s.t}</span></td><td class="r num">${s.x.k} / ${s.x.n || (sel.kind === 'gate' ? 1 : sel.n)}</td><td>${s.x.d ? fdate(s.x.d) : '<span class="t3">—</span>'}</td><td class="r hide-sm ${r.idle == null || r.idle > 7 ? 't3' : ''}">${ago(r.last_day)}</td></tr>`).join('') || `<tr><td colspan="5">${emptyState('users', L('Aquest grup no té alumnes', 'Este grupo no tiene alumnos'), '')}</td></tr>`}</tbody></table></div>
      <p class="t3" style="font-size:12px;margin:0;padding:10px 16px">${L("El progrés arriba quan l'alumne obre l'app. Les lliçons que ja tenia fetes abans de la tasca també compten.", 'El progreso llega cuando el alumno abre la app. Las lecciones que ya tenía hechas antes de la tarea también cuentan.')}</p></section>`; })() : '';
  shell('tasques', L('Tasques', 'Tareas'), `<div class="tq-wrap"><div class="tq-main">
    <div class="toolbar"><span class="seg">${[['obertes', L('Obertes', 'Abiertas'), nOpen], ['passades', L('Tancades o vençudes', 'Cerradas o vencidas'), T.length - nOpen], ['totes', L('Totes', 'Todas'), T.length]].map(([k, t, n]) => `<button class="${TF === k ? 'on' : ''}" onclick="TF='${k}';vTasques(${sel ? sel.id : 'null'})">${t}<b>${n}</b></button>`).join('')}</span></div>
    ${list.length ? `<div class="tq-list">${list.map(card).join('')}</div>` : `<div class="card">${emptyState('clipboard-check', TF === 'obertes' ? L('Cap tasca oberta', 'Ninguna tarea abierta') : L('Cap tasca', 'Ninguna tarea'), L("Posa'n una al grup amb el formulari. Els alumnes la veuran a dalt de tot de l'app.", 'Pon una al grupo con el formulario. Los alumnos la verán arriba del todo en la app.'))}</div>`}
    ${detail}</div>
    <aside class="card pad tq-form" id="tqf">${taskFormHTML()}</aside></div>`, { fluid: true });
  taskFormSync();
}
function taskFormHTML() {
  const gs = GRUPS.filter(g => !(g.opts && g.opts.app === 'tech')), g0 = (G && G !== 'online' && gs.find(g => String(g.id) === G)) || gs[0];
  if (!gs.length) return `<h2>${L('Nova tasca', 'Nueva tarea')}</h2><p class="t3">${L('Primer crea un grup de Numi Mates o Numi Pro.', 'Primero crea un grupo de Numi Mates o Numi Pro.')}</p>`;
  const c0 = g0 && g0.curs != null ? g0.curs : 3, plus = n => iso(Date.now() + n * DAY);
  return `<h2>${L('Nova tasca', 'Nueva tarea')}</h2>
    <label class="field"><span>${L('Grup', 'Grupo')}</span><select id="tq_g" onchange="taskFormSync(true)">${gs.map(g => `<option value="${g.id}" data-c="${g.curs ?? ''}" ${g === g0 ? 'selected' : ''}>${esc(g.nom)}${ADMIN ? ' · ' + esc(g.centre) : ''}</option>`).join('')}</select></label>
    <div class="field"><span>${L('Què han de fer', 'Qué tienen que hacer')}</span><span class="seg" id="tq_k"><button type="button" class="on" data-k="unit" onclick="taskKind('unit')">${L('Lliçons d\'una unitat', 'Lecciones de una unidad')}</button><button type="button" data-k="gate" onclick="taskKind('gate')">${L('Superar la porta', 'Superar la puerta')}</button></span></div>
    <div class="tq-row"><label class="field"><span>${L('Nivell', 'Nivel')}</span><select id="tq_c" onchange="taskUnits()">${CURS.map((t, i) => `<option value="${i}" ${i === c0 ? 'selected' : ''}>${tx(t)}</option>`).join('')}</select></label>
      <label class="field" id="tq_nw"><span>${L('Lliçons', 'Lecciones')}</span><select id="tq_n" onchange="taskTitle()">${[3, 4, 5, 6, 8, 10].map(n => `<option value="${n}" ${n === 5 ? 'selected' : ''}>${n} ${L('lliçons', 'lecciones')}</option>`).join('')}</select></label></div>
    <label class="field"><span>${L('Unitat', 'Unidad')}</span><select id="tq_u" onchange="taskTitle()"></select></label>
    <div class="field"><span>${L('Per a qui', 'Para quién')}</span><span class="seg" id="tq_w"><button type="button" class="${TQA ? '' : 'on'}" onclick="taskWho(false)">${L('Tot el grup', 'Todo el grupo')}</button><button type="button" class="${TQA ? 'on' : ''}" onclick="taskWho(true)">${L('Alguns alumnes', 'Algunos alumnos')}</button></span></div>
    <div id="tq_al" class="tq-al" ${TQA ? '' : 'hidden'}></div>
    <label class="field"><span>${L('Títol que veurà l\'alumne', 'Título que verá el alumno')}</span><input id="tq_t" maxlength="80" oninput="this.dataset.edit='1'"></label>
    <div class="tq-row"><label class="field"><span>${L('Comença', 'Empieza')}</span><input id="tq_i" type="date" value="${TODAY}"></label><label class="field"><span>${L('Data límit', 'Fecha límite')}</span><input id="tq_f" type="date" value="${plus(3)}"></label></div>
    <div class="err-msg" id="tq_e"></div>
    <div class="tq-prev"><b>${L("Així ho veurà l'alumne", 'Así lo verá el alumno')}</b><span id="tq_p"></span></div>
    <button class="btn primary" id="tq_b" onclick="taskSave()">${ico('plus')}${L('Posa la tasca', 'Poner la tarea')}</button>`;
}
let TQK = 'unit';
function taskKind(k) { TQK = k; $$('#tq_k button').forEach(b => b.classList.toggle('on', b.dataset.k === k)); const w = $('#tq_nw'); if (w) w.style.visibility = k === 'gate' ? 'hidden' : ''; taskTitle(); }
function taskFormSync(fromGroup) { if (!$('#tq_g')) return; if (fromGroup) { const c = $('#tq_g').selectedOptions[0].dataset.c; if (c !== '') $('#tq_c').value = c; if (TQA) TQA = new Set(); } taskUnits(); taskKind(TQK); taskAlDraw(); }
// tasca només per a uns alumnes (reforç o ampliació): TQA = conjunt de codis, o null per a tot el grup
let TQA = null;
function taskWho(some) { TQA = some ? (TQA || new Set()) : null; $$('#tq_w button').forEach((b, i) => b.classList.toggle('on', !!i === some)); const el = $('#tq_al'); if (el) el.hidden = !some; taskAlDraw(); }
function taskAlDraw() { const el = $('#tq_al'); if (!el || !TQA) return; const gid = +$('#tq_g').value, A = ROWS.filter(r => r.grup_id === gid).sort((a, b) => a.name.localeCompare(b.name));
  el.innerHTML = A.length ? A.map(r => `<label><input type="checkbox" ${TQA.has(r.code) ? 'checked' : ''} onchange="this.checked?TQA.add(${js(r.code)}):TQA.delete(${js(r.code)});taskTitle()">${esc(r.name)}</label>`).join('') : `<span class="t3">${L('Aquest grup no té alumnes.', 'Este grupo no tiene alumnos.')}</span>`; }
function taskUnits() { const c = +$('#tq_c').value, el = $('#tq_u'), us = unitsOf(c); el.innerHTML = us.map(([i, t]) => `<option value="c${c + 1}-${i + 1}">${i + 1}. ${esc(t)}</option>`).join('') || `<option value="">${L('Sense unitats', 'Sin unidades')}</option>`; taskTitle(); }
function taskTitle() {
  const u = $('#tq_u'), t = $('#tq_t'); if (!u || !t) return;
  const nm = u.selectedOptions[0] ? u.selectedOptions[0].textContent.replace(/^\d+\.\s*/, '') : '';
  if (!t.dataset.edit) t.value = TQK === 'gate' ? L(`Porta: ${nm}`, `Puerta: ${nm}`) : nm;
  const p = $('#tq_p'); if (p) p.textContent = `${TQA ? L(`Només ${TQA.size} alumnes · `, `Solo ${TQA.size} alumnos · `) : ''}«${t.value}» · ${TQK === 'gate' ? L('supera la porta', 'supera la puerta') : `0 ${L('de', 'de')} ${$('#tq_n').value} ${L('lliçons', 'lecciones')}`} · ${L('fins al', 'hasta el')} ${fdate($('#tq_f').value)}`;
}
async function taskSave() {
  const e = $('#tq_e'), b = $('#tq_b'); e.textContent = '';
  const d = { grup: +$('#tq_g').value, kind: TQK, unit: $('#tq_u').value, n: +$('#tq_n').value, titol: $('#tq_t').value.trim(), inici: $('#tq_i').value, fins: $('#tq_f').value, alumnes: TQA ? [...TQA] : null };
  if (TQA && !TQA.size) return e.textContent = L('Tria almenys un alumne.', 'Elige al menos un alumno.');
  if (!d.unit) return e.textContent = L('Tria una unitat.', 'Elige una unidad.');
  if (!d.titol) return e.textContent = L('Posa-hi un títol.', 'Ponle un título.');
  if (!d.fins || d.fins < d.inici) return e.textContent = L('La data límit ha de ser posterior a la d\'inici.', 'La fecha límite tiene que ser posterior a la de inicio.');
  b.disabled = true; const j = await act('task_new', d); b.disabled = false;
  if (!j.ok) return e.textContent = L("No s'ha pogut desar. Torna-ho a provar.", 'No se ha podido guardar. Vuelve a intentarlo.');
  toast(L("Tasca posada. Els alumnes la veuran en obrir l'app.", 'Tarea puesta. Los alumnos la verán al abrir la app.')); TF = 'obertes'; TQA = null;
  await load(); location.hash = '#/tasques/' + j.id;
}
async function taskClose(id, v) { await act('task_close', { id, value: v }); toast(v ? L('Tasca tancada: ja no surt a l\'app.', 'Tarea cerrada: ya no sale en la app.') : L('Tasca oberta de nou.', 'Tarea abierta de nuevo.')); await load(); }
async function taskDel(id) { if (!await confirmBox(L('Esborrar la tasca?', '¿Borrar la tarea?'), L("Desapareix del panell i de l'app. El progrés dels alumnes no es perd.", 'Desaparece del panel y de la app. El progreso de los alumnos no se pierde.'), L('Esborra-la', 'Borrarla'))) return; await act('task_del', { id }); toast(L('Tasca esborrada.', 'Tarea borrada.')); await load(); location.hash = '#/tasques'; }
function taskCsv(id) { const t = TASQ().find(x => x.id === id); if (!t) return; download('tasca-' + id, [L('Alumne', 'Alumno'), L('Usuari', 'Usuario'), L('Estat', 'Estado'), L('Fetes', 'Hechas'), L('Total', 'Total'), L('Acabada el', 'Terminada el')], tAlumnes(t).map(r => { const s = tStat(t, r); return [r.name, r.username || '', s.t, s.x.k, s.x.n, s.x.d || '']; })); }

/* ---------- Mapa de progrés: alumnes × unitats d'un nivell ----------
   Domina = porta superada · Dificultat = 2 intents de porta sense aprovar, o mitjana d'estrelles baixa · En procés = l'ha començada */
const MLV = { d: ['good', 'Domina|Domina'], p: ['warn', 'En procés|En proceso'], x: ['crit', 'Dificultat|Dificultad'], n: ['none', 'Sense començar|Sin empezar'] };
function mapCell(r, uid) {
  const st = r.prog[uid], ex = r.exams.find(x => x.uid === uid);
  if (ex && ex.best >= 75) return 'd';
  if (!st || !st.some(v => v > 0)) return ex ? 'x' : 'n';
  const gate = st[st.length - 1]; if (gate >= 2) return 'd';
  if (ex && ex.tries >= 2) return 'x';
  const s = st.slice(0, -1).filter(v => v > 0), avg = s.reduce((a, b) => a + b, 0) / Math.max(1, s.length);
  return s.length >= 3 && avg < 1.8 ? 'x' : 'p';
}
let MC = null;
function vMapa() {
  const R = scope().filter(r => r.variant !== 'tech' && r.variant !== 'ment');
  const g = G && G !== 'online' ? GRUPS.find(x => String(x.id) === G) : null;
  const freq = {}; R.forEach(r => { if (r.course != null) freq[r.course] = (freq[r.course] || 0) + 1; });
  const common = Object.entries(freq).sort((a, b) => b[1] - a[1])[0];
  const c = MC != null ? MC : g && g.curs != null ? g.curs : common ? +common[0] : 3;
  const us = unitsOf(c), ids = us.map(([i]) => `c${c + 1}-${i + 1}`);
  const rows = R.map(r => ({ r, cells: ids.map(u => mapCell(r, u)) })).sort((a, b) => a.r.name.localeCompare(b.r.name));
  const col = ids.map((u, j) => { const k = { d: 0, p: 0, x: 0, n: 0 }; rows.forEach(x => k[x.cells[j]]++); return k; });
  shell('mapa', L('Mapa de progrés', 'Mapa de progreso'), !R.length ? `<div class="card">${emptyState('grid-3x3', L('Encara no hi ha alumnes', 'Aún no hay alumnos'), L('Tria un grup amb alumnes de Numi Mates o Numi Pro.', 'Elige un grupo con alumnos de Numi Mates o Numi Pro.'))}</div>` : `
    <div class="toolbar"><label class="field" style="flex-direction:row;align-items:center;gap:8px"><span>${L('Nivell', 'Nivel')}</span><select style="width:auto" onchange="MC=+this.value;vMapa()">${CURS.map((t, i) => `<option value="${i}" ${i === c ? 'selected' : ''}>${tx(t)}${freq[i] ? ` (${freq[i]})` : ''}</option>`).join('')}</select></label>
      <span class="mlegend">${Object.entries(MLV).map(([k, [cl, t]]) => `<span><i class="mc ${k}"></i>${tx(t)}</span>`).join('')}</span><span class="r"><button class="btn" onclick="mapCsv(${c})">${ico('download')}CSV</button></span></div>
    <div class="tw mapw"><table class="mapt"><thead><tr><th class="stick">${L('Alumne', 'Alumno')}</th>${us.map(([i, t], j) => `<th class="mh" title="${esc(t)}"><span>U${i + 1}</span><small>${esc(t)}</small><i class="mbar">${['d', 'p', 'x'].map(k => col[j][k] ? `<b class="${k}" style="width:${col[j][k] / rows.length * 100}%"></b>` : '').join('')}</i></th>`).join('')}</tr></thead><tbody>
    ${rows.map(({ r, cells }) => `<tr onclick="location.hash='#/alumnes/${encodeURIComponent(r.code)}'"><td class="stick"><div class="nm">${avatar(r)}<div><b>${esc(r.name)}</b>${r.course !== c ? `<small>${esc(cursOf(r))}</small>` : ''}</div></div></td>${cells.map((k, j) => `<td class="mtd"><i class="mc ${k}" title="${esc(r.name)} · U${us[j][0] + 1} · ${tx(MLV[k][1])}"></i></td>`).join('')}</tr>`).join('')}
    </tbody></table></div>
    <p class="t3" style="font-size:12.5px;margin:12px 0 0">${L("Domina: ha superat la porta del Cavaller. Dificultat: dos intents de porta sense aprovar, o la mitjana d'estrelles de les lliçons per sota d'1,8. La barra de cada unitat resumeix tota la classe.", 'Domina: ha superado la puerta del Caballero. Dificultad: dos intentos de puerta sin aprobar, o la media de estrellas de las lecciones por debajo de 1,8. La barra de cada unidad resume toda la clase.')}</p>`, { fluid: true });
}
function mapCsv(c) { const us = unitsOf(c), ids = us.map(([i]) => `c${c + 1}-${i + 1}`); download('mapa', [L('Alumne', 'Alumno'), ...us.map(([i, t]) => `U${i + 1} ${t}`)], scope().map(r => [r.name, ...ids.map(u => tx(MLV[mapCell(r, u)][1]))])); }

/* ---------- Errors freqüents: les habilitats que més falla la classe ----------
   Dades acumulades de cada habilitat (encerts / respostes) de tots els alumnes de l'àmbit. */
let EF = { c: '', min: 20 };
function vErrors() {
  const R = scope(), agg = {};
  R.forEach(r => Object.entries(r.sk || {}).forEach(([k, v]) => { if (['sprint', 'flash', 'chain'].includes(k)) return; const a = agg[k] ||= { c: 0, t: 0, who: [], ex: [] }; a.c += v[0]; a.t += v[1]; if (v[1] >= 5 && v[0] / v[1] < .6) a.who.push(r); }));
  // exemples reals de respostes equivocades (l'app en desa les 40 últimes de cada alumne)
  R.forEach(r => r.miss.forEach(m => { const a = agg[m.sk]; if (a) a.ex.push({ ...m, who: r.name }); }));
  const SK = typeof SK_T !== 'undefined' ? SK_T : {};
  const unitOfSk = k => (SK[k] || [])[0] || '';
  let L_ = Object.entries(agg).filter(([k, a]) => a.t >= EF.min && (!EF.c || unitOfSk(k).startsWith(`c${+EF.c + 1}-`))).map(([k, a]) => ({ k, ...a, err: Math.round(100 * (1 - a.c / a.t)) })).sort((a, b) => b.err - a.err || b.t - a.t).slice(0, 15);
  const courses = [...new Set(Object.keys(agg).map(k => unitOfSk(k)).filter(Boolean).map(u => +u.replace(/^c/, '').split('-')[0] - 1))].sort((a, b) => a - b);
  const bar = p => `<i class="ebar"><b style="width:${p}%;background:var(--${p >= 50 ? 'crit' : p >= 30 ? 'warn' : 'good'}-fill)"></b></i>`;
  shell('errors', L('Errors freqüents', 'Errores frecuentes'), `
    <p class="t2 intro">${L("Les habilitats en què la classe s'equivoca més, amb qui hi té dificultats (menys d'un 60 % d'encerts). Serveix per decidir què tornar a explicar i a qui posar-li una tasca.", 'Las habilidades en las que la clase se equivoca más, con quién tiene dificultades (menos de un 60 % de aciertos). Sirve para decidir qué volver a explicar y a quién ponerle una tarea.')}</p>
    <div class="toolbar"><select style="width:auto" onchange="EF.c=this.value;vErrors()"><option value="">${L('Tots els nivells', 'Todos los niveles')}</option>${courses.map(i => `<option value="${i}" ${String(i) === EF.c ? 'selected' : ''}>${tx(CURS[i])}</option>`).join('')}</select>
      <select style="width:auto" onchange="EF.min=+this.value;vErrors()">${[[10, L('Mínim 10 respostes', 'Mínimo 10 respuestas')], [20, L('Mínim 20 respostes', 'Mínimo 20 respuestas')], [50, L('Mínim 50 respostes', 'Mínimo 50 respuestas')]].map(([v, t]) => `<option value="${v}" ${EF.min === v ? 'selected' : ''}>${t}</option>`).join('')}</select><span class="count">${L("Des de l'inici", 'Desde el inicio')}</span></div>
    ${L_.length ? `<div class="elist">${L_.map(e => { const s = SK[e.k], uid = s ? s[0] : ''; return `<section class="card pad eitem">
      <div class="eh"><div style="flex:1;min-width:220px">${uid ? `<span class="chip purple">${esc(tUnitName(uid))}</span>` : ''}<h3>${s ? esc(tx(s[1])) : esc(e.k)}</h3></div><div class="ep"><b class="num">${e.err} %</b><small>${L("d'errors", 'de errores')}</small></div></div>
      ${bar(e.err)}
      ${e.ex.length ? (() => { const fq = {}; e.ex.forEach(x => { fq[x.a] = (fq[x.a] || 0) + 1; }); const top = Object.entries(fq).sort((a, b) => b[1] - a[1])[0]; const xs = e.ex.slice().sort((a, b) => b.d.localeCompare(a.d)).slice(0, 3);
        return `<div class="exs">${top && top[1] >= 2 ? `<p><span class="t3">${L('Resposta equivocada que més es repeteix', 'Respuesta equivocada que más se repite')}:</span> <b>${esc(top[0])}</b> <span class="t3">(${top[1]} ${L('vegades', 'veces')})</span></p>` : ''}${xs.map(x => `<p class="ex1"><span>${esc(x.q)}</span> <span class="t3">→ ${esc(x.who.split(' ')[0])} ${L('va posar', 'puso')}</span> <b class="ko">${esc(x.a)}</b> <span class="t3">· ${L('correcta', 'correcta')}:</span> <b>${esc(x.c)}</b></p>`).join('')}</div>`; })() : ''}
      <div class="ef"><span class="t3">${e.t.toLocaleString(LANG)} ${L('respostes', 'respuestas')} · ${e.who.length} ${e.who.length === 1 ? L('alumne amb dificultats', 'alumno con dificultades') : L('alumnes amb dificultats', 'alumnos con dificultades')}</span>
        <span class="ewho">${e.who.slice(0, 8).map(r => `<a href="#/alumnes/${encodeURIComponent(r.code)}" title="${esc(r.name)}">${avatar(r)}</a>`).join('')}${e.who.length > 8 ? `<span class="t3">+${e.who.length - 8}</span>` : ''}</span>
        ${uid ? `<button class="btn sm" onclick="taskFrom(${js(uid)})">${ico('clipboard-check')}${L('Posa una tasca de repàs', 'Poner una tarea de repaso')}</button>` : ''}</div></section>`; }).join('')}</div>`
      : `<div class="card">${emptyState('check', L('Encara no hi ha prou dades', 'Aún no hay suficientes datos'), L("Surten les habilitats amb prou respostes de la classe. Prova de baixar el mínim.", 'Salen las habilidades con suficientes respuestas de la clase. Prueba a bajar el mínimo.'))}</div>`}`, { fluid: true });
}
// des d'«Errors freqüents»: obre Tasques amb la unitat ja triada
function taskFrom(uid, codes, kind) {
  TQA = Array.isArray(codes) && codes.length ? new Set(codes) : null;
  if (codes && codes.length) { const g = ROWS.find(r => r.code === codes[0]); if (g && g.grup_id && String(g.grup_id) !== G) { G = String(g.grup_id); store.set('numi-profe-g', G); } }
  if (location.hash === '#/tasques') route(); else location.hash = '#/tasques';
  setTimeout(() => {
    const cs = $('#tq_c'); if (!cs) return;
    if (uid) { const c = +String(uid).replace(/^c/, '').split('-')[0] - 1; cs.value = c; taskUnits(); $('#tq_u').value = uid; const t = $('#tq_t'); delete t.dataset.edit; taskTitle(); t.value = (kind === 'a' ? '' : L('Repàs: ', 'Repaso: ')) + t.value; t.dataset.edit = '1'; }
    taskWho(!!TQA); taskTitle(); $('#tqf').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, 80);
}

/* ---------- grup actiu per a les vistes que en necessiten un (directe, reforç, avaluació) ---------- */
const gOne = () => { const gs = GRUPS.filter(g => !isTechG(g)); return (G && G !== 'online' && gs.find(g => String(g.id) === G)) || (gs.length === 1 ? gs[0] : null); };
const needGroup = (view, title) => shell(view, title, `<div class="card">${emptyState('school', L('Tria un grup', 'Elige un grupo'), L('Aquesta vista és per a un grup concret: tria\'l al selector de dalt.', 'Esta vista es para un grupo concreto: elígelo en el selector de arriba.'), GRUPS.length ? `<div class="gpick">${GRUPS.filter(g => !isTechG(g)).map(g => `<button class="btn" onclick="setG('${g.id}')">${esc(g.nom)}</button>`).join('')}</div>` : '')}</div>`);

/* ---------- Classe en directe ----------
   L'app avisa quan l'alumne comença una lliçó, mentre respon (cada 12 s com a molt) i quan acaba. Aquí es refresca cada 10 s. */
let LIVE = null, LIVE_T = null;
function vDirecte() {
  const g = gOne(); if (!g) return needGroup('directe', L('Classe en directe', 'Clase en directo'));
  shell('directe', L('Classe en directe', 'Clase en directo'), `<div id="lv">${liveHTML(g)}</div>`, { fluid: true, acts: `<span class="chip good" id="lvn"></span>` });
  liveLoad(g); clearInterval(LIVE_T); LIVE_T = setInterval(() => { if (route.last !== 'directe' || !$('#lv')) return clearInterval(LIVE_T); liveLoad(g); }, 10000);
}
async function liveLoad(g) {
  const r = await fetch('/api/profe?v=live&grup=' + g.id, { headers: AUTH() }).then(x => x.json()).catch(() => null);
  if (!r || !r.live) return; LIVE = { g: g.id, at: Date.now(), m: Object.fromEntries(r.live.map(x => [x.code, x])) };
  const el = $('#lv'); if (el) el.innerHTML = liveHTML(g);
}
let LVF = 'tots';
function liveStat(r) {
  const x = LIVE && LIVE.g === r.grup_id ? LIVE.m[r.code] : null;
  if (!x || x.ago > 600) return { k: 'off', c: 'none', t: L('Fora', 'Fuera'), m: r.last_day ? L('Última vegada: ', 'Última vez: ') + ago(r.last_day) : L('Encara no ha entrat', 'Aún no ha entrado') };
  const d = x.d || {}, acc = d.ok + d.ko ? Math.round(100 * d.ok / (d.ok + d.ko)) : null, what = d.lt || d.ut || ({ train: L('Entrenament', 'Entrenamiento'), review: L('Repàs', 'Repaso'), reco: L('Missió', 'Misión') }[d.m] || L('Activitat', 'Actividad'));
  if (d.s === 'end' || d.s === 'out') return { k: 'fin', c: 'blue', t: d.s === 'end' ? L('Ha acabat', 'Ha terminado') : L("N'ha sortit", 'Ha salido'), m: `${what}${acc != null ? ` · ${acc} %` : ''}`, x };
  if (d.f >= 3) return { k: 'stuck', c: 'crit', t: L('Encallat', 'Atascado'), m: L(`${d.f} errors seguits`, `${d.f} fallos seguidos`), q: d.q, what, x };
  if (x.ago > 150) return { k: 'slow', c: 'warn', t: L('Aturat', 'Parado'), m: L(`Fa ${Math.round(x.ago / 60)} min que no respon`, `Hace ${Math.round(x.ago / 60)} min que no responde`), what, x };
  return { k: 'ok', c: 'good', t: L('Va bé', 'Va bien'), m: `${d.k} ${L('de', 'de')} ${d.n}${acc != null ? ` · ${acc} % ${L('encerts', 'aciertos')}` : ''}${d.h ? ` · ${d.h} ${L('ajudes', 'ayudas')}` : ''}`, what, x };
}
function liveHTML(g) {
  const R = ROWS.filter(r => r.grup_id === g.id).map(r => ({ r, s: liveStat(r) }));
  const n = k => R.filter(x => x.s.k === k).length, on = R.filter(x => !['off'].includes(x.s.k)).length;
  const nn = $('#lvn'); if (nn) nn.textContent = `${n('ok') + n('stuck') + n('slow')} ${L('connectats', 'conectados')}`;
  const ord = ['stuck', 'slow', 'ok', 'fin', 'off'], F = R.filter(x => LVF === 'tots' || x.s.k === LVF).sort((a, b) => ord.indexOf(a.s.k) - ord.indexOf(b.s.k) || a.r.name.localeCompare(b.r.name));
  const help = R.filter(x => x.s.k === 'stuck' || x.s.k === 'slow');
  if (!LIVE) return `<div class="card pad t3">${L('Carregant…', 'Cargando…')}</div>`;
  return `<div class="toolbar"><span class="seg">${[['tots', L('Tots', 'Todos'), R.length], ['stuck', L('Encallats', 'Atascados'), n('stuck')], ['slow', L('Aturats', 'Parados'), n('slow')], ['ok', L('Van bé', 'Van bien'), n('ok')], ['fin', L('Han acabat', 'Han terminado'), n('fin')], ['off', L('Fora', 'Fuera'), n('off')]].map(([k, t, c]) => `<button class="${LVF === k ? 'on' : ''}" onclick="LVF='${k}';$('#lv').innerHTML=liveHTML(GRUPS.find(x=>x.id===${g.id}))">${t}<b>${c}</b></button>`).join('')}</span><span class="count">${L("S'actualitza sol cada 10 segons", 'Se actualiza solo cada 10 segundos')}</span></div>
  <div class="lv-wrap"><section class="stage"><div class="stage-h"><span class="eyebrow">${esc(g.nom)}</span><b>${n('ok') + n('stuck') + n('slow')} ${L('treballant ara', 'trabajando ahora')}</b></div>
    <div class="stage-g">${F.map(({ r, s }, i) => `<a class="st st-${s.k}" style="--d:${i * 30}ms" href="#/alumnes/${encodeURIComponent(r.code)}" title="${esc(r.name)} · ${esc(s.t)}"><span class="st-av">${avatar(r, 'xxl')}${s.k === 'stuck' ? '<i class="st-b">!</i>' : s.k === 'fin' ? `<i class="st-b ok">${ico('check')}</i>` : ''}</span><b>${esc(String(r.name).split(' ')[0])}</b><small>${esc(s.k === 'off' ? s.t : s.what || s.t)}</small>${s.k !== 'off' ? `<span class="st-m">${esc(s.m)}</span>` : ''}</a>`).join('') || `<p class="stage-e">${L('Ningú en aquest filtre', 'Nadie en este filtro')}</p>`}</div>
    <div class="aula-l"><span><i class="s-today"></i>${L('Va bé', 'Va bien')}</span><span><i class="s-warn"></i>${L('Aturat', 'Parado')}</span><span><i class="s-crit"></i>${L('Encallat', 'Atascado')}</span><span><i class="s-fin"></i>${L('Ha acabat', 'Ha terminado')}</span><span><i class="s-off"></i>${L('Fora', 'Fuera')}</span></div></section>
  <aside class="card pad lv-side"><h2>${L('Necessiten ajuda ara', 'Necesitan ayuda ahora')}</h2>${help.length ? help.map(({ r, s }) => `<a class="lvh ${s.k}" href="#/alumnes/${encodeURIComponent(r.code)}">${avatar(r)}<span><b>${esc(r.name)}</b><small class="t2">${esc(s.what || '')} · ${esc(s.m)}</small>${s.q ? `<small class="lvq">«${esc(s.q)}»</small>` : ''}</span></a>`).join('') : `<div class="lv-ok"><img src="img/chars/numi-happy.webp" alt=""><p class="t3">${on ? L('Tothom va fent.', 'Todos van haciendo.') : L('Quan els alumnes comencin una lliçó, sortiran aquí.', 'Cuando los alumnos empiecen una lección, saldrán aquí.')}</p></div>`}
  <p class="t3" style="font-size:12px;margin:14px 0 0">${L("Només surten els alumnes que tenen l'app oberta amb el seu compte i són en aquest grup.", 'Solo salen los alumnos que tienen la app abierta con su cuenta y están en este grupo.')}</p></aside></div>`;
}

/* ---------- Grups de reforç i d'ampliació ----------
   Propostes a partir del mapa de progrés (dificultat en una unitat) i dels encerts per habilitat.
   Crear-ne un = posar una tasca només a aquells alumnes (els alumnes no veuen que és de reforç). */
function vReforc() {
  const g = gOne(); if (!g) return needGroup('reforc', L('Grups de reforç', 'Grupos de refuerzo'));
  const R = ROWS.filter(r => r.grup_id === g.id), c = g.curs != null ? g.curs : 3, us = unitsOf(c), SK = typeof SK_T !== 'undefined' ? SK_T : {};
  const sug = [];
  us.forEach(([i, t]) => {
    const uid = `c${c + 1}-${i + 1}`;
    // dificultat: el mapa diu «dificultat», o menys d'un 60 % d'encerts en les habilitats d'aquesta unitat (amb prou respostes)
    const hard = R.filter(r => { if (mapCell(r, uid) === 'x') return true; let a = 0, b = 0; Object.entries(r.sk || {}).forEach(([k, v]) => { if ((SK[k] || [])[0] === uid) { a += v[0]; b += v[1]; } }); return b >= 12 && a / b < .6; });
    if (hard.length >= 2) sug.push({ kind: 'r', uid, t, al: hard, why: L(`Tenen dificultats a la unitat ${i + 1}: porta sense superar, poques estrelles o menys d'un 60 % d'encerts.`, `Tienen dificultades en la unidad ${i + 1}: puerta sin superar, pocas estrellas o menos de un 60 % de aciertos.`) });
  });
  // ampliació: dominen tot el que han començat, amb molts encerts → la unitat següent que encara no han començat
  const top = R.filter(r => r.answers >= 60 && r.acc >= 88 && us.some(([i]) => mapCell(r, `c${c + 1}-${i + 1}`) === 'd') && !us.some(([i]) => ['x', 'p'].includes(mapCell(r, `c${c + 1}-${i + 1}`))));
  if (top.length >= 2) { const nx = us.find(([i]) => top.every(r => mapCell(r, `c${c + 1}-${i + 1}`) === 'n')); if (nx) sug.push({ kind: 'a', uid: `c${c + 1}-${nx[0] + 1}`, t: nx[1], al: top, why: L("Dominen tot el que han fet i encerten gairebé sempre: poden avançar a la unitat següent.", 'Dominan todo lo que han hecho y aciertan casi siempre: pueden avanzar a la unidad siguiente.') }); }
  const act = TASQ().filter(t => t.grup_id === g.id && Array.isArray(t.alumnes) && t.alumnes.length);
  shell('reforc', L('Grups de reforç', 'Grupos de refuerzo'), `
    <p class="t2 intro">${L("Numi proposa grups a partir del que falla cada alumne. Crear-ne un posa una tasca només a aquells alumnes; ells no veuen que és de reforç.", 'Numi propone grupos a partir de lo que falla cada alumno. Crear uno pone una tarea solo a esos alumnos; ellos no ven que es de refuerzo.')}</p>
    <div class="sec-h"><h2>${L('Propostes', 'Propuestas')}</h2></div>
    ${sug.length ? `<div class="rf-grid">${sug.map(s => `<section class="card pad rf"><div class="rf-h"><span class="chip ${s.kind === 'a' ? 'good' : 'crit'}">${s.kind === 'a' ? L('Ampliació', 'Ampliación') : L('Reforç', 'Refuerzo')}</span><span class="t3">${s.al.length} ${L('alumnes', 'alumnos')}</span></div><h3>U${s.uid.split('-')[1]} · ${esc(s.t)}</h3><p class="t2">${esc(s.why)}</p><p class="rf-al">${s.al.map(r => `<a href="#/alumnes/${encodeURIComponent(r.code)}">${esc(r.name)}</a>`).join(', ')}</p><button class="btn ${s.kind === 'a' ? '' : 'primary'} sm" onclick='taskFrom(${js(s.uid)},${js(s.al.map(r => r.code))},${js(s.kind)})'>${ico('clipboard-check')}${s.kind === 'a' ? L('Posa-los la unitat següent', 'Ponerles la unidad siguiente') : L('Posa-los una tasca de repàs', 'Ponerles una tarea de repaso')}</button></section>`).join('')}</div>`
      : `<div class="card">${emptyState('check', L('Cap proposta ara mateix', 'Ninguna propuesta ahora mismo'), L('Quan dos alumnes o més tinguin dificultats en una mateixa unitat, sortirà aquí.', 'Cuando dos alumnos o más tengan dificultades en una misma unidad, saldrá aquí.'))}</div>`}
    <div class="sec-h" style="margin-top:24px"><h2>${L('Tasques de grups petits', 'Tareas de grupos pequeños')}</h2></div>
    ${act.length ? `<div class="tq-list">${act.map(t => { const c2 = tCount(t), n = tAlumnes(t).length; return `<a class="card tcard2" href="#/tasques/${t.id}"><div class="tc-m"><b>${esc(t.titol)}</b><small>${tAlumnes(t).map(r => esc(r.name)).join(', ')} · ${taskOpenNow(t) ? L('fins al', 'hasta el') + ' ' + fdate(t.fins) : L('tancada o vençuda', 'cerrada o vencida')}</small></div><div class="tc-c"><span class="chip good">${c2.done + c2.late} ${L('de', 'de')} ${n}</span></div></a>`; }).join('')}</div>`
      : `<p class="t3">${L('Encara no n\'hi ha cap.', 'Aún no hay ninguno.')}</p>`}`, { fluid: true });
}

/* ---------- Avaluació per competències ----------
   Proposta per sentit del currículum a partir dels encerts (AE ≥ 90 %, AN ≥ 75 %, AS ≥ 60 %, NA < 60 %; cal un mínim de 20 respostes).
   El docent la pot canviar; el que canvia es desa (mates.avals) i és el que s'exporta. */
const NIV = { AE: ['good', "Assoliment excel·lent|Logro excelente"], AN: ['blue', 'Assoliment notable|Logro notable'], AS: ['warn', 'Assoliment satisfactori|Logro satisfactorio'], NA: ['crit', 'No assoliment|No logrado'] };
const nivOf = (pct, t) => t < 20 || pct == null ? '' : pct >= 90 ? 'AE' : pct >= 75 ? 'AN' : pct >= 60 ? 'AS' : 'NA';
const curPer = () => { const d = new Date(), y = d.getFullYear() % 100, m = d.getMonth() + 1, a = m >= 9 ? y : y - 1; return `${a}-${a + 1}-T${m >= 9 ? 1 : m <= 3 ? 2 : 3}`; };
let AVP = null, AVD = null;
function avProposal(r) {
  const out = {}; let c = 0, t = 0;
  Object.keys(SENT).forEach(k => { const s = r.sent[k]; out[k] = nivOf(s.pct, s.t); c += s.c; t += s.t; });
  out.global = nivOf(t ? Math.round(100 * c / t) : null, t); return out;
}
async function vAvaluacio() {
  const g = gOne(); if (!g) return needGroup('avaluacio', L('Avaluació', 'Evaluación'));
  AVP = AVP || curPer();
  if (!AVD || AVD.g !== g.id || AVD.p !== AVP) {
    shell('avaluacio', L('Avaluació', 'Evaluación'), `<div class="card pad t3">${L('Carregant…', 'Cargando…')}</div>`);
    const r = await fetch(`/api/profe?v=avals&grup=${g.id}&periode=${AVP}`, { headers: AUTH() }).then(x => x.json()).catch(() => ({}));
    AVD = { g: g.id, p: AVP, m: {} }; (r.avals || []).forEach(a => { (AVD.m[a.code] ||= {})[a.k] = a.v; });
    if (route.last !== 'avaluacio') return;
  }
  const R = ROWS.filter(r => r.grup_id === g.id).sort((a, b) => a.name.localeCompare(b.name)), K = [...Object.keys(SENT), 'global'];
  const [ya] = AVP.split('-T'), pers = [1, 2, 3].map(n => `${ya}-T${n}`);
  const cell = (r, k) => { const p = avProposal(r)[k], v = (AVD.m[r.code] || {})[k], cur = v || p;
    return `<td class="av-c"><select class="avs ${cur ? NIV[cur][0] : ''} ${v ? 'mod' : ''}" aria-label="${esc(r.name)} · ${k === 'global' ? L('Global', 'Global') : tx(SENT[k][0])}" onchange="avSet(${js(r.code)},'${k}',this.value)"><option value="">${p ? L(`Proposta: ${p}`, `Propuesta: ${p}`) : '—'}</option>${Object.keys(NIV).map(n => `<option value="${n}" ${v === n ? 'selected' : ''}>${n}</option>`).join('')}</select></td>`; };
  shell('avaluacio', L('Avaluació', 'Evaluación'), `
    <div class="card pad av-note"><b>${L('Proposta orientativa per sentits del currículum (Decret 175/2022)', 'Propuesta orientativa por sentidos del currículo (Decret 175/2022)')}</b><p class="t2">${L("Numi proposa un nivell amb els encerts de l'alumne a cada sentit (des que va començar). La nota la decideixes tu: canvia qualsevol casella i quedarà desada; el que canvies surt marcat.", 'Numi propone un nivel con los aciertos del alumno en cada sentido (desde que empezó). La nota la decides tú: cambia cualquier casilla y quedará guardada; lo que cambias sale marcado.')}</p></div>
    <div class="toolbar"><span class="seg">${pers.map((p, i) => `<button class="${p === AVP ? 'on' : ''}" onclick="AVP='${p}';vAvaluacio()">${L(`${i + 1}r trimestre`, `${i + 1}.º trimestre`)}</button>`).join('')}</span>
      <span class="av-leg">${Object.entries(NIV).map(([k, [c, t]]) => `<span><span class="chip ${c}">${k}</span> ${tx(t)}</span>`).join('')}</span>
      <span class="r"><button class="btn" onclick="window.print()">${ico('printer')}${L('Imprimeix', 'Imprimir')}</button><button class="btn primary" onclick="avCsv()">${ico('download')}${L('Exporta per al butlletí', 'Exportar para el boletín')}</button></span></div>
    <div class="tw av-tw"><table><thead><tr><th class="stick">${L('Alumne', 'Alumno')}</th>${Object.keys(SENT).map(k => `<th>${tx(SENT[k][0])}</th>`).join('')}<th>${L('Global', 'Global')}</th><th class="r">${L('Respostes', 'Respuestas')}</th><th>${L('Comentari', 'Comentario')}</th></tr></thead><tbody>
    ${R.map(r => `<tr><td class="stick"><div class="nm">${avatar(r)}<b>${esc(r.name)}</b></div></td>${K.map(k => cell(r, k)).join('')}<td class="r num t3">${r.answers.toLocaleString(LANG)}</td><td class="av-com"><input value="${esc((AVD.m[r.code] || {}).coment || '')}" placeholder="${L('Afegeix un comentari…', 'Añade un comentario…')}" onchange="avSet(${js(r.code)},'coment',this.value)" aria-label="${L('Comentari', 'Comentario')} ${esc(r.name)}"></td></tr>`).join('') || `<tr><td colspan="9">${emptyState('users', L('Aquest grup no té alumnes', 'Este grupo no tiene alumnos'), '')}</td></tr>`}
    </tbody></table></div>
    <p class="t3" style="font-size:12.5px;margin:12px 0 0">${L('Sense prou respostes (menys de 20 en un sentit) no es proposa res. Les dades són acumulades: Numi encara no separa les respostes per trimestre.', 'Sin suficientes respuestas (menos de 20 en un sentido) no se propone nada. Los datos son acumulados: Numi aún no separa las respuestas por trimestre.')}</p>`, { fluid: true });
}
async function avSet(code, k, v) {
  const j = await act('aval_set', { code, periode: AVP, k, v });
  if (!j.ok) return toast(L("No s'ha pogut desar.", 'No se ha podido guardar.'));
  const m = AVD.m[code] ||= {}; if (v) m[k] = v; else delete m[k];
  if (k !== 'coment') vAvaluacio(); else toast(L('Comentari desat.', 'Comentario guardado.'));
}
function avCsv() {
  const g = gOne(); if (!g) return; const R = ROWS.filter(r => r.grup_id === g.id).sort((a, b) => a.name.localeCompare(b.name));
  download('avaluacio-' + AVP, [L('Alumne', 'Alumno'), L('Usuari', 'Usuario'), ...Object.keys(SENT).map(k => tx(SENT[k][1])), L('Global', 'Global'), L('Comentari', 'Comentario')],
    R.map(r => { const p = avProposal(r), m = AVD.m[r.code] || {}; return [r.name, r.username || '', ...Object.keys(SENT).map(k => m[k] || p[k] || ''), m.global || p.global || '', m.coment || '']; }));
}

/* ---------- Panell d'escola (administració i coordinació de centre) ---------- */
let ESC_C = null;
function vEscola() {
  if (!ADMIN && ME.rol !== 'admin_centre') return vResum();
  const cs = ADMIN ? (D.centres || []).filter(c => GRUPS.some(g => g.centre_id === c.id)) : [];
  const cid = ADMIN ? (ESC_C && cs.some(c => c.id === ESC_C) ? ESC_C : cs[0] && cs[0].id) : ME.centre_id;
  const centre = ADMIN ? cs.find(c => c.id === cid) : { nom: ME.centre };
  const GS = GRUPS.filter(g => g.centre_id === cid || (!ADMIN));
  const R = ROWS.filter(r => GS.some(g => g.id === r.grup_id));
  const m30 = iso(Date.now() - 30 * DAY), tasks = TASQ().filter(t => GS.some(g => g.id === t.grup_id) && String(t.created_at || t.inici).slice(0, 10) >= m30);
  const a7 = R.filter(r => r.act7).length, ans = R.reduce((s, r) => s + r.answers, 0), cor = R.reduce((s, r) => s + r.correct, 0);
  const docs = [...new Set(GS.map(g => g.docent).filter(Boolean))], docUse = new Set(GS.filter(g => tasks.some(t => t.grup_id === g.id)).map(g => g.docent).filter(Boolean));
  const rows = GS.map(g => { const A = R.filter(r => r.grup_id === g.id), act = A.filter(r => r.act7).length, p = A.length ? Math.round(100 * act / A.length) : 0, an = A.reduce((s, r) => s + r.answers, 0), co = A.reduce((s, r) => s + r.correct, 0), tk = tasks.filter(t => t.grup_id === g.id).length;
    const st = !g.docent ? ['crit', L('Sense docent', 'Sin docente')] : !A.length ? ['none', L('Sense alumnes', 'Sin alumnos')] : p >= 60 ? ['good', L('Bon ús', 'Buen uso')] : p >= 30 ? ['warn', L('Poc ús', 'Poco uso')] : ['crit', L('Gairebé sense ús', 'Casi sin uso')];
    return { g, n: A.length, act, p, acc: an ? Math.round(100 * co / an) : null, tk, st }; });
  const byC = {}; R.forEach(r => { if (r.course == null) return; const x = byC[r.course] ||= [0, 0]; x[0] += r.correct; x[1] += r.answers; });
  const sup = [...rows.filter(x => x.st[0] === 'crit' || x.st[0] === 'warn').map(x => `<div class="lvh"><b>${esc(x.g.nom)}: ${x.st[1].toLowerCase()}</b><small class="t2">${!x.g.docent ? L('Assigna-li un docent des de Grups.', 'Asígnale un docente desde Grupos.') : L(`${x.act} de ${x.n} alumnes actius aquesta setmana · ${x.tk} tasques en 30 dies`, `${x.act} de ${x.n} alumnos activos esta semana · ${x.tk} tareas en 30 días`)}</small></div>`),
    ...(centre && centre.places && R.length > centre.places ? [`<div class="lvh"><b>${L('Supera les places contractades', 'Supera las plazas contratadas')}</b><small class="t2">${R.length} / ${centre.places}</small></div>`] : [])];
  shell('escola', L("Panell d'escola", 'Panel de escuela'), `
    <div class="toolbar">${ADMIN && cs.length > 1 ? `<select style="width:auto" onchange="ESC_C=+this.value;vEscola()">${cs.map(c => `<option value="${c.id}" ${c.id === cid ? 'selected' : ''}>${esc(c.nom)}</option>`).join('')}</select>` : `<b>${esc(centre ? centre.nom : '')}</b>`}<span class="r"><button class="btn primary" onclick="window.print()">${ico('printer')}${L('Informe per al claustre', 'Informe para el claustro')}</button></span></div>
    <div class="card kpis">
      <div class="kpi"><span class="kpi-l">${L('Alumnes', 'Alumnos')}</span><span class="kpi-v">${R.length}${centre && centre.places ? ` <span class="t3" style="font-size:18px;font-weight:600">/ ${centre.places}</span>` : ''}</span><span class="kpi-m">${centre && centre.places ? L('places contractades', 'plazas contratadas') : L('als grups del centre', 'en los grupos del centro')}${centre && centre.fi ? ` · ${L('fins al', 'hasta el')} ${fdate(centre.fi)}` : ''}</span></div>
      <div class="kpi"><span class="kpi-l">${L('Actius aquesta setmana', 'Activos esta semana')}</span><span class="kpi-v">${R.length ? Math.round(100 * a7 / R.length) : 0} %</span><span class="kpi-m">${a7} ${L('de', 'de')} ${R.length}</span></div>
      <div class="kpi"><span class="kpi-l">${L('Docents que posen tasques', 'Docentes que ponen tareas')}</span><span class="kpi-v">${docUse.size} <span class="t3" style="font-size:18px;font-weight:600">/ ${docs.length}</span></span><span class="kpi-m">${L('últims 30 dies', 'últimos 30 días')} · ${tasks.length} ${L('tasques', 'tareas')}</span></div>
      <div class="kpi"><span class="kpi-l">${L('Precisió mitjana', 'Precisión media')}</span><span class="kpi-v">${ans ? Math.round(100 * cor / ans) + ' %' : '—'}</span><span class="kpi-m">${ans.toLocaleString(LANG)} ${L('respostes', 'respuestas')}</span></div></div>
    <div class="sec-h" style="margin-top:20px"><h2>${L('Per grup', 'Por grupo')}</h2></div>
    <div class="tw"><table><thead><tr><th>${L('Grup', 'Grupo')}</th><th>${L('Docent', 'Docente')}</th><th class="r">${L('Alumnes', 'Alumnos')}</th><th>${L('Actius (7 dies)', 'Activos (7 días)')}</th><th class="r">${L('Tasques (30 dies)', 'Tareas (30 días)')}</th><th class="r">${L('Precisió', 'Precisión')}</th><th>${L('Estat', 'Estado')}</th></tr></thead><tbody>
    ${rows.map(x => `<tr onclick="setG('${x.g.id}');location.hash='#/resum'"><td><b>${esc(x.g.nom)}</b></td><td>${esc(x.g.docent || '—')}</td><td class="r num">${x.n}</td><td><span class="ebar" style="display:inline-block;width:90px;vertical-align:middle"><b style="width:${x.p}%;background:var(--${x.p >= 60 ? 'good' : x.p >= 30 ? 'warn' : 'crit'}-fill)"></b></span> <span class="num">${x.p} %</span></td><td class="r num">${x.tk}</td><td class="r num">${x.acc == null ? '—' : x.acc + ' %'}</td><td><span class="chip ${x.st[0]}">${x.st[1]}</span></td></tr>`).join('') || `<tr><td colspan="7">${emptyState('school', L('Aquest centre no té grups', 'Este centro no tiene grupos'), '')}</td></tr>`}</tbody></table></div>
    <div class="grid12" style="margin-top:20px">
      <section class="c6"><div class="sec-h"><h2>${L('Encerts per curs', 'Aciertos por curso')}</h2></div><div class="card pad">${Object.entries(byC).sort((a, b) => a[0] - b[0]).map(([c, [co, an]]) => { const p = an ? Math.round(100 * co / an) : 0; return `<div class="srow" style="cursor:default"><span>${curs(+c)}</span><div class="sbar"><i class="good" style="width:${p}%"></i></div><b class="num">${an ? p + ' %' : '—'}</b></div>`; }).join('') || `<p class="t3" style="margin:0">${L('Encara sense dades.', 'Aún sin datos.')}</p>`}</div></section>
      <section class="c6"><div class="sec-h"><h2>${L('Necessiten suport', 'Necesitan apoyo')}</h2></div><div class="card pad">${sup.join('') || `<p class="t3" style="margin:0">${L('Tot en ordre.', 'Todo en orden.')}</p>`}</div></section></div>`, { switcher: false, fluid: true });
}

/* ---------- Pas de curs (setembre): cada grup puja un curs i es reanomena ---------- */
const ORDS = { ca: ['1r', '2n', '3r', '4t', '5è', '6è'], es: ['1.º', '2.º', '3.º', '4.º', '5.º', '6.º'] };
function nextName(nom) {
  for (const l of ['ca', 'es']) { const o = ORDS[l]; for (let i = 0; i < 5; i++) { const re = new RegExp('^' + o[i].replace('.', '\\.') + '(?=\\s|$)'); if (re.test(nom)) return nom.replace(re, o[i + 1]); } }
  const m = nom.match(/^(\d)(\D.*)$/); if (m && +m[1] < 6) return (+m[1] + 1) + m[2];
  return nom;
}
function cursModal() {
  const gs = GRUPS.filter(g => g.curs != null && g.curs < 9 && (ADMIN || g.centre_id === ME.centre_id));
  modal(`<h3>${L('Passar de curs', 'Pasar de curso')}</h3><p class="t2" style="margin:-4px 0 12px">${L("Cada grup puja un curs i canvia de nom. Els alumnes continuen al grup amb tot el seu progrés. Revisa els noms abans de confirmar.", 'Cada grupo sube un curso y cambia de nombre. Los alumnos siguen en el grupo con todo su progreso. Revisa los nombres antes de confirmar.')}</p>
    <div class="cm-list">${gs.map(g => `<label class="cm-row"><input type="checkbox" checked data-id="${g.id}"><span>${esc(g.nom)} <span class="t3">(${curs(g.curs)})</span></span><span>→</span><input class="cm-n" data-id="${g.id}" value="${esc(nextName(g.nom))}"><span class="t3">${curs(g.curs + 1)}</span></label>`).join('') || `<p class="t3">${L('No hi ha grups per passar.', 'No hay grupos para pasar.')}</p>`}</div>
    <div class="acts"><button class="btn" onclick="closeModal()">${L('Cancel·la', 'Cancelar')}</button><button class="btn primary" onclick="cursGo()">${L('Passa de curs', 'Pasar de curso')}</button></div>`, 'w720');
}
async function cursGo() {
  const ids = $$('.cm-row input[type=checkbox]:checked').map(i => +i.dataset.id); if (!ids.length) return closeModal();
  let ok = 0; for (const id of ids) { const g = GRUPS.find(x => x.id === id), nom = ($(`.cm-n[data-id="${id}"]`).value || g.nom).trim(); const j = await act('grup_save', { id, nom, curs: g.curs + 1, centre_id: g.centre_id, docent_id: g.docent_id }); if (j.ok) ok++; }
  closeModal(); toast(L(`${ok} grups han passat de curs.`, `${ok} grupos han pasado de curso.`)); reload();
}

/* ---------- Importar alumnes d'un fitxer CSV (secretaria o Google Classroom exportat) ---------- */
function altaCsv(inp) {
  const f = inp.files && inp.files[0]; if (!f) return;
  const rd = new FileReader();
  rd.onload = () => {
    const lines = String(rd.result).replace(/^﻿/, '').split(/\r?\n/).filter(l => l.trim()); if (!lines.length) return;
    const sep = (lines[0].match(/;/g) || []).length >= (lines[0].match(/,/g) || []).length ? ';' : ',';
    const cells = l => l.split(sep).map(x => x.trim().replace(/^"|"$/g, '').replace(/""/g, '"'));
    const head = cells(lines[0]).map(h => h.toLowerCase()), has = re => head.findIndex(h => re.test(h));
    const iN = has(/^(nom|nombre|name|first)/), iC = has(/^(cognom|apellido|surname|last)/), iU = has(/^(usuari|usuario|user)/), iP = has(/^(contrasenya|contraseña|password|clau)/), iFull = has(/^(alumne|alumno|nom complet|nombre completo|full ?name)$/);
    const isHead = iN >= 0 || iFull >= 0 || iU >= 0, out = [];
    (isHead ? lines.slice(1) : lines).forEach(l => { const c = cells(l); const name = (iFull >= 0 ? c[iFull] : [c[iN >= 0 ? iN : 0], iC >= 0 ? c[iC] : ''].join(' ')).replace(/\s+/g, ' ').trim().slice(0, 30); if (!name) return;
      out.push({ name, username: iU >= 0 && c[iU] ? c[iU].toLowerCase() : altaUser(name), password: iP >= 0 && c[iP] ? c[iP] : altaPass() }); });
    ALTA = [...ALTA.filter(r => r.name), ...out]; if (!ALTA.length) ALTA.push({ name: '', username: '', password: '' });
    altaDraw(); toast(L(`${out.length} alumnes llegits del fitxer. Revisa'ls abans de crear-los.`, `${out.length} alumnos leídos del archivo. Revísalos antes de crearlos.`));
  };
  rd.readAsText(f, 'utf-8'); inp.value = '';
}

/* ---------- Informe setmanal per correu (al compte) ---------- */
async function infMe(on) { const j = await act('inf_doc_me', { on }); if (j.ok) { D.informe.me = on; toast(on ? L("Rebràs l'informe cada dilluns.", 'Recibirás el informe cada lunes.') : L("Ja no rebràs l'informe.", 'Ya no recibirás el informe.')); } }
async function infOn(on) { const j = await act('inf_doc_on', { on }); if (j.ok) { D.informe.on = on; toast(on ? L('Informe setmanal encès per a tots els docents.', 'Informe semanal encendido para todos los docentes.') : L('Informe setmanal apagat.', 'Informe semanal apagado.')); vCompte(); } }
async function infPrev() { const el = $('#infprev'); el.innerHTML = `<p class="t3">${L('Preparant…', 'Preparando…')}</p>`; const j = await act('inf_doc_html', {}); el.innerHTML = j.ok ? `<iframe class="infframe" title="${L('Vista prèvia', 'Vista previa')}"></iframe>` : `<p class="t3">${L('No tens cap grup amb alumnes: no hi ha res a explicar.', 'No tienes ningún grupo con alumnos: no hay nada que contar.')}</p>`; if (j.ok) $('#infprev iframe').srcdoc = j.html; }
async function infDocTest() { const j = await act('inf_doc_prova', {}); toast(j.ok ? L(`Enviat a ${j.to}.`, `Enviado a ${j.to}.`) : j.error === 'sense grups' ? L('No tens cap grup amb alumnes.', 'No tienes ningún grupo con alumnos.') : L("No s'ha pogut enviar.", 'No se ha podido enviar.')); }

/* ---------- Administració ---------- */
const PLA_C = { pilot: 'Pilot|Piloto', escola: 'De pagament|De pago', gratuit: 'Gratuït|Gratuito' }, TIP_C = { escola: 'Escola|Escuela', institut: 'Institut|Instituto', academia: 'Acadèmia|Academia' };
/* ---------- Usuaris i Premium (només administrador) ----------
   Tots els alumnes registrats (també els de baixa), el pla de cadascun, què paguen i què s'ha cobrat a Stripe. */
let UD = null, UF = { q: '', f: 'tots', o: 'alta', n: 100 };
const PRICE = { mes: 4.99, any: 49 };
const eur = v => v.toLocaleString(LANG, { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' €';
async function loadUsuaris() {
  const r = await fetch('/api/profe?v=usuaris', { headers: AUTH() }).catch(() => null);
  if (!r || r.status !== 200) { UD = { error: true, users: [] }; return; }
  UD = await r.json(); UD.at = Date.now();
  UD.users.forEach(u => {
    const fins = u.pla_fins ? String(u.pla_fins).slice(0, 10) : null, viu = u.pla === 'premium' && (!fins || fins >= TODAY);
    u.cat = !u.active ? 'baixa' : (u.grup_id || u.pla === 'escola') ? 'escola' : viu && u.stripe ? 'pagament' : viu ? 'manual' : 'free';
    u.caducat = u.pla === 'premium' && !viu;
    // Stripe: pla_fins porta 3 dies de marge sobre la data de renovació
    u.renova = u.stripe && fins ? iso(new Date(fins + 'T12:00').getTime() - 3 * DAY) : null;
    u.alta = String(u.created_at).slice(0, 10); u.idle = daysAgo(u.last_day);
  });
}
const CAT = { pagament: 'Premium de pagament|Premium de pago', manual: 'Premium manual|Premium manual', free: 'Gratuït|Gratuito', escola: 'Escola|Escuela', baixa: 'Baixa|Baja' };
function uPla(u) {
  if (u.cat === 'pagament') return `<span class="chip gold">${u.pla_periode === 'any' ? L('Premium anual', 'Premium anual') : L('Premium mensual', 'Premium mensual')}</span>`;
  return `<span class="chip ${{ manual: 'purple', free: 'none', escola: 'blue', baixa: 'crit' }[u.cat]}">${tx(CAT[u.cat])}</span>`;
}
function uEstat(u) {
  if (u.cat === 'pagament') return u.stripe_status === 'past_due' ? `<span class="down">${L('Pagament pendent', 'Pago pendiente')}</span>` : u.pla_cancel ? `<span class="warn-t">${L('Cancel·la el', 'Cancela el')} ${fdate(u.renova)}</span>` : `${L('Renova el', 'Renueva el')} ${fdate(u.renova)}`;
  if (u.cat === 'manual') return u.pla_fins ? `${L('Fins al', 'Hasta el')} ${fdate(u.pla_fins)}` : L('Sense data de fi', 'Sin fecha de fin');
  if (u.cat === 'escola') return esc([u.grup, u.centre].filter(Boolean).join(' · ') || L('Pla escola', 'Plan escuela'));
  if (u.caducat) return `<span class="t3">${L('Premium caducat el', 'Premium caducado el')} ${fdate(u.pla_fins)}</span>`;
  return '<span class="t3">—</span>';
}
const UFILT = () => [['tots', L('Tots', 'Todos')], ['pagament', L('De pagament', 'De pago')], ['manual', L('Manual', 'Manual')], ['free', L('Gratuïts', 'Gratuitos')], ['escola', L('Escola', 'Escuela')], ['nous', L('Nous (7 dies)', 'Nuevos (7 días)')], ['inactius', L('Inactius +30 dies', 'Inactivos +30 días')], ['familia', L('Amb família', 'Con familia')], ['proves', L('Proves', 'Pruebas')], ['pro', 'Numi Pro'], ['ment', 'Numi Ment'], ['tech', 'Numi Tech'], ['baixa', L('Baixa', 'Baja')]];
// comptes de prova: nom, usuari o codi que comencen (o són) «prova», «test», «zz», «mostra», «demo»…
const uIsTest = u => [u.name, u.username, u.code].some(x => x && /^(zz|xx|test|prova|prueba|mostra|muestra|demo|asdf|qwe|aaa)|\b(test|prova|prueba|proves|pruebas)\b/i.test(String(x).trim()));
let USEL = new Set();
function uSel(code, on) { on ? USEL.add(code) : USEL.delete(code); uSelBar(); }
function uSelTests() { UD.users.filter(uIsTest).forEach(u => USEL.add(u.code)); UF.f = 'proves'; UF.n = 100; vUsuaris(); }
function uSelBar() {
  const el = $('#usel'); if (!el) return;
  const S = [...USEL].map(c => UD.users.find(u => u.code === c)).filter(Boolean), off = S.filter(u => !u.active).length, on = S.length - off;
  el.innerHTML = USEL.size ? `<div class="card pad selbar"><b>${USEL.size} ${L(USEL.size === 1 ? 'seleccionat' : 'seleccionats', USEL.size === 1 ? 'seleccionado' : 'seleccionados')}</b>${off ? `<button class="btn" onclick="uBulk('on')">${ico('rotate-ccw')}${L(`Reactiva (${off})`, `Reactivar (${off})`)}</button>` : ''}${on ? `<button class="btn danger" onclick="uBulk('off')">${ico('user-minus')}${L(`Dona de baixa (${on})`, `Dar de baja (${on})`)}</button>` : ''}<button class="btn danger solid" onclick="uEraseSel()">${ico('trash-2')}${L('Esborra-ho tot', 'Borrarlo todo')}</button><button class="btn" onclick="USEL.clear();uTable();uSelBar()">${L('Desmarca', 'Desmarcar')}</button></div>` : '';
}
// esborrar de veritat diversos comptes alhora (p. ex. totes les proves), amb confirmació i la llista de noms
async function uEraseSel() {
  const us = [...USEL].map(c => UD.users.find(u => u.code === c)).filter(Boolean); if (!us.length) return;
  const noms = us.slice(0, 20).map(u => u.name + (u.username ? ` (${u.username})` : '')).join(', ') + (us.length > 20 ? ` ${L('i', 'y')} ${us.length - 20} ${L('més', 'más')}` : '');
  if (!await confirmBox(L(`Esborrar ${us.length} ${us.length === 1 ? 'compte' : 'comptes'}?`, `¿Borrar ${us.length} ${us.length === 1 ? 'cuenta' : 'cuentas'}?`), L(`S'esborren els comptes i tot el progrés. No es pot desfer. Comptes: ${noms}.`, `Se borran las cuentas y todo el progreso. No se puede deshacer. Cuentas: ${noms}.`), L('Esborra-ho tot', 'Borrarlo todo'), true, L('No', 'No'))) return;
  let ok = 0, sub = 0, ko = 0;
  for (const u of us) { const j = await act('esborra', { code: u.code }).catch(() => ({})); if (j.ok) { ok++; USEL.delete(u.code); } else if (j.error === 'subscripció') sub++; else ko++; }
  toast(L(`${ok} esborrats`, `${ok} borrados`) + (sub ? L(` · ${sub} amb subscripció de Stripe (cancel·leu-la primer)`, ` · ${sub} con suscripción de Stripe (cancelad antes)`) : '') + (ko ? L(` · ${ko} amb error`, ` · ${ko} con error`) : ''));
  UD = null; await reload();
}
// donar de baixa o reactivar diversos comptes alhora (la baixa es pot desfer; esborrar, no)
async function uBulk(op) {
  const us = [...USEL].map(c => UD.users.find(u => u.code === c)).filter(u => u && (op === 'on' ? !u.active : u.active)); if (!us.length) return;
  const noms = us.slice(0, 20).map(u => u.name).join(', ') + (us.length > 20 ? ` ${L('i', 'y')} ${us.length - 20} ${L('més', 'más')}` : '');
  if (!await confirmBox(op === 'on' ? L(`Reactivar ${us.length} comptes?`, `¿Reactivar ${us.length} cuentas?`) : L(`Donar de baixa ${us.length} comptes?`, `¿Dar de baja ${us.length} cuentas?`),
    op === 'on' ? L(`Podran tornar a entrar amb el seu progrés. ${noms}.`, `Podrán volver a entrar con su progreso. ${noms}.`) : L(`No podran entrar, però el progrés es conserva i es poden reactivar. ${noms}.`, `No podrán entrar, pero el progreso se conserva y se pueden reactivar. ${noms}.`),
    op === 'on' ? L('Reactiva', 'Reactivar') : L('Dona de baixa', 'Dar de baja'), op !== 'on', L('No', 'No'))) return;
  const j = await act('bulk', { op, codes: us.map(u => u.code) });
  if (!j.ok) return toast(L("No s'ha pogut fer.", 'No se ha podido hacer.'));
  toast(L(`Fet: ${j.n} comptes.`, `Hecho: ${j.n} cuentas.`)); USEL.clear(); UD = null; await reload();
}
const uCount = k => { const s = UF.f; UF.f = k; const q = UF.q; UF.q = ''; const n = uList().length; UF.f = s; UF.q = q; return n; };
function uList() {
  const q = UF.q.trim().toLowerCase(), U = UD.users.filter(u => {
    if (q && ![u.name, u.username, u.code, u.grup, u.centre].some(x => x && String(x).toLowerCase().includes(q))) return false;
    if (UF.f === 'tots') return u.cat !== 'baixa';
    if (UF.f === 'nous') return u.cat !== 'baixa' && daysAgo(u.alta) <= 7;
    if (UF.f === 'inactius') return u.cat !== 'baixa' && (u.idle == null || u.idle > 30);
    if (UF.f === 'familia') return u.cat !== 'baixa' && u.fam > 0;
    if (UF.f === 'pro' || UF.f === 'ment' || UF.f === 'tech') return u.cat !== 'baixa' && (u.variant === UF.f || (Array.isArray(u.apps) && u.apps.includes(UF.f)));
    if (UF.f === 'proves') return uIsTest(u);
    return u.cat === UF.f;
  });
  const by = { alta: (a, b) => b.alta.localeCompare(a.alta), act: (a, b) => (a.idle ?? 1e9) - (b.idle ?? 1e9), xp: (a, b) => (b.xp || 0) - (a.xp || 0), nom: (a, b) => a.name.localeCompare(b.name) };
  return U.sort(by[UF.o] || by.alta);
}
function vUsuaris() {
  if (!UD) { shell('usuaris', L('Usuaris i Premium', 'Usuarios y Premium'), `<div class="card pad t3">${L('Carregant…', 'Cargando…')}</div>`, { switcher: false }); return loadUsuaris().then(() => { if (route.last === 'usuaris') vUsuaris(); }); }
  if (UD.error) return shell('usuaris', L('Usuaris i Premium', 'Usuarios y Premium'), `<div class="card">${emptyState('circle-alert', L("No s'han pogut carregar els usuaris", 'No se han podido cargar los usuarios'), L('Torna-ho a provar.', 'Vuelve a intentarlo.'), `<button class="btn" onclick="UD=null;vUsuaris()">${L('Torna-ho a provar', 'Reintentar')}</button>`)}</div>`, { switcher: false });
  const A = UD.users.filter(u => u.cat !== 'baixa'), n = A.length, c = k => A.filter(u => u.cat === k).length;
  const pay = A.filter(u => u.cat === 'pagament'), pm = pay.filter(u => u.pla_periode !== 'any').length, pa = pay.length - pm;
  const mrr = pm * PRICE.mes + pa * PRICE.any / 12, nous7 = A.filter(u => daysAgo(u.alta) <= 7).length, nous30 = A.filter(u => daysAgo(u.alta) <= 30).length;
  const prem30 = pay.filter(u => u.pla_des && daysAgo(u.pla_des) <= 30).length, part = c('free') + pay.length + c('manual');
  const act0 = A.filter(u => u.idle === 0).length, act7 = A.filter(u => u.idle != null && u.idle <= 6).length, act30 = A.filter(u => u.idle != null && u.idle <= 29).length;
  const cb = UD.stripe && UD.stripe.cobrat, mode = UD.stripe && UD.stripe.mode;
  const kpi = (l, v, m, cls = '', ic = '', viz = '') => `<div class="kpi ${ic || viz ? 'has-ic' : ''} ${viz ? 'has-ring' : ''}">${viz ? `<span class="kpi-viz">${viz}<img src="img/ic/${ic}.webp" alt=""></span>` : ic ? `<img class="kpi-ic" src="img/ic/${ic}.webp" alt="">` : ''}<span class="kpi-l">${l}</span><span class="kpi-v ${cls}">${v}</span><span class="kpi-m">${m}</span></div>`;
  // repartiment per plans
  const segs = [['pagament', 'gold'], ['manual', 'purple'], ['free', 'none'], ['escola', 'blue']].map(([k, cl]) => ({ k, cl, v: c(k) })).filter(x => x.v);
  // altes dels últims 30 dies, apilades pel pla que tenen ara
  const days = Array.from({ length: 30 }, (_, i) => dayN(29 - i)), grp = u => u.cat === 'pagament' || u.cat === 'manual' ? 'p' : u.cat === 'escola' ? 'e' : 'f';
  const perDay = days.map(d => { const U = A.filter(u => u.alta === d); return { d, f: U.filter(u => grp(u) === 'f').length, p: U.filter(u => grp(u) === 'p').length, e: U.filter(u => grp(u) === 'e').length, t: U.length }; });
  const mx = Math.max(1, ...perDay.map(x => x.t));
  // coses a mirar
  const warn = [
    ...pay.filter(u => u.stripe_status === 'past_due').map(u => [u, 'crit', L('Pagament pendent: Stripe està reintentant el cobrament', 'Pago pendiente: Stripe está reintentando el cobro')]),
    ...pay.filter(u => u.pla_cancel).map(u => [u, 'warn', L(`Ha cancel·lat: Premium fins al ${fdate(u.renova)}`, `Ha cancelado: Premium hasta el ${fdate(u.renova)}`)]),
    ...A.filter(u => u.cat === 'manual' && u.pla_fins && daysAgo(u.pla_fins) >= -7).map(u => [u, 'warn', L(`Premium manual: s'acaba el ${fdate(u.pla_fins)}`, `Premium manual: se acaba el ${fdate(u.pla_fins)}`)])
  ];
  const R = uList(), shown = R.slice(0, UF.n), sLink = mode === 'live' ? 'https://dashboard.stripe.com' : 'https://dashboard.stripe.com/test';
  shell('usuaris', L('Usuaris i Premium', 'Usuarios y Premium'), `
    <div class="card kpis k6">
      ${kpi(L('Usuaris registrats', 'Usuarios registrados'), n, `+${nous7} ${L('aquesta setmana', 'esta semana')} · +${nous30} ${L('en 30 dies', 'en 30 días')}`)}
      ${kpi(L('Premium de pagament', 'Premium de pago'), pay.length, `${pm} ${L('mensuals', 'mensuales')} · ${pa} ${L('anuals', 'anuales')} · +${prem30} ${L('en 30 dies', 'en 30 días')}`)}
      ${kpi(L('Ingressos recurrents', 'Ingresos recurrentes'), eur(mrr), `${L('al mes', 'al mes')} · ≈ ${eur(mrr * 12)} ${L("l'any", 'al año')}`)}
      ${kpi(L('Cobrat aquest mes', 'Cobrado este mes'), cb && !cb.error ? eur(cb.mes / 100) : '—', cb && !cb.error ? `${cb.mes_n} ${L('pagaments', 'pagos')} · ${L('30 dies', '30 días')}: ${eur(cb.d30 / 100)}${mode === 'test' ? ` · <b class="warn-t">${L('mode prova', 'modo prueba')}</b>` : ''}` : mode ? L('No s\'ha pogut llegir Stripe', 'No se ha podido leer Stripe') : L('Stripe no connectat', 'Stripe no conectado'))}
      ${kpi(L('Conversió a Premium', 'Conversión a Premium'), part ? Math.round(100 * pay.length / part) + ' %' : '—', L(`${pay.length} de ${part} particulars (sense escola)`, `${pay.length} de ${part} particulares (sin escuela)`))}
      ${kpi(L('Actius (7 dies)', 'Activos (7 días)'), `${act7} <span class="t3" style="font-size:18px;font-weight:600">/ ${n}</span>`, `${L('avui', 'hoy')} ${act0} · ${L('30 dies', '30 días')} ${act30}`)}
    </div>
    <div class="grid12">
      <section class="c7"><div class="sec-h"><h2>${L('Altes dels últims 30 dies', 'Altas de los últimos 30 días')}</h2><span class="r t3">${nous30} ${L('en total', 'en total')}</span></div><div class="card pad">
        <div class="bars30">${perDay.map(x => `<i title="${fdate(x.d)}: ${x.t}${x.t ? ` (${x.p} Premium · ${x.e} ${L('escola', 'escuela')} · ${x.f} ${L('gratuïts', 'gratuitos')})` : ''}" class="${x.d === TODAY ? 'today' : ''}">${x.e ? `<b class="e" style="height:${x.e / mx * 100}%"></b>` : ''}${x.f ? `<b class="f" style="height:${x.f / mx * 100}%"></b>` : ''}${x.p ? `<b class="p" style="height:${x.p / mx * 100}%"></b>` : ''}</i>`).join('')}</div>
        <div class="bars30-x"><span>${fdate(days[0])}</span><span>${fdate(days[15])}</span><span>${L('avui', 'hoy')}</span></div>
        <div class="leg"><span><i class="p"></i>Premium</span><span><i class="f"></i>${L('Gratuït', 'Gratuito')}</span><span><i class="e"></i>${L('Escola', 'Escuela')}</span></div></div></section>
      <section class="c5"><div class="sec-h"><h2>${L('Plans', 'Planes')}</h2></div><div class="card pad">
        <div class="pdist">${segs.map(x => `<i class="${x.cl}" style="width:${x.v / Math.max(1, n) * 100}%" title="${tx(CAT[x.k])}: ${x.v}"></i>`).join('')}</div>
        <ul class="plist">${[['pagament', 'gold'], ['manual', 'purple'], ['free', 'none'], ['escola', 'blue']].map(([k, cl]) => `<li onclick="UF.f='${k}';UF.n=100;vUsuaris()"><i class="${cl}"></i>${tx(CAT[k])}<b class="num">${c(k)}</b><span class="t3 num">${n ? Math.round(100 * c(k) / n) : 0} %</span></li>`).join('')}
          <li onclick="UF.f='baixa';UF.n=100;vUsuaris()"><i class="crit"></i>${L('De baixa', 'De baja')}<b class="num">${UD.users.length - n}</b><span></span></li>
          ${UD.families ? `<li onclick="UF.f='familia';UF.n=100;vUsuaris()"><i class="fam"></i>${L('Amb la família a la zona de famílies', 'Con la familia en la zona de familias')}<b class="num">${A.filter(u => u.fam).length}</b><span class="t3 num" title="${L('famílies registrades', 'familias registradas')}">${UD.families.n} ${L('fam.', 'fam.')}</span></li>` : ''}</ul></div>
        ${warn.length ? `<div class="sec-h" style="margin-top:16px"><h2>${L('Cal mirar', 'A revisar')}</h2></div><div class="card"><ul class="alist">${warn.map(([u, sev, t]) => `<li onclick="uOpen(${js(u.code)})"><div class="who"><b>${esc(u.name)}</b><div class="why"><span><i class="dot ${sev}"></i>${esc(t)}</span></div></div>${ico('chevron-right', 't3')}</li>`).join('')}</ul></div>` : ''}
      </section>
    </div>
    <div class="sec-h" style="margin-top:20px"><h2>${L('Tots els usuaris', 'Todos los usuarios')}</h2><span class="r t3">${R.length} ${L('resultats', 'resultados')}</span></div>
    <div class="toolbar"><div class="search">${ico('search')}<input id="uq" placeholder="${L('Nom, usuari, codi, grup o centre', 'Nombre, usuario, código, grupo o centro')}" value="${esc(UF.q)}" oninput="UF.q=this.value;UF.n=100;clearTimeout(window._uqt);window._uqt=setTimeout(uTable,120)"></div>
      <span class="seg">${UFILT().map(([k, t]) => `<button class="${UF.f === k ? 'on' : ''}" onclick="UF.f='${k}';UF.n=100;vUsuaris()">${t}<b>${uCount(k)}</b></button>`).join('')}</span>
      <select style="width:auto" aria-label="${L('Ordena', 'Ordena')}" onchange="UF.o=this.value;uTable()">${[['alta', L('Alta més recent', 'Alta más reciente')], ['act', L('Activitat més recent', 'Actividad más reciente')], ['xp', L('Més XP', 'Más XP')], ['nom', L('Nom', 'Nombre')]].map(([k, t]) => `<option value="${k}" ${UF.o === k ? 'selected' : ''}>${t}</option>`).join('')}</select></div>
    <div id="usel"></div><div id="utbl"></div>`,
    { switcher: false, fluid: true, acts: `<button class="btn" onclick="UD=null;vUsuaris()" title="${L('Actualitza', 'Actualizar')}">${ico('refresh-cw')}</button><button class="btn" onclick="uSelTests()" title="${L('Marca els comptes de prova per esborrar-los', 'Marca las cuentas de prueba para borrarlas')}">${ico('trash-2')}${L('Proves', 'Pruebas')}</button><button class="btn" onclick="uCsv()">${ico('download')}CSV</button>${mode ? `<a class="btn" href="${sLink}" target="_blank" rel="noopener">${ico('external-link')}Stripe</a>` : ''}` });
  uTable(); uSelBar();
}
function uTable() {
  const R = uList(), shown = R.slice(0, UF.n), el = $('#utbl'); if (!el) return;
  const sLink = UD.stripe && UD.stripe.mode === 'live' ? 'https://dashboard.stripe.com' : 'https://dashboard.stripe.com/test';
  el.innerHTML = !R.length ? `<div class="card">${emptyState('users', L('Cap usuari amb aquest filtre', 'Ningún usuario con este filtro'), L('Canvia la cerca o el filtre.', 'Cambia la búsqueda o el filtro.'))}</div>` : `<div class="tw us"><table><thead><tr><th>${L('Usuari', 'Usuario')}</th><th>${L('Pla', 'Plan')}</th><th>${L('Estat', 'Estado')}</th><th>${L('Alta', 'Alta')}</th><th>${L('Última activitat', 'Última actividad')}</th><th class="r">${L('Curs', 'Curso')}</th><th class="r">${L('Lliçons', 'Lecciones')}</th><th class="r">XP</th><th></th></tr></thead><tbody>
    ${shown.map(u => `<tr onclick="if(!event.target.closest('a,label'))uOpen(${js(u.code)})"><td class="c-n"><div class="nm"><label class="usel" title="${L('Selecciona', 'Selecciona')}"><input type="checkbox" ${USEL.has(u.code) ? 'checked' : ''} onchange="uSel(${js(u.code)},this.checked)"></label><div><b>${esc(u.name)}${u.variant === 'pro' || u.variant === 'ment' || u.variant === 'tech' ? ` <span class="varb ${u.variant}">${u.variant.toUpperCase()}</span>` : ''}${u.fam ? ` <span class="famb" title="${L('Té la família vinculada a la zona de famílies', 'Tiene la familia vinculada en la zona de familias')}">👪</span>` : ''}</b><small class="mono">${esc(u.username || u.code)}</small></div></div></td><td class="c-p">${uPla(u)}</td><td class="c-e" data-l="${L('Estat', 'Estado')}">${uEstat(u)}</td>
      <td class="c-a" data-l="${L('Alta', 'Alta')}">${fdate(u.alta)}${u.alta.slice(0, 4) !== TODAY.slice(0, 4) ? ' ' + u.alta.slice(0, 4) : ''}</td><td class="c-u" data-l="${L('Última activitat', 'Última actividad')}">${u.last_day ? ago(u.last_day) : `<span class="t3">${L('mai', 'nunca')}</span>`}</td>
      <td class="r num">${u.course != null ? (u.course | 0) + 1 : '—'}</td><td class="r num">${u.lessons || 0}</td><td class="r num">${(u.xp || 0).toLocaleString(LANG)}</td>
      <td class="r">${u.stripe_customer ? `<a class="ib" href="${sLink}/customers/${encodeURIComponent(u.stripe_customer)}" target="_blank" rel="noopener" title="${L('Obre a Stripe', 'Abrir en Stripe')}">${ico('external-link')}</a>` : ''}</td></tr>`).join('')}</tbody></table></div>
    ${R.length > UF.n ? `<div style="text-align:center;margin-top:12px"><button class="btn" onclick="UF.n+=200;uTable()">${L(`Mostra'n més (${R.length - UF.n})`, `Mostrar más (${R.length - UF.n})`)}</button></div>` : ''}`;
}
function uOpen(code) {
  if (ROWS.some(r => r.code === code)) { G = ''; location.hash = '#/alumnes/' + encodeURIComponent(code); return; }
  // compte de baixa: es pot reactivar o esborrar del tot
  const u = UD && UD.users.find(x => x.code === code); if (!u) return;
  modal(`<h3>${esc(u.name)}</h3><p>${L(`Compte de baixa · alta el ${fdate(u.alta)} · ${u.lessons || 0} lliçons.`, `Cuenta de baja · alta el ${fdate(u.alta)} · ${u.lessons || 0} lecciones.`)}</p>
    <div class="acts"><button class="btn danger" onclick="closeModal();uErase(${js(code)})">${ico('trash-2')}${L('Esborra les dades', 'Borrar los datos')}</button><button class="btn primary" onclick="closeModal();USEL=new Set([${js(code)}]);uBulk('on')">${ico('rotate-ccw')}${L('Reactiva', 'Reactivar')}</button></div>`);
}
// esborrar de veritat, amb confirmació: no es pot desfer
async function uErase(code) {
  const u = (UD && UD.users.find(x => x.code === code)) || ROWS.find(x => x.code === code); if (!u) return;
  if (!await confirmBox(L(`Esborrar totes les dades de ${u.name}?`, `¿Borrar todos los datos de ${u.name}?`), L("S'esborren el compte i tot el progrés, i se'n treu el nom de les batalles i dels intercanvis. No es pot desfer. Feu-ho quan ho demani la família o el centre.", 'Se borran la cuenta y todo el progreso, y se quita su nombre de las batallas e intercambios. No se puede deshacer. Hacedlo cuando lo pida la familia o el centro.'), L('Esborra-ho tot', 'Borrarlo todo'), true, L('No', 'No'))) return;
  const j = await act('esborra', { code });
  if (j.error === 'subscripció') return toast(L('Té una subscripció de Stripe activa: cancel·leu-la primer.', 'Tiene una suscripción de Stripe activa: cancelad antes la suscripción.'));
  if (!j.ok) return toast(L("No s'ha pogut esborrar.", 'No se ha podido borrar.'));
  closeDrawer(true); toast(L('Dades esborrades.', 'Datos borrados.')); UD = null; await reload();
}
function uInfo(code) {
  const u = UD && UD.users && UD.users.find(x => x.code === code); if (!u || !(u.cat === 'pagament' || u.cat === 'manual' || u.caducat)) return '';
  const sLink = UD.stripe && UD.stripe.mode === 'live' ? 'https://dashboard.stripe.com' : 'https://dashboard.stripe.com/test';
  return `<div class="uinfo">${uPla(u)} <span>${uEstat(u)}${u.pla_des ? ` · ${L('Premium des del', 'Premium desde el')} ${fdate(u.pla_des)}` : ''}</span>${u.stripe_customer ? ` <a href="${sLink}/customers/${encodeURIComponent(u.stripe_customer)}" target="_blank" rel="noopener">${L('Obre a Stripe', 'Abrir en Stripe')} ${ico('external-link')}</a>` : ''}${u.cat === 'pagament' ? `<small>${L('Paga amb Stripe: canviar el pla aquí no atura el cobrament; cal cancel·lar la subscripció.', 'Paga con Stripe: cambiar el plan aquí no detiene el cobro; hay que cancelar la suscripción.')}</small>
    <button class="btn sm ${u.pla_cancel ? '' : 'danger'}" style="justify-self:start" onclick="uSub(${js(u.code)},${u.pla_cancel ? 'true' : 'false'})">${u.pla_cancel ? L('Reactiva la subscripció', 'Reactivar la suscripción') : L('Cancel·la la subscripció', 'Cancelar la suscripción')}</button>` : ''}</div>`;
}
async function uSub(code, resume) {
  const u = UD.users.find(x => x.code === code); if (!u) return;
  if (!resume && !await confirmBox(L(`Cancel·lar la subscripció de ${u.name}?`, `¿Cancelar la suscripción de ${u.name}?`), L(`No es cobrarà cap més quota. Té Premium fins al ${fdate(u.renova)} i després passa al pla gratuït.`, `No se cobrará ninguna cuota más. Tiene Premium hasta el ${fdate(u.renova)} y después pasa al plan gratuito.`), L('Cancel·la la subscripció', 'Cancelar la suscripción'), true, L('No, mantén-la', 'No, mantenla'))) return;
  const j = await act(resume ? 'sub_resume' : 'sub_cancel', { code });
  if (!j.ok) return toast(L("No s'ha pogut fer a Stripe. Torna-ho a provar.", 'No se ha podido hacer en Stripe. Vuelve a intentarlo.'));
  toast(resume ? L('Subscripció reactivada.', 'Suscripción reactivada.') : L('Subscripció cancel·lada al final del període.', 'Suscripción cancelada al final del periodo.'));
  UD = null; await loadUsuaris(); reload();
}
function uCsv() {
  const q = csvQ;
  const head = ['codi', 'usuari', 'nom', 'app', 'pla', 'periode', 'estat_stripe', 'cancel·la', 'premium_des_de', 'premium_fins', 'alta', 'ultima_activitat', 'curs', 'llicons', 'xp', 'grup', 'centre', 'familia'];
  const rows = uList().map(u => [u.code, u.username, u.name, APPN[u.variant] || 'Numi Mates', tx(CAT[u.cat]), u.pla_periode, u.stripe_status, u.pla_cancel ? 'sí' : '', u.pla_des ? String(u.pla_des).slice(0, 10) : '', u.renova || (u.pla_fins ? String(u.pla_fins).slice(0, 10) : ''), u.alta, u.last_day || '', u.course != null ? (u.course | 0) + 1 : '', u.lessons || 0, u.xp || 0, u.grup, u.centre, u.fam ? 'sí' : ''].map(q).join(';'));
  const blob = new Blob(['﻿' + [head.join(';'), ...rows].join('\n')], { type: 'text/csv;charset=utf-8' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `numi-usuaris-${TODAY}.csv`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
function vCentres() {
  const C = D.centres || [];
  shell('centres', L('Centres', 'Centros'), C.length ? `<div class="tw"><table><thead><tr><th>${L('Centre', 'Centro')}</th><th>${L('Pla', 'Plan')}</th><th>${L('Places', 'Plazas')}</th><th class="r">${L('Docents', 'Docentes')}</th><th class="r">${L('Grups', 'Grupos')}</th><th>${L('Vigència', 'Vigencia')}</th><th>${L('Notes', 'Notas')}</th></tr></thead><tbody>
    ${C.map(c => { const used = c.alumnes || 0, over = c.places && used > c.places, fi = c.fi ? daysAgo(c.fi) : null; return `<tr onclick="centreModal(${c.id})"><td><div class="nm"><div><b>${esc(c.nom)}</b><small>${tx(TIP_C[c.tipus] || c.tipus)}</small></div></div></td><td>${tx(PLA_C[c.pla] || c.pla)}</td>
      <td><span class="num">${used}${c.places ? ' / ' + c.places : ''}</span>${c.places ? ` <span class="sbar" style="display:inline-flex;width:60px;height:6px;vertical-align:middle"><i class="${over ? 'crit' : 'good'}" style="width:${Math.min(100, used / c.places * 100)}%"></i></span>` : ''}${over ? ` <span class="down" style="font-size:12px">${L('Supera les places', 'Supera las plazas')}</span>` : ''}</td>
      <td class="r num">${(D.docents || []).filter(d => d.centre_id === c.id).length}</td><td class="r num">${GRUPS.filter(g => g.centre_id === c.id).length}</td>
      <td>${c.inici ? fdate(c.inici) : '—'} → ${c.fi ? fdate(c.fi) : '—'}${fi != null && fi >= -30 && fi <= 0 ? ` <span style="color:var(--warn);font-size:12px">${L(`Caduca d'aquí a ${-fi} dies`, `Caduca en ${-fi} días`)}</span>` : ''}</td><td style="max-width:240px;overflow:hidden;text-overflow:ellipsis">${esc(c.notes || '')}</td></tr>`; }).join('')}</tbody></table></div>`
    : `<div class="card">${emptyState('building-2', L('Encara no hi ha centres', 'Aún no hay centros'), L('Crea el primer centre per donar d\'alta docents i grups.', 'Crea el primer centro para dar de alta docentes y grupos.'))}</div>`,
    { acts: `<button class="btn primary" onclick="centreModal()">${ico('plus')}${L('Nou centre', 'Nuevo centro')}</button>`, switcher: false });
}
function centreModal(id, pre = {}) {
  const c = (D.centres || []).find(x => x.id === id) || pre, d = v => v ? String(v).slice(0, 10) : '';
  modal(`<h3>${id ? L('Edita el centre', 'Editar el centro') : L('Nou centre', 'Nuevo centro')}</h3>
    <label class="field"><span>${L('Nom del centre', 'Nombre del centro')}</span><input id="c_nom" value="${esc(c.nom || '')}"></label>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px"><label class="field"><span>${L('Tipus', 'Tipo')}</span><select id="c_tip">${Object.entries(TIP_C).map(([k, t]) => `<option value="${k}" ${c.tipus === k ? 'selected' : ''}>${tx(t)}</option>`).join('')}</select></label>
      <label class="field"><span>${L('Pla', 'Plan')}</span><select id="c_pla">${Object.entries(PLA_C).map(([k, t]) => `<option value="${k}" ${c.pla === k ? 'selected' : ''}>${tx(t)}</option>`).join('')}</select></label>
      <label class="field"><span>${L('Places', 'Plazas')}</span><input id="c_pl" type="number" min="0" value="${c.places ?? ''}"></label><span></span>
      <label class="field"><span>${L('Inici', 'Inicio')}</span><input id="c_in" type="date" value="${d(c.inici)}"></label><label class="field"><span>${L('Fi', 'Fin')}</span><input id="c_fi" type="date" value="${d(c.fi)}"></label></div>
    <label class="field"><span>${L('Notes', 'Notas')}</span><textarea id="c_no">${esc(c.notes || '')}</textarea></label><div class="err-msg" id="c_err"></div>
    <div class="acts"><button class="btn" onclick="closeModal()">${L('Cancel·la', 'Cancelar')}</button><button class="btn primary" onclick="centreSave(${id || 0})">${L('Desa', 'Guardar')}</button></div>`, 'w480');
}
async function centreSave(id) { const j = await act('centre_save', { id: id || undefined, nom: $('#c_nom').value, tipus: $('#c_tip').value, pla: $('#c_pla').value, places: $('#c_pl').value, inici: $('#c_in').value, fi: $('#c_fi').value, notes: $('#c_no').value }); if (!j.ok) return $('#c_err').textContent = L('Posa el nom del centre.', 'Pon el nombre del centro.'); closeModal(); toast(L('Centre desat.', 'Centro guardado.')); reload(); }
function vDocents() {
  const T = D.docents || [];
  shell('docents', L('Docents', 'Docentes'), T.length ? `<div class="tw"><table><thead><tr><th>${L('Nom', 'Nombre')}</th><th>${L('Usuari', 'Usuario')}</th><th>${L('Correu', 'Correo')}</th><th>${L('Centre', 'Centro')}</th><th>${L('Rol', 'Rol')}</th><th>${L('Contrasenya', 'Contraseña')}</th><th>${L('Últim accés', 'Último acceso')}</th><th>${L('Estat', 'Estado')}</th><th></th></tr></thead><tbody>
    ${T.map(d => `<tr onclick="if(!event.target.closest('.rowmenu'))docentModal(${d.id})"><td><b style="font-weight:600">${esc(d.nom)}</b></td><td class="mono" style="font-size:12.5px">${esc(d.usuari || '—')}</td><td>${esc(d.email)}</td><td>${esc(((D.centres || []).find(c => c.id === d.centre_id) || {}).nom || '—')}</td><td>${d.rol === 'admin_centre' ? L('Coordinació', 'Coordinación') : L('Docent', 'Docente')}</td><td class="rowmenu">${d.tmp ? `<button class="btn sm" onclick="docVeure(${d.id})">${ico('eye')}${L('Mostra', 'Mostrar')}</button>` : `<button class="btn sm ghost" title="${esc(L('Ja té una contrasenya pròpia. Pots generar-ne una de nova.', 'Ya tiene una contraseña propia. Puedes generar una nueva.'))}" onclick="docPass(${d.id})">${ico('key-round')}${L('Nova', 'Nueva')}</button>`}</td><td class="${d.last_login ? '' : 't3'}">${d.last_login ? ago(d.last_login) : L('Mai', 'Nunca')}</td><td><span style="display:inline-flex;gap:6px;align-items:center"><i class="dot ${d.actiu ? 'good' : ''}"></i>${d.actiu ? L('Actiu', 'Activo') : L('Inactiu', 'Inactivo')}</span></td>
      <td class="r"><button class="ib sm rowmenu" onclick="docMenu(event,${d.id})">${ico('ellipsis')}</button></td></tr>`).join('')}</tbody></table></div>`
    : `<div class="card">${emptyState('graduation-cap', L('Encara no hi ha docents', 'Aún no hay docentes'), (D.centres || []).length ? L('Dona d\'alta el primer docent.', 'Da de alta al primer docente.') : L('Primer crea un centre.', 'Primero crea un centro.'))}</div>`,
    { acts: (D.centres || []).length ? `<button class="btn primary" onclick="docentModal()">${ico('plus')}${L('Nou docent', 'Nuevo docente')}</button>` : '', switcher: false });
}
function docMenu(e, id) { e.stopPropagation(); closePops(); const d = D.docents.find(x => x.id === id); e.currentTarget.parentElement.style.position = 'relative'; e.currentTarget.insertAdjacentHTML('afterend', `<div class="pop right" style="top:40px">${d.tmp ? `<button onclick="docVeure(${id})">${ico('eye')}${L('Mostra la contrasenya', 'Mostrar la contraseña')}</button>` : ''}<button onclick="docPass(${id})">${ico('key-round')}${L('Genera una contrasenya nova', 'Generar una contraseña nueva')}</button><button onclick="docentModal(${id})">${ico('pencil')}${L('Edita', 'Editar')}</button><hr><button class="danger" onclick="docActiu(${id},${!d.actiu})">${ico(d.actiu ? 'lock' : 'lock-open')}${d.actiu ? L('Desactiva', 'Desactivar') : L('Activa', 'Activar')}</button></div>`); }
// contrasenya provisional: es pot tornar a veure fins que el docent la canvia per una de pròpia
async function docVeure(id) {
  closePops(); const d = D.docents.find(x => x.id === id), j = await act('docent_veure', { id });
  if (!j.ok) { toast(L("Ja l'ha canviada per una de pròpia: si cal, genera'n una de nova.", 'Ya la ha cambiado por una propia: si hace falta, genera una nueva.')); return reload(); }
  creds(L(`Accés de ${d.nom}`, `Acceso de ${d.nom}`), d.email, d.usuari, j.password, true);
}
function docentModal(id) {
  closePops(); const d = (D.docents || []).find(x => x.id === id) || {};
  modal(`<h3>${id ? L('Edita el docent', 'Editar el docente') : L('Nou docent', 'Nuevo docente')}</h3>
    <label class="field"><span>${L('Nom i cognoms', 'Nombre y apellidos')}</span><input id="d_nom" value="${esc(d.nom || '')}"></label>
    <label class="field"><span>${L('Correu', 'Correo')}</span><input id="d_em" type="email" value="${esc(d.email || '')}"></label>
    <label class="field"><span>${L("Nom d'usuari", 'Nombre de usuario')}</span><input id="d_us" value="${esc(d.usuari || '')}" autocapitalize="off" placeholder="${L('Si el deixes buit: la part del correu abans de @', 'Si lo dejas vacío: la parte del correo antes de @')}"><small>${L('Podrà entrar amb el correu o amb aquest usuari.', 'Podrá entrar con el correo o con este usuario.')}</small></label>
    <label class="field"><span>${L('Centre', 'Centro')}</span><select id="d_ce">${(D.centres || []).map(c => `<option value="${c.id}" ${d.centre_id === c.id ? 'selected' : ''}>${esc(c.nom)}</option>`).join('')}</select></label>
    <label class="field"><span>${L('Rol', 'Rol')}</span><select id="d_rol"><option value="docent">${L('Docent (veu els seus grups)', 'Docente (ve sus grupos)')}</option><option value="admin_centre" ${d.rol === 'admin_centre' ? 'selected' : ''}>${L('Coordinació (veu tot el centre)', 'Coordinación (ve todo el centro)')}</option></select></label>
    <div class="err-msg" id="d_err"></div><div class="acts"><button class="btn" onclick="closeModal()">${L('Cancel·la', 'Cancelar')}</button><button class="btn primary" onclick="docentSave(${id || 0})">${id ? L('Desa', 'Guardar') : L("Dona d'alta", 'Dar de alta')}</button></div>`, 'w480');
  $('#d_nom').focus();
}
async function docentSave(id) {
  const d = (D.docents || []).find(x => x.id === id);
  const j = await act('docent_save', { id: id || undefined, nom: $('#d_nom').value, email: $('#d_em').value, usuari: $('#d_us').value, centre_id: $('#d_ce').value, rol: $('#d_rol').value, actiu: d ? d.actiu : true });
  if (!j.ok) return $('#d_err').textContent = j.error === 'ja existeix' ? L('Ja hi ha un docent amb aquest correu.', 'Ya hay un docente con ese correo.') : j.error === 'usuari ocupat' ? L("Aquest nom d'usuari ja existeix.", 'Ese nombre de usuario ya existe.') : L('Revisa el nom, el correu i el centre.', 'Revisa el nombre, el correo y el centro.');
  if (id) { closeModal(); toast(L('Docent desat.', 'Docente guardado.')); return reload(); }
  creds(L("Docent donat d'alta", 'Docente dado de alta'), $('#d_em').value, j.usuari, j.password); reload();
}
function creds(title, email, usuari, pw, again) {
  const txt = `${L('Panell docent', 'Panel docente')}: https://profe.numimates.com\n${L('Correu', 'Correo')}: ${email}${usuari ? `\n${L('Usuari', 'Usuario')}: ${usuari}` : ''}\n${L('Contrasenya provisional', 'Contraseña provisional')}: ${pw}`;
  modal(`<h3>${title}</h3><p>${again ? L('És la contrasenya provisional: encara no l\'ha canviada.', 'Es la contraseña provisional: aún no la ha cambiado.') : L('Comparteix aquestes dades.', 'Comparte estos datos.')} ${L('La podràs tornar a veure aquí fins que el docent la canviï per una de pròpia.', 'La podrás volver a ver aquí hasta que el docente la cambie por una propia.')}</p><div class="creds">${esc(txt)}</div>
    <div class="acts"><button class="btn" onclick="copyTxt(${js(txt)},L('Copiat','Copiado'))">${ico('copy')}${L("Copia-ho tot", 'Copiarlo todo')}</button><button class="btn primary" onclick="closeModal()">${L('Fet', 'Hecho')}</button></div>`, 'w480');
}
async function docPass(id) { closePops(); const d = D.docents.find(x => x.id === id); if (!await confirmBox(L(`Generar una contrasenya nova per a ${d.nom}?`, `¿Generar una contraseña nueva para ${d.nom}?`), L("L'actual deixarà de funcionar.", 'La actual dejará de funcionar.'), L('Genera-la', 'Generarla'), false)) return; const j = await act('docent_pass', { id }); if (j.ok) creds(L('Contrasenya nova', 'Contraseña nueva'), d.email, d.usuari, j.password); }
async function docActiu(id, v) { closePops(); const d = D.docents.find(x => x.id === id); await act('docent_save', { id, nom: d.nom, email: d.email, usuari: d.usuari, centre_id: d.centre_id, rol: d.rol, actiu: v }); toast(v ? L('Docent activat.', 'Docente activado.') : L('Docent desactivat.', 'Docente desactivado.')); reload(); }
function vTotsGrups() {
  const by = {}; GRUPS.forEach(g => (by[g.centre] ||= []).push(g));
  shell('totsgrups', L('Tots els grups', 'Todos los grupos'), Object.keys(by).length ? Object.entries(by).map(([c, gs]) => `<section><div class="sec-h"><h2>${esc(c)}</h2><small>${gs.length} ${L('grups', 'grupos')}</small></div><div class="gcards">${gs.map(grupCard).join('')}</div></section>`).join('')
    : `<div class="card">${emptyState('layout-grid', L('Encara no hi ha grups', 'Aún no hay grupos'), '')}</div>`, { acts: `<button class="btn primary" onclick="grupModal()">${ico('plus')}${L('Nou grup', 'Nuevo grupo')}</button>`, switcher: false });
}
function vSol() {
  const C = D.contacts || [], seen = +store.get('numi-profe-sol', 0);
  store.set('numi-profe-sol', Date.now());
  shell('sollicituds', L('Sol·licituds', 'Solicitudes'), C.length ? `<div class="tw"><table><thead><tr><th>${L('Data', 'Fecha')}</th><th>${L('Nom', 'Nombre')}</th><th>${L('Centre', 'Centro')}</th><th>${L('Correu', 'Correo')}</th><th>${L('Cursos / missatge', 'Cursos / mensaje')}</th><th>${L('Idioma', 'Idioma')}</th><th></th></tr></thead><tbody>
    ${C.map((c, i) => `<tr><td>${new Date(c.created_at).getTime() > seen ? '<i class="dot gold" title="Nova"></i> ' : ''}${fdate(c.created_at)}</td><td><b style="font-weight:600">${esc(c.nom)}</b>${c.carrec ? `<br><small class="t3">${esc(c.carrec)}</small>` : ''}</td><td>${c.producte === 'tech' ? '<span class="chip" style="background:#E6ECFF;color:#1B2B6B">Numi Tech</span> ' : ''}${esc(c.centre)}${c.poblacio ? `<br><small class="t3">${esc(c.poblacio)}${c.alumnes ? ' · ' + esc(c.alumnes) + ' ' + L('alumnes', 'alumnos') : ''}</small>` : ''}</td><td>${esc(c.mail)}${c.tel ? `<br><small class="t3">${esc(c.tel)}</small>` : ''}</td><td style="white-space:normal;max-width:340px">${esc(c.cursos || '')}${c.missatge ? `<br><small class="t3">${esc(c.missatge)}</small>` : ''}${!c.cursos && !c.missatge ? '—' : ''}</td><td>${c.lang === 'es' ? 'ES' : 'CA'}</td><td class="r" style="position:relative"><button class="ib sm" onclick="solMenu(event,${i})">${ico('ellipsis')}</button></td></tr>`).join('')}</tbody></table></div>`
    : `<div class="card">${emptyState('inbox', L('Cap sol·licitud', 'Ninguna solicitud'), L('Encara no ha arribat cap sol·licitud des de numimates.com.', 'Aún no ha llegado ninguna solicitud desde numimates.com.'))}</div>`, { switcher: false });
}
function solMenu(e, i) { e.stopPropagation(); closePops(); const c = D.contacts[i], subj = encodeURIComponent(`${c.producte === 'tech' ? 'Numi Tech' : 'Numi Mates'} · ${LANG === 'es' ? 'Demostración para' : 'Demostració per a'} ${c.centre}`); e.currentTarget.insertAdjacentHTML('afterend', `<div class="pop right" style="top:40px"><a href="mailto:${esc(c.mail)}?subject=${subj}">${ico('mail')}${L('Respon per correu', 'Responder por correo')}</a><button onclick="closePops();centreModal(0,{nom:${js(c.centre)},pla:'pilot'})">${ico('building-2')}${L('Crea el centre', 'Crear el centro')}</button><button onclick="copyTxt(${js(c.mail)},L('Correu copiat','Correo copiado'))">${ico('copy')}${L('Copia el correu', 'Copiar el correo')}</button></div>`); }
function vActivitat(tab = 'batalles') {
  const B = D.battles || [], T = D.trades || [], ST = { open: 'Esperant oferta|Esperando oferta', offered: 'Oferta pendent|Oferta pendiente', done: 'Fet|Hecho', reject: 'Rebutjat|Rechazado', cancel: 'Cancel·lat|Cancelado', expired: 'Caducat|Caducado' };
  const secs = ms => (ms / 1000).toFixed(1).replace('.', ',') + ' s';
  const body = tab === 'batalles'
    ? (B.length ? `<div class="tw"><table><thead><tr><th>${L('Codi', 'Código')}</th><th>${L('Tipus', 'Tipo')}</th><th>${L('Nivell', 'Nivel')}</th><th>${L('Creada', 'Creada')}</th><th>${L('Classificació', 'Clasificación')}</th></tr></thead><tbody>${B.map(b => `<tr style="cursor:default"><td class="mono">${esc(b.code)}</td><td>${b.kind === 'duel' ? 'Duel' : L('Grup', 'Grupo')}</td><td>${curs(b.course)}</td><td>${fdate(b.created_at)}</td><td style="white-space:normal">${(b.players || []).map((p, i) => `${i + 1}. ${esc(p.name)} ${p.finished ? `${p.correct}/10 · ${secs(p.ms)}` : `<span class="t3">${L('en joc', 'en juego')}</span>`}`).join(' &nbsp; ')}</td></tr>`).join('')}</tbody></table></div>` : `<div class="card">${emptyState('swords', L("Encara no s'ha jugat cap batalla", 'Aún no se ha jugado ninguna batalla'), '')}</div>`)
    : (T.length ? `<div class="tw"><table><thead><tr><th>${L('Codi', 'Código')}</th><th>${L('Ofereix', 'Ofrece')}</th><th>${L('A canvi', 'A cambio')}</th><th>${L('Estat', 'Estado')}</th><th>${L('Data', 'Fecha')}</th></tr></thead><tbody>${T.map(t => `<tr style="cursor:default"><td class="mono">${esc(t.code)}</td><td>${esc(t.a_name)} · ${esc(t.a_card)}</td><td>${t.b_name ? esc(t.b_name) + ' · ' + esc(t.b_card) : '—'}</td><td>${tx(ST[t.status] || t.status)}</td><td>${fdate(t.created_at)}</td></tr>`).join('')}</tbody></table></div>` : `<div class="card">${emptyState('repeat', L('Encara no hi ha cap intercanvi', 'Aún no hay ningún intercambio'), '')}</div>`);
  shell('activitat', L('Activitat', 'Actividad'), `<nav class="tabs"><a href="#/activitat/batalles" class="${tab === 'batalles' ? 'on' : ''}">${L('Batalles', 'Batallas')}</a><a href="#/activitat/intercanvis" class="${tab === 'intercanvis' ? 'on' : ''}">${L('Intercanvis', 'Intercambios')}</a><span class="t3" style="margin-left:auto;align-self:center;font-size:12.5px">${L('Últims 30 dies', 'Últimos 30 días')}</span></nav>${body}`, { switcher: false, fluid: true });
}

/* ---------- peces comunes ---------- */
function modal(html, cls = '') { closeModal(); document.body.insertAdjacentHTML('beforeend', `<div class="modal-s" onclick="if(event.target===this)closeModal()"><div class="modal ${cls}" role="dialog">${html}</div></div>`); }
function closeModal() { $$('.modal-s').forEach(m => m.remove()); }
function confirmBox(title, text, okTxt, danger = true, noTxt = '') {
  return new Promise(res => {
    modal(`<h3>${esc(title)}</h3><p>${esc(text)}</p><div class="acts"><button class="btn" id="cb0">${noTxt ? esc(noTxt) : L('Cancel·la', 'Cancelar')}</button><button class="btn ${danger ? 'danger solid' : 'primary'}" id="cb1">${esc(okTxt)}</button></div>`);
    $('#cb0').onclick = () => { closeModal(); res(false); }; $('#cb1').onclick = () => { closeModal(); res(true); }; $('#cb1').focus();
  });
}
function toast(msg) {
  let t = $('.toasts'); if (!t) { t = document.createElement('div'); t.className = 'toasts'; document.body.appendChild(t); }
  const e = document.createElement('div'); e.className = 'toast'; e.setAttribute('role', 'status'); e.innerHTML = ico('check') + `<span>${esc(msg)}</span>`; t.appendChild(e); setTimeout(() => e.remove(), 4000);
}
function copyTxt(t, msg) { closePops(); (navigator.clipboard?.writeText(t) || Promise.reject()).then(() => toast(msg || L('Copiat', 'Copiado')), () => { const a = document.createElement('textarea'); a.value = t; document.body.appendChild(a); a.select(); try { document.execCommand('copy'); toast(msg || L('Copiat', 'Copiado')); } catch (e) { } a.remove(); }); }
function banner(msg) { root.innerHTML = `<div class="content"><div class="banner">${ico('circle-alert')}<span>${esc(msg)}</span><button class="btn sm" style="margin-left:auto" onclick="load()">${L('Torna-ho a provar', 'Vuelve a intentarlo')}</button></div></div>`; }

document.documentElement.lang = LANG;
AUTH() ? load() : login();
