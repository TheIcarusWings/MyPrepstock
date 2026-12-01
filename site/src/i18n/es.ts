// Spanish strings (tú). Terms follow the app's Spanish glossary (docs/i18n/glossary-es.md).
// Keep this file and en.ts in step: every key exists in both.
import type en from './en';

const GITHUB = 'https://github.com/TheIcarusWings/MyPrepstock';
const OFF = 'https://es.openfoodfacts.org';

const es: typeof en = {
  code: 'es',
  htmlLang: 'es',
  ogLocale: 'es_ES',
  name: 'Español',
  short: 'ES',
  sp: ' ',

  meta: {
    title: 'MyPrepstock: sabe cuánto van a durar tus reservas',
    description:
      'Un inventario gratuito para suministros de emergencia: despensa de larga duración, agua almacenada, combustible, medicamentos y mochilas de emergencia. Recordatorios de rotación y días cubiertos. Totalmente sin conexión, sin cuenta, y tu inventario nunca se nos envía.',
    ogAlt: 'MyPrepstock. Cubierto para 5 días: el agua se acaba primero.',
  },

  a11y: {
    skip: 'Saltar al contenido',
    home: 'Inicio de MyPrepstock',
    mainNav: 'Principal',
    footerNav: 'Pie de página',
    theme: 'Tema de color',
    themeToLight: 'Cambiar al tema claro',
    themeToDark: 'Cambiar al tema oscuro',
    language: 'Idioma',
    menu: 'Menú',
  },

  nav: {
    how: 'Cómo funciona',
    readiness: 'Preparación',
    privacy: 'Privacidad',
    open: 'Código abierto',
    faq: 'Preguntas',
    follow: 'Seguir en GitHub',
  },

  where: {
    label: 'Dónde están las reservas',
    home: 'En casa',
    bag: 'Mochila',
    note: 'Dos lugares, un solo inventario: lo que está guardado en casa y lo que va en la mochila junto a la puerta.',
  },

  hero: {
    eyebrow: 'Inventario para la preparación',
    title: 'Sabe cuánto van a durar tus reservas.',
    lead:
      'MyPrepstock es un inventario para una despensa de larga duración, agua almacenada, combustible, medicamentos, pilas y mochilas de emergencia. Registra lo que tienes, dónde está y cuándo rotarlo, y calcula tus días cubiertos. Totalmente sin conexión. Sin cuenta. Tu inventario nunca se envía a nosotros ni a ningún servidor nuestro.',
    cta: 'Seguir en GitHub',
    cta2: 'Ver cómo funciona',
    soon: 'Próximamente en App Store y Zapstore.',
    free: 'Gratis · código abierto · sin conexión',
    demoTitle: 'Pruébalo: toca un artículo',
    demoHint: 'Toca una pieza del equipo y mira el resumen. Cada una muestra cómo la registra la app.',
    reset: 'Empezar de nuevo',
    scanned: 'Registrado',
    announceAdded: 'Añadido: {name}, {qty}. Cubierto para {days} días.',
    announceReset: 'Estantería restablecida al stock inicial.',
    tagEmpty: 'Toca un artículo para ver su ficha',
    tagLabels: ['Cant.', 'Lugar', 'Fecha', 'Cuenta como'],
  },

  // Strings shown inside the app mockups. They follow the app's Spanish copy.
  app: {
    dashboard: 'Resumen',
    offline: 'Sin conexión',
    household: '2 adultos, 1 niño, 1 perro · objetivo de 7 días',
    overall: 'Preparación general',
    coveredFor: 'Cubierto para',
    days: 'días',
    day: 'día',
    dayForms: { one: 'día', few: 'días', many: 'días', other: 'días' },
    ofTarget: 'de tu objetivo de 7 días',
    waterFirst: 'El agua se acaba primero. La comida duraría {n} días.',
    foodFirst: 'La comida se acaba primero. El agua duraría {n} días.',
    coverage: 'Cobertura',
    water: 'Agua',
    food: 'Comida',
    dogFood: 'Comida para perros',
    dogDetail: '3 kg a 250 g al día',
    essentials: 'Imprescindibles',
    essentialsDetail: 'Lista de 8 artículos',
    targetMet: 'Tu objetivo de 7 días está cumplido.',
    metShort: 'objetivo cumplido',
    of: 'de',
    shortFmt: 'faltan {amount}',
    notYet: 'Sin añadir',
    added: 'Añadido',
    tabs: ['Resumen', 'Inventario', 'Escanear', 'Caducidad', 'Ajustes'],
    waterFormula: '3 personas × 3 L + 1 perro × 1 L = 10 L al día',
    foodFormula: '2 adultos × 2.000 + 1 niño × 1.400 = 5.400 kcal al día',
    scan: 'Escanear',
    cameraPreview: 'Vista previa de la cámara',
    pointAt: 'Apunta al código de barras del envase',
    readAuto: 'Se lee solo. No hace falta tocar.',
    scanOffline:
      'El escaneo funciona sin conexión. Los productos que ya escaneaste se rellenan desde este teléfono. Uno nuevo puede nombrarse a mano y completarse después.',
    enterManually: 'Escribir el código a mano',
    addItem: 'Añadir artículo',
    productChip: 'Agua mineral 1,5 L',
    expiryQ: '¿Cuándo caduca?',
    expiryHint: 'Toca un mes. El día se fija a finales de ese mes.',
    quick: [
      ['+6 m', 'may 2027'],
      ['+1 año', 'nov 2027'],
      ['+2 años', 'nov 2028'],
    ],
    months: ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'],
    noExpiry: 'Sin caducidad',
    exactDate: 'Fecha exacta',
    expiryChip: 'nov 2027',
    qtyQ: '¿Cuántos?',
    qtyHint: 'Cuenta lo que guardas ahora.',
    bottles: 'botellas',
    changeUnit: 'Cambiar unidad',
    qtyNote: '12 botellas = 18 L, unos 1,8 días de agua para tu hogar.',
    done: 'Listo',
    usualPlace: 'Va al garaje, el lugar habitual de este producto.',
    expiring: 'Caducidades',
    expiringSub: '8 lotes por atender en los próximos 90 días',
    byUrgency: 'Por urgencia',
    oldestFirst: 'Usar primero lo más antiguo',
    grpExpired: 'Caducados',
    grp7: 'En 7 días',
    grp30: 'En 30 días',
    grp90: 'En 90 días',
    rows: {
      paracetamol: ['Paracetamol 500 mg', '20 comprimidos · Baño', 'hace 24 días', '31 oct 2026'],
      milk: ['Leche UHT semidesnatada 1 L', '2 briks · Despensa', '4 días', '28 nov 2026'],
      biscuits: ['Galletas María 200 g', '1 paquete · Despensa', '6 días', '30 nov 2026'],
      jerrican: ['Bidón 10 L (llenado en casa)', '2 envases · 20 L · Garaje', 'Rellenar en 18 días', '12 dic 2026'],
      bars: ['Barritas de cereales', '6 barritas · Despensa', '21 días', '15 dic 2026'],
      pasta: ['Espaguetis 500 g', '2 de 5 paquetes · Despensa', '37 días', '31 dic 2026'],
      peach: ['Melocotón en almíbar 820 g', '1 de 3 latas · Despensa', '68 días', '31 ene 2027'],
    },
  },
  // Items on the hero rack. Water and food add up to the dashboard: 52,5 L and 32.480 kcal.
  items: {
    water: { name: 'Agua embotellada 1,5 L', qty: '15 botellas', short: 'Agua embotellada', place: 'Despensa', date: 'Caduca mar 2027', counts: '+22,5 L de agua' },
    jerrican: { name: 'Bidón 10 L, llenado en casa', qty: '3 envases', short: 'Bidones', place: 'Garaje', date: 'Rellenar antes del 12 dic 2026', counts: '+30 L de agua' },
    cans: { name: 'Conservas', qty: '20 latas', short: 'Conservas', place: 'Despensa', date: 'La más antigua: ene 2027', counts: '+14.000 kcal' },
    buckets: { name: 'Arroz y alubias, cubos sellados', qty: '5 kg', short: 'Cubos de comida', place: 'Sótano', date: 'Caduca jun 2030', counts: '+18.480 kcal' },
    aid: { name: 'Botiquín de primeros auxilios', qty: '1 botiquín', short: 'Botiquín', place: 'Armario del recibidor', date: 'Revisar antes de feb 2027', counts: 'Imprescindible, ya contado' },
    radio: { name: 'Radio de manivela y linterna frontal', qty: '1 radio, 1 linterna, 8 pilas AA', short: 'Radio y luz', place: 'Mochila de emergencia', date: 'Pilas: ago 2029', counts: 'Imprescindible: radio a pilas' },
    stove: { name: 'Hornillo de camping y gas', qty: '1 hornillo, 4 cartuchos', short: 'Hornillo y gas', place: 'Garaje', date: 'Sin caducidad', counts: 'Imprescindible, ya contado' },
    bag: { name: 'Mochila de emergencia', qty: '1 mochila, 23 artículos', short: 'Mochila de emergencia', place: 'Recibidor', date: 'Revisar cada 6 meses', counts: 'Imprescindible: lleva el silbato' },
    dog: { name: 'Comida para perros 3 kg', qty: '1 saco', short: 'Comida para perros', place: 'Garaje', date: 'Caduca feb 2027', counts: '12 días para el perro' },
  },

  problem: {
    kicker: 'El problema',
    title: 'Unas reservas que no puedes contar son una suposición.',
    lead: 'Una caja nueva se coloca delante de una vieja. Un año después, la fecha y la cantidad son una suposición.',
    points: [
      {
        title: 'La rotación se descuida',
        body: 'Lo primero que entra es lo primero que sale, hasta que una caja nueva se coloca delante de una vieja. Las latas del fondo caducan y las encuentras cuando ya no sirve de nada.',
      },
      {
        title: 'Los días cubiertos son un cálculo a ojo',
        body: '¿Son 30 días de agua para cuatro personas y un perro, o once? Las estanterías llenas tranquilizan. Solo la aritmética dice cuánto duran.',
      },
      {
        title: 'Las hojas de cálculo se quedan atrás, las apps en la nube hablan',
        body: 'Una hoja de cálculo es correcta el día en que la escribes. Un inventario en la nube es peor: pone en el servidor de otro una lista de lo que guardas y dónde.',
      },
    ],
    rackAlt: 'Una estantería de acero con agua embotellada, bidones y una mochila arriba; latas, un hornillo de camping, cartuchos de gas y cubos de comida en el medio; un botiquín, una radio, una linterna frontal, un portapapeles y un saco de comida para perros abajo.',
  },

  how: {
    kicker: 'Cómo funciona',
    title: 'Registrar una caja lleva segundos.',
    lead: 'Una pregunta cada vez, mientras guardas las cosas. Sin formularios que rellenar y sin necesidad de cobertura.',
    steps: [
      {
        n: '1',
        title: 'Escanea el código de barras',
        body: 'Apunta la cámara al envase. El nombre del producto se busca por ti, y lo que ya hayas escaneado se reconoce sin conexión.',
        note: '¿Sin código de barras? Ponle nombre a mano.',
      },
      {
        n: '2',
        title: 'Toca el mes de caducidad',
        body: 'La mayoría de las etiquetas solo indican mes y año, así que basta un toque. Hay fechas exactas para los medicamentos, y «Sin caducidad» para lo que se conserva.',
        note: 'El agua llenada en casa pide la fecha de llenado.',
      },
      {
        n: '3',
        title: 'Di cuántos hay',
        body: 'Cuenta lo que guardas. Ves enseguida lo que vale para tu hogar: 12 botellas, unos 1,8 días de agua.',
        note: 'Va al lugar habitual del producto. Cámbialo cuando quieras.',
      },
    ],
    stepLabel: 'Paso',
  },

  ready: {
    kicker: 'Días cubiertos',
    title: 'Días cubiertos, frente al objetivo que tú fijas.',
    lead: 'Indica tu hogar y tu objetivo: 72 horas, dos semanas, 30 días, 90 días. MyPrepstock calcula el agua y la comida que necesitas al día, cuánto durarían tus reservas y qué se acaba primero.',
    coveredFor: 'Cubierto para',
    days: 'días',
    day: 'día',
    dayForms: { one: 'día', few: 'días', many: 'días', other: 'días' },
    target: 'de un objetivo de {n} días',
    calcTitle: 'Haz tus propias cuentas',
    calcHint: 'Nada de lo que escribas aquí se guarda ni se envía a ninguna parte.',
    adults: 'Adultos',
    children: 'Niños',
    dogs: 'Perros',
    fewer: 'Uno menos: {label}',
    more: 'Uno más: {label}',
    targetLabel: 'Objetivo',
    targets: [['3', '72 h'], ['14', '14 días'], ['30', '30 días'], ['90', '90 días']],
    waterStored: 'Agua almacenada',
    foodStored: 'Comida almacenada',
    water: 'Agua',
    food: 'Comida',
    perDayFmt: '{v} al día',
    shortByFmt: 'faltan {v}',
    surplus: 'objetivo cumplido',
    waterFirst: 'El agua se acaba primero.',
    foodFirst: 'La comida se acaba primero.',
    both: 'El agua y la comida se acaban a la vez.',
    met: 'Objetivo cumplido.',
    tankLabel: 'Depósito de agua: lleno al {pct} % del objetivo',
    gapsTitle: 'También lista las carencias',
    gaps: [
      ['Añade 17,5 L de agua', 'Por ejemplo 12 botellas de 1,5 L'],
      ['Añade 5.320 kcal de comida', 'Aproximadamente un día más para tu hogar'],
      ['Faltan 2 imprescindibles', 'Radio a pilas · Silbato'],
    ],
    defaults:
      'Valores por defecto: 3 L de agua por persona y 1 L por perro al día, 2.000 kcal por adulto y 1.400 por niño. Todas las cifras puedes cambiarlas. Los artículos sin volumen ni valor energético se listan como «sin contar», nunca se estiman.',
  },

  rotate: {
    kicker: 'Rotación y recordatorios',
    title: 'Lo más antiguo primero, sin lista en papel.',
    lead: 'Cada lote lleva su propia fecha y su lugar, y un toque ordena la lista para que lo más antiguo sea lo siguiente en salir. El agua sellada sigue la fecha de la etiqueta; los envases que llenaste tú mismo vuelven cada 6 meses para rellenarse. Los recordatorios se programan en el dispositivo, así que no necesitan red.',
    ladderTitle: 'Tres recordatorios y después un aviso claro',
    ladder: [
      { badge: '90 días', title: 'Hora de planear la reposición', cls: 'b90' },
      { badge: '30 días', title: 'Úsalo o cámbialo este mes', cls: 'b30' },
      { badge: '7 días', title: 'Úsalo esta semana', cls: 'b7' },
      { badge: 'Caducado', title: 'Marcado con claridad, nunca oculto', cls: 'bx' },
    ],
    notifApp: 'MyPrepstock',
    notifTime: '09:00',
    notifTitle: '2 artículos para usar esta semana',
    notifBody: 'La leche UHT semidesnatada 1 L y las galletas María 200 g caducan en menos de 7 días.',
  },

  privacy: {
    kicker: 'Sin conexión, privado, tuyo',
    title: 'El inventario se queda en este dispositivo.',
    lead: 'Un inventario de tus suministros no es algo que haya que entregar a un servicio en la nube. MyPrepstock no tiene cuenta ni servidor: toda la lista vive en tu dispositivo y funciona sin ninguna conexión.',
    cards: [
      { title: 'Funciona con la red caída', body: 'El inventario, el resumen, el escaneo de códigos de barras, la lista de caducidades y los recordatorios funcionan en el dispositivo. No hace falta cobertura, ni el día que importa ni ningún otro.' },
      { title: 'Sin cuenta, sin servidor', body: 'Sin registro, sin correo electrónico, sin contraseña, sin servidor de sincronización. Nunca recibimos el inventario, así que no tenemos ninguna lista que entregar.' },
      { title: 'Sin rastreo', body: 'Sin analítica, sin SDK de publicidad, sin informes de fallos que llamen a casa. Lo mismo vale para este sitio web.' },
    ],
    ledgerTitle: 'Qué sale de tu dispositivo',
    ledgerOn: 'Una petición, para un código de barras que este teléfono no ha visto (repetida solo al cabo de meses). El número y el idioma de la app van a Open Food Facts, con tu dirección IP y los datos técnicos habituales de una petición web. El inventario, no.',
    ledgerOff: 'Nada en absoluto.',
    rows: [
      ['Tu inventario y las cantidades', 'Se queda en el dispositivo'],
      ['Lugares de almacenamiento', 'Se queda en el dispositivo'],
      ['Tamaño del hogar y objetivos', 'Se queda en el dispositivo'],
      ['Archivos de exportación y la hoja impresa', 'Los creas tú; solo van a donde tú los envías'],
      ['Copia de seguridad automática', 'En el almacenamiento privado de la app. En iPhone forma parte de tu propia copia del dispositivo, si usas una'],
    ],
    lookupRow: 'Número de código de barras',
    lookupOn: 'Se envía a Open Food Facts con el idioma, el nombre y la versión de la app, tu dirección IP y los datos técnicos habituales de una petición web, para encontrar el nombre del producto',
    lookupOff: 'No se envía. Ponle nombre a los productos a mano',
    switchLabel: 'Búsqueda de productos',
    switchHint: 'El mismo interruptor está en los ajustes de la app.',
    more: 'Leer la política de privacidad',
  },

  open: {
    kicker: 'Código abierto',
    title: 'Código abierto en el lanzamiento. Sin necesitar Google.',
    lead: 'No deberías tener que creerte una promesa de privacidad sin más. MyPrepstock se publicará bajo la licencia GPL-3.0 cuando salga, de modo que cualquiera podrá leer el código, compilarlo y comprobar qué hace. El repositorio aún no es público.',
    points: [
      { title: 'GPL-3.0', body: 'El código fuente se publicará bajo la GPL-3.0 y seguirá siendo libre. Un permiso adicional permite la distribución en tiendas de aplicaciones.' },
      { title: 'Android sin Google', body: 'La versión para Android no necesita Play Services, ni Firebase, ni notificaciones push de Google. Está pensada para funcionar en sistemas como GrapheneOS, CalyxOS y LineageOS.' },
      { title: 'Zapstore', body: 'Las versiones para Android se firman y se distribuyen por Nostr a través de Zapstore.' },
      { title: 'Gratis', body: 'Sin anuncios, sin suscripción, sin cuenta.' },
    ],
    platformsTitle: 'Dónde funcionará',
    platforms: [
      { name: 'iPhone', where: 'App Store', status: 'Próximamente' },
      { name: 'Android', where: 'Zapstore', status: 'Próximamente' },
      { name: 'Web', where: 'App web instalable', status: 'Próximamente' },
    ],
    cta: 'Leer el código en GitHub',
  },

  extras: {
    kicker: 'Pensado para un trastero de verdad',
    title: 'Un inventario en papel y un archivo de exportación.',
    items: [
      { title: 'Un inventario en papel', body: 'Imprime todo el inventario como una hoja PDF limpia para la puerta del trastero o la mochila de emergencia. Funciona cuando ningún dispositivo lo hace.' },
      { title: 'Exporta a tus propios archivos', body: 'Guarda todo en un archivo que controlas: memoria USB, unidad cifrada, donde confíes. Impórtalo en otro dispositivo.' },
    ],
  },

  faq: {
    kicker: 'Preguntas',
    title: 'Conviene saber',
    items: [
      {
        q: '¿Cuándo podré tenerla?',
        a: 'MyPrepstock todavía está en desarrollo y no se ha publicado. Llegará a App Store para iPhone y a Zapstore para Android, junto con una app web instalable. Esta página dirá cuándo salga.',
      },
      {
        q: '¿Cuánto costará?',
        a: 'Nada por usarla. Sin anuncios, sin suscripción y sin cuenta. El código se publicará como código abierto en el lanzamiento.',
      },
      {
        q: '¿Funciona sin nada de internet?',
        a: 'Sí. Ver y editar tu inventario, escanear códigos de barras, el resumen, la lista de caducidades y los recordatorios funcionan sin conexión. Solo la búsqueda del nombre de un código de barras que nunca has escaneado necesita conexión, y puedes escribir el nombre en su lugar.',
      },
      {
        q: '¿Qué datos salen de mi teléfono?',
        a: 'El código de barras de un producto que este teléfono no ha visto, enviado a Open Food Facts con el idioma, el nombre y la versión de la app, tu dirección IP y los datos técnicos habituales de una petición web. Puedes desactivarlo y escribir el nombre. El inventario, las cantidades y los lugares no van en esa petición. En iPhone, tu propia copia de seguridad del dispositivo aún puede incluir los datos de la app si tienes la copia activada.',
      },
      {
        q: '¿Hay sincronización o copia de seguridad en la nube?',
        a: 'No hay sincronización ni servidor nuestro. La app guarda una copia de seguridad automática en su propio almacenamiento privado. En iPhone, esa copia se incluye en tu propia copia del dispositivo (iCloud o un ordenador) si la tienes activada; en Android solo se traslada mediante una transferencia directa de dispositivo a dispositivo a un teléfono nuevo, nunca a Google Drive ni a ninguna copia en la nube. Para una copia portátil que controles, exporta un archivo. Un inventario imprimible en papel queda como último recurso.',
      },
      {
        q: '¿Puedo fijar un objetivo de 30 o 90 días?',
        a: 'Sí. El objetivo es un número de días que eliges tú, y el resumen muestra tu cobertura frente a él, con las carencias listadas.',
      },
      {
        q: '¿Cómo se calculan los «días cubiertos»?',
        a: 'A partir de tu hogar. El agua necesaria al día es personas × litros por persona, más las mascotas. La comida se cuenta en kilocalorías por adulto y por niño. Tu cobertura es la menor de las dos, y la app dice cuál se acaba primero. Los artículos sin volumen ni valor energético se listan como «sin contar» en lugar de estimarse.',
      },
      {
        q: '¿Puede registrar cosas que no son comida?',
        a: 'Sí: combustible, pilas, medicamentos, primeros auxilios, cosas para mascotas y cualquier otra cosa que guardes, cada una con cantidad, lugar, notas y una fecha opcional. Solo el agua y la comida cuentan para los días cubiertos; el resto alimenta la lista de imprescindibles y los recordatorios.',
      },
      {
        q: '¿Funciona en GrapheneOS u otros teléfonos sin Google?',
        a: 'Es un requisito de diseño. La versión para Android no usa Google Play Services, y los recordatorios son notificaciones locales en lugar de notificaciones push de Google.',
      },
    ],
  },

  final: {
    title: 'Tus reservas, contadas y al día.',
    lead: 'Próximamente en App Store y Zapstore.',
    cta: 'Seguir en GitHub',
    cta2: '¿Preguntas? Ver soporte',
  },

  footer: {
    tagline: 'Tus suministros de emergencia, contados, rotados y listos. Sin conexión.',
    project: 'Proyecto',
    help: 'Ayuda',
    legal: 'Legal',
    github: 'GitHub',
    issues: 'Informar de un problema',
    support: 'Soporte',
    contact: 'Contacto',
    privacy: 'Política de privacidad',
    licence: 'Licencia (GPL-3.0)',
    off: `Los nombres de los productos proceden de <a href="${OFF}" rel="noopener">Open Food Facts</a>, disponible bajo la <a href="https://opendatacommons.org/licenses/odbl/1-0/" rel="noopener">Open Database License</a>.`,
    free: 'MyPrepstock es gratuito y su código se publicará bajo la GPL-3.0 en el lanzamiento. No hay anuncios ni rastreo, ni en la app ni en este sitio.',
    marks: 'App Store es una marca de servicio de Apple Inc. MyPrepstock es un proyecto independiente.',
    copyright: 'Colaboradores de MyPrepstock. Código que se publicará bajo la GPL-3.0.',
  },

  legal: {
    updated: 'Última actualización',
    updatedDate: '27 de noviembre de 2026',
    draft: 'Borrador: esta política debe ser revisada por el responsable del proyecto antes del lanzamiento.',
    back: 'Volver al inicio',
  },

  privacyPage: {
    metaTitle: 'Política de privacidad · MyPrepstock',
    metaDescription:
      'MyPrepstock guarda tu inventario solo en tu dispositivo. Sin cuenta, sin analítica, sin cookies. La única petición de red opcional es una búsqueda de código de barras en Open Food Facts.',
    title: 'Política de privacidad',
    intro:
      'MyPrepstock está hecho para que no guardemos tus datos. Esta página explica, en lenguaje claro, lo que hacen la app y este sitio web.',
    summaryTitle: 'En resumen',
    summary: [
      'La app guarda tu inventario en tu dispositivo. No hay cuenta ni servidor nuestro.',
      'No hay analítica, anuncios ni rastreadores en la app ni en este sitio web.',
      'La única búsqueda que hace la app envía a Open Food Facts un número de código de barras, el idioma, el nombre y la versión de la app y los datos técnicos habituales de una petición web, y puedes desactivarla.',
      'Este sitio web no instala cookies.',
    ],
    sections: [
      {
        h: 'Quién es el responsable',
        p: [
          'MyPrepstock es un proyecto independiente y su código se publicará como código abierto en el lanzamiento. Para cualquier duda sobre privacidad, escribe a <a href="mailto:hello@myprepstock.com">hello@myprepstock.com</a>.',
        ],
      },
      {
        h: 'La app',
        p: [
          '<strong>Tus datos se quedan en tu dispositivo.</strong> Los artículos, las cantidades, los lugares, las fechas de caducidad, el tamaño del hogar, los objetivos y los ajustes se guardan en el almacenamiento local de la app en tu teléfono o navegador. No los recibimos ni podemos verlos.',
          '<strong>Sin cuenta.</strong> La app nunca pide un nombre, un correo electrónico ni una contraseña.',
          '<strong>Sin analítica.</strong> La app no contiene código de analítica, publicidad ni rastreo, ni SDK de terceros que envíen datos fuera del dispositivo.',
          '<strong>Las notificaciones son locales.</strong> Los recordatorios de caducidad y de revisión del kit los programa la app en tu dispositivo. No pasan por un servidor push.',
          '<strong>Cámara.</strong> La cámara se usa solo para leer códigos de barras y, cuando lo pides, la energía y el peso de una etiqueta. Las imágenes se procesan en el dispositivo y no se guardan ni se envían.',
          '<strong>Copia de seguridad y copias del dispositivo.</strong> La app guarda una copia de seguridad automática de tu inventario en su almacenamiento privado. En iPhone, esa copia se incluye en tu propia copia del iPhone (iCloud o un ordenador) si la tienes activada; esa copia es tuya y la gestiona Apple con tu cuenta de Apple, no nosotros. En Android, la copia solo se traslada mediante una transferencia directa de dispositivo a dispositivo a un teléfono nuevo. Nunca se envía a Google Drive ni a ninguna otra copia en la nube.',
          '<strong>Archivos de exportación.</strong> Cuando exportas tu inventario o imprimes la hoja de inventario, el archivo se crea en tu dispositivo y solo va a donde lo envíes con el menú de compartir.',
        ],
      },
      {
        h: 'Búsqueda de códigos de barras (opcional)',
        p: [
          `Aparte de cargar los propios archivos de la app web (consulta «La app web» más abajo), esta es la única petición de red que hace la app. Cuando escaneas un código de barras que la app no había visto, le pide a <a href="${OFF}" rel="noopener">Open Food Facts</a> el nombre del producto. Esa petición contiene el número del código de barras, el idioma, el nombre y la versión de la app y la lista de datos del producto que se piden (en las apps para teléfono, el nombre y la versión van en un identificador que también indica una dirección de contacto genérica). Como cualquier petición de internet, tu dirección IP y los datos técnicos habituales llegan a sus servidores; en la app web incluyen el identificador de tu navegador y tus idiomas preferidos. No contiene nada sobre tu hogar ni tu inventario.`,
          'Los resultados se guardan en tu dispositivo, de modo que el mismo producto no se vuelve a buscar durante meses: un código que Open Food Facts no conocía se intenta de nuevo a los 30 días, y un producto conocido se actualiza cuando sus datos guardados tienen 180 días.',
          'Puedes desactivar la búsqueda de productos en los ajustes de la app. El escaneo sigue funcionando y los productos nuevos les pones nombre a mano.',
          '<strong>La app web.</strong> Si usas MyPrepstock en un navegador, sus archivos se cargan desde app.myprepstock.com, alojado en Vercel Inc. Como cualquier servicio de alojamiento, Vercel recibe los datos técnicos de esas peticiones, como tu dirección IP, el tipo de navegador y la hora, y guarda registros del servidor por seguridad y fiabilidad. Tu inventario nunca está en ellos. Las apps para teléfono no cargan nada más de Vercel. La única excepción son los datos de lectura de «Leer la etiqueta»: en Android, y en un iPhone para un idioma de etiqueta que su lector integrado no tenga, se descargan una vez de app.myprepstock.com la primera vez que lees una etiqueta. Esa descarga es una simple petición de archivos y no envía nada sobre ti ni sobre tu inventario.',
          'Open Food Facts es un proyecto independiente sin ánimo de lucro. Su tratamiento de las peticiones se describe en su <a href="https://world.openfoodfacts.org/privacy" rel="noopener">política de privacidad</a>.',
        ],
      },
      {
        h: 'Tiendas de aplicaciones',
        p: [
          'Si instalas la app desde Apple App Store o Zapstore, la tienda procesa tu descarga con su propia política de privacidad. Las propinas opcionales en iOS se procesan mediante la compra dentro de la app de Apple; Apple gestiona el pago y nosotros no recibimos ningún dato de pago.',
        ],
      },
      {
        h: 'Este sitio web',
        p: [
          '<strong>Sin cookies, sin analítica.</strong> myprepstock.com no instala cookies, no usa analítica y no carga nada de terceros. Las fuentes y los scripts se sirven desde este sitio.',
          '<strong>Tu elección de tema.</strong> Si usas el interruptor claro/oscuro, tu elección se recuerda en el almacenamiento local de tu navegador. Nunca sale de tu navegador.',
          '<strong>Alojamiento.</strong> El sitio está alojado por Vercel Inc. Como cualquier proveedor de alojamiento, Vercel procesa los datos técnicos necesarios para entregar las páginas, como tu dirección IP, el tipo de navegador y la hora de la petición, y conserva registros del servidor por seguridad y fiabilidad. Consulta <a href="https://vercel.com/legal/privacy-policy" rel="noopener">la política de privacidad de Vercel</a>.',
          '<strong>Enlaces.</strong> Los enlaces a Open Food Facts, al texto de la licencia y a las tiendas de aplicaciones te llevan a sitios con sus propias políticas.',
        ],
      },
      {
        h: 'Correo electrónico',
        p: [
          'Si nos escribes, usamos tu dirección y tu mensaje solo para responder, y conservamos la conversación únicamente el tiempo necesario.',
        ],
      },
      {
        h: 'Tus derechos',
        p: [
          'Según el RGPD tienes derecho a acceder a tus datos personales, rectificarlos o suprimirlos, a limitar su tratamiento o a oponerte a él, y a presentar una reclamación ante tu autoridad de protección de datos (en Portugal, la CNPD). Como tu inventario nunca sale de tu dispositivo, lo controlas directamente: borrar la app o sus datos lo elimina todo. Para los datos que tengan Vercel u Open Food Facts, puedes contactar con ellos o con nosotros en la dirección indicada arriba.',
        ],
      },
      {
        h: 'Cambios',
        p: [
          'Si la app incorpora en el futuro una función opcional de sincronización o copia de seguridad, será voluntaria y esta política se actualizará antes de publicarla. El historial de esta página será público en el repositorio del proyecto cuando se publique el código.',
        ],
      },
    ],
  },

  supportPage: {
    metaTitle: 'Soporte · MyPrepstock',
    metaDescription: 'Ayuda con MyPrepstock: preguntas frecuentes y cómo contactar con el proyecto.',
    title: 'Soporte',
    intro: 'MyPrepstock es un pequeño proyecto independiente. Aquí tienes cómo encontrar respuestas y cómo contactarnos.',
    contactTitle: 'Ponte en contacto',
    issuesTitle: 'Informa de un error o propón una idea',
    issuesBody: 'Las incidencias de GitHub son la vía más rápida. Indica si usas iPhone, Android o la web, qué versión de la app tienes y qué hiciste antes de que apareciera el problema.',
    issuesCta: 'Abrir incidencias en GitHub',
    emailTitle: 'Correo electrónico',
    emailBody: '¿Prefieres el correo, o tienes una duda sobre privacidad? Escríbenos. Las respuestas pueden tardar unos días.',
    faqTitle: 'Preguntas frecuentes',
    faq: [
      {
        q: '¿Ya está disponible la app?',
        a: 'Todavía no. Llegará a App Store y Zapstore, con una app web instalable. Este sitio dirá cuándo salga.',
      },
      {
        q: 'No se reconoció un código de barras. ¿Qué hago?',
        a: 'No todos los productos están en Open Food Facts, y la búsqueda necesita conexión la primera vez. Escribe el nombre a mano; la app lo recuerda para la próxima vez. También puedes añadir el producto a Open Food Facts para ayudar a otros.',
      },
      {
        q: 'No recibo recordatorios.',
        a: 'Comprueba que las notificaciones estén permitidas para MyPrepstock en los ajustes de tu teléfono y que los recordatorios estén activados en la app, en Ajustes → Recordatorios. Los recordatorios se programan en el dispositivo y no necesitan conexión.',
      },
      {
        q: '¿Cómo me paso a un teléfono nuevo?',
        a: 'Usa Ajustes → Exportar para guardar un archivo, llévalo al teléfono nuevo y usa después Importar. No hay cuenta ni copia en un servidor, así que guarda una exportación en un lugar seguro.',
      },
      {
        q: 'He perdido el teléfono. ¿Podéis restaurar mi inventario?',
        a: 'No. Nunca tenemos tus datos, así que no podemos restaurarlos. Si tenías una copia de seguridad del iPhone, restaurarla en un iPhone nuevo recupera los datos de la app. Si no, tu copia de seguridad es un archivo de exportación.',
      },
      {
        q: '¿Cómo puedo ayudar?',
        a: 'Por ahora, escríbenos con ideas, correcciones o problemas que veas. Cuando el código se publique, podrás informar de incidencias, ayudar a traducir y colaborar en GitHub.',
      },
    ],
  },

  notFound: {
    title: 'Página no encontrada',
    body: 'Esa página no está en la estantería.',
    cta: 'Volver al inicio',
  },

  github: GITHUB,
};

export default es;
