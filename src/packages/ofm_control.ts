/* METADATA
{
  "name": "ofm_control",
  "display_name": {
    "zh": "Operit2-our_free_model 控制",
    "en": "Operit2-our_free_model Control"
  },
  "description": {
    "zh": "管理本机 our_free_model 网关：状态、运行时安装、启停、模型清单、用量统计、服务设置与 API 密钥。",
    "en": "Manage the local our_free_model gateway: status, runtime setup, lifecycle, model list, usage, settings and API key."
  },
  "enabled_by_default": true,
  "category": "System",
  "tools": [
    {
      "name": "usage_advice",
      "description": {
        "zh": "说明这套工具的使用顺序与注意事项。",
        "en": "Explain how to use these tools in order."
      },
      "parameters": [],
      "advice": true
    },
    {
      "name": "get_status",
      "description": {
        "zh": "查询网关运行状态：是否在跑、端口、版本、Node/代码是否就绪、PID 与日志尾部。",
        "en": "Inspect gateway status: running state, port, version, runtime readiness, PID and recent logs."
      },
      "parameters": []
    },
    {
      "name": "install_runtime",
      "description": {
        "zh": "准备 Linux 运行时：检查 Node 22+，必要时下载 Node 与 our-free-model 网关代码。",
        "en": "Prepare the Linux runtime: check Node 22+, download Node and the gateway code when missing."
      },
      "parameters": []
    },
    {
      "name": "start_service",
      "description": {
        "zh": "启动网关（已在运行则复用），等待 /health 就绪。",
        "en": "Start the gateway and wait until /health responds."
      },
      "parameters": []
    },
    {
      "name": "stop_service",
      "description": {
        "zh": "停止网关并清理残留的 service.lock。",
        "en": "Stop the gateway and clear a stale service.lock."
      },
      "parameters": []
    },
    {
      "name": "restart_service",
      "description": {
        "zh": "先停止再启动网关。",
        "en": "Stop then start the gateway."
      },
      "parameters": []
    },
    {
      "name": "get_summary",
      "description": {
        "zh": "读取管理概览：模型数量、渠道、服务设置、最近同步时间。",
        "en": "Read the management summary: model count, channels, settings, last sync."
      },
      "parameters": []
    },
    {
      "name": "list_models",
      "description": {
        "zh": "列出可用模型，可按名称/ID/渠道搜索。",
        "en": "List available models, optionally filtered by name, id or channel."
      },
      "parameters": [
        {
          "name": "query",
          "description": { "zh": "搜索关键词，留空返回全部", "en": "Search keyword; empty returns all" },
          "type": "string",
          "required": false
        },
        {
          "name": "limit",
          "description": { "zh": "返回条数上限，默认 40", "en": "Maximum rows, default 40" },
          "type": "number",
          "required": false
        }
      ]
    },
    {
      "name": "get_usage",
      "description": {
        "zh": "读取用量统计：最近 7 天 Token、请求数、失败数与 Top 模型。",
        "en": "Read usage: last 7 days tokens, requests, failures and top models."
      },
      "parameters": []
    },
    {
      "name": "update_settings",
      "description": {
        "zh": "修改服务设置：启用推理、自动探测、刷新间隔、默认输出上限等。",
        "en": "Update service settings: inference enabled, probing, refresh interval, default output limit."
      },
      "parameters": [
        {
          "name": "enabled",
          "description": { "zh": "是否启用推理服务", "en": "Enable inference" },
          "type": "boolean",
          "required": false
        },
        {
          "name": "standaloneProbe",
          "description": { "zh": "启动时自动探测模型可用性", "en": "Probe model availability on start" },
          "type": "boolean",
          "required": false
        },
        {
          "name": "probeIntervalMinutes",
          "description": { "zh": "刷新间隔（1-1440 分钟）", "en": "Refresh interval in minutes (1-1440)" },
          "type": "number",
          "required": false
        },
        {
          "name": "defaultMaxTokens",
          "description": { "zh": "默认输出上限（512-131072）", "en": "Default max tokens (512-131072)" },
          "type": "number",
          "required": false
        }
      ]
    },
    {
      "name": "get_api_key",
      "description": {
        "zh": "读取本机 API Key（默认打码，reveal=true 返回明文）。",
        "en": "Read the local API key (masked by default; reveal=true returns plaintext)."
      },
      "parameters": [
        {
          "name": "reveal",
          "description": { "zh": "是否返回明文密钥", "en": "Return the plaintext key" },
          "type": "boolean",
          "required": false
        }
      ]
    },
    {
      "name": "copy_api_key",
      "description": {
        "zh": "把本机 API Key 明文复制到系统剪贴板。",
        "en": "Copy the local API key plaintext to the system clipboard."
      },
      "parameters": []
    },
    {
      "name": "rotate_api_key",
      "description": {
        "zh": "轮换 API Key，旧密钥与其他管理会话立即失效。",
        "en": "Rotate the API key; the old key and other sessions stop working immediately."
      },
      "parameters": []
    },
    {
      "name": "refresh_models",
      "description": {
        "zh": "刷新模型清单；probe=true 会向上游发探测请求并消耗额度。",
        "en": "Refresh the model catalog; probe=true sends upstream probes and consumes quota."
      },
      "parameters": [
        {
          "name": "probe",
          "description": { "zh": "是否主动探测可用性", "en": "Actively probe availability" },
          "type": "boolean",
          "required": false
        }
      ]
    },
    {
      "name": "test_model",
      "description": {
        "zh": "对单个模型发一次最小请求（64 Token，最多 60 秒）。",
        "en": "Send one minimal request to a single model (64 tokens, 60s max)."
      },
      "parameters": [
        {
          "name": "model",
          "description": { "zh": "模型 ID", "en": "Model id" },
          "type": "string",
          "required": true
        }
      ]
    },
    {
      "name": "open_console",
      "description": {
        "zh": "在系统浏览器打开本地管理台，返回地址。",
        "en": "Open the local management console in the system browser."
      },
      "parameters": []
    }
  ]
}
*/

