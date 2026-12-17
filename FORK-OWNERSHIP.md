# 去上游化改造清单（Fork 自有化）

> 目标：本分支不再依赖、不连接、不指向上游 `Eugeny/tabby` 的任何服务、链接、品牌和发布通道，全部改成自己的。
>
> 底线：`LICENSE`（MIT, Copyright (c) 2017 Tabby Developers）**不能删除**，对外分发时也必须随软件附带；建议保留一句来源说明（如 “Based on Tabby, MIT”）。`extras/clink/` 是 GPLv3，继续随安装包分发时需继续履行其义务。除此之外，技术/服务/品牌层面可以和上游彻底脱钩。

当前状态：`master` 与 `zk/dev` 都在上游提交 `4f0654d`，尚未做任何改造。以下清单按类别列出，改完一项勾一项。

---

## 1. 遥测 / 错误上报 / 数据分析

- [ ] **Sentry 错误上报（上游 DSN）**
  - `app/lib/sentry.ts:3`：`SENTRY_DSN = 'https://4717a0a7ee0b4429bd3a0f06c3d7eec3@sentry.io/181876'`
  - `app/lib/sentry.ts:12-19`：非 `TABBY_DEV` 就初始化上报
  - `app/lib/index.ts:16`：`import './sentry'`
  - `app/lib/window.ts:67`：preload 引用 `sentry.js`
  - 改法：删除 `sentry.ts` 及三处引用，或换成自己的 Sentry DSN。同时处理：
    - `scripts/sentry-upload.mjs`（上传 sourcemap 到上游 Sentry）
    - `.github/workflows/build.yml` 中的 sentry 上传步骤（约 112-117、250-256、490-495 行）

- [ ] **Mixpanel 埋点（上游 token）**
  - `tabby-core/src/services/homeBase.service.ts:51`：`mixpanel.init('bb4638b0860eef14c04d4fbc5eb365fa')`，`:47-57` 上报 `freshInstall`/`launch`
  - `tabby-core/package.json:28`：`mixpanel` 依赖
  - 改法：删掉 `enableAnalytics()` 及调用，或换成自己的统计数据；同步处理 `tabby-core/src/components/welcomeTab.component.pug:62-66`、`tabby-settings/src/components/settingsTab.component.pug:82-90` 的开关和文案。

- [ ] **默认开启的统计/自动更新**
  - `tabby-core/src/configDefaults.yaml:43`：`enableAnalytics: true`
  - `tabby-core/src/configDefaults.yaml:46`：`enableAutomaticUpdates: true`
  - 改法：按需改为 `false`，或把功能整体移除。

---

## 2. 自动更新 / 发布通道

- [ ] **开发/打包用的更新源**
  - `app/dev-app-update.yml`：`owner: eugeny`、`repo: tabby`、`provider: github`、`updaterCacheDirName: tabby-updater`
  - 改法：改成自己的 GitHub owner/repo，或打包时禁用自动更新。

- [ ] **运行时更新检查**
  - `tabby-electron/src/services/updater.service.ts:6`：`UPDATES_URL = 'https://api.github.com/repos/eugeny/tabby/releases/latest'`（Linux/便携版回退检查）
  - `tabby-electron/src/services/updater.service.ts:48`：`enableAutomaticUpdates` 开启时触发 electron-updater 检查
  - `app/lib/window.ts:542-570`：`setupUpdater()`（electron-updater 主进程逻辑）
  - `tabby-settings/src/components/releaseNotesTab.component.ts:33`：`https://api.github.com/repos/eugeny/tabby/releases?page=...`（设置里的更新日志页）
  - 改法：换成自己的发布仓库，或移除更新日志/更新检查。

- [ ] **Keygen 发布配置（上游账号/产品 ID）**
  - `scripts/vars.mjs:56-79`：`keygenConfig` 硬编码上游 Keygen account / product UUID
  - `scripts/build-windows.mjs:22-28,63`、`scripts/build-linux.mjs:20-28`、`scripts/build-macos.mjs:35-43`：设置 `KEYGEN_TOKEN` 时会用 `keygenConfig` + GitHub provider 发布更新
  - 注意 GitHub publish provider 默认读取 `app/package.json` 的 `repository`（当前是 `Eugeny/tabby`）
  - 改法：删除 `keygenConfig` 和 `KEYGEN_TOKEN` 分支，改成自己的更新服务器/发布配置，或让 `publish: 'never'`。

