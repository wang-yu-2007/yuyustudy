/* ==========================================================================
   鱼鱼优学 · 订单 / 工单服务（零依赖，只用 Node 内置模块）
   --------------------------------------------------------------------------
   启动：node api-server.js
   默认：http://127.0.0.1:8788

   它只负责「接单 → 派单 → 回填进度」，不做任何第三方平台登录或自动操作。
   /api/chaxue 目前返回示例课程，你要接自己的课程数据源，改 fetchCourses() 即可。

   环境变量：
     PORT        端口，默认 8788
     ADMIN_KEY   后台密钥，默认 fish-admin-2026（请务必改掉）
     NOTIFY_URL  新工单通知地址（QQ 机器人 / 企业微信 webhook），留空则不推送
     ALLOW_ORIGIN 允许的前端来源，默认放行 localhost 与 file://（多个用逗号分隔）
     CHAXUE_UPSTREAM 查课上游接口，默认 http://skyriver.top/api.php
     CHAXUE_UID / CHAXUE_KEY  天河平台的 uid / key（也可以写进 chaxue.config.json）
   ========================================================================== */
'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const PORT = Number(process.env.PORT || 8788);
const ADMIN_KEY = process.env.ADMIN_KEY || 'fish-admin-2026';
const NOTIFY_URL = process.env.NOTIFY_URL || '';
const DATA_DIR = path.join(__dirname, 'data');
const DB_FILE = path.join(DATA_DIR, 'orders.json');

/* ---------------- 查课配置（天河 / SkyRiver） ----------------
   优先级：环境变量 > chaxue.config.json > 这里的默认值
   平台 ID 对应关系可以在 chaxue.config.json 的 platforms / products 里改，
   不用动代码。uid / key 只放在服务端，前端永远拿不到。
   ------------------------------------------------------------- */
const CHAXUE_CONF_FILE = path.join(__dirname, 'chaxue.config.json');
const CHAXUE_DEFAULTS = {
  upstream: 'http://skyriver.top/api.php',
  act: 'get',
  uid: '',
  key: '',
  timeoutMs: 20000,
  cacheSeconds: 180,
  // 自动下单：建单后按课程逐门提交给天河
  autoOrder: false,        // 开关，默认关；填好商品映射再打开
  orderAct: 'add',         // 天河下单动作
  orderOkCodes: [0],       // 天河下单成功的 code（注意：查课是 1，下单是 0）
  // 天河会校验「所有项目不能为空」，学校留空直接被驳回。
  // 单个空格是实测可用的占位（天河只判非空，不 trim），比编一个假学校安全。
  defaultSchool: ' ',
  // 平台类目 → 天河 platform id（取自原查课插件 hzck.php 的 tid 映射）
  platforms: {
    xxt: 252,    // 学习通
    zd: 250,     // 知到 / 智慧树
    zhzj: 352,   // 智慧职教（职教云）
    ybk: 164,    // 云班课
    aqwb: 152    // 安全微伴
  },
  // 单个商品单独指定平台，优先级高于 platforms，例如 { "p12": 250 }
  products: {}
};
function loadChaxueConf() {
  let file = {};
  try {
    if (fs.existsSync(CHAXUE_CONF_FILE)) {
      file = JSON.parse(fs.readFileSync(CHAXUE_CONF_FILE, 'utf8')) || {};
    }
  } catch (e) {
    console.warn('[chaxue] chaxue.config.json 解析失败，改用默认配置：', e.message);
  }
  return {
    upstream: process.env.CHAXUE_UPSTREAM || file.upstream || CHAXUE_DEFAULTS.upstream,
    act: process.env.CHAXUE_ACT || file.act || CHAXUE_DEFAULTS.act,
    uid: process.env.CHAXUE_UID || file.uid || CHAXUE_DEFAULTS.uid,
    key: process.env.CHAXUE_KEY || file.key || CHAXUE_DEFAULTS.key,
    timeoutMs: Number(file.timeoutMs || CHAXUE_DEFAULTS.timeoutMs),
    cacheSeconds: Number(file.cacheSeconds || CHAXUE_DEFAULTS.cacheSeconds),
    autoOrder: file.autoOrder === undefined ? CHAXUE_DEFAULTS.autoOrder : !!file.autoOrder,
    orderAct: file.orderAct || CHAXUE_DEFAULTS.orderAct,
    orderOkCodes: Array.isArray(file.orderOkCodes) && file.orderOkCodes.length
      ? file.orderOkCodes.map(Number)
      : CHAXUE_DEFAULTS.orderOkCodes,
    defaultSchool: file.defaultSchool || CHAXUE_DEFAULTS.defaultSchool,
    platforms: Object.assign({}, CHAXUE_DEFAULTS.platforms, file.platforms || {}),
    products: Object.assign({}, CHAXUE_DEFAULTS.products, file.products || {})
  };
}
const CHAXUE = loadChaxueConf();

/* 天河每个商品自带的高级选项（getclass 的 config / remarks），key 是天河 cid。
   前端查课成功后按 platform 去这里取，动态画"高级选项"。 */
