/* ==========================================================================
   宇予优选 · 交互逻辑
   首页展示 → 查课 → 勾选课程 → 按门计价 → 支付 → 订单查询 → 后台管理
   ========================================================================== */
(function () {
  'use strict';

  var LS = {
    products: 'yy_products_v1',
    cats:     'yy_cats_v1',
    orders:   'yy_orders_v1',
    contacts: 'yy_contacts_v1',
    notice:   'yy_notice_v1',
    seen:     'yy_notice_seen_v1',
    admin:    'yy_admin_v1'
  };

  var SITE = window.SITE || {};
  var CATS = (window.CATEGORIES || []).slice();
  var DEFAULT_PRODUCTS = (window.PRODUCTS || []).slice();

  var state = {
    cat: 'all',
    kw: '',
    sort: 'default',
    products: [],
    cats: CATS,
    notice: null,
    contacts: [],
    admin: false,
    currentId: null,
    remarks: [],
    configs: {},
    courses: [],
    picked: {},
    payMethod: 'alipay',
    order: null,
    batch: null,
    verified: null,
    pickedAdmin: {}
  };

  /* ---------------- 工具 ---------------- */
  function $(id) { return document.getElementById(id); }
  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function money(n) { return '¥' + (Number(n) || 0).toFixed(2); }
  function salesText(n) {
    n = Number(n) || 0;
    if (n >= 10000) return (n / 10000).toFixed(1) + '万';
    return n.toLocaleString('zh-CN');
  }
  function moneyShort(n) {
    var v = Number(n) || 0;
    return Number.isInteger(v) ? String(v) : v.toFixed(2).replace(/0$/, '');
  }
  function soft(hex, ratio) {
    var m = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex || '#06b6d4');
    if (!m) return '#f1f5f9';
    var r = parseInt(m[1], 16), g = parseInt(m[2], 16), b = parseInt(m[3], 16);
    var k = typeof ratio === 'number' ? ratio : 0.1;
    var f = function (c) { return Math.round(255 - (255 - c) * k); };
    return 'rgb(' + f(r) + ',' + f(g) + ',' + f(b) + ')';
  }
  function uid() {
    return 'YY' + Date.now().toString(36).toUpperCase().slice(-6) + Math.random().toString(36).toUpperCase().slice(2, 5);
  }
  function nowText(d) {
    d = d || new Date();
    var p = function (x) { return x < 10 ? '0' + x : '' + x; };
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes());
  }
  function readLS(k, fb) {
    try { var raw = localStorage.getItem(k); return raw ? JSON.parse(raw) : fb; } catch (e) { return fb; }
  }
  function writeLS(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }

  var toastTimer;
  function toast(msg) {
    var el = $('toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove('show'); }, 2400);
  }

  /* ---------------- 弹窗 ---------------- */
  function openModal(id) {
    var el = $(id);
    if (!el) return;
    el.classList.add('open');
    document.body.style.overflow = 'hidden';
  }
  function closeModal(id, e) {
    if (e && e.target && e.target !== $(id)) return;
    var el = $(id);
    if (!el) return;
    el.classList.remove('open');
    if (!document.querySelector('.modal-overlay.open')) document.body.style.overflow = '';
  }
  function closeAllModals() {
    var l = document.querySelectorAll('.modal-overlay.open');
    for (var i = 0; i < l.length; i++) l[i].classList.remove('open');
    document.body.style.overflow = '';
  }
  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape') return;
    var open = document.querySelectorAll('.modal-overlay.open');
    if (open.length) open[open.length - 1].classList.remove('open');
    if (!document.querySelector('.modal-overlay.open')) document.body.style.overflow = '';
  });

  /* ---------------- 数据 ---------------- */
  function normalize(p) {
    p = p || {};
    return {
      id: p.id || 'p' + Math.random().toString(36).slice(2, 8),
      name: p.name || '未命名商品',
      category: p.category || 'other',
      logoText: p.logoText || '',
      desc: p.desc || '',
      detail: p.detail || '',
      tag: p.tag || '',
      loginMode: p.loginMode === 'school' ? 'school' : 'phone',
      schools: Array.isArray(p.schools) ? p.schools.filter(Boolean) : [],
      price: Number(p.price) || 0,
      originalPrice: Number(p.originalPrice) || 0,
      sales: Number(p.sales) || 0,
      stockLimit: Number(p.stockLimit) || 0,
      stockLeft: Number(p.stockLeft) || 0,
      remarks: Array.isArray(p.remarks) ? p.remarks.filter(Boolean) : [],
      configs: Array.isArray(p.configs) ? p.configs : [],
      courses: Array.isArray(p.courses) ? p.courses : [],
      link: typeof p.link === 'string' ? p.link.trim() : '',
      off: !!p.off
    };
  }

  function loadData() {
    var savedP = readLS(LS.products, null);
    state.products = (Array.isArray(savedP) && savedP.length ? savedP : DEFAULT_PRODUCTS).map(normalize);
    var savedC = readLS(LS.cats, null);
    state.cats = (Array.isArray(savedC) && savedC.length ? savedC : CATS).filter(function (c) { return c && c.key; });
    if (!state.cats.length) state.cats = CATS;
    state.notice = readLS(LS.notice, null) || {
      title: SITE.noticeTitle || '注意事项',
      content: SITE.noticeContent || '',
      auto: SITE.noticeAutoShow !== false
    };
    var c = readLS(LS.contacts, null);
    state.contacts = Array.isArray(c) ? c : (SITE.contacts || []).slice();
    state.admin = readLS(LS.admin, false) === true;
    state.payMethod = (SITE.payMethods && SITE.payMethods[0] && SITE.payMethods[0].key) || 'alipay';
  }

  function catOf(key) {
    for (var i = 0; i < state.cats.length; i++) if (state.cats[i].key === key) return state.cats[i];
    return { key: key, label: key || '其他', color: '#94a3b8' };
  }
  function byId(id) {
    for (var i = 0; i < state.products.length; i++) if (state.products[i].id === id) return state.products[i];
    return null;
  }
  function onSale() { return state.products.filter(function (p) { return !p.off; }); }

  /* ---------------- 站点文案 ---------------- */
  function applySite() {
    document.title = (SITE.siteName || '网课下单') + ' · ' + (SITE.titleSuffix || '网课一站式下单');
    if ($('siteName')) $('siteName').textContent = SITE.siteName || '网课下单';
    if ($('logoImg') && SITE.logoImg) $('logoImg').src = SITE.logoImg;
    if ($('heroTitle') && SITE.heroTitle) $('heroTitle').textContent = SITE.heroTitle;
    if ($('heroSub') && SITE.heroSub) $('heroSub').textContent = SITE.heroSub;
    if ($('footerTitle') && SITE.footerTitle) $('footerTitle').textContent = SITE.footerTitle;
    if ($('footerSub') && SITE.footerSub) $('footerSub').textContent = SITE.footerSub;
    if ($('contactDesc') && SITE.contactDesc) $('contactDesc').textContent = SITE.contactDesc;
    if ($('noticeTitle')) $('noticeTitle').textContent = state.notice.title || '注意事项';
  }

  /* ---------------- 类目栏 ---------------- */
  function renderCats() {
    var box = $('platformList');
    if (!box) return;
    var list = onSale();
    box.innerHTML = state.cats.map(function (c) {
      var n = c.key === 'all' ? list.length : list.filter(function (p) { return p.category === c.key; }).length;
      return '<li class="' + (state.cat === c.key ? 'active' : '') + '" onclick="selectCategory(\'' + esc(c.key) + '\')">' +
        '<span class="platform-dot" style="background:' + esc(c.color) + '"></span>' +
        '<span>' + esc(c.label) + '</span>' +
        '<span class="plat-count">' + (c.key === 'all' ? '' : n) + '</span></li>';
    }).join('');

    if ($('prodCategory')) {
      $('prodCategory').innerHTML = state.cats.filter(function (c) { return c.key !== 'all'; })
        .map(function (c) { return '<option value="' + esc(c.key) + '">' + esc(c.label) + '</option>'; }).join('');
    }
  }

  /* ---------------- 商品列表 ---------------- */
  function visible() {
    var kw = state.kw.trim().toLowerCase();
    var list = onSale().filter(function (p) {
      if (state.cat !== 'all' && p.category !== state.cat) return false;
      if (!kw) return true;
      return [p.name, p.desc, p.detail, catOf(p.category).label].join(' ').toLowerCase().indexOf(kw) >= 0;
    });
    if (state.sort === 'sales') list.sort(function (a, b) { return b.sales - a.sales; });
    else if (state.sort === 'price-asc') list.sort(function (a, b) { return a.price - b.price; });
    else if (state.sort === 'price-desc') list.sort(function (a, b) { return b.price - a.price; });
    return list;
  }

  function cardHtml(p, i) {
    var cat = catOf(p.category);
    var left = p.stockLeft > 0 ? p.stockLeft : p.stockLimit;
    var limitLine = p.stockLimit > 0
      ? '<div class="product-limit' + (left <= 10 ? ' is-urgent' : '') + '">限量 ' + p.stockLimit + ' 份 · 仅剩 ' + left + ' 份</div>'
      : '';
    return '<article class="product-card" style="--plat:' + esc(cat.color) + ';--plat-soft:' + esc(soft(cat.color)) +
        ';animation-delay:' + (i * 0.02) + 's" onclick="openOrder(\'' + esc(p.id) + '\')">' +
      '<div class="product-img-wrap">' +
        '<span class="platform-badge">' + esc(p.tag || cat.label) + '</span>' +
        (p.stockLimit > 0 ? '<span class="limit-flag">限量</span>' : '') +
        '<div class="product-logo' + (cat.logo ? ' is-img' : '') + '">' +
          (cat.logo ? '<img src="' + esc(cat.logo) + '" alt="' + esc(cat.label) + '" loading="lazy">'
                    : esc(p.logoText || cat.label.slice(0, 2))) + '</div>' +
        '<div class="product-plat-name">' + esc(cat.label) + '</div>' +
      '</div>' +
      '<div class="product-info">' +
        '<div class="product-name">' + esc(p.name) + '</div>' +
        (p.desc ? '<div class="product-desc">' + esc(p.desc) + '</div>' : '') +
        '<div class="product-price-row">' +
          '<span class="product-price"><span class="cur">¥</span><span class="price-int">' + moneyShort(p.price) + '</span></span>' +
          (p.originalPrice > p.price ? '<span class="product-original">¥' + moneyShort(p.originalPrice) + '</span>' : '') +
        '</div>' +
        limitLine +
        '<div class="product-footer">' +
          '<span class="product-sales">已售 ' + salesText(p.sales) + '</span>' +
          '<button class="btn-order-now" onclick="event.stopPropagation();openOrder(\'' + esc(p.id) + '\')">立即下单</button>' +
        '</div>' +
      '</div>' +
    '</article>';
  }

  function renderProducts() {
    var grid = $('productGrid'), empty = $('emptyState');
    var list = visible();
    if ($('resultCount')) $('resultCount').textContent = '共 ' + list.length + ' 件商品';
    if (!list.length) {
      grid.innerHTML = '';
      if (empty) empty.style.display = 'block';
      return;
    }
    if (empty) empty.style.display = 'none';
    grid.innerHTML = list.map(cardHtml).join('');
  }

  function renderStats() {
    if ($('statProducts')) $('statProducts').textContent = onSale().length;
    if ($('statPlatforms')) $('statPlatforms').textContent = state.cats.filter(function (c) { return c.key !== 'all'; }).length;
  }

  function selectCategory(key) {
    state.cat = key;
    renderCats();
    renderProducts();
    if (window.innerWidth < 1024) {
      var g = $('productGrid');
      if (g) g.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }
  function filterProducts() {
    state.kw = $('searchInput') ? $('searchInput').value : '';
    renderProducts();
  }
  function setSort(key) {
    state.sort = key;
    var b = document.querySelectorAll('#sortOptions button');
    for (var i = 0; i < b.length; i++) b[i].classList.toggle('active', b[i].getAttribute('data-sort') === key);
    renderProducts();
  }

  /* ---------------- 下单页 ---------------- */
  function openOrder(id) {
    var p = byId(id);
    if (!p) { toast('商品不存在或已下架'); return; }
    state.currentId = p.id;
    state.remarks = [];
    state.configs = {};
    state.courses = [];
    state.picked = {};
    state.order = null;
    state.batch = null;
    state.verified = null;

    var cat = catOf(p.category);
    $('opProductBox').innerHTML =
      (cat.logo
        ? '<div class="op-product-img is-img"><img src="' + esc(cat.logo) + '" alt="' + esc(cat.label) + '"></div>'
        : '<div class="op-product-img" style="background:' + esc(soft(cat.color, 0.16)) + ';color:' + esc(cat.color) +
          ';font-weight:800">' + esc(p.logoText || cat.label.slice(0, 2)) + '</div>') +
      '<div class="op-product-main">' +
        '<div class="op-product-name">' + esc(p.name) + '</div>' +
        '<div class="op-product-desc">' + esc(p.desc || cat.label) + '</div>' +
      '</div>' +
      '<div class="op-product-price">' + money(p.price) + '<small> / 门</small></div>';

    var detail = p.detail || p.desc || '';
    if (detail) {
      $('opDetailBox').style.display = '';
      $('opDetailBody').textContent = detail;
      $('opDetailBody').classList.remove('expanded');
      $('opDetailToggle').style.display = 'none';
      setTimeout(function () {
        var b = $('opDetailBody');
        if (b && b.scrollHeight > b.clientHeight + 4) {
          $('opDetailToggle').style.display = '';
          $('opDetailToggle').textContent = '展开全文 ▾';
        }
      }, 30);
    } else $('opDetailBox').style.display = 'none';

    var isPhone = p.loginMode === 'phone';
    $('opFormRow').classList.toggle('is-phone', isPhone);
    $('opSchoolGroup').style.display = isPhone ? 'none' : '';
    $('opAccountLabel').textContent = isPhone ? '手机号' : '账号';
    $('opAccount').placeholder = isPhone ? '手机号' : '学号 / 账号';
    $('opSchoolList').innerHTML = p.schools.map(function (s) { return '<option value="' + esc(s) + '">'; }).join('');
    $('opSchool').value = '';
    $('opAccount').value = '';
    $('opPassword').value = '';

    if (p.remarks.length) {
      $('opRemarkBox').style.display = '';
      $('opRemarkChips').innerHTML = p.remarks.map(function (r) {
        return '<span class="rm-chip" data-remark="' + esc(r) + '" onclick="toggleRemark(this)">' + esc(r) + '</span>';
      }).join('');
      $('opRemarkTag').textContent = '未选';
      $('opRemarkTag').className = 'rw-tag';
    } else {
      $('opRemarkBox').style.display = 'none';
      $('opRemarkChips').innerHTML = '';
    }

    if (p.configs.length) {
      $('opConfigWrap').style.display = '';
      $('opConfigFields').innerHTML = p.configs.map(function (c) {
        return '<div class="op-config-item"><label>' + esc(c.label) + '</label>' +
          '<select data-config="' + esc(c.key) + '" onchange="setConfig(this)">' +
          (c.options || []).map(function (o) { return '<option value="' + esc(o) + '">' + esc(o) + '</option>'; }).join('') +
          '</select></div>';
      }).join('');
      var sels = $('opConfigFields').querySelectorAll('select');
      for (var i = 0; i < sels.length; i++) state.configs[sels[i].getAttribute('data-config')] = sels[i].value;
      $('opConfigWrap').open = false;
    } else {
      $('opConfigWrap').style.display = 'none';
      $('opConfigFields').innerHTML = '';
    }

    $('opCourseBox').innerHTML = '<div class="rw-empty"><div class="ico">📚</div>' +
      '<p>请先填写学校信息，然后点击「查课」</p>' +
      '<small>查课结果会显示在这里，可勾选需要办理的课程</small></div>';
    $('opCourseTag').textContent = '等待查课';
    $('opCourseTag').className = 'rw-tag';
    $('opSelectAll').checked = false;
    $('opSelectAll').disabled = true;
    $('opSubmitBtn').disabled = true;
    $('opSubmitBtn').classList.add('is-disabled');

    updateSummary();
    openModal('orderPageOverlay');
    setTimeout(function () { if ($('opAccount')) $('opAccount').focus(); }, 150);
  }

  function toggleOpDetail() {
    var b = $('opDetailBody');
    var on = b.classList.toggle('expanded');
    $('opDetailToggle').textContent = on ? '收起 ▴' : '展开全文 ▾';
  }
  function toggleRemark(el) {
    var r = el.getAttribute('data-remark');
    var i = state.remarks.indexOf(r);
    if (i >= 0) { state.remarks.splice(i, 1); el.classList.remove('on'); }
    else { state.remarks.push(r); el.classList.add('on'); }
    $('opRemarkTag').textContent = state.remarks.length ? '已选 ' + state.remarks.length : '未选';
    $('opRemarkTag').className = 'rw-tag' + (state.remarks.length ? ' ok' : '');
    updateSummary();
  }
  function setConfig(sel) {
    state.configs[sel.getAttribute('data-config')] = sel.value;
    updateSummary();
  }

  /* 天河商品自带的高级选项：查课返回后动态画出来（备注多选 + 输入项） */
  function renderChaxueOptions(opt) {
    var cfgWrap = $('opConfigWrap'), cfgBox = $('opConfigFields');
    var rkWrap = $('opRemarkBox'), rkChips = $('opRemarkChips');
    if (!cfgWrap || !rkChips) return;
    state.remarks = [];
    state.configs = {};
    var remarks = (opt && Array.isArray(opt.remarks)) ? opt.remarks : [];
    var flagItems = [];
    ((opt && opt.config) || []).forEach(function (c) {
      if (c && c.option_items && c.option_items.length) {
        c.option_items.forEach(function (it) { if (it && it.label) flagItems.push(it.label); });
      }
    });
    var chips = remarks.concat(flagItems);
    if (chips.length) {
      rkWrap.style.display = '';
      rkChips.innerHTML = chips.map(function (r) {
        return '<span class="rm-chip" data-remark="' + esc(r) + '" onclick="toggleRemark(this)">' + esc(r) + '</span>';
      }).join('');
      $('opRemarkTag').textContent = '未选';
      $('opRemarkTag').className = 'rw-tag';
    } else if (!rkChips.children.length) {
      /* 天河这个商品没配备注项，商品本身也没静态备注，才整块收起来 */
      rkWrap.style.display = 'none';
    }

    var inputs = ((opt && opt.config) || []).filter(function (c) { return c && !c.option_items && c.value; });
    if (inputs.length) {
      cfgWrap.style.display = '';
      cfgBox.innerHTML = inputs.map(function (c) {
        var ph = c.type === 'input-pair' ? '随机范围，如 1-3' : '可不填';
        return '<div class="op-config-item"><label>' + esc(c.label) + '</label>' +
          '<input data-config="' + esc(c.value) + '" oninput="setConfigInput(this)" placeholder="' + ph + '" ' +
          'style="width:100%;padding:8px 10px;border:1px solid #e5e7eb;border-radius:8px;font-size:0.85rem"></div>';
      }).join('');
      cfgWrap.open = true;
    } else {
      cfgWrap.style.display = 'none';
      cfgBox.innerHTML = '';
    }
    updateSummary();
  }
  function setConfigInput(el) {
    var k = el.getAttribute('data-config');
    var v = String(el.value || '').trim();
    if (v) state.configs[k] = v; else delete state.configs[k];
    updateSummary();
  }

  /* ---------------- 查课 ---------------- */
  function queryCourses() {
    var p = byId(state.currentId);
    if (!p) return;
    var school = ($('opSchool') ? $('opSchool').value : '').trim();
    var account = ($('opAccount') ? $('opAccount').value : '').trim();
    var password = ($('opPassword') ? $('opPassword').value : '').trim();

    if (p.loginMode === 'school' && !school) { toast('请先填写学校名称'); return; }
    if (!account) { toast(p.loginMode === 'phone' ? '请先填写手机号' : '请先填写账号'); return; }
    if (!password) { toast('请先填写密码'); return; }

    $('opCourseTag').textContent = '查课中…';
    $('opCourseTag').className = 'rw-tag run';
    $('opQueryBtn').disabled = true;
    $('opCourseBox').innerHTML = skeleton();
    $('opSelectAll').checked = false;
    $('opSelectAll').disabled = true;

    if (apiEnabled()) {
      fetch((SITE.chaxueApi || apiBase() + '/api/chaxue'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ school: school, account: account, password: password, productId: p.id })
      }).then(function (r) { return r.json(); }).then(function (res) {
        if (res && res.ok && Array.isArray(res.courses)) {
          renderChaxueOptions(res && res.options);
          applyCourses(res.courses);
          /* 只有查课成功过，才允许下单；记录这次用的账号密码，后面改了就失效 */
          state.verified = { productId: p.id, school: school, account: account, password: password };
        } else failCourses((res && res.msg) || '查课失败，请核对账号密码');
      }).catch(function () {
        failCourses('连不上查课服务（' + (SITE.chaxueApi || apiBase() + '/api/chaxue') + '）。双击 yuyustudy 里的「启动后端.bat」，等黑窗口出现 8788 再点查课');
      })
        .then(function () { $('opQueryBtn').disabled = false; });
    } else {
      setTimeout(function () {
        var src = (p.courses && p.courses.length) ? p.courses : (window.DEMO_COURSES || []);
        applyCourses(src.map(function (c, i) {
          return { id: c.id || 'c' + i, name: c.name || '课程 ' + (i + 1), teacher: c.teacher || '—', status: c.status || '进行中' };
        }));
        state.verified = { productId: p.id, school: school, account: account, password: password };
        $('opQueryBtn').disabled = false;
      }, 650);
    }
  }

  function skeleton() {
    var row = '<div class="sk-row"><div class="sk-box sk-avatar"></div><div class="sk-lines">' +
      '<div class="sk-box sk-line" style="width:70%"></div><div class="sk-box sk-line" style="width:40%"></div></div></div>';
    return row + row + row;
  }

  function applyCourses(courses) {
    state.courses = courses.map(function (c, i) {
      return { id: c.id || 'c' + i, name: c.name || '课程 ' + (i + 1), teacher: c.teacher || '—', status: c.status || '' };
    });
    state.picked = {};   /* 默认不勾：验证通过后由用户自己挑要刷的课 */

    if (!state.courses.length) {
      $('opCourseTag').textContent = '没有课程';
      $('opCourseTag').className = 'rw-tag err';
      $('opCourseBox').innerHTML = '<div class="rw-empty"><div class="ico">😶</div><p>该账号下没有查到课程</p>' +
        '<small>核对学校 / 账号后重试，或联系客服</small></div>';
      $('opSubmitBtn').disabled = true;
      $('opSubmitBtn').classList.add('is-disabled');
      updateSummary();
      return;
    }

    $('opCourseTag').textContent = '查到 ' + state.courses.length + ' 门';
    $('opCourseTag').className = 'rw-tag ok';
    $('opSelectAll').disabled = false;
    $('opSelectAll').checked = false;
    $('opSubmitBtn').disabled = false;
    $('opSubmitBtn').classList.remove('is-disabled');
    renderCourses();
    updateSummary();
    toast('验证通过，查到 ' + state.courses.length + ' 门课程，请勾选要刷的课');
  }

  function failCourses(msg) {
    state.verified = null;
    state.courses = [];
    state.picked = {};
    $('opCourseTag').textContent = '查课失败';
    $('opCourseTag').className = 'rw-tag err';
    $('opCourseBox').innerHTML = '<div class="rw-empty"><div class="ico">⚠️</div><p>' + esc(msg) + '</p>' +
      '<small>可以点「查课」重试，或联系客服协助</small></div>';
    $('opSubmitBtn').disabled = true;
    $('opSubmitBtn').classList.add('is-disabled');
    updateSummary();
  }

  function chip(st) {
    var cls = 'wait';
    if (/完成|已过/.test(st)) cls = 'ok';
    if (/失败|异常/.test(st)) cls = 'err';
    return '<span class="chip ' + cls + '">' + esc(st || '未知') + '</span>';
  }

  function renderCourses() {
    var p = byId(state.currentId);
    $('opCourseBox').innerHTML = state.courses.map(function (c) {
      var on = state.picked[c.id];
      return '<label class="course-row' + (on ? ' on' : '') + '">' +
        '<input type="checkbox" ' + (on ? 'checked' : '') + ' onclick="toggleCourse(\'' + esc(c.id) + '\',this.checked)">' +
        '<span class="course-main"><span class="course-name">' + esc(c.name) + '</span>' +
        '<span class="course-meta">教师：' + esc(c.teacher) + ' · 平台：' + esc(catOf(p.category).label) + '</span></span>' +
        chip(c.status) + '<span class="course-price">' + money(p.price) + '</span></label>';
    }).join('');
  }

  function toggleCourse(id, on) {
    state.picked[id] = !!on;
    $('opSelectAll').checked = state.courses.every(function (c) { return state.picked[c.id]; });
    renderCourses();
    updateSummary();
  }
  function toggleAllCourses(on) {
    state.courses.forEach(function (c) { state.picked[c.id] = !!on; });
    $('opSelectAll').checked = !!on;
    renderCourses();
    updateSummary();
  }
  function pickedCourses() {
    return state.courses.filter(function (c) { return state.picked[c.id]; });
  }

  /* ---------------- 计价 ---------------- */
  function updateSummary() {
    var p = byId(state.currentId);
    if (!p) return;
    var school = ($('opSchool') ? $('opSchool').value : '').trim();
    var account = ($('opAccount') ? $('opAccount').value : '').trim();
    var picked = pickedCourses();
    var total = Math.round((Number(p.price) || 0) * picked.length * 100) / 100;

    $('opAccountRowLabel').textContent = p.loginMode === 'phone' ? '手机号' : '学校 / 账号';
    var who = [];
    if (p.loginMode === 'school' && school) who.push(school);
    if (account) who.push(account);
    $('opAccountSummary').textContent = who.length ? who.join(' / ') : '—';
    $('opSelectedCount').textContent = picked.length + ' 门';
    $('opUnitPrice').textContent = money(p.price) + ' / 门';
    $('opTotal').textContent = money(total);

    var bits = [];
    if (state.remarks.length) bits.push(state.remarks.join(' / '));
    Object.keys(state.configs).forEach(function (k) {
      var cfg = (p.configs || []).filter(function (x) { return x.key === k; })[0];
      bits.push((cfg ? cfg.label : k) + '：' + state.configs[k]);
    });
    $('opRemarkRow').style.display = bits.length ? '' : 'none';
    $('opRemarkSummary').textContent = bits.length ? bits.join('；') : '—';

    var ok = picked.length > 0;
    $('opSubmitBtn').disabled = !ok;
    $('opSubmitBtn').classList.toggle('is-disabled', !ok);
    $('opSubmitBtn').textContent = ok ? ('提交订单并支付 · ' + money(total)) : '提交订单并支付';
  }

  /* ---------------- 提交 / 支付 ---------------- */
  function buildLink(link, o) {
    return String(link)
      .replace(/\{school\}/g, encodeURIComponent(o.school || ''))
      .replace(/\{account\}/g, encodeURIComponent(o.account || ''))
      .replace(/\{qty\}/g, encodeURIComponent(o.qty))
      .replace(/\{amount\}/g, encodeURIComponent(o.amount))
      .replace(/\{orderid\}/g, encodeURIComponent(o.id))
      .replace(/\{courses\}/g, encodeURIComponent((o.courses || []).join('|')));
  }
  function payUrlOf(o) {
    var p = byId(o.productId);
    if (p && p.link) return buildLink(p.link, o);
    if (SITE.payUrlTemplate) return buildLink(SITE.payUrlTemplate, o);
    return '';
  }

  function submitOrderPage() {
    var p = byId(state.currentId);
    if (!p) return;

    /* 必须先查课验证通过：账号密码不对就拿不到课程列表，也就走不到这一步 */
    var cur = {
      productId: p.id,
      school: ($('opSchool') ? $('opSchool').value : '').trim(),
      account: ($('opAccount') ? $('opAccount').value : '').trim(),
      password: ($('opPassword') ? $('opPassword').value : '')
    };
    var v = state.verified;
    if (!v || v.productId !== cur.productId || v.account !== cur.account ||
        v.password !== cur.password || v.school !== cur.school) {
      toast('请先点「查课」验证账号密码，查到课程后再勾选下单');
      return;
    }
    if (!state.courses.length) { toast('这个账号下没有课程，不能下单'); return; }

    var picked = pickedCourses();
    if (!picked.length) { toast('请至少勾选一门课程'); return; }

    var o = {
      id: uid(),
      productId: p.id,
      name: p.name,
      platform: catOf(p.category).label,
      school: ($('opSchool') ? $('opSchool').value : '').trim(),
      account: ($('opAccount') ? $('opAccount').value : '').trim(),
      loginMode: p.loginMode,
      qty: picked.length,
      price: p.price,
      amount: Math.round((Number(p.price) || 0) * picked.length * 100) / 100,
      courses: picked.map(function (c) { return c.name; }),
      // 课程 id 也要留：自动交单时天河按 kcid 建单，丢了就只能人工
      courseIds: picked.map(function (c) { return { id: c.id, name: c.name }; }),
      remarks: state.remarks.slice(),
      configs: JSON.parse(JSON.stringify(state.configs)),
      payMethod: state.payMethod,
      rawLink: p.link || '',
      time: nowText(),
      status: '待支付'
    };
    o.link = payUrlOf(o);
    state.order = o;
    saveOrder(o);
    postOrder(o, ($('opPassword') ? $('opPassword').value : ''));

    if ($('checkoutAccount')) $('checkoutAccount').textContent = [o.school, o.account].filter(Boolean).join(' / ') || '—';
    if ($('checkoutCount')) $('checkoutCount').textContent = o.qty + ' 门';
    if ($('checkoutUnit')) $('checkoutUnit').textContent = money(o.price) + ' / 门';
    if ($('checkoutTotal')) $('checkoutTotal').textContent = money(o.amount);
    renderPaymentMethods();
    openModal('paymentModalOverlay');
  }

  function dropOrder(id) {
    var list = readLS(LS.orders, []);
    if (!Array.isArray(list)) return;
    list = list.filter(function (x) { return x.id !== id; });
    writeLS(LS.orders, list.slice(0, 200));
  }

  function saveOrder(o) {
    var list = readLS(LS.orders, []);
    if (!Array.isArray(list)) list = [];
    for (var i = 0; i < list.length; i++) if (list[i].id === o.id) { list[i] = o; writeLS(LS.orders, list); return; }
    list.unshift(o);
    writeLS(LS.orders, list.slice(0, 200));
  }

  /* ======================================================================
     订单服务对接（api-server.js）
     SITE.apiBase 留空 = 只用本机 localStorage，不请求服务器
     ====================================================================== */
  function apiBase() {
    var b = (SITE.apiBase || '').trim();
    if (b) return b.replace(/\/+$/, '');
    /* 没单独配 apiBase 时，从查课地址推：http://x/api/chaxue → http://x */
    var c = (SITE.chaxueApi || '').trim();
    var m = c.match(/^(https?:\/\/[^\/]+)/i);
    if (m) return m[1];
    /* 后端同域托管前端时（部署到公网就是这样），接口就在当前域名下 */
    if (location.protocol === 'http:' || location.protocol === 'https:') return location.origin;
    /* 直接双击 index.html（file://）时，接口在本机 8788 */
    return 'http://127.0.0.1:8788';
  }
  function apiEnabled() { return !!apiBase(); }

  function apiRequest(pathname, opts) {
    opts = opts || {};
    var url = apiBase() + pathname;
    var cfg = {
      method: opts.method || 'GET',
      headers: { 'Content-Type': 'application/json' }
    };
    if (opts.admin) cfg.headers['X-Admin-Key'] = SITE.apiAdminKey || '';
    if (opts.body !== undefined) cfg.body = JSON.stringify(opts.body);
    return fetch(url, cfg).then(function (r) {
      return r.json().catch(function () { return { ok: false, msg: 'HTTP ' + r.status }; });
    }).then(function (res) {
      if (!res || res.ok !== true) throw new Error((res && res.msg) || '接口返回异常');
      return res;
    });
  }

  /* 建单：失败也不阻断付款流程，只提示一次
     服务端一门课建一张单（和噜噜一致），返回 orders[]，本机就存成多条 */
  function postOrder(o, pwd) {
    if (!apiEnabled()) return;
    apiRequest('/api/orders', {
      method: 'POST',
      body: {
        id: o.id, productId: o.productId, name: o.name, school: o.school,
        account: o.account, loginMode: o.loginMode, qty: o.qty, price: o.price,
        amount: o.amount, courses: o.courses, courseIds: o.courseIds,
        remarks: o.remarks, configs: o.configs,
        payMethod: o.payMethod, link: o.link, time: o.time,
        // 密码只随这次请求发给后端用于验证 + 交单，不落本机存储
        password: pwd || ''
      }
    }).then(function (res) {
      var created = res.orders || (res.order ? [res.order] : []);
      if (!created.length) return;
      dropOrder(o.id);
      var list = created.map(function (r) {
        return {
          id: r.id, batchId: res.batchId || '', productId: r.productId, name: r.name,
          school: r.school, account: r.account, qty: r.qty, price: r.price, amount: r.amount,
          courses: r.courses, courseIds: r.courseIds, remarks: r.remarks, configs: r.configs,
          link: r.link, time: r.time, status: r.statusText || r.status,
          upstream: r.upstream || null, payMethod: r.payMethod || o.payMethod
        };
      });
      list.forEach(saveOrder);
      state.batch = list;
      o.batchId = res.batchId || '';
      if (res.batchId) o.id = res.batchId;
      o.qty = res.qty || list.length;
      o.amount = Number(res.amount) || list.reduce(function (s, x) { return s + (Number(x.amount) || 0); }, 0);
      var bad = list.filter(function (x) { return x.upstream && !x.upstream.ok; });
      if (bad.length) {
        toast(bad.length + ' 门没交单成功，已转人工：' + ((bad[0].upstream && bad[0].upstream.msg) || ''));
      }
    }).catch(function (e) {
      toast('订单没提交到服务器：' + e.message);
    });
  }

  /* 拉服务器订单，用服务端状态覆盖本机缓存 */
  function syncOrdersFromApi(cb) {
    if (!apiEnabled()) { cb(false); return; }
    var kw = ($('wkAccountInput') && $('wkAccountInput').value || '').trim();
    apiRequest('/api/orders' + (kw ? ('?account=' + encodeURIComponent(kw)) : ''))
      .then(function (res) {
        var remote = res.orders || [];
        var local = readLS(LS.orders, []);
        if (!Array.isArray(local)) local = [];
        remote.forEach(function (r) {
          var hit = -1;
          for (var i = 0; i < local.length; i++) if (local[i].id === r.id) { hit = i; break; }
          var merged = {
            id: r.id, productId: r.productId, name: r.name, school: r.school,
            account: r.account, qty: r.qty, price: r.price, amount: r.amount,
            courses: r.courses, remarks: r.remarks, configs: r.configs,
            link: r.link, time: r.time,
            status: r.statusText || r.status,
            history: r.history || []
          };
          /* 本机刚标记过“已付款”，服务端还停在待接单时不要把它覆盖回去 */
          if (hit >= 0 && local[hit].paidAt && r.status === 'pending') {
            merged.status = local[hit].status;
            merged.paidAt = local[hit].paidAt;
          }
          if (hit >= 0) local[hit] = merged; else local.unshift(merged);
        });
        writeLS(LS.orders, local.slice(0, 200));
        cb(true);
      })
      .catch(function (e) {
        toast('无法连接订单服务：' + e.message);
        cb(false);
      });
  }

  /* 后台工单看板 */
  var TICKET_NEXT = { pending: 'processing', processing: 'done', confirming: 'done' };

  function renderTicketBoard() {
    var box = $('ticketBoard');
    if (!box) return;
    if (!apiEnabled()) {
      box.innerHTML = '<p class="field-tip">还没有配置订单服务地址（SITE.apiBase），当前只记录在本机浏览器。</p>';
      return;
    }
    box.innerHTML = '<p class="field-tip">正在加载工单…</p>';
    apiRequest('/api/admin/orders', { admin: true })
      .then(function (res) {
        var stats = res.byStatus || {};
        var head = '<div class="ticket-stats">' +
          '<span>待接单 <b>' + (stats.pending || 0) + '</b></span>' +
          '<span>处理中 <b>' + (stats.processing || 0) + '</b></span>' +
          '<span>已完成 <b>' + (stats.done || 0) + '</b></span>' +
          '<span>营收 <b>¥' + (Number(res.revenue) || 0).toFixed(2) + '</b></span>' +
          '</div>' +
          '<div style="margin:6px 0"><button class="btn-mini" onclick="syncWkProgress(this)">同步天河进度</button></div>';
        var list = (res.orders || []);
        if (!list.length) {
          box.innerHTML = head + '<p class="field-tip">还没有工单</p>';
          return;
        }
        box.innerHTML = head + list.slice(0, 60).map(function (o) {
          var next = TICKET_NEXT[o.status];
          return '<div class="ticket-row">' +
            '<div class="ticket-main">' +
              '<div class="ticket-top">' +
                '<span class="ord-no">' + esc(o.id) + '</span>' +
                '<span class="ord-chip ' + (o.status === 'done' ? 'ok' : 'wait') + '">' + esc(o.statusText || o.status) + '</span>' +
                '<span class="ord-amt">' + money(o.amount) + '</span>' +
              '</div>' +
              '<div class="ticket-sub">' + esc(o.name) + ' · ' + o.qty + ' 门 · ' + esc(o.account) +
                (o.school ? '（' + esc(o.school) + '）' : '') + '</div>' +
              '<div class="ticket-sub">课程：' + esc((o.courses || []).join('、') || '—') + '</div>' +
              '<div class="ticket-sub">备注：' + esc((o.remarks || []).join(' / ') || '无') + ' · ' + esc(o.time) + '</div>' +
              ((o.upstream && o.upstream.items && o.upstream.items.length) ? o.upstream.items.map(function (it) {
                return '<div class="ticket-sub">天河 ' + esc(it.kcname) + ' · ' +
                  esc(it.status || (it.ok ? '已提交' : (it.dup ? '重复订单' : '未提交'))) +
                  (it.process ? ' · ' + esc(it.process) : '') +
                  (it.yid ? ' · 单号 ' + esc(it.yid) : '') +
                  (it.yid ? ' <button class="btn-mini" onclick="wkAction(\'' + esc(o.id) + '\',\'' + esc(it.kcid) + '\',\'zt\')">暂停</button>' +
                    '<button class="btn-mini" onclick="wkAction(\'' + esc(o.id) + '\',\'' + esc(it.kcid) + '\',\'ms\')">秒刷</button>' +
                    '<button class="btn-mini" onclick="wkAction(\'' + esc(o.id) + '\',\'' + esc(it.kcid) + '\',\'xgmm\')">改密</button>' : '') +
                  '</div>';
              }).join('') : '') +
            '</div>' +
            '<div class="ticket-ops">' +
              (next ? '<button class="btn-mini" onclick="setTicketStatus(\'' + esc(o.id) + '\',\'' + next + '\')">' +
                (next === 'processing' ? '接单' : '标记完成') + '</button>' : '') +
              '<button class="btn-mini" onclick="setTicketStatus(\'' + esc(o.id) + '\',\'confirming\')">待确认</button>' +
              '<button class="btn-mini danger" onclick="setTicketStatus(\'' + esc(o.id) + '\',\'canceled\')">取消</button>' +
            '</div>' +
          '</div>';
        }).join('');
      })
      .catch(function (e) {
        box.innerHTML = '<p class="field-tip">加载失败：' + esc(e.message) + '（检查 SITE.apiBase 与 apiAdminKey）</p>';
      });
  }

  function setTicketStatus(id, status) {
    apiRequest('/api/orders/' + encodeURIComponent(id) + '/status', {
      method: 'POST', admin: true, body: { status: status }
    }).then(function () {
      toast('工单已更新');
      renderTicketBoard();
    }).catch(function (e) {
      toast('更新失败：' + e.message);
    });
  }

  /* 天河单门课程操作：暂停 / 秒刷 / 改密 */
  function wkAction(orderId, kcid, type) {
    var body = { type: type, kcid: kcid };
    if (type === 'xgmm') {
      var np = window.prompt('输入新的登录密码（至少 3 位，会同步改到天河）');
      if (np === null) return;
      if (String(np).trim().length < 3) { toast('新密码至少 3 位'); return; }
      body.newpass = String(np).trim();
    }
    if (type === 'zt' && !window.confirm('确认在天河暂停这门课？')) return;
    apiRequest('/api/orders/' + encodeURIComponent(orderId) + '/action', {
      method: 'POST', admin: true, body: body
    }).then(function (res) {
      toast((res && res.ok ? '✅ ' : '❌ ') + ((res && res.msg) || '已提交'));
      renderTicketBoard();
    }).catch(function (e) {
      toast('操作失败：' + e.message);
    });
  }

  /* 拉天河增量进度（act=pljd），需要天河给服务器 IP 加白 */
  function syncWkProgress(btn) {
    var old = btn ? btn.innerHTML : '';
    if (btn) { btn.disabled = true; btn.innerHTML = '同步中…'; }
    apiRequest('/api/wk/sync', { method: 'POST', admin: true, body: {} })
      .then(function (res) {
        toast((res && res.ok ? '✅ ' : '⚠️ ') + ((res && res.msg) || '同步完成'));
        renderTicketBoard();
      })
      .catch(function (e) { toast('同步失败：' + e.message); })
      .then(function () { if (btn) { btn.disabled = false; btn.innerHTML = old; } });
  }

  function renderPaymentMethods() {
    var list = SITE.payMethods || [];
    $('paymentMethods').innerHTML = list.map(function (m) {
      return '<div class="payment-method' + (state.payMethod === m.key ? ' selected' : '') + '" data-pay="' + esc(m.key) + '" onclick="selectPayment(this)">' +
        '<div class="pm-icon" style="background:' + esc(m.color || '#e3f2fd') + ';color:' + esc(m.fg || '#1677ff') + '">' + esc(m.icon || '💳') + '</div>' +
        '<div><div class="pm-name">' + esc(m.name) + '</div><div class="pm-desc">' + esc(m.desc || '') + '</div></div></div>';
    }).join('');
  }
  function selectPayment(el) {
    state.payMethod = el.getAttribute('data-pay');
    var all = document.querySelectorAll('.payment-method');
    for (var i = 0; i < all.length; i++) all[i].classList.remove('selected');
    el.classList.add('selected');
    if (state.order) state.order.payMethod = state.payMethod;
  }

  function confirmPayment() {
    var o = state.order;
    if (!o) return;
    o.payMethod = state.payMethod;
    closeModal('paymentModalOverlay');
    renderQr();
    openModal('payQrOverlay');
    if (o.link) window.open(o.link, '_blank', 'noopener');
  }

  function payInfo(k) {
    var l = SITE.payMethods || [];
    for (var i = 0; i < l.length; i++) if (l[i].key === k) return l[i];
    return { name: '支付', icon: '💳' };
  }

  function renderQr() {
    var o = state.order;
    if (!o) return;
    var m = payInfo(o.payMethod);
    $('payQrAmount').textContent = (Number(o.amount) || 0).toFixed(2);
    $('payQrTip').innerHTML = '请打开<b>' + esc(m.name) + '</b>「扫一扫」，扫描下方二维码付款';
    $('payQrStatus').className = 'pay-qr-status';
    $('payQrStatusText').textContent = '等待支付…';
    $('payQrNote').style.display = 'none';

    var box = $('payQrCanvas');
    if (SITE.payQrImage) {
      box.innerHTML = '<img alt="收款码" src="' + esc(SITE.payQrImage) + '">';
    } else if (SITE.payQrApi && o.link) {
      box.innerHTML = '<img alt="付款码" src="' + esc(SITE.payQrApi.replace('{payurl}', encodeURIComponent(o.link))) + '">';
    } else {
      $('payQrTip').innerHTML = '本站当前为<b>人工收款</b>：把订单号发给客服，付款后立刻开始办理';
      box.innerHTML = '<div class="qr-placeholder"><div class="qr-ph-ico">🧾</div><p>联系客服付款</p>' +
        '<small>订单号 ' + esc(o.id) + '<br>金额 ' + money(o.amount) + '<br>发给客服即可</small></div>';
      var note = $('payQrNote');
      note.style.display = '';
      note.textContent = '订单号 ' + o.id + ' · ' + money(o.amount) + '，点下方「我已完成支付」后客服会核销。';
    }
  }

  function manualCheckPay() {
    var o = state.order;
    if (!o) return;
    /* 一门一单：整批一起标成「待确认到账」 */
    var all = (state.batch && state.batch.length) ? state.batch : [o];
    all.forEach(function (x) {
      x.status = '待确认到账';
      x.paidAt = nowText();
      x.payMethod = state.payMethod;
      saveOrder(x);
      /* 同步给后端，后台看板和客服才看得到“已付款待核销” */
      if (apiEnabled()) {
        apiRequest('/api/orders/' + encodeURIComponent(x.id) + '/paid', { method: 'POST', body: {} }).catch(function () {});
      }
    });
    $('payQrStatus').className = 'pay-qr-status is-paid';
    $('payQrStatusText').textContent = '已提交确认，客服核销后开始办理';
    toast('已记录 ' + all.length + ' 单，客服核销后开始办理');
    closeModal('payQrOverlay');
    closeModal('orderPageOverlay');
    setTimeout(openMyOrders, 400);
  }
  function refreshPayQr() { renderQr(); toast('二维码已刷新'); }
  function openPayFallback() {
    var o = state.order;
    if (o && o.link) { window.open(o.link, '_blank', 'noopener'); return; }
    closeModal('payQrOverlay');
    openContact();
  }

  /* ---------------- 我的订单 ---------------- */
  function openMyOrders() {
    openModal('orderModalOverlay');
    if (apiEnabled()) {
      syncOrdersFromApi(function () { queryOrders(); });
    } else {
      queryOrders();
    }
  }

  function statusCls(st) {
    if (/完成|已过|已开始/.test(st)) return 'ok';
    if (/失败|异常/.test(st)) return 'err';
    return 'wait';
  }

  function queryOrders() {
    var kw = ($('wkAccountInput').value || '').trim().toLowerCase();
    var list = readLS(LS.orders, []);
    if (!Array.isArray(list)) list = [];
    if (kw) {
      list = list.filter(function (o) {
        return [o.id, o.account, o.school, o.name, (o.courses || []).join(' ')].join(' ').toLowerCase().indexOf(kw) >= 0;
      });
    }
    var tag = $('rwTag'), box = $('wkResult');
    if (!list.length) {
      tag.textContent = kw ? '无匹配记录' : '暂无订单';
      tag.className = 'rw-tag';
      box.innerHTML = '<div class="rw-empty"><div class="ico">🧾</div><p>' +
        (kw ? '没有查到相关订单' : '本机还没有订单记录') + '</p><small>提交订单后会自动记录在这台设备上</small></div>';
      return;
    }
    tag.textContent = list.length + ' 条记录';
    tag.className = 'rw-tag ok';
    box.innerHTML = list.map(function (o) {
      var cs = (o.courses || []).length
        ? '<div class="ord-row"><span class="ord-k">课程</span><span class="ord-v">' +
          o.courses.map(function (c) { return '<span class="ord-course">' + esc(c) + '</span>'; }).join('') + '</span></div>'
        : '';
      var extra = [];
      if (o.remarks && o.remarks.length) extra.push(o.remarks.join(' / '));
      if (o.configs) Object.keys(o.configs).forEach(function (k) { extra.push(k + '：' + o.configs[k]); });
      return '<div class="ord-card">' +
        '<div class="ord-head">' +
          '<span class="ord-no" title="点击复制订单号" onclick="copyText(\'' + esc(o.id) + '\')">' + esc(o.id) + '</span>' +
          '<span class="ord-chip ' + statusCls(o.status) + '">' + esc(o.status) + '</span>' +
          '<span class="ord-amt">' + money(o.amount) + '</span></div>' +
        '<div class="ord-row"><span class="ord-k">商品</span><span class="ord-v">' + esc(o.name) + ' · ' + o.qty + ' 门</span></div>' +
        '<div class="ord-row"><span class="ord-k">账号</span><span class="ord-v">' + [o.school, o.account].filter(Boolean).map(esc).join(' / ') + '</span></div>' +
        cs +
        (extra.length ? '<div class="ord-row"><span class="ord-k">备注</span><span class="ord-v">' + esc(extra.join('；')) + '</span></div>' : '') +
        '<div class="ord-foot"><span class="ord-time">' + esc(o.time) + '</span>' +
          (o.link ? '<button class="btn-mini" onclick="reopenPayLink(\'' + esc(o.id) + '\')">打开付款页</button>'
                  : '<button class="btn-mini" onclick="openContact()">联系客服</button>') +
          '<button class="btn-mini danger" onclick="removeOrder(\'' + esc(o.id) + '\')">删除</button></div></div>';
    }).join('');
  }

  function reopenPayLink(id) {
    var list = readLS(LS.orders, []);
    for (var i = 0; i < list.length; i++) if (list[i].id === id && list[i].link) { window.open(list[i].link, '_blank', 'noopener'); return; }
    toast('这条订单没有付款链接，请联系客服');
  }
  function removeOrder(id) {
    var list = readLS(LS.orders, []);
    writeLS(LS.orders, list.filter(function (o) { return o.id !== id; }));
    queryOrders();
    toast('已删除该条记录');
  }

  /* ---------------- 客服 / 须知 ---------------- */
  function renderContacts() {
    var box = $('contactContent');
    if (!box) return;
    if (!state.contacts.length) {
      box.innerHTML = '<p class="contact-desc">还没有配置联系方式，去 js/data.js 的 contacts 里加</p>';
      return;
    }
    box.innerHTML = state.contacts.map(function (c) {
      return '<div class="contact-item" onclick="copyText(\'' + esc(c.value) + '\')">' +
        '<div class="contact-ico">' + esc(c.icon || '💬') + '</div>' +
        '<div class="contact-main"><div class="contact-label">' + esc(c.label) + '</div>' +
        '<div class="contact-value">' + esc(c.value) + '</div></div>' +
        '<span class="contact-copy">点击复制</span></div>';
    }).join('');
  }
  function openContact() { renderContacts(); openModal('contactModalOverlay'); }

  function copyText(t) {
    var done = function () { toast('已复制：' + t); };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(t).then(done, function () { fallbackCopy(t, done); });
    } else fallbackCopy(t, done);
  }
  function fallbackCopy(t, cb) {
    var ta = document.createElement('textarea');
    ta.value = t; ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta); ta.select();
    try { document.execCommand('copy'); cb(); } catch (e) { toast('复制失败，请手动选择'); }
    document.body.removeChild(ta);
  }

  function openNotice() {
    if ($('noticeContent')) $('noticeContent').textContent = state.notice.content || SITE.noticeContent || '暂无内容';
    if ($('noticeTitle')) $('noticeTitle').textContent = state.notice.title || '注意事项';
    openModal('noticeModalOverlay');
  }
  function readNotice() {
    writeLS(LS.seen, true);
    closeModal('noticeModalOverlay');
    toast('祝学习顺利～');
  }

  /* ---------------- 管理员 ---------------- */
  function openAdminLogin() {
    if (state.admin) { openAdminPanel(); return; }
    openModal('adminLoginModalOverlay');
    var i = $('adminPassword');
    if (i) { i.value = ''; setTimeout(function () { i.focus(); }, 120); }
  }
  function adminLogin() {
    var pwd = $('adminPassword') ? $('adminPassword').value : '';
    if (pwd !== (SITE.adminPassword || 'admin000')) { toast('密码不正确'); return; }
    state.admin = true;
    writeLS(LS.admin, true);
    closeModal('adminLoginModalOverlay');
    applyAdminState();
    toast('已进入管理模式');
    openAdminPanel();
  }
  function adminLogout() {
    state.admin = false;
    writeLS(LS.admin, false);
    applyAdminState();
    closeModal('adminPanelOverlay');
    toast('已退出管理模式');
  }
  function applyAdminState() {
    if ($('adminQuickCard')) $('adminQuickCard').style.display = state.admin ? '' : 'none';
    if ($('adminBadge')) $('adminBadge').classList.toggle('show', state.admin);
  }
  function openAdminPanel() {
    if (!state.admin) { openAdminLogin(); return; }
    renderAdminList();
    renderAdminOrders();
    renderCatEditor();
    fillNoticeEditor();
    fillContactEditor();
    openModal('adminPanelOverlay');
  }

  function renderAdminList() {
    var tb = $('adminTbody');
    if (!tb) return;
    $('adminCount').textContent = state.products.length + ' 件';
    if (!state.products.length) {
      tb.innerHTML = '<tr><td colspan="8" style="text-align:center;color:var(--gray-400);padding:24px">还没有商品，用上方表单新增</td></tr>';
      return;
    }
    tb.innerHTML = state.products.map(function (p, i) {
      var cat = catOf(p.category);
      return '<tr class="' + (p.off ? 'off-row' : '') + '">' +
        '<td><input type="checkbox" class="admin-check" data-id="' + esc(p.id) + '" ' +
          (state.pickedAdmin[p.id] ? 'checked' : '') + ' onclick="toggleAdminPick(this)"></td>' +
        '<td>' + (i + 1) + '</td>' +
        '<td><div class="admin-prod-cell"><div class="admin-prod-ico' + (cat.logo ? ' is-img' : '') + '"' +
          (cat.logo ? '>' + '<img src="' + esc(cat.logo) + '" alt="">'
                    : ' style="background:' + esc(soft(cat.color, 0.14)) + ';color:' + esc(cat.color) +
                      ';font-weight:800;font-size:.7rem">' + esc(p.logoText || cat.label.slice(0, 2))) + '</div>' +
          '<div><div class="admin-prod-name">' + esc(p.name) + '</div>' +
          '<div style="font-size:.7rem;color:var(--gray-400)">已售 ' + salesText(p.sales) +
          (p.stockLimit > 0 ? ' · 限量 ' + p.stockLimit : '') + '</div></div></div></td>' +
        '<td>' + esc(cat.label) + '</td>' +
        '<td>' + money(p.price) + '</td>' +
        '<td>' + (p.off ? '<span class="ord-chip wait">已下架</span>' : '<span class="ord-chip ok">在售</span>') + '</td>' +
        (p.link ? '<td class="link-cell" title="' + esc(p.link) + '">' + esc(p.link) + '</td>' : '<td class="link-cell none">未配置</td>') +
        '<td><button class="btn-mini" onclick="editProduct(\'' + esc(p.id) + '\')">编辑</button> ' +
        '<button class="btn-mini danger" onclick="deleteProduct(\'' + esc(p.id) + '\')">删除</button></td>' +
      '</tr>';
    }).join('');
    updateAdminSelectCount();
  }

  function toggleAdminPick(el) {
    state.pickedAdmin[el.getAttribute('data-id')] = el.checked;
    updateAdminSelectCount();
  }
  function updateAdminSelectCount() {
    var n = Object.keys(state.pickedAdmin).filter(function (k) { return state.pickedAdmin[k]; }).length;
    if ($('adminSelectedCount')) $('adminSelectedCount').textContent = n;
    if ($('adminSelectAll')) $('adminSelectAll').checked = n > 0 && n === state.products.length;
  }
  function toggleAdminSelectAll(on) {
    state.pickedAdmin = {};
    if (on) state.products.forEach(function (p) { state.pickedAdmin[p.id] = true; });
    renderAdminList();
  }
  function pickedIds() { return Object.keys(state.pickedAdmin).filter(function (k) { return state.pickedAdmin[k]; }); }

  function batchSetOff(off) {
    var ids = pickedIds();
    if (!ids.length) { toast('先勾选商品'); return; }
    state.products.forEach(function (p) { if (ids.indexOf(p.id) >= 0) p.off = !!off; });
    persist();
    renderAdminList(); renderProducts(); renderCats(); renderStats();
    toast((off ? '已下架 ' : '已上架 ') + ids.length + ' 件');
  }
  function batchDelete() {
    var ids = pickedIds();
    if (!ids.length) { toast('先勾选商品'); return; }
    if (!confirm('确定删除选中的 ' + ids.length + ' 件商品？')) return;
    state.products = state.products.filter(function (p) { return ids.indexOf(p.id) < 0; });
    state.pickedAdmin = {};
    persist();
    renderAdminList(); renderProducts(); renderCats(); renderStats();
    toast('已删除 ' + ids.length + ' 件');
  }

  function resetProductForm() {
    $('editProductId').value = '';
    ['prodName', 'prodLogoText', 'prodDesc', 'prodDetail', 'prodTag', 'prodPrice', 'prodOriginal',
     'prodSales', 'prodStock', 'prodStockLeft', 'prodLink', 'prodRemarks'].forEach(function (id) {
      if ($(id)) $(id).value = '';
    });
    if ($('prodCategory') && $('prodCategory').options.length) $('prodCategory').selectedIndex = 0;
    if ($('prodLoginMode')) $('prodLoginMode').value = 'phone';
    toast('表单已清空');
  }

  function editProduct(id) {
    var p = byId(id);
    if (!p) return;
    $('editProductId').value = p.id;
    $('prodName').value = p.name;
    $('prodLogoText').value = p.logoText;
    $('prodDesc').value = p.desc;
    $('prodDetail').value = p.detail;
    $('prodCategory').value = p.category;
    $('prodLoginMode').value = p.loginMode;
    $('prodPrice').value = p.price;
    $('prodOriginal').value = p.originalPrice || '';
    $('prodSales').value = p.sales || '';
    $('prodStock').value = p.stockLimit || '';
    $('prodStockLeft').value = p.stockLeft || '';
    $('prodTag').value = p.tag || '';
    $('prodLink').value = p.link || '';
    $('prodRemarks').value = (p.remarks || []).join(',');
    var blk = document.querySelector('.admin-block');
    if (blk) blk.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function saveProduct() {
    var name = $('prodName').value.trim();
    if (!name) { toast('商品名称不能为空'); return; }
    var old = byId($('editProductId').value);
    var data = normalize({
      id: $('editProductId').value || ('p' + Date.now().toString(36)),
      name: name,
      logoText: $('prodLogoText').value.trim(),
      desc: $('prodDesc').value.trim(),
      detail: $('prodDetail').value.trim(),
      category: $('prodCategory').value,
      loginMode: $('prodLoginMode').value,
      price: $('prodPrice').value,
      originalPrice: $('prodOriginal').value,
      sales: $('prodSales').value,
      stockLimit: $('prodStock').value,
      stockLeft: $('prodStockLeft').value,
      tag: $('prodTag').value.trim(),
      link: $('prodLink').value.trim(),
      off: old ? old.off : false,
      remarks: ($('prodRemarks').value || '').split(/[,，]/).map(function (s) { return s.trim(); }).filter(Boolean),
      configs: old ? old.configs : [],
      courses: old ? old.courses : [],
      schools: old ? old.schools : []
    });
    var idx = -1;
    for (var i = 0; i < state.products.length; i++) if (state.products[i].id === data.id) { idx = i; break; }
    if (idx >= 0) state.products[idx] = data; else state.products.push(data);
    persist();
    renderAdminList(); renderProducts(); renderCats(); renderStats();
    resetProductForm();
    toast(idx >= 0 ? '已保存修改' : '已新增商品');
  }

  function deleteProduct(id) {
    var p = byId(id);
    if (!p) return;
    if (!confirm('确定删除「' + p.name + '」？')) return;
    state.products = state.products.filter(function (x) { return x.id !== id; });
    persist();
    renderAdminList(); renderProducts(); renderCats(); renderStats();
    toast('已删除');
  }

  function persist() { writeLS(LS.products, state.products); }

  function exportData() {
    var json = JSON.stringify(state.products, null, 2);
    try {
      var blob = new Blob([json], { type: 'application/json' });
      var a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'products.json';
      document.body.appendChild(a); a.click(); document.body.removeChild(a);
      setTimeout(function () { URL.revokeObjectURL(a.href); }, 2000);
      toast('已导出 products.json');
    } catch (e) { copyText(json); }
  }
  function importData(input) {
    var f = input.files && input.files[0];
    if (!f) return;
    var r = new FileReader();
    r.onload = function () {
      try {
        var arr = JSON.parse(String(r.result));
        if (!Array.isArray(arr)) throw new Error('bad');
        state.products = arr.map(normalize);
        persist();
        renderAdminList(); renderProducts(); renderCats(); renderStats();
        toast('已导入 ' + state.products.length + ' 件');
      } catch (e) { toast('导入失败：不是有效的 JSON'); }
      input.value = '';
    };
    r.readAsText(f);
  }
  function resetAllData() {
    if (!confirm('恢复成 data.js 里的默认商品？本机改动会丢失。')) return;
    try { localStorage.removeItem(LS.products); } catch (e) {}
    state.products = DEFAULT_PRODUCTS.map(normalize);
    renderAdminList(); renderProducts(); renderCats(); renderStats();
    toast('已恢复默认');
  }

  /* ---------------- 后台：订单统计 ---------------- */
  function renderAdminOrders() {
    var list = readLS(LS.orders, []);
    if (!Array.isArray(list)) list = [];
    var sum = 0, today = 0, todaySum = 0;
    var d = nowText().slice(0, 10);
    list.forEach(function (o) {
      sum += Number(o.amount) || 0;
      if ((o.time || '').slice(0, 10) === d) { today++; todaySum += Number(o.amount) || 0; }
    });
    if ($('statOrders')) $('statOrders').textContent = list.length;
    if ($('statRevenue')) $('statRevenue').textContent = '¥' + sum.toFixed(2);
    if ($('statToday')) $('statToday').textContent = today;
    if ($('statTodayRevenue')) $('statTodayRevenue').textContent = '¥' + todaySum.toFixed(2);

    var box = $('adminOrderBox');
    if (!list.length) { box.innerHTML = '<p class="field-tip">还没有订单</p>'; return; }
    box.innerHTML = list.slice(0, 20).map(function (o) {
      return '<div class="ord-card"><div class="ord-head">' +
        '<span class="ord-no">' + esc(o.id) + '</span>' +
        '<span class="ord-chip ' + statusCls(o.status) + '">' + esc(o.status) + '</span>' +
        '<span class="ord-amt">' + money(o.amount) + '</span></div>' +
        '<div class="ord-row"><span class="ord-k">商品</span><span class="ord-v">' + esc(o.name) + ' · ' + o.qty + ' 门</span></div>' +
        '<div class="ord-row"><span class="ord-k">账号</span><span class="ord-v">' + [o.school, o.account].filter(Boolean).map(esc).join(' / ') + '</span></div>' +
        '<div class="ord-row"><span class="ord-k">时间</span><span class="ord-v">' + esc(o.time) + '</span></div></div>';
    }).join('');
  }

  /* ---------------- 后台：类目 ---------------- */
  function renderCatEditor() {
    var box = $('adminCatList');
    if (!box) return;
    box.innerHTML = state.cats.filter(function (c) { return c.key !== 'all'; }).map(function (c, i) {
      return '<div class="cat-edit-row">' +
        '<input type="color" value="' + esc(c.color) + '" onchange="updateCat(\'' + esc(c.key) + '\',\'color\',this.value)">' +
        '<input type="text" value="' + esc(c.label) + '" onchange="updateCat(\'' + esc(c.key) + '\',\'label\',this.value)">' +
        '<button class="del" onclick="deleteCat(\'' + esc(c.key) + '\')">✕</button></div>';
    }).join('');
  }
  function updateCat(key, field, val) {
    state.cats.forEach(function (c) { if (c.key === key) c[field] = val; });
    writeLS(LS.cats, state.cats);
    renderCats(); renderProducts(); renderCatEditor();
    toast('类目已更新');
  }
  function deleteCat(key) {
    if (!confirm('删除这个类目？该平台下的商品会变回「未分类」显示。')) return;
    state.cats = state.cats.filter(function (c) { return c.key !== key; });
    writeLS(LS.cats, state.cats);
    if (state.cat === key) state.cat = 'all';
    renderCats(); renderProducts(); renderCatEditor();
    toast('已删除类目');
  }
  function addCategory() {
    var label = $('newCatLabel').value.trim();
    var color = $('newCatColor').value.trim() || '#06b6d4';
    if (!label) { toast('请填平台名称'); return; }
    var key = 'c' + Date.now().toString(36);
    state.cats.push({ key: key, label: label, color: color });
    writeLS(LS.cats, state.cats);
    $('newCatLabel').value = '';
    $('newCatColor').value = '';
    renderCats(); renderCatEditor();
    toast('已添加类目：' + label);
  }

  /* ---------------- 后台：须知 ---------------- */
  function fillNoticeEditor() {
    if ($('adminNoticeTitle')) $('adminNoticeTitle').value = state.notice.title || '';
    if ($('adminNoticeContent')) $('adminNoticeContent').value = state.notice.content || '';
    if ($('adminNoticeAuto')) $('adminNoticeAuto').checked = state.notice.auto !== false;
  }
  function saveNotice() {
    state.notice = {
      title: $('adminNoticeTitle').value.trim() || '注意事项',
      content: $('adminNoticeContent').value,
      auto: $('adminNoticeAuto').checked
    };
    writeLS(LS.notice, state.notice);
    if ($('noticeTitle')) $('noticeTitle').textContent = state.notice.title;
    toast('注意事项已保存');
  }
  function previewNotice() { openNotice(); }

  /* ---------------- 后台：联系方式 ---------------- */
  function fillContactEditor() {
    if ($('adminContactDesc')) $('adminContactDesc').value = SITE.contactDesc || '';
    var box = $('adminContactItems');
    if (!box) return;
    box.innerHTML = '';
    state.contacts.forEach(function (c) { addContactItem(c); });
  }
  function addContactItem(c) {
    var box = $('adminContactItems');
    if (!box) return;
    var row = document.createElement('div');
    row.className = 'contact-edit-row';
    row.innerHTML =
      '<input type="text" class="c-label" placeholder="渠道名" value="' + esc(c && c.label || '') + '">' +
      '<input type="text" class="c-value" placeholder="账号 / 链接" value="' + esc(c && c.value || '') + '">' +
      '<input type="text" class="c-icon" style="flex:0 0 48px;text-align:center" placeholder="💬" value="' + esc(c && c.icon || '') + '">' +
      '<button class="del" type="button" onclick="this.parentNode.remove()">✕</button>';
    box.appendChild(row);
  }
  function saveContacts() {
    var rows = document.querySelectorAll('#adminContactItems .contact-edit-row');
    var list = [];
    for (var i = 0; i < rows.length; i++) {
      var label = rows[i].querySelector('.c-label').value.trim();
      var value = rows[i].querySelector('.c-value').value.trim();
      var icon = rows[i].querySelector('.c-icon').value.trim();
      if (label || value) list.push({ label: label || '联系方式', value: value, icon: icon || '💬' });
    }
    state.contacts = list;
    writeLS(LS.contacts, list);
    var desc = $('adminContactDesc').value.trim();
    if (desc) { SITE.contactDesc = desc; if ($('contactDesc')) $('contactDesc').textContent = desc; }
    toast('联系方式已保存');
  }

  /* ---------------- 移动端 ---------------- */
  function mobileTab(name) {
    var tabs = document.querySelectorAll('.mtab');
    for (var i = 0; i < tabs.length; i++) tabs[i].classList.remove('active');
    var map = { home: 0, orders: 1, contact: 2, notice: 3 };
    if (tabs[map[name]]) tabs[map[name]].classList.add('active');
    if (name === 'home') { closeAllModals(); window.scrollTo({ top: 0, behavior: 'smooth' }); }
    else if (name === 'orders') openMyOrders();
    else if (name === 'contact') openContact();
    else if (name === 'notice') openNotice();
  }

  /* ---------------- 导出到 window ---------------- */
  var API = {
    openOrder: openOrder, selectCategory: selectCategory, filterProducts: filterProducts, setSort: setSort,
    closeModal: closeModal, toggleOpDetail: toggleOpDetail, toggleRemark: toggleRemark, setConfig: setConfig,
    renderChaxueOptions: renderChaxueOptions, setConfigInput: setConfigInput,
    queryCourses: queryCourses, toggleCourse: toggleCourse, toggleAllCourses: toggleAllCourses,
    updateOrderSummary: updateSummary, submitOrderPage: submitOrderPage, selectPayment: selectPayment,
    confirmPayment: confirmPayment, refreshPayQr: refreshPayQr, manualCheckPay: manualCheckPay,
    openPayFallback: openPayFallback, openMyOrders: openMyOrders, queryOrders: queryOrders,
    reopenPayLink: reopenPayLink, removeOrder: removeOrder, openContact: openContact, copyText: copyText,
    openNotice: openNotice, readNotice: readNotice, openAdminLogin: openAdminLogin, adminLogin: adminLogin,
    adminLogout: adminLogout, openAdminPanel: openAdminPanel, editProduct: editProduct,
    wkAction: wkAction, syncWkProgress: syncWkProgress,
    deleteProduct: deleteProduct, saveProduct: saveProduct, resetProductForm: resetProductForm,
    exportData: exportData, importData: importData, resetAllData: resetAllData,
    toggleAdminPick: toggleAdminPick, toggleAdminSelectAll: toggleAdminSelectAll,
    batchSetOff: batchSetOff, batchDelete: batchDelete, renderAdminOrders: renderAdminOrders,
    updateCat: updateCat, deleteCat: deleteCat, addCategory: addCategory,
    saveNotice: saveNotice, previewNotice: previewNotice,
    addContactItem: addContactItem, saveContacts: saveContacts, mobileTab: mobileTab
  };
  Object.keys(API).forEach(function (k) { window[k] = API[k]; });

  /* ---------------- 启动 ---------------- */
  /* 开站先探一下后端，没起来就直接告诉人怎么办，避免点查课只看到“失败” */
  function probeApi() {
    if (!apiEnabled()) return;
    var addr = $('apiOfflineAddr');
    if (addr) addr.textContent = SITE.apiBase || SITE.chaxueApi || '';
    apiRequest('/api/health').then(function () {
      state.apiOk = true;
      var tip = $('apiOfflineTip');
      if (tip) tip.style.display = 'none';
    }).catch(function () {
      state.apiOk = false;
      var tip = $('apiOfflineTip');
      if (tip) tip.style.display = '';
      toast('后端没启动：先双击「启动后端.bat」，再刷新本页');
    });
  }

  function init() {
    loadData();
    applySite();
    applyAdminState();
    renderCats();
    renderProducts();
    renderStats();
    renderContacts();
    setTimeout(probeApi, 300);
    if (state.notice.auto && !readLS(LS.seen, false)) setTimeout(openNotice, 600);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();