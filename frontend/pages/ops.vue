<script setup lang="ts">
import AppHeader from '~/components/AppHeader.vue'
import {
  ANALYTICS_DEFINITIONS,
  ANALYTICS_RANGE_DAYS,
  buildAnalyticsExport,
  formatMetricRate,
  summarizeAnalytics,
} from '~/utils/analytics'
import type { AnalyticsSummary } from '~/utils/analytics'

useHead({
  title: '线上运营看板 · 指尖绘迹',
  meta: [{ name: 'robots', content: 'noindex, nofollow' }],
})

const remoteSummary = ref<AnalyticsSummary | null>(null)
const token = ref('')
const authed = ref(false)
const loading = ref(true)
const error = ref('')
const downloadedAt = ref('')
const storage = ref('')
const eventCount = ref(0)

const summary = computed<AnalyticsSummary>(() => remoteSummary.value ?? summarizeAnalytics([], ANALYTICS_RANGE_DAYS))
const hasAnyEvent = computed(() => eventCount.value > 0)

const metricCards = computed(() => {
  const totals = summary.value.totals
  return [
    { label: '匿名会话', value: String(totals.sessions), hint: '按标签页会话去重' },
    { label: '落笔转化率', value: formatMetricRate(totals.firstStrokeRate), hint: '有落笔会话 / 有进入会话' },
    { label: 'AI 回应触发率', value: formatMetricRate(totals.aiPromptRate), hint: '有 AI 回应会话 / 有落笔会话' },
    { label: '生成成功率', value: formatMetricRate(totals.generateSuccessRate), hint: `${totals.generateOk} 成功 / ${totals.generateFail} 失败` },
    { label: '作品保存', value: String(totals.saves), hint: '存入本机档案的次数' },
    { label: '分享卡', value: String(totals.shares), hint: '保存或复制分享卡的次数' },
  ]
})

const reportLines = computed(() => {
  const totals = summary.value.totals
  return [
    `近 ${summary.value.rangeDays} 天共记录了 ${totals.sessions} 次匿名会话；样本还在积累，先继续开放真实使用，再判断是否需要扩大推广。`,
    `进入画室后，首次落笔转化率为 ${formatMetricRate(totals.firstStrokeRate)}；如果低于 60%，优先检查首屏引导和摄像头权限提示。`,
    `落笔后触发 AI 回应的比例为 ${formatMetricRate(totals.aiPromptRate)}；如果低于 50%，把停笔提示做得更显眼，并检查 AI 服务是否经常降级。`,
    `AI 生成成功率为 ${formatMetricRate(totals.generateSuccessRate)}（成功 ${totals.generateOk} 次、失败 ${totals.generateFail} 次）；如果低于 90%，先排查网络超时和 fallback 占位图。`,
    `共保存 ${totals.saves} 张作品、分享 ${totals.shares} 次；如果保存偏少，优先把“存入档案”入口放在结果页首屏。`,
  ]
})

const TREND_SERIES = [
  { key: 'sessions', label: '会话', color: '#4f6f5e' },
  { key: 'firstStrokes', label: '首次落笔', color: '#c9866a' },
  { key: 'aiPrompts', label: 'AI 回应', color: '#6f8ba3' },
  { key: 'saves', label: '保存', color: '#b39b58' },
] as const

const trend = computed(() => {
  const daily = summary.value.daily
  const max = Math.max(1, ...daily.flatMap(day => TREND_SERIES.map(series => day[series.key])))
  const left = 38
  const right = 14
  const top = 16
  const bottom = 30
  const width = 640
  const height = 220
  const plotWidth = width - left - right
  const plotHeight = height - top - bottom
  const x = (index: number) => left + (daily.length > 1 ? (index / (daily.length - 1)) * plotWidth : plotWidth / 2)
  const y = (value: number) => top + (1 - value / max) * plotHeight
  const series = TREND_SERIES.map(item => ({
    ...item,
    points: daily.map((day, index) => `${x(index)},${y(day[item.key])}`).join(' '),
    dots: daily.map((day, index) => ({ x: x(index), y: y(day[item.key]) })),
  }))
  const labels = daily
    .map((day, index) => ({ x: x(index), text: day.date.slice(5) }))
    .filter((_, index) => index % 2 === 0 || index === daily.length - 1)

  return {
    max,
    left,
    right,
    top,
    bottom,
    width,
    height,
    plotWidth,
    plotHeight,
    series,
    labels,
    grid: [0, 0.5, 1].map(ratio => ({
      y: top + ratio * plotHeight,
      value: Math.round(max * (1 - ratio)),
    })),
  }
})

