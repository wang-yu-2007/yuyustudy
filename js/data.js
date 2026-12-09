/* ==========================================================================
   鱼鱼优学 · 全站配置与网课数据
   --------------------------------------------------------------------------
   商品清单与参考站一致：46 个商品 / 14 个平台，价格、原价、已售、限量数量对齐。
   ==========================================================================
   ★★★ 你只需要填下面这几处（都标了 TODO）★★★
   1) SITE.logoImg / logoEmoji        顶栏和横幅的 Logo 图片
   2) SITE.contacts                   微信 / QQ 等联系方式
   3) SITE.payQrImage / payQrApi      收款码
   4) SITE.chaxueApi                  查课接口（填了才会真查课）
   5) SITE.payUrlTemplate             全站付款页模板（可选）
   6) 每个商品最后一行的 link: ''     该商品的下单/付款链接
   ========================================================================== */

window.SITE = {
  siteName: '鱼鱼优学',
  titleSuffix: '网课一站式下单',
  siteUrl: 'https://yuyustudy.dpdns.org',

  logoEmoji: '🐳',
  logoImg: 'https://aka.doubaocdn.com/s/nE0x7nwbOU',       // 顶栏头像

  heroTitle: '鱼鱼优学 · 网课一站式下单',
  heroSub: '平台直连查课 · 勾选计价 · 进度随时可查',
  footerTitle: '鱼鱼优学 · 陪你选好课',
  footerSub: '网课一站式下单 · 查课 / 进度 / 售后都在这里',

  contactDesc: '有问题随时找我，看到就回',
  contacts: [                                // 客服渠道（微信已去掉，只留 QQ）
    { label: 'QQ', value: '3558125905', icon: '🐧' }
  ],

  noticeTitle: '注意事项',
  noticeContent: [
    '1. 查课前请确认学校、账号、密码填写正确，密码错误会查不到课程。',
    '2. 只勾选需要办理的课程，单价按「门」计算，勾几门算几门。',
    '3. 提交订单后请不要修改密码，也不要挤号，否则进度会中断。',
    '4. 付款后保留订单号，查进度和售后都要用它。'
  ].join('\n'),
  noticeAutoShow: true,

  /* 查课接口：指向 api-server.js 的 /api/chaxue，由后端转发天河，
     uid / key 只留在服务端。留空 = 继续用 DEMO_COURSES 演示课程。
     POST {school, account, password, productId} → {ok:true,courses:[{id,name,teacher,status}]} */
  chaxueApi: '',   // 留空 = 自动用当前域名 + /api/chaxue（后端同域托管）；本机双击打开时回落到 127.0.0.1:8788

  /* 订单/工单服务地址（api-server.js 的根地址）。
     留空 = 同域部署自动用当前域名；本机双击打开回落到 127.0.0.1:8788。 */
  apiBase: '',
  apiAdminKey: 'fish-admin-2026',            // 对应 api-server.js 里的 ADMIN_KEY，上线前两边一起改

  /* 收款：payQrImage 固定收款码（已放入你给的微信收款码）；payQrApi 动态二维码接口 */
  payUrlTemplate: '',
  payQrImage: 'https://aka.doubaocdn.com/s/yKlWdmvIvP',
  payQrApi: '',

  payMethods: [                              // 第一个为默认选中项（当前收款码是微信，所以微信排第一）
    { key: 'wechat', name: '微信支付', icon: '💚', desc: '扫码支付，实时到账', color: '#e8f8ec', fg: '#07c160' },
    { key: 'alipay', name: '支付宝', icon: '💙', desc: '直达收银台，实时到账', color: '#e3f2fd', fg: '#1677ff' }
  ],

  adminPassword: 'admin000'                  // 后台密码（2026-12-10 由 admin888 改为 admin000）
};

/* --------------------------------------------------------------------------
   平台类目（左侧栏目 + 卡片主色）
   -------------------------------------------------------------------------- */