const CHAXUE_OPTIONS = (() => {
  try {
    const f = path.join(__dirname, 'chaxue.options.json');
    if (fs.existsSync(f)) return JSON.parse(fs.readFileSync(f, 'utf8')) || {};
  } catch (e) {
    console.warn('[chaxue] chaxue.options.json 读取失败：', e.message);
  }
  return {};
})();

/* 商品 id → 平台类目，用 products.json 建表，用来兜底解析 platform */
const PRODUCT_CATEGORY = (() => {
  const map = {};
  try {
    const arr = JSON.parse(fs.readFileSync(path.join(__dirname, 'products.json'), 'utf8'));
    if (Array.isArray(arr)) arr.forEach((it) => { if (it && it.id) map[it.id] = it.category || ''; });
  } catch (e) {
    console.warn('[chaxue] products.json 未读取，productId 只能靠前端传 category');
  }
  return map;
})();

const STATUS = ['pending', 'processing', 'confirming', 'done', 'canceled'];
const STATUS_TEXT = {
  pending: '待接单',
  processing: '处理中',
  confirming: '待确认',
  done: '已完成',
  canceled: '已取消'
};

/* ---------------- 存储 ---------------- */
function ensureDir() {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
}
function loadOrders() {
  try {
    ensureDir();
    if (!fs.existsSync(DB_FILE)) return [];
    const raw = fs.readFileSync(DB_FILE, 'utf8') || '[]';
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? arr : [];
  } catch (e) {
    console.error('[warn] 读取订单库失败：', e.message);
    return [];
  }
}
let orders = loadOrders();
let lastSyncAt = 0; /* 上次 pljd 进度同步时间，用来避开天河两分半钟的频率限制 */
function saveOrders() {
  try {
    ensureDir();
    fs.writeFileSync(DB_FILE, JSON.stringify(orders.slice(0, 2000), null, 2), 'utf8');
  } catch (e) {
    console.error('[warn] 写入订单库失败：', e.message);
  }
}

/* ---------------- 工具 ---------------- */
function uid() {
  return 'YY' + Date.now().toString(36).toUpperCase().slice(-6) +
    Math.random().toString(36).toUpperCase().slice(2, 5);
}
function now() {
  const d = new Date();
  const p = (x) => (x < 10 ? '0' + x : '' + x);
  return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) +
    ' ' + p(d.getHours()) + ':' + p(d.getMinutes());
}
function send(res, code, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(code, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'no-store'
  });
  res.end(body);
}
function cors(req, res) {
  const origin = req.headers.origin || '';
  const allow = (process.env.ALLOW_ORIGIN || '')
    .split(',').map((s) => s.trim()).filter(Boolean);
  const okOrigin =
    allow.length ? allow.includes(origin) : (origin === 'null' || /^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(origin));
  res.setHeader('Access-Control-Allow-Origin', okOrigin ? origin : (allow[0] || '*'));
  res.setHeader('Vary', 'Origin');
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type,X-Admin-Key');
  res.setHeader('Access-Control-Max-Age', '86400');
}
function readJson(req, limit = 64 * 1024) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (c) => {
      size += c.length;
      if (size > limit) {
        reject(new Error('body too large'));
        req.destroy();
        return;
      }
      chunks.push(c);
    });
    req.on('end', () => {
      if (!chunks.length) return resolve({});
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));
      } catch (e) {
        reject(new Error('bad json'));
      }
    });
    req.on('error', reject);
  });
}

/* 简易限流：同 IP 每分钟 30 次 */
const hits = new Map();
function rateLimited(ip) {
  const nowMs = Date.now();
  const rec = hits.get(ip) || { t: nowMs, n: 0 };
  if (nowMs - rec.t > 60000) { rec.t = nowMs; rec.n = 0; }
  rec.n += 1;
  hits.set(ip, rec);
  return rec.n > 30;
}

/* 查课另算：同 IP 每分钟 8 次，查课要打第三方接口，别让人刷 */
const chaxueHits = new Map();
function chaxueLimited(ip) {
  const nowMs = Date.now();
  const rec = chaxueHits.get(ip) || { t: nowMs, n: 0 };
  if (nowMs - rec.t > 60000) { rec.t = nowMs; rec.n = 0; }
  rec.n += 1;
  chaxueHits.set(ip, rec);
  return rec.n > 8;
}

/* 管理员鉴权 */
function applyRow(it, row) {
  if (row.status != null && String(row.status) !== '') it.status = String(row.status);
  if (row.process != null) it.process = String(row.process);
  if (row.remarks != null && String(row.remarks) !== '') it.remarkUp = String(row.remarks);
  if (!it.yid && row.id) it.yid = String(row.id);
  it.syncedAt = now();
}

function isAdmin(req) {
  return (req.headers['x-admin-key'] || '') === ADMIN_KEY;
}