import { maskKey } from "../shared/format.js";
import {
    fetchKey,
    fetchStats,
    fetchSummary,
    filterModels,
    modelRows,
    normalizeUsage,
    refreshModels,
    rotateKey,
    testModel,
    updateSettings,
} from "../shared/ofm.js";
import { createLog } from "../shared/oplog.js";
import {
    installRuntime as installRuntimeImpl,
    probeHealth,
    serviceState,
    startService as startServiceImpl,
    stopService as stopServiceImpl,
} from "../shared/runtime.js";

function message(error: unknown): string {
    return error instanceof Error ? error.message : String(error);
}

export async function usage_advice(): Promise<Record<string, unknown>> {
    return {
        success: true,
        message: "先用 install_runtime 准备 Node 与网关代码，再 start_service；"
            + "get_status 看是否就绪，list_models / get_usage / get_summary 读数据，"
            + "update_settings 改服务设置。侧边栏「our_free_model」页面是同一套能力的图形界面。",
    };
}

export async function get_status(): Promise<Record<string, unknown>> {
    try {
        const state = await serviceState();
        const key = state.running ? await fetchKey() : { ok: false as const };
        return {
            ...state,
            apiKeyMasked: key.ok ? maskKey(key.key) : "—",
            hasKey: key.ok === true,
        };
    }
    catch (error) {
        return { success: false, message: `读取状态失败：${message(error)}` };
    }
}

export async function install_runtime(): Promise<Record<string, unknown>> {
    const log = createLog("准备运行时");
    try {
        const result = await installRuntimeImpl(log);
        if (result.success)
            log.finish(true, result.message);
        else
            log.finish(false, result.message);
        return { ...result, logs: log.snapshot(), elapsedMs: log.elapsed() };
    }
    catch (error) {
        const text = `准备运行时失败：${message(error)}`;
        log.finish(false, text);
        return { success: false, message: text, logs: log.snapshot(), elapsedMs: log.elapsed() };
    }
}

export async function start_service(): Promise<Record<string, unknown>> {
    const log = createLog("启动服务");
    try {
        const result = await startServiceImpl({ log });
        return { ...result, logs: result.logs ?? log.snapshot(), elapsedMs: log.elapsed() };
    }
    catch (error) {
        const text = `启动失败：${message(error)}`;
        log.finish(false, text);
        return { success: false, message: text, logs: log.snapshot(), elapsedMs: log.elapsed() };
    }
}

export async function stop_service(): Promise<Record<string, unknown>> {
    const log = createLog("停止服务");
    try {
        const result = await stopServiceImpl({ log });
        return { ...result, logs: result.logs ?? log.snapshot(), elapsedMs: log.elapsed() };
    }
    catch (error) {
        const text = `停止失败：${message(error)}`;
        log.finish(false, text);
        return { success: false, message: text, logs: log.snapshot(), elapsedMs: log.elapsed() };
    }
}

