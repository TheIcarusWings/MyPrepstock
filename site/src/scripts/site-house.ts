// Home page behaviour: the shared parts come from common.ts; this file runs the house demo.
// The 3D scene is a separate chunk loaded on first interaction, never under reduced motion or Save-Data.
import { $, $$, cfg, currentTheme, dayWord, f1, fi, fl, reduce, SP, themeHooks, tpl } from './common';
import type { HouseApi, PlaceId } from './house';

// Places open one at a time; logging what is stored there updates the dashboard.
const hero = $('[data-hero]');
if (hero && cfg) {
  const PLACES: Record<PlaceId, string[]> = cfg.places;
  const placeOf = (item: string) => (Object.keys(PLACES) as PlaceId[]).find((p) => PLACES[p].includes(item))!;
  // What each item adds. Everything else is tracked but does not move the dashboard.
  const DATA: Record<string, { l?: number; kcal?: number; ess?: boolean; kg?: number }> = {
    water: { l: 9 }, jerricans: { l: 20 }, tins: { kcal: 4200 }, pasta: { kcal: 14000 }, buckets: { kcal: 21000 }, radio: { ess: true }, dog: { kg: 3 },
  };
  const TOTAL = Object.values(PLACES).reduce((n, list) => n + list.length, 0);
  // Household of 2 adults, 1 child and 1 dog: 3 x 3 L + 1 L = 10 L and 2 x 2,000 + 1,400 = 5,400 kcal a day; 7-day target.
  const PER_L = 10, PER_KCAL = 5400, TARGET = 7, NEED_L = PER_L * TARGET, NEED_KCAL = PER_KCAL * TARGET;
  // The demo starts from the approved dashboard: 52.5 L, 32,480 kcal, 6 of 8 essentials, 3 kg of dog food.
  const BASE = { l: 52.5, kcal: 32480, ess: 6, kg: 3 };
  const logged = new Set<string>();
  const pending = new Set<string>();
  let open: PlaceId | null = null;
  let sceneApi: HouseApi | null = null;
  const zone = $('[data-house-zone]', hero)!;
  const dash = $('[data-dash]', hero)!;
  const d = (k: string) => $(`[data-d="${k}"]`, dash)!;
  const placeBtns = $$<HTMLButtonElement>('[data-place]');
  const panels = $$('[data-panel]');
  const chips = $$<HTMLButtonElement>('[data-item]');
  const emptyEl = $('[data-pk-empty]')!, progressEl = $('[data-progress]')!, doneEl = $('[data-done]')!, doneText = $('[data-done-text]')!;
  const resetBtn = $<HTMLButtonElement>('[data-reset]')!;
  const backBtn = $<HTMLButtonElement>('[data-house-back]', hero)!;
  const announce = $('[data-announce]')!;
  const phoneWrap = $('[data-hero-phone]', hero)!;
  const views = $('[data-views]', hero)!;
  const bagTip = $('[data-bagtip]', hero)!;
  const a = cfg.app, b = cfg.house;
  let toastTimer = 0, bagTimer = 0;

  const totals = () => {
    let { l, kcal, ess, kg } = BASE;
    logged.forEach((id) => { const it = DATA[id]; if (!it) return; l += it.l || 0; kcal += it.kcal || 0; ess += it.ess ? 1 : 0; kg += it.kg || 0; });
    return { l, kcal, ess, kg, wd: l / PER_L, fd: kcal / PER_KCAL };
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
    d('dog').textContent = String(Math.round(t.kg / 0.25));
    d('dogd').textContent = a.dogDetail.replace('{kg}', fl(t.kg));
    d('ess').textContent = `${t.ess} ${a.of} 8`;
    chips.forEach((c) => c.setAttribute('aria-pressed', String(logged.has(c.dataset.item!) || pending.has(c.dataset.item!))));
    $$('[data-count]').forEach((el) => {
      const list = PLACES[el.dataset.count as PlaceId];
      el.textContent = `${list.filter((id) => logged.has(id)).length}/${list.length}`;
    });
    progressEl.textContent = b.progress.replace('{n}', String(logged.size)).replace('{total}', String(TOTAL));
    doneText.textContent = b.done.replace('{days}', String(days));
    doneEl.hidden = logged.size < TOTAL;
    resetBtn.hidden = !logged.size;
    return days;
  };

  // the record: a full card under the house, and a compact tag by the stage
  const tagEl = $('[data-tag]'), stag = $('[data-stag]', hero);
  const hideBagTip = () => { clearTimeout(bagTimer); bagTip.classList.remove('on'); };
  const showTag = (id: string) => {
    const it = cfg.items[id];
    if (!it) return;
    hideBagTip();
    if (tagEl) {
      tagEl.classList.add('on');
      for (const k of ['name', 'qty', 'place', 'date', 'counts']) $(`[data-t="${k}"]`, tagEl)!.textContent = it[k];
    }
    if (stag) {
      stag.classList.add('on');
      $('[data-s="name"]', stag)!.textContent = it.name;
      $('[data-s="a"]', stag)!.textContent = `${it.qty} · ${it.date}`;
      $('[data-s="b"]', stag)!.textContent = it.counts;
    }
  };

  // without the 3D scene (reduced motion, Save-Data, no WebGL) the poster shows the open place instead
  const posterSync = () => {
    if (sceneApi) return;
    const theme = currentTheme();
    const img = $<HTMLImageElement>(`[data-poster="${theme}"]`, hero);
    const src = `/img/house-${open ?? 'closed'}-${theme}.webp`;
    if (img && !img.src.endsWith(src)) img.src = src;
  };
  themeHooks.push((t) => { sceneApi?.setTheme(t); posterSync(); });

  const setPlace = (id: PlaceId | null, quiet = false) => {
    if (open === id) return;
    open = id;
    placeBtns.forEach((btn) => btn.setAttribute('aria-expanded', String(btn.dataset.place === id)));
    panels.forEach((p) => { p.hidden = p.dataset.panel !== id; });
    emptyEl.hidden = !!id;
    backBtn.hidden = !id;
    stag?.classList.remove('on');
    hideBagTip();
    sceneApi?.open(id);
    posterSync();
    if (quiet) return;
    announce.textContent = id
      ? b.open.replace('{place}', b.names[id]).replace('{items}', PLACES[id].map((i) => cfg.items[i].short).join(', '))
      : b.closed;
  };
  const arrive = (id: string) => {
    pending.delete(id);
    logged.add(id);
    const days = render();
    const item = cfg.items[id];
    const toast = d('toast');
    d('toastt').textContent = `${a.added} · ${item.short}`;
    toast.style.opacity = '1';
    toast.style.transform = 'none';
    clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => { toast.style.opacity = '0'; toast.style.transform = 'translateY(12px)'; }, 2200);
    phoneWrap.classList.remove('pulse');
    void phoneWrap.offsetWidth;
    phoneWrap.classList.add('pulse');
    announce.textContent = b.added.replace('{name}', item.name).replace('{qty}', item.qty).replace('{counts}', item.counts).replace('{days}', String(days));
  };
  /** A small tick travels from the item to the phone. */
  const fly = (from: { x: number; y: number }, done: () => void) => {
    const dot = document.createElement('span');
    if (!dot.animate) return done();
    dot.className = 'fly-dot';
    dot.innerHTML = '<svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg>';
    hero.appendChild(dot);
    const to = phoneWrap.getBoundingClientRect();
    const tx = to.left + to.width / 2, ty = to.top + to.height * 0.3;
    const mx = from.x + (tx - from.x) * 0.5, my = Math.min(from.y, ty) - 50;
    const at = (x: number, y: number, s: number) => `translate(${x}px, ${y}px) scale(${s})`;
    const anim = dot.animate([
      { transform: at(from.x, from.y, 0.3), opacity: 0 },
      { transform: at(from.x, from.y - 6, 1), opacity: 1, offset: 0.18 },
      { transform: at(mx, my, 1), opacity: 1, offset: 0.6 },
      { transform: at(tx, ty, 0.5), opacity: 0 },
    ], { duration: 900, easing: 'cubic-bezier(.4,0,.2,1)' });
    const end = () => { dot.remove(); done(); };
    anim.onfinish = end;
    anim.oncancel = end;
  };
  const pickItem = (id: string) => {
    hero.classList.remove('hinting');
    if (open !== placeOf(id)) setPlace(placeOf(id), true);
    showTag(id);
    sceneApi?.select(id);
    if (logged.has(id) || pending.has(id)) return;
    pending.add(id);
    render();
    const from = sceneApi?.log(id);
    if (from && !reduce.matches) fly(from, () => arrive(id));
    else arrive(id);
  };
  const openPlace = (id: PlaceId) => { hero.classList.remove('hinting'); setPlace(id); };

  placeBtns.forEach((btn) => {
    const id = btn.dataset.place as PlaceId;
    btn.addEventListener('click', () => { hero.classList.remove('hinting'); setPlace(open === id ? null : id); ensureScene(); });
    btn.addEventListener('pointerenter', () => sceneApi?.hint(id));
    btn.addEventListener('focus', () => sceneApi?.hint(id));
    btn.addEventListener('pointerleave', () => sceneApi?.hint(null));
    btn.addEventListener('blur', () => sceneApi?.hint(null));
  });
  chips.forEach((c) => {
    c.addEventListener('click', () => { pickItem(c.dataset.item!); ensureScene(); });
    c.addEventListener('pointerenter', () => { showTag(c.dataset.item!); sceneApi?.select(c.dataset.item!); });
    c.addEventListener('focus', () => { showTag(c.dataset.item!); sceneApi?.select(c.dataset.item!); });
  });
  $$<HTMLButtonElement>('[data-view]', views).forEach((btn) => btn.addEventListener('click', () => sceneApi?.view(btn.dataset.view as any)));
  backBtn.addEventListener('click', () => { const was = open; setPlace(null); placeBtns.find((p) => p.dataset.place === was)?.focus({ preventScroll: true }); });
  hero.parentElement!.addEventListener('keydown', (ev) => { if (ev.key === 'Escape' && open) setPlace(null); });
  resetBtn.addEventListener('click', () => {
    logged.clear(); pending.clear();
    sceneApi?.reset();
    setPlace(null, true);
    tagEl?.classList.remove('on');
    render();
    announce.textContent = b.reset;
    placeBtns[0]?.focus();
  });
  render();

  // Lazy 3D: poster first; the scene loads on the first sign of interaction.
  const posterParam = new URLSearchParams(location.search).get('poster');
  const poster = posterParam !== null;
  let started = false;
  const triggers = ['pointermove', 'pointerdown', 'touchstart', 'keydown', 'wheel', 'scroll'] as const;
  function ensureScene() {
    if (started) return;
    started = true;
    triggers.forEach((ev) => removeEventListener(ev, ensureScene));
    if (reduce.matches && !poster) return;
    if ((navigator as any).connection?.saveData && !poster) return;
    import('./house').then(({ createHouse }) => {
      const api = createHouse({
        zone,
        theme: currentTheme(),
        label: b.label,
        still: poster,
        pose: posterParam && posterParam in PLACES ? (posterParam as PlaceId) : null,
        onPlace: openPlace,
        onItem: pickItem,
        onAway: () => { if (open) setPlace(null); },
        onBag: () => { // the first tap says what it is and offers the link; a second tap follows it
          if (bagTip.classList.contains('on')) { location.href = (bagTip as HTMLAnchorElement).href; return; }
          stag?.classList.remove('on');
          bagTip.classList.add('on');
          clearTimeout(bagTimer);
          bagTimer = window.setTimeout(() => bagTip.classList.remove('on'), 8000);
        },
      });
      if (!api) return;
      sceneApi = api;
      if (poster) (window as any).__house = api; // lets the asset script pose the still
      if (open) api.open(open);
      views.hidden = false;
      // a scroll-driven moment: the house turns a little as the stage passes through the viewport
      const onScroll = () => { const r = hero!.getBoundingClientRect(); api.scroll((innerHeight - r.top) / (innerHeight + r.height)); };
      addEventListener('scroll', onScroll, { passive: true });
      if (!poster) onScroll();
      requestAnimationFrame(() => requestAnimationFrame(() => {
        hero!.classList.add('live');
        if (poster) return;
        hero!.classList.add('hinting');
        setTimeout(() => hero!.classList.remove('hinting'), 7000);
      }));
    }).catch(() => {});
  }
  if (poster) ensureScene();
  else triggers.forEach((ev) => addEventListener(ev, ensureScene, { passive: true, once: true }));
}
