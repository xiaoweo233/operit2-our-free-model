/** 包内共享数据结构。字段全部按“宿主返回可能是任意 JSON”做保守声明。 */

/** 一次标准操作的结果骨架。 */
export interface SimpleResult {
    success: boolean;
    message?: string;
    logs?: string[];
    elapsedMs?: number;
}

/** settings.json 里本包关心的字段。 */
export interface GatewaySettings {
    standalonePort?: number;
    forwardKey?: string;
    enabled?: boolean;
    standaloneProbe?: boolean;
    probeIntervalMinutes?: number;
    defaultMaxTokens?: number;
    catalogSyncedAt?: number;
    networkMode?: string;
    [key: string]: unknown;
}

/** 归一化后的模型行。 */
export interface ModelRow {
    id: string;
    name: string;
    channel: string;
    contextWindow: number | null;
    maxOutput: number | null;
    vision: boolean;
    reasoning: boolean;
    routable: boolean;
    availability: string;
}

/** 归一化后的用量概览。 */
export interface UsageSummary {
    turns: number;
    requests: number;
    input: number;
    output: number;
    calls: number;
    failed: number;
    days: Array<{ day: string; total: number }>;
    top: Array<{
        name: string;
        model: string;
        input: number;
        output: number;
        calls: number;
        turns: number;
        tps: number | null;
    }>;
}

/** 运行状态快照（serviceState 的返回）。 */
export interface ServiceState {
    success: boolean;
    running: boolean;
    starting: boolean;
    foreign: boolean;
    message: string;
    port: number;
    url: string;
    consoleUrl: string;
    version?: string;
    product?: string;
    nodeReady: boolean;
    nodeVersion?: string;
    nodePath?: string;
    appReady: boolean;
    pid?: string;
    dataDir: string;
    appDir: string;
    logPath: string;
    logTail?: string;
}