export async function restart_service(): Promise<Record<string, unknown>> {
    const log = createLog("重启服务");
    try {
        log.step("第一阶段：停止");
        const stopped = await stopServiceImpl({ log });
        if (stopped.running) {
            log.finish(false, "停止阶段失败，已取消启动");
            return { ...stopped, success: false, logs: log.snapshot(), elapsedMs: log.elapsed() };
        }
        log.step("第二阶段：启动");
        const started = await startServiceImpl({ log, port: stopped.port });
        return { ...started, logs: log.snapshot(), elapsedMs: log.elapsed() };
    }
    catch (error) {
        const text = `重启失败：${message(error)}`;
        log.finish(false, text);
        return { success: false, message: text, logs: log.snapshot(), elapsedMs: log.elapsed() };
    }
}

export async function get_summary(): Promise<Record<string, unknown>> {
    try {
        const state = await serviceState();
        if (!state.running) {
            return { success: false, message: state.message, running: false, port: state.port };
        }
        const result = await fetchSummary();
        if (!result.ok)
            return { success: false, message: result.error };
        const summary = result.data ?? {};
        const rows = modelRows(summary);
        const channels = Array.from(new Set(rows.map((row) => row.channel)));
        return {
            success: true,
            running: true,
            port: state.port,
            url: state.url,
            consoleUrl: state.consoleUrl,
            product: summary.product,
            version: summary.version,
            dataDir: summary.dataDir,
            networkMode: summary.networkMode,
            settings: summary.settings,
            catalogSyncedAt: summary.catalogSyncedAt ?? 0,
            modelCount: rows.length,
            channelCount: channels.length,
            channels,
            routableCount: rows.filter((row) => row.routable).length,
        };
    }
    catch (error) {
        return { success: false, message: `读取概览失败：${message(error)}` };
    }
}

export async function list_models(params: { query?: string; limit?: number } = {}): Promise<Record<string, unknown>> {
    try {
        const state = await serviceState();
        if (!state.running) {
            return { success: false, message: state.message, models: [] };
        }
        const result = await fetchSummary();
        if (!result.ok)
            return { success: false, message: result.error, models: [] };
        const rows = modelRows(result.data);
        const limit = Number.isFinite(Number(params.limit)) && Number(params.limit) > 0 ? Number(params.limit) : 40;
        const filtered = filterModels(rows, params.query ?? "", limit);
        return {
            success: true,
            total: rows.length,
            matched: filtered.length,
            models: filtered,
        };
    }
    catch (error) {
        return { success: false, message: `读取模型清单失败：${message(error)}`, models: [] };
    }
}

export async function get_usage(): Promise<Record<string, unknown>> {
    try {
        const state = await serviceState();
        if (!state.running) {
            return { success: false, message: state.message };
        }
        const result = await fetchStats();
        if (!result.ok)
            return { success: false, message: result.error };
        const usage = normalizeUsage(result.data);
        return { success: true, ...usage };
    }
    catch (error) {
        return { success: false, message: `读取用量失败：${message(error)}` };
    }
}

export async function update_settings(params: Record<string, unknown> = {}): Promise<Record<string, unknown>> {
    try {
        const result = await updateSettings({
            enabled: typeof params.enabled === "boolean" ? params.enabled : undefined,
            standaloneProbe: typeof params.standaloneProbe === "boolean" ? params.standaloneProbe : undefined,
            probeIntervalMinutes: params.probeIntervalMinutes === undefined ? undefined : Number(params.probeIntervalMinutes),
            defaultMaxTokens: params.defaultMaxTokens === undefined ? undefined : Number(params.defaultMaxTokens),
        });
        if (!result.ok)
            return { success: false, message: result.error };
        return { success: true, message: "设置已保存", settings: result.data?.settings };
    }
    catch (error) {
        return { success: false, message: `保存设置失败：${message(error)}` };
    }
}

export async function get_api_key(params: { reveal?: boolean } = {}): Promise<Record<string, unknown>> {
    try {
        const result = await fetchKey();
        if (!result.ok)
            return { success: false, message: result.error };
        const reveal = params.reveal === true;
        return {
            success: true,
            key: reveal ? result.key : maskKey(result.key),
            masked: !reveal,
        };
    }
    catch (error) {
        return { success: false, message: `读取密钥失败：${message(error)}` };
    }
}

