/**
 * 操作日志：把一次「启动 / 停止 / 重启 / 准备运行时 / 刷新清单 / 打开管理台」的
 * 每一步都记下来，随工具结果一起返回给 UI 展示。
 *
 * 设计目标：
 * - 单行可读：`+1.234s  ▶ 步骤 · 细节`，第一列是相对耗时，卡在哪一步一眼看得出来；
 * - 不污染业务逻辑：调用方拿到的是可选参数，不传就完全不记录；
 * - 有上限：日志会进 UI 与工具返回值，必须截断，否则宿主渲染会卡。
 */

const MAX_LINES = 240;
const MAX_LINE_CHARS = 400;
const MAX_DETAIL_CHARS = 600;

/** 操作日志句柄。 */
export interface OpLog {
    title: string;
    startedAt: number;
    lines: string[];
    line(text: string): void;
    step(label: string, detail?: string): void;
    detail(label: string, detail?: string): void;
    shell(command: string, exitCode: number, costMs: number, output: string): void;
    http(method: string, url: string, status: number, costMs: number, note?: string): void;
    finish(ok: boolean, message: string): void;
    elapsed(): number;
    snapshot(maxLines?: number): string[];
}

function clock(ms: number): string {
    const total = Math.max(0, Math.round(ms));
    const seconds = Math.floor(total / 1000);
    const millis = total % 1000;
    return `+${seconds}.${String(millis).padStart(3, "0")}s`;
}

function clip(text: unknown, limit: number): string {
    const value = String(text ?? "").replace(/\r/g, "").replace(/\s+/g, " ").trim();
    return value.length > limit ? `${value.slice(0, limit)}…` : value;
}

/** 把多行输出压成一行摘要，便于放进日志。 */
export function summarizeOutput(output: string, maxLines: number = 3): string {
    const lines = String(output ?? "")
        .replace(/\r/g, "")
        .split("\n")
        .map((line) => line.trim())
        .filter((line) => line !== "");
    if (lines.length === 0)
        return "";
    const head = lines.slice(-maxLines).join(" | ");
    return clip(head, MAX_DETAIL_CHARS);
}

export function createLog(title: string): OpLog {
    const startedAt = Date.now();
    const lines: string[] = [];

    function push(text: string): void {
        if (lines.length >= MAX_LINES) {
            if (lines.length === MAX_LINES)
                lines.push(`${clock(Date.now() - startedAt)}   …日志已截断`);
            return;
        }
        lines.push(`${clock(Date.now() - startedAt)} ${clip(text, MAX_LINE_CHARS)}`);
    }

    push(`▶ ${title}`);

    const log: OpLog = {
        title,
        startedAt,
        lines,
        line: (text: string) => push(`  ${text}`),
        step: (label: string, detail?: string) => push(`▶ ${label}${detail ? ` · ${detail}` : ""}`),
        detail: (label: string, detail?: string) => push(`  · ${label}${detail ? `：${detail}` : ""}`),
        shell: (command: string, exitCode: number, costMs: number, output: string) => {
            const summary = summarizeOutput(output);
            push(`  $ ${clip(command, 160)} → exit=${exitCode}，${costMs}ms` +
                (summary ? ` ｜ ${summary}` : ""));
        },
        http: (method: string, url: string, status: number, costMs: number, note?: string) => {
            push(`  ${method} ${clip(url, 180)} → ${status || "无响应"}，${costMs}ms${note ? ` ｜ ${note}` : ""}`);
        },
        finish: (ok: boolean, message: string) => push(`${ok ? "✅" : "❌"} ${message}（总耗时 ${log.elapsed()}ms）`),
        elapsed: () => Date.now() - startedAt,
        snapshot: (maxLines: number = MAX_LINES) => lines.slice(Math.max(0, lines.length - maxLines)),
    };
    return log;
}

/** 空实现：调用方不必到处写 `if (log)`。 */
export const nullLog: OpLog = {
    title: "",
    startedAt: 0,
    lines: [],
    line() { },
    step() { },
    detail() { },
    shell() { },
    http() { },
    finish() { },
    elapsed: () => 0,
    snapshot: () => [],
};