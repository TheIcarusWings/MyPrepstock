// Portuguese (pt-PT) strings. Keep this file and en.ts in step: every key exists in both.
import type en from './en';

const GITHUB = 'https://github.com/TheIcarusWings/MyPrepstock';
const OFF = 'https://pt.openfoodfacts.org';

const pt: typeof en = {
  code: 'pt',
  htmlLang: 'pt-PT',
  ogLocale: 'pt_PT',
  otherLabel: 'English',
  otherShort: 'EN',
  thisShort: 'PT',

  meta: {
    title: 'MyPrepstock: saiba quanto tempo duram as suas reservas',
    description:
      'Um inventário gratuito e de código aberto para reservas de emergência: despensa de longa duração, água armazenada, combustível, medicamentos e mochilas. Lembretes de rotação e dias de cobertura. Totalmente sem ligação, sem conta, e o inventário nunca nos é enviado.',
    ogAlt: 'MyPrepstock. Coberto para 5 dias: a água acaba primeiro.',
  },

  a11y: {
    skip: 'Saltar para o conteúdo',
    home: 'Página inicial do MyPrepstock',
    mainNav: 'Principal',
    footerNav: 'Rodapé',
    theme: 'Tema de cores',
    themeToLight: 'Mudar para o tema claro',
    themeToDark: 'Mudar para o tema escuro',
    language: 'Idioma',
    menu: 'Menu',
  },

  nav: {
    how: 'Como funciona',
    readiness: 'Prontidão',
    privacy: 'Privacidade',
    open: 'Código aberto',
    faq: 'Perguntas',
    follow: 'Seguir no GitHub',
  },

  hero: {
    eyebrow: 'Inventário para quem se prepara',
    title: 'Saiba quanto tempo duram as suas reservas.',
    lead:
      'O MyPrepstock é um inventário para quem leva a preparação a sério: despensa de longa duração, água armazenada, combustível, medicamentos, pilhas e mochilas de emergência. Regista o que tem, onde está e quando deve rodar, e calcula os seus dias de cobertura. Totalmente sem ligação. Sem conta. O seu inventário nunca nos é enviado, nem a nenhum servidor nosso.',
    cta: 'Seguir no GitHub',
    cta2: 'Ver como funciona',
    soon: 'Em breve na App Store e na Zapstore.',
    free: 'Gratuito · código aberto · sem ligação',
    strip: ['Funciona sem ligação', 'Sem conta, sem servidor', 'Dados só no dispositivo', 'GPL-3.0, auditável', 'Android sem Google'],
    demoTitle: 'Experimente: registe a estante',
    demoHint: 'Toque num equipamento da estante, ou escolha um aqui. Cada um mostra como a aplicação o regista.',
    reset: 'Recomeçar',
    shelfAlt: 'Uma estante metálica bem arrumada: uma mochila de emergência, um estojo de primeiros socorros, um rádio e uma lanterna frontal; latas, baldes de comida selados e um fogão de campismo; jerricans de água, um pack de água engarrafada e um saco de ração para cão. Um inventário em papel está pendurado numa prancheta.',
    sceneLabel: 'Estante interativa. Cada artigo também pode ser registado com os botões abaixo.',
    scanned: 'Registado',
    announceAdded: 'Adicionado: {name}, {qty}. Coberto para {days} dias.',
    announceReset: 'Estante reposta ao stock inicial.',
    tagEmpty: 'Toque num artigo para ver o registo',
    tagLabels: ['Qtd.', 'Local', 'Data', 'Conta como'],
  },
  app: {
    dashboard: 'Painel',
    offline: 'Sem ligação',
    household: '2 adultos, 1 criança, 1 cão · objetivo de 7 dias',
    overall: 'Prontidão geral',
    coveredFor: 'Coberto para',
    days: 'dias',
    day: 'dia',
    ofTarget: 'do seu objetivo de 7 dias',
    waterFirst: 'A água acaba primeiro. A comida daria para {n} dias.',
    foodFirst: 'A comida acaba primeiro. A água daria para {n} dias.',
    coverage: 'Cobertura',
    water: 'Água',
    food: 'Comida',
    dogFood: 'Ração para cão',
    dogDetail: '3 kg a 250 g por dia',
    essentials: 'Essenciais',
    essentialsDetail: 'Lista de 8 artigos',
    targetMet: 'O seu objetivo de 7 dias está cumprido.',
    metShort: 'objetivo cumprido',
    of: 'de',
    short: 'em falta',
    notYet: 'Por adicionar',
    added: 'Adicionado',
    tabs: ['Painel', 'Inventário', 'Ler', 'A expirar', 'Definições'],
    waterFormula: '3 pessoas × 3 L + 1 cão × 1 L = 10 L por dia',
    foodFormula: '2 adultos × 2 000 + 1 criança × 1 400 = 5 400 kcal por dia',
    scan: 'Ler código',
    cameraPreview: 'Pré-visualização da câmara',
    pointAt: 'Aponte para o código de barras da embalagem',
    readAuto: 'É lido automaticamente. Não precisa de tocar.',
    scanOffline:
      'A leitura funciona sem ligação. Os produtos que já leu são preenchidos a partir deste telemóvel. Um produto novo pode ser nomeado à mão e completado mais tarde.',
    enterManually: 'Introduzir código à mão',
    addItem: 'Adicionar artigo',
    productChip: 'Água mineral 1,5 L',
    expiryQ: 'Quando expira?',
    expiryHint: 'Toque num mês. O dia fica no fim desse mês.',
    quick: [
      ['+6 meses', 'mai 2027'],
      ['+1 ano', 'nov 2027'],
      ['+2 anos', 'nov 2028'],
    ],
    months: ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'],
    noExpiry: 'Sem validade',
    exactDate: 'Data exata',
    expiryChip: 'nov 2027',
    qtyQ: 'Quantas?',
    qtyHint: 'Conte o que está a arrumar agora.',
    bottles: 'garrafas',
    changeUnit: 'Mudar unidade',
    qtyNote: '12 garrafas = 18 L, cerca de 1,8 dias de água para o seu agregado.',
    done: 'Concluir',
    usualPlace: 'Vai para a Garagem, o lugar habitual deste produto.',
    expiring: 'A expirar',
    expiringSub: '8 lotes a tratar nos próximos 90 dias',
    byUrgency: 'Por urgência',
    oldestFirst: 'Usar os mais antigos',
    grpExpired: 'Expirados',
    grp7: 'Em 7 dias',
    grp30: 'Em 30 dias',
    grp90: 'Em 90 dias',
    rows: {
      paracetamol: ['Paracetamol 500 mg', '20 comprimidos · Casa de banho', 'Há 24 dias', '31 out 2026'],
      milk: ['Leite UHT meio-gordo 1 L', '2 pacotes · Despensa', '4 dias', '28 nov 2026'],
      biscuits: ['Bolachas Maria 200 g', '1 pacote · Despensa', '6 dias', '30 nov 2026'],
      jerrican: ['Jerrican 10 L (enchido em casa)', '2 recipientes · 20 L · Garagem', 'Reencher: 18 dias', '12 dez 2026'],
      bars: ['Barras de cereais', '6 barras · Despensa', '21 dias', '15 dez 2026'],
      pasta: ['Esparguete 500 g', '2 de 5 pacotes · Despensa', '37 dias', '31 dez 2026'],
      peach: ['Pêssego em calda 820 g', '1 de 3 latas · Despensa', '68 dias', '31 jan 2027'],
    },
  },

  items: {
    water: { name: 'Água engarrafada 1,5 L', qty: '15 garrafas', short: 'Água engarrafada', place: 'Despensa', date: 'Consumir até mar 2027', counts: '+22,5 L de água' },
    jerrican: { name: 'Jerrican 10 L, enchido em casa', qty: '3 recipientes', short: 'Jerricans', place: 'Garagem', date: 'Reencher até 12 dez 2026', counts: '+30 L de água' },
    cans: { name: 'Conservas', qty: '20 latas', short: 'Conservas', place: 'Despensa', date: 'Mais antiga: jan 2027', counts: '+14 000 kcal' },
    buckets: { name: 'Arroz e feijão, baldes selados', qty: '5 kg', short: 'Baldes de comida', place: 'Cave', date: 'Consumir até jun 2030', counts: '+18 480 kcal' },
    aid: { name: 'Estojo de primeiros socorros', qty: '1 estojo', short: 'Primeiros socorros', place: 'Armário da entrada', date: 'Verificar até fev 2027', counts: 'Essencial, já contado' },
    radio: { name: 'Rádio de manivela e lanterna frontal', qty: '1 rádio, 1 lanterna, 8 pilhas AA', short: 'Rádio e luz', place: 'Mochila', date: 'Pilhas: ago 2029', counts: 'Essencial: rádio a pilhas' },
    stove: { name: 'Fogão de campismo e gás', qty: '1 fogão, 4 cartuchos', short: 'Fogão e gás', place: 'Garagem', date: 'Sem validade', counts: 'Essencial, já contado' },
    bag: { name: 'Mochila de emergência', qty: '1 mochila, 23 artigos', short: 'Mochila', place: 'Entrada', date: 'Rever de 6 em 6 meses', counts: 'Essencial: leva o apito' },
    dog: { name: 'Ração para cão 3 kg', qty: '1 saco', short: 'Ração para cão', place: 'Garagem', date: 'Consumir até fev 2027', counts: '12 dias para o cão' },
  },

  problem: {
    kicker: 'O problema',
    title: 'Reservas que não se conseguem contar são um palpite.',
    lead: 'Comprar os mantimentos é a parte fácil. Mantê-los rodados, datados e contados, ano após ano, é onde a maioria das reservas se desfaz sem ninguém dar por isso.',
    points: [
      {
        title: 'A rotação falha',
        body: 'O primeiro a entrar é o primeiro a sair, até ao dia em que uma caixa nova fica à frente de uma antiga. As latas do fundo passam da validade e só se descobre quando já não adianta.',
      },
      {
        title: 'Os dias de cobertura são uma estimativa por alto',
        body: 'Aquilo são 30 dias de água para quatro pessoas e um cão, ou onze? Prateleiras cheias de recipientes dão confiança. Só as contas dizem quanto tempo duram.',
      },
      {
        title: 'As folhas de cálculo desatualizam-se, a nuvem fala',
        body: 'Uma folha de cálculo está certa no dia em que é escrita. Uma aplicação na nuvem é pior: põe a lista do que guarda, e onde, no servidor de outra pessoa.',
      },
    ],
    ledgerTitle: 'No fundo da prateleira',
    ledger: [
      ['Pêssego em calda', 'Expirou há 7 meses'],
      ['Jerrican, 20 L', 'Enchido… quando?'],
      ['Cartuchos de gás', 'Quantidade desconhecida'],
      ['Pilhas AA', 'Compradas em… 2021?'],
    ],
    resolve: 'O MyPrepstock transforma as prateleiras em números com que pode trabalhar.',
  },

  how: {
    kicker: 'Como funciona',
    title: 'Registar uma caixa demora segundos.',
    lead: 'Uma pergunta de cada vez, enquanto arruma o stock. Sem formulários para preencher e sem precisar de rede.',
    steps: [
      {
        n: '1',
        title: 'Leia o código de barras',
        body: 'Aponte a câmara para a embalagem. O nome do produto é procurado por si, e tudo o que já leu antes é reconhecido mesmo sem ligação.',
        note: 'Não tem código de barras? Escreva o nome.',
      },
      {
        n: '2',
        title: 'Toque no mês de validade',
        body: 'A maioria dos rótulos só indica mês e ano, por isso basta um toque. As datas exatas ficam para os medicamentos, e «Sem validade» para o que não se estraga.',
        note: 'Para a água enchida em casa, pede a data de enchimento.',
      },
      {
        n: '3',
        title: 'Diga quantas',
        body: 'Conte o que está a arrumar. Vê logo o que isso vale para o seu agregado: 12 garrafas, cerca de 1,8 dias de água.',
        note: 'Vai para o lugar habitual do produto. Pode mudá-lo quando quiser.',
      },
    ],
    stepLabel: 'Passo',
  },

  ready: {
    kicker: 'Dias de cobertura',
    title: 'Um número, para o horizonte que escolher.',
    lead: 'Defina o agregado e o objetivo: 72 horas, duas semanas, 30 dias, 90 dias. O MyPrepstock calcula a água e a comida necessárias por dia, quanto tempo as reservas durariam e o que acaba primeiro.',
    coveredFor: 'Coberto para',
    days: 'dias',
    day: 'dia',
    target: 'de um objetivo de {n} dias',
    calcTitle: 'Faça as suas contas',
    calcHint: 'Nada do que introduzir aqui é guardado ou enviado para lado nenhum.',
    adults: 'Adultos',
    children: 'Crianças',
    dogs: 'Cães',
    fewer: 'Menos um: {label}',
    more: 'Mais um: {label}',
    targetLabel: 'Objetivo',
    targets: [['3', '72 h'], ['14', '14 dias'], ['30', '30 dias'], ['90', '90 dias']],
    waterStored: 'Água armazenada',
    foodStored: 'Comida armazenada',
    water: 'Água',
    food: 'Comida',
    perDay: 'por dia',
    shortBy: 'faltam',
    surplus: 'objetivo cumprido',
    waterFirst: 'A água acaba primeiro.',
    foodFirst: 'A comida acaba primeiro.',
    both: 'A água e a comida acabam ao mesmo tempo.',
    met: 'Objetivo cumprido.',
    tankLabel: 'Depósito de água: cheio a {pct} % do objetivo',
    gapsTitle: 'Também lista o que falta',
    gaps: [
      ['Juntar 17,5 L de água', 'Por exemplo, 12 garrafas de 1,5 L'],
      ['Juntar 5 320 kcal de comida', 'Cerca de mais um dia para o seu agregado'],
      ['Faltam 2 essenciais', 'Rádio a pilhas · Apito'],
    ],
    defaults:
      'Valores predefinidos: 3 L de água por pessoa e 1 L por cão por dia, 2 000 kcal por adulto e 1 400 por criança. Pode alterar todos. Os artigos sem volume ou valor energético aparecem como «não contados», nunca são estimados.',
  },

  rotate: {
    kicker: 'Rotação e lembretes',
    title: 'O primeiro a entrar é o primeiro a sair. Sem prancheta.',
    lead: 'Cada lote tem a sua data e o seu lugar. O MyPrepstock diz o que usar a seguir e o que repor, com tempo, para que as reservas sejam consumidas e não deitadas fora.',
    ladderTitle: 'Três lembretes e depois um aviso claro',
    ladder: [
      { badge: '90 dias', title: 'Altura de planear a reposição', cls: 'b90' },
      { badge: '30 dias', title: 'Use ou troque este mês', cls: 'b30' },
      { badge: '7 dias', title: 'Use esta semana', cls: 'b7' },
      { badge: 'Expirado', title: 'Assinalado com clareza, nunca escondido', cls: 'bx' },
    ],
    cards: [
      {
        title: 'Usar os mais antigos primeiro',
        body: 'Vários lotes do mesmo produto, cada um com a sua data. Um toque ordena a lista para que o stock mais antigo seja sempre o próximo a sair.',
      },
      {
        title: 'A água tem dois relógios',
        body: 'As garrafas seladas seguem a data do rótulo. Os jerricans e depósitos que encheu em casa contam a partir da data de enchimento e voltam para reencher de 6 em 6 meses.',
      },
      {
        title: 'Revisão do kit, duas vezes por ano',
        body: 'De seis em seis meses, uma lista curta para todo o kit e para a mochila: quantidades, datas, água, pilhas, medicamentos.',
      },
      {
        title: 'Lembretes que não precisam de rede',
        body: 'As notificações são agendadas no próprio dispositivo. Nenhum servidor as envia, por isso chegam mesmo quando a eletricidade ou a rede falham.',
      },
    ],
    notifApp: 'MyPrepstock',
    notifTime: '09:00',
    notifTitle: '2 artigos para usar esta semana',
    notifBody: 'Leite UHT meio-gordo 1 L e Bolachas Maria 200 g expiram dentro de 7 dias.',
  },

  privacy: {
    kicker: 'Sem ligação, privado, seu',
    title: 'Ninguém sabe o que tem guardado, nem onde.',
    lead: 'Um inventário das suas reservas não é coisa que se entregue a um serviço na nuvem. O MyPrepstock não tem conta nem servidor: a lista inteira vive no seu dispositivo e funciona sem qualquer ligação.',
    cards: [
      { title: 'Funciona com a rede em baixo', body: 'Inventário, painel, leitura de códigos de barras, lista de validades e lembretes correm no dispositivo. Não é preciso sinal, nesse dia ou noutro qualquer.' },
      { title: 'Sem conta, sem servidor', body: 'Sem registo, sem endereço de email, sem palavra-passe, sem servidor de sincronização. Não guardamos nada seu, por isso não há nada que nos possam roubar, divulgar ou exigir.' },
      { title: 'Sem rastreio', body: 'Sem estatísticas de utilização, sem SDK de publicidade, sem relatórios enviados às escondidas. O mesmo vale para este site.' },
    ],
    ledgerTitle: 'O que sai do seu dispositivo',
    ledgerOn: 'Uma coisa, e só quando lê um código de barras novo.',
    ledgerOff: 'Absolutamente nada.',
    rows: [
      ['O seu inventário e as quantidades', 'Fica no dispositivo'],
      ['Locais de armazenamento', 'Fica no dispositivo'],
      ['Tamanho do agregado e objetivos', 'Fica no dispositivo'],
      ['Ficheiros de exportação e folha impressa', 'Criados por si, enviados só para onde os enviar'],
      ['Cópia de segurança automática', 'No armazenamento privado da aplicação. No iPhone, faz parte da sua cópia de segurança do dispositivo, se a usar'],
    ],
    lookupRow: 'Número do código de barras',
    lookupOn: 'Enviado ao Open Food Facts para obter o nome do produto',
    lookupOff: 'Não é enviado. Escreve o nome à mão',
    switchLabel: 'Pesquisa de produtos',
    switchHint: 'O mesmo interruptor existe nas definições da aplicação.',
    more: 'Ler a política de privacidade',
  },

  open: {
    kicker: 'Código aberto',
    title: 'Código auditável. Sem precisar da Google.',
    lead: 'Uma promessa de privacidade não devia depender de confiança. O MyPrepstock é publicado sob a licença GPL-3.0, por isso qualquer pessoa pode ler o código, compilá-lo e verificar o que faz.',
    points: [
      { title: 'GPL-3.0', body: 'O código continua livre. Uma permissão adicional autoriza a distribuição em lojas de aplicações.' },
      { title: 'Android sem Google', body: 'A versão Android não precisa de Play Services, Firebase nem notificações push da Google. Foi feita para correr em sistemas como GrapheneOS, CalyxOS e LineageOS.' },
      { title: 'Zapstore', body: 'As versões Android são assinadas e distribuídas via Nostr através da Zapstore.' },
      { title: 'Gratuito, sem condições', body: 'Sem publicidade, sem subscrição, sem conta. A aplicação inteira é gratuita.' },
    ],
    platformsTitle: 'Onde vai funcionar',
    platforms: [
      { name: 'iPhone', where: 'App Store', status: 'Em breve' },
      { name: 'Android', where: 'Zapstore', status: 'Em breve' },
      { name: 'Web', where: 'Aplicação web instalável', status: 'Em breve' },
    ],
    cta: 'Ler o código no GitHub',
  },

  extras: {
    kicker: 'Feito para uma despensa a sério',
    title: 'Mais do que comida e água.',
    items: [
      { title: 'Um inventário em papel', body: 'Imprima o inventário completo numa folha PDF limpa para a porta da despensa ou para a mochila. Funciona quando nenhum dispositivo funciona.' },
      { title: 'Exportar para os seus ficheiros', body: 'Guarde tudo num ficheiro que controla: pen USB, disco cifrado, onde confiar. Importe-o noutro dispositivo.' },
      { title: 'Mochilas e locais', body: 'Despensa, cave, garagem, carro, mochila de emergência. O mesmo produto pode estar em vários sítios, cada lote com a sua data.' },
      { title: 'Combustível, pilhas, medicamentos, primeiros socorros', body: 'Cada artigo tem categoria, quantidade, local, notas e uma data de validade opcional, com uma lista de essenciais para o que não é comida.' },
      { title: 'Os animais também contam', body: 'Cães e gatos têm os seus próprios objetivos de água e comida.' },
      { title: 'Ler ou escrever', body: 'A leitura de códigos de barras é rápida, e o que não tem código adiciona-se à mão com os mesmos poucos toques.' },
    ],
  },

  looks: {
    kicker: 'Idiomas e temas',
    title: 'Em português and in English. Claro e escuro.',
    lead: 'A aplicação segue o idioma e o aspeto do telemóvel, ou pode escolhê-los. Esta página faz o mesmo: experimente os botões no topo.',
    captionA: 'English · Light',
    captionB: 'Português · Escuro',
  },

  faq: {
    kicker: 'Perguntas',
    title: 'Convém saber',
    items: [
      {
        q: 'Quando fica disponível?',
        a: 'O MyPrepstock ainda está em desenvolvimento e não foi lançado. Vai chegar à App Store, para iPhone, e à Zapstore, para Android, com uma aplicação web instalável. Siga o projeto no GitHub para saber quando sair.',
      },
      {
        q: 'Quanto vai custar?',
        a: 'Nada. A aplicação é gratuita e de código aberto, sem publicidade, sem subscrição e sem conta.',
      },
      {
        q: 'Funciona mesmo sem internet nenhuma?',
        a: 'Sim. Ver e editar o inventário, ler códigos de barras, o painel, a lista de validades e os lembretes funcionam sem ligação. Só a pesquisa do nome de um código nunca lido precisa de rede, e pode sempre escrever o nome.',
      },
      {
        q: 'Que dados saem do meu telemóvel?',
        a: 'Apenas o número do código de barras de um produto que leia, enviado ao Open Food Facts para obter o nome. Pode desligar essa pesquisa nas definições. A aplicação nunca envia o inventário, as quantidades ou os locais para lado nenhum.',
      },
      {
        q: 'Há sincronização ou cópia na nuvem?',
        a: 'Não há sincronização nem servidor nosso. A aplicação guarda uma cópia de segurança automática no seu armazenamento privado. No iPhone, essa cópia é incluída na sua cópia de segurança do dispositivo (iCloud ou computador), se a tiver ativa; no Android, passa apenas por transferência direta de dispositivo para dispositivo para um telemóvel novo, nunca para o Google Drive nem para qualquer cópia na nuvem. Para uma cópia portátil que controla, exporte um ficheiro. O inventário em papel fica como último recurso.',
      },
      {
        q: 'Posso definir um objetivo de 30 ou 90 dias?',
        a: 'Sim. O objetivo é um número de dias à sua escolha, e o painel mostra a cobertura face a esse objetivo, com a lista do que falta.',
      },
      {
        q: 'Como são calculados os «dias de cobertura»?',
        a: 'A partir do seu agregado. A água necessária por dia é pessoas × litros por pessoa, mais os animais. A comida conta-se em quilocalorias por adulto e por criança. A cobertura é o menor dos dois valores, e a aplicação diz qual acaba primeiro. Os artigos sem volume ou valor energético aparecem como «não contados», em vez de serem estimados.',
      },
      {
        q: 'Dá para registar coisas que não são comida?',
        a: 'Sim: combustível, pilhas, medicamentos, primeiros socorros, artigos para animais e tudo o mais que guardar, cada um com quantidade, local, notas e uma data opcional. Só a água e a comida contam para os dias de cobertura; o resto alimenta a lista de essenciais e os lembretes.',
      },
      {
        q: 'Corre em GrapheneOS ou noutros telemóveis sem Google?',
        a: 'É um requisito do projeto. A versão Android não usa os Google Play Services, e os lembretes são notificações locais, não notificações push da Google.',
      },
    ],
  },

  final: {
    title: 'As suas reservas, contadas e dentro da validade.',
    lead: 'Em breve na App Store e na Zapstore. Siga o projeto para saber quando estiver pronto.',
    cta: 'Seguir no GitHub',
    cta2: 'Dúvidas? Veja o apoio',
  },

  footer: {
    tagline: 'As suas reservas de emergência, contadas, rodadas e prontas. Sem ligação.',
    project: 'Projeto',
    help: 'Ajuda',
    legal: 'Legal',
    github: 'GitHub',
    issues: 'Comunicar um problema',
    support: 'Apoio',
    contact: 'Contacto',
    privacy: 'Política de privacidade',
    licence: 'Licença (GPL-3.0)',
    off: `Os nomes dos produtos vêm do <a href="${OFF}" rel="noopener">Open Food Facts</a>, disponível sob a <a href="https://opendatacommons.org/licenses/odbl/1-0/" rel="noopener">Open Database License</a>.`,
    free: 'O MyPrepstock é gratuito e de código aberto. Não há publicidade nem rastreio, na aplicação ou neste site.',
    marks: 'App Store é uma marca de serviço da Apple Inc. O MyPrepstock é um projeto independente.',
    copyright: 'Contribuidores do MyPrepstock. Código sob GPL-3.0.',
  },

  legal: {
    updated: 'Última atualização',
    updatedDate: '24 de novembro de 2026',
    draft: 'Rascunho: esta política tem de ser revista pelo responsável do projeto antes do lançamento.',
    back: 'Voltar à página inicial',
  },

  privacyPage: {
    metaTitle: 'Política de privacidade · MyPrepstock',
    metaDescription:
      'O MyPrepstock guarda o inventário apenas no seu dispositivo. Sem conta, sem estatísticas, sem cookies. O único pedido de rede, opcional, é a pesquisa de códigos de barras no Open Food Facts.',
    title: 'Política de privacidade',
    intro:
      'O MyPrepstock foi feito para que não tenhamos os seus dados. Esta página explica, em linguagem simples, o que a aplicação e este site fazem.',
    summaryTitle: 'Em resumo',
    summary: [
      'A aplicação guarda o inventário no seu dispositivo. Não há conta nem servidor nosso.',
      'Não há estatísticas de utilização, publicidade nem rastreadores, na aplicação ou neste site.',
      'O único dado que a aplicação pode enviar é um número de código de barras, ao Open Food Facts, e pode desligar essa função.',
      'Este site não usa cookies.',
    ],
    sections: [
      {
        h: 'Quem é responsável',
        p: [
          'O MyPrepstock é um projeto de código aberto. Para qualquer questão sobre privacidade, escreva para <a href="mailto:hello@myprepstock.com">hello@myprepstock.com</a>.',
        ],
      },
      {
        h: 'A aplicação',
        p: [
          '<strong>Os seus dados ficam no dispositivo.</strong> Artigos, quantidades, locais, datas de validade, tamanho do agregado, objetivos e definições são guardados no armazenamento local da aplicação, no seu telemóvel ou navegador. Não os recebemos nem os podemos ver.',
          '<strong>Sem conta.</strong> A aplicação nunca pede nome, endereço de email ou palavra-passe.',
          '<strong>Sem estatísticas.</strong> A aplicação não contém código de análise, publicidade ou rastreio, nem SDK de terceiros que enviem dados para fora do dispositivo.',
          '<strong>As notificações são locais.</strong> Os lembretes de validade e de revisão do kit são agendados pela aplicação no seu dispositivo. Não passam por nenhum servidor de notificações.',
          '<strong>Câmara.</strong> A câmara é usada apenas para ler códigos de barras. As imagens são processadas no dispositivo e não são guardadas nem enviadas.',
          '<strong>Cópia de segurança automática e cópias do dispositivo.</strong> A aplicação guarda uma cópia de segurança automática do inventário no seu armazenamento privado. No iPhone, essa cópia é incluída na sua cópia de segurança do iPhone (iCloud ou computador), se a tiver ativa; essa cópia pertence-lhe e é gerida pela Apple na sua conta Apple, não por nós. No Android, a cópia passa apenas por transferência direta de dispositivo para dispositivo para um telemóvel novo. Nunca é enviada para o Google Drive nem para qualquer outra cópia de segurança na nuvem.',
          '<strong>Ficheiros de exportação.</strong> Quando exporta o inventário ou imprime a folha de inventário, o ficheiro é criado no seu dispositivo e vai apenas para onde o enviar através do menu de partilha.',
        ],
      },
      {
        h: 'Pesquisa de códigos de barras (opcional)',
        p: [
          `Este é o único pedido de rede que a aplicação faz. Quando lê um código de barras que a aplicação ainda não conhece, esta pede o nome do produto ao <a href="${OFF}" rel="noopener">Open Food Facts</a>. O pedido contém o número do código de barras e, como em qualquer pedido pela internet, o seu endereço IP e um identificador genérico da aplicação chegam aos servidores deles. Não contém nada sobre si, o seu agregado ou o seu inventário.`,
          'Os resultados ficam guardados no dispositivo, para que o mesmo produto não seja pesquisado duas vezes.',
          'Pode desligar a pesquisa de produtos nas definições da aplicação. A leitura continua a funcionar e os produtos novos são nomeados à mão.',
          'O Open Food Facts é um projeto independente sem fins lucrativos. O tratamento que dá aos pedidos está descrito na sua <a href="https://world.openfoodfacts.org/privacy" rel="noopener">política de privacidade</a>.',
        ],
      },
      {
        h: 'Lojas de aplicações',
        p: [
          'Se instalar a aplicação a partir da App Store da Apple ou da Zapstore, a loja trata o seu descarregamento ao abrigo da respetiva política de privacidade. As gorjetas opcionais no iOS são processadas pelas compras na aplicação da Apple; a Apple trata do pagamento e não recebemos quaisquer dados de pagamento.',
        ],
      },
      {
        h: 'Este site',
        p: [
          '<strong>Sem cookies, sem estatísticas.</strong> O myprepstock.com não define cookies, não usa ferramentas de análise e não carrega nada de terceiros. Os tipos de letra e os scripts são servidos por este site.',
          '<strong>A sua escolha de tema.</strong> Se usar o botão claro/escuro, a escolha fica guardada no armazenamento local do seu navegador. Nunca sai do navegador.',
          '<strong>Alojamento.</strong> O site está alojado na Vercel Inc. Como qualquer serviço de alojamento, a Vercel trata os dados técnicos necessários para entregar as páginas, como o endereço IP, o tipo de navegador e a hora do pedido, e mantém registos de servidor por razões de segurança e fiabilidade. Consulte a <a href="https://vercel.com/legal/privacy-policy" rel="noopener">política de privacidade da Vercel</a>.',
          '<strong>Ligações.</strong> As ligações para o GitHub, o Open Food Facts e as lojas de aplicações levam a sites com políticas próprias.',
        ],
      },
      {
        h: 'Email',
        p: [
          'Se nos escrever, usamos o seu endereço e a sua mensagem apenas para responder, e guardamos a conversa só enquanto for necessária.',
        ],
      },
      {
        h: 'Os seus direitos',
        p: [
          'Ao abrigo do RGPD, tem o direito de aceder aos seus dados pessoais, de os retificar ou apagar, de limitar o tratamento ou de se opor a ele, e de apresentar reclamação à autoridade de proteção de dados (em Portugal, a CNPD). Como o inventário nunca sai do seu dispositivo, é o próprio utilizador quem o controla: desinstalar a aplicação, ou limpar os dados dela, apaga tudo. Para dados tratados pela Vercel ou pelo Open Food Facts, pode contactá-los diretamente ou escrever-nos para o endereço acima.',
        ],
      },
      {
        h: 'Alterações',
        p: [
          'Se a aplicação vier a ter uma função opcional de sincronização ou cópia de segurança, será de adesão voluntária e esta política será atualizada antes do lançamento. O histórico desta página é público no repositório do projeto.',
        ],
      },
    ],
  },

  supportPage: {
    metaTitle: 'Apoio · MyPrepstock',
    metaDescription: 'Ajuda com o MyPrepstock: perguntas frequentes, como comunicar um problema no GitHub e como contactar o projeto.',
    title: 'Apoio',
    intro: 'O MyPrepstock é um pequeno projeto de código aberto. Veja aqui como encontrar respostas e como falar connosco.',
    contactTitle: 'Fale connosco',
    issuesTitle: 'Comunicar um erro ou sugerir uma ideia',
    issuesBody: 'As issues do GitHub são o caminho mais rápido. Indique se usa iPhone, Android ou a web, a versão da aplicação e o que fez antes de o problema aparecer.',
    issuesCta: 'Abrir as issues no GitHub',
    emailTitle: 'Email',
    emailBody: 'Prefere email, ou tem uma questão de privacidade? Escreva-nos. A resposta pode demorar alguns dias.',
    faqTitle: 'Perguntas frequentes',
    faq: [
      {
        q: 'A aplicação já está disponível?',
        a: 'Ainda não. Vai chegar à App Store e à Zapstore, com uma aplicação web instalável. Siga o repositório no GitHub para saber as novidades.',
      },
      {
        q: 'Um código de barras não foi reconhecido. E agora?',
        a: 'Nem todos os produtos estão no Open Food Facts, e a primeira pesquisa precisa de ligação. Escreva o nome à mão; a aplicação lembra-se dele na próxima vez. Também pode adicionar o produto ao Open Food Facts e ajudar outras pessoas.',
      },
      {
        q: 'Não estou a receber lembretes.',
        a: 'Confirme que as notificações do MyPrepstock estão autorizadas nas definições do telemóvel e que os lembretes estão ligados na aplicação, em Definições → Lembretes. Os lembretes são agendados no dispositivo e não precisam de ligação.',
      },
      {
        q: 'Como mudo para um telemóvel novo?',
        a: 'Use Definições → Exportar para guardar um ficheiro, passe-o para o telemóvel novo e use Importar. Não há conta nem cópia em servidor, por isso guarde uma exportação em lugar seguro.',
      },
      {
        q: 'Perdi o telemóvel. Conseguem recuperar o meu inventário?',
        a: 'Não. Nunca temos os seus dados, por isso não os podemos recuperar. Se tinha uma cópia de segurança do iPhone, restaurá-la num iPhone novo traz de volta os dados da aplicação. Caso contrário, o ficheiro de exportação é a sua cópia de segurança.',
      },
      {
        q: 'Como posso ajudar?',
        a: 'Comunique problemas, sugira melhorias, ajude a traduzir ou contribua com código no GitHub.',
      },
    ],
  },

  notFound: {
    title: 'Página não encontrada',
    body: 'Essa página não está na prateleira.',
    cta: 'Voltar à página inicial',
  },

  github: GITHUB,
};

export default pt;
