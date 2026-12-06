# 兼容性与支持范围

本插件仅面向 **Windows 桌面端 Antigravity（2.38.0+）**，通过标准 sidecar 与 `runtime` 本地 loopback 调试端口模式工作：

- **支持宿主**：Windows Desktop Antigravity `2.38.0+`（需以 `--remote-debugging-port=0 --remote-debugging-address=127.0.0.1` 启动，可通过 `python manage.py install --with-launcher` 与 `python manage.py launch` 自动配置，或在面板内启用 `autoRelaunchDebug`）。
- **无侵入原则**：不修改宿主 `resources\app.asar`，不依赖第三方 Python / npm 运行时包，卸载时自动撤回受管快捷方式参数与调试启动器。
- **界面语言**：统一提供简体中文（`zh-CN`）界面。
- **环境要求**：Windows 10 / 11，Python 3.10+（仅用于 `manage.py` 生命周期命令与打包），后台采集与渲染桥接使用宿主内置 Node.js。
