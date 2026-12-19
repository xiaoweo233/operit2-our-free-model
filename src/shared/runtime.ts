/**
 * 网关运行时：探测 Node / 代码、准备运行时、启停服务、健康检查。
 *
 * 所有系统级动作都通过 Linux 终端执行，不依赖 Android 侧能力；
 * 状态判定以「/health 可达 + settings.json 属于本数据目录」为准，避免误判别人的实例。
 */

import {
    APP_DIR,
    CLI_RELATIVE,
    DEFAULT_PORT,
    MIN_NODE_MAJOR,
    MIN_NODE_MINOR,
    NODE_DIR,
    PROCESS_MARKER_KEY,
    PROCESS_MARKER_VALUE,
    REPO_URL,
    RUNTIME_ROOT,
    TARBALL_URL,
    baseUrl,
    dataDir,
    logPath,
    pidPath,
    settingsPath,
} from "./constants.js";
import { httpRequest } from "./http.js";
import { nullLog, summarizeOutput, type OpLog } from "./oplog.js";
import { q, readFlag, run, tailLines } from "./shell.js";
import type { GatewaySettings, ServiceState } from "./types.js";

const MARKER = `${PROCESS_MARKER_KEY}=${PROCESS_MARKER_VALUE}`;

function sleep(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * 通过 Linux 终端读文本文件。
 *
 * 宿主 Tools.Files 只认 VFS 路径，读不到 proot 里的 /root（旧 1.0.0 API 的 environment:"linux"
 * 早已不存在），所以用终端 cat；失败（exit≠0 / 无输出）一律返回 undefined，不抛。
 */
async function runRead(path: string, timeoutMs: number = 8000): Promise<string | undefined> {
    const result = await run(`cat ${q(path)} 2>/dev/null`, timeoutMs);
    if (!result.ok)
        return undefined;
    return result.output;
}

/** 读 Linux 侧文本文件；不存在或读失败都返回 undefined，不抛。 */
export async function readLinuxFile(path: string): Promise<string | undefined> {
    const content = await runRead(path, 8000);
    return content === undefined ? undefined : (content === "" ? undefined : content);
}

export async function readLogTail(lines: number = 30): Promise<string | undefined> {
    const content = await readLinuxFile(logPath());
    if (!content)
        return undefined;
    const tail = tailLines(content, lines);
    return tail === "" ? undefined : tail;
}

export async function readPid(): Promise<string | undefined> {
    const content = await readLinuxFile(pidPath());
    const pid = String(content ?? "").trim();
    return /^[0-9]+$/.test(pid) ? pid : undefined;
}

const DETECT_SCRIPT = `
set -u
NODE_BIN=""
NODE_VERSION=""
FOUND_VERSION=""
pick() {
  candidate="$1"
  [ -x "$candidate" ] || return 1
  version="$("$candidate" -p "process.versions.node" 2>/dev/null || echo "")"
  [ -n "$version" ] || return 1
  [ -n "$FOUND_VERSION" ] || FOUND_VERSION="$version"
  major="\${version%%.*}"
  rest="\${version#*.}"
  minor="\${rest%%.*}"
  case "$major" in ""|*[!0-9]*) return 1;; esac
  case "$minor" in ""|*[!0-9]*) minor=0;; esac
  # 上游 engines: ^22.19.0 || >=24.0.0
  if [ "$major" -lt ${MIN_NODE_MAJOR} ]; then return 1; fi
  if [ "$major" -eq 23 ]; then return 1; fi
  if [ "$major" -eq ${MIN_NODE_MAJOR} ] && [ "$minor" -lt ${MIN_NODE_MINOR} ]; then return 1; fi
  NODE_BIN="$candidate"
  NODE_VERSION="$version"
  return 0
}
if command -v node >/dev/null 2>&1; then
  pick "$(command -v node)" || true
fi
if [ -z "$NODE_BIN" ]; then
  pick ${q(`${NODE_DIR}/bin/node`)} || true
fi
echo "OFM_NODE=$NODE_BIN"
echo "OFM_NODE_VERSION=\${NODE_VERSION:-\$FOUND_VERSION}"
if [ -f ${q(`${APP_DIR}/${CLI_RELATIVE}`)} ]; then echo "OFM_APP=1"; else echo "OFM_APP=0"; fi
`;

export interface RuntimeDetect {
    nodePath?: string;
    nodeVersion?: string;
    major: number;
    minor: number;
    acceptable: boolean;
    appReady: boolean;
}

export async function detectRuntime(log: OpLog = nullLog): Promise<RuntimeDetect> {
    const started = Date.now();
    const result = await run(DETECT_SCRIPT, 20000);
    const nodePath = readFlag(result.output, "OFM_NODE");
    const nodeVersion = readFlag(result.output, "OFM_NODE_VERSION");
    const parts = String(nodeVersion ?? "").split(".");
    const major = Number(parts[0] ?? 0) || 0;
    const minor = Number(parts[1] ?? 0) || 0;
    const acceptable = major >= 24 || (major === MIN_NODE_MAJOR && minor >= MIN_NODE_MINOR);
    const appReady = readFlag(result.output, "OFM_APP") === "1";

    log.detail("探测 Node / 代码", nodeVersion
        ? `${nodePath ?? "node"} = v${nodeVersion}（${acceptable ? "满足" : `需 ${MIN_NODE_MAJOR}.${MIN_NODE_MINOR}+`}）`
        : "未找到任何 node 可执行文件");
    log.detail("代码目录", `${APP_DIR}${appReady ? " 已就绪" : " 缺失"}`);
    if (!result.ok)
        log.detail("探测脚本异常", summarizeOutput(result.output) || `exit=${result.exitCode}`);
    log.detail("探测耗时", `${Date.now() - started}ms`);

    return {
        nodePath,
        nodeVersion,
        major,
        minor,
        acceptable: Boolean(nodePath) && acceptable,
        appReady,
    };
}

/** 下载并解包网关代码（tarball 优先，git 兜底）。 */
const INSTALL_APP_SCRIPT = `
set -u
mkdir -p ${q(RUNTIME_ROOT)} ${q(APP_DIR)} ${q(dataDir())}
if [ -f ${q(`${APP_DIR}/${CLI_RELATIVE}`)} ]; then
  echo "OFM_STEP=cached"
  echo "OFM_APP=1"
  exit 0
fi
echo "OFM_STEP=download"
ok=0
if command -v curl >/dev/null 2>&1; then
  if curl -fsSL --max-time 240 -o /tmp/ofm-app.tar.gz ${q(TARBALL_URL)}; then
    rm -rf ${q(APP_DIR)}
    mkdir -p ${q(APP_DIR)}
    if tar -xzf /tmp/ofm-app.tar.gz -C ${q(APP_DIR)} --strip-components=1; then ok=1; fi
  fi
fi
if [ "$ok" = "0" ] && command -v wget >/dev/null 2>&1; then
  if wget -q --timeout=240 -O /tmp/ofm-app.tar.gz ${q(TARBALL_URL)}; then
    rm -rf ${q(APP_DIR)}
    mkdir -p ${q(APP_DIR)}
    if tar -xzf /tmp/ofm-app.tar.gz -C ${q(APP_DIR)} --strip-components=1; then ok=1; fi
  fi
fi
if [ "$ok" = "0" ] && command -v git >/dev/null 2>&1; then
  echo "OFM_STEP=git"
  rm -rf ${q(APP_DIR)}
  if git clone --depth 1 ${q(REPO_URL)} ${q(APP_DIR)} >>/tmp/ofm-git.log 2>&1; then ok=1; fi
fi
if [ "$ok" != "1" ] || [ ! -f ${q(`${APP_DIR}/${CLI_RELATIVE}`)} ]; then
  echo "OFM_ERROR=无法获取网关代码，请检查网络或手动放到 ${APP_DIR}"
  exit 21
fi
echo "OFM_APP=1"
`;

export interface InstallResult {
    success: boolean;
    message: string;
    nodePath?: string;
    nodeVersion?: string;
    appReady: boolean;
    downloadedNode: boolean;
    log?: string;
    logs?: string[];
}

/** 准备运行时：必要时下载 Node 22+ 与网关代码。幂等。 */
export async function installRuntime(log: OpLog = nullLog): Promise<InstallResult> {
    log.detail("数据目录", dataDir());
    const before = await detectRuntime(log);

    let downloadedNode = false;
    let nodePath = before.nodePath;
    let nodeVersion = before.nodeVersion;

    if (!nodePath || !before.acceptable) {
        log.step("安装 Node", before.nodeVersion ? `当前 v${before.nodeVersion} 不满足要求` : "系统中没有可用的 node");
        const nodeStart = Date.now();
        const install = await run(`
set -u
echo "OFM_STEP=node"
arch="$(uname -m)"
case "$arch" in
  aarch64|arm64) arch="arm64";;
  x86_64|amd64) arch="x64";;
  armv7l|armv8l) arch="armv7l";;
  *) arch="x64";;
esac
echo "OFM_ARCH=$arch"
version=""
if command -v curl >/dev/null 2>&1; then
  version="$(curl -fsSL --max-time 25 https://npmmirror.com/mirrors/node/index.json 2>/dev/null | tr "," "\\n" | grep -o "v22[.][0-9][0-9]*[.][0-9][0-9]*" | head -1 | tr -d "v")"
fi
if [ -z "$version" ] && command -v wget >/dev/null 2>&1; then
  version="$(wget -q -O - --timeout=25 https://npmmirror.com/mirrors/node/index.json 2>/dev/null | tr "," "\\n" | grep -o "v22[.][0-9][0-9]*[.][0-9][0-9]*" | head -1 | tr -d "v")"
fi
[ -n "$version" ] || version="22.20.0"
echo "OFM_NODE_VERSION_TARGET=$version"
url1="https://npmmirror.com/mirrors/node/v$version/node-v$version-linux-$arch.tar.gz"
url2="https://nodejs.org/dist/v$version/node-v$version-linux-$arch.tar.gz"
echo "OFM_NODE_URL=$url1"
dl() {
  if command -v curl >/dev/null 2>&1; then curl -fsSL --max-time 300 -o "$2" "$1" && return 0; fi
  if command -v wget >/dev/null 2>&1; then wget -q --timeout=300 -O "$2" "$1" && return 0; fi
  return 1
}
if ! dl "$url1" /tmp/ofm-node.tar.gz; then
  echo "OFM_FALLBACK=nodejs.org"
  echo "OFM_NODE_URL=$url2"
  if ! dl "$url2" /tmp/ofm-node.tar.gz; then
    echo "OFM_ERROR=下载 Node 失败"
    exit 11
  fi
fi
rm -rf ${q(NODE_DIR)}
mkdir -p ${q(NODE_DIR)}
if ! tar -xzf /tmp/ofm-node.tar.gz -C ${q(NODE_DIR)} --strip-components=1; then
  echo "OFM_ERROR=解压 Node 失败"
  exit 12
fi
if ! ${q(`${NODE_DIR}/bin/node`)} -p "process.versions.node" >/dev/null 2>&1; then
  echo "OFM_ERROR=Node 可执行文件不可用"
  exit 13
fi
echo "OFM_NODE=${NODE_DIR}/bin/node"
echo "OFM_NODE_VERSION=$(${q(`${NODE_DIR}/bin/node`)} -p "process.versions.node")"
`, 420000);

        const arch = readFlag(install.output, "OFM_ARCH");
        const target = readFlag(install.output, "OFM_NODE_VERSION_TARGET");
        const url = readFlag(install.output, "OFM_NODE_URL");
        log.detail("平台", `${arch ?? "未知"}，目标版本 v${target ?? "22.20.0"}`);
        if (url)
            log.detail("下载地址", url);
        if (readFlag(install.output, "OFM_FALLBACK"))
            log.detail("镜像回退", "npmmirror 失败，已改用 nodejs.org");
        log.shell("下载并解包 Node", install.exitCode, Date.now() - nodeStart, install.output);

        if (!install.ok) {
            const output = summarizeOutput(install.output) || `exit=${install.exitCode}`;
            log.line(`  ✗ Node 安装失败：${output}`);
            return {
                success: false,
                message: `Node ${MIN_NODE_MAJOR}+ 准备失败：${install.output.split("\n").slice(-3).join(" ")}`,
                appReady: false,
                downloadedNode: false,
                log: tailLines(install.output, 20),
                logs: log.snapshot(),
            };
        }
        downloadedNode = true;
        nodePath = readFlag(install.output, "OFM_NODE");
        nodeVersion = readFlag(install.output, "OFM_NODE_VERSION");
        log.detail("安装结果", `Node v${nodeVersion ?? "?"} → ${nodePath ?? "?"}`);
    }
    else {
        log.detail("Node 检查", `v${before.nodeVersion} 已满足，跳过下载`);
    }

    log.step("检查网关代码", APP_DIR);
    const appStart = Date.now();
    const app = await run(INSTALL_APP_SCRIPT, 300000);
    const appReady = readFlag(app.output, "OFM_APP") === "1";
    const appStep = readFlag(app.output, "OFM_STEP");
    log.detail("代码来源", appStep === "cached"
        ? "复用已有目录，跳过下载"
        : appStep === "git"
            ? "tarball 失败，已回退 git clone"
            : "tarball 下载并解包");
    log.shell("准备网关代码", app.exitCode, Date.now() - appStart, app.output);

    if (!appReady) {
        log.line(`  ✗ 代码准备失败：${readFlag(app.output, "OFM_ERROR") ?? "未知原因"}`);
        return {
            success: false,
            message: readFlag(app.output, "OFM_ERROR") ?? "网关代码准备失败",
            nodePath,
            nodeVersion,
            appReady: false,
            downloadedNode,
            log: tailLines(app.output, 20),
            logs: log.snapshot(),
        };
    }
    log.detail("代码检查", `${APP_DIR}/${CLI_RELATIVE} 存在`);

    return {
        success: true,
        message: downloadedNode
            ? `运行时已就绪：Node ${nodeVersion}（随包安装）`
            : `运行时已就绪：Node ${nodeVersion ?? "系统"}`,
        nodePath,
        nodeVersion,
        appReady: true,
        downloadedNode,
        logs: log.snapshot(),
    };
}

export interface HealthResult {
    ok: boolean;
    json: any;
    error?: string;
}

export async function probeHealth(port: number, timeoutMs: number = 3000): Promise<HealthResult> {
    const result = await httpRequest({ url: `${baseUrl(port)}/health`, timeoutMs });
    if (!result.ok)
        return { ok: false, json: null, error: result.error ?? `HTTP ${result.status}` };
    const data = result.json ?? {};
    if (data?.ok === false)
        return { ok: false, json: data, error: "网关自检失败" };
    return { ok: true, json: data };
}

/** 读本数据目录的 settings.json（网关首次成功启动后才有）。 */
async function readOwnSettings(): Promise<{ exists: boolean; hasKey: boolean; port?: number }> {
    const raw = await readLinuxFile(settingsPath());
    if (!raw)
        return { exists: false, hasKey: false };
    try {
        const parsed = JSON.parse(raw) as GatewaySettings;
        const port = Number(parsed?.standalonePort);
        return {
            exists: true,
            hasKey: typeof parsed?.forwardKey === "string" && parsed.forwardKey !== "",
            port: Number.isInteger(port) && port > 0 && port < 65536 ? port : undefined,
        };
    }
    catch {
        return { exists: true, hasKey: false };
    }
}

async function processAlive(pid?: string): Promise<boolean> {
    if (!pid)
        return false;
    const script = `
set -u
pid=${q(pid)}
if ! kill -0 "$pid" >/dev/null 2>&1; then echo "OFM_ALIVE=0"; exit 0; fi
if tr "\\0" "\\n" < "/proc/$pid/environ" 2>/dev/null | grep -qx ${q(MARKER)}; then
  echo "OFM_ALIVE=1"
else
  echo "OFM_ALIVE=0"
fi
`;
    const result = await run(script, 10000);
    return readFlag(result.output, "OFM_ALIVE") === "1";
}

/** 当前状态：健康检查 + PID + 运行时检查，任何一步失败都不抛。 */
export async function serviceState(portHint?: number): Promise<ServiceState> {
    const runtime = await detectRuntime();
    const pid = await readPid();
    const own = await readOwnSettings();
    const candidates = [portHint, own.port, DEFAULT_PORT].filter(
        (value): value is number => Number.isInteger(value ?? NaN) && Number(value) > 0,
    );

    let running = false;
    let foreign = false;
    let health: any = null;
    let usedPort = candidates[0] ?? DEFAULT_PORT;

    for (const port of Array.from(new Set(candidates))) {
        const check = await probeHealth(port, 1800);
        if (!check.ok)
            continue;
        // 同一端口上可能是别的数据目录起的实例：只有本目录写过 settings.json
        // 且端口对得上，才算“我们的”服务，否则记下来，启动时让上游另选端口。
        const owned = own.hasKey && (own.port === undefined || own.port === port);
        if (owned) {
            running = true;
            health = check.json;
            usedPort = port;
            break;
        }
        foreign = true;
        usedPort = port;
    }

    const alive = running ? true : await processAlive(pid);
    const logTail = await readLogTail(30);

    return {
        success: running || alive,
        running,
        starting: !running && alive,
        foreign,
        message: running
            ? "服务运行中"
            : alive
                ? "服务正在启动"
                : foreign
                    ? `端口 ${usedPort} 被其他实例占用`
                    : "服务未运行",
        port: usedPort,
        url: baseUrl(usedPort),
        consoleUrl: `${baseUrl(usedPort)}/`,
        version: health?.version,
        product: health?.service ?? health?.product,
        nodeReady: runtime.acceptable,
        nodeVersion: runtime.nodeVersion,
        nodePath: runtime.nodePath,
        appReady: runtime.appReady,
        pid,
        dataDir: dataDir(),
        appDir: APP_DIR,
        logPath: logPath(),
        logTail,
    };
}

export interface StartOptions {
    log?: OpLog;
    port?: number;
    waitMs?: number;
}

/** 启动网关：已在运行则直接复用；否则等 /health 就绪（含端口自动切换）。 */
export async function startService(options: StartOptions = {}): Promise<ServiceState & {
    logs: string[];
    diagnostic?: string;
}> {
    const log = options.log ?? nullLog;

    const own = await readOwnSettings();
    log.detail("settings.json", own.exists
        ? `已存在 · 端口 ${own.port ?? "未记录"} · Key ${own.hasKey ? "已生成" : "缺失"}`
        : "不存在（首次启动时由网关创建）");

    let port = options.port ?? own.port ?? DEFAULT_PORT;
    log.detail("目标端口", port === 0 ? "自动分配（--port 0）" : String(port));

    const current = await serviceState(port);
    log.detail("当前状态", `${current.message} · :${current.port} · ${current.pid ? `pid ${current.pid}` : "无 PID"}`);

    if (current.running) {
        log.detail("复用", "服务已在运行，跳过启动");
        log.finish(true, "服务已在运行");
        return { ...current, message: "服务已在运行", logs: log.snapshot() };
    }

    // 端口上是别人的实例：让网关自己挑一个空闲端口（--port 0 由系统分配）。
    if (current.foreign) {
        port = 0;
        log.detail("端口冲突", `:${current.port} 上是其他数据目录的实例，改为自动分配端口`);
    }

    if (!current.nodeReady || !current.appReady) {
        log.step("运行时未就绪", "先执行准备流程");
        const install = await installRuntime(log);
        if (!install.success) {
            const after = await serviceState(port);
            log.finish(false, install.message);
            return { ...after, success: false, message: install.message, diagnostic: install.log, logs: log.snapshot() };
        }
    }

    const runtime = await detectRuntime(log);
    if (!runtime.nodePath || !runtime.acceptable) {
        const state = await serviceState(port);
        const message = `需要 Node ${MIN_NODE_MAJOR}.${MIN_NODE_MINOR}+ 或 24+，当前为 ${runtime.nodeVersion ?? "未安装"}`;
        log.finish(false, message);
        return { ...state, success: false, message, logs: log.snapshot() };
    }

    const script = `
set -u
mkdir -p ${q(RUNTIME_ROOT)} ${q(dataDir())}
rm -f ${q(pidPath())}
# 上一次被强杀时会留下 service.lock：确认锁里的进程已死再清，避免同一数据目录双实例。
lock=${q(`${dataDir()}/service.lock`)}
if [ -f "$lock" ]; then
  lpid="$(sed -n "s/.*\\"pid\\":\\([0-9]*\\).*/\\1/p" "$lock" 2>/dev/null)"
  if [ -z "$lpid" ] || ! kill -0 "$lpid" >/dev/null 2>&1; then
    rm -f "$lock"
  fi
fi
: > ${q(logPath())}
cd ${q(APP_DIR)} || { echo "OFM_ERROR=缺少网关代码目录"; exit 31; }
export OFM_HOME=${q(dataDir())}
export NODE_ENV=production
${MARKER} setsid nohup ${q(runtime.nodePath)} ${q(CLI_RELATIVE)} --port ${port} --data-dir ${q(dataDir())} >> ${q(logPath())} 2>&1 &
echo $! > ${q(pidPath())}
sleep 1
pid="$(cat ${q(pidPath())} 2>/dev/null || echo "")"
if [ -z "$pid" ] || ! kill -0 "$pid" >/dev/null 2>&1; then
  echo "OFM_ERROR=网关进程启动后立即退出"
  tail -n 15 ${q(logPath())} 2>/dev/null
  exit 32
fi
echo "OFM_PID=$pid"
`;

    log.step("拉起进程", `node ${CLI_RELATIVE} --port ${port}`);
    log.detail("可执行文件", runtime.nodePath);
    log.detail("工作目录", APP_DIR);
    log.detail("数据目录", dataDir());
    log.detail("日志文件", logPath());

    const startedAt = Date.now();
    const started = await run(script, 40000);
    log.shell(`启动脚本（端口 ${port === 0 ? "自动" : port}）`, started.exitCode, Date.now() - startedAt, started.output);

    if (!started.ok) {
        const after = await serviceState(port);
        const reason = readFlag(started.output, "OFM_ERROR") ?? "启动命令执行失败";
        if (after.logTail) {
            log.detail("网关日志尾部", "");
            after.logTail.split("\n").slice(-10).forEach((line) => log.line(`  │ ${line}`));
        }
        log.finish(false, reason);
        return {
            ...after,
            success: false,
            message: reason,
            diagnostic: tailLines(started.output, 20),
            logs: log.snapshot(),
        };
    }

    const pid = readFlag(started.output, "OFM_PID");
    log.detail("进程", pid ? `pid ${pid}` : "未返回 PID");

    const deadline = Date.now() + (options.waitMs ?? 90000);
    let state = await serviceState(port);
    log.detail("首次健康检查", `${state.message} · :${state.port}`);

    let attempts = 0;
    while (!state.running && Date.now() < deadline) {
        await sleep(1200);
        attempts += 1;
        state = await serviceState(port);
        log.detail(`健康检查 #${attempts}`, `${state.message} · :${state.port}${state.pid ? ` · pid ${state.pid}` : ""}`);
        if (!state.running && !state.starting)
            break;
    }

    if (!state.running) {
        if (state.logTail) {
            log.detail("网关日志尾部", "");
            state.logTail.split("\n").slice(-12).forEach((line) => log.line(`  │ ${line}`));
        }
        const reason = state.starting ? "服务启动超时（仍在启动）" : "服务未能就绪";
        log.finish(false, reason);
        return { ...state, success: false, message: reason, diagnostic: state.logTail, logs: log.snapshot() };
    }

    log.detail("就绪", `http://127.0.0.1:${state.port} · v${state.version ?? "?"}`);
    log.finish(true, "服务已启动");
    return { ...state, message: "服务已启动", logs: log.snapshot() };
}

/** 停止网关：只杀带我们标记的进程，并清理异常退出残留的 service.lock。 */
export async function stopService(options: { log?: OpLog } = {}): Promise<ServiceState & { logs: string[] }> {
    const log = options.log ?? nullLog;

    const pidBefore = await readPid();
    log.detail("PID 文件", pidBefore ? `pid ${pidBefore}` : "不存在或内容无效");

    const script = `
set -u
killed=0
if [ -f ${q(pidPath())} ]; then
  pid="$(cat ${q(pidPath())} 2>/dev/null || echo "")"
  if [ -n "$pid" ] && kill -0 "$pid" >/dev/null 2>&1; then
    if tr "\\0" "\\n" < "/proc/$pid/environ" 2>/dev/null | grep -qx ${q(MARKER)}; then
      kill "$pid" >/dev/null 2>&1
      killed=1
      i=0
      while [ $i -lt 40 ]; do
        kill -0 "$pid" >/dev/null 2>&1 || break
        sleep 0.25
        i=$((i+1))
      done
      kill -0 "$pid" >/dev/null 2>&1 && kill -9 "$pid" >/dev/null 2>&1
    else
      echo "OFM_FOREIGN=1"
    fi
  fi
  rm -f ${q(pidPath())}
fi
lock=${q(`${dataDir()}/service.lock`)}
if [ -f "$lock" ]; then
  lpid="$(sed -n "s/.*\\"pid\\":\\([0-9]*\\).*/\\1/p" "$lock" 2>/dev/null)"
  if [ -z "$lpid" ] || ! kill -0 "$lpid" >/dev/null 2>&1; then
    rm -f "$lock"
    echo "OFM_LOCK=removed"
  fi
fi
echo "OFM_KILLED=$killed"
`;

    const startedAt = Date.now();
    const result = await run(script, 30000);
    log.shell("停止脚本", result.exitCode, Date.now() - startedAt, result.output);

    if (readFlag(result.output, "OFM_KILLED") === "1") {
        log.detail("信号", "已发送 SIGTERM，超时未退出则升级 SIGKILL");
    }
    if (result.output.includes("OFM_LOCK=removed")) {
        log.detail("清理", "已删除失效的 service.lock");
    }
    if (result.output.includes("OFM_FOREIGN=1")) {
        log.detail("跳过", "PID 文件指向的不是本包启动的进程");
    }

    const state = await serviceState();
    log.detail("停止后状态", `${state.message} · :${state.port}`);

    if (state.running) {
        log.finish(false, "服务仍在运行");
        return { ...state, message: "服务仍在运行", logs: log.snapshot() };
    }
    if (result.output.includes("OFM_FOREIGN=1")) {
        log.finish(true, "PID 文件指向的不是本包启动的进程，已跳过");
        return { ...state, message: "PID 文件指向的不是本包启动的进程，已跳过", logs: log.snapshot() };
    }

    log.finish(true, "服务已停止");
    return { ...state, message: "服务已停止", logs: log.snapshot() };
}