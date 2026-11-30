#!/usr/bin/env node
"use strict";

const guide = "plugins/alibaba-intl/README.md";

if (require.main === module) {
  const command = process.argv[2];
  if (["help", "--help", "-h"].includes(command)) {
    console.log("阿里巴巴国际站卖家查询使用 Accio Work 的 freeMember 授权。");
    console.log("请按 " + guide + " 配置本机授权文件。");
  } else {
    console.error("此命令已停用。请按 " + guide + " 配置或更新 Accio Work 授权。");
    process.exitCode = 1;
  }
}
