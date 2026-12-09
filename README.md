# 鱼鱼优选 · 网课一站式下单（复刻站）

按参考站 1:1 复刻：**首页平台卡片 → 查课 → 勾选课程 → 按门计价 → 支付 → 订单查询**，
46 个商品 / 14 个平台，价格、原价、已售、限量数量全部对齐。
纯静态、零依赖，双击 `index.html` 就能看，上传任意静态空间即上线。

- 站名：**鱼鱼优选**
- 目标域名：**https://yuyustudy.dpdns.org**（⚠️ 尚未部署、未绑域名，现在点这个地址是打不开的）
- 现在能用的打开方式：双击 `启动后端.bat` 起服务，再双击 `index.html`（本地文件打开也能查到课、下得了单）
- 已留空的（等你填）：商品下单链接、收款码

```
yuyustudy/
├─ index.html       页面结构（不用改）
├─ css/main.css     全站样式（不用改）
├─ js/data.js       ★ 你要填的都在这里（TODO 标记）
├─ js/app.js        查课·计价·支付·订单·后台逻辑（不用改）
├─ images/          logo.jpg（旧头像）、qr.png（微信收款码）
│  ├─ favicon.ico / favicon-32.png / favicon-192.png / apple-touch-icon.png  标签页图标（鱼鱼头像）
│  ├─ plat/         14 个平台的 App 图标
│  └─ chibi/        鱼鱼角色抠图（hero/fab/footer/perks 都用它）
├─ editor.html      ★ 本地可视化编辑器
├─ server.js        编辑器用的本地服务（零依赖）
├─ 启动编辑器.bat   双击启动编辑器
├─ products.json    商品数据示例，可在后台「导入 JSON」
├─ _headers         Cloudflare Pages 缓存与安全头
└─ CNAME          yuyustudy.dpdns.org
```

## 角色装饰用在哪

| 位置 | 图片 |
| --- | --- |
| 顶栏头像 / 悬浮客服 / 弹窗头像 | `images/chibi/avatar.png`（从「深度思考中」裁的方头像） |
| 首页横幅右侧 | `images/chibi/heart.png`（比心站姿，透明底 + 浮动动画） |
| 侧栏「下单流程」卡右下角 | `images/chibi/rice.png` |
| 底部三条特色 | `feed.png` / `think.png` / `heart.png` |
| 页脚 | `images/chibi/rice.png` |

## 背景设计（大肥鱼 / 海面主题）

纯白底换成了浅蓝海面，全部用 CSS + 内联 SVG 画，不额外加载图片：

- 底色：四层渐变（左上、右上的光晕 + 底部水色 + 主渐变），`background-attachment:fixed` 滚页面时水面不动
- 波浪：页面顶部和底部各两层 SVG 波浪，深浅错开
- 气泡：6 个半透明气泡从底部匀速上浮（16–26 秒一圈）
- 小鱼：3 条鲸鱼剪影横穿页面，到边自动翻转方向（38/52/64 秒各一条）
- 大鲸鱼水印：左下一条 560px、右侧一条 380px 的浅蓝剪影，缓慢上下游动，只从卡片缝隙里透出来
- 会动的鱼鱼：比心立绘在底部慢慢横穿（86 秒一趟，透明 24%），像从水面游过
- 卡片：加了淡投影，压在海面上有层次
- 节流：手机端关气泡与鲸鱼、只留小鱼；系统开「减少动态效果」时鱼和气泡全部隐藏

想调颜色改 `css/main.css` 末尾 `.sea-bg`、`body`、`.sea-fish` 几处的色值即可；想让鱼更明显就把 `.sea-fish{opacity}` 从 `.2` 调到 `.3`。

---

## 一、你要填的 6 处（全在 `js/data.js`，搜 TODO 就能定位）

| # | 位置 | 填什么 | 现在 |
| --- | --- | --- | --- |
| 1 | `SITE.logoImg` | 你的 Logo 图片路径，如 `images/logo.png`（把图片放进 `images/`） | `images/mascot.svg` |
| 2 | `SITE.contacts` | 微信 / QQ / 群号，可加多条 | `your-wechat-id`、`100000000` |
| 3 | `SITE.payQrImage` | 固定收款码图片，如 `images/qr.png`（也可用 `payQrApi` 动态生成） | 空 → 显示「联系客服付款」 |
| 4 | `SITE.chaxueApi` | 你的查课接口地址；留空则用演示课程 | 空 |
| 5 | `SITE.payUrlTemplate` | 全站付款页模板（可选），支持 `{account}{qty}{amount}{orderid}{courses}` | 空 |
| 6 | 每个商品的 `link` | 该商品的下单/付款链接，46 条，逐个填 | 全空 |

`SITE.adminPassword` 现在是 `admin000`（2026-12-10 从 admin888 改过来），上线前建议再换成只有你知道的。

商品链接支持变量，提交时自动替换：

```js
P('p1', '学习通-(全包,有主观题不要下)', 'xxt', '…', 1, 2, 10000,
  { logo:'学习', limit:288, left:82,
    link:'https://pay.你的域名.com/x?u={account}&n={qty}&m={amount}&id={orderid}' })
```

| 变量 | 含义 | | 变量 | 含义 |
| --- | --- | --- | --- | --- |
| `{account}` | 账号 / 手机号 | | `{amount}` | 应付金额 |
| `{school}` | 学校 | | `{orderid}` | 订单号 |
| `{qty}` | 勾选门数 | | `{courses}` | 课程名（`\|` 分隔） |

---

## 二、三种改法

### ① 双击编辑器（推荐，不会代码也能改）

