// Strings for the house version of the landing page (/ in each language). They override the hero demo copy
// and the item list of en.ts / pt.ts; everything else on the page uses the shared strings.
import { dicts, type Lang } from './index';
import { more } from './house-more';
import { more as bagMore } from './backpack-more';

const over = {
  en: {
    hero: {
      demoTitle: 'Look around the house',
      demoHint: 'Drag the house to turn it. Tap a room to look inside, then tap what is stored there to log it. These buttons do the same.',
      hintTag: 'Drag to turn · tap a room',
      reset: 'Start again',
      houseAlt: 'A house cut open at the front: a kitchen with a pantry cupboard, a hall with a cupboard and a go-bag by the front door, a bathroom with a cabinet upstairs, a garage at the side and a cellar with a steel rack below.',
      sceneLabel: 'Interactive house. Every room and item can also be reached with the buttons below.',
      placesLabel: 'Places in the house',
      places: { pantry: 'Pantry cupboard', cellar: 'Cellar rack', garage: 'Garage', bath: 'Bathroom cabinet', hall: 'Hall cupboard' },
      contents: '{place}: contents',
      empty: 'Open a place to see what is kept there.',
      progress: '{n} of {total} items logged',
      done: 'Everything in the house is logged: water and food now cover {days} days, past the 7-day target. One essential is still missing. The whistle belongs in the go-bag.',
      viewLabel: 'View',
      view: { left: 'Turn the house left', right: 'Turn the house right', in: 'Zoom in', out: 'Zoom out', reset: 'Reset the view' },
      back: 'Whole house',
      announceOpen: '{place} open. Inside: {items}.',
      announceClosed: 'Back to the whole house.',
      announceAdded: 'Logged: {name}, {qty}. {counts}. Covered for {days} days.',
      announceReset: 'List cleared. The dashboard is back to the starting stock.',
      bagName: 'Go-bag by the front door',
      bagLine: 'Packed, dated and logged like everything else in the house.',
      bagLink: 'Open the go-bag',
    },
    app: {
      dogDetailTpl: '{kg} kg at 250 g a day',
    },
    items: {
      water: { name: 'Bottled water 1.5 L', short: 'Bottled water', qty: '6 bottles', place: 'Kitchen · pantry cupboard', date: 'Best before Mar 2027', counts: '+9 L water' },
      tins: { name: 'Tinned food', short: 'Tins', qty: '12 tins', place: 'Kitchen · pantry cupboard', date: 'Oldest: Jan 2028', counts: '+4,200 kcal' },
      pasta: { name: 'Pasta and rice', short: 'Pasta and rice', qty: '4 kg', place: 'Kitchen · pantry cupboard', date: 'Best before Sep 2028', counts: '+14,000 kcal' },
      jerricans: { name: 'Jerrican 10 L, self-filled', short: 'Jerricans', qty: '2 containers', place: 'Cellar · steel rack', date: 'Refill by 25 May 2027', counts: '+20 L water' },
      buckets: { name: 'Rice and beans, sealed buckets', short: 'Food buckets', qty: '6 kg', place: 'Cellar · steel rack', date: 'Best before Jun 2030', counts: '+21,000 kcal' },
      dog: { name: 'Dog food 3 kg', short: 'Dog food', qty: '1 bag', place: 'Garage · shelf', date: 'Best before Feb 2027', counts: '+12 days for the dog' },
      stove: { name: 'Camping stove and gas', short: 'Stove and gas', qty: '1 stove, 2 canisters', place: 'Garage · shelf', date: 'No expiry', counts: 'Essential, already counted' },
      meds: { name: 'Prescription medicines', short: 'Prescriptions', qty: '30-day supply', place: 'Bathroom · cabinet', date: 'Renew by 20 Jan 2027', counts: 'Essential, already counted' },
      pain: { name: 'Paracetamol 500 mg', short: 'Paracetamol', qty: '2 boxes', place: 'Bathroom · cabinet', date: 'Expires Sep 2027', counts: 'Not counted in days of cover' },
      aid: { name: 'First aid kit', short: 'First aid kit', qty: '1 kit', place: 'Bathroom · cabinet', date: 'Check by Feb 2027', counts: 'Essential, already counted' },
      torch: { name: 'Torch and spare batteries', short: 'Torch', qty: '1 torch, 4 AA', place: 'Hall cupboard', date: 'Batteries: Aug 2029', counts: 'Essential, already counted' },
      radio: { name: 'Crank radio', short: 'Crank radio', qty: '1 radio', place: 'Hall cupboard', date: 'Test every 6 months', counts: 'Essential: battery radio' },
    },
  },
  pt: {
    hero: {
      demoTitle: 'Dê uma volta pela casa',
      demoHint: 'Arraste a casa para a rodar. Toque numa divisão para ver o que lá está e depois no que está guardado para o registar. Estes botões fazem o mesmo.',
      hintTag: 'Arraste para rodar · toque numa divisão',
      reset: 'Recomeçar',
      houseAlt: 'Uma casa em corte, aberta à frente: uma cozinha com um armário de despensa, uma entrada com um armário e uma mochila de emergência junto à porta, uma casa de banho com um armário no piso de cima, uma garagem ao lado e uma cave com uma estante metálica.',
      sceneLabel: 'Casa interativa. Todas as divisões e artigos também estão acessíveis nos botões abaixo.',
      placesLabel: 'Locais da casa',
      places: { pantry: 'Armário da despensa', cellar: 'Estante da cave', garage: 'Garagem', bath: 'Armário da casa de banho', hall: 'Armário da entrada' },
      contents: '{place}: conteúdo',
      empty: 'Abra um local para ver o que lá está guardado.',
      progress: '{n} de {total} artigos registados',
      done: 'Tudo o que está em casa ficou registado: a água e a comida dão agora para {days} dias, acima do objetivo de 7 dias. Ainda falta um essencial. O apito tem lugar na mochila de emergência.',
      viewLabel: 'Vista',
      view: { left: 'Rodar a casa para a esquerda', right: 'Rodar a casa para a direita', in: 'Aproximar', out: 'Afastar', reset: 'Repor a vista' },
      back: 'Casa inteira',
      announceOpen: '{place}: aberto. Lá dentro: {items}.',
      announceClosed: 'De volta à casa inteira.',
      announceAdded: 'Registado: {name}, {qty}. {counts}. Coberto para {days} dias.',
      announceReset: 'Lista limpa. O painel voltou ao stock inicial.',
      bagName: 'Mochila de emergência junto à porta',
      bagLine: 'Arrumada, datada e registada como tudo o resto da casa.',
      bagLink: 'Abrir a mochila',
    },
    app: {
      dogDetailTpl: '{kg} kg a 250 g por dia',
    },
    items: {
      water: { name: 'Água engarrafada 1,5 L', short: 'Água engarrafada', qty: '6 garrafas', place: 'Cozinha · armário da despensa', date: 'Consumir até mar 2027', counts: '+9 L de água' },
      tins: { name: 'Conservas', short: 'Conservas', qty: '12 latas', place: 'Cozinha · armário da despensa', date: 'Mais antiga: jan 2028', counts: '+4 200 kcal' },
      pasta: { name: 'Massa e arroz', short: 'Massa e arroz', qty: '4 kg', place: 'Cozinha · armário da despensa', date: 'Consumir até set 2028', counts: '+14 000 kcal' },
      jerricans: { name: 'Jerrican 10 L, enchido em casa', short: 'Jerricans', qty: '2 recipientes', place: 'Cave · estante metálica', date: 'Reencher até 25 mai 2027', counts: '+20 L de água' },
      buckets: { name: 'Arroz e feijão, baldes selados', short: 'Baldes de comida', qty: '6 kg', place: 'Cave · estante metálica', date: 'Consumir até jun 2030', counts: '+21 000 kcal' },
      dog: { name: 'Ração para cão 3 kg', short: 'Ração para cão', qty: '1 saco', place: 'Garagem · prateleira', date: 'Consumir até fev 2027', counts: '+12 dias para o cão' },
      stove: { name: 'Fogão de campismo e gás', short: 'Fogão e gás', qty: '1 fogão, 2 cartuchos', place: 'Garagem · prateleira', date: 'Sem validade', counts: 'Essencial, já contado' },
      meds: { name: 'Medicamentos com receita', short: 'Medicamentos', qty: 'Reserva para 30 dias', place: 'Casa de banho · armário', date: 'Renovar até 20 jan 2027', counts: 'Essencial, já contado' },
      pain: { name: 'Paracetamol 500 mg', short: 'Paracetamol', qty: '2 caixas', place: 'Casa de banho · armário', date: 'Validade: set 2027', counts: 'Não conta para os dias de cobertura' },
      aid: { name: 'Estojo de primeiros socorros', short: 'Primeiros socorros', qty: '1 estojo', place: 'Casa de banho · armário', date: 'Verificar até fev 2027', counts: 'Essencial, já contado' },
      torch: { name: 'Lanterna e pilhas de reserva', short: 'Lanterna', qty: '1 lanterna, 4 pilhas AA', place: 'Armário da entrada', date: 'Pilhas: ago 2029', counts: 'Essencial, já contado' },
      radio: { name: 'Rádio de manivela', short: 'Rádio de manivela', qty: '1 rádio', place: 'Armário da entrada', date: 'Testar de 6 em 6 meses', counts: 'Essencial: rádio a pilhas' },
    },
  },
};

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function houseDict(lang: Lang): any {
  const d = dicts[lang];
  if (lang === 'en' || lang === 'pt') {
    const o = over[lang];
    return { ...d, hero: { ...d.hero, ...o.hero }, app: { ...d.app, ...o.app }, items: o.items };
  }
  const m = more[lang];
  return { ...d, hero: { ...d.hero, ...m.hero }, app: { ...d.app, dogDetailTpl: bagMore[lang].dogDetailTpl }, items: m.items };
}
