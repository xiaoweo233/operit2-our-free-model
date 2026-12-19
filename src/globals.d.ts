/**
 * 宿主注入的全局对象声明。
 *
 * 这里刻意保持宽松（any）：Operit 各版本的桥接接口仍在演进，
 * 具体返回结构在调用处做运行时防御，比在类型层写死更稳。
 */

declare const Tools: any;
declare const ToolPkg: any;

declare function getLang(): string;

// QuickJS 运行时提供的定时器（不在 lib.es2021 里）
declare function setTimeout(handler: (...args: any[]) => void, timeout?: number, ...args: any[]): any;
declare function clearTimeout(handle?: any): void;
declare function setInterval(handler: (...args: any[]) => void, timeout?: number, ...args: any[]): any;
declare function clearInterval(handle?: any): void;