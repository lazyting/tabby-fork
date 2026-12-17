#!/usr/bin/env bash
# 安装 Tabby monorepo 各子包依赖（跳过 native 编译脚本，稍后单独处理）
set -u
cd "$(dirname "$0")"
YARN="node D:/project/.tooling/node_modules/yarn/bin/yarn.js"
PKGS="app web tabby-core tabby-settings tabby-terminal tabby-web tabby-community-color-schemes tabby-ssh tabby-serial tabby-telnet tabby-local tabby-electron tabby-plugin-manager tabby-linkifier tabby-auto-sudo-password tabby-web-demo"
for d in $PKGS; do
  if [ ! -d "$d" ]; then echo "SKIP $d (missing)"; continue; fi
  echo "=== installing $d"
  ( cd "$d" && $YARN install --ignore-scripts --no-progress \
      --cache-folder D:/project/.yarncache --network-concurrency 4 --network-timeout 600000 ) \
    || echo "FAILED $d"
done
echo "ALL DONE"
