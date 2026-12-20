/**
 * 包级常量与路径约定。
 *
 * 运行时全部落在 Operit Linux 终端环境（bash -lc，HOME=/root）里，
 * 与宿主 Android 侧文件系统隔离；只有 ToolPkg 的 dist 代码在 Android JS 引擎里跑。
 */

/** ToolPkg 容器 ID，必须与 manifest.json 的 toolpkg_id 完全一致。 */
export const TOOLPKG_ID = "com.operit.our_free_model";

/** UI 路由：toolpkg:<包ID>:ui:<路由名> */
export const UI_ROUTE = `toolpkg:${TOOLPKG_ID}:ui:our_free_model_console`;

/** 侧边栏 / 工具箱入口排序，越小越靠前。 */
export const NAV_ORDER = 118;

/** 侧边栏显示名。 */
export const SIDEBAR_TITLE = "ofm本地管理台";

/** our-free-model 网关只监听回环地址。 */
export const LOOPBACK_HOST = "127.0.0.1";

/** 上游默认端口；端口冲突时网关会自己换端口并写回 settings.json。 */
export const DEFAULT_PORT = 18900;

/** Linux 运行时根目录。 */
export const RUNTIME_ROOT = "/root/operit_our_free_model";

/** 网关代码目录（git clone / tarball 解包目标）。 */
export const APP_DIR = `${RUNTIME_ROOT}/app`;

/** 网关数据目录（OFM_HOME）：settings.json / 统计 / 渠道凭据都在这里。 */
export const DEFAULT_DATA_DIR = `${RUNTIME_ROOT}/data`;

let dataDirOverride: string | undefined;

/** 服务日志与 PID 文件放在数据目录内：换数据目录即换实例，互不覆盖。 */
export function logPath(): string {
    return `${dataDir()}/our-free-model.log`;
}

export function pidPath(): string {
    return `${dataDir()}/our-free-model.pid`;
}

/** 自备 Node 的安装目录（系统 node 版本不足时才用）。 */
export const NODE_DIR = `${RUNTIME_ROOT}/node`;

/** 进程标记：判断 PID 是否真是我们拉起的网关，避免误杀。 */
export const PROCESS_MARKER_KEY = "OPERIT_OFM_MARKER";
export const PROCESS_MARKER_VALUE = "operit_our_free_model";

/** 终端复用会话名。 */
export const TERMINAL_SESSION = "operit_our_free_model";

/** 上游：mu-zi-lee/magpie-our-free-model（Magpie 版），内置 OFM 独立服务在 vendor/ofm。 */
export const REPO_URL = "https://github.com/mu-zi-lee/magpie-our-free-model.git";
export const TARBALL_URL = "https://codeload.github.com/mu-zi-lee/magpie-our-free-model/tar.gz/refs/heads/main";

export const NODE_INDEX_MIRRORS = [
    "https://npmmirror.com/mirrors/node/index.json",
    "https://nodejs.org/dist/index.json",
];

/** 网关最低 Node 版本（上游 engines: ^22.19.0 || >=24；23.x 不在范围内）。 */
export const MIN_NODE_MAJOR = 22;
export const MIN_NODE_MINOR = 19;

/** 网关入口（相对 APP_DIR）。Magpie 版把 OFM 独立服务内置在 vendor/ofm 下。 */
export const CLI_RELATIVE = "vendor/ofm/packages/standalone/cli.mjs";

/** 仅供本地测试注入数据目录；宿主运行时不调用。 */
export function setDataDirOverride(dir: string | undefined): void {
    dataDirOverride = dir;
}

export function dataDir(): string {
    return dataDirOverride ?? DEFAULT_DATA_DIR;
}

export function settingsPath(): string {
    return `${dataDir()}/settings.json`;
}

/**
 * 登录页「手动获取与其他系统」里的取令牌命令（Linux 版）。
 * 上游前端把它写死为 ~/.our-free-model/settings.json，与本包实际数据目录不符，
 * 所以这里按本包的 settings.json 路径生成同形命令；不含密钥，只读取并输出 forwardKey。
 */
export function loginTokenCommand(): string {
    return `node -e 'const fs = require("node:fs"); const key = JSON.parse(fs.readFileSync(process.argv[1], "utf8")).forwardKey; if (typeof key !== "string" || !key.trim()) throw new Error("missing login token"); process.stdout.write(key + "\\n");' ${settingsPath()}`;
}

export function baseUrl(port: number = DEFAULT_PORT): string {
    return `http://${LOOPBACK_HOST}:${port}`;
}