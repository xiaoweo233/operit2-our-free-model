/**
 * 网关管理接口封装：鉴权、设置读写、模型清单、用量归一化。
 *
 * 所有管理接口都走 Bearer Token（forwardKey），Key 只从本数据目录的 settings.json 读，
 * 不走 Android 侧存储，也不写日志明文。
 */

import { DEFAULT_PORT, baseUrl, dataDir, settingsPath } from "./constants.js";
import { httpRequest } from "./http.js";
import { nullLog, type OpLog } from "./oplog.js";
import { readLinuxFile } from "./runtime.js";
import type { GatewaySettings, ModelRow, UsageSummary } from "./types.js";

interface CacheEntry {
    at: number;
    value: GatewaySettings;
}

let cache: CacheEntry | null = null;

/** 读 settings.json（网关首次启动后才存在）。5 秒缓存，避免 UI 轮询频繁读盘。 */
export async function readSettings(force: boolean = false): Promise<GatewaySettings> {
    if (!force && cache && Date.now() - cache.at < 5000)
        return cache.value;
    const raw = await readLinuxFile(settingsPath());
    if (!raw) {
        cache = { at: Date.now(), value: {} };
        return {};
    }
    try {
        const parsed = JSON.parse(raw) as GatewaySettings;
        cache = { at: Date.now(), value: parsed ?? {} };
        return parsed ?? {};
    }
    catch {
        cache = { at: Date.now(), value: {} };
        return {};
    }
}

export async function currentPort(): Promise<number> {
    const settings = await readSettings();
    const port = Number(settings.standalonePort);
    return Number.isInteger(port) && port > 0 && port < 65536 ? port : DEFAULT_PORT;
}

interface ApiOptions {
    method?: string;
    body?: unknown;
    timeoutMs?: number;
    key?: string;
    log?: OpLog;
}

interface ApiResult {
    ok: boolean;
    status: number;
    data: any;
    error?: string;
}

async function api(path: string, options: ApiOptions = {}): Promise<ApiResult> {
    const log = options.log ?? nullLog;
    const settings = await readSettings();
    const key = options.key ?? settings.forwardKey;
    const port = Number(settings.standalonePort) || DEFAULT_PORT;
    const method = options.method ?? "GET";

    if (!key) {
        log.line("  ✗ 未找到 API Key：服务可能尚未首次启动");
        return { ok: false, status: 0, data: null, error: "未找到 API Key：服务可能尚未首次启动" };
    }

    const url = `${baseUrl(port)}${path}`;
    log.detail("请求", `${method} ${url}（超时 ${options.timeoutMs ?? 15000}ms）`);
    const started = Date.now();
    const result = await httpRequest({
        url,
        method,
        headers: {
            authorization: `Bearer ${key}`,
            "content-type": "application/json",
            accept: "application/json",
        },
        body: options.body === undefined ? undefined : JSON.stringify(options.body),
        timeoutMs: options.timeoutMs ?? 15000,
    });
    log.http(method, url, result.status, Date.now() - started, result.ok ? undefined : result.error);

    if (result.status === 401) {
        log.line("  ✗ 管理接口拒绝访问：Key 已失效或已轮换");
        return { ok: false, status: 401, data: result.json, error: "管理接口拒绝访问：API Key 已失效或已轮换" };
    }
    if (!result.ok) {
        const message = (result.json && typeof result.json.error === "string" && result.json.error)
            || result.error
            || `HTTP ${result.status}`;
        return { ok: false, status: result.status, data: result.json, error: message };
    }
    return { ok: true, status: result.status, data: result.json, error: undefined };
}

export async function fetchSummary(): Promise<ApiResult> {
    return api("/api/management/summary", { timeoutMs: 20000 });
}

export async function fetchStats(): Promise<ApiResult> {
    return api("/api/management/stats", { timeoutMs: 20000 });
}

/**
 * 读取本机 API Key 明文，仅供侧边栏用户点击「复制密钥」时写入系统剪贴板。
 * 不是模型可调用的工具，也不会注入任何页面脚本。
 */
export async function fetchKey(): Promise<{ ok: boolean; key?: string; error?: string }> {
    const result = await api("/api/management/key", { timeoutMs: 8000 });
    if (result.ok && typeof result.data?.key === "string")
        return { ok: true, key: result.data.key };
    const settings = await readSettings(true);
    if (settings.forwardKey)
        return { ok: true, key: settings.forwardKey };
    return { ok: false, error: result.error ?? "未找到 API Key" };
}