- [ ] **CI / 发布脚本**
  - `.github/workflows/build.yml`：`KEYGEN_TOKEN`（94、239、478 行）、packagecloud 上传 `repo: 'eugeny/tabby'`（259-270 行）、SM 签名、sentry 上传
  - `.github/workflows/release.yml`：打 tag 自动创建 release
  - `scripts/publish-plugins.mjs`：遍历所有包执行 `npm publish`（包名都是 `tabby-*`，会发布到公共 npm；不要直接运行，删掉或改成自己的 scope/registry）
  - 改法：删掉不用的 workflow/job，或按自己的发布流程重写。

- [ ] **插件管理器的“官方账号”**
  - `tabby-plugin-manager/src/services/pluginManager.service.ts:8`：`OFFICIAL_NPM_ACCOUNT = 'eugenepankov'`
  - `:30-31`：按关键词 `tabby-plugin` / `terminus-plugin` 搜索 npm 并过滤 `tabby-` / `terminus-` 前缀
  - `:55`：`https://registry.npmjs.com/-/v1/search`
  - `tabby-plugin-manager/src/components/pluginsSettingsTab.component.ts:132`：打开 `npmjs.com/package/<name>`
  - `app/src/plugins.ts:102,171,254-255`：插件前缀/关键词判断
  - 改法：如果保留 npm 插件生态，把 official 判断改成自己的账号；如果不想让插件列表继续展示 Tabby 生态，改前缀/关键词或隐藏插件市场。

---

## 3. 应用内链接 / 社区 / 反馈 / 翻译入口

- [ ] **HomeBase 里的上游链接**（`tabby-core/src/services/homeBase.service.ts`）
  - `:27` `openGitHub()` → `https://github.com/Eugeny/tabby`
  - `:31` `openDiscord()` → `https://discord.gg/Vn7BjmzhtF`
  - `:35` `openTranslations()` → `https://translate.tabby.sh/project/tabby`
  - `:44` `reportBug()` → `https://github.com/Eugeny/tabby/issues/new?...`
  - 使用位置：`tabby-core/src/components/startPage.component.pug:17-21`（GitHub / Report a problem）、`tabby-settings/src/components/settingsTab.component.pug:37-71`（Report a problem / Community / GitHub / What's new / Help translate Tabby）
  - 改法：全部改成自己的仓库/社区/反馈地址，或删掉对应按钮。

- [ ] **其他跳转链接**
  - `app/lib/app.ts:374`：菜单 Help → Website：`https://eugeny.github.io/tabby`
  - `tabby-ssh/src/components/sshTab.component.pug:18`、`tabby-ssh/src/components/sftpPanel.component.pug:58`：`https://tabby.sh/go/cwd-detection`
  - `tabby-settings/src/components/configSyncSettingsTab.component.ts:138-147`：`https://api.tabby.sh` / `https://app.tabby.sh` / `https://github.com/Eugeny/tabby-web`
  - `tabby-core/src/services/config.service.ts:448`：旧配置迁移时清理 `https://api.tabby.sh`（历史兼容，可改成自己的域名或删掉）
  - `HACKING.md:145`：示例插件链接 `github.com/Eugeny/tabby-clippy`
  - README 里仍保留的：顶部图片链接 `https://tabby.sh`、介绍里的 `tabby.sh/app` 和 `github.com/Eugeny/tabby-web`、插件/主题列表里的 `Eugeny/tabby-*` 链接
  - 改法：逐一替换为自己的域名/仓库，或删除。

- [ ] **GitHub 仓库配置**
  - `.github/FUNDING.yml`：`github: eugeny`、`ko_fi: eugeny`
  - `.github/ISSUE_TEMPLATE/issue-report.md:14-15`、`feature_request.md:14`：指向 `Eugeny/tabby` issues/releases
  - `.all-contributorsrc:1461`：`projectOwner: Eugeny`
  - 改法：按需删除或重写为 fork 自己的配置。

- [ ] **本地 git 远程**
  - 当前还配置了 `upstream => https://github.com/Eugeny/tabby.git`
  - 改法：确定不再同步后执行 `git remote remove upstream`（保留 `origin` 指向自己的 fork），之后不要再 merge/rebase 上游。

---

## 4. 品牌 / 标识 / 系统集成