window.CATEGORIES = [
  { key: 'all',     label: '全部平台', color: '#06b6d4' },
  { key: 'xxt',     label: '学习通',   color: '#e11d48', logo: 'images/plat/xxt.png' },
  { key: 'zd',      label: '知到',     color: '#f97316', logo: 'images/plat/zd.png' },
  { key: 'uxy',     label: 'U校园',    color: '#ef4444', logo: 'images/plat/uxy.png' },
  { key: 'iguokai', label: 'i国开',    color: '#1f2937', logo: 'images/plat/iguokai.png' },
  { key: 'ykt',     label: '雨课堂',   color: '#e11d48', logo: 'images/plat/ykt.png' },
  { key: 'mooc',    label: '中国大学', color: '#ef4444', logo: 'images/plat/mooc.png' },
  { key: 'welearn', label: 'Welearn',  color: '#22c55e', logo: 'images/plat/welearn.png' },
  { key: 'itest',   label: 'ITEST',    color: '#8b5cf6', logo: 'images/plat/itest.png' },
  { key: 'xinjing', label: '新境智慧课堂', color: '#f59e0b', logo: 'images/plat/xinjing.png' },
  { key: 'zhzj',    label: '智慧职教', color: '#0ea5e9', logo: 'images/plat/zhzj.png' },
  { key: 'yiban',   label: '易班',     color: '#f97316', logo: 'images/plat/yiban.png' },
  { key: 'aqwb',    label: '安全微伴', color: '#ef4444', logo: 'images/plat/aqwb.png' },
  { key: 'ybk',     label: '云班课',   color: '#e11d48', logo: 'images/plat/ybk.png' },
  { key: 'more',    label: '更多需求可反馈客服', color: '#06b6d4' }
];

/* --------------------------------------------------------------------------
   查课演示数据：商品没单独配 courses 时，前端用这份生成课程列表
   -------------------------------------------------------------------------- */
window.DEMO_COURSES = [
  { id: 'c1', name: '马克思主义基本原理', teacher: '王老师', status: '进行中' },
  { id: 'c2', name: '大学英语（三）', teacher: '李老师', status: '未开始' },
  { id: 'c3', name: '计算机应用基础', teacher: '张老师', status: '进行中' },
  { id: 'c4', name: '大学生心理健康', teacher: '刘老师', status: '未开始' }
];

/* --------------------------------------------------------------------------
   商品工厂：P(id, 名称, 平台, 介绍, 现价, 原价, 已售, 额外参数)
   -------------------------------------------------------------------------- */
function P(id, name, category, desc, price, originalPrice, sales, opt) {
  opt = opt || {};
  return {
    id: id,
    name: name,
    category: category,
    logoText: opt.logo || '',
    desc: desc,
    detail: opt.detail || '',
    tag: opt.tag || '',
    loginMode: opt.login || 'phone',
    schools: opt.schools || [],
    price: price,
    originalPrice: originalPrice,
    sales: sales,
    stockLimit: opt.limit || 0,
    stockLeft: opt.left || 0,
    remarks: opt.remarks || ['加急', '包售后', '指定时间'],
    configs: opt.configs || [],
    courses: opt.courses || [],
    link: opt.link || ''
  };
}

