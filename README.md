# Operit2-our-free_model

在 [Operit2](https://github.com/AAswordman/Operit) 侧边栏里承载 **magpie-our-free-model** 本地网关的 ToolPkg。

它把网关的日常操作收进一个侧边栏页面：启停服务、准备运行时、刷新模型清单、看用量、改设置、打开网页管理台。同时提供一个工具子包，让 AI 也能直接调这些能力。

## 功能

| 能力 | 说明 |
|---|---|
| 服务控制 | 启动 / 停止 / 重启，只操作本包拉起的进程（进程标记校验，不会误杀别人） |
| 运行时 | 探测 Node，必要时自动下载 Node 22+ 与网关代码；幂等 |
| 模型清单 | 读取、搜索、刷新；可选主动探测可用性 |
| 用量统计 | 总 Token、回合、请求、失败数、7 日趋势、Top 模型 |
| 服务设置 | 启用推理、启动探测、刷新间隔、默认输出上限 |
| API Key | 查看 / 轮换，默认打码显示 |
| 网页管理台 | 内嵌 WebView 自动注入登录态，或跳系统浏览器 |

所有操作都会返回分步日志（含相对耗时），界面上可直接展开查看。

## 安装

从 [Releases](../../releases) 下载 `.toolpkg`，在 Operit 里导入即可。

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
    runtime.ts            # 运行时探测、安装、启停、健康检查
    ofm.ts                # 网关管理接口封装
  packages/
    ofm_control.ts        # 工具子包（METADATA + 15 个工具）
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

## 工具列表

`ofm_control` 子包注册为 `ofm_control:<工具名>`：

`get_status`、`install_runtime`、`start_service`、`stop_service`、`restart_service`、
`get_summary`、`list_models`、`get_usage`、`update_settings`、`get_api_key`、
`rotate_api_key`、`refresh_models`、`test_model`、`open_console`、`usage_advice`

## 上游

网关本体来自 [mu-zi-lee/magpie-our-free-model](https://github.com/mu-zi-lee/magpie-our-free-model)（Magpie 版，内置 OFM 独立服务在 `vendor/ofm`，入口 `vendor/ofm/packages/standalone/cli.mjs`；OFM 服务版本 2.2.0）。
本仓库只包含 Operit2 侧的宿主适配层，不包含网关源码。

## 许可证

[MIT](LICENSE)