export async function copy_api_key(): Promise<Record<string, unknown>> {
    try {
        const result = await fetchKey();
        if (!result.ok || !result.key)
            return { success: false, message: result.error ?? "未找到 API Key" };
        const system = (typeof Tools !== "undefined" ? (Tools as any).System : undefined);
        if (!system?.setClipboardText)
            return { success: false, message: "宿主不支持写入剪贴板" };
        await system.setClipboardText(String(result.key));
        return { success: true, message: "API Key 已复制到剪贴板" };
    }
    catch (error) {
        return { success: false, message: `复制密钥失败：${message(error)}` };
    }
}

export async function rotate_api_key(): Promise<Record<string, unknown>> {
    try {
        const result = await rotateKey();
        if (!result.ok)
            return { success: false, message: result.error };
        return { success: true, message: "API Key 已轮换，请更新客户端配置", key: result.key };
    }
    catch (error) {
        return { success: false, message: `轮换失败：${message(error)}` };
    }
}

export async function refresh_models(params: { probe?: boolean } = {}): Promise<Record<string, unknown>> {
    const log = createLog("刷新模型清单");
    try {
        const probe = params.probe === true;
        const state = await serviceState();
        log.detail("服务状态", `${state.message} · :${state.port}`);
        if (!state.running) {
            log.finish(false, "服务未运行，请先启动");
            return { success: false, message: "服务未运行，请先启动", logs: log.snapshot(), elapsedMs: log.elapsed() };
        }
        const result = await refreshModels(probe, log);
        if (!result.ok) {
            log.finish(false, result.error ?? "刷新失败");
            return { success: false, message: result.error, logs: log.snapshot(), elapsedMs: log.elapsed() };
        }
        const rows = modelRows(result.data);
        const text = probe ? "已刷新并完成探测" : "已刷新模型清单";
        log.detail("结果", `${rows.length} 个模型`);
        log.finish(true, text);
        return {
            success: true,
            message: text,
            modelCount: rows.length,
            probed: probe,
            logs: log.snapshot(),
            elapsedMs: log.elapsed(),
        };
    }
    catch (error) {
        const text = `刷新失败：${message(error)}`;
        log.finish(false, text);
        return { success: false, message: text, logs: log.snapshot(), elapsedMs: log.elapsed() };
    }
}

export async function test_model(params: { model?: string } = {}): Promise<Record<string, unknown>> {
    const model = String(params.model ?? "").trim();
    if (!model)
        return { success: false, message: "缺少 model 参数" };
    try {
        const result = await testModel(model);
        if (!result.ok)
            return { success: false, message: result.error, model };
        return {
            success: true,
            model,
            latencyMs: result.data?.latencyMs ?? null,
            text: String(result.data?.text ?? "").slice(0, 400),
        };
    }
    catch (error) {
        return { success: false, message: `测试失败：${message(error)}`, model };
    }
}

export async function open_console(): Promise<Record<string, unknown>> {
    const log = createLog("打开网页管理台");
    try {
        log.step("确认服务状态");
        const state = await serviceState();
        log.detail("状态", `${state.message} · :${state.port}${state.running ? "" : "（未运行）"}`);
        if (!state.running) {
            log.finish(false, "服务未运行，请先启动");
            return { success: false, message: "服务未运行，请先启动", url: state.consoleUrl, logs: log.snapshot(), elapsedMs: log.elapsed() };
        }
        log.detail("地址", state.consoleUrl);
        const probeStart = Date.now();
        const probe = await probeHealth(state.port, 3000);
        log.http("GET", `${state.consoleUrl}health`, probe.ok ? 200 : 0, Date.now() - probeStart, probe.ok ? "页面可达" : probe.error);

        const system = typeof Tools !== "undefined" ? (Tools as any).System : undefined;
        if (!system?.intent) {
            log.finish(false, "宿主不支持打开外部浏览器");
            return {
                success: false,
                message: "宿主不支持打开外部浏览器",
                url: state.consoleUrl,
                logs: log.snapshot(),
                elapsedMs: log.elapsed(),
            };
        }
        log.detail("方式", "android.intent.action.VIEW");
        const intentStart = Date.now();
        await system.intent({ action: "android.intent.action.VIEW", uri: state.consoleUrl, type: "activity" });
        log.detail("Intent", `已发送（${Date.now() - intentStart}ms）`);
        log.finish(true, "已在浏览器打开");
        return {
            success: true,
            url: state.consoleUrl,
            message: "已在浏览器打开，使用 API Key 登录管理台",
            logs: log.snapshot(),
            elapsedMs: log.elapsed(),
        };
    }
    catch (error) {
        const text = `打开失败：${message(error)}`;
        log.finish(false, text);
        return { success: false, message: text, logs: log.snapshot(), elapsedMs: log.elapsed() };
    }
}