// SPDX-License-Identifier: GPL-3.0-only
// Storyboards and scripts for the six videos. Each line is both caption and voice-over.
const A = (n) => `../assets/${n}`;
const TAG = { en: 'Free on iPhone, Android and the web', 'pt-PT': 'Grátis no iPhone, no Android e na web' };
const VO_END = { en: 'MyPrepstock. Free, and no account needed.', 'pt-PT': 'MyPrepstock. Grátis no iPhone, no Android e na web. Sem conta.' };
const T = (lang, en, pt) => (lang === 'en' ? en : pt);
const dur = (s) => Math.max(2.3, s.split(/\s+/).length * 0.36 + 0.9);
// Story shape: a moment and a worry over the opening clip, the turn and the relief on real app screens, the invitation.
function story(l, o) {
  const pick = (c) => (Array.isArray(c) ? (l === 'en' ? c[0] : c[1]) : c);
  const script = []; let t = 0.1;
  const open = o.open.map((c, i) => { const s = pick(c); const e = { t0: t, t1: t + dur(s), s, step: i === 0 ? 'Moment' : 'Worry' }; t = e.t1 + 0.1; script.push(e); return e; });
  const clipEnd = t; const pT0 = clipEnd - 0.25; t = pT0;
  const beats = o.beats.map((b, i) => { const s = pick(b.cap); const bt = t; const c0 = bt + (i === 0 ? 0.35 : 0.05); const e = { t0: c0, t1: c0 + dur(s), s, step: b.step || 'Turn' }; script.push(e); t = e.t1 + 0.1; return { ...b, t: bt, capE: e }; });
  let pT1 = t + 0.25; let outro = null;
  if (o.outro) { const s = pick(o.outro.cap); const c0 = pT1 - 0.1; outro = { clip: o.outro.clip, t0: pT1 - 0.3, cap: { t0: c0, t1: c0 + dur(s), s, step: 'Relief' } }; script.push(outro.cap); t = outro.cap.t1 + 0.1; outro.t1 = t + 0.1; }
  const endT = (outro ? outro.t1 : pT1) - 0.15; script.push({ t0: endT + 0.6, t1: endT + 3.6, s: VO_END[l], step: 'Invitation', voOnly: true });
  return { dur: endT + 3.8, cover: open[0].t1 - 0.4, script, build: (k) => {
    k.clip(o.clip, { t0: 0, t1: clipEnd, rate: Math.min(1.3, 5.9 / clipEnd) });
    open.forEach((e) => k.text(e.s, { t0: e.t0, t1: e.t1, y: 290, size: 108, maxH: 380, onClip: true }));
    beats.forEach((b) => k.text(b.capE.s, { t0: b.capE.t0, t1: b.capE.t1 }));
    k.phone({ t0: pT0, t1: pT1, beats: beats.map((b) => { const { cap, capE, step, ...rest } = b; for (const key of ['cy', 'ring']) if (rest[key] && rest[key].en) rest[key] = rest[key][l === 'en' ? 'en' : 'pt']; return rest; }) });
    if (outro) { k.clip(outro.clip, { t0: outro.t0, t1: outro.t1, fadeIn: true, rate: 1.5 }); k.text(outro.cap.s, { t0: outro.cap.t0, t1: outro.cap.t1, y: 300, size: 108, maxH: 380, onClip: true }); }
    k.endcard(endT, { tag: TAG[l] });
  } };
}
const L = (en, pt) => ({ en, pt });
const DEFS = {
  days: (l) => { const sh = (n) => `../shots/${l}/${n}.png`; const d = { src: sh('dash-tall'), tall: sh('dash') }; return story(l, { clip: 'days',
    open: [['You open the cupboard. It looks full.', 'Abre o armário. Parece cheio.'], ['But is that three days of food, or one?', 'Mas dá para três dias, ou só para um?']],
    beats: [
      { ...d, cap: ['MyPrepstock counts it for you.', 'A MyPrepstock faz as contas por si.'] },
      { ...d, s: 1.22, cy: 290, ring: L([14, 198, 362, 186], [14, 195, 362, 204]), cap: ['Five days covered.', 'Cinco dias cobertos.'] },
      { ...d, s: 1.22, cy: 860, ring: L([14, 768, 362, 180], [14, 780, 362, 192]), cap: ['Water and food, for everyone at home. The dog too.', 'Água e comida, para todos lá em casa. O cão também.'] },
      { ...d, s: 1.22, cy: L(1366, 1380), ring: L([14, 1222, 362, 284], [14, 1202, 362, 370]), step: 'Relief', cap: ['Water runs out first. Now you know what to buy.', 'A água acaba primeiro. Agora sabe o que comprar.'] },
    ] }); },
  expiry: (l) => { const sh = (n) => `../shots/${l}/${n}.png`; const x = { src: sh('expiring-tall'), tall: sh('expiring') }; return story(l, { clip: 'expiry',
    open: [['There’s always one tin at the back.', 'Há sempre uma lata lá no fundo.'], ['This one expired last spring. What else has?', 'Esta passou do prazo na primavera. E as outras?']],
    beats: [
      { ...x, s: 1.22, cy: 400, ring: [14, 280, 362, 242], cap: ['MyPrepstock shows what expires next.', 'A MyPrepstock mostra o que expira a seguir.'] },
      { src: sh('dash-tall'), tall: sh('dash'), s: 1.22, cy: 606, ring: L([14, 486, 362, 240], [14, 474, 362, 264]), cap: ['And reminds you in time. No internet needed.', 'E avisa a tempo. Sem internet.'] },
      { src: sh('item-tall'), tall: sh('item'), s: 1.18, cy: 625, ring: L([14, 436, 362, 372], [14, 436, 362, 398]), cap: ['Several dates for one product? It uses the oldest first.', 'Várias validades no mesmo produto? Usa primeiro a mais antiga.'] },
      { ...x, s: 1, step: 'Relief', cap: ['Less forgotten. Less wasted.', 'Menos esquecimentos. Menos desperdício.'] },
    ] }); },
  gobag: (l) => { const sh = (n) => `../shots/${l}/${n}.png`; const g = { src: sh('gobag-tall'), tall: sh('gobag') }; return story(l, { clip: 'gobag',
    open: [['The bag’s been by the door for a year.', 'A mochila está à porta há um ano.'], ['Is it still ready?', 'Ainda está pronta?']],
    beats: [
      { ...g, cap: ['MyPrepstock knows what’s inside.', 'A MyPrepstock sabe o que lá está.'] },
      { ...g, s: 1.2, cy: 380, ring: [14, 198, 362, 370], cap: ['54 of 72 hours covered.', '54 de 72 horas cobertas.'] },
      { ...g, s: 1.22, cy: 972, ring: [14, 886, 362, 172], cap: ['It weighs about ten kilos.', 'Pesa cerca de dez quilos.'] },
      { ...g, s: 1.22, cy: L(1265, 1300), ring: L([14, 1144, 362, 242], [14, 1144, 362, 345]), step: 'Relief', cap: ['And the kit list shows what’s still missing.', 'E a lista do kit mostra o que ainda falta.'] },
    ] }); },
  scan: (l) => { const sh = (n) => `../shots/${l}/${n}.png`; const ocr = { src: A(l === 'en' ? 'phone-light-4-result.png' : 'phone-pt-PT-2-result.png'), fixed: true, s: 1 }; return story(l, { clip: 'scan',
    open: [['Forty tins. Type them all in?', 'Quarenta latas. Escrever tudo à mão?'], ['That’s why nobody keeps a list.', 'É por isso que ninguém faz a lista.']],
    beats: [
      { src: sh('found'), fixed: true, bg: '#fff', s: 0.78, ring: [12, 556, 366, 280], cap: ['Scan the barcode. The name fills itself in.', 'Leia o código de barras. O nome aparece sozinho.'] },
      { src: sh('labelcheck'), fixed: true, s: 1.1, ring: L([12, 198, 366, 330], [12, 230, 366, 352]), cap: ['It flags sizes and calories that look wrong.', 'Avisa quando o tamanho ou as calorias parecem errados.'] },
      { ...ocr, ring: [12, 414, 366, 230], cap: ['No barcode? Read the label with your camera.', 'Sem código? Leia o rótulo com a câmara.'] },
      { ...ocr, step: 'Relief', cap: ['Done in seconds, on your device.', 'Em segundos, no seu telemóvel.'] },
    ] }); },
  privacy: (l) => { const sh = (n) => `../shots/${l}/${n}.png`;
    const c = T(l, ['An app that knows what’s in your house', 'should keep it to itself.', 'Your inventory stays on your device. In 10 languages.'], ['Uma app que sabe o que tem em casa', 'deve guardar isso para si.', 'O seu inventário fica no seu telemóvel. Em 10 línguas.']);
    const r = T(l, ['No account', 'No tracking', 'Works offline'], ['Sem conta', 'Sem rastreio', 'Funciona offline']);
    const script = [{ t0: 0.1, t1: 3.0, s: c[0], step: 'Moment' }, { t0: 3.1, t1: 5.6, s: c[1], step: 'Worry' }, { t0: 5.8, t1: 6.9, s: r[0] + '.', step: 'Turn' }, { t0: 6.95, t1: 8.05, s: r[1] + '.', step: 'Turn' }, { t0: 8.1, t1: 9.9, s: r[2] + '.', step: 'Turn' }, { t0: 10.1, t1: 14.0, s: c[2], step: 'Relief' }, { t0: 14.8, t1: 17.8, s: VO_END[l], step: 'Invitation', voOnly: true }];
    return { dur: 18.0, cover: 2.4, dark: true, script, build: (k) => {
      k.text(c[0], { t0: 0.1, t1: 3.0, y: 620, size: 120, maxH: 620 });
      k.text(c[1], { t0: 3.1, t1: 5.6, y: 680, size: 132, maxH: 620 });
      k.rows(r, { t0: 5.8, t1: 9.9, y: 560, gap: 230, step: 1.15 });
      k.text(c[2], { t0: 10.1, t1: 14.0 });
      k.phone({ t0: 9.9, t1: 14.3, beats: [
        { t: 9.9, src: sh('settings-tall'), tall: sh('settings'), cy: T(l, 1237, 1300), s: 1 },
        { t: 11.0, src: sh('settings-tall'), tall: sh('settings'), s: 1.12, cy: T(l, 1237, 1300), ring: T(l, [12, 1056, 366, 362], [12, 1096, 366, 422]) },
      ] });
      k.endcard(14.2, { tag: TAG[l] });
    } }; },
  anepc: () => { const l = 'pt-PT'; const sh = (n) => `../shots/pt-PT/${n}.png`; const e = { src: sh('essentials-tall') }; return story(l, { clip: 'anepc',
    open: ['72 horas. Já ouviu o conselho.', 'Mas já confirmou o que tem em casa?'],
    beats: [
      { ...e, s: 1.18, cy: 200, ring: [8, 40, 374, 104], cap: 'A lista está na MyPrepstock.' },
      { ...e, s: 1.18, cy: 760, cap: 'Com base nas orientações da ANEPC.' },
      { src: sh('dash-tall'), tall: sh('dash'), s: 1.2, cy: 1426, ring: [14, 1364, 362, 124], cap: 'Veja o que já tem e o que falta.' },
    ],
    outro: { clip: 'print', cap: 'E imprima a lista, se quiser.' } }); },
};
