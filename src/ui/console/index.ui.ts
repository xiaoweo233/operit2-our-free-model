/**
 * Operit2-our_free_model 本地管理台（Compose DSL 侧边栏页面）。
 *
 * 这个页面不再自绘概览/模型/用量等原生卡片，而是**直接内嵌网关自带的网页管理台**：
 * - 打开即全屏 WebView 显示 http://127.0.0.1:18900/ 的完整控制台；
 * - 服务未运行则自动启动，就绪后再加载网页；
 * - 页面加载完成后自动用 settings.json 里的 forwardKey 换取会话 Cookie，实现免登录。
 */

import { SUBPACKAGE_ID } from "../../shared/constants.js";

function tryParseJson(text: any): any {
    const trimmed = String(text ?? "").trim();
    if (!trimmed || (trimmed[0] !== "{" && trimmed[0] !== "["))
        return null;
    try {
        return JSON.parse(trimmed);
    }
    catch {
        return null;
    }
}

/** 宿主不同版本 callTool 返回结构不一致，统一剥壳成业务对象。 */
function unwrapToolResult(raw: any): any {
    if (raw === null || raw === undefined)
        return { success: false, message: "工具无返回值" };
    if (typeof raw === "string") {
        const parsed = tryParseJson(raw);
        return parsed && typeof parsed === "object" ? parsed : { success: false, message: raw };
    }
    if (typeof raw !== "object")
        return { success: false, message: String(raw) };
    if (Array.isArray(raw.content)) {
        const text = raw.content
            .map((part: any) => (part && typeof part.text === "string" ? part.text : ""))
            .join("")
            .trim();
        if (text) {
            const parsed = tryParseJson(text);
            if (parsed && typeof parsed === "object")
                return parsed;
        }
    }
    if ("data" in raw) {
        const data = raw.data;
        if (typeof data === "string") {
            const parsed = tryParseJson(data);
            if (parsed && typeof parsed === "object")
                return parsed;
        }
        if (data && typeof data === "object")
            return data;
    }
    return raw;
}