/** 仅在用户点击侧边栏「复制密钥」时调用。 */
export async function copyKeyToClipboard(): Promise<{ ok: boolean; error?: string }> {
    const result = await fetchKey();
    if (!result.ok || !result.key)
        return { ok: false, error: result.error ?? "未找到 API Key" };
    const system = (typeof Tools !== "undefined" ? (Tools as any).System : undefined);
    if (!system?.setClipboardText)
        return { ok: false, error: "宿主不支持写入剪贴板" };
    try {
        await system.setClipboardText(String(result.key));
        return { ok: true };
    }
    catch (error) {
        return { ok: false, error: error instanceof Error ? error.message : String(error) };
    }
}

/**
 * 轮换 API Key。新密钥只在网关设置页/连接页查看，插件不读取、不回传明文。
 */
export async function rotateKey(): Promise<{ ok: boolean; error?: string }> {
    const result = await api("/api/management/key/rotate", { method: "POST", body: { confirm: true }, timeoutMs: 15000 });
    cache = null;
    if (result.ok)
        return { ok: true };
    return { ok: false, error: result.error ?? "轮换失败" };
}

/** 设置项：上游只接受这几个字段，多传会被 400 拒绝。 */
export async function updateSettings(patch: Record<string, unknown>): Promise<ApiResult> {
    const clean: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(patch)) {
        if (value !== undefined && value !== null)
            clean[key] = value;
    }
    if (Object.keys(clean).length === 0)
        return { ok: false, status: 0, data: null, error: "没有需要保存的设置" };
    const result = await api("/api/management/settings", { method: "POST", body: clean, timeoutMs: 15000 });
    cache = null;
    return result;
}

export async function refreshModels(probe: boolean = false, log: OpLog = nullLog): Promise<ApiResult> {
    log.detail("模式", probe ? "含可用性探测（会消耗上游额度）" : "只拉清单，不探测");
    log.detail("参数", `probe=${probe}`);
    const started = Date.now();
    const result = await api("/api/management/models/refresh", {
        method: "POST",
        body: { probe },
        timeoutMs: 120000,
        log,
    });
    log.detail("耗时", `${Date.now() - started}ms`);
    return result;
}

export async function testModel(model: string): Promise<ApiResult> {
    return api("/api/management/models/test", { method: "POST", body: { model }, timeoutMs: 70000 });
}

function numberOrNull(value: unknown): number | null {
    const n = Number(value);
    return Number.isFinite(n) && n > 0 ? n : null;
}

/** 把 summary.catalog 归一化成 UI 行；字段缺失一律降级为默认值。 */
export function modelRows(summary: any): ModelRow[] {
    const catalog: any[] = Array.isArray(summary?.catalog) ? summary.catalog : [];
    return catalog
        .filter((entry) => entry && typeof entry.id === "string")
        .map((entry) => ({
            id: String(entry.id),
            name: String(entry.name ?? entry.id),
            channel: String(entry.channel ?? "anonymous"),
            contextWindow: numberOrNull(entry.contextWindow),
            maxOutput: numberOrNull(entry.maxOutput),
            vision: entry.vision === true,
            reasoning: entry.reasoning === true || (entry.reasoning !== null && typeof entry.reasoning === "object"),
            routable: entry.routable !== false,
            availability: String(entry.availability ?? "unknown"),
        }));
}

export function filterModels(rows: ModelRow[], query: string, limit: number = 300): ModelRow[] {
    const keyword = String(query ?? "").trim().toLowerCase();
    const filtered = keyword === ""
        ? rows
        : rows.filter((row) => row.id.toLowerCase().includes(keyword)
            || row.name.toLowerCase().includes(keyword)
            || row.channel.toLowerCase().includes(keyword));
    return filtered.slice(0, limit);
}

/** stats 归一化：只取 UI 需要的总量、7 日趋势与 Top 模型。 */
export function normalizeUsage(stats: any): UsageSummary {
    const grand = stats?.grand ?? {};
    const days = Array.isArray(stats?.days)
        ? stats.days.slice(-7).map((entry: any) => ({ day: String(entry?.day ?? ""), total: Number(entry?.total ?? 0) }))
        : [];
    const models: any[] = Array.isArray(stats?.models) ? stats.models : [];
    const top = models
        .map((row) => ({
            name: String(row?.name ?? row?.model ?? ""),
            model: String(row?.model ?? ""),
            input: Number(row?.input ?? 0),
            output: Number(row?.output ?? 0),
            calls: Number(row?.calls ?? 0),
            turns: Number(row?.turns ?? 0),
            tps: typeof row?.tps === "number" ? row.tps : null,
        }))
        .sort((a, b) => b.input + b.output - (a.input + a.output))
        .slice(0, 8);

    return {
        turns: Number(grand.turns ?? stats?.turns ?? 0),
        requests: Number(stats?.requests ?? 0),
        input: Number(grand.input ?? 0),
        output: Number(grand.output ?? 0),
        calls: Number(grand.calls ?? 0),
        failed: Number(grand.failed ?? stats?.requestFailures ?? 0),
        days,
        top,
    };
}

export function dataDirPath(): string {
    return dataDir();
}