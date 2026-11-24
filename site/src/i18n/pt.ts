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
    title: 'MyPrepstock: saiba para quantos dias a sua casa está preparada',
    description:
      'Uma aplicação gratuita e de código aberto para as reservas de emergência de casa. Registe comida, água e medicamentos, receba avisos de validade e veja para quantos dias está coberto. Sem ligação, privada, sem conta.',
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
    eyebrow: 'Reservas de emergência de casa',
    title: 'Saiba para quantos dias a sua casa está preparada.',
    lead:
      'O MyPrepstock regista a comida, a água, os medicamentos e as pilhas que guarda para emergências: o que tem, onde está e quando expira. Funciona sem ligação e sem conta.',
    cta: 'Seguir no GitHub',
    cta2: 'Ver como funciona',
    soon: 'Em breve na App Store e na Zapstore.',
    free: 'Gratuito e de código aberto',
    demoTitle: 'Experimente: leia a prateleira',
    demoHint: 'Toque num artigo da prateleira, ou escolha um aqui, e veja os dias a somar.',
    reset: 'Recomeçar',
    shelfAlt: 'Uma prateleira arrumada com água engarrafada, jerricans, latas, massa, um estojo de primeiros socorros, uma lanterna e um saco de ração para cão.',
    sceneLabel: 'Prateleira interativa. Cada artigo também pode ser lido com os botões abaixo.',
    scanned: 'Lido',
    announceAdded: 'Adicionado: {name}, {qty}. Coberto para {days} dias.',
    announceReset: 'Prateleira reposta. Ainda nada contado.',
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
    nothing: 'Ainda nada contado. Leia um artigo para começar.',
    coverage: 'Cobertura',
    water: 'Água',
    food: 'Comida',
    dogFood: 'Ração para cão',
    dogDetail: '3 kg a 250 g por dia',
    essentials: 'Essenciais',
    essentialsDetail: 'Primeiros socorros, lanterna',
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
    water: { name: 'Água mineral 1,5 L', qty: '15 garrafas', short: 'Água engarrafada' },
    jerrican: { name: 'Jerrican 10 L, enchido em casa', qty: '3 recipientes', short: 'Jerricans' },
    cans: { name: 'Conservas', qty: '20 latas', short: 'Conservas' },
    pasta: { name: 'Massa e arroz', qty: '5 kg', short: 'Massa e arroz' },
    aid: { name: 'Estojo de primeiros socorros', qty: '1 estojo', short: 'Primeiros socorros' },
    light: { name: 'Lanterna e pilhas', qty: '1 lanterna, 8 pilhas', short: 'Lanterna' },
    dog: { name: 'Ração para cão 3 kg', qty: '1 saco', short: 'Ração para cão' },
  },

  problem: {
    kicker: 'O problema',
    title: 'A maioria dos kits de emergência é um armário e um palpite.',
    lead: 'Comprou a água e as latas. Depois a vida continuou e ninguém voltou a olhar para a prateleira.',
    points: [
      {
        title: 'As coisas expiram sem aviso',
        body: 'A lata lá do fundo passou da validade na primavera passada. Ninguém reparou, porque ninguém olha até ao dia em que precisa.',
      },
      {
        title: 'É difícil saber o que é «suficiente»',
        body: 'Aquela água chega para quatro pessoas e um cão? Para três dias, ou para sete? A prateleira não diz.',
      },
      {
        title: 'As listas ficam desatualizadas',
        body: 'Uma folha de cálculo está certa no dia em que é escrita. Deixa de estar da primeira vez que alguém tira um pacote de massa.',
      },
    ],
    ledgerTitle: 'No fundo do armário',
    ledger: [
      ['Pêssego em calda', 'Expirou há 7 meses'],
      ['Paracetamol', 'Expirou há 24 dias'],
      ['Água, 6 garrafas', 'Dias de cobertura: não se sabe'],
      ['Pilhas AA', 'Compradas em… 2021?'],
    ],
    resolve: 'O MyPrepstock transforma o armário numa resposta curta e honesta.',
  },

  how: {
    kicker: 'Como funciona',
    title: 'Uma pergunta de cada vez.',
    lead: 'Adicionar um artigo demora alguns toques, enquanto arruma as compras. Sem formulários para preencher.',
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
    kicker: 'O painel de prontidão',
    title: 'Um número para a casa toda.',
    lead: 'Diga ao MyPrepstock quem vive consigo. Ele calcula a água e a comida necessárias por dia e mostra quanto tempo as suas reservas durariam e o que acaba primeiro.',
    coveredFor: 'Coberto para',
    days: 'dias',
    day: 'dia',
    target: 'de um objetivo de 7 dias',
    calcTitle: 'Experimente outro agregado',
    calcHint: 'As mesmas reservas na prateleira: 52,5 L de água e 32 480 kcal de comida.',
    adults: 'Adultos',
    children: 'Crianças',
    dogs: 'Cães',
    fewer: 'Menos um: {label}',
    more: 'Mais um: {label}',
    water: 'Água',
    food: 'Comida',
    perDay: 'por dia',
    waterFirst: 'A água acaba primeiro.',
    foodFirst: 'A comida acaba primeiro.',
    both: 'A água e a comida acabam ao mesmo tempo.',
    met: 'O objetivo de 7 dias está cumprido.',
    gapsTitle: 'Também mostra o que falta',
    gaps: [
      ['Juntar 17,5 L de água', 'Por exemplo, 12 garrafas de 1,5 L'],
      ['Juntar 5 320 kcal de comida', 'Cerca de mais um dia para o seu agregado'],
      ['Faltam 2 essenciais', 'Rádio a pilhas · Apito'],
    ],
    defaults:
      'Valores predefinidos: 3 L de água por pessoa e 1 L por cão por dia, 2 000 kcal por adulto e 1 400 por criança. Pode alterar todos.',
  },

  rotate: {
    kicker: 'Rotação e lembretes',
    title: 'Use antes de expirar. Reponha antes de precisar.',
    lead: 'Cada lote tem a sua data. O MyPrepstock avisa com tempo, para que as coisas sejam consumidas e não deitadas fora.',
    ladderTitle: 'Três lembretes e depois um aviso claro',
    ladder: [
      { badge: '90 dias', title: 'Altura de planear a reposição', cls: 'b90' },
      { badge: '30 dias', title: 'Use ou troque este mês', cls: 'b30' },
      { badge: '7 dias', title: 'Use esta semana', cls: 'b7' },
      { badge: 'Expirado', title: 'Assinalado com clareza, nunca escondido', cls: 'bx' },
    ],
    cards: [
      {
        title: 'A água tem dois relógios',
        body: 'As garrafas seladas seguem a data do rótulo. Os recipientes que encheu em casa contam a partir da data de enchimento e voltam para reencher de 6 em 6 meses.',
      },
      {
        title: 'Uma revisão do kit duas vezes por ano',
        body: 'De seis em seis meses, uma lista curta: quantidades, datas, água e pilhas. Dez minutos, e fica tratado até à próxima.',
      },
      {
        title: 'Lembretes que ficam no telemóvel',
        body: 'As notificações são agendadas no seu dispositivo. Nenhum servidor as envia, por isso chegam com ou sem ligação.',
      },
    ],
    notifApp: 'MyPrepstock',
    notifTime: '09:00',
    notifTitle: '2 artigos para usar esta semana',
    notifBody: 'Leite UHT meio-gordo 1 L e Bolachas Maria 200 g expiram dentro de 7 dias.',
  },

  privacy: {
    kicker: 'Sem ligação e privado de raiz',
    title: 'O seu inventário só a si diz respeito.',
    lead: 'Não há conta nem servidor com a sua lista. Fica tudo guardado no seu telemóvel e funciona sem ligação.',
    cards: [
      { title: 'Funciona sem ligação', body: 'Inventário, painel, leitura de códigos, lista de validades e lembretes funcionam sem internet. Dá jeito no dia em que a rede falha.' },
      { title: 'Sem conta', body: 'Sem registo, sem endereço de email, sem palavra-passe. Abra a aplicação e comece a ler códigos.' },
      { title: 'Sem rastreio', body: 'Sem estatísticas de utilização, sem SDK de publicidade, sem relatórios enviados às escondidas. O mesmo vale para este site.' },
    ],
    ledgerTitle: 'O que sai do seu dispositivo',
    ledgerOn: 'Uma coisa, e só quando lê um código de barras novo.',
    ledgerOff: 'Absolutamente nada.',
    rows: [
      ['O seu inventário e as quantidades', 'Fica no dispositivo'],
      ['Tamanho do agregado e objetivos', 'Fica no dispositivo'],
      ['Datas de validade e lembretes', 'Fica no dispositivo'],
      ['Ficheiros de exportação', 'Criados por si, guardados onde quiser'],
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
    title: 'Gratuito, de código aberto e amigo dos telemóveis sem Google.',
    lead: 'O MyPrepstock é publicado sob a licença GPL-3.0. Qualquer pessoa pode ler o código, verificar o que faz e ajudar a melhorá-lo. É pago por donativos voluntários, nunca com os seus dados.',
    points: [
      { title: 'GPL-3.0', body: 'O código continua livre. Uma permissão adicional autoriza a distribuição em lojas de aplicações.' },
      { title: 'Sem serviços Google', body: 'A versão Android não precisa de Play Services, Firebase nem notificações push da Google.' },
      { title: 'Zapstore', body: 'As versões Android são assinadas e distribuídas via Nostr através da Zapstore.' },
      { title: 'Donativos, não anúncios', body: 'Sem publicidade e sem subscrições. As gorjetas são opcionais.' },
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
    kicker: 'Também na versão 1',
    title: 'Os pormenores de que um armário a sério precisa.',
    items: [
      { title: 'Locais e lotes', body: 'Despensa, garagem, mochila de emergência. O mesmo produto pode estar em vários sítios, com datas diferentes.' },
      { title: 'Exportar e importar', body: 'Guarde tudo num ficheiro que é seu e recupere-o noutro telemóvel.' },
      { title: 'Folha de inventário para imprimir', body: 'Um PDF limpo para a porta do armário, para quando o telemóvel estiver sem bateria.' },
      { title: 'Os animais também contam', body: 'Cães e gatos têm os seus próprios objetivos de água e comida.' },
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
        a: 'Nada. A aplicação é gratuita, sem publicidade e sem subscrição. Se lhe for útil, poderá deixar uma gorjeta opcional.',
      },
      {
        q: 'Preciso de criar conta?',
        a: 'Não. Não há qualquer registo. O inventário fica guardado no seu dispositivo.',
      },
      {
        q: 'Funciona sem internet?',
        a: 'Sim. Ver e editar o inventário, ler códigos de barras, o painel, a lista de validades e os lembretes funcionam sem ligação. Só a pesquisa do nome de um código nunca lido precisa de rede, e pode sempre escrever o nome.',
      },
      {
        q: 'Que dados saem do meu telemóvel?',
        a: 'Apenas o número do código de barras de um produto que leia, enviado ao Open Food Facts para obter o nome. Pode desligar essa pesquisa nas definições. Mais nada é enviado para lado nenhum.',
      },
      {
        q: 'Como são calculados os «dias cobertos»?',
        a: 'A partir do seu agregado. A água necessária por dia é pessoas × litros por pessoa, mais os animais. A comida conta-se em quilocalorias por adulto e por criança. A cobertura é o menor dos dois valores, e a aplicação diz qual acaba primeiro. Os artigos sem volume ou valor energético aparecem como «não contados», em vez de serem estimados.',
      },
      {
        q: 'Posso passar os dados para outro telemóvel?',
        a: 'Sim, com exportar e importar: a aplicação cria um ficheiro, passa-o como preferir e importa-o no outro dispositivo. A versão 1 não tem sincronização na nuvem.',
      },
      {
        q: 'É uma aplicação para «preppers»?',
        a: 'É para famílias comuns. Muitas autoridades de proteção civil recomendam ter em casa água, comida e bens essenciais para alguns dias. O MyPrepstock ajuda a fazê-lo com calma e a mantê-lo em dia.',
      },
    ],
  },

  final: {
    title: 'Reservas para alguns dias, sempre em ordem.',
    lead: 'Em breve na App Store e na Zapstore. Siga o projeto para saber quando estiver pronto.',
    cta: 'Seguir no GitHub',
    cta2: 'Dúvidas? Veja o apoio',
  },

  footer: {
    tagline: 'Reservas de emergência de casa, prontas quando forem precisas.',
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
    donate: 'O MyPrepstock é gratuito e sustentado por donativos voluntários. Não há publicidade nem rastreio, na aplicação ou neste site.',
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
          '<strong>Ficheiros de exportação.</strong> Quando exporta o inventário ou imprime a folha de inventário, o ficheiro é criado no seu dispositivo. O destino que lhe dá depende de si.',
        ],
      },
      {
        h: 'Pesquisa de códigos de barras (opcional)',
        p: [
          `Quando lê um código de barras que a aplicação ainda não conhece, esta pede o nome do produto ao <a href="${OFF}" rel="noopener">Open Food Facts</a>. O pedido contém o número do código de barras e, como em qualquer pedido pela internet, o seu endereço IP e um identificador genérico da aplicação chegam aos servidores deles. Não contém nada sobre si, o seu agregado ou o seu inventário.`,
          'Os resultados ficam guardados no dispositivo, para que o mesmo produto não seja pesquisado duas vezes.',
          'Pode desligar a pesquisa de produtos nas definições da aplicação. A leitura continua a funcionar e os produtos novos são nomeados à mão.',
          'O Open Food Facts é um projeto independente sem fins lucrativos. O tratamento que dá aos pedidos está descrito na sua <a href="https://world.openfoodfacts.org/privacy" rel="noopener">política de privacidade</a>.',
        ],
      },
      {
        h: 'Lojas de aplicações',
        p: [
          'Se instalar a aplicação a partir da App Store da Apple ou da Zapstore, a loja trata o seu descarregamento ao abrigo da respetiva política de privacidade. As gorjetas opcionais no iOS são processadas pelas compras na aplicação da Apple; não recebemos os seus dados de pagamento.',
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
        a: 'Use Definições → Exportar para guardar um ficheiro, passe-o para o telemóvel novo e use Importar. Não há conta nem cópia na nuvem, por isso guarde uma exportação em lugar seguro.',
      },
      {
        q: 'Perdi o telemóvel. Conseguem recuperar o meu inventário?',
        a: 'Não. Nunca temos os seus dados, por isso não os podemos recuperar. O ficheiro de exportação é a sua cópia de segurança.',
      },
      {
        q: 'Como posso apoiar o projeto?',
        a: 'Comunique problemas, sugira melhorias, ajude a traduzir ou contribua com código no GitHub. Quando a aplicação for lançada, haverá uma forma de deixar uma gorjeta opcional.',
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
