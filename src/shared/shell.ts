/** Linux 终端执行与文本工具。 */

import { TERMINAL_SESSION } from "./constants.js";

/** 一次终端执行的结果。 */
export interface ShellResult {
    ok: boolean;
    exitCode: number;
    timedOut: boolean;
    output: string;
}

function host(): any {
    try {
        return typeof Tools !== "undefined" ? Tools : (globalThis as any).Tools;
    }
    catch {
        return undefined;
    }
}

/** POSIX 单引号安全转义。 */
export function q(value: string): string {
    return `'${String(value).replace(/'/g, `'"'"'`)}'`;
}

/** 整段脚本包进 bash -lc，保证登录环境（PATH/HOME）可用。 */
export function bash(script: string): string {
    return `bash -lc ${q(script)}`;
}

/**
 * 在 Operit Linux 终端里执行脚本。
 * 每次都 create 会话：宿主允许同名会话复用，失败时也能拿到明确错误。
 */
export async function run(script: string, timeoutMs: number = 30000): Promise<ShellResult> {
    const system = host()?.System?.terminal;
    if (!system) {
        return { ok: false, exitCode: -1, timedOut: false, output: "宿主未提供 Tools.System.terminal" };
    }
    try {
        const session = await system.create(TERMINAL_SESSION);
        const sessionId = String(session?.sessionId ?? "").trim();
        if (!sessionId) {
            return { ok: false, exitCode: -1, timedOut: false, output: "无法创建终端会话" };
        }
        const result = await system.exec(sessionId, bash(script), timeoutMs);
        const output = String(result?.output ?? result?.stdout ?? "");
        const exitCode = Number(result?.exitCode ?? (result?.success === false ? -1 : 0));
        const timedOut = result?.timedOut === true;
        return { ok: exitCode === 0 && !timedOut, exitCode, timedOut, output };
    }
    catch (error) {
        return {
            ok: false,
            exitCode: -1,
            timedOut: false,
            output: error instanceof Error ? error.message : String(error),
        };
    }
}

/** 从 "KEY=value" 形式的输出里取一个值。 */
export function readFlag(output: string, key: string): string | undefined {
    const match = new RegExp(`^${key}=(.*)$`, "m").exec(String(output ?? ""));
    if (!match)
        return undefined;
    const value = match[1].trim();
    return value === "" ? undefined : value;
}

/** 只保留尾部 N 行，避免把整份日志塞进 UI / 工具结果。 */
export function tailLines(text: string, lines: number = 30): string {
    const all = String(text ?? "").replace(/\r/g, "").split("\n");
    return all.slice(Math.max(0, all.length - lines)).join("\n").trim();
}