/* 新工单通知（QQ 机器人 / 企业微信 webhook） */
function notify(title, text) {
  if (!NOTIFY_URL) return;
  const payload = JSON.stringify({ msg_type: 'text', text: { content: title + '\n' + text } });
  try {
    const u = new URL(NOTIFY_URL);
    const lib = u.protocol === 'https:' ? require('https') : require('http');
    const req = lib.request(u, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(payload) }
    }, (r) => r.resume());
    req.on('error', (e) => console.warn('[notify] 推送失败：', e.message));
    req.write(payload);
    req.end();
  } catch (e) {
    console.warn('[notify] 地址无效：', e.message);
  }
}

/* ---------------- 查课（对接天河 SkyRiver API） ----------------
   原插件 hzck.php 的做法是把请求转发到 skyriver.top/api.php?act=get，
   参数是 uid / key / school / platform / user / pass，返回 {code:1,data:[{id,name}]}。
   这里改由 Node 直连，uid / key 只留在服务端，另外加了缓存、超时和错误翻译。
   ------------------------------------------------------------- */
const chaxueCache = new Map(); // 缓存键 → { at, courses }

function chaxueError(msg, code, status) {
  const e = new Error(msg);
  e.code = code || 'CHAXUE_ERROR';
  e.status = status || 502;
  return e;
}

/* 平台 ID 解析顺序：显式传参 > 单商品配置 > 类目配置 */
function resolvePlatform(body) {
  const direct = body.platform || body.platformId;
  if (direct) return String(direct);
  if (body.productId && CHAXUE.products[body.productId]) return String(CHAXUE.products[body.productId]);
  const cat = body.category || PRODUCT_CATEGORY[body.productId] || '';
  if (cat && CHAXUE.platforms[cat]) return String(CHAXUE.platforms[cat]);
  return '';
}

function requestUpstream(method, params, actOverride) {
  return new Promise((resolve, reject) => {
    const isGet = method === 'GET';
    const query = new URLSearchParams(params).toString();
    const u = new URL(CHAXUE.upstream);
    const act = actOverride || CHAXUE.act;
    if (act && !u.searchParams.has('act')) u.searchParams.set('act', act);
    if (isGet) {
      const extra = new URLSearchParams(params);
      extra.forEach((v, k) => u.searchParams.set(k, v));
    }
    const lib = u.protocol === 'https:' ? require('https') : require('http');
    const headers = {};
    if (!isGet) {
      headers['Content-Type'] = 'application/x-www-form-urlencoded';
      headers['Content-Length'] = Buffer.byteLength(query);
    }
    const req = lib.request(u, { method, headers, timeout: CHAXUE.timeoutMs }, (res) => {
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => resolve({ status: res.statusCode, text: Buffer.concat(chunks).toString('utf8') }));
    });
    req.on('timeout', () => req.destroy(new Error('上游超时 ' + CHAXUE.timeoutMs + 'ms')));
    req.on('error', reject);
    if (!isGet) req.write(query);
    req.end();
  });
}

/* 上游偶尔带 BOM 或杂字符，从第一个 { 开始截取再解析 */
function parseUpstream(r) {
  if (!r || r.status >= 400) return null;
  const text = (r.text || '').trim();
  const start = text.indexOf('{');
  if (start < 0) return null;
  try { return JSON.parse(text.slice(start)); } catch (e) { return null; }
}

async function fetchCourses(body) {
  const platform = resolvePlatform(body);
  if (!platform) throw chaxueError('这个平台还没接自动查课，先联系客服人工查课', 'NO_PLATFORM', 400);
  if (!CHAXUE.uid || !CHAXUE.key) {
    throw chaxueError('查课通道还没配置（缺 uid / key），在 chaxue.config.json 里填上再重启', 'NO_KEY', 503);
  }

  const school = String(body.school || '').trim() || CHAXUE.defaultSchool;
  const account = String(body.account || '').trim();
  const password = String(body.password || '');

  // 同一个学校+账号+密码+平台 3 分钟内复用结果；密码进缓存键，改了密码必须重查
  const cacheKey = [platform, school, account, crypto.createHash('sha1').update(String(password)).digest('hex').slice(0, 10)].join('|');
  const hit = chaxueCache.get(cacheKey);
  if (hit && Date.now() - hit.at < CHAXUE.cacheSeconds * 1000) {
    return { courses: hit.courses.map((c) => ({ ...c })), options: hit.options, school: school };
  }

  const params = {
    uid: CHAXUE.uid,
    key: CHAXUE.key,
    school: school,
    platform: platform,
    user: account,
    pass: password
  };

  let r = await requestUpstream('POST', params).catch((e) => ({ error: e }));
  let json = r && !r.error ? parseUpstream(r) : null;
  if (!json) {
    // 有的站点只认 GET；查课是只读动作，换方法重试一次没有副作用
    r = await requestUpstream('GET', params).catch((e) => ({ error: e }));
    json = r && !r.error ? parseUpstream(r) : null;
  }
  /* 天河同一个账号同时只允许一个查课在跑，会回 code=-2「上一个查课还没结束」。
     等 2 秒重试一次，比直接抛给客户友好。 */
  if (json && Number(json.code) === -2) {
    await new Promise((ok) => setTimeout(ok, 2000));
    r = await requestUpstream('POST', params).catch((e) => ({ error: e }));
    json = r && !r.error ? parseUpstream(r) : (json || null);
  }
  if (!json) {
    const why = r && r.error ? r.error.message : '上游返回的不是 JSON';
    throw chaxueError('查课通道暂时不可用（' + why + '），稍后再试或联系客服', 'UPSTREAM_BAD', 502);
  }
  if (Number(json.code) !== 1) {
    throw chaxueError(String(json.msg || json.message || '查课失败，请核对学校 / 账号 / 密码'), 'UPSTREAM_FAIL', 200);
  }

  const list = Array.isArray(json.data) ? json.data : [];
  const courses = list.map((c, i) => ({
    id: String(c.id != null ? c.id : (c.courseid != null ? c.courseid : 'c' + i)),
    name: String(c.name || c.course || c.title || '课程 ' + (i + 1)),
    teacher: String(c.teacher || c.tname || ''),
    status: String(c.status || '待办')
  })).filter((c) => c.name);

  if (chaxueCache.size > 500) chaxueCache.clear();
  const options = CHAXUE_OPTIONS[platform] || null;
  chaxueCache.set(cacheKey, { at: Date.now(), courses, options });
  return { courses: courses.map((c) => ({ ...c })), options, school };
}

