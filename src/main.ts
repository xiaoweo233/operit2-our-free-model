/**
 * ToolPkg 主入口：只做注册，不做任何耗时工作（宿主对这里限时 12 秒）。
 * 侧边栏入口挂在 main_sidebar_plugins，工具箱再挂一个同路由入口便于检索。
 */

import { NAV_ORDER, SIDEBAR_TITLE, UI_ROUTE } from "./shared/constants.js";
import ConsoleScreen from "./ui/console/index.ui.js";

declare const ToolPkg: any;

export function registerToolPkg(): boolean {
    ToolPkg.registerUiRoute({
        id: "our_free_model_console",
        route: UI_ROUTE,
        runtime: "compose_dsl",
        screen: ConsoleScreen,
        params: {},
        keepAlive: true,
        title: { zh: SIDEBAR_TITLE, en: "Operit2-our_free_model Console" },
    });

    ToolPkg.registerNavigationEntry({
        id: "our_free_model_sidebar",
        route: UI_ROUTE,
        surface: "main_sidebar_plugins",
        title: { zh: SIDEBAR_TITLE, en: "Operit2-our_free_model Console" },
        icon: "Dashboard",
        order: NAV_ORDER,
    });

    ToolPkg.registerNavigationEntry({
        id: "our_free_model_toolbox",
        route: UI_ROUTE,
        surface: "toolbox",
        title: { zh: "Operit2-our_free_model", en: "Operit2-our_free_model" },
        icon: "Dashboard",
        order: NAV_ORDER,
    });

    return true;
}