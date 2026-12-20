# Operit2-our-free_model

在 [Operit2](https://github.com/AAswordman/Operit) 侧边栏里承载 **magpie-our-free-model** 本地网关的 ToolPkg。

它把网关的日常使用收进一个侧边栏页面：打开侧边栏时按需启动网关、自动准备运行时，并直接显示网页管理台。网页管理台由网关自带，模型清单、用量统计、服务设置等都在管理台里完成。

启动入口只有一个：在侧边栏打开「ofm本地管理台」。网关未运行时，页面会自动启动它；网关已在运行时直接显示管理台。

本包**不注册任何模型可调用工具**，所有操作只能由用户在界面上触发。

## 功能

| 能力 | 说明 |
|---|---|
| 启动网关 | 打开侧边栏时按需启动，服务未运行就自动启动，已在运行则直接使用；只操作本包拉起的进程（进程标记校验，不会误杀别人） |
| 运行时 | 探测 Node，必要时自动下载 Node 22+ 与网关代码；幂等 |
| 网页管理台 | 内嵌 WebView 显示网关自带控制台；或跳系统浏览器 |
| 手动登录 | 首次使用点侧边栏「复制密钥」把 API Key 写入剪贴板，再到网关自带登录页粘贴登录；密钥不进入任何页面脚本，插件不代填、不自动登录，模型也没有可调用的工具。登录页「手动获取与其他系统」里的默认位置和取令牌命令会改写为本包实际的数据目录 |
| 导航限制 | WebView 只允许访问 `http://127.0.0.1:<port>`；其他 http(s) 链接交给系统浏览器，`intent:` / `file:` 等一律拦截 |
| API Key | 明文只会在用户点击「复制密钥」时写入剪贴板；界面与日志均不显示明文 |

## 安装

从 [Releases](https://github.com/xiaoweo233/operit2-our-free-model/releases) 下载 `.toolpkg`，在 Operit 里导入即可。

也可以直接把 `release/` 里的文件拖进 Operit 的包导入入口。

## 从源码构建

需要 Node 20+ 与 `tsc`。

```bash
npm install -g typescript     # 或使用本地 devDependencies
npm run build                 # 编译 src/ -> dist/
npm run pack                  # 打包成 release/<id>-<version>.toolpkg
```

`npm run release` 会依次执行 clean → build → pack。

打包脚本不依赖系统 `zip` 命令，用 Node 的 `deflateRaw` 直接写 zip 结构，因此在 Android 的 Linux 终端里也能用。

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

网关本身的文件不放在包里，全部在 Operit 的 Linux 终端环境内：

| 路径 | 用途 |
|---|---|
| `/root/operit_our_free_model/app` | 网关代码 |
| `/root/operit_our_free_model/data` | `settings.json`、`catalog.json`、`stats.json`、日志、PID |
| `/root/operit_our_free_model/node` | 仅当系统 Node 版本不足时才下载 |

网关默认监听 `127.0.0.1:18900`，只走回环地址。端口冲突时会自动另选并写回 `settings.json`。

登录令牌（API Key）保存在 `/root/operit_our_free_model/data/settings.json` 的 `forwardKey` 字段。网关自带登录页默认提示的是 `~/.our-free-model/settings.json`，本包会在页面加载后把该提示和取令牌命令改写为上面这个实际路径。

## 上游

网关本体来自 [mu-zi-lee/magpie-our-free-model](https://github.com/mu-zi-lee/magpie-our-free-model)（Magpie 版，内置 OFM 独立服务在 `vendor/ofm`，入口 `vendor/ofm/packages/standalone/cli.mjs`；OFM 服务版本 2.2.0）。
本仓库只包含 Operit2 侧的宿主适配层，不包含网关源码。

## 许可证

[MIT](LICENSE)
