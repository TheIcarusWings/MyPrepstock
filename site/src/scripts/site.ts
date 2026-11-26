// Page behaviour. No dependencies; the 3D scene is a separate chunk loaded on first interaction.
type Theme = 'light' | 'dark';

const doc = document.documentElement;
const reduce = matchMedia('(prefers-reduced-motion: reduce)');
const $ = <T extends Element = HTMLElement>(sel: string, root: ParentNode = document) => root.querySelector<T>(sel);
const $$ = <T extends Element = HTMLElement>(sel: string, root: ParentNode = document) => Array.from(root.querySelectorAll<T>(sel));
const cfgEl = document.getElementById('site-cfg');
const cfg = cfgEl ? JSON.parse(cfgEl.textContent || '{}') : null;
const lang: string = (cfg && cfg.lang) || 'en';
// Decimal mark and thousands separator per language (kept in step with seps() in i18n/index.ts).
const SEPS: Record<string, [string, string]> = {
  en: ['.', ','], pt: [',', ' '], es: [',', '.'], fr: [',', '\u202f'], de: [',', '.'],
  it: [',', '.'], pl: [',', '\u00a0'], ru: [',', '\u00a0'], ja: ['.', ','], zh: ['.', ','],
};
const [DEC, GRP] = SEPS[lang] || SEPS.en;
const SP: string = cfg?.sp ?? ' ';
const tpl = (s: string, k: string, v: string) => s.replace(`{${k}}`, v);

/** 1 decimal, rounded down, with the language's decimal mark. */
const f1 = (n: number) => (Math.floor(n * 10 + 1e-9) / 10).toFixed(1).replace('.', DEC);
/** Integer with the language's thousands separator: 32,480 (en) / 32 480 (pt-PT) / 32.480 (de). */
const fi = (n: number) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, GRP);
let rules: Intl.PluralRules | null = null;
try { rules = new Intl.PluralRules(lang === 'zh' ? 'zh-Hans' : lang); } catch {}
/** The word for "N days" (an integer N) in the language's plural form. */
const dayWord = (n: number, o: { days: string; day: string; dayForms?: Record<string, string> }) =>
  (o.dayForms && rules && o.dayForms[rules.select(n)]) || (n === 1 ? o.day : o.days);
const fl = (n: number) => (Number.isInteger(n) ? String(n) : f1(n));

// ---- theme
const themeBtn = $<HTMLButtonElement>('[data-theme-toggle]');
const currentTheme = (): Theme => (doc.dataset.theme === 'dark' ? 'dark' : 'light');
function syncThemeBtn() {
  if (themeBtn) themeBtn.setAttribute('aria-label', currentTheme() === 'dark' ? themeBtn.dataset.toLight! : themeBtn.dataset.toDark!);
}
function setTheme(t: Theme, store: boolean) {
  doc.dataset.theme = t;
  if (store) try { localStorage.setItem('theme', t); } catch {}
  syncThemeBtn();
}
themeBtn?.addEventListener('click', () => setTheme(currentTheme() === 'dark' ? 'light' : 'dark', true));
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', (e) => {
  let stored: string | null = null;
  try { stored = localStorage.getItem('theme'); } catch {}
  if (!stored) setTheme(e.matches ? 'dark' : 'light', false);
});
syncThemeBtn();

// ---- language menu: closes on Escape, on an outside click and when focus leaves it
const langMenu = $<HTMLDetailsElement>('[data-langmenu]');
if (langMenu) {
  const close = (refocus = false) => { if (langMenu.open) { langMenu.open = false; if (refocus) $('summary', langMenu)?.focus(); } };
  addEventListener('keydown', (e) => { if (e.key === 'Escape') close(true); });
  addEventListener('click', (e) => { if (!langMenu.contains(e.target as Node)) close(); });
  langMenu.addEventListener('focusout', (e) => { if (!langMenu.contains((e as FocusEvent).relatedTarget as Node | null) && (e as FocusEvent).relatedTarget) close(); });
}

// ---- header hairline
const header = $('[data-header]');
if (header) {
  const onScroll = () => header.classList.toggle('scrolled', scrollY > 8);
  addEventListener('scroll', onScroll, { passive: true });
  onScroll();
}

// ---- reveal on scroll
const revealEls = $$('[data-reveal]');
if ('IntersectionObserver' in window && !reduce.matches) {
  const io = new IntersectionObserver((entries) => {
    for (const e of entries) if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); }
  }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 });
  revealEls.forEach((el) => io.observe(el));
} else revealEls.forEach((el) => el.classList.add('in'));

