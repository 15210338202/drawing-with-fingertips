# 共情解读提示词版本记录

`/api/analyze-sketch` 的“看图 → 说画”两段式链路里，第二阶段（DeepSeek）的提示词由
`frontend/utils/insight.ts` 的 `buildInsightPrompt()` 生成，版本通过环境变量
`INSIGHT_PROMPT_VERSION` 切换，默认 `v2`。

| 版本 | 变化 | 风格候选 | 本地重排 |
| --- | --- | --- | --- |
| v1 | 原提示词：一次让模型给 3 条风格建议 | 3 条 | 不重排，仅做合法性校验/极简降权 |
| v2 | 多候选版本：模型给 6 条，前端做一次确定性重排后展示 Top 3 | 6 条 | `rerankStyleSuggestions()` 按视觉关键词小幅加权 |

## 为什么版本化

- 同一批草图对比 v1/v2 时，只需切换 `INSIGHT_PROMPT_VERSION`，不用改代码。
- 响应体的 `data.promptVersion` 会带回实际使用的版本，便于记录实验；
- 线上回滚只需把环境变量改回 `v1` 并重新部署。

## 固定对比流程

1. 准备同一批至少 20 张草图（包含简笔、几何、叙事、空白边缘等类型）。
2. 每种版本各跑一次，记录：
   - 返回 JSON 是否合法（`degrade` 是否为 `none`）
   - Top-1 风格是否符合画面（人工 1–5 分）
   - 三条风格的重复/无效数量
   - `costMs` 与失败原因
3. 对比结果追加到 `docs/experiments.md`，不要只保留主观印象。

> 注意：目前只对“看图/解读”链路做版本化；`/api/generate` 的图片生成提示词由风格库的
> `styleModifiers` 决定，不在本开关范围内。
