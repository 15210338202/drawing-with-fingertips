<template>
  <div class="min-h-screen bg-paper">
    <AppHeader>
      <template #actions>
        <NuxtLink
          to="/"
          class="flex min-h-11 items-center rounded-full px-3 text-sm font-medium text-muted transition-colors hover:bg-surface-2/70 hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sage/40"
        >
          首页
        </NuxtLink>
        <ArchiveLink />
        <InstallButton />
        <button
          class="flex min-h-11 items-center gap-2 rounded-full border border-line bg-surface px-3 text-sm font-medium text-ink transition-colors hover:bg-surface-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sage/40"
          aria-label="打开设置"
          @click="ui.openSettings()"
        >
          <svg viewBox="0 0 24 24" class="h-4 w-4 text-muted" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
            <circle cx="12" cy="12" r="3" />
            <path d="M19.4 15a1.7 1.7 0 0 0 .34 1.88l.06.06-2.83 2.83-.06-.06A1.7 1.7 0 0 0 15 19.4a1.7 1.7 0 0 0-1 .6 1.7 1.7 0 0 0-.4 1.1V21h-4v-.09A1.7 1.7 0 0 0 8.6 19.4a1.7 1.7 0 0 0-1.88.34l-.06.06-2.83-2.83.06-.06A1.7 1.7 0 0 0 4.6 15a1.7 1.7 0 0 0-.6-1 1.7 1.7 0 0 0-1.1-.4H3v-4h.09A1.7 1.7 0 0 0 4.6 8.6a1.7 1.7 0 0 0-.34-1.88l-.06-.06 2.83-2.83.06.06A1.7 1.7 0 0 0 9 4.6a1.7 1.7 0 0 0 1-.6 1.7 1.7 0 0 0 .4-1.1V3h4v.09A1.7 1.7 0 0 0 15.4 4.6a1.7 1.7 0 0 0 1.88-.34l.06-.06 2.83 2.83-.06.06A1.7 1.7 0 0 0 19.4 9c.13.36.35.7.6 1 .3.3.7.45 1.1.4H21v4h-.09a1.7 1.7 0 0 0-1.51.6Z" />
          </svg>
          <span class="hidden sm:inline">设置</span>
        </button>
      </template>
    </AppHeader>

    <div
      v-if="classroom.code"
      class="mx-auto mt-3 flex max-w-[min(1350px,90vw)] flex-wrap items-center gap-2 rounded-2xl border border-sage/25 bg-sage-soft px-3 py-2 text-xs text-sage-strong"
    >
      <span class="font-semibold">课堂模式</span>
      <span class="rounded-full bg-surface/80 px-2 py-0.5 font-mono tracking-[0.18em]">房间 {{ classroom.code }}</span>
      <span v-if="classroom.nickname">· {{ classroom.nickname }}</span>
      <span class="text-sage-strong/75">作品只提交到课堂墙，不进入公开作品墙</span>
      <button type="button" class="ml-auto min-h-8 rounded-full border border-sage/25 bg-surface px-3 text-xs font-medium text-ink" @click="leaveClassroom">
        退出课堂
      </button>
    </div>

    <main class="mx-auto max-w-[min(1350px,90vw)] px-4 pb-28 pt-4 xl:grid xl:grid-cols-[17.5rem_minmax(0,1fr)_21.25rem] xl:items-start xl:gap-4 xl:pb-4">
      <!-- 桌面左栏：工具、输入方式、摄像头；移动端收进底部“工具”抽屉 -->
      <div v-if="isDesktop" class="flex flex-col gap-3 xl:sticky xl:top-20">
        <ToolRail
          :has-artwork="Boolean(agent.generatedImage)"
          :can-undo="canUndo"
          :can-redo="canRedo"
          @clear="canvasRef?.clear()"
          @view="viewResult"
          @undo="canvasRef?.undo()"
          @redo="canvasRef?.redo()"
          @image="importImage"
        />
        <CameraDock v-if="inputStore.isHand" />
      </div>

      <section class="min-w-0">
        <div class="mb-3 flex flex-wrap items-end justify-between gap-2 px-1">
          <div>
            <h1 class="text-2xl font-semibold tracking-wide text-ink">画室</h1>
            <p class="mt-1 text-sm text-muted">{{ modeHint }}</p>
          </div>
          <span class="inline-flex items-center gap-1.5 rounded-full border border-line bg-surface px-2.5 py-1 text-[11px] text-muted">
            <span class="h-1.5 w-1.5 rounded-full bg-sage" aria-hidden="true" />
            {{ inputStore.mode === 'hand' ? '画面只在本机识别' : '输入方式已记住' }}
          </span>
        </div>

        <DrawingCanvas ref="canvasRef" @history="onHistory" />

        <CameraDock v-if="!isDesktop && inputStore.isHand" class="mt-3" />

        <div class="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 px-1 text-xs text-muted">
          <template v-if="inputStore.mode === 'hand'">
            <span>捏合 · 落笔</span>
            <span>握拳 · 清空</span>
            <span>👍 · 生成</span>
          </template>
          <template v-else>
            <span>{{ inputStore.isTouch ? '单指拖动画线' : '按住拖动画线' }}</span>
            <span>抬笔自动留一步撤销</span>
            <span class="hidden sm:inline">{{ inputStore.isTouch ? '也可以在工具栏里切换手势' : '也可以在工具栏里切换手势' }}</span>
          </template>
          <span class="ml-auto hidden sm:inline">需要帮助时，打开「小绘」</span>
        </div>
      </section>

      <AssistantDock v-if="isDesktop" class="order-3" />
    </main>

    <MobileToolbar
      v-if="!isDesktop"
      @open-tools="toolSheetOpen = true"
      @open-assistant="assistantOpen = true"
      @open-archive="openArchive"
    />

    <Teleport to="body">
      <Transition name="fade">
        <div
          v-if="toolSheetOpen && !isDesktop"
          class="fixed inset-0 z-[85] bg-ink/25 backdrop-blur-[2px]"
          @click="toolSheetOpen = false"
        />
      </Transition>
      <Transition name="slide-up">
        <div
          v-if="toolSheetOpen && !isDesktop"
          class="fixed inset-x-0 bottom-0 z-[90] max-h-[86dvh] overflow-y-auto rounded-t-[28px] border border-line bg-surface p-3 pb-[calc(1rem+env(safe-area-inset-bottom))] shadow-2xl"
          role="dialog"
          aria-modal="true"
          aria-label="输入方式、工具与摄像头"
        >
          <div class="relative mb-2 flex h-9 items-center justify-center">
            <span class="h-1.5 w-12 rounded-full bg-line" />
            <button
              type="button"
              class="absolute right-0 grid h-9 w-9 place-items-center rounded-full text-muted hover:bg-surface-2 hover:text-ink"
              aria-label="收起工具"
              @click="toolSheetOpen = false"
            >
              <svg viewBox="0 0 24 24" class="h-5 w-5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true">
                <path d="m6 6 12 12M18 6 6 18" />
              </svg>
            </button>
          </div>
          <ToolRail
            :has-artwork="Boolean(agent.generatedImage)"
            :can-undo="canUndo"
            :can-redo="canRedo"
            @clear="canvasRef?.clear()"
            @view="viewResult()"
            @undo="canvasRef?.undo()"
            @redo="canvasRef?.redo()"
            @image="importImage"
          />
        </div>
      </Transition>
    </Teleport>

    <AssistantDrawer v-model:open="assistantOpen" />
    <ShareSheet
      v-model:open="shareOpen"
      v-model:format="shareFormat"
      :data-url="shareData"
      :loading="shareLoading"
      :error="shareError"
      @download="downloadShare"
      @copy="copyShare"
    />
    <SettingsDrawer />
    <ResultSheet
      :classroom-code="classroom.code"
      :classroom-submitting="classroomSubmitting"
      @save="saveResult"
      @attach="attachResult"
      @share="openShare"
      @submit-classroom="submitResultToClassroom"
    />
  </div>
