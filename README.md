# Dotpet · 点点宠

一只小小的像素螃蟹，在你工作、娱乐和发呆时，陪在身边。

桌面端使用 **Tauri 2 + 系统 WebView**，界面使用 **原生 TypeScript + Canvas**。没有 Electron、前端框架、远程字体、账号或后端服务。第一版提供小螃蟹一种宠物，珊瑚、奶油、蓝莓三种配色；其他物种尚未实现。

## 1.0.3 校验最终 macOS 安装包

- 解决仅构建 DMG 后，Tauri 清理临时 `.app` 导致架构校验找不到文件的问题。
- 校验脚本只读挂载最终 DMG，读取应用的 `Info.plist` 确定可执行文件，检查应用标识、版本、Intel / Apple Silicon 双架构和本地签名；验证完成或失败都会卸载磁盘映像。
- 新增 8 项校验流程回归测试；实际挂载与 Apple 工具验证仍在 macOS runner 上执行。

## 1.0.2 macOS 打包校验修复

- 修正 `lipo` 参数顺序：先指定输入文件，再传入 `-verify_arch x86_64 arm64`，避免把可执行文件路径识别为架构名。
- 沿用仅标签触发和三平台成功后发布 GitHub Release 的流程，使用新标签 `v1.0.2` 构建。

## 1.0.1 构建与发布修复

- 工作流仅由推送 `v*` 标签触发，检查通过后构建 Windows、Ubuntu、macOS 安装包。
- 三个平台全部成功后，校验安装包版本、commit、完整性并发布对应 GitHub Release；安装包、统一 SHA-256 和各平台构建信息都附在 Release 中。
- 修复弹窗关闭与动画恢复的事件时序，并验证 Escape、关闭按钮和保存三种路径。
- 本地验证：30 项逻辑测试、16 项浏览器测试、15 项构建与发布脚本测试通过；弹窗关闭回归在 CI 模式下额外连续通过 24 次，未启用失败重试。

## 1.0.0 首个标签版本

应用版本统一为 `1.0.0`，首个标签为 `v1.0.0`。推送标签后，GitHub Actions 会检查并构建 Windows x64、Ubuntu x64 和 macOS Universal 安装包，下载方式见 [构建说明](docs/github-actions.md)。原有宠物存档继续兼容。

## 0.1.2 更有表情的小伙伴

- 小蟹的眼睛会跟随场景内的鼠标，摸摸时眯眼笑，闲下来偶尔挥钳。饿了、想要陪伴、精力不足时有不同表情，困了会收起小钳子、停止闲逛。
- 新增“小蟹衣橱”：小红领结直接可用，Lv.2 解锁头顶小芽，Lv.3 解锁小水手帽。配饰免费，随时戴上或摘下，头像、小屋、桌宠窗口一起同步。
- 在小屋的状态卡打开衣橱，或者进入宠物图鉴挑选。升级提示会告诉你新解锁的配饰，旧版存档自动补齐配饰字段，保留原有成长和回忆。
- 正常陪伴保持 15 / 30 FPS；睡眠与专注时降低至 4 FPS。窗口隐藏、场景滚出视野、打开弹窗时暂停相应场景；“减少动态效果”不再定时重复绘制同一画面，互动与状态变化时才更新。
- 界面的版本号直接读取项目版本，沿用 GitHub Actions 的跨平台构建与版本一致性检查。

## 0.1.1 细节打磨

