# 匿名使用统计与运营看板（P1）

## 原则

- 先写入当前浏览器的 IndexedDB（数据库 `fingerprint-studio`，仓库 `events`），同时把同样的匿名事件白名单字段上报到线上运营看板；看板不保存任何作品或个人信息。
- 只记录动作名、时间、匿名会话 ID 和少量枚举字段；不记录画面像素、文件名、提示词内容、账号或设备指纹。
- 默认开启；设置 →「允许匿名使用计数」可关闭，关闭后不再写入新事件，历史记录仍可查看/清除。
- 设置 →「清除使用记录」只清空 `events`，不会删除作品档案、画作或无障碍/手势偏好。
- 每次最多保留 5000 条事件，超出时按 `ts` 淘汰最旧记录。
- 所有写入失败都被静默吞掉，不能阻塞绘画、AI 或生成流程。

## 事件表

| 事件 | 触发位置 | 可选字段 |
| --- | --- | --- |
| `enter` | 欢迎页挂载 | `source: direct` |
| `grant_camera` | 摄像头启动 | `result: allow/deny/unsupported` |
| `first_stroke` | 本次会话第一次落笔 | `mode: hand/touch/mouse` |
| `ai_prompt` | AI 分析成功返回 | `degraded: boolean` |
| `style_pick` | 结果页点推荐风格芯片 | `index: 1/2/3` |
| `generate_ok` | 生成接口返回非 fallback | `duration: fast/medium/slow` |
| `generate_fail` | 生成失败/超时/网络/fallback | `duration`, `reason` |
| `save_card` | 故事卡成功写入档案 | `first: boolean` |
| `share` | 打开分享卡面板 | `tier: image` |

## 统一口径

- **匿名会话**：同一标签页的 `sessionStorage` 会话；关闭标签页即失效，不做跨会话识别。一个会话可出现多条事件。
- **进入会话数**：出现过 `enter` 的去重 `sessionId` 数。
- **落笔转化率** = 出现过 `first_stroke` 的去重会话数 / 出现过 `enter` 的去重会话数。
- **AI 回应触发率** = 出现过 `ai_prompt` 的去重会话数 / 出现过 `first_stroke` 的去重会话数。
- **生成成功率** = `generate_ok` 条数 / (`generate_ok` + `generate_fail`)。`fallback` 占位图记入失败，避免美化指标。
- **作品保存** = `save_card` 事件数（每次成功存入本机档案一次）。
- **分享** = `share` 事件数（按打开分享面板计一次，不重复统计下载/复制）。
- **生成耗时分桶**：`fast < 5s`、`medium 5–15s`、`slow > 15s`。
- 近 14 个自然日按本地时区切日；无分母时比率显示 `—`，不按 0% 处理。

## 线上运营看板

页面：`/ops`（不放入主导航，`noindex`，访问需要 `OPS_TOKEN`）。

- 客户端 `trackEvent` 在本地写入后异步 `POST /api/analytics/collect`；上报失败静默忽略，不阻塞主流程。
- 服务端只接受白名单事件名与字段，写入 KV（优先 `OPS_KV`，未配置时复用 `CLASSROOM_KV`），键前缀 `ops:evt:`，保留 30 天；本地无 KV 时退回进程内存仅供预览。
- `GET /api/analytics/summary` 需要请求头 `x-ops-token`；服务端用同一套 `summarizeAnalytics` 汇总并返回 totals/daily。
- Cloudflare Pages 需要在 Production 与 Preview 都配置环境变量 `OPS_TOKEN`；未配置时 `/ops` 会明确提示 503，而不是暴露看板。
- `/ops` 页面提供访问口令输入、6 个指标卡、14 天 SVG 趋势、五句话术、每日明细、JSON 导出和退出登录（口令只放 sessionStorage）。

## 隐藏看板（本机页）

页面：`/stats`（不放入主导航，`noindex`），只展示本机 IndexedDB 中的记录。

- 6 个指标卡：匿名会话、落笔转化率、AI 回应触发率、生成成功率、作品保存、分享卡。
- 14 天 SVG 折线图：会话、首次落笔、AI 回应、保存。
- 5 句可直接用于汇报的“指标 + 解释 + 改进动作”。
- 每日明细表、指标口径说明、JSON 导出。
- 导出结构稳定为：

```json
{
  "schemaVersion": 1,
  "exportedAt": "ISO 时间",
  "rangeDays": 14,
  "from": "YYYY-MM-DD",
  "to": "YYYY-MM-DD",
  "definitions": {},
  "totals": {},
  "daily": []
}
```

## 测试记录

- 清空站点数据后：`enter` 写入；第一次落笔写入 `first_stroke`（`mode=hand`）；AI 分析写入 `ai_prompt`；生成写入 `generate_ok` 且 `duration=fast`；点击第二个推荐风格写入 `style_pick(index=2)` 与第二次 `generate_ok`；打开分享写入 `share(tier=image)`；存入档案写入 `save_card(first=true)`。
- 设置关闭统计后：`anonymousStats=false`，后续页面进入不再新增事件（5→5）；重新开启后可正常写入。
- 「清除使用记录」后：`events` 数量为 0；作品档案和设置保留。
- `/stats`：6 个指标卡、14 天折线图、5 句话术、指标口径、导出按钮均存在；导出提示包含 14 天日期范围；无控制台异常。

## 已知边界

- `/stats` 的本机记录只在当前浏览器生效，换浏览器/设备不继承；线上 `/ops` 汇总所有上报事件，但仍不做跨会话/跨设备身份归因。
- 事件上报是异步且不阻塞主流程，极端刷新瞬间可能丢失最后一条；线上 KV 按事件逐条保存，当前免费额度下适合小规模试用。
- 线上 `/ops` 的 14 天按服务端（UTC）自然日切分，与本机 `/stats` 的本地时区可能相差一天边界；后续可在聚合时统一换算到北京时间。
- 画布端没有把 AI 降级详情拆成独立原因；当前只看 `degraded` 是否为真。