onMounted(() => {
  const saved = window.sessionStorage.getItem('ops.token')
  if (saved) {
    token.value = saved
    void load()
  }
  else {
    loading.value = false
  }
})

async function load() {
  if (!token.value.trim()) {
    error.value = '请输入运营访问口令'
    loading.value = false
    return
  }
  loading.value = true
  error.value = ''
  try {
    const res = await $fetch<AnalyticsSummary & { storage: string, eventCount: number }>('/api/analytics/summary', {
      headers: { 'x-ops-token': token.value.trim() },
      timeout: 20000,
    })
    remoteSummary.value = res
    storage.value = res.storage
    eventCount.value = res.eventCount
    authed.value = true
    window.sessionStorage.setItem('ops.token', token.value.trim())
  }
  catch (err: any) {
    const status = err?.statusCode ?? err?.status
    if (status === 401) {
      error.value = '访问口令不正确'
      authed.value = false
    }
    else if (status === 503) {
      error.value = '运营看板还没有配置访问口令（Cloudflare 环境变量 OPS_TOKEN）'
      authed.value = false
    }
    else {
      error.value = '读取线上运营数据失败，请稍后重试'
      authed.value = false
    }
  }
  finally {
    loading.value = false
  }
}

function logout() {
  authed.value = false
  remoteSummary.value = null
  window.sessionStorage.removeItem('ops.token')
}