</template>

<script setup lang="ts">
import AppHeader from '~/components/AppHeader.vue'
import ArchiveLink from '~/components/ArchiveLink.vue'
import ToolRail from '~/components/studio/ToolRail.vue'
import CameraDock from '~/components/studio/CameraDock.vue'
import AssistantDock from '~/components/studio/AssistantDock.vue'
import DrawingCanvas from '~/components/DrawingCanvas.vue'
import SettingsDrawer from '~/components/SettingsDrawer.vue'
import ResultSheet from '~/components/ResultSheet.vue'
import ShareSheet from '~/components/ShareSheet.vue'
import { useUIStore } from '~/stores/ui'
import { useInputStore } from '~/stores/input'
import { useClassroomStore } from '~/stores/classroom'
import { downloadStoryCardDataUrl } from '~/utils/storyCard'
import type { ShareCardFormat } from '~/utils/storyCard'
import { compressClassroomImage, errorMessage, makeRandomNickname, normalizeRoomCode } from '~/utils/classroom'
import { trackEvent } from '~/utils/analytics'

interface CanvasHandle {
  clear: () => void
  undo: () => boolean
  redo: () => boolean
  archiveStoryCard: () => Promise<boolean>
  pasteGenerated: () => Promise<boolean>
  importImage: (file: File) => Promise<boolean>
  buildShareCard: (format: ShareCardFormat) => Promise<{ dataUrl: string, styleTitle: string, caption: string } | null>
}