// ---- how it works: the step nearest the middle of the viewport is active
const steps = $$('[data-step]');
if (steps.length) {
  const texts = steps.map((s) => $('.step-text', s)!);
  let ticking = false;
  const update = () => {
    ticking = false;
    const mid = innerHeight * 0.5;
    let best = 0, bestD = Infinity;
    texts.forEach((el, i) => {
      const r = el.getBoundingClientRect();
      const d = Math.abs(r.top + r.height / 2 - mid);
      if (d < bestD) { bestD = d; best = i; }
    });
    steps.forEach((s, i) => s.classList.toggle('active', i === best));
  };
  addEventListener('scroll', () => { if (!ticking) { ticking = true; requestAnimationFrame(update); } }, { passive: true });
  addEventListener('resize', update);
  update();
}

// ---- days of cover: scroll-driven counter, household calculator, water tank
const counter = $('[data-counter]');
const calc = $('[data-calc]');
if (counter && calc && cfg) {
  const state: Record<string, number> = { adults: 2, children: 1, dogs: 1, target: 30, water: 240, food: 260000 };
  const numEl = $('[data-c="num"]', counter)!, unitEl = $('[data-c="unit"]', counter)!, noteEl = $('[data-c="note"]', counter)!;
  const bar = $('[data-c="bar"]', counter)!, targetEl = $('[data-c="target"]', counter)!;
  const tank = $('[data-c="tank"]')!, waterRect = $<SVGRectElement>('[data-c="water"]')!;
  const m = (k: string) => $(`[data-m="${k}"]`, calc)!;
  const r = cfg.ready;
  let days = 24, cover = 0.8, tankFill = 0.8, progress = reduce.matches ? 1 : 0;

  const paint = () => {
    const shown = Math.round(days * progress);
    numEl.textContent = String(shown);
    numEl.dataset.len = String(String(days).length);
    unitEl.textContent = dayWord(shown, r);
    bar.style.setProperty('--w', cover * progress * 100 + '%');
    waterRect.style.transform = `scaleY(${tankFill * progress})`;
  };
  const compute = () => {
    const litres = (state.adults + state.children) * 3 + state.dogs;
    const kcal = state.adults * 2000 + state.children * 1400;
    const wd = state.water / litres, fd = state.food / kcal;
    const low = Math.min(wd, fd);
    days = Math.floor(low + 1e-9);
    cover = Math.min(1, low / state.target);
    tankFill = Math.min(1, wd / state.target);
    targetEl.textContent = r.target.replace('{n}', String(state.target));
    noteEl.textContent = low >= state.target ? r.met : Math.abs(wd - fd) < 0.05 ? r.both : wd < fd ? r.waterFirst : r.foodFirst;
    const needL = litres * state.target, needK = kcal * state.target;
    m('wv').textContent = `${fi(state.water)} L`;
    m('fv').textContent = `${fi(state.food)} kcal`;
    m('wd').textContent = `${f1(wd)}${SP}${r.days}`;
    m('fd').textContent = `${f1(fd)}${SP}${r.days}`;
    m('wb').style.setProperty('--w', Math.min(100, (wd / state.target) * 100) + '%');
    m('fb').style.setProperty('--w', Math.min(100, (fd / state.target) * 100) + '%');
    m('ws').textContent = `${tpl(r.perDayFmt, 'v', `${fl(litres)} L`)} · ` + (state.water >= needL ? r.surplus : tpl(r.shortByFmt, 'v', `${fi(needL - state.water)} L`));
    m('fs').textContent = `${tpl(r.perDayFmt, 'v', `${fi(kcal)} kcal`)} · ` + (state.food >= needK ? r.surplus : tpl(r.shortByFmt, 'v', `${fi(needK - state.food)} kcal`));
    $('[data-c="tankv"]')!.textContent = `${fi(state.water)} L`;
    $('[data-c="tankt"]')!.textContent = `/ ${fi(needL)} L`;
    tank.setAttribute('aria-label', r.tankLabel.replace('{pct}', String(Math.round(tankFill * 100))));
    paint();
  };
  const touched = () => { progress = 1; compute(); };
  $$('[data-stepper]', calc).forEach((st) => {
    const key = st.dataset.stepper!, min = +st.dataset.min!, max = +st.dataset.max!;
    const out = $('output', st)!, dec = $<HTMLButtonElement>('[data-dec]', st)!, inc = $<HTMLButtonElement>('[data-inc]', st)!;
    const sync = () => { out.textContent = String(state[key]); dec.disabled = state[key] <= min; inc.disabled = state[key] >= max; };
    dec.addEventListener('click', () => { state[key] = Math.max(min, state[key] - 1); sync(); touched(); });
    inc.addEventListener('click', () => { state[key] = Math.min(max, state[key] + 1); sync(); touched(); });
    sync();
  });
  $$<HTMLInputElement>('input[name="target"]', calc).forEach((el) => el.addEventListener('change', () => { if (el.checked) { state.target = +el.value; touched(); } }));
  $$<HTMLInputElement>('[data-range]', calc).forEach((el) => {
    const set = () => { state[el.dataset.range!] = +el.value; el.style.setProperty('--p', (+el.value / +el.max) * 100 + '%'); };
    el.addEventListener('input', () => { set(); touched(); });
    set();
  });
  compute();
  if (!reduce.matches) {
    let locked = false, tick = false;
    const onScroll = () => {
      tick = false;
      if (locked) return;
      const rect = counter.getBoundingClientRect();
      const p = Math.max(0, Math.min(1, (innerHeight * 0.92 - rect.top) / (innerHeight * 0.5)));
      if (p !== progress) { progress = p; paint(); }
      if (p >= 1) locked = true; // once counted up, it stays
    };
    addEventListener('scroll', () => { if (!tick) { tick = true; requestAnimationFrame(onScroll); } }, { passive: true });
    onScroll();
  }
}