export default function Screen(ctx: any): any {
    const UI = ctx.UI;
    const S = (value: any) => String(value == null ? "" : value);
    const has = (name: string) => typeof UI[name] === "function";

    const [status, setStatus] = ctx.useState("ofm_status", null);
    const [busy, setBusy] = ctx.useState("ofm_busy", "");
    const [message, setMessage] = ctx.useState("ofm_message", "");
    const [webToken, setWebToken] = ctx.useState("ofm_web_token", 1);
    const [webStatus, setWebStatus] = ctx.useState("ofm_web_status", "");

    const cs = (ctx.MaterialTheme && ctx.MaterialTheme.colorScheme) || {};
    const cMuted = cs.onSurfaceVariant ?? "#6B7280";
    const cPrimary = cs.primary ?? "#2F6BFF";
    const cError = cs.error ?? "#B3261E";

    const T = (text: any, style: string = "bodyMedium", extra: any = {}) => UI.Text({ text: S(text), style, ...extra });
    const Muted = (text: any, style: string = "labelSmall", extra: any = {}) => UI.Text({ text: S(text), style, color: cMuted, ...extra });

    const controller = ctx.useMemo("ofm_web_controller", () => {
        try {
            return ctx.createWebViewController ? ctx.createWebViewController("ofm_web") : null;
        }
        catch {
            return null;
        }
    }, []);

    const loginGuard = ctx.useRef("ofm_web_login", { done: 0 });

    async function callTool(name: string, params: any = {}): Promise<any> {
        try {
            const raw = await ctx.callTool(`${SUBPACKAGE_ID}:${name}`, params);
            return unwrapToolResult(raw);
        }
        catch (error) {
            return { success: false, message: error instanceof Error ? error.message : String(error) };
        }
    }

    function pushMessage(text: any): void {
        setMessage(String(text ?? "").slice(0, 300));
    }

    async function refreshStatus(): Promise<any> {
        const next = await callTool("get_status");
        setStatus(next);
        return next;
    }

    async function startService(): Promise<void> {
        setBusy("start");
        pushMessage("正在启动本地网关…");
        try {
            const result = await callTool("start_service");
            if (result && result.success === false)
                pushMessage(`启动失败：${S(result.message) || "未知原因"}`);
            else
                pushMessage("");
        }
        finally {
            setBusy("");
            await refreshStatus();
            setWebToken(Number(webToken) + 1);
        }
    }

    // 首次进入：读取状态；未运行则自动启动。
    const boot = ctx.useRef("ofm_boot", { done: false });
    if (!boot.current.done) {
        boot.current.done = true;
        setTimeout(() => {
            void (async () => {
                const state = await refreshStatus();
                if (!(state && state.running)) {
                    if (state && state.starting) {
                        // 已在启动：轮询几次直到就绪
                        for (let i = 0; i < 15; i++) {
                            await new Promise((resolve) => setTimeout(resolve, 1500));
                            const next = await refreshStatus();
                            if (next && next.running)
                                break;
                        }
                    }
                    else {
                        await startService();
                    }
                }
            })();
        }, 80);
    }

    const statusData: any = status || {};
    const running = statusData.running === true;
    const starting = statusData.starting === true;
    const port = Number(statusData.port || 18900);
    const consoleUrl = S(statusData.consoleUrl || `http://127.0.0.1:${port}/`);

    /**
     * 页面加载完成后（每次导航都会触发）：
     * 1) 修正 navigator.onLine —— 内嵌 WebView 常把它误报为 false，而网关自带控制台的启动闸门
     *    是 `!document.hidden && navigator.onLine !== false`，误报就会一直卡在“正在连接本地服务…”。
     *    所以先覆盖 onLine=true，再补发一次 online 事件把已卡住的引导流程唤醒。
     * 2) 若尚未登录（summary 返回 401），用 forwardKey 换取会话 Cookie 并刷新一次完成自动登录。
     *    登录只在每次进入页面（webToken）尝试一次；刷新后的页面只做第 1 步。
     */
    const keyCache = ctx.useRef("ofm_web_key", { value: "" });
    async function autoLogin(): Promise<void> {
        if (!running)
            return;
        if (!controller || typeof controller.evaluateJavascript !== "function") {
            setWebStatus("宿主未提供 WebView 控制器，无法自动登录；可点下方“浏览器打开”手动登录。");
            return;
        }
        if (!keyCache.current.value) {
            const keyResult = await callTool("get_api_key", { reveal: true });
            if (keyResult && keyResult.success && keyResult.key)
                keyCache.current.value = String(keyResult.key);
        }
        const key = keyCache.current.value;
        const doLogin = loginGuard.current.done !== webToken && key !== "";

        const onlineFix = "var ofmFix=function(){try{Object.defineProperty(navigator,'onLine',{configurable:true,get:function(){return true}})}catch(e){}try{window.dispatchEvent(new Event('online'))}catch(e){}};"
            + "ofmFix();setTimeout(ofmFix,400);setTimeout(ofmFix,1200);setTimeout(ofmFix,2500);";
        const login = doLogin
            ? "try{var r=await fetch('/api/management/summary',{headers:{accept:'application/json'}});"
                + "if(r.status===401){var res=await fetch('/api/management/session',{method:'POST',"
                + "headers:{'content-type':'application/json'},body:JSON.stringify({key:" + JSON.stringify(key) + "})});"
                + "if(res.ok){location.reload();return;}}}catch(e){}"
            : "";
        const script = "(async()=>{" + onlineFix + login + "})()";

        if (doLogin)
            loginGuard.current.done = webToken;
        try {
            await controller.evaluateJavascript(script);
        }
        catch (error) {
            setWebStatus(`注入登录态失败：${error instanceof Error ? error.message : String(error)}`);
        }
    }

    // 未运行：显示启动中/启动失败 + 重试。
    if (!running) {
        return UI.Column(
            { fillMaxSize: true, spacing: 12, padding: { horizontal: 24, vertical: 24 }, verticalArrangement: "center", horizontalAlignment: "center" },
            [
                has("CircularProgressIndicator") && (starting || busy === "start")
                    ? UI.CircularProgressIndicator({ width: 42, height: 42, strokeWidth: 3 })
                    : T("our_free_model", "titleMedium"),
                T(starting || busy === "start" ? "本地网关启动中，请稍候…" : "本地网关未运行", "bodyMedium"),
                message ? Muted(message, "bodySmall", { maxLines: 4 }) : null,
                !starting && busy !== "start"
                    ? UI.Button({
                        text: "启动服务",
                        onClick: () => void startService(),
                        fillMaxWidth: false,
                    })
                    : null,
                has("WebView")
                    ? null
                    : Muted("当前宿主不支持内嵌 WebView", "labelSmall"),
            ].filter((node) => node !== null && node !== undefined)
        );
    }

    // 运行中：直接全屏显示网页管理台。
    if (!has("WebView")) {
        return UI.Column(
            { fillMaxSize: true, spacing: 12, padding: { horizontal: 24, vertical: 24 }, verticalArrangement: "center", horizontalAlignment: "center" },
            [
                T("当前宿主不支持内嵌 WebView", "titleSmall"),
                Muted(consoleUrl),
                UI.Button({ text: "用浏览器打开", onClick: () => void callTool("open_console") }),
            ]
        );
    }

    const topNotice = webStatus || message
        ? UI.Text({ text: S(webStatus || message), style: "labelSmall", color: cError, maxLines: 2 })
        : null;

    return UI.Column({ fillMaxSize: true, spacing: 0 }, [
        topNotice,
        UI.WebView({
            key: `ofm_web_${webToken}`,
            url: consoleUrl,
            controller: controller ?? undefined,
            fillMaxWidth: true,
            weight: 1,
            javaScriptEnabled: true,
            domStorageEnabled: true,
            allowFileAccess: false,
            allowContentAccess: false,
            supportZoom: false,
            useWideViewPort: true,
            loadWithOverviewMode: true,
            safeBrowsingEnabled: true,
            onPageFinished: () => {
                void autoLogin();
            },
        }),
    ].filter((node) => node !== null && node !== undefined));
}
