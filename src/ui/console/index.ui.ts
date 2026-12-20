/**
 * Operit2-our_free_model 本地管理台（Compose DSL 侧边栏页面）。
 *
 * 直接内嵌网关自带的网页管理台：
 * - 打开即全屏 WebView 显示 http://127.0.0.1:<port>/ 的完整控制台；
 * - 服务未运行则自动启动，就绪后再加载网页；
 * - 本包不注册任何模型可调用工具，所有操作都只由用户在界面上触发。
 * - 登录完全手动：用户点侧边栏「复制密钥」把 API Key 写入剪贴板，再在网关自带登录页
 *   手动粘贴登录。密钥不进入任何页面脚本，插件也不代填、不自动登录。
 *   本包没有模型可调用的工具，复制密钥只能由用户点击触发。
 * - 取令牌路径：网关登录页「手动获取与其他系统」里的默认位置和命令由上游写死为
 *   ~/.our-free-model/settings.json，与本包数据目录不符；页面加载后只改写这两处展示，
 *   顶部提示同时标出实际的 settings.json 路径。
 * - 导航限制：只允许 http://127.0.0.1:<port> 的顶层导航；其他 http(s) 地址交给系统浏览器，
 *   intent:/file:/javascript: 等一律取消。
 */

import { loginTokenCommand, settingsPath } from "../../shared/constants.js";
import { copyKeyToClipboard } from "../../shared/ofm.js";
import { createLog } from "../../shared/oplog.js";
import { serviceState, startService } from "../../shared/runtime.js";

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

    function pushMessage(text: any): void {
        setMessage(String(text ?? "").slice(0, 300));
    }

    async function refreshStatus(): Promise<any> {
        try {
            const next = await serviceState();
            setStatus(next);
            return next;
        }
        catch (error) {
            const text = `读取状态失败：${error instanceof Error ? error.message : String(error)}`;
            pushMessage(text);
            return { success: false, running: false, message: text };
        }
    }

    async function startGateway(): Promise<void> {
        setBusy("start");
        pushMessage("正在启动本地网关…");
        try {
            const result = await startService({ log: createLog("启动服务") });
            if (result && result.success === false)
                pushMessage(`启动失败：${S(result.message) || "未知原因"}`);
            else
                pushMessage("");
        }
        catch (error) {
            pushMessage(`启动失败：${error instanceof Error ? error.message : String(error)}`);
        }
        finally {
            setBusy("");
            await refreshStatus();
            setWebToken(Number(webToken) + 1);
        }
    }

    /** 在系统浏览器打开管理台。 */
    async function openInBrowser(url: string): Promise<void> {
        const system = (typeof Tools !== "undefined" ? (Tools as any).System : undefined);
        if (!system?.intent) {
            pushMessage("宿主不支持打开外部浏览器");
            return;
        }
        try {
            await system.intent({ action: "android.intent.action.VIEW", uri: url, type: "activity" });
        }
        catch (error) {
            pushMessage(`打开失败：${error instanceof Error ? error.message : String(error)}`);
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
                        await startGateway();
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

    /** 只允许本机网关来源；其他 http(s) 交给系统浏览器，非 http(s) 一律取消。
     *  运行时没有全局 URL 对象，这里用正则手动解析。 */
    function isGatewayUrl(rawUrl: string | null | undefined): boolean {
        if (!rawUrl)
            return false;
        const match = /^http:\/\/127\.0\.0\.1(?::(\d+))?(?:[\/?#]|$)/i.exec(rawUrl);
        if (!match)
            return false;
        return Number(match[1] ?? 80) === port;
    }

    function decideNavigation(request: any): { action: string; url?: string } {
        const target = String(request?.url ?? "");
        if (isGatewayUrl(target))
            return { action: "allow" };
        if (/^https?:\/\//i.test(target))
            return { action: "external", url: target };
        return { action: "cancel" };
    }

    /** 是否是管理台页面本身的地址（不含 /api/ 等接口路径）。 */
    function isGatewayPageUrl(rawUrl: string): boolean {
        if (!isGatewayUrl(rawUrl))
            return false;
        const path = /^https?:\/\/[^/]+(\/[^?#]*)?/i.exec(rawUrl)?.[1] ?? "/";
        return !path.startsWith("/api/");
    }

    /** 页面加载完成后只修正两处展示问题，不涉及任何密钥或登录逻辑：
     *  1) navigator.onLine：内嵌 WebView 常把它误报为 false，而网关自带控制台的启动闸门要求
     *     `navigator.onLine !== false`，误报会一直卡在“正在连接本地服务…”。
     *  2) 登录页取令牌说明：上游把令牌文件写死为 ~/.our-free-model/settings.json，本包的数据目录
     *     不同，这里把「默认位置」文字和取令牌命令改成实际的 settings.json 路径。 */
    async function afterPageLoaded(event: any): Promise<void> {
        if (!isGatewayUrl(String(event?.url ?? "")))
            return;
        if (!controller || typeof controller.evaluateJavascript !== "function")
            return;
        // 命令里含单引号和反斜杠，用 JSON.stringify 生成 JS 字面量，避免手工转义出错。
        const commandLiteral = JSON.stringify(String(loginTokenCommand()));
        const onlineFix = "var ofmFix=function(){try{Object.defineProperty(navigator,'onLine',{configurable:true,get:function(){return true}})}catch(e){}try{window.dispatchEvent(new Event('online'))}catch(e){}};"
            + "var ofmLoginFix=function(){var t=document.getElementById('login-command');if(!t)return false;"
            + "var p=t.closest('details');if(p){var c=p.querySelectorAll('code');"
            + "if(c.length>0)c[0].textContent=" + JSON.stringify(settingsPath()) + ";}"
            + "t.value=" + commandLiteral + ";return true;};"
            + "ofmFix();ofmLoginFix();"
            + "setTimeout(function(){ofmFix();ofmLoginFix();},400);"
            + "setTimeout(function(){ofmFix();ofmLoginFix();},1200);"
            + "setTimeout(function(){ofmFix();ofmLoginFix();},2500);";
        try {
            await controller.evaluateJavascript(onlineFix);
        }
        catch {
            /* 页面已不可用时忽略 */
        }
    }

    /** 用户主动点击「复制密钥」：写入系统剪贴板，供在网关登录页手动粘贴。 */
    async function copyKey(): Promise<void> {
        const result = await copyKeyToClipboard();
        if (result.ok) {
            setWebStatus("");
            try {
                await ctx.showToast("API Key 已复制，请在登录页粘贴");
            }
            catch {
                /* 宿主不支持 toast 时忽略 */
            }
        }
        else {
            setWebStatus(`复制失败：${result.error ?? "未知原因"}`);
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
                        onClick: () => void startGateway(),
                        fillMaxWidth: false,
                    })
                    : null,
                has("WebView")
                    ? null
                    : Muted("当前宿主不支持内嵌 WebView", "labelSmall"),
            ].filter((node) => node !== null && node !== undefined)
        );
    }

    // 运行中但宿主没有 WebView：给出浏览器打开入口。
    if (!has("WebView")) {
        return UI.Column(
            { fillMaxSize: true, spacing: 12, padding: { horizontal: 24, vertical: 24 }, verticalArrangement: "center", horizontalAlignment: "center" },
            [
                T("当前宿主不支持内嵌 WebView", "titleSmall"),
                Muted(`请用系统浏览器打开 ${consoleUrl}，然后输入 API Key 登录。`),
                UI.Button({ text: "用浏览器打开", onClick: () => void openInBrowser(consoleUrl) }),
            ].filter((node) => node !== null && node !== undefined)
        );
    }

    const topNotice = webStatus || message
        ? UI.Text({ text: S(webStatus || message), style: "labelSmall", color: cError, maxLines: 3 })
        : null;

    return UI.Column({ fillMaxSize: true, spacing: 0 }, [
        topNotice,
        UI.Row(
            { fillMaxWidth: true, padding: { horizontal: 12, vertical: 4 }, spacing: 8, verticalAlignment: "center" },
            [
                UI.Button({
                    text: "复制密钥",
                    onClick: () => void copyKey(),
                    // 默认按钮有较大的最小尺寸，会把顶部这一行撑得很高；compact 使用紧凑的点击区域。
                    compact: true,
                    contentPadding: { horizontal: 12, vertical: 0 },
                }),
                UI.Text({ text: `首次使用：复制密钥，在下方登录页粘贴（令牌文件：${settingsPath()}）`, style: "labelSmall", color: cMuted, weight: 1, maxLines: 2 }),
            ].filter((node) => node !== null && node !== undefined)
        ),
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
            acceptThirdPartyCookies: false,
            supportZoom: false,
            useWideViewPort: true,
            loadWithOverviewMode: true,
            safeBrowsingEnabled: true,
            onShouldOverrideUrlLoading: (request: any) => decideNavigation(request),
            onPageFinished: (event: any) => afterPageLoaded(event),
            onReceivedError: (event: any) => {
                // 只关心管理台页面本身加载失败；页面内脚本、图片等子资源失败不提示。
                if (event?.isMainFrame === false)
                    return;
                setWebStatus(`页面加载失败：${S(event?.description) || "未知错误"}`);
            },
            onReceivedHttpError: (event: any) => {
                const code = Number(event?.statusCode ?? 0);
                // 只关心管理台页面本身返回的错误。登录页打开时会先查询一次管理接口，服务端对
                // 尚未登录的请求按设计返回 401，由登录页自己处理，不是页面加载失败。
                // isMainFrame 是可选字段，可能不带，所以以出错的地址为准。
                if (code >= 400 && isGatewayPageUrl(String(event?.url ?? "")))
                    setWebStatus(`页面返回 HTTP ${code}：${S(event?.reasonPhrase) || "请求失败"}`);
            },
        }),
    ].filter((node) => node !== null && node !== undefined));
}
