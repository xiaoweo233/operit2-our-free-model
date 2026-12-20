# Operit2-our-free_model

Operit2 插件，用来在本机跑 [magpie-our-free-model](https://github.com/mu-zi-lee/magpie-our-free-model) 网关。

入口是侧边栏「ofm本地管理台」。打开后直接用网关自带的网页管理台，模型清单、用量统计、服务设置都在里面改。

## 功能

- 启动网关：打开侧边栏时查一次。没运行就启动，已在运行就直接用。
- 网页管理台：默认用内嵌 WebView 显示网关自带控制台。
- 手动登录：第一次用，点侧边栏的「复制密钥」把 API Key 放进剪贴板，再到网关登录页粘贴。密钥不写进页面脚本，插件不代填、不自动登录。
- 导航限制：WebView 只能访问 `http://127.0.0.1:<port>`。其他 http(s) 链接交给系统浏览器，`intent:`、`file:` 之类直接拦截。
- API Key：明文只在点「复制密钥」时进剪贴板。界面和日志都不显示明文。

## 安装

在市场里安装，或者从 [Releases](https://github.com/xiaoweo233/operit2-our-free-model/releases) 下载 `.toolpkg`，在 Operit 里导入。也可以把 `release/` 里的文件直接拖进 Operit 的包导入入口。

## 从源码构建

需要 Node 20+ 和 `tsc`。

```bash
npm install -g typescript     # 或使用本地 devDependencies
npm run build                 # 编译 src/ -> dist/
npm run pack                  # 打包成 release/<id>-<version>.toolpkg
```

`npm run release` 按 clean → build → pack 的顺序跑完这三步。

打包脚本不用系统 `zip` 命令，直接用 Node 的 `deflateRaw` 写 zip，所以在 Android 的 Linux 终端里也能打包。

## 目录结构

```
src/
  main.ts                 # ToolPkg 注册入口（UI 路由 + 侧边栏/工具箱入口）
  globals.d.ts            # 宿主注入的全局声明（Tools / ToolPkg / 定时器）
  shared/
    constants.ts          # 包 ID、路径、端口、进程标记
    types.ts              # 共享数据结构
    shell.ts              # Linux 终端执行与文本工具
    http.ts               # 宿主 HTTP 封装
    oplog.ts              # 操作日志（分步 + 相对耗时）
    format.ts             # 展示层格式化
    runtime.ts            # 运行时探测、安装、启动、健康检查
    ofm.ts                # 网关管理接口封装（设置、模型、用量、复制密钥）
  ui/
    console/index.ui.ts   # 侧边栏页面（Compose DSL）
scripts/
  clean.js
  pack.js
```

## 运行时目录

网关的文件不放进插件包，都在 Operit 的 Linux 终端环境里：

| 路径 | 用途 |
|---|---|
| `/root/operit_our_free_model/app` | 网关代码 |
| `/root/operit_our_free_model/data` | `settings.json`、`catalog.json`、`stats.json`、日志、PID |
| `/root/operit_our_free_model/node` | 系统 Node 版本不够时才下载 |

网关默认监听 `127.0.0.1:18900`，只绑回环地址。端口被占用时自动换一个，并写回 `settings.json`。

登录令牌（API Key）存在 `/root/operit_our_free_model/data/settings.json` 的 `forwardKey` 字段。网关自带登录页默认提示 `~/.our-free-model/settings.json`，本包在页面加载后把这条提示和取令牌命令改成上面这个实际路径。

## 上游

网关本体来自 [mu-zi-lee/magpie-our-free-model](https://github.com/mu-zi-lee/magpie-our-free-model)。这是 Magpie 版，内置的 OFM 独立服务在 `vendor/ofm`，入口是 `vendor/ofm/packages/standalone/cli.mjs`，OFM 服务版本 2.2.0。

本仓库只放 Operit2 这边的宿主适配层，不含网关源码。

## 许可证

[MIT](LICENSE)