const route = useRoute()
const router = useRouter()
const ui = useUIStore()
const agent = useAgentStore()
const inputStore = useInputStore()
const classroom = useClassroomStore()
const classroomSubmitting = ref(false)
// 首屏 SSR 与客户端都先按移动布局渲染，挂载后再读取断点，
// 避免桌面浏览器在 hydration 阶段出现左右栏节点不一致。
const isDesktop = ref(false)
let desktopQuery: MediaQueryList | null = null
function updateDesktop(event?: MediaQueryListEvent) {
  isDesktop.value = event?.matches ?? desktopQuery?.matches ?? false
}
function applyRoomQuery() {
  const raw = Array.isArray(route.query.room) ? route.query.room[0] : route.query.room
  if (!raw) return
  const code = normalizeRoomCode(raw)
  if (code) classroom.enterRoom(code)
}

onMounted(() => {
  desktopQuery = window.matchMedia('(min-width: 1280px)')
  updateDesktop()
  desktopQuery.addEventListener('change', updateDesktop)
  applyRoomQuery()
})
watch(() => route.query.room, () => applyRoomQuery())
onBeforeUnmount(() => {
  desktopQuery?.removeEventListener('change', updateDesktop)
})
const toolSheetOpen = ref(false)
const assistantOpen = ref(false)
const canvasRef = ref<CanvasHandle | null>(null)
const canUndo = ref(false)
const canRedo = ref(false)
const shareOpen = ref(false)
const shareFormat = ref<ShareCardFormat>('portrait')
const shareData = ref<string | null>(null)
const shareLoading = ref(false)
const shareError = ref('')
const shareCache = new Map<ShareCardFormat, string>()

const modeHint = computed(() => {
  if (inputStore.mode === 'touch') return '单指在画布上拖动就能画，抬笔结束一笔。'
  if (inputStore.mode === 'mouse') return '按住鼠标拖动就能画，松开结束一笔。'
  return '捏合落笔，握拳清空，比个 👍 交给小绘。'
})

function onHistory(state: { canUndo: boolean; canRedo: boolean }) {
  canUndo.value = state.canUndo
  canRedo.value = state.canRedo
}

function openArchive() {
  toolSheetOpen.value = false
  navigateTo('/archive')
}