/* ---------------- 自动下单（天河 act=add） ----------------
   注意：天河的查询是 code=1 算成功，下单是 code=0 算成功，两个相反。
   一单勾几门课就打几次接口，每次带一个 kcid（课程 id）。 */
function orderOk(json) {
  const code = Number(json && json.code);
  if (CHAXUE.orderOkCodes.indexOf(code) >= 0) return true;
  return /下单成功|提交成功/.test(String((json && json.msg) || ''));
}

async function postUpstreamOrder(params, actOverride) {
  let r = await requestUpstream('POST', params, actOverride || CHAXUE.orderAct).catch((e) => ({ error: e }));
  let json = r && !r.error ? parseUpstream(r) : null;
  if (!json) {
    r = await requestUpstream('GET', params, actOverride || CHAXUE.orderAct).catch((e) => ({ error: e }));
    json = r && !r.error ? parseUpstream(r) : null;
  }
  if (!json) {
    const why = r && r.error ? r.error.message : '上游返回的不是 JSON';
    throw chaxueError('下单通道暂时不可用（' + why + '）', 'UPSTREAM_BAD', 502);
  }
  return json;
}

async function submitUpstreamOrders(order, password, force) {
  const platform = resolvePlatform({ productId: order.productId, platform: order.platformId });
  const result = { at: now(), platform, items: [], ok: false, msg: '' };
  if (!CHAXUE.uid || !CHAXUE.key) { result.msg = '缺 uid / key'; return result; }
  if (!platform) { result.msg = '这个商品还没配天河 id'; return result; }
  if (!password) { result.msg = '没有密码，无法交单'; return result; }

  /* 前端传的 courseIds 可能是纯字符串 ID，也可能带 name 的对象，两种都接 */
  const idsRaw = order.courseIds || [];
  const namesRaw = order.courses || [];
  const list = idsRaw.map((c, i) => {
    if (c && typeof c === 'object') return { id: String(c.id || c.kcid || ''), name: String(c.name || '') };
    return { id: String(c || ''), name: String(namesRaw[i] || '') };
  }).filter((c) => c.id);
  if (!list.length) { result.msg = '订单里没有课程 ID，无法自动交单'; return result; }

  /* 已经提交成功的课不再打一次，防止重试造成重复下单 */
  const done = {};
  const prev = order.upstream && Array.isArray(order.upstream.items) ? order.upstream.items : [];
  prev.forEach((it) => { if (it && it.ok && !it.skipped) done[String(it.kcid)] = it; });

  for (let i = 0; i < list.length; i++) {
    const c = list[i];
    const kcid = String(c.id || c.kcid);
    if (done[kcid] && !force) {
      result.items.push({ kcid: kcid, kcname: c.name || done[kcid].kcname, ok: true, skipped: true, msg: '之前已提交过', yid: done[kcid].yid || '' });
      continue;
    }
    const params = {
      uid: CHAXUE.uid,
      key: CHAXUE.key,
      platform: platform,
      school: order.school || CHAXUE.defaultSchool,
      user: order.account || '',
      pass: password,
      kcname: c.name || '',
      kcid: String(c.id || c.kcid)
    };
    /* 高级选项：天河 act=add 认 config（JSON 字符串）、remarks（逗号分隔）、city。
       来源是商品页勾的备注与输入项，字段名与天河 getclass 返回的 config.value 对齐。 */
    const cfg = {};
    Object.keys(order.configs || {}).forEach((k) => {
      const v = order.configs[k];
      if (v !== undefined && v !== null && String(v).trim() !== '') cfg[k] = String(v).trim();
    });
    if (Object.keys(cfg).length) params.config = JSON.stringify(cfg);
    const rmk = (order.remarks || []).map((x) => String(x || '').trim()).filter(Boolean);
    if (rmk.length) params.remarks = rmk.join(',');
    if (order.city) params.city = String(order.city);
    try {
      const json = await postUpstreamOrder(params);
      const dup = /重复订单/.test(String(json.msg || json.message || ''));
      result.items.push({
        kcid: params.kcid,
        kcname: params.kcname,
        ok: !dup && orderOk(json),
        dup: dup,
        code: json.code,
        msg: dup ? '天河提示 7 天内已有同账号同课程订单，本次未重复提交' : (json.msg || json.message || ''),
        /* 天河下单成功的单号字段是 id（源码里 $result["id"]），兜底才试 yid */
        yid: String(json.id || json.yid || json.orderid || '')
      });
    } catch (e) {
      result.items.push({ kcid: params.kcid, kcname: params.kcname, ok: false, msg: e.message });
    }
  }
  result.ok = result.items.length > 0 && result.items.every((it) => it.ok);
  const okCount = result.items.filter((it) => it.ok).length;
  const dupCount = result.items.filter((it) => it.dup).length;
  result.msg = result.ok
    ? ('全部 ' + okCount + ' 门已提交天河')
    : ('提交 ' + okCount + '/' + result.items.length + ' 门成功'
      + (dupCount ? '，' + dupCount + ' 门因 7 天内重复订单被拦下' : '')
      + '，其余需人工处理');
  return result;
}