- 海边随本地时间切换：06:00–17:00 白天，17:00–20:00 日落，20:00–06:00 夜景。夜里有星光、月牙和小屋的灯，问候语也随时间变化。
- 摸摸随时回应，奖励每 5 秒结算一次；站着时轻轻呼吸，走路时迈腿，醒来会挥钳。按钮信息显示花费、冷却倒计时和恢复进度。
- 普通互动用气泡和短暂奖励条反馈，升级、完成心愿时再显示提示。固定桌宠气泡高度，长名字与较长对白不再挤动宠物和按钮。
- 桌宠记住拖动位置；重启或更换显示器时恢复到可见区域。“偏好设置 → 把小蟹叫回来”可重置位置。桌宠上可直接切换置顶；收起最后一个可见窗口时自动回到小屋。
- 专注计时显示进度，桌宠上也能查看倒计时；完成后明确提示奖励与休息。按本地日历计算陪伴天数，跨过午夜就进入新的一天。
- 保存前保留上一份有效备份；当前存档损坏时自动恢复备份并保留损坏原文。写入失败时保留内存里的互动进度，方便导出。支持 Web Locks 的浏览器 / WebView 对多个窗口的写入排队，避免相互覆盖。

## 已实现

- **像素海边小屋**：手工 Canvas 场景、眨眼、挥钳、走动、吃海苔、接球、摸摸爱心与睡眠动画。点击沙滩可以让小蟹走过去，点击它可以摸摸。
- **互动养成**：喂食、摸摸、玩耍、睡眠；饱食、心情、精力、亲密度、经验等级和成长阶段；首次互动与升级会写入成长日记。
- **透明桌宠窗口**：无边框、置顶、原生拖动；悬停时显示互动按钮；可随时回到小屋。托盘提供打开小屋、显示 / 收起桌宠、退出操作；重复启动会打开已有小屋。
- **轻量陪伴**：默认 15 FPS，设置中可切换 30 FPS；静态海滩预先绘制，隐藏、离开视野及打开弹窗时暂停；睡眠与专注降低帧率，也可开启减少动态效果。音效默认关闭，由 Web Audio 本地合成。
- **日常与专注**：照顾三项每日心愿，领取 12 枚贝壳；15 / 25 / 45 分钟专注计时，完成后获得 8 枚贝壳与 15 XP。
- **本地存档**：自动保存，两个窗口同步；可改名、换色，导出 / 导入 JSON 存档。导入前校验数据并确认覆盖。
- **浏览器预览**：完整体验小屋、互动养成与存档；浏览器中的“放到桌面”展示预览，真实透明悬浮需要桌面版。

## 浏览器运行

需要 Node.js 22 LTS（至少 22.12）或更新版本：

```bash
npm ci
npm run dev
```

打开 <http://localhost:1420>。浏览器预览的桌宠视图：<http://localhost:1420/?window=pet>。

```bash
npm run build        # TypeScript 检查与生产构建，输出 dist/
npm run preview      # 预览生产构建
npm test             # 状态变化、奖励、存档校验
npx playwright install --with-deps chromium
npm run test:e2e      # 实际浏览器中的互动、持久化、导入导出、布局检查
```

已有兼容 Chromium 时，可通过 `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH` 指定可执行文件运行测试。

## 桌面开发与打包

