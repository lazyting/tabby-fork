# Tabby 二次开发环境笔记

## 目录与分支

- 仓库：`D:\project\tabby`
- `origin` = `https://github.com/lazyting/tabby-fork`（自己的 fork，push 目标）
- `upstream` = `https://github.com/Eugeny/tabby`（原仓库，只用于同步）
- `master` 是自有主分支（原 `zk/dev` 改名），跟踪 `origin/master`，后续开发都在 `master` 上做
- `upstream-sync` 保留上游同步过来的原始状态（原 `master`），不再跟踪 `origin/master`
- 本地是浅克隆，如需同步上游：`git fetch --unshallow upstream master`，再自行对照 `upstream-sync`（本 fork 目标是与上游脱钩）

## 启动（开发模式）

```bash
cd /d/project/tabby
TABBY_DEV=1 node D:/project/tabby/node_modules/electron/cli.js app \
  --user-data-dir=D:/project/tabby-dev-data
```

- 一定要带 `--user-data-dir`，否则会读写 `%APPDATA%\tabby` 里你日常那份配置（会话、known_hosts、插件）。
- 改完源码要重新 `yarn build`（或另开 `yarn watch` 让它增量编译），改完 typings 之外的代码只需重启窗口。
- 调试渲染进程：加 `--remote-debugging-port=9333`，然后 `curl 127.0.0.1:9333/json` 拿 webSocketDebuggerUrl，用 `scripts/cdp-probe2.js` 抓启动期 JS 异常。

## 从零重建

```bash
npm i --prefix D:/project/.tooling yarn@1.22.22   # 全局没 yarn 时
git clone --depth 1 https://github.com/lazyting/tabby-fork.git tabby
cd tabby && git remote rename origin upstream
git remote add origin https://github.com/lazyting/tabby-fork.git
git fetch --depth=1 origin master
git checkout -b master --track origin/master && git checkout -b zk/dev

# 依赖：monorepo 没有 workspaces，root 和每个子包各自装
# 全部用 pty 跑、不加 --ignore-scripts 之外的重定向，见下方坑
bash dev-install-deps.sh        # app + web + 13 个插件

git tag -f v1.0.239             # 浅克隆无 tag，vars.mjs 的 git describe 会挂
ELECTRON_MIRROR=https://npmmirror.com/mirrors/electron/ \
  node D:/project/tabby/node_modules/electron/install.js
node D:/project/.tooling/node_modules/yarn/bin/yarn.js build
```

## Windows 上的坑

1. **yarn 1 在非 tty 下直接退出**，只打印 `stdin is not a tty` / `stdout is not a tty`，exit 1。
   后台跑必须 `pty: true` 且**不要重定向 stdout**，同时加 `--no-progress`。
2. **yarn 缓存放 C 盘会解压损坏**（`Extracting tar content ... appears to be corrupt`、`ENOTEMPTY`）。
   用 `--cache-folder D:/project/.yarncache`。
3. **MSYS 路径不转换**：给 node 的参数写 `D:/project/...`，写 `/d/project/...` 会变成 `D:\d\project\...`。
4. **浅克隆没有 tag，build 直接失败**：`scripts/vars.mjs` 在模块加载时跑 `git describe --tags`。
   临时解法 `git tag -f v1.0.239`；要长期跟上游就 unshallow。
5. **`--ignore-scripts` 会跳过 electron 二进制**，需手动跑 `electron/install.js`。
6. **`--ignore-scripts` 也让所有 native 模块没有编译产物**，表现是卡在启动画面。
   - `keytar`：`cd app/node_modules/keytar && node D:/project/tabby/app/node_modules/prebuild-install/bin.js --runtime napi --verbose`（NAPI v3，从 atom/node-keytar release 下，走代理）；**不需要 MSVC**。
   - `fontmanager-redux`、`windows-native-registry`、`@tabby-gang/windows-process-tree`、`@serialport/bindings-cpp`、`glasstron`、`native-process-working-directory`：**直接从未安装包的已发布版本里拷**，比装 VS Build Tools 快几十倍：

```bash
cd /d/usertools/Tabby/resources/app.asar.unpacked/node_modules
while IFS= read -r f; do rel="${f#./}"; dst="/d/project/tabby/app/node_modules/$rel"
  mkdir -p "$(dirname "$dst")"; cp -f "$f" "$dst"; done < <(find . -name "*.node")
```

   （官方安装包与源码构建同为 Electron 43 / win32-x64 / NAPI，ABI 一致。）
7. **卡在「Tabbyα」启动画面的真实原因**：DevTools 里最后一句常是
   `No provider for HostAppService!`——那是被带崩的表象，往上翻才是真错：
   `Cannot find module '../build/Release/keytar.node'`、`... is not a valid Win32 application`。
   加 `--remote-debugging-port` 用 CDP 抓 `Runtime.exceptionThrown` 一次定位。
8. Node 26 + Angular 15 + webpack 5 实测可用，不需要降 Node，也不需要 VS Build Tools。

## 构建产物

- `yarn build` = `build:typings`（各包 tsc 出 .d.ts）+ `scripts/build-modules.mjs`（webpack 打 app/web/各插件到各自 `dist/`）
- 打安装包：`node scripts/prepackage-plugins.mjs` 然后 `node scripts/build-windows.mjs`，产物在 `dist/`