- [ ] **打包标识**
  - `electron-builder.yml:2` `appId: org.tabby`
  - `electron-builder.yml:3` `productName: Tabby`
  - `electron-builder.yml:6-9` URL 协议 `Tabby URL` / `tabby://`
  - `electron-builder.yml:49,57` Windows 产物名 `tabby-*`、`shortcutName: Tabby Terminal`
  - `electron-builder.yml:64,84` macOS/Linux 产物名 `tabby-*`
  - `electron-builder.yml:87-90` Linux desktop `StartupWMClass: tabby`、`x-scheme-handler/tabby`
  - 图标：`build/windows/icon.ico`、`build/mac/icon.icns`、`build/icons/`
  - 改法：改成自己的 `appId`、产品名、协议 scheme、安装包名、快捷方式名和图标。

- [ ] **应用内标识 / 协议 / 路径**
  - `app/package.json:2` `"name": "tabby"`；`:5` `repository: Eugeny/tabby`；`:6-9` `author: Tabby Developers`
  - `app/lib/index.ts:27` `app.setAppUserModelId('org.tabby')`
  - `app/lib/index.ts:46-57` 注册 `tabby://` 协议、`tabby.desktop`、`x-scheme-handler/tabby`
  - `app/lib/urlHandler.ts:5,23,59` 解析/报错里的 `tabby://`
  - `app/dev-app-update.yml` `updaterCacheDirName: tabby-updater`
  - `web/entry.preload.ts:103` `argv: ['tabby']`
  - `app/lib/config.ts:9` 旧的 `../terminus` 配置迁移路径（历史兼容，可删）
  - `app/src/plugins.ts` 插件前缀 `tabby-`/`terminus-`
  - 注意：改 `name`/`productName` 会改变用户数据目录（当前开发模式是 `%APPDATA%/tabby`）和安装目录，需同步调整 `DEV-NOTES.md` 里的 `--user-data-dir`。

- [ ] **界面与文案里的 Tabby**
  - Logo/标题：`app/index.pug:19-20`、`tabby-core/src/components/startPage.component.pug:3-4`、`tabby-core/src/components/welcomeTab.component.pug:3-4`、`tabby-settings/src/components/settingsTab.component.pug:12-14` 及对应 `.scss`（`.tabby-logo`/`.tabby-title`）
  - `locale/` 下 24 个语言文件里含 `Tabby` 文案；`tabby-electron/src/services/updater.service.ts` 里 “restart Tabby” 等提示
  - `extras/automator-workflows/` 中 “Open Tabby here”、“Paste path into Tabby” 及 macOS workflow 签名
  - 截图：`docs/readme*.png`
  - 改法：按需替换 logo、标题、文案；量大可先改界面主标题和图标，locale 后续再批量替换或重抽。

- [ ] **内部包名/模块名（可选、成本高）**
  - 15 个工作区包都叫 `tabby-*`（`scripts/vars.mjs:21-35` 的 `builtinPlugins`），源码里到处 `from 'tabby-core'`、`from 'tabby-terminal'` 等
  - `package.json:23`、`app/package.json:40` 依赖 `@tabby-gang/*` 包
  - `tabby-plugin-manager` 插件名/前缀逻辑依赖 `tabby-`/`terminus-`
  - 改法：可分批做（先品牌/服务，后包名）；不改也不影响“与上游服务脱钩”。

---

## 5. 第三方依赖（非上游服务，但发布前需确认）

- [ ] `extras/clink/` 是 GPLv3（`extras/clink/LICENSE`），通过 `electron-builder.yml:39-41` 的 `extraResources` 打进安装包；对外分发时要保留 LICENSE 并满足 GPLv3 源码提供义务。
- [ ] `tabby-web-demo/data/` 含 v86、SeaBIOS/VGABIOS、`linux.iso` 等二进制，仓库没有单独许可说明；桌面端不打包 web-demo，影响小。
- [ ] README 中列出的插件/主题是第三方作者的仓库（含 `Eugeny/tabby-*`），是否保留按你的产品定位决定。

---

## 改完后的自检命令

```bash
# 应只剩 LICENSE、必要的 MIT 归属说明，以及第三方仓库链接（如果保留）
git grep -n -I -iE "eugeny|eugenepankov|tabby\.sh|sentry\.io|mixpanel|keygen|org\.tabby|tabby-gang" -- ':!node_modules'
```

重点确认：Sentry/Mixpanel 不再收数据、自动更新和插件发布不会指向任何上游账号/仓库/域名、所有按钮/菜单/README 链接都指向自己的地址或已删除。