/* ---------------- 路由 ---------------- */
/* ---------------- 静态站点托管（同域，省掉 CORS 和第二个平台） ---------------- */
const MIME = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp',
  '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.txt': 'text/plain; charset=utf-8',
  '.woff2': 'font/woff2', '.map': 'application/json; charset=utf-8'
};
const STATIC_BLOCK = ['/chaxue.config.json', '/data/', '/.git/', '/node_modules/', '/api-server.js', '/包'];
function serveStatic(req, res, url) {
  let rel;
  try { rel = decodeURIComponent(url.pathname); } catch (e) { return false; }
  if (rel === '/' || rel === '') rel = '/index.html';
  if (STATIC_BLOCK.some((b) => rel.startsWith(b))) return false;
  const file = path.join(__dirname, path.normalize(rel).replace(/^([/\\])+/, ''));
  if (!file.startsWith(__dirname)) return false;
  let stat;
  try { stat = require('fs').statSync(file); } catch (e) { return false; }
  if (!stat.isFile()) return false;
  const ext = path.extname(file).toLowerCase();
  res.writeHead(200, {
    'Content-Type': MIME[ext] || 'application/octet-stream',
    'Content-Length': stat.size,
    'Cache-Control': ext === '.html' ? 'no-cache' : 'public, max-age=3600'
  });
  require('fs').createReadStream(file).pipe(res);
  return true;
}