双击 **`启动编辑器.bat`** → 浏览器自动打开 `http://127.0.0.1:8765/editor.html`

- 弹出的小黑窗是本地服务，别关
- 「商品」标签：46 个商品一表排开，改价格 / 限量 / 已售 / **下单链接**，也能新增删除
- 「站点文案」：站名、横幅、页脚、客服开场白、注意事项、**微信 QQ**、**收款码**、**查课接口**、密码
- 「平台类目」：平台名与颜色
- 「源码」：直接编辑 `data.js` / `index.html` / `css/main.css`
- 改完点右上 **「保存到文件」**，第一次选中 `js/data.js` 覆盖，之后自动写这个文件
- 回浏览器按 **F5** 看效果

> 浏览器不是 Chrome / Edge 时点「下载」，把 `data.js` 手动覆盖进 `js/`。

### ② 记事本 / VS Code 直接改

| 想改什么 | 文件 | 找什么 |
| --- | --- | --- |
| 商品价格、限量、下单链接 | `js/data.js` | `window.PRODUCTS`，一行一个 `P(...)` |
| 站名、横幅、客服、收款码、查课接口 | `js/data.js` | `window.SITE`（都带 TODO 注释） |
| 平台栏目、颜色 | `js/data.js` | `window.CATEGORIES` |
| 平台 App 图标 | `images/plat/<平台key>.png` | 覆盖同名文件即可，或改 `CATEGORIES[].logo` |
| 配色、圆角、字号 | `css/main.css` | 顶部 `:root` 变量 |
| Logo 图片 | `images/` | 放进去，再把 `SITE.logoImg` 指过去 |

### ③ 站内后台（临时改，可导出）

站点左上角点「鱼鱼优选」→ 密码 → 改商品/上下架/类目/须知/客服 → 「⬇ 导出 JSON」→ 覆盖 `data.js` 的 `PRODUCTS`。
不导出只存在当前浏览器。

---

## 三、查课接口格式

`SITE.chaxueApi` 留空时用 `window.DEMO_COURSES` 演示，页面流程完整可点；填了就走真接口：

```json
请求 { "school": "郑州大学", "account": "138...", "password": "***", "productId": "p1" }

成功 { "ok": true, "courses": [
        { "id": "1", "name": "马克思主义基本原理", "teacher": "王老师", "status": "进行中" } ] }

失败 { "ok": false, "msg": "账号或密码错误" }
```

接口需允许跨域（CORS）。纯静态站没有后端，真查课必须由你自己的服务承接。

> **本机的正确打开顺序**（这也是现在唯一能真下单的方式）：
> 1. 双击 **`启动后端.bat`** —— 会自动开 `http://127.0.0.1:8788/api/health` 和一个黑色命令行窗口，**黑窗别关**
> 2. 它会顺便打开 `index.html`；如果你是手动开的页面，刷新一次
> 3. 页面顶部没有黄色“查课 / 下单服务没连上”提示，就说明通了
> 4. 选商品 → 填学校/账号/密码 → **查课** → 勾课程 → 立即下单
>
> 直接双击 `index.html` 但没起后端时，查课会失败、下单会被拦住，页面顶部会有一条黄色提示告诉你原因。

---

## 四、上线 + 绑 yuyustudy.dpdns.org

静态托管传目录即可（`server.js`、`启动编辑器.bat` 不用上传）：

1. **Cloudflare Pages**：Create → Upload assets → 拖入整个文件夹（`_headers` 自动生效）→ 得到 `xxx.pages.dev`
2. **申请域名**：https://domain.digitalplat.org/ → Request a new domain → 后缀 `dpdns.org`，前缀填 `yuyustudy`
3. **Cloudflare 接管 DNS**：Add a site → `yuyustudy.dpdns.org` → 把它给的两个 NS 填回 DigitalPlat → 等 Active
4. **绑域名**：Pages → Custom domains → 填 `yuyustudy.dpdns.org`（同账号会自动建 CNAME）
5. **开 HTTPS**：SSL/TLS 设 Full，Edge Certificates 打开 Always Use HTTPS
6. 每年去 DigitalPlat 点一次续期，否则域名会被回收

用 Vercel / Netlify / 宝塔同理：绑自定义域名 + CNAME 或 A 记录。页面里已经写好 canonical 与 OG 指向 `yuyustudy.dpdns.org`。

---

## 五、已复刻的功能

- 顶栏：Logo + 站名、首页 / 我的订单 / 客户服务、注意事项与客服入口
- 侧栏：平台类目（圆点 + 选中高亮）+ 下单流程卡 + 管理员工具
- Hero：标语 + 吉祥物（浮动动画）+ 在售好物 / 合作平台数字
- 商品卡：平台图标 + 平台名 + 角标 + 限量角标 + `¥1 ¥2` 价格 + 限量剩余条 + 已售 + 立即下单
- 搜索 + 排序（综合 / 销量 / 价格升降）
- 下单页：手机号或学校+账号+密码 → 查课 → 全选/单勾 → 备注多选 → 更多设置 → 实时计价
- 支付：确认订单 → 支付宝/微信 → 付款码（或跳你的链接）→ 我已完成支付
- 我的订单：按账号/订单号查询、复制单号、打开付款页、删除
- 客服弹窗（点击复制）、注意事项（首次进站自动弹）
- 后台：商品增删改、批量上下架/删除、类目增删改色、订单营收统计、须知编辑、联系方式、导入导出
- 移动端：底部四标签、双列卡片、悬浮客服上移、弹窗抽屉式
- 本地编辑器：商品表格 / 文案 / 类目 / 源码，一键写回文件