window.PRODUCTS = [
  /* ---------------- 学习通 ---------------- */
  P('p1', '学习通-(全包,有主观题不要下)', 'xxt', '全包跑单，次日自动复查进度，有主观题的课别拍这个。', 1, 2, 10000,
    { logo: '学习', limit: 288, left: 82 }),
  P('p2', '学习通（不包作业和考试）', 'xxt', '只做课件部分：资料阅读、学习次数、互动测试。', 1, 2, 4602,
    { logo: '学习', limit: 50, left: 26 }),
  P('p3', '学习通全包（答题最高质量，同样做不了主观题大作业）', 'xxt', '视频、音频、文档课件、章节测验、作业、讨论、阅读、直播全覆盖。', 3, 4, 662,
    { logo: '学习' }),
  P('p4', '学习通(章测)', 'xxt', '只做章节测试，视频不动。', 1, 2, 102, { logo: '学习' }),
  P('p5', '学习通(学习次数)', 'xxt', '补学习次数 120 次，每次重刷可叠加。', 1, 2, 0, { logo: '学习' }),
  P('p6', '学习通考试（通识课性价比无敌）', 'xxt', '考试列表可提前下单，到点自动考；备注可写考试不提交 / 重做。', 1, 2, 100,
    { logo: '学习' }),
  P('p7', '学习通-单独(讨论)', 'xxt', '只发讨论帖，不带其他内容。', 1, 2, 999, { logo: '学习' }),
  P('p8', '学习通-单独(阅读)', 'xxt', '只做阅读：课件内阅读（PPT/Word）与资料阅读。', 1, 2, 0, { logo: '学习' }),
  P('p9', '学习通单独(作业)', 'xxt', '只做作业，遇到拍照/上传类题目也不卡，会一路做完。', 1, 2, 889, { logo: '学习' }),
  P('p10', '学习通稳定(复习模式)', 'xxt', '补时长与学习次数，处理没有任务点的视频和章测课件。', 1, 2, 2, { logo: '学习' }),
  P('p11', '学习通极速秒刷救急模式', 'xxt', '无锁专用，按门并行，单门 1–2 小时出进度。', 3, 4, 4, { logo: '学习' }),
  P('p35', '最牛学习通考试（只保存不提交）', 'xxt', '纯考试模式不刷课，支持考试码、限时、重考，可只保存不提交。', 1.5, 4, 19,
    { logo: '学习' }),

  /* ---------------- 知到 / 智慧树 ---------------- */
  P('p12', '智慧树快刷全包(连带考试)', 'zd', '1:1 真实速度刷完视频，每天补平时分，连带考试。', 3, 4, 790,
    { logo: '知到', login: 'school', schools: ['郑州大学', '河南大学', '武汉大学'] }),
  P('p13', '智慧树仅考试', 'zd', '只完成考试部分，通识课走高分行。', 1, 2, 892,
    { logo: '知到', login: 'school', schools: ['郑州大学', '河南大学'] }),
  P('p36', '智慧树快（拉满，开考点补刷）不要和单考试同时下', 'zd', '全流程代修：视频、作业、互动分、见面课、知识点、考试一单包办。', 3, 5, 460,
    { logo: '知到', login: 'school' }),
  P('p46', '福利智慧树(先刷后补平时分，考试开始点补刷)', 'zd', '一次性刷完课件，之后每天自动补平时分。', 1, 2, 34,
    { logo: '知到', login: 'school' }),

  /* ---------------- Welearn ---------------- */
  P('p14', 'WeLearn 整本', 'welearn', '全部单元 + 时长，正确率随机 95–100%，默认 1:1 慢刷。', 3, 6, 893,
    { logo: 'W', login: 'school' }),
  P('p18', 'Welearn单元', 'welearn', '按单元做，含时长，正确率随机 95–100%。', 1, 2, 567, { logo: 'W', login: 'school' }),
  P('p19', 'WeLearn 仅时长', 'welearn', '自定义时长，最高 50 小时，默认 1:1 慢刷。', 1, 2, 123, { logo: 'W', login: 'school' }),
  P('p37', 'Welearn班级测试', 'welearn', '挂 10–15 分钟时长后提交，期间不要点进测验。', 5, 8, 4, { logo: 'W', login: 'school' }),

  /* ---------------- 安全微伴 ---------------- */
  P('p15', '安全微伴', 'aqwb', '全包包满分，第一次不满分免费重刷；下单后别挤号。', 2, 4, 0,
    { logo: '安全', login: 'school', limit: 1000, left: 1000 }),

  /* ---------------- 中国大学 MOOC ---------------- */
  P('p16', '中国大（除主观题作业外全包）', 'mooc', '包讨论、包旧版/新版考试，主观题作业除外。', 3, 6, 904, { logo: 'MOOC' }),
  P('p17', '中国大学（除主观题作业外全包）自动更新', 'mooc', '同上，每 5 天重新上号检测新开放章节。', 3, 6, 81, { logo: 'MOOC' }),
  P('p43', '福利中国大学MOOC', 'mooc', '全包，支持新版考试，官方题库。', 1, 4, 546, { logo: 'MOOC', limit: 20, left: 20 }),

  /* ---------------- 雨课堂 ---------------- */
  P('p20', '雨课堂全包(主观题提交)', 'ykt', '视频 + 讨论 + PPT + 直播回放 + 作业 + 考试，主观题 AI 作答后提交。', 3, 4, 68,
    { logo: '雨' }),
  P('p21', '雨课堂单考试(主观提交)', 'ykt', '只做作业和考试，客观题命中题库，主观题 AI 作答后提交。', 3, 4, 234, { logo: '雨' }),
  P('p22', '长江雨课堂全包(主观提交)', 'ykt', '长江雨课堂版本，内容同上，主观题提交。', 3, 4, 0, { logo: '雨' }),
  P('p23', '雨课堂单考试(不交主观)', 'ykt', '只做作业和考试，客观题满分，主观题不提交。', 2, 4, 0, { logo: '雨' }),
  P('p24', '长江雨课堂单考试(主观提交)', 'ykt', '长江版单考试，官方题库，主观题 AI 作答。', 2, 4, 0, { logo: '雨' }),
  P('p25', '长江雨课堂全包(不交主观)', 'ykt', '全包，遇到主观题则不做不提交。', 3, 4, 0, { logo: '雨' }),
  P('p26', '雨课堂全包(不交主观)', 'ykt', '全包，主观题不做不提交。', 3, 4, 2, { logo: '雨' }),

  /* ---------------- ITEST ---------------- */
  P('p27', 'itest(考试)', 'itest', '高分代考，下单填手机号 + 密码。', 4, 8, 147,
    { logo: 'ITEST', login: 'school', limit: 100, left: 88 }),

  /* ---------------- i国开 ---------------- */
  P('p28', '国开（全包机构同款）', 'iguokai', '登录天数 5 天、点击 500 次，含视频、章测、形考、大作业、终结性考试。', 4, 5, 454,
    { logo: '国开', login: 'school' }),
  P('p29', '国开（全包）20天2000次', 'iguokai', '20 天内 2000 次点击，含形考与大作业；不发帖。', 5, 10, 345,
    { logo: '国开', login: 'school' }),
  P('p40', '国开（全包）', 'iguokai', '视频、章测、形考、大作业、终结考、登录天数、点击、时长、回帖全包。', 4, 7, 556,
    { logo: '国开', login: 'school' }),

  /* ---------------- U校园 ---------------- */
  P('p30', 'U校园AI版 整本', 'uxy', '客观题默认满分，主观题填标准答案，未开放单元开放后自动上号。', 4, 5, 568,
    { logo: 'U校', login: 'school' }),
  P('p31', 'U校园AI版 整本时长', 'uxy', '只补时长，默认教师设置的满分时长，未满可重刷。', 2, 4, 0, { logo: 'U校', login: 'school' }),
  P('p32', 'U校园[整本]', 'uxy', '整本作答默认满分，未开放单元开放后自动上号。', 3, 5, 2, { logo: 'U校', login: 'school' }),
  P('p44', '福利U校园整本', 'uxy', '完成整本教材，跑单秒上号，倍速时长。', 2, 4, 386, { logo: 'U校', login: 'school' }),
  P('p45', '福利U校园AI整本', 'uxy', 'AI 完成整个教材，跑单秒上号，倍速时长。', 2, 4, 369, { logo: 'U校', login: 'school' }),

  /* ---------------- 新境智慧课堂 ---------------- */
  P('p33', 'i云课堂(新镜智慧教学平台)-https://myccr.net/', 'xinjing', '新境智慧课堂全包，视频 + 测验。', 4, 7, 888,
    { logo: '新境', login: 'school' }),

  /* ---------------- 智慧职教 ---------------- */
  P('p34', '智慧职教四合一 - 智慧职教MOOC职教云资源库AI课【全包】', 'zhzj', '所有类型课件 + 作业考试测验 + AI 讨论 + 时长，官库满分。', 3, 4, 789,
    { logo: '职教', login: 'school' }),

  /* ---------------- 易班 ---------------- */
  P('p38', '易班优课课群全包', 'yiban', '一个课群内所有课程 + 考试，考满分，时长随机挂 5–10 分钟。', 3, 4.98, 5,
    { logo: '易班', login: 'school' }),
  P('p39', '易班优课群单考试', 'yiban', '单考试，一般满分，可自动重考；挂科未过期也能救。', 2, 4, 6789, { logo: '易班', login: 'school' }),

  /* ---------------- 云班课 ---------------- */
  P('p41', '云班课-https://mosoteach.cn/', 'ybk', '查课填账号 + 密码。', 2, 4, 0, { logo: '云班', login: 'school' }),
  P('p42', '云班课', 'ybk', '包视频 + 文档 + 测试，视频 1:1，客观题满分。', 6, 10, 35000, { logo: '云班', login: 'school' })
];