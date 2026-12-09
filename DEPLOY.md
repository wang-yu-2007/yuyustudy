# 部署到 GitHub Pages（前端）+ Render（后端）

> 目标：得到一个别人能打开、并且能真正查课下单的网址。
> 只发 GitHub Pages 的话，页面能看，但“查课 / 下单”会提示后端没连上——因为 GitHub Pages 只能放静态文件，跑不了 Node。所以后端要单独放 Render（免费档）。

---

## 一、把前端发到 GitHub Pages

1. 双击 **`打包发布.bat`**
   - 它会在上一级目录生成 `yuyustudy-public` 文件夹
   - 顺手做三件安全处理：删掉 `data/`（里面有客户账号的订单库）、把 `chaxue.config.json` 里的 uid/key 清空、删掉还没生效的 `CNAME`
2. 打开 https://github.com/new ，仓库名填 `yuyustudy`，选 **Public**，点 Create repository
3. 在新仓库页面点 **uploading an existing file**，把 `yuyustudy-public` 里的**所有文件和文件夹**拖进去（`index.html`、`css`、`js`、`images`、`products.json`、`api-server.js`、`chaxue.config.json`、`chaxue.options.json`、`package.json`、`render.yaml` 都要在），Commit
4. 仓库 **Settings → Pages** → Source 选 `Deploy from a branch` → 分支 `main`、目录 `/ (root)` → Save
5. 等 1–2 分钟，地址是：`https://你的用户名.github.io/yuyustudy/`

> 注意：仓库是 Public，所以 `chaxue.config.json` 里的 key 必须是空的（`打包发布.bat` 已经处理）。**绝对不要把带真实 key 的文件传上去**，GitHub 会扫描公开仓库里的密钥。

---

## 二、把后端发到 Render（免费）

1. 打开 https://render.com ，用 **GitHub 账号登录**
2. 点 **New → Blueprint**，选中你刚建的 `yuyustudy` 仓库（仓库里有 `render.yaml`，会自动识别）
3. 创建时它会让你填几个环境变量：

| 变量 | 填什么 |
| --- | --- |
| `CHAXUE_UID` | `32299` |
| `CHAXUE_KEY` | 你的天河 key（`W0Yx2U9JbFttqikE`） |
| `ADMIN_KEY` | 后台密钥，自己定一个，别用默认的 `fish-admin-2026` |
| `ALLOW_ORIGIN` | `https://你的用户名.github.io` |

4. 部署完成后会得到一个地址，形如 `https://yuyustudy-api.onrender.com`
5. 打开 `https://yuyustudy-api.onrender.com/api/health`，看到 `{"ok":true,...}` 就通了

> Render 免费档 15 分钟没人用会休眠，下一次访问要等 30–60 秒才醒，第一次打开站点慢是正常的。

---

## 三、把前端指向这个后端

改仓库里的 `js/data.js` 两行（网页上直接编辑也行，改完 Commit）：

```js
chaxueApi: 'https://yuyustudy-api.onrender.com/api/chaxue',
apiBase:   'https://yuyustudy-api.onrender.com',
apiAdminKey: '你刚在 Render 里设的 ADMIN_KEY',
```

Commit 后等 1 分钟，Pages 自动重新发布，打开站点 → 黄条消失 → 可以正常查课下单。

---

## 四、绑自己的域名（可选）

`yuyustudy.dpdns.org` 现在没申请也没绑，所以打不开。要绑的话：

1. https://domain.digitalplat.org/ 申请 `dpdns.org` 子域 `yuyustudy`
2. Cloudflare 添加站点 → 把两个 NS 填回 DigitalPlat → 等 Active
3. Cloudflare Pages 或 GitHub Pages 里加 Custom domain `yuyustudy.dpdns.org`
4. 仓库根目录放一个 `CNAME` 文件，内容就一行：`yuyustudy.dpdns.org`
5. Render 那边把 `ALLOW_ORIGIN` 改成 `https://yuyustudy.dpdns.org`

---

## 五、排错

| 现象 | 原因 / 处理 |
| --- | --- |
| 页面打开是白板、没样式 | 只传了 `index.html`，`css/`、`js/` 没传上去 |
| 顶部黄条一直在 | 后端没起来或 `chaxueApi` 还指向 `127.0.0.1`；先测 `/api/health` |
| 查课报“账号或密码错误” | 天河真实校验失败，换真实学习通/雨课堂账号，别用假号 |
| 查课报“学校不存在” | 这个商品是学校登录（安全微伴、新境、国开、U校园），学校名必须填真实全称 |
| 下单报“账号或密码没通过天河验证” | 后端在替你兜底，说明密码错了或这门课不属于该账号；重新查课再选 |
| 后台进不去 | 密码是 `admin000`；`apiAdminKey` 要和 Render 的 `ADMIN_KEY` 一致 |
| Render 第一次访问超时 | 免费实例休眠，等 30–60 秒再刷 |
