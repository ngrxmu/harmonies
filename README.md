# 自然和弦 · HARMONIES

《自然和弦》（Harmonies）网页版桌面游戏实现，包含纯 JavaScript 确定性规则引擎、战略级 AI、交互式新手教程、42 张矢量动物与自然之灵卡牌，以及基于 WebSocket 的 2–4 人在线联机房间服务端。

## 功能特性

- **完整基础规则与扩展**：支持 A 面（河流）与 B 面（岛屿）双面板、自然之灵（Nature Spirits）模式、32 张动物牌 + 10 张自然之灵牌（共 42 张 SVG 矢量卡牌）。
- **零依赖纯前端离线游玩**：直接双击打开 [public/index.html](public/index.html) 即可在浏览器离线进行单人/AI 对局与互动教程，无需构建步骤。
- **战略 AI 对手**：基于 23 位位掩码与状态编码的去重束搜索（beam search），支持 B 面岛屿割集前瞻、自然之灵选择与地形规划。
- **2–4 人在线联机**：基于 Node.js + `ws` 的权威房间服务端，支持公开/私密房间、房间码与邀请链接加入、人机混编、断线重连（含单人打 AI 离线暂停/恢复）、掉线自动托管与房内聊天。
- **交互式教程与木质音效**：内置 6 步实操引导教程与 Web Audio 合成木质棋子音效。

## 操作与重连

- 教程首回合按金色提示放片，拿取并安置狐獴后结束回合。随后可以自由练习，退出练习会恢复原来的本地对局。
- 用数字键 1–5 选盘或选片，按 Z 撤销，按 Enter 结束回合。选片后可点击目标格，也可把圆片直接拖到高亮格。
- 手机底部显示当前比分和可安置手牌数。点比分查看分类得分，点「可安置」查看合法落点。
- 等待室只剩一名真人时，断线后默认保留 180 秒，可带 AI 恢复。有多名真人时仍保留 45 秒，超时后移除离线席位并按需转交房主。若席位已失效，原房主可按原来的版图、扩展与可见性重建房间，再邀请玩家或添加 AI。
- 进行中掉线后，用原账号重新打开游戏即可自动回到原座位。匿名玩家请沿用原浏览器。主动退出会永久交给 AI 接管。多人局中，个人离线 60 秒后开始托管，所有人离线后房间保留 3 分钟。单人对 AI 时离线会暂停，空闲 24 小时后回收。
- 按仓库的 systemd 配置部署时，进行中的对局会自动存档。重启后原玩家可继续未完成的回合并撤销操作。等待室、聊天和已结算的对局不跨重启保留。

## 目录结构

```text
harmonies/
├── public/                     # 静态前端与共享核心逻辑（可直接离线打开）
│   ├── index.html              # 游戏主页面
│   ├── styles.css              # 桌面主界面样式
│   ├── online.css              # 联机大厅与房间 UI 样式
│   ├── cards.js                # 42 张卡牌数据（浏览器 & Node 共享）
│   ├── engine.js               # 确定性规则引擎（浏览器 & Node 共享）
│   ├── ai.js                   # 战略 AI（浏览器 & Node 共享）
│   ├── app.js                  # 棋盘渲染与交互主控制器
│   ├── online.js               # WebSocket 联机客户端
│   ├── tutorial.js             # 分步互动教程
│   ├── audio.js                # Web Audio 音效合成
│   └── cards/                  # 42 张矢量 SVG 卡牌 (h01.svg – h42.svg)
├── server/                     # 联机服务端
│   ├── index.js                # HTTP (/api/health、可选静态服务) + WebSocket 入口
│   ├── roomStore.js            # 进行中对局的存档与恢复
│   └── roomManager.js          # 房间状态机、断线重连、AI 调度与空闲回收
├── tests/                      # 自动化测试与完整对局验证
│   ├── test_tutorial.js        # 教程步骤、安置分值预览与终局提示
│   ├── test_server.js          # 服务端单元测试与集成测试
│   └── match-check.js          # 端到端 WebSocket 完整对局校验脚本
├── deploy/                     # 生产环境部署配置模板
│   ├── harmonies.nginx.conf    # Nginx 静态托管与 WebSocket 反向代理配置
│   └── harmonies.service       # systemd 服务单元文件
├── licenses/                   # 第三方与上游许可协议
├── LICENSE                     # Apache-2.0 许可协议
├── NOTICE.txt                  # 卡牌机械数据来源与免责声明
└── package.json
```

## 快速开始

### 1. 纯离线单机游玩

直接用浏览器打开 [public/index.html](public/index.html) 即可开始单人或对战 AI 游戏。

### 2. 本地启动完整服务（含联机模式）

需要 Node.js 18+：

```bash
npm install
npm run dev
```

启动后在浏览器访问 `http://127.0.0.1:3027/harmonies/`，即可同时体验单机、AI 对战和在线联机房间。

### 环境变量

| 变量 | 默认值 | 说明 |
| --- | --- | --- |
| `HOST` | `127.0.0.1` | 服务端监听地址 |
| `PORT` | `3027` | 服务端监听端口 |
| `SERVE_STATIC` | 未开启 | 设为 `1`（或传入 `--static` 参数）时由 Node 同时托管 `public/` 静态资源 |
| `TRUST_PROXY_AUTH` | 未开启 | 设为 `1`（或传入 `--trust-proxy-auth` 参数）时信任反向代理注入的 `X-OPY-*` 平台账号头 |

## 运行测试

```bash
# 运行教程与服务端测试，覆盖计分预览、等待室恢复与过期、AI 暂停和静态服务
npm test

# （可选）端到端完整 WebSocket 对局校验（需先在 13027 端口启动服务端或指定 WS_URL）
PORT=13027 npm start &
npm run test:match
```

## 服务器部署

仓库在 `deploy/` 目录提供了 Nginx + systemd 部署模板：

```bash
git clone git@github.com:ngrxmu/harmonies.git /opt/harmonies
cd /opt/harmonies
npm ci --omit=dev
sudo cp deploy/harmonies.service /etc/systemd/system/harmonies.service
sudo cp deploy/harmonies.nginx.conf /etc/nginx/default.d/harmonies.conf
sudo systemctl daemon-reload
sudo systemctl enable --now harmonies
sudo nginx -t && sudo systemctl reload nginx
```

systemd 通过 `StateDirectory=harmonies` 提供私有目录 `/var/lib/harmonies`。其他部署可设置环境变量 `HARMONIES_STATE_DIR` 指向服务进程独占的可写目录。存档包含完整牌库、玩家标识和回合历史，请放在网站静态目录之外。未设置存档目录时只使用内存。

如果使用 Caddy 等纯反向代理部署，可保留 `Environment=SERVE_STATIC=1`，将 `/harmonies/*` 直接反代至 `http://127.0.0.1:3027`。

## 致谢与声明

详见 [NOTICE.txt](NOTICE.txt) 与 [licenses/](licenses/)：
- 卡牌数值与栖息地构型机械数据转换自 [miles2542/harmonies-bot](https://github.com/miles2542/harmonies-bot)（Apache-2.0 许可）。
- *Harmonies*（《自然和弦》）原桌游由 Johan Benvenuto 设计、Libellud 出版。本项目为非官方粉丝实现，不包含任何官方出版商美术资源。
