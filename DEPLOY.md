# 上线：一个 Render 服务就够（前端 + 后端同域）

> `api-server.js` 现在既提供 `/api/*`，也托管整个前端（`/`、`css/`、`js/`、`images/`）。
> 所以只需要一个公网服务，不用再分 GitHub Pages + 后端两套，天然同域、没有跨域问题，手机也能直接开。

---

## 一、仓库已经建好

https://github.com/wang-yu-2007/yuyustudy

里面已经包含 46 个商品、全部图片、后端代码。`chaxue.config.json` 里的 uid/key 是**空的**，密钥只放 Render 环境变量，不会泄在公开仓库里。

---

## 二、Render 部署（约 3 分钟）

1. 打开 https://dashboard.render.com ，点 **Get Started**，选 **GitHub** 登录（不用另外注册）。
2. 点 **New +** → **Blueprint** → 选中仓库 `yuyustudy` → **Apply**。仓库里的 `render.yaml` 会自动把服务配好（Free 档、`node api-server.js`、健康检查 `/api/health`）。
3. 它让你填 3 个环境变量：

| 变量 | 填什么 |
| --- | --- |
| `CHAXUE_UID` | `32299` |
| `CHAXUE_KEY` | `W0Yx2U9JbFttqikE` |
| `ADMIN_KEY` | 后台接口密钥，默认 `fish-admin-2026`，建议改成你自己的（改完 `js/data.js` 的 `apiAdminKey` 也要一致） |

4. 点 **Apply / Create**，等 1–2 分钟。
5. 拿到网址，形如 `https://yuyustudy-api.onrender.com` —— **这个网址就是整站**，首页、查课、下单、后台都在里面。

没有 Blueprint 入口就手动建：**New + → Web Service → 选 yuyustudy 仓库**，Runtime 选 Node，Build Command 填 `npm install --omit=dev`，Start Command 填 `node api-server.js`，Plan 选 Free，再填上面三个环境变量。

---

## 三、验收（4 条都过了才算成）

- 首页能开，46 个商品和图片都在，顶部没有黄条。
- 点一个商品，填**真实**学习通/雨课堂账号密码，查课能列出课程。
- 勾 1 门提交，弹出支付码并生成订单号。
- 手机用 4G 打开同一个网址，能正常显示。

`https://你的地址/api/health` 看到 `"chaxue":"ready"` 说明天河 key 生效了。

---

## 四、免费档必须知道的 3 件事

1. 15 分钟没人访问会休眠，下次打开要等 30–60 秒冷启，第一次慢不是坏了。
2. 订单存在实例磁盘的 `orders.json`，**重新部署或实例重启会清空**。重要订单请随时在「管理员面板 → 订单与营收」里抄下来。
3. 后台密码是 `admin000`；天河 key 只在服务端，前端拿不到。

---

## 五、绑自己的域名（可选）

1. Render 服务页 → **Settings → Custom Domains → Add Custom Domain**，填 `yuyustudy.dpdns.org`。
2. 按它给的提示，去 Cloudflare 给这个子域加一条 `CNAME`，指向 `xxx.onrender.com`。
3. 等证书签发（几分钟），再打开 `https://yuyustudy.dpdns.org`。

---

## 六、常见问题

| 现象 | 原因 / 处理 |
| --- | --- |
| 打开是白板、没样式 | 部署目录不对，根目录必须有 `index.html`、`css/`、`js/` |
| 顶部黄条一直在 | 后端没起来；先开 `/api/health` 看有没有 `ok:true` |
| 查课报“账号或密码错误” | 天河真实校验没过，用真实账号，别用假号 |
| 查课报“学校不存在” | 安全微伴、新境、国开、U校园这类要填真实学校全称 |
| 下单报“账号或密码没通过天河验证” | 后端兜底拦住了：密码错，或这门课不属于该账号 |
| 后台进不去 | 密码 `admin000`；`js/data.js` 的 `apiAdminKey` 要和 `ADMIN_KEY` 一致 |
| 第一次访问转圈 30–60 秒 | 免费实例休眠，正常 |

---

## 七、本机跑（改代码时用）

双击 `启动后端.bat`，浏览器开 `http://127.0.0.1:8788`。
现在不需要另外起静态服务器：后端自己就把页面托管了。
