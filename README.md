# AGY Context Dashboard (Antigravity Dashboard)

面向 **Windows Antigravity 桌面端（2.38.0+）** 的纯运行时监控插件，采用无侵入 `runtime` 调试端口模式（不修改宿主 `app.asar`），在主对话及子代理输入框旁内嵌四合一状态条，并提供原生侧边栏四视图面板。

## 核心能力（四卡概览）

- **速度（Speed）**：展示最新解码速率、会话解码均值、端到端（E2E）速率、首字延迟（P50 / 最新）与解码峰值。
- **Token · 缓存（Cache）**：展示缓存命中率、缓存读取 / 未缓存输入 / 输出量、当前代理与子代理增量汇总，支持点击查看明细。
- **额度（Quota）**：按模型自动匹配分组（`Gemini`、`Gemini (Argon)`、`Claude`），展示 `5h` 与 `周额度` 剩余比例、重置倒计时、线性耗尽预测及只读多账号快照。
- **上下文（Context）**：展示上下文窗口占用、压缩次数、步级构成拆解（系统/对话/工具/规则与技能/MCP 等）、配置预算下钻与请求趋势折线；支持非模态设置面板（明暗切换、指标配色/排序/显隐、底栏模式与位置、额度抓取开关）。

## 安装与生命周期管理

> [!IMPORTANT]
> 源码或解压目录必须放置在 `%USERPROFILE%\.gemini\config\plugins\` **之外**的独立目录中。

要求 **Windows** + **Python 3.10+**（无第三方 pip / npm 依赖，运行时使用 Antigravity 自带 Node.js）。

```powershell
# 安装插件并创建调试启动器（推荐）
python manage.py install --with-launcher

# 通过调试启动器拉起 / 重启 Antigravity 桌面端
python manage.py launch
python manage.py launch --relaunch

# 查看运行状态与调试端口诊断
python manage.py status

# 启用 / 停用 / 卸载（uninstall 会同时清理受管快捷方式参数与启动器）
python manage.py enable
python manage.py disable
python manage.py uninstall
```

## 运行测试

```powershell
# Python 生命周期与启动配置单测
python -m unittest discover -s tests -v

# 面板与后台 Node 单测
npm test
```

## 配置与数据目录

| 内容 | 路径 |
| --- | --- |
| 插件运行时目录 | `%USERPROFILE%\.gemini\config\plugins\antigravity-pulse` |
| 插件开关与运行设置 | `%LOCALAPPDATA%\AntigravityPulse\settings.json` |
| 用户偏好与底栏配置 | `%LOCALAPPDATA%\AntigravityPulse\preferences.json` |
| 调试启动脚本（可选） | `%LOCALAPPDATA%\AntigravityPulse\Launch Antigravity (Debug).cmd` |
| 会话统计与配额快照缓存 | `%USERPROFILE%\.gemini\antigravity\sidecar_data\antigravity-pulse\panel\data` |