先安装 [Rust stable](https://rustup.rs/) 与 [Tauri 的系统依赖](https://v2.tauri.app/start/prerequisites/)。Rust 与 Node.js 均使用当前稳定版本。

### Ubuntu 22.04 / 24.04

```bash
sudo apt-get update
sudo apt-get install -y build-essential pkg-config curl wget file \
  libwebkit2gtk-4.1-dev libayatana-appindicator3-dev libssl-dev \
  librsvg2-dev libxdo-dev patchelf
```

### Windows

安装 Visual Studio Build Tools 的“使用 C++ 的桌面开发”、Rust 的 MSVC 工具链，以及 Microsoft Edge WebView2 Runtime。安装器会在必要时引导安装 WebView2。

### macOS

安装 Xcode Command Line Tools：

```bash
xcode-select --install
```

### 启动与打包

在目标系统上执行：

```bash
npm ci
npm run desktop:dev
npm run desktop:build
```

安装包输出到 `src-tauri/target/release/bundle/`：Linux 为 `.deb` / `.AppImage`，Windows 为 `.msi` / 安装 `.exe`，macOS 为 `.app` / `.dmg`。

### GitHub Actions 一键构建三平台

提交代码后，创建并推送与应用版本一致的标签（当前为 `v1.0.3`），即可触发 **Build installers**。检查通过后，会自动构建并上传：

| 平台    | 安装包               | 架构                             |
| ------- | -------------------- | -------------------------------- |
| Windows | `.exe` + `.msi`      | x64                              |
| Ubuntu  | `.deb` + `.AppImage` | x64，使用 Ubuntu 22.04 构建      |
| macOS   | `.dmg`               | Universal：Intel + Apple Silicon |

三个系统构建成功后，从对应 **GitHub Release → Assets** 下载安装包和统一的 `SHA256SUMS.txt`。运行页面也保留 30 天的 **Artifacts** 备份。仅推送 `v*` 标签会触发构建；普通分支推送和 PR 不触发，也没有手动运行入口。无需额外配置证书即可生成测试包；Windows 开发者签名与 Apple 公证尚未配置。

完整操作、版本更新和故障定位见 [GitHub Actions 构建说明](docs/github-actions.md)。工作流文件为 [build-installers.yml](.github/workflows/build-installers.yml)，复用 [check.yml](.github/workflows/check.yml) 的验证步骤。

透明窗体、置顶与托盘行为由系统窗口管理器决定。Ubuntu 的 GNOME 可能需要 AppIndicator 扩展显示托盘；Wayland 下的窗口位置与置顶策略需要在目标桌面验证。关闭小屋时会显示桌宠，点击桌宠上的房子可重新打开小屋；托盘中“退出 Dotpet”会退出整个应用。

## 怎么陪小螃蟹

| 操作        | 快捷键 | 效果                                       |
| ----------- | ------ | ------------------------------------------ |
| 喂食        | `1`    | 消耗 3 贝壳，补充饱食，获得 8 XP           |
| 摸摸        | `2`    | 增加心情与亲密度，收集 1 贝壳、5 XP        |
| 玩耍        | `3`    | 消耗 12 精力，增加心情，收集 3 贝壳、12 XP |
| 睡觉 / 叫醒 | `4`    | 睡眠每小时恢复 28 精力                     |

快捷键只在小屋或桌宠处于焦点且没有输入框 / 弹窗时生效，不抢占其他应用的键盘。摸摸随时有动画和回应，成长奖励间隔 5 秒；喂食和玩耍冷却 12 秒。吃饱时拒绝继续投喂，精力不足时会请求休息。每天完成喂食、摸摸、玩耍各一次，会自动领取当日奖励。

离线时根据时间戳计算状态变化，一次离线最多结算 12 小时。宠物不会死亡，也不会掉等级；长时间没来，回来摸摸它就好。专注计时按截止时间计算，重开窗口也能继续或结算，提前结束不发放奖励。

## 存档

状态保存在应用 WebView 的本地存储，键为 `dotpet.save.v1`，上次有效状态备份为 `dotpet.backup.v1`；浏览器预览使用当前站点的本地存储。浏览器、桌面开发版与桌面正式版的存储空间可能不同，可通过“偏好设置 → 导出 / 导入存档”迁移。

桌面版导出会在系统“下载”文件夹创建一个新的 JSON 文件，完成后提示具体路径，不会覆盖之前的备份。浏览器预览使用浏览器的下载功能。

贝壳仅用于应用内养成，没有支付功能。图鉴当前的三个选项是同一只小螃蟹的免费配色，不会重置成长。成长阶段为 Lv.1–2 幼年期、Lv.3–5 成长期、Lv.6+ 成熟期。

## 代码结构

```text
src/
  main.ts       页面、交互与界面同步
  state.ts      存档格式、养成逻辑、自动备份、串行写入
  time.ts       海边时段、日历天数与计时格式
  scene.ts      像素场景、表情、配饰与可暂停的动画循环
  pet-animation.ts  表情优先级与帧率策略
  desktop.ts    浏览器 / Tauri 桥接
  audio.ts      可选本地互动音效
  icons.ts      SVG 界面图标
  style.css     小屋、移动布局与透明桌宠样式
src-tauri/
  src/lib.rs    窗口命令、系统托盘与单实例
  src/position.rs  桌宠位置记忆与屏幕范围恢复
  tauri.conf.json
  capabilities/ 原生拖动所需的窗口权限
tests/
  state.test.ts
  e2e/pet.spec.ts
```

## 0.1.2 验证（2026-12-03）

- 30 项养成、配饰兼容与动画策略测试、14 项 Playwright 浏览器操作测试、9 项 CI 脚本测试通过。
- 浏览器实测换装持久化、双窗口同步、真实成长解锁、旧存档迁移，以及减少动态效果、弹窗、滚出视野时的绘制暂停与恢复。
- Ubuntu 26.04 上完成 Tauri release 构建，生成约 **2.13 MiB** 的 `.deb` 安装包。Linux X11 原生窗口实测了衣橱换装、桌宠互动、旧存档迁移、等级解锁及重启后保留配饰。
- 在当前环境计数 Canvas 重绘：省电模式正常陪伴约 15 次/秒，睡眠约 4 次/秒。减少动态效果下，没有状态或互动变化时不会持续重绘。该结果只描述 Canvas 绘制频率，不是跨平台 CPU / 内存基准。
- 画面预览保存在 `artifacts/dotpet-wardrobe-0.1.2.png`、`artifacts/dotpet-widget-0.1.2.png` 与 `artifacts/dotpet-expressions-0.1.2.png`。

新版安装包：`artifacts/Dotpet_0.1.2_amd64.deb`；SHA-256 文件：`artifacts/Dotpet_0.1.2_amd64.deb.sha256`。该包在 Ubuntu 26.04 构建，旧版 Ubuntu 请使用目标系统构建或 GitHub Actions 的 Ubuntu 22.04 构建。Windows、macOS 仍需在对应平台验证。

## 0.1.1 验证（2026-12-02）

- TypeScript 检查、生产构建、Prettier 与 Rust 格式检查通过。
- 23 项养成、存档与时间逻辑测试，10 项 Playwright 浏览器操作测试，2 项 Rust 窗口位置测试通过。
- Ubuntu 26.04 环境中，Rust 编译检查及 Tauri release 构建通过，生成约 **2.13 MiB** 的 amd64 `.deb` 安装包。体积不包括系统 WebView 与 GTK 等共享依赖。
- 在 Xvfb + Openbox 的 Linux X11 环境中，实际启动打包后的程序，验证了透明显示、置顶、原生拖动、互动存档、关闭小屋后保留桌宠、从桌宠重新打开小屋，以及在下载文件夹导出有效 JSON 备份。
- 0.1.1 另外实测了连续摸摸不重复发奖、拖动位置落盘、进程重启后位置与置顶偏好恢复、收起最后可见窗口后打开小屋，以及一键找回桌宠。

本地安装包位于 `src-tauri/target/release/bundle/deb/Dotpet_0.1.1_amd64.deb`，交付副本位于 `artifacts/Dotpet_0.1.1_amd64.deb`。截图保存在 `artifacts/`，其中 `dotpet-night-0.1.1.png`、`dotpet-dusk-0.1.1.png` 是新版夜景与日落效果。

本次 `.deb` 在 Ubuntu 26.04 上构建，**没有验证旧版 Ubuntu 的二进制兼容性**。Ubuntu 22.04 / 24.04 请在目标系统构建，或使用配置好的 Ubuntu 22.04 CI 构建。Windows、macOS 的构建工作流尚未实际运行；系统托盘、Wayland 行为以及两个系统的安装与窗口体验仍需分别验证。
