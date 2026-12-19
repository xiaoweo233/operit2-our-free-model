/** 展示层格式化工具，UI 与工具结果共用。 */

export function fmtNumber(value: unknown): string {
    const n = Number(value ?? 0);
    if (!Number.isFinite(n))
        return "0";
    if (Math.abs(n) >= 1000000000)
        return `${(n / 1000000000).toFixed(1)}B`;
    if (Math.abs(n) >= 1000000)
        return `${(n / 1000000).toFixed(1)}M`;
    if (Math.abs(n) >= 10000)
        return `${(n / 1000).toFixed(1)}K`;
    return String(Math.round(n));
}

export function fmtContext(value: unknown): string {
    const n = Number(value ?? 0);
    if (!Number.isFinite(n) || n <= 0)
        return "—";
    if (n >= 1000)
        return `${Math.round(n / 1000)}K`;
    return String(n);
}

export function fmtTime(ms: unknown): string {
    const value = Number(ms ?? 0);
    if (!Number.isFinite(value) || value <= 0)
        return "—";
    const diff = Date.now() - value;
    if (diff < 60000)
        return "刚刚";
    if (diff < 3600000)
        return `${Math.floor(diff / 60000)} 分钟前`;
    if (diff < 86400000)
        return `${Math.floor(diff / 3600000)} 小时前`;
    return `${Math.floor(diff / 86400000)} 天前`;
}

export function maskKey(key: unknown): string {
    const value = String(key ?? "");
    if (value.length <= 8)
        return value ? "••••" : "—";
    return `${value.slice(0, 4)}••••${value.slice(-4)}`;
}

export function oneLine(text: unknown, max: number = 60): string {
    const value = String(text ?? "").replace(/\s+/g, " ").trim();
    return value.length > max ? `${value.slice(0, max - 1)}…` : value;
}

export function language(): "zh" | "en" {
    try {
        const value = String(typeof getLang === "function" ? getLang() : "").toLowerCase();
        return value.startsWith("en") ? "en" : "zh";
    }
    catch {
        return "zh";
    }
}