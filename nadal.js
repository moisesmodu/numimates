/* ---------- Capa de Nadal (desembre 2026 · s'apaga sola el 7 de gener de 2027) ----------
   Una garlanda de llumetes a dalt de tot i una mica de neu als menús. Res als exercicis, a les sessions de Tech ni a les
   batalles (no ha de distreure), res amb «reduir el moviment» (només la garlanda quieta) i res al panell que no sigui la
   garlanda. No captura cap toc (pointer-events: none). Per treure-la abans d'hora: esborrar aquest fitxer i els <script>. */
(() => {
  const FINS = new Date(2027, 0, 7);   // el 7 de gener a les 00:00 (hora del dispositiu) ja no surt
  if (Date.now() >= FINS.getTime()) return;
  const page = /profe/.test(location.pathname) ? 'panel' : /juga/.test(location.pathname) ? 'juga' : 'app';
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;

  // garlanda: un fil amb bombetes de colors que s'encenen a poc a poc
  const COLS = ['#E8414F', '#FFC93C', '#3CC46A', '#36A9E1', '#FF8A3C', '#B98AE0'];
  const css = document.createElement('style');
  css.textContent = `
  .nd-garl{position:fixed;left:0;right:0;top:env(safe-area-inset-top,0);height:22px;z-index:900;pointer-events:none;overflow:hidden}
  .nd-garl svg{display:block;width:100%;height:22px}
  .nd-garl .w{fill:none;stroke:rgba(40,60,40,.55);stroke-width:1.2}
  .nd-garl .b{transform-box:fill-box;transform-origin:50% 0;animation:ndTw 3.2s ease-in-out infinite}
  .nd-garl .g{opacity:.35;filter:blur(3px)}
  @keyframes ndTw{0%,100%{opacity:1}50%{opacity:.45}}
  .nd-snow{position:fixed;inset:0;z-index:899;pointer-events:none}
  @media (prefers-reduced-motion:reduce){.nd-garl .b{animation:none}}
  @media print{.nd-garl,.nd-snow{display:none}}`;
  document.head.appendChild(css);

  const garl = document.createElement('div'); garl.className = 'nd-garl'; garl.setAttribute('aria-hidden', 'true');
  const draw = () => {
    const W = Math.max(320, innerWidth), step = W < 600 ? 34 : 44, n = Math.ceil(W / step) + 1;
    let wire = `M0 4`, bulbs = '';
    for (let i = 0; i < n; i++) {
      const x0 = i * step, x1 = x0 + step;
      wire += ` Q${x0 + step / 2} 13 ${x1} 4`;
      const x = x0 + step / 2, y = 8.6, c = COLS[i % COLS.length], d = ((i * 0.37) % 3.2).toFixed(2);
      bulbs += `<g><circle class="g" cx="${x}" cy="${y + 6}" r="6" fill="${c}"/><rect x="${x - 1.6}" y="${y - 1}" width="3.2" height="2.6" rx=".6" fill="#5b5b5b"/>
        <ellipse class="b" style="animation-delay:-${d}s" cx="${x}" cy="${y + 6}" rx="3.4" ry="4.6" fill="${c}"/></g>`;
    }
    garl.innerHTML = `<svg viewBox="0 0 ${W} 22" preserveAspectRatio="none"><path class="w" d="${wire}"/>${bulbs}</svg>`;
  };
  const mount = () => { if (!document.body) return setTimeout(mount, 50); document.body.appendChild(garl); draw(); };
  mount(); addEventListener('resize', () => { clearTimeout(draw.t); draw.t = setTimeout(draw, 200); });

  if (page === 'panel' || still) return;

  // neu: pocs flocs, petits i lents; només on no es treballa (menús, inici, perfil, àlbum…)
  const MENU = new Set(['home', 'train', 'album', 'shop', 'badges', 'profile', 'profiles', 'season', 'league', 'battles', 'projectes', 'tport', 'onboard']);
  const calm = () => {
    if (document.hidden) return false;
    if (page === 'juga') return typeof G === 'undefined' || !['play', 'count'].includes(G.screen);
    if (typeof LS !== 'undefined' && LS) return false;                     // lliçó, prova o batalla en marxa
    if (typeof VIEW === 'undefined') return true;
    return MENU.has(VIEW) && !document.querySelector('.modal-bg');
  };
  const cv = document.createElement('canvas'); cv.className = 'nd-snow'; cv.setAttribute('aria-hidden', 'true');
  const ctx = cv.getContext('2d'); let W = 0, H = 0, dpr = 1, flakes = [], on = false, raf = 0, last = 0;
  const size = () => { dpr = Math.min(2, devicePixelRatio || 1); W = innerWidth; H = innerHeight; cv.width = W * dpr; cv.height = H * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const n = Math.round(Math.min(46, Math.max(18, W * H / 26000)));
    while (flakes.length < n) flakes.push(mk(true)); flakes.length = n; };
  const mk = any => ({ x: Math.random() * W, y: any ? Math.random() * H : -8, r: 1.2 + Math.random() * 2.4, v: 18 + Math.random() * 26, s: Math.random() * 6.28, w: .5 + Math.random() });
  const tick = t => {
    const dt = Math.min(.05, (t - last) / 1000 || 0); last = t;
    ctx.clearRect(0, 0, W, H);
    for (const f of flakes) {
      f.y += f.v * dt; f.s += dt * f.w; f.x += Math.sin(f.s) * 12 * dt;
      if (f.y > H + 8) Object.assign(f, mk(false));
      // blanc amb una vora blava clara: es veu sobre fons clars i foscos
      ctx.beginPath(); ctx.arc(f.x, f.y, f.r + .8, 0, 6.29); ctx.fillStyle = 'rgba(120,160,215,.35)'; ctx.fill();
      ctx.beginPath(); ctx.arc(f.x, f.y, f.r, 0, 6.29); ctx.fillStyle = 'rgba(255,255,255,.95)'; ctx.fill();
    }
    raf = requestAnimationFrame(tick);
  };
  const start = () => { if (on) return; on = true; if (!cv.isConnected) document.body.appendChild(cv); cv.style.display = ''; size(); last = performance.now(); raf = requestAnimationFrame(tick); };
  const stop = () => { if (!on) return; on = false; cancelAnimationFrame(raf); cv.style.display = 'none'; };
  addEventListener('resize', () => on && size());
  setInterval(() => (calm() ? start() : stop()), 700);
})();
