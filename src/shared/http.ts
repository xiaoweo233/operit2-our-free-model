/** 宿主 HTTP 能力封装：统一状态码、响应体与 JSON 解析。 */

function host(): any {
    try {
        return typeof Tools !== "undefined" ? Tools : (globalThis as any).Tools;
    }
    catch {
        return undefined;
    }
}

export interface HttpOptions {
    url: string;
    method?: string;
    headers?: Record<string, string>;
    body?: string;
    timeoutMs?: number;
}

export interface HttpResult {
    ok: boolean;
    status: number;
    text: string;
    json: any;
    /** 响应头（键统一小写）；宿主未返回时为空对象。 */
    headers: Record<string, string>;
    error?: string;
}

/** 宿主不同版本对响应头的命名不一致，统一整理成小写键的单层对象。 */
function headersOf(resp: any): Record<string, string> {
    const candidates = [resp?.headers, resp?.responseHeaders, resp?.response?.headers];
    const out: Record<string, string> = {};
    for (const source of candidates) {
        if (!source || typeof source !== "object")
            continue;
        try {
            for (const [key, value] of Object.entries(source)) {
                const name = key.toLowerCase();
                const text = Array.isArray(value) ? value.join(", ") : String(value ?? "");
                if (text)
                    out[name] = out[name] ? `${out[name]}, ${text}` : text;
            }
        }
        catch {
            /* 忽略不可枚举的桥接对象 */
        }
    }
    return out;
}

function emptyResult(error: string): HttpResult {
    return { ok: false, status: 0, text: "", json: null, headers: {}, error };
}

function statusOf(resp: any): number {
    const candidates = [resp?.statusCode, resp?.status, resp?.code];
    for (const candidate of candidates) {
        const value = Number(candidate);
        if (Number.isFinite(value) && value > 0)
            return value;
    }
    return 0;
}

/**
 * 宿主不同版本对响应体的字段命名不一致（body / data / text / content），
 * 这里统一取第一个能用的，并把对象序列化回字符串。
 */
function textOf(resp: any): string {
    if (resp === null || resp === undefined)
        return "";
    if (typeof resp === "string")
        return resp;
    const candidates = [resp.body, resp.data, resp.text, resp.content, resp.responseText, resp.result];
    for (const candidate of candidates) {
        if (typeof candidate === "string")
            return candidate;
        if (candidate && typeof candidate === "object") {
            try {
                return JSON.stringify(candidate);
            }
            catch {
                /* 忽略无法序列化的桥接对象 */
            }
        }
    }
    if (resp.success === false && typeof resp.error === "string")
        return "";
    return "";
}

function parseJson(text: string): any {
    const trimmed = text.trim();
    if (!trimmed)
        return null;
    try {
        return JSON.parse(trimmed);
    }
    catch {
        return null;
    }
}

/**
 * 统一 HTTP 入口。优先 Tools.Net.http（支持请求头），
 * 老宿主只有 httpGet/httpPost 时降级（管理接口需要 Bearer，降级会 401，属预期）。
 */
export async function httpRequest(options: HttpOptions): Promise<HttpResult> {
    const net = host()?.Net;
    const method = options.method ?? "GET";
    const timeout = options.timeoutMs ?? 15000;
    if (!net) {
        return emptyResult("宿主未提供 Tools.Net");
    }
    try {
        let resp: any;
        if (typeof net.http === "function") {
            // 注意：宿主的 http 桥不接受 undefined 值（会报 "Tool request contains a non-JSON value"），
            // 所以 headers / body 只有在真正有值时才写进请求对象。
            const full: any = {
                url: options.url,
                method,
                connect_timeout: 4000,
                read_timeout: timeout,
                follow_redirects: true,
                responseType: "text",
                validateStatus: false,
            };
            if (options.headers !== undefined)
                full.headers = options.headers;
            if (options.body !== undefined)
                full.body = options.body;
            try {
                resp = await net.http(full);
            }
            catch {
                // 个别宿主版本不认识扩展参数，退回最小参数集再试一次。
                const minimal: any = { url: options.url, method };
                if (options.headers !== undefined)
                    minimal.headers = options.headers;
                if (options.body !== undefined)
                    minimal.body = options.body;
                resp = await net.http(minimal);
            }
        }
        else if (method === "GET" && typeof net.httpGet === "function") {
            resp = await net.httpGet(options.url);
        }
        else if (typeof net.httpPost === "function") {
            resp = await net.httpPost(options.url, options.body ?? "");
        }
        else {
            return emptyResult("宿主 Net 缺少可用方法");
        }
        const status = statusOf(resp);
        const text = textOf(resp);
        const json = parseJson(text);
        const headers = headersOf(resp);
        if (status === 0) {
            const message = resp?.error ?? resp?.message ?? "网络请求未返回状态码";
            return { ok: false, status: 0, text, json, headers, error: String(message) };
        }
        return { ok: status >= 200 && status < 400, status, text, json, headers, error: undefined };
    }
    catch (error) {
        return emptyResult(error instanceof Error ? error.message : String(error));
    }
}