function exportJson() {
  const json = buildAnalyticsExport(summary.value)
  const blob = new Blob([json], { type: 'application/json;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = `指尖绘迹-线上运营-${summary.value.to}.json`
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
  downloadedAt.value = `已导出 ${summary.value.from} 至 ${summary.value.to} 的 JSON`
}
</script>

<template>
  <div class="min-h-screen bg-paper text-ink">
    <AppHeader />

    <main class="mx-auto max-w-5xl px-4 pb-16 pt-8 sm:px-6">
      <div v-if="!authed" class="mx-auto mt-16 max-w-md rounded-3xl border border-line bg-surface p-6 shadow-soft">
        <p class="text-[11px] font-semibold uppercase tracking-[0.24em] text-sage-strong">OPS DASHBOARD</p>
        <h1 class="mt-2 text-2xl font-semibold">线上运营看板</h1>
        <p class="mt-2 text-sm leading-6 text-muted">
          这里汇总匿名使用事件，不包含作品、提示词或账号。请输入运营访问口令进入。
        </p>
        <label class="mt-5 block text-xs font-medium text-muted" for="ops-token">访问口令</label>
        <input
          id="ops-token"
          v-model="token"
          type="password"
          autocomplete="off"
          class="mt-2 min-h-11 w-full rounded-xl border border-line bg-white px-3 text-sm outline-none focus:border-sage"
          placeholder="OPS_TOKEN"
          @keyup.enter="load"
        >
        <p v-if="error" class="mt-3 rounded-xl border border-danger/30 bg-danger/5 px-3 py-2 text-xs text-danger" role="alert">
          {{ error }}
        </p>
        <button
          class="mt-4 min-h-11 w-full rounded-full bg-sage px-4 text-sm font-medium text-white shadow-sm transition-colors hover:bg-sage-strong disabled:opacity-50"
          :disabled="loading"
          @click="load"
        >
          {{ loading ? '验证中…' : '进入看板' }}
        </button>
      </div>

      <template v-else>
        <div class="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p class="text-[11px] font-semibold uppercase tracking-[0.24em] text-sage-strong">OPS DASHBOARD</p>
            <h1 class="mt-2 text-2xl font-semibold sm:text-3xl">线上运营看板</h1>
            <p class="mt-2 max-w-2xl text-sm leading-6 text-muted">
              汇总线上匿名使用事件；只记录动作与时间，不记录画面、文件名、提示词或账号。
              <span class="ml-1 rounded-full bg-surface-2 px-2 py-0.5 text-[11px]">{{ storage === 'kv' ? 'KV 持久化' : '内存临时存储' }}</span>
            </p>
          </div>
          <div class="flex flex-wrap items-center gap-2">
            <button
              class="min-h-10 rounded-full border border-line bg-surface px-4 text-sm font-medium text-ink transition-colors hover:bg-surface-2 disabled:opacity-50"
              :disabled="loading"
              @click="load"
            >
              {{ loading ? '刷新中…' : '刷新' }}
            </button>
            <button
              class="min-h-10 rounded-full bg-sage px-4 text-sm font-medium text-white shadow-sm transition-colors hover:bg-sage-strong disabled:opacity-50"
              :disabled="loading"
              @click="exportJson"
            >
              导出 JSON
            </button>
            <button
              class="min-h-10 rounded-full border border-line bg-surface px-4 text-sm text-muted transition-colors hover:bg-surface-2"
              @click="logout"
            >
              退出
            </button>
          </div>
        </div>

        <p v-if="error" class="mt-6 rounded-2xl border border-danger/30 bg-danger/5 px-4 py-3 text-sm text-danger" role="alert">
          {{ error }}
        </p>

        <div v-if="loading" class="mt-10 text-sm text-muted">正在读取线上运营数据…</div>

        <template v-else>
          <section class="mt-6 rounded-3xl border border-line bg-surface p-5 sm:p-6">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <h2 class="text-sm font-semibold text-ink">最近 {{ summary.rangeDays }} 天概览</h2>
              <span class="text-xs text-muted">{{ summary.from }} 至 {{ summary.to }}</span>
            </div>
            <div class="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
              <div v-for="card in metricCards" :key="card.label" class="rounded-2xl border border-line/80 bg-surface-2/60 p-4">
                <p class="text-xs text-muted">{{ card.label }}</p>
                <p class="mt-1 text-2xl font-semibold tabular-nums text-ink">{{ card.value }}</p>
                <p class="mt-1 text-[11px] leading-4 text-muted">{{ card.hint }}</p>
              </div>
            </div>
            <p v-if="!hasAnyEvent" class="mt-4 text-xs leading-5 text-muted">目前还没有线上事件；用户打开画室并开始使用后就会开始积累。</p>
          </section>

          <section class="mt-5 rounded-3xl border border-line bg-surface p-5 sm:p-6">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <h2 class="text-sm font-semibold text-ink">最近 {{ summary.rangeDays }} 天趋势</h2>
              <span class="text-xs text-muted">按天计数 · 零值也会显示</span>
            </div>
            <div class="mt-4 overflow-x-auto">
              <svg class="min-w-[560px] w-full" :viewBox="`0 0 ${trend.width} ${trend.height}`" role="img" aria-label="最近14天会话、首次落笔、AI回应与保存次数折线图">
                <g v-for="line in trend.grid" :key="line.y">
                  <line :x1="trend.left" :x2="trend.width - trend.right" :y1="line.y" :y2="line.y" stroke="var(--color-line)" stroke-width="1" />
                  <text :x="trend.left - 8" :y="line.y + 3" text-anchor="end" fill="var(--color-muted)" font-size="10">{{ line.value }}</text>
                </g>
                <g v-for="series in trend.series" :key="series.key">
                  <polyline :points="series.points" fill="none" :stroke="series.color" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" />
                  <circle v-for="(dot, index) in series.dots" :key="index" :cx="dot.x" :cy="dot.y" r="2.5" :fill="series.color" />
                </g>
                <text v-for="label in trend.labels" :key="label.x" :x="label.x" :y="trend.height - 8" text-anchor="middle" fill="var(--color-muted)" font-size="10">{{ label.text }}</text>
              </svg>
            </div>
            <div class="mt-3 flex flex-wrap gap-x-4 gap-y-2 text-[11px] text-muted">
              <span v-for="series in trend.series" :key="series.key" class="inline-flex items-center gap-1.5">
                <span class="h-2 w-2 rounded-full" :style="{ backgroundColor: series.color }" />
                {{ series.label }}
              </span>
            </div>
          </section>

          <section class="mt-5 rounded-3xl border border-line bg-surface p-5 sm:p-6">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <h2 class="text-sm font-semibold text-ink">五句汇报话术</h2>
              <span class="text-xs text-muted">口径固定，可直接粘贴到 PPT</span>
            </div>
            <ol class="mt-4 space-y-2 text-sm leading-6 text-ink">
              <li v-for="(line, index) in reportLines" :key="index" class="flex gap-3">
                <span class="font-mono text-xs text-sage-strong">{{ index + 1 }}.</span>
                <span>{{ line }}</span>
              </li>
            </ol>
          </section>

          <section class="mt-5 rounded-3xl border border-line bg-surface p-5 sm:p-6">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <h2 class="text-sm font-semibold text-ink">每日明细</h2>
              <span class="text-xs text-muted">线上共 {{ eventCount }} 条匿名事件</span>
            </div>
            <div class="mt-4 overflow-x-auto">
              <table class="w-full min-w-[760px] border-collapse text-left text-xs">
                <thead class="text-muted">
                  <tr class="border-b border-line">
                    <th class="py-2 pr-3 font-medium">日期</th>
                    <th class="py-2 pr-3 font-medium">会话</th>
                    <th class="py-2 pr-3 font-medium">进入</th>
                    <th class="py-2 pr-3 font-medium">首次落笔</th>
                    <th class="py-2 pr-3 font-medium">AI 回应</th>
                    <th class="py-2 pr-3 font-medium">生成成功</th>
                    <th class="py-2 pr-3 font-medium">生成失败</th>
                    <th class="py-2 pr-3 font-medium">保存</th>
                    <th class="py-2 pr-3 font-medium">分享</th>
                    <th class="py-2 font-medium">落笔转化</th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-for="day in summary.daily" :key="day.date" class="border-b border-line/60 last:border-0">
                    <td class="py-2 pr-3 font-mono text-ink">{{ day.date }}</td>
                    <td class="py-2 pr-3 tabular-nums">{{ day.sessions }}</td>
                    <td class="py-2 pr-3 tabular-nums">{{ day.enters }}</td>
                    <td class="py-2 pr-3 tabular-nums">{{ day.firstStrokes }}</td>
                    <td class="py-2 pr-3 tabular-nums">{{ day.aiPrompts }}</td>
                    <td class="py-2 pr-3 tabular-nums">{{ day.generateOk }}</td>
                    <td class="py-2 pr-3 tabular-nums">{{ day.generateFail }}</td>
                    <td class="py-2 pr-3 tabular-nums">{{ day.saves }}</td>
                    <td class="py-2 pr-3 tabular-nums">{{ day.shares }}</td>
                    <td class="py-2 tabular-nums">{{ formatMetricRate(day.firstStrokeRate) }}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </section>

          <section class="mt-5 rounded-3xl border border-line bg-surface p-5 text-xs leading-6 text-muted sm:p-6">
            <h2 class="text-sm font-semibold text-ink">指标口径</h2>
            <dl class="mt-3 space-y-1.5">
              <div v-for="(definition, key) in ANALYTICS_DEFINITIONS" :key="key" class="flex gap-2">
                <dt class="shrink-0 font-medium text-ink">{{ key }}</dt>
                <dd>{{ definition }}</dd>
              </div>
            </dl>
            <p class="mt-4">运营看板只保存事件白名单字段；服务端按收到的事件汇总，KV 中每条事件保留 30 天。</p>
            <p v-if="downloadedAt" class="mt-2 text-sage-strong">{{ downloadedAt }}</p>
          </section>
        </template>
      </template>
    </main>
  </div>
</template>