const server = http.createServer(async (req, res) => {
  cors(req, res);
  if (req.method === 'OPTIONS') { res.writeHead(204); res.end(); return; }

  const ip = (req.socket.remoteAddress || '').replace('::ffff:', '');
  if (rateLimited(ip)) return send(res, 429, { ok: false, msg: '请求过于频繁，请稍后再试' });

  const url = new URL(req.url, 'http://' + (req.headers.host || 'localhost'));
  const p = url.pathname.replace(/\/+$/, '') || '/';

  /* 同一个服务也托管前端：部署到 Render 后一个域名就能看站 + 查课 + 下单，不用另配静态托管 */
  if (req.method === 'GET' && !p.startsWith('/api/')) {
    if (serveStatic(req, res, url)) return;
  }

  try {
    /* 健康检查 */
    if (p === '/api/health' || p === '/healthz') {
      return send(res, 200, {
        ok: true, service: 'fishyou-api', time: now(),
        orders: orders.length,
        chaxue: CHAXUE.uid && CHAXUE.key ? 'ready' : 'no-key',
        autoOrder: CHAXUE.autoOrder ? 'on' : 'off',
        options: Object.keys(CHAXUE_OPTIONS).length,
        notice: '只做订单/工单流转，不做任何自动刷课'
      });
    }

    /* 查课 */
    if (p === '/api/chaxue' && req.method === 'POST') {
      if (chaxueLimited(ip)) return send(res, 429, { ok: false, msg: '查课太频繁了，歇一分钟再试' });
      const body = await readJson(req);
      if (!body.account) return send(res, 400, { ok: false, msg: '请填写账号' });
      if (!body.password) return send(res, 400, { ok: false, msg: '请填写密码' });
      try {
        const got = await fetchCourses(body);
        return send(res, 200, {
          ok: true,
          courses: got.courses,
          options: got.options,
          schoolBlank: !String(body.school || '').trim(),
          usedSchool: got.school
        });
      } catch (e) {
        return send(res, e.status || 502, { ok: false, code: e.code || 'CHAXUE_ERROR', msg: e.message });
      }
    }

    /* 建单 */
    if (p === '/api/orders' && req.method === 'POST') {
      const b = await readJson(req);
      if (!b.account) return send(res, 400, { ok: false, msg: '缺少账号' });
      if (!b.password) return send(res, 400, { ok: false, msg: '缺少密码，无法验证账号' });
      if (!Array.isArray(b.courses) || !b.courses.length) {
        return send(res, 400, { ok: false, msg: '请至少勾选一门课程' });
      }

      /* 下单前必须用真实账号打一次 act=get：账号密码不对、课程不属于这个账号，一律不收单。
         天河 act=add 不校验登录，假账号也会成功并扣额度，这一步是唯一能兜住的地方。 */
      let verified;
      try {
        verified = await fetchCourses({
          productId: b.productId, school: b.school, account: b.account, password: b.password
        });
      } catch (e) {
        return send(res, 400, { ok: false, code: 'NOT_VERIFIED', msg: '账号或密码没通过天河验证：' + e.message });
      }
      const have = {};
      (verified.courses || []).forEach((c) => { have[String(c.id)] = c; });
      const asked = (b.courseIds || []).map((c) => String(c && typeof c === 'object' ? (c.id || c.kcid) : c)).filter(Boolean);
      const missing = asked.filter((id) => !have[id]);
      if (asked.length && missing.length === asked.length) {
        return send(res, 400, { ok: false, code: 'COURSE_MISMATCH', msg: '勾选的课程不在这门课的账号下，请重新查课后再选' });
      }

      /* 一门课一单（和噜噜一致）：独立单号，方便单独暂停 / 秒刷 / 退款 */
      const ids = b.courseIds || [];
      const names = b.courses || [];
      const oneByOne = (ids.length ? ids : names).map((raw, i) => {
        const cid = raw && typeof raw === 'object' ? String(raw.id || raw.kcid || '') : String(raw || '');
        const cname = raw && typeof raw === 'object' ? String(raw.name || '') : String(names[i] || '');
        return { cid: cid, cname: cname || (have[cid] && have[cid].name) || '课程' };
      }).filter((x) => x.cname);
      const batchId = b.id || uid();
      const created = [];
      for (const one of oneByOne) {
        const unit = Number(b.price) || 0;
        const o = {
          id: uid(),
          batchId: batchId,
          productId: b.productId || '',
          name: b.name || '',
          school: b.school || '',
          account: b.account || '',
          loginMode: b.loginMode || 'phone',
          qty: 1,
          price: unit,
          amount: unit,
          courses: [one.cname],
          courseIds: [{ id: one.cid, name: one.cname }],
          remarks: Array.isArray(b.remarks) ? b.remarks : [],
          configs: b.configs || {},
          payMethod: b.payMethod || '',
          link: b.link || '',
          time: b.time || now(),
          status: 'pending',
          statusText: STATUS_TEXT.pending,
          history: [{ status: 'pending', at: now(), by: 'user' }],
          updatedAt: now()
        };
        created.push(o);
        orders.unshift(o);
      }
      saveOrders();
      notify('🐟 新工单 ' + created.map((o) => o.id).join(' / '), [
        '商品：' + (b.name || ''),
        '账号：' + (b.school ? b.school + ' / ' : '') + b.account,
        '门数：' + created.length + ' 门（一门一单）',
        '备注：' + ((b.remarks || []).join(' / ') || '无')
      ].join('\n'));

      /* 自动下单：密码只在内存里用一次，不写进 orders.json */
      if (CHAXUE.autoOrder) {
        for (const o of created) {
          o.upstream = await submitUpstreamOrders(o, b.password || '');
          o.needManual = !o.upstream.ok;
        }
        saveOrders();
        const failed = created.filter((o) => o.needManual);
        notify(failed.length ? '⚠️ 自动交单失败 ' + failed.length + ' 单' : '✅ 已自动交单 ' + created.length + ' 单', created.map((o) => {
          const it = (o.upstream.items || [])[0] || {};
          return (it.ok ? '✔ ' : '✘ ') + (o.courses[0] || '') + (it.yid ? ' · ' + it.yid : '') + (it.msg ? ' — ' + it.msg : '');
        }).join('\n'));
      }
      return send(res, 200, {
        ok: true,
        orders: created,
        order: created[0] || null,
        batchId: batchId,
        qty: created.length,
        amount: created.reduce((s, o) => s + (Number(o.amount) || 0), 0),
        upstream: created[0] ? created[0].upstream : null
      });
    }

    /* 自动下单失败后重试（需要再传一次密码，服务端不存） */
    if (p === '/api/orders/retry' && req.method === 'POST') {
      const b = await readJson(req);
      const o = orders.find((x) => x.id === b.id);
      if (!o) return send(res, 404, { ok: false, msg: '订单不存在' });
      if (!CHAXUE.uid || !CHAXUE.key) return send(res, 400, { ok: false, msg: '还没配 uid / key' });
      const upstream = await submitUpstreamOrders(o, b.password || '');
      o.upstream = upstream;
      o.needManual = !upstream.ok;
      saveOrders();
      return send(res, 200, { ok: true, upstream });
    }

    /* 单门课程操作：暂停 / 秒刷 / 改密（用天河订单号，延迟到交单成功后才有） */
    const mAct = p.match(/^\/api\/orders\/([A-Za-z0-9_-]+)\/action$/);
    if (mAct && req.method === 'POST') {
      if (!isAdmin(req)) return send(res, 401, { ok: false, msg: '需要管理员密钥' });
      const b = await readJson(req);
      const o = orders.find((x) => x.id === mAct[1]);
      if (!o) return send(res, 404, { ok: false, msg: '订单不存在' });
      const items = (o.upstream && o.upstream.items) || [];
      const it = (b.kcid && items.find((x) => String(x.kcid) === String(b.kcid) && x.yid)) || items.find((x) => x.yid);
      if (!it) return send(res, 400, { ok: false, msg: '这门课还没有天河订单号，等自动交单成功后再操作' });
      const actMap = { zt: 'zt', ms: 'ms_order', xgmm: 'xgmm' };
      const act = actMap[b.type];
      if (!act) return send(res, 400, { ok: false, msg: '不支持的操作，只认 zt / ms / xgmm' });
      const params = { uid: CHAXUE.uid, key: CHAXUE.key };
      if (act === 'xgmm') {
        if (String(b.newpass || '').trim().length < 3) return send(res, 400, { ok: false, msg: '新密码至少 3 位' });
        params.oid = it.yid;
        params.newpass = String(b.newpass).trim();
      } else {
        params.id = it.yid;
      }
      let json;
      try {
        json = await postUpstreamOrder(params, act);
      } catch (e) {
        return send(res, 502, { ok: false, msg: '操作通道不可用：' + e.message });
      }
      const ok = Number(json.code) === 1 || Number(json.code) === 0;
      o.actionLog = (o.actionLog || []).concat([{ type: b.type, kcid: it.kcid, at: now(), ok, msg: json.msg || '' }]);
      saveOrders();
      return send(res, 200, { ok: ok, code: json.code, msg: json.msg || (ok ? '操作成功' : '平台返回异常'), yid: it.yid });
    }

    /* 进度同步：天河 act=pljd 增量拉取（需要天河给你服务器 IP 加白） */
    if (p === '/api/wk/sync' && req.method === 'POST') {
      if (!isAdmin(req)) return send(res, 401, { ok: false, msg: '需要管理员密钥' });
      if (!CHAXUE.uid || !CHAXUE.key) return send(res, 400, { ok: false, msg: '还没配 uid / key' });
      /* 天河对 pljd 有频率限制：两分半钟内只允许起一次 */
      if (Date.now() - lastSyncAt < 150000) {
        const wait = Math.ceil((150000 - (Date.now() - lastSyncAt)) / 1000);
        return send(res, 200, { ok: false, msg: '天河限制两分半钟同步一次，请 ' + wait + ' 秒后再试', rows: 0 });
      }
      lastSyncAt = Date.now();
      const b = await readJson(req).catch(() => ({}));
      const back = Number(b.minutes) > 0 ? Number(b.minutes) * 60 : 3600;
      const since = Math.floor(Date.now() / 1000) - back;
      let rows = [];
      let failed = '';
      try {
        for (let off = 0; off < 20000; off += 5000) {
          const r = await requestUpstream('POST', { uid: CHAXUE.uid, key: CHAXUE.key, offset: String(off), timestamp: String(since) }, 'pljd');
          const j = r && !r.error ? parseUpstream(r) : null;
          if (!j) { failed = (r && r.error && r.error.message) || 'pljd 返回空'; break; }
          if (Number(j.code) !== 1 && Number(j.code) !== 0) { failed = j.msg || 'pljd 返回失败'; break; }
          const arr = Array.isArray(j.data) ? j.data : [];
          rows = rows.concat(arr);
          if (arr.length < 5000) break;
        }
      } catch (e) {
        failed = e.message;
      }
      if (!rows.length) {
        return send(res, 200, { ok: false, msg: failed || '这段时间没有新的进度', rows: 0 });
      }
      let hit = 0;
      rows.forEach((row) => {
        const acc = String(row.user || '').trim();
        const kc = String(row.kcname || '').trim();
        const rid = String(row.id || '').trim();
        let done = false;
        /* 第一优先：按天河单号精确命中，避免同账号多门课串台 */
        if (rid) {
          orders.forEach((o) => {
            ((o.upstream && o.upstream.items) || []).forEach((it) => {
              if (String(it.yid || '') !== rid) return;
              if (kc && it.kcname && String(it.kcname).trim() !== kc) return;
              applyRow(it, row);
              hit++; done = true;
            });
          });
        }
        if (done) return;
        /* 第二优先：账号 + 课程名 + 商品配的天河 id */
        orders.forEach((o) => {
          if (!acc || String(o.account || '').trim() !== acc) return;
          const pid = resolvePlatform({ productId: o.productId, platform: o.platformId });
          if (pid && row.cid && String(pid) !== String(row.cid)) return;
          ((o.upstream && o.upstream.items) || []).forEach((it) => {
            if (kc && String(it.kcname || '').trim() !== kc) return;
            if (it.yid && rid && String(it.yid) !== rid) return;
            applyRow(it, row);
            hit++;
          });
        });
      });
      const stamp = now();
      orders.forEach((o) => { if (o.upstream) o.syncedAt = stamp; });
      saveOrders();
      return send(res, 200, { ok: true, msg: '收到 ' + rows.length + ' 条进度，匹配更新 ' + hit + ' 门课', rows: rows.length, matched: hit });
    }

    /* 订单列表 / 查询 */
    if (p === '/api/orders' && req.method === 'GET') {
      const kw = (url.searchParams.get('account') || '').trim().toLowerCase();
      let list = orders;
      if (kw) {
        list = orders.filter((o) =>
          [o.id, o.account, o.school, o.name, (o.courses || []).join(' ')]
            .join(' ').toLowerCase().includes(kw));
      }
      return send(res, 200, { ok: true, orders: list.slice(0, 100) });
    }

    /* 客户标记“我已付款”（不需要管理员，只能把 pending 推到 confirming） */
    const mPaid = p.match(/^\/api\/orders\/([A-Za-z0-9_-]+)\/paid$/);
    if (mPaid && req.method === 'POST') {
      const o = orders.find((x) => x.id === mPaid[1]);
      if (!o) return send(res, 404, { ok: false, msg: '订单不存在' });
      if (o.status === 'pending') {
        o.status = 'confirming';
        o.statusText = STATUS_TEXT.confirming;
        o.paidAt = now();
        o.updatedAt = now();
        o.history = (o.history || []).concat([{ status: 'confirming', at: now(), by: 'user', note: '客户点了已付款' }]);
        saveOrders();
        notify('💰 客户已付款待核销 ' + o.id, [
          '商品：' + o.name,
          '课程：' + (o.courses || []).join('、'),
          '金额：¥' + o.amount,
          '账号：' + (o.school ? o.school + ' / ' : '') + o.account
        ].join('\n'));
      }
      return send(res, 200, { ok: true, status: o.status, statusText: o.statusText });
    }

    /* 单条订单 */
    let m = p.match(/^\/api\/orders\/([A-Za-z0-9_-]+)$/);
    if (m && req.method === 'GET') {
      const o = orders.find((x) => x.id === m[1]);
      if (!o) return send(res, 404, { ok: false, msg: '订单不存在' });
      return send(res, 200, { ok: true, order: o, statusText: o.statusText });
    }

    /* 改状态（管理员） */
    m = p.match(/^\/api\/orders\/([A-Za-z0-9_-]+)\/status$/);
    if (m && req.method === 'POST') {
      if (!isAdmin(req)) return send(res, 401, { ok: false, msg: '需要管理员密钥' });
      const b = await readJson(req);
      if (!STATUS.includes(b.status)) return send(res, 400, { ok: false, msg: '状态不合法' });
      const o = orders.find((x) => x.id === m[1]);
      if (!o) return send(res, 404, { ok: false, msg: '订单不存在' });
      o.status = b.status;
      o.statusText = STATUS_TEXT[b.status];
      o.updatedAt = now();
      o.history = (o.history || []).concat([{ status: b.status, at: now(), by: 'admin', note: b.note || '' }]);
      saveOrders();
      return send(res, 200, { ok: true, order: o });
    }

    /* 工单看板（管理员） */
    if (p === '/api/admin/orders' && req.method === 'GET') {
      if (!isAdmin(req)) return send(res, 401, { ok: false, msg: '需要管理员密钥' });
      const byStatus = {};
      STATUS.forEach((s) => { byStatus[s] = orders.filter((o) => o.status === s).length; });
      const revenue = orders.reduce((s, o) => s + (Number(o.amount) || 0), 0);
      return send(res, 200, { ok: true, orders: orders.slice(0, 200), byStatus, revenue, statusText: STATUS_TEXT });
    }

    return send(res, 404, { ok: false, msg: '接口不存在' });
  } catch (e) {
    console.error('[error]', e);
    return send(res, 500, { ok: false, msg: '服务异常：' + e.message });
  }
});

server.listen(PORT, '0.0.0.0', () => {
  console.log('');
  console.log('  鱼鱼优学 · 订单服务已启动');
  console.log('  地址：  http://127.0.0.1:' + PORT);
  console.log('  健康检查：http://127.0.0.1:' + PORT + '/api/health');
  console.log('  后台密钥：' + ADMIN_KEY + '（改环境变量 ADMIN_KEY 换掉）');
  console.log('  订单库：' + DB_FILE);
  console.log('  查课通道：' + (CHAXUE.uid && CHAXUE.key
    ? '已配置 → ' + CHAXUE.upstream
    : '未配置 uid / key（查课会返回提示，不影响下单）'));
  console.log('');
});