// Simplified Chinese strings (你, often impersonal). Terms follow the app's glossary (docs/i18n/glossary-zh-Hans.md):
// 到期 (never 保质期 or 有效期), 够用N天, 换水, 批次, 必备物品, 家庭, 应急包.
// Keep this file and en.ts in step: every key exists in both.
import type en from './en';

const GITHUB = 'https://github.com/TheIcarusWings/MyPrepstock';
const OFF = 'https://world.openfoodfacts.org';

const zh: typeof en = {
  code: 'zh',
  htmlLang: 'zh-Hans',
  ogLocale: 'zh_CN',
  name: '简体中文',
  short: '中文',
  // No space between a number and its measure word in Chinese.
  sp: '',

  meta: {
    title: 'MyPrepstock：一眼看清你的储备能撑多久',
    description:
      '免费的应急物资库存工具：长期存放的食物、储备用水、燃料、药品和应急包。轮换提醒，以及储备够用的天数。完全离线，无需账号，你的库存数据绝不会发送给我们。',
    ogAlt: 'MyPrepstock。够用5天：水最先用完。',
  },

  a11y: {
    skip: '跳到正文',
    home: 'MyPrepstock 首页',
    mainNav: '主导航',
    footerNav: '页脚',
    theme: '颜色主题',
    themeToLight: '切换到浅色主题',
    themeToDark: '切换到深色主题',
    language: '语言',
    menu: '菜单',
  },

  nav: {
    how: '使用方法',
    readiness: '储备情况',
    privacy: '隐私',
    open: '开源',
    faq: '常见问题',
    follow: '在 GitHub 上关注',
  },

  where: {
    label: '物资放在哪里',
    home: '家里',
    bag: '应急包',
    note: '两个地方，一份库存：存放在家里的，和装在门边应急包里的。',
  },

  hero: {
    eyebrow: '应急储备的库存工具',
    title: '一眼看清你的储备能撑多久。',
    lead:
      'MyPrepstock 是一款库存工具，用来管理长期存放的食物、储备用水、燃料、药品、电池和应急包。它记录你有什么、放在哪里、什么时候该轮换，并算出你的储备够用几天。完全离线，无需账号。你的库存数据绝不会发送给我们，也不会发送到我们的任何服务器。',
    cta: '在 GitHub 上关注',
    cta2: '看看怎么用',
    soon: '即将登陆 App Store 和 Zapstore。',
    free: '免费 · 开源 · 离线',
    demoTitle: '试一试：点一件物品',
    demoHint: '点一件装备，看看概览有什么变化。每一件都展示了应用如何记录它。',
    reset: '重新开始',
    scanned: '已记录',
    announceAdded: '已添加：{name}，{qty}。够用{days}天。',
    announceReset: '货架已恢复为初始库存。',
    tagEmpty: '点一件物品，查看它的记录',
    tagLabels: ['数量', '位置', '日期', '计入'],
  },

  // Strings shown inside the app mockups. They follow the app's Chinese copy.
  app: {
    dashboard: '概览',
    offline: '离线',
    household: '2位成人、1个孩子、1只狗 · 目标7天',
    overall: '整体储备',
    coveredFor: '够用',
    days: '天',
    day: '天',
    dayForms: { one: '天', few: '天', many: '天', other: '天' },
    ofTarget: '你的目标是7天',
    waterFirst: '水最先用完。食物还够用{n}天。',
    foodFirst: '食物最先用完。水还够用{n}天。',
    coverage: '储备情况',
    water: '水',
    food: '食物',
    dogFood: '狗粮',
    dogDetail: '3 kg，每天250 g',
    essentials: '必备物品',
    essentialsDetail: '8项清单',
    targetMet: '已达到7天的目标。',
    metShort: '已达标',
    of: '/',
    shortFmt: '还差{amount}',
    notYet: '未添加',
    added: '已添加',
    tabs: ['概览', '库存', '扫描', '到期', '设置'],
    waterFormula: '3人 × 3 L + 1只狗 × 1 L = 每天10 L',
    foodFormula: '2位成人 × 2,000 + 1个孩子 × 1,400 = 每天5,400 kcal',
    scan: '扫描',
    cameraPreview: '摄像头实时画面',
    pointAt: '对准包装上的条码',
    readAuto: '会自动识别，无需点按。',
    scanOffline:
      '离线也能扫描。你扫描过的商品会从这部手机上自动填写；新商品可以手动命名，稍后再补全。',
    enterManually: '手动输入条码',
    addItem: '添加物品',
    productChip: '矿泉水 1.5 L',
    expiryQ: '什么时候到期？',
    expiryHint: '点选月份，日期默认为该月月底。',
    quick: [
      ['+6个月', '2027年5月'],
      ['+1年', '2027年11月'],
      ['+2年', '2028年11月'],
    ],
    months: ['1月', '2月', '3月', '4月', '5月', '6月', '7月', '8月', '9月', '10月', '11月', '12月'],
    noExpiry: '无到期日',
    exactDate: '精确日期',
    expiryChip: '2027年11月',
    qtyQ: '有多少？',
    qtyHint: '填写这次要存放的数量。',
    bottles: '瓶',
    changeUnit: '更改单位',
    qtyNote: '12瓶 = 18 L，约够你家用1.8天的水。',
    done: '完成',
    usualPlace: '放入车库，这是该商品通常存放的位置。',
    expiring: '即将到期',
    expiringSub: '未来90天内有8个批次待处理',
    byUrgency: '按紧急程度',
    oldestFirst: '先用最旧的',
    grpExpired: '已过期',
    grp7: '7天内',
    grp30: '30天内',
    grp90: '90天内',
    rows: {
      paracetamol: ['对乙酰氨基酚 500 mg', '20片 · 浴室', '24天前', '2026年10月31日'],
      milk: ['UHT 半脱脂牛奶 1 L', '2盒 · 储藏室', '4天', '2026年11月28日'],
      biscuits: ['玛丽饼干 200 g', '1包 · 储藏室', '6天', '2026年11月30日'],
      jerrican: ['储水桶 10 L（自装）', '2个 · 20 L · 车库', '18天后换水', '2026年12月12日'],
      bars: ['谷物棒', '6根 · 储藏室', '21天', '2026年12月15日'],
      pasta: ['意大利面 500 g', '5包中的2包 · 储藏室', '37天', '2026年12月31日'],
      peach: ['糖水桃子 820 g', '3罐中的1罐 · 储藏室', '68天', '2027年1月31日'],
    },
  },
  // Items on the hero rack. Water and food add up to the dashboard: 52.5 L and 32,480 kcal.
  items: {
    water: { name: '瓶装水 1.5 L', qty: '15瓶', short: '瓶装水', place: '储藏室', date: '到期：2027年3月', counts: '+22.5 L 水' },
    jerrican: { name: '储水桶 10 L，自行灌装', qty: '3个', short: '储水桶', place: '车库', date: '换水期限：2026年12月12日', counts: '+30 L 水' },
    cans: { name: '罐头食品', qty: '20罐', short: '罐头', place: '储藏室', date: '最早的：2027年1月', counts: '+14,000 kcal' },
    buckets: { name: '大米和豆子，密封桶装', qty: '5 kg', short: '食物桶', place: '地窖', date: '到期：2030年6月', counts: '+18,480 kcal' },
    aid: { name: '急救包', qty: '1个', short: '急救包', place: '门厅柜', date: '检查期限：2027年2月', counts: '必备物品，已计入' },
    radio: { name: '手摇收音机和头灯', qty: '收音机1台、头灯1个、5号电池8节', short: '收音机和灯', place: '应急包', date: '电池：2029年8月', counts: '必备物品：电池收音机' },
    stove: { name: '露营炉和燃气', qty: '炉子1个、气罐4个', short: '炉子和燃气', place: '车库', date: '无到期日', counts: '必备物品，已计入' },
    bag: { name: '应急包', qty: '1个包，23件物品', short: '应急包', place: '门厅', date: '每6个月检查一次', counts: '必备物品：内有哨子' },
    dog: { name: '狗粮 3 kg', qty: '1袋', short: '狗粮', place: '车库', date: '到期：2027年2月', counts: '够狗吃12天' },
  },

  problem: {
    kicker: '问题所在',
    title: '数不清的储备，只是一种猜测。',
    lead: '新的一箱被推到旧的一箱前面。一年之后，日期和数量都成了猜测。',
    points: [
      {
        title: '轮换总会松懈',
        body: '先进先出，要等到新的一箱被推到旧的一箱前面为止。后排的罐头悄悄过期，等你发现时已经没用了。',
      },
      {
        title: '够用几天，只是大致估计',
        body: '这是四个人加一只狗的30天用水，还是只有十一天？摆满的货架让人安心。到底够用多久，只有算一算才知道。',
      },
      {
        title: '表格会过时，云端应用会泄露',
        body: '表格只在你写下的那一天是准确的。云端库存应用更糟：它把你存了什么、存在哪里的清单放到别人的服务器上。',
      },
    ],
    rackAlt: '一个钢制货架：上层是瓶装水、储水桶和背包；中层是罐头、露营炉、气罐和食物桶；下层是急救包、收音机、头灯、写字板和一袋狗粮。',
  },

  how: {
    kicker: '使用方法',
    title: '记录一箱物资，只需几秒。',
    lead: '边存放边回答，一次一个问题。无需填表，也不需要信号。',
    steps: [
      {
        n: '1',
        title: '扫描条码',
        body: '把摄像头对准包装。商品名称会自动查找，扫描过的商品无需联网也能识别。',
        note: '没有条码？可以手动命名。',
      },
      {
        n: '2',
        title: '点选到期月份',
        body: '大多数标签只标明年月，所以点一下就够了。药品可以填精确日期，耐存的物品可以选“无到期日”。',
        note: '自装的水会改为询问灌装日期。',
      },
      {
        n: '3',
        title: '填写数量',
        body: '数一数这次要存放的数量。你马上就能看到它对你家的价值：12瓶，约1.8天的水。',
        note: '物品会放到该商品通常存放的位置，之后随时可以修改。',
      },
    ],
    stepLabel: '步骤',
  },

  ready: {
    kicker: '够用天数',
    title: '对照你设定的目标，看够用几天。',
    lead: '设定你的家庭情况和目标：72小时、两周、30天、90天。MyPrepstock 会算出你每天需要的水和食物、储备能撑多久，以及哪一项最先用完。',
    coveredFor: '够用',
    days: '天',
    day: '天',
    dayForms: { one: '天', few: '天', many: '天', other: '天' },
    target: '目标是{n}天',
    calcTitle: '用你自己的数字算一算',
    calcHint: '你在这里输入的内容不会被保存，也不会发送到任何地方。',
    adults: '成人',
    children: '孩子',
    dogs: '狗',
    fewer: '减少一个：{label}',
    more: '增加一个：{label}',
    targetLabel: '目标',
    targets: [['3', '72小时'], ['14', '14天'], ['30', '30天'], ['90', '90天']],
    waterStored: '储备用水',
    foodStored: '储备食物',
    water: '水',
    food: '食物',
    perDayFmt: '每天{v}',
    shortByFmt: '还差{v}',
    surplus: '已达标',
    waterFirst: '水最先用完。',
    foodFirst: '食物最先用完。',
    both: '水和食物会同时用完。',
    met: '已达到目标。',
    tankLabel: '水箱：已装到目标的{pct}%',
    gapsTitle: '它还会列出缺口',
    gaps: [
      ['再添加17.5 L水', '例如12瓶1.5 L的瓶装水'],
      ['再添加5,320 kcal食物', '大约够你家多吃一天'],
      ['缺少2项必备物品', '电池收音机 · 哨子'],
    ],
    defaults:
      '默认值：每人每天3 L水，每只狗每天1 L；每位成人2,000 kcal，每个孩子1,400 kcal。所有数字都可以由你修改。没有容量或热量数据的物品会列为“未计入”，绝不靠猜测。',
  },

  rotate: {
    kicker: '轮换与提醒',
    title: '先用最旧的，不用纸质清单。',
    lead: '每个批次都有自己的日期和位置，点一下就能排序，让最旧的库存排在最前面。密封瓶装水以标签上的日期为准；你自己灌装的容器每6个月提醒换一次水。提醒在设备上安排，因此不需要网络。',
    ladderTitle: '三次提醒，然后是清晰的标记',
    ladder: [
      { badge: '90天', title: '该计划补货了', cls: 'b90' },
      { badge: '30天', title: '本月内用掉或更换', cls: 'b30' },
      { badge: '7天', title: '本周内用掉', cls: 'b7' },
      { badge: '已过期', title: '清楚标明，绝不隐藏', cls: 'bx' },
    ],
    notifApp: 'MyPrepstock',
    notifTime: '09:00',
    notifTitle: '本周有2件物品需要用掉',
    notifBody: 'UHT 半脱脂牛奶 1 L 和玛丽饼干 200 g 将在7天内到期。',
  },

  privacy: {
    kicker: '离线、私密、归你所有',
    title: '库存只留在这台设备上。',
    lead: '你的物资清单不该交给云服务。MyPrepstock 没有账号，也没有服务器：整份清单都在你的设备上，完全无需联网也能使用。',
    cards: [
      { title: '断网也能用', body: '库存、概览、条码扫描、即将到期的清单和提醒都在设备上运行。不管是关键时刻还是平常，都不需要信号。' },
      { title: '无账号，无服务器', body: '无需注册，没有电子邮箱，没有密码，也没有同步服务器。我们永远收不到库存数据，所以没有任何清单可以交出。' },
      { title: '无追踪', body: '没有统计分析，没有广告 SDK，没有往外报告的崩溃日志。本网站也是如此。' },
    ],
    ledgerTitle: '哪些内容会离开你的设备',
    ledgerOn: '只针对这部手机没见过的条码发出一次请求（数月后才会再次发送）。条码号码和应用的语言会发给 Open Food Facts，同时附带你的 IP 地址和网络请求通常附带的技术数据。库存不会。',
    ledgerOff: '什么都不发送。',
    rows: [
      ['你的库存和数量', '留在设备上'],
      ['存放位置', '留在设备上'],
      ['家庭人数和目标', '留在设备上'],
      ['导出的文件和打印的清单', '由你创建，只发送到你指定的地方'],
      ['自动安全副本', '存放在应用的私有存储中。在 iPhone 上，如果你使用设备备份，它会包含在你自己的设备备份里'],
    ],
    lookupRow: '条码号码',
    lookupOn: '连同应用的语言、名称和版本、你的 IP 地址以及网络请求通常附带的技术数据发送给 Open Food Facts，用来查找商品名称',
    lookupOff: '不发送。请手动命名商品',
    switchLabel: '商品查询',
    switchHint: '应用的设置里有同样的开关。',
    more: '阅读隐私政策',
  },

  open: {
    kicker: '开源',
    title: '发布时开源。无需 Google。',
    lead: '隐私承诺不该靠口头相信。MyPrepstock 发布时将以 GPL-3.0 许可证公开，任何人都可以阅读代码、自行构建，并检查它做了什么。代码仓库暂未公开。',
    points: [
      { title: 'GPL-3.0', body: '源代码将以 GPL-3.0 公开，并始终保持自由。一项额外许可允许通过应用商店分发。' },
      { title: '无需 Google 的 Android', body: 'Android 版不需要 Play 服务、Firebase 或 Google 推送。它为 GrapheneOS、CalyxOS 和 LineageOS 等系统而设计。' },
      { title: 'Zapstore', body: 'Android 版本经过签名，通过 Zapstore 在 Nostr 上分发。' },
      { title: '免费使用', body: '没有广告，没有订阅，没有账号。' },
    ],
    platformsTitle: '将支持的平台',
    platforms: [
      { name: 'iPhone', where: 'App Store', status: '即将推出' },
      { name: 'Android', where: 'Zapstore', status: '即将推出' },
      { name: '网页', where: '可安装的网页应用', status: '即将推出' },
    ],
    cta: '在 GitHub 上阅读代码',
  },

  extras: {
    kicker: '为真正的储藏室而设计',
    title: '纸质清单和导出文件。',
    items: [
      { title: '纸质清单', body: '把整个库存打印成一张清晰的 PDF，贴在储藏室门上或放进应急包。设备都不能用时，它依然有用。' },
      { title: '导出到你自己的文件', body: '把所有内容保存为由你掌控的文件：U 盘、加密硬盘，存在你信任的地方。再导入到另一台设备。' },
    ],
  },

  faq: {
    kicker: '常见问题',
    title: '值得了解',
    items: [
      {
        q: '什么时候能用上？',
        a: 'MyPrepstock 仍在开发中，尚未发布。它将登陆 iPhone 的 App Store 和 Android 的 Zapstore，同时提供可安装的网页应用。发布时，本页会通知你。',
      },
      {
        q: '要花多少钱？',
        a: '使用不收费。没有广告，没有订阅，也没有账号。代码将在发布时以开源方式公开。',
      },
      {
        q: '完全没有网络也能用吗？',
        a: '可以。查看和编辑库存、扫描条码、概览、即将到期的清单和提醒都能离线使用。只有为从未扫描过的条码查询名称时才需要联网，你也可以改为手动输入名称。',
      },
      {
        q: '手机上的哪些数据会发出去？',
        a: '这部手机没见过的商品条码，会连同应用的语言、名称和版本、你的 IP 地址以及网络请求通常附带的技术数据发送给 Open Food Facts。你可以关闭它，改为手动输入名称。库存、数量和位置不在这次请求之中。在 iPhone 上，如果你开启了备份，你自己的设备备份仍可能包含应用的数据。',
      },
      {
        q: '有云同步或云备份吗？',
        a: '没有同步，也没有我们的服务器。应用会在自己的私有存储中保留一份自动安全副本。在 iPhone 上，如果你开启了备份，该副本会包含在你自己的设备备份（iCloud 或电脑）中；在 Android 上，它只能通过设备到设备的直接传输迁移到新手机，绝不会发送到 Google 云端硬盘或任何云备份。如果想要由你掌控的便携备份，请导出一个文件。可打印的纸质清单则是最后的保障。',
      },
      {
        q: '可以设定30天或90天的目标吗？',
        a: '可以。目标是你自己选择的天数，概览会对照目标显示你的储备情况，并列出缺口。',
      },
      {
        q: '“够用天数”是怎么算出来的？',
        a: '根据你的家庭情况计算。每天需要的水是人数 × 每人用水升数，再加上宠物。食物按每位成人和每个孩子的千卡数计算。你的储备取两者中较少的一项，应用会指出哪一项最先用完。没有容量或热量数据的物品会列为“未计入”，而不是靠猜。',
      },
      {
        q: '除了食物，还能记录别的东西吗？',
        a: '可以：燃料、电池、药品、急救用品、宠物用品，以及你存放的任何其他物品，每一项都可以记录数量、位置、备注和可选的日期。只有水和食物计入够用天数；其余内容会进入必备物品清单和提醒。',
      },
      {
        q: '能在 GrapheneOS 或其他没有 Google 的手机上运行吗？',
        a: '这是一项设计要求。Android 版不使用 Google Play 服务，提醒是本地通知，而不是 Google 推送。',
      },
    ],
  },

  final: {
    title: '你的储备，清点清楚，在有效期内。',
    lead: '即将登陆 App Store 和 Zapstore。',
    cta: '在 GitHub 上关注',
    cta2: '有疑问？查看支持',
  },

  footer: {
    tagline: '你的应急物资，清点、轮换、随时可用。离线运行。',
    project: '项目',
    help: '帮助',
    legal: '法律信息',
    github: 'GitHub',
    issues: '报告问题',
    support: '支持',
    contact: '联系我们',
    privacy: '隐私政策',
    licence: '许可证（GPL-3.0）',
    off: `商品名称来自 <a href="${OFF}" rel="noopener">Open Food Facts</a>，依据 <a href="https://opendatacommons.org/licenses/odbl/1-0/" rel="noopener">Open Database License</a> 提供。`,
    free: 'MyPrepstock 免费使用，代码将在发布时以 GPL-3.0 公开。无论在应用里还是在本网站上，都没有广告，也没有追踪。',
    marks: 'App Store 是 Apple Inc. 的服务标记。MyPrepstock 是一个独立项目。',
    copyright: 'MyPrepstock 贡献者。代码将以 GPL-3.0 发布。',
  },

  legal: {
    updated: '最后更新',
    updatedDate: '2026年11月27日',
    draft: '草稿：本政策在上线前必须由项目所有者审阅。',
    back: '返回首页',
  },

  privacyPage: {
    metaTitle: '隐私政策 · MyPrepstock',
    metaDescription:
      'MyPrepstock 只把你的库存保存在你的设备上。没有账号，没有统计分析，没有 Cookie。唯一可选的网络请求，是向 Open Food Facts 查询条码。',
    title: '隐私政策',
    intro:
      'MyPrepstock 的设计原则，是让我们不持有你的数据。本页用通俗的语言说明应用和本网站会做什么。',
    summaryTitle: '简而言之',
    summary: [
      '应用把你的库存保存在你的设备上。没有账号，也没有我们的服务器。',
      '应用和本网站都没有统计分析、广告或追踪器。',
      '应用唯一的查询，是把条码号码、应用的语言、名称和版本以及网络请求通常附带的技术数据发给 Open Food Facts，而且你可以关闭它。',
      '本网站不设置 Cookie。',
    ],
    sections: [
      {
        h: '谁来负责',
        p: [
          'MyPrepstock 是一个独立项目，代码将在发布时以开源方式公开。如有任何隐私方面的问题，请写信至 <a href="mailto:hello@myprepstock.com">hello@myprepstock.com</a>。',
        ],
      },
      {
        h: '应用',
        p: [
          '<strong>你的数据留在你的设备上。</strong>物品、数量、位置、到期日、家庭人数、目标和设置，都保存在应用于你的手机或浏览器中的本地存储里。我们既收不到，也看不到。',
          '<strong>无需账号。</strong>应用从不要求姓名、电子邮箱或密码。',
          '<strong>没有统计分析。</strong>应用不含任何统计分析、广告或追踪代码，也没有会把数据发出设备的第三方 SDK。',
          '<strong>通知是本地的。</strong>到期提醒和储备检查提醒由应用在你的设备上安排，不经过推送服务器。',
          '<strong>摄像头。</strong>摄像头只用于读取条码，以及在你需要时读取标签上的能量和重量。图像在设备上处理，不会被保存，也不会被发送。',
          '<strong>安全副本与设备备份。</strong>应用会在其私有存储中保留一份你库存的自动安全副本。在 iPhone 上，如果你启用了备份，该副本会包含在你自己的 iPhone 备份（iCloud 或电脑）中；该备份归你所有，由 Apple 在你的 Apple 账户下处理，而不是由我们处理。在 Android 上，该副本只能通过设备到设备的直接传输迁移到新手机，绝不会发送到 Google 云端硬盘或任何其他云备份。',
          '<strong>导出文件。</strong>当你导出库存或打印库存清单时，文件在你的设备上生成，只会发送到你通过分享面板指定的地方。',
        ],
      },
      {
        h: '条码查询（可选）',
        p: [
          `除了加载网页版应用自身的文件（见下文“网页版应用”），这是应用发出的唯一网络请求。当你扫描一个应用没见过的条码时，应用会向 <a href="${OFF}" rel="noopener">Open Food Facts</a> 询问商品名称。该请求包含条码号码、应用的语言、名称和版本，以及所需商品信息的字段列表（在手机应用中，名称和版本放在一个同时注明通用联系地址的标识符里）。与任何互联网请求一样，你的 IP 地址和通常的技术数据会到达对方的服务器；在网页版应用中，还包括你浏览器自身的标识符和首选语言。请求中没有任何关于你的家庭或你的库存的信息。`,
          '查询结果保存在你的设备上，因此同一件商品在数月内不会被再次查询：Open Food Facts 没有收录的条码会在 30 天后再试一次，已收录的商品在保存的信息满 180 天时更新一次。',
          '你可以在应用的设置中关闭商品查询。扫描仍然可用，新商品需要你手动命名。',
          '<strong>网页版应用。</strong>如果你在浏览器中使用 MyPrepstock，它的文件从 app.myprepstock.com 加载，该网站由 Vercel Inc. 托管。与任何网站托管服务一样，Vercel 会收到这些请求的技术数据，例如你的 IP 地址、浏览器类型和时间，并为安全和可靠性保留服务器日志。其中从不包含你的库存。除此之外，手机应用不会从 Vercel 加载任何内容。唯一的例外是“读取标签”的识别数据：在 Android 上（以及在 iPhone 上遇到其内置识别不支持的标签语言时），首次读取标签时会从 app.myprepstock.com 下载一次。这次下载只是普通的文件请求，不会发送任何关于你或你的库存的信息。',
          'Open Food Facts 是一个独立的非营利项目。它对请求的处理方式，见其<a href="https://world.openfoodfacts.org/privacy" rel="noopener">隐私政策</a>。',
        ],
      },
      {
        h: '应用商店',
        p: [
          '如果你从 Apple App Store 或 Zapstore 安装应用，商店会依据其自身的隐私政策处理你的下载。iOS 上的可选打赏通过 Apple 的应用内购买处理；付款由 Apple 负责，我们不会收到任何付款信息。',
        ],
      },
      {
        h: '本网站',
        p: [
          '<strong>没有 Cookie，没有统计分析。</strong>myprepstock.com 不设置 Cookie，不使用统计分析，也不从第三方加载任何内容。字体和脚本都由本站提供。',
          '<strong>你选择的主题。</strong>如果你使用浅色/深色切换，你的选择会记在浏览器的本地存储中，绝不会离开你的浏览器。',
          '<strong>托管。</strong>本站由 Vercel Inc. 托管。与任何网站托管商一样，Vercel 会处理传送页面所需的技术数据，例如你的 IP 地址、浏览器类型和请求时间，并为安全与可靠性保留服务器日志。请参阅 <a href="https://vercel.com/legal/privacy-policy" rel="noopener">Vercel 的隐私政策</a>。',
          '<strong>链接。</strong>指向 Open Food Facts、许可证文本和应用商店的链接，会带你前往有各自政策的网站。',
        ],
      },
      {
        h: '电子邮件',
        p: [
          '如果你给我们写信，我们只会用你的地址和邮件内容来回复，并且只在必要的期限内保留往来记录。',
        ],
      },
      {
        h: '你的权利',
        p: [
          '根据 GDPR，你有权访问、更正或删除个人数据，限制或反对对其的处理，并向你的数据保护机构投诉（在葡萄牙为 CNPD）。由于你的库存从不离开你的设备，你可以直接掌控它：删除应用或清除其数据，就会移除所有内容。对于 Vercel 或 Open Food Facts 持有的数据，你可以联系它们，或通过上述地址联系我们。',
        ],
      },
      {
        h: '变更',
        p: [
          '如果应用将来增加可选的同步或备份功能，它将是用户主动选择开启的，并且本政策会在其发布前更新。代码公开后，本页的修改历史将在项目的代码仓库中公开。',
        ],
      },
    ],
  },

  supportPage: {
    metaTitle: '支持 · MyPrepstock',
    metaDescription: 'MyPrepstock 帮助：常见问题，以及如何联系项目。',
    title: '支持',
    intro: 'MyPrepstock 是一个小型独立项目。这里说明如何找到答案，以及如何联系我们。',
    contactTitle: '联系我们',
    issuesTitle: '报告错误或提出想法',
    issuesBody: '通过 GitHub Issues 最快。请说明你使用的是 iPhone、Android 还是网页版，应用的版本号，以及出问题之前你做了什么。',
    issuesCta: '打开 GitHub Issues',
    emailTitle: '电子邮件',
    emailBody: '更想发电子邮件，或有隐私方面的问题？请给我们写信。回复可能需要几天时间。',
    faqTitle: '常见问题',
    faq: [
      {
        q: '应用现在能用了吗？',
        a: '还不能。它将登陆 App Store 和 Zapstore，同时提供可安装的网页应用。发布时，本网站会通知你。',
      },
      {
        q: '条码没识别出来，怎么办？',
        a: '并非每件商品都收录在 Open Food Facts，而且首次查询需要联网。请手动输入名称；应用会记住，下次就不用再输入。你也可以把这件商品添加到 Open Food Facts，帮助其他人。',
      },
      {
        q: '我收不到提醒。',
        a: '请检查手机设置中是否允许 MyPrepstock 发送通知，以及应用内“设置 → 提醒”里提醒是否已开启。提醒在设备上安排，不需要联网。',
      },
      {
        q: '怎样换到新手机？',
        a: '使用“设置 → 导出”保存一个文件，把它转到新手机，再使用“导入”。没有账号，服务器上也没有副本，所以请把导出文件保存在安全的地方。',
      },
      {
        q: '我的手机丢了。你们能恢复我的库存吗？',
        a: '不能。我们从未拥有你的数据，因此无法恢复。如果你有 iPhone 备份，把它恢复到新的 iPhone 上，应用的数据就会回来。否则，导出的文件就是你的备份。',
      },
      {
        q: '我怎样才能帮上忙？',
        a: '目前，请把想法、更正或你发现的问题写信告诉我们。代码公开后，你就可以在 GitHub 上报告问题、帮忙翻译和参与贡献。',
      },
    ],
  },

  notFound: {
    title: '找不到页面',
    body: '这个页面不在货架上。',
    cta: '返回首页',
  },

  github: GITHUB,
};

export default zh;