// 任何生成入口（👍、风格卡、空闲建议）最终都会写 generatedImage；
// 统一在这里打开结果 Sheet，避免每个入口各写一遍。
watch(() => agent.generatedImage, (image) => {
  if (image) ui.openResult(image)
})

async function saveResult() {
  if (ui.resultSaving) return
  ui.setResultSaving(true)
  try {
    const saved = await canvasRef.value?.archiveStoryCard()
    if (saved === false) ui.setResultError('故事卡存入档案失败，请再试一次。')
  }
  finally {
    ui.setResultSaving(false)
  }
}

function viewResult() {
  if (agent.generatedImage) ui.openResult(agent.generatedImage)
}

function leaveClassroom() {
  classroom.leaveRoom()
  router.replace({ query: {} })
  ui.showToast('已退出课堂，可以回到普通画室继续创作')
}

async function submitResultToClassroom() {
  if (!classroom.code || !agent.generatedImage || classroomSubmitting.value) return
  classroomSubmitting.value = true
  ui.setResultError('')
  try {
    const image = await compressClassroomImage(agent.generatedImage)
    const styleTitle = agent.styleResults.find(item => item.id === agent.lastStyleKey)?.title || '自由创作'
    const nickname = classroom.nickname || makeRandomNickname()
    await $fetch(`/api/classroom/room/${classroom.code}/submit`, {
      method: 'POST',
      body: { nickname, styleTitle, image },
    })
    ui.showToast('已提交到课堂作品墙，老师那边马上就能看到')
  }
  catch (err) {
    ui.setResultError(errorMessage(err, '提交失败，请检查课堂房间是否仍开放'))
  }
  finally {
    classroomSubmitting.value = false
  }
}

async function importImage(file: File) {
  const imported = await canvasRef.value?.importImage(file)
  if (imported === false) {
    ui.showToast('图片没有导入成功，请换一张试试')
  }
}

async function attachResult() {
  const attached = await canvasRef.value?.pasteGenerated()
  if (attached) ui.closeResult()
  else ui.setResultError('贴回画布失败，请再试一次。')
}

async function prepareShare(format: ShareCardFormat) {
  shareLoading.value = true
  shareError.value = ''
  try {
    let dataUrl = shareCache.get(format)
    if (!dataUrl) {
      if (!agent.generatedImage || !canvasRef.value) {
        throw new Error('还没有可分享的作品')
      }
      const card = await canvasRef.value.buildShareCard(format)
      if (!card?.dataUrl) throw new Error('分享卡生成失败，请稍后再试')
      dataUrl = card.dataUrl
      shareCache.set(format, dataUrl)
    }
    shareData.value = dataUrl
  }
  catch (err) {
    shareData.value = null
    shareError.value = err instanceof Error ? err.message : '分享卡生成失败，请稍后再试'
  }
  finally {
    shareLoading.value = false
  }
}

function openShare() {
  void trackEvent('share', { tier: 'image' })
  shareCache.clear()
  shareFormat.value = 'portrait'
  shareData.value = null
  shareOpen.value = true
  prepareShare('portrait')
}

watch(shareFormat, (format) => {
  if (!shareOpen.value) return
  if (shareCache.has(format)) {
    shareData.value = shareCache.get(format) ?? null
    shareError.value = ''
    return
  }
  prepareShare(format)
})

function downloadShare() {
  if (!shareData.value) return
  downloadStoryCardDataUrl(shareData.value, `指尖绘迹-分享卡-${Date.now()}.png`)
}

async function copyShare() {
  if (!shareData.value) return
  try {
    if (typeof ClipboardItem === 'undefined' || !navigator.clipboard?.write) {
      throw new Error('copy-unsupported')
    }
    const blob = await (await fetch(shareData.value)).blob()
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })])
    ui.showToast('分享卡已复制到剪贴板')
  }
  catch {
    shareError.value = '当前浏览器不支持复制图片，请使用“保存到本地”。'
  }
}
</script>
