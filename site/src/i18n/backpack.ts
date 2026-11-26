// Strings for the go-bag version of the landing page (/backpack). They override the hero demo copy
// and the item list of en.ts / pt.ts; everything else on that page uses the shared strings.
import { dicts, type Lang } from './index';
import { more } from './backpack-more';

const over = {
  en: {
    hero: {
      demoTitle: 'Open the go-bag',
      demoHint: 'Drag the bag to turn it. Tap a pocket to open it, then tap what is inside to log it. These buttons do the same.',
      hintTag: 'Drag to turn · tap a pocket',
      reset: 'Repack the bag',
      bagAlt: 'A green go-bag standing upright: a lid with a zipped top pocket, buckled down over the main compartment; a zipped front pocket laced with shock cord; and a flap pocket on each side.',
      sceneLabel: 'Interactive go-bag. Every pocket and item can also be reached with the buttons below.',
      pocketsLabel: 'Pockets',
      pockets: { lid: 'Lid pocket', main: 'Main compartment', front: 'Front pocket', left: 'Left side pocket', right: 'Right side pocket' },
      contents: '{pocket}: contents',
      empty: 'Open a pocket to see what is packed in it.',
      progress: '{n} of {total} items logged',
      done: 'Everything in the bag is logged. Water is still the gap: the bag gets you out of the door, and the dashboard shows what the house still needs.',
      viewLabel: 'View',
      view: { left: 'Turn the bag left', right: 'Turn the bag right', in: 'Zoom in', out: 'Zoom out', reset: 'Reset the view' },
      announceOpen: '{pocket} open. Inside: {items}.',
      announceClosed: '{pocket} closed.',
      announceAdded: 'Logged: {name}, {qty}. {counts}. Covered for {days} days.',
      announceReset: 'Bag repacked. The dashboard is back to the starting stock.',
    },
    app: {
      dogDetailTpl: '{kg} kg at 250 g a day',
    },
    items: {
      whistle: { name: 'Whistle', short: 'Whistle', qty: '1 whistle', place: 'Go-bag · lid pocket', date: 'No expiry', counts: 'Essential: whistle' },
      headlamp: { name: 'Headlamp and spare batteries', short: 'Headlamp', qty: '1 headlamp, 6 AAA', place: 'Go-bag · lid pocket', date: 'Batteries: Aug 2029', counts: 'Essential, already counted' },
      matches: { name: 'Stormproof matches', short: 'Matches', qty: '2 boxes', place: 'Go-bag · lid pocket', date: 'No expiry', counts: 'Not counted in days of cover' },
      aid: { name: 'First aid kit', short: 'First aid kit', qty: '1 kit', place: 'Go-bag · front pocket', date: 'Check by Feb 2027', counts: 'Essential, already counted' },
      docs: { name: 'Documents pouch', short: 'Documents', qty: 'Copies of 6 documents', place: 'Go-bag · front pocket', date: 'Review by Nov 2027', counts: 'Not counted in days of cover' },
      sheet: { name: 'Paper inventory sheet', short: 'Paper inventory', qty: '1 printed sheet', place: 'Go-bag · front pocket', date: 'Printed 14 Nov 2026', counts: 'Not counted in days of cover' },
      rations: { name: 'Emergency ration bars', short: 'Ration bars', qty: '3 packs of 2,400 kcal', place: 'Go-bag · main compartment', date: 'Best before Jun 2031', counts: '+7,200 kcal' },
      tins: { name: 'Tinned tuna 120 g', short: 'Tins', qty: '4 tins', place: 'Go-bag · main compartment', date: 'Oldest: Jan 2028', counts: '+800 kcal' },
      radio: { name: 'Crank radio', short: 'Crank radio', qty: '1 radio', place: 'Go-bag · main compartment', date: 'Test every 6 months', counts: 'Essential: battery radio' },
      dog: { name: 'Dog food, 2-day portion', short: 'Dog food', qty: '500 g', place: 'Go-bag · main compartment', date: 'Best before Feb 2027', counts: '+2 days for the dog' },
      bottle: { name: 'Water bottle 1 L, self-filled', short: 'Water bottle', qty: '1 bottle', place: 'Go-bag · left side pocket', date: 'Refill by 25 May 2027', counts: '+1 L water' },
      filter: { name: 'Water filter', short: 'Water filter', qty: '1 filter', place: 'Go-bag · left side pocket', date: 'No expiry', counts: 'Not counted: it holds no water' },
      stove: { name: 'Camping stove and gas', short: 'Stove and gas', qty: '1 stove, 1 canister', place: 'Go-bag · right side pocket', date: 'No expiry', counts: 'Essential, already counted' },
    },
  },
  pt: {
    hero: {
      demoTitle: 'Abra a mochila',
      demoHint: 'Arraste a mochila para a rodar. Toque num bolso para o abrir e depois no que está lá dentro para o registar. Estes botões fazem o mesmo.',
      hintTag: 'Arraste para rodar · toque num bolso',
      reset: 'Voltar a arrumar a mochila',
      bagAlt: 'Uma mochila de emergência verde, de pé: uma tampa com um bolso de fecho de correr, presa com fivelas sobre o compartimento principal; um bolso frontal com fecho de correr e elástico entrelaçado; e um bolso com pala de cada lado.',
      sceneLabel: 'Mochila interativa. Todos os bolsos e artigos também estão acessíveis nos botões abaixo.',
      pocketsLabel: 'Bolsos',
      pockets: { lid: 'Bolso da tampa', main: 'Compartimento principal', front: 'Bolso frontal', left: 'Bolso lateral esquerdo', right: 'Bolso lateral direito' },
      contents: '{pocket}: conteúdo',
      empty: 'Abra um bolso para ver o que lá está guardado.',
      progress: '{n} de {total} artigos registados',
      done: 'Tudo o que está na mochila ficou registado. A água continua a ser a falha: a mochila serve para sair de casa, e o painel mostra o que ainda falta em casa.',
      viewLabel: 'Vista',
      view: { left: 'Rodar a mochila para a esquerda', right: 'Rodar a mochila para a direita', in: 'Aproximar', out: 'Afastar', reset: 'Repor a vista' },
      announceOpen: '{pocket} aberto. Lá dentro: {items}.',
      announceClosed: '{pocket} fechado.',
      announceAdded: 'Registado: {name}, {qty}. {counts}. Coberto para {days} dias.',
      announceReset: 'Mochila arrumada de novo. O painel voltou ao stock inicial.',
    },
    app: {
      dogDetailTpl: '{kg} kg a 250 g por dia',
    },
    items: {
      whistle: { name: 'Apito', short: 'Apito', qty: '1 apito', place: 'Mochila · bolso da tampa', date: 'Sem validade', counts: 'Essencial: apito' },
      headlamp: { name: 'Lanterna frontal e pilhas de reserva', short: 'Lanterna frontal', qty: '1 lanterna, 6 pilhas AAA', place: 'Mochila · bolso da tampa', date: 'Pilhas: ago 2029', counts: 'Essencial, já contado' },
      matches: { name: 'Fósforos à prova de vento', short: 'Fósforos', qty: '2 caixas', place: 'Mochila · bolso da tampa', date: 'Sem validade', counts: 'Não conta para os dias de cobertura' },
      aid: { name: 'Estojo de primeiros socorros', short: 'Primeiros socorros', qty: '1 estojo', place: 'Mochila · bolso frontal', date: 'Verificar até fev 2027', counts: 'Essencial, já contado' },
      docs: { name: 'Bolsa de documentos', short: 'Documentos', qty: 'Cópias de 6 documentos', place: 'Mochila · bolso frontal', date: 'Rever até nov 2027', counts: 'Não conta para os dias de cobertura' },
      sheet: { name: 'Folha de inventário em papel', short: 'Inventário em papel', qty: '1 folha impressa', place: 'Mochila · bolso frontal', date: 'Impressa a 14 nov 2026', counts: 'Não conta para os dias de cobertura' },
      rations: { name: 'Barras de ração de emergência', short: 'Barras de ração', qty: '3 embalagens de 2400 kcal', place: 'Mochila · compartimento principal', date: 'Consumir até jun 2031', counts: '+7 200 kcal' },
      tins: { name: 'Atum em lata 120 g', short: 'Conservas', qty: '4 latas', place: 'Mochila · compartimento principal', date: 'Mais antiga: jan 2028', counts: '+800 kcal' },
      radio: { name: 'Rádio de manivela', short: 'Rádio de manivela', qty: '1 rádio', place: 'Mochila · compartimento principal', date: 'Testar de 6 em 6 meses', counts: 'Essencial: rádio a pilhas' },
      dog: { name: 'Ração para cão, dose para 2 dias', short: 'Ração para cão', qty: '500 g', place: 'Mochila · compartimento principal', date: 'Consumir até fev 2027', counts: '+2 dias para o cão' },
      bottle: { name: 'Garrafa de água 1 L, enchida em casa', short: 'Garrafa de água', qty: '1 garrafa', place: 'Mochila · bolso lateral esquerdo', date: 'Reencher até 25 mai 2027', counts: '+1 L de água' },
      filter: { name: 'Filtro de água', short: 'Filtro de água', qty: '1 filtro', place: 'Mochila · bolso lateral esquerdo', date: 'Sem validade', counts: 'Não conta: não guarda água' },
      stove: { name: 'Fogão de campismo e gás', short: 'Fogão e gás', qty: '1 fogão, 1 cartucho', place: 'Mochila · bolso lateral direito', date: 'Sem validade', counts: 'Essencial, já contado' },
    },
  },
};

const POCKET_OF: Record<string, 'lid' | 'main' | 'front' | 'left' | 'right'> = {
  whistle: 'lid', headlamp: 'lid', matches: 'lid', aid: 'front', docs: 'front', sheet: 'front',
  rations: 'main', tins: 'main', radio: 'main', dog: 'main', bottle: 'left', filter: 'left', stove: 'right',
};

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function bagDict(lang: Lang): any {
  const d = dicts[lang];
  if (lang === 'en' || lang === 'pt') {
    const o = over[lang];
    return { ...d, hero: { ...d.hero, ...o.hero }, app: { ...d.app, ...o.app }, items: o.items };
  }
  const m = more[lang];
  const pockets = (m.hero as { pockets: Record<string, string> }).pockets;
  const items = Object.fromEntries(
    Object.entries(m.items).map(([id, it]) => [id, { ...it, place: `${m.bag} · ${pockets[POCKET_OF[id]]}` }]),
  );
  return { ...d, hero: { ...d.hero, ...m.hero }, app: { ...d.app, dogDetailTpl: m.dogDetailTpl }, items };
}