// ---- privacy ledger switch
const ledger = $('[data-ledger]');
if (ledger && cfg) {
  const sw = $<HTMLButtonElement>('[data-l="switch"]', ledger)!;
  sw.addEventListener('click', () => {
    const on = sw.getAttribute('aria-checked') !== 'true';
    sw.setAttribute('aria-checked', String(on));
    $('[data-l="state"]', ledger)!.textContent = on ? cfg.privacy.on : cfg.privacy.off;
    $('[data-l="val"]', ledger)!.textContent = on ? cfg.privacy.lookupOn : cfg.privacy.lookupOff;
    $('[data-l="row"]', ledger)!.classList.toggle('is-off', !on);
  });
}

// ---- hero demo: scan the shelf
const hero = $('[data-hero]');
if (hero && cfg) {
  const DATA: Record<string, { l?: number; kcal?: number; dog?: boolean; ess?: boolean }> = {
    water: { l: 22.5 }, jerrican: { l: 30 }, cans: { kcal: 14000 }, buckets: { kcal: 18480 }, aid: {}, radio: { ess: true }, stove: {}, bag: { ess: true }, dog: { dog: true },
  };
  const NEED_L = 70, NEED_KCAL = 37800, PER_L = 10, PER_KCAL = 5400, TARGET = 7;
  // The demo starts from the approved dashboard: 52.5 L, 32,480 kcal, 6 of 8 essentials, 12 days of dog food.
  const BASE = { l: 52.5, kcal: 32480, ess: 6, dog: 12 };
  const scanned = new Set<string>();
  const pending = new Set<string>();
  const dash = $('[data-dash]', hero)!;
  const d = (k: string) => $(`[data-d="${k}"]`, dash)!;
  const chips = $$<HTMLButtonElement>('[data-item]');
  const resetBtn = $<HTMLButtonElement>('[data-reset]')!;
  const announce = $('[data-announce]')!;
  const phoneWrap = $('[data-hero-phone]', hero)!;
  const a = cfg.app;
  let toastTimer = 0;

  const totals = () => {
    let { l, kcal, ess, dog } = BASE;
    scanned.forEach((id) => { const it = DATA[id]; l += it.l || 0; kcal += it.kcal || 0; ess += it.ess ? 1 : 0; dog += it.dog ? 12 : 0; });
    return { l, kcal, ess, dog, wd: l / PER_L, fd: kcal / PER_KCAL };
  };
  const render = () => {
    const t = totals();
    const days = Math.floor(Math.min(t.wd, t.fd) + 1e-9);
    d('days').textContent = String(days);
    d('unit').textContent = dayWord(days, a);
    $$('i', d('bar')).forEach((el, i) => el.classList.toggle('f', i < days));
    d('note').textContent = Math.min(t.wd, t.fd) >= TARGET ? a.targetMet
      : t.wd <= t.fd ? a.waterFirst.replace('{n}', fl(Math.floor(t.fd * 10 + 1e-9) / 10))
      : a.foodFirst.replace('{n}', fl(Math.floor(t.wd * 10 + 1e-9) / 10));
    d('wd').textContent = `${f1(t.wd)}${SP}${a.days}`;
    d('fd').textContent = `${f1(t.fd)}${SP}${a.days}`;
    (d('wm') as HTMLElement).style.width = Math.min(100, (t.l / NEED_L) * 100) + '%';
    (d('fm') as HTMLElement).style.width = Math.min(100, (t.kcal / NEED_KCAL) * 100) + '%';
    d('wv').textContent = `${fl(t.l)} L ${a.of} ${NEED_L} L`;
    d('ws').textContent = t.l >= NEED_L ? a.metShort : tpl(a.shortFmt, 'amount', `${fl(NEED_L - t.l)} L`);
    d('fv').textContent = `${fi(t.kcal)} ${a.of} ${fi(NEED_KCAL)} kcal`;
    d('fs').textContent = t.kcal >= NEED_KCAL ? a.metShort : tpl(a.shortFmt, 'amount', `${fi(NEED_KCAL - t.kcal)} kcal`);
    d('dog').textContent = String(t.dog);
    d('ess').textContent = `${t.ess} ${a.of} 8`;
    chips.forEach((c) => c.setAttribute('aria-pressed', String(scanned.has(c.dataset.item!) || pending.has(c.dataset.item!))));
    resetBtn.hidden = !scanned.size;
    return days;
  };
  const tagEl = $('[data-tag]');
  const showTag = (id: string) => {
    const it = cfg.items[id];
    if (!tagEl || !it) return;
    tagEl.classList.add('on');
    for (const k of ['name', 'qty', 'place', 'date', 'counts']) $(`[data-t="${k}"]`, tagEl)!.textContent = it[k];
  };
  const arrive = (id: string) => {
    pending.delete(id);
    scanned.add(id);
    const days = render();
    const item = cfg.items[id];
    const toast = d('toast');
    d('toastt').textContent = `${a.added} · ${item.name}`;
    toast.style.opacity = '1';
    toast.style.transform = 'none';
    clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => { toast.style.opacity = '0'; toast.style.transform = 'translateY(12px)'; }, 2200);
    phoneWrap.classList.remove('pulse');
    void phoneWrap.offsetWidth;
    phoneWrap.classList.add('pulse');
    announce.textContent = cfg.announceAdded.replace('{name}', item.name).replace('{qty}', item.qty).replace('{days}', String(days));
  };
  const scan = (id: string) => {
    if (scanned.has(id) || pending.has(id) || !DATA[id]) return;
    pending.add(id);
    showTag(id);
    render();
    fly(id, () => arrive(id));
  };
  chips.forEach((c) => {
    c.addEventListener('click', () => { showTag(c.dataset.item!); scan(c.dataset.item!); });
    c.addEventListener('pointerenter', () => showTag(c.dataset.item!));
    c.addEventListener('focus', () => showTag(c.dataset.item!));
  });
  resetBtn.addEventListener('click', () => {
    scanned.clear(); pending.clear();
    render();
    announce.textContent = cfg.announceReset;
    chips[0]?.focus();
  });
  render();

  // A copy of the photo travels from its tile to the phone. Skipped under reduced motion.
  function fly(id: string, done: () => void) {
    const img = $<HTMLImageElement>(`[data-item="${id}"] img`);
    if (reduce.matches || !img || !img.animate) return done();
    const from = img.getBoundingClientRect(), to = phoneWrap.getBoundingClientRect();
    const ghost = img.cloneNode() as HTMLImageElement;
    ghost.removeAttribute('fetchpriority');
    Object.assign(ghost.style, { position: 'fixed', left: from.left + 'px', top: from.top + 'px', width: from.width + 'px', height: from.height + 'px', zIndex: '60', pointerEvents: 'none', margin: '0' });
    document.body.appendChild(ghost);
    const dx = to.left + to.width / 2 - (from.left + from.width / 2), dy = to.top + to.height * 0.3 - (from.top + from.height / 2);
    const anim = ghost.animate([
      { transform: 'translate(0,0) scale(1)', opacity: 1 },
      { transform: `translate(${dx * 0.5}px, ${dy * 0.5 - 40}px) scale(.7)`, opacity: 1, offset: 0.55 },
      { transform: `translate(${dx}px, ${dy}px) scale(.18)`, opacity: 0 },
    ], { duration: 620, easing: 'cubic-bezier(.4,0,.2,1)' });
    const end = () => { ghost.remove(); done(); };
    anim.onfinish = end;
    anim.oncancel = end;
  }
  (window as any).__sceneReady = true; // kept for the screenshot script
}
