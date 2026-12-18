<template>
  <div class="min-h-screen bg-paper text-ink" :class="{ 'classroom-projection': isProjection }">
    <template v-if="!isProjection">
      <AppHeader>
        <template #actions>
          <NuxtLink
            to="/classroom"
            class="flex min-h-11 items-center rounded-full px-3 text-sm font-medium text-muted transition-colors hover:bg-surface-2 hover:text-ink"
          >
            课堂首页
          </NuxtLink>
          <NuxtLink
            to="/studio"
            class="flex min-h-11 items-center rounded-full border border-line bg-surface px-3 text-sm font-medium text-ink transition-colors hover:bg-surface-2"
          >
            回画室
          </NuxtLink>
        </template>
      </AppHeader>

      <main class="mx-auto max-w-7xl px-4 py-8 sm:px-6">
        <div class="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p class="text-xs font-semibold uppercase tracking-[0.2em] text-sage">Classroom wall</p>
            <h1 class="mt-2 text-3xl font-semibold tracking-wide text-ink">课堂作品墙</h1>
            <div class="mt-3 flex flex-wrap items-center gap-2 text-sm text-muted">
              <span class="rounded-full bg-sage-soft px-3 py-1 font-mono text-base tracking-[0.25em] text-sage-strong">
                {{ code }}
              </span>
              <span>{{ room ? `${room.workCount} 件作品` : '等待房间信息' }}</span>
              <span v-if="room" class="rounded-full px-3 py-1 text-xs" :class="room.open ? 'bg-sage-soft text-sage-strong' : 'bg-surface-2 text-danger'">
                {{ room.open ? '提交开放中' : '已关闭提交' }}
              </span>
            </div>
          </div>

          <div class="flex flex-wrap items-center gap-2">
            <button
              type="button"
              class="min-h-10 rounded-full border border-line bg-surface px-4 text-sm text-ink transition-colors hover:bg-surface-2"
              :disabled="!room"
              @click="copyStudentLink"
            >
              复制学生链接
            </button>
            <button
              type="button"
              class="min-h-10 rounded-full border border-line bg-surface px-4 text-sm text-ink transition-colors hover:bg-surface-2 disabled:opacity-50"
              :disabled="!room"
              @click="toggleProjection"
            >
              投屏模式
            </button>
            <button
              v-if="hostKey && room?.open"
              type="button"
              class="min-h-10 rounded-full border border-danger/30 bg-surface px-4 text-sm text-danger transition-colors hover:bg-danger/5 disabled:opacity-50"
              :disabled="closing"
              @click="closeRoom"
            >
              {{ closing ? '正在关闭…' : '关闭房间' }}
            </button>
          </div>
        </div>

        <p v-if="room" class="mt-3 text-xs leading-5 text-muted">
          房间将在 {{ formatExpiry(room.expiresAt) }} 自动失效。学生用手机打开
          <span class="font-mono">/classroom/join/{{ code }}</span> 或输入房间码加入。作品由学生主动提交。
        </p>
        <p v-if="pollError" class="mt-3 rounded-xl border border-danger/30 bg-danger/5 px-3 py-2 text-xs leading-5 text-danger" role="alert">
          {{ pollError }}
        </p>
        <p v-if="notice" class="mt-3 rounded-xl border border-sage/20 bg-sage-soft px-3 py-2 text-xs leading-5 text-sage-strong" role="status">
          {{ notice }}
        </p>
      </main>
    </template>

    <main class="mx-auto max-w-[92rem] px-4 py-6 sm:px-6" :class="isProjection ? 'max-w-none px-6 py-5' : ''">
      <div v-if="isProjection" class="mb-5 flex items-center justify-between gap-4 text-sm text-muted">
        <div class="flex items-center gap-3">
          <span class="font-semibold tracking-wide text-ink">课堂作品墙</span>
          <span class="rounded-full bg-sage-soft px-3 py-1 font-mono tracking-[0.25em] text-sage-strong">{{ code }}</span>
        </div>
        <div class="flex items-center gap-3">
          <span v-if="room">{{ room.workCount }} 件作品</span>
          <button
            type="button"
            class="min-h-10 rounded-full border border-line bg-surface px-4 text-sm text-ink hover:bg-surface-2"
            @click="toggleProjection"
          >
            退出投屏
          </button>
        </div>
      </div>

      <div v-if="error" class="rounded-card border border-line bg-surface p-10 text-center shadow-soft">
        <p class="text-sm text-danger">{{ error }}</p>
        <div class="mt-4 flex flex-wrap justify-center gap-2">
          <button class="min-h-11 rounded-full border border-line bg-surface-2 px-5 text-sm text-ink" @click="loadRoom()">再试一次</button>
          <NuxtLink to="/classroom" class="inline-flex min-h-11 items-center rounded-full bg-sage px-5 text-sm font-medium text-white">返回课堂首页</NuxtLink>
        </div>
      </div>

      <div v-else-if="!room" class="rounded-card border border-line bg-surface p-10 text-center text-sm text-muted shadow-soft">
        正在连接作品墙…
      </div>

      <div v-else-if="!works.length" class="rounded-card border border-dashed border-line bg-surface/60 p-12 text-center">
        <div class="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-sage-soft text-sage-strong">
          <svg viewBox="0 0 24 24" class="h-7 w-7" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <rect x="3" y="5" width="18" height="14" rx="2" />
            <path d="M3 9h18M8 13h8" />
          </svg>
        </div>
        <h2 class="mt-4 font-semibold text-ink">作品墙还在等第一张作品</h2>
        <p class="mt-2 text-sm text-muted">学生进入课堂画室完成作品后，会出现在这里。</p>
      </div>

      <div v-else class="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4">
        <button
          v-for="work in works"
          :key="work.id"
          type="button"
          class="group overflow-hidden rounded-card border border-line bg-surface text-left shadow-soft transition-transform hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sage/50"
          @click="selectedWork = work"
        >
          <img
            :src="work.image"
            :alt="`${work.nickname} 的课堂作品`"
            class="aspect-square w-full bg-[#fffdf8] object-contain"
            loading="lazy"
          >
          <div class="p-3">
            <p class="truncate text-sm font-semibold text-ink">{{ work.nickname }}</p>
            <p class="mt-1 truncate text-xs text-muted">{{ work.styleTitle }} · {{ formatTime(work.createdAt) }}</p>
          </div>
        </button>
      </div>
    </main>

    <Teleport to="body">
      <Transition name="fade">
        <div
          v-if="selectedWork"
          class="fixed inset-0 z-[80] flex items-center justify-center bg-ink/40 p-4 backdrop-blur-sm"
          @click.self="selectedWork = null"
        >
          <section class="max-h-[92dvh] w-full max-w-2xl overflow-auto rounded-[28px] border border-line bg-surface p-4 shadow-2xl" role="dialog" aria-modal="true" aria-label="课堂作品大图">
            <img :src="selectedWork.image" :alt="selectedWork.nickname + ' 的课堂作品'" class="mx-auto max-h-[70dvh] w-auto max-w-full rounded-2xl bg-[#fffdf8] object-contain">
            <div class="mt-4 flex items-center justify-between gap-3">
              <div>
                <p class="font-semibold text-ink">{{ selectedWork.nickname }}</p>
                <p class="mt-1 text-xs text-muted">{{ selectedWork.styleTitle }} · {{ formatTime(selectedWork.createdAt) }}</p>
              </div>
              <button type="button" class="min-h-10 rounded-full border border-line bg-surface-2 px-4 text-sm text-ink" @click="selectedWork = null">关闭</button>
            </div>
          </section>
        </div>
      </Transition>
    </Teleport>
  </div>
</template>

<script setup lang="ts">
import AppHeader from '~/components/AppHeader.vue'
import { getHostKey, normalizeRoomCode, errorMessage } from '~/utils/classroom'
import type { ClassroomWork, PublicClassroomRoom } from '~/utils/classroom'

const route = useRoute()
const code = computed(() => normalizeRoomCode(route.params.code))
const router = useRouter()

const room = ref<PublicClassroomRoom | null>(null)
const works = ref<ClassroomWork[]>([])
const error = ref('')
const pollError = ref('')
const notice = ref('')
const closing = ref(false)
const selectedWork = ref<ClassroomWork | null>(null)
const isProjection = ref(false)
const hostKey = ref('')

let pollTimer: ReturnType<typeof setInterval> | null = null

useHead({ title: '课堂作品墙 · 指尖绘迹' })

function formatTime(timestamp: number) {
  return new Intl.DateTimeFormat('zh-CN', { hour: '2-digit', minute: '2-digit' }).format(new Date(timestamp))
}

function formatExpiry(timestamp: number) {
  return new Intl.DateTimeFormat('zh-CN', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' }).format(new Date(timestamp))
}

function mergeWorks(incoming: ClassroomWork[]) {
  const map = new Map(works.value.map(work => [work.id, work]))
  for (const work of incoming) map.set(work.id, work)
  works.value = [...map.values()].sort((a, b) => a.createdAt - b.createdAt)
}

async function loadRoom(since = 0, silent = false) {
  if (!code.value) {
    error.value = '房间码是 6 位数字'
    return
  }
  try {
    const result = await $fetch<PublicClassroomRoom>(`/api/classroom/room/${code.value}`, {
      query: { since },
    })
    room.value = result
    mergeWorks(result.works)
    error.value = ''
    pollError.value = ''
  }
  catch (err) {
    const message = errorMessage(err, '作品墙暂时连接不上')
    if (!silent) error.value = message
    else pollError.value = `${message}，正在重试…`
    const status = (err as { statusCode?: number, status?: number })?.statusCode
      ?? (err as { statusCode?: number, status?: number })?.status
    if (status === 404) {
      if (pollTimer) clearInterval(pollTimer)
      pollTimer = null
    }
  }
}

async function poll() {
  if (!room.value) {
    await loadRoom(0, true)
    return
  }
  await loadRoom(room.value.latestAt || 0, true)
}

async function closeRoom() {
  if (!room.value || closing.value) return
  if (!window.confirm('关闭后学生将不能继续提交作品，确定关闭这个课堂房间吗？')) return
  closing.value = true
  try {
    await $fetch(`/api/classroom/room/${code.value}/close`, {
      method: 'POST',
      body: { hostKey: hostKey.value },
    })
    if (room.value) room.value = { ...room.value, open: false }
    notice.value = '房间已关闭提交，已提交的作品仍然保留。'
  }
  catch (err) {
    pollError.value = errorMessage(err, '关闭房间失败')
  }
  finally {
    closing.value = false
  }
}

async function copyStudentLink() {
  const url = `${window.location.origin}/classroom/join/${code.value}`
  try {
    await navigator.clipboard.writeText(url)
    notice.value = '学生链接已复制，可以发到班级群。'
  }
  catch {
    notice.value = `请把链接发给学生：${url}`
  }
}

function toggleProjection() {
  isProjection.value = !isProjection.value
  if (isProjection.value) {
    document.documentElement.requestFullscreen?.().catch(() => {})
  }
  else if (document.fullscreenElement) {
    document.exitFullscreen?.().catch(() => {})
  }
}

function onFullscreenChange() {
  if (!document.fullscreenElement && isProjection.value) isProjection.value = false
}

function onKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape' && selectedWork.value) selectedWork.value = null
}

onMounted(() => {
  if (!code.value) {
    error.value = '房间码是 6 位数字'
    return
  }
  hostKey.value = getHostKey(code.value)
  isProjection.value = route.query.projection === '1'
  void loadRoom()
  pollTimer = setInterval(() => void poll(), 3000)
  document.addEventListener('fullscreenchange', onFullscreenChange)
  window.addEventListener('keydown', onKeydown)
})

onBeforeUnmount(() => {
  if (pollTimer) clearInterval(pollTimer)
  document.removeEventListener('fullscreenchange', onFullscreenChange)
  window.removeEventListener('keydown', onKeydown)
  if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {})
})
</script>

<style scoped>
.classroom-projection {
  font-size: 1.2em;
  zoom: 1.2;
}
.fade-enter-active,
.fade-leave-active { transition: opacity 0.25s ease; }
.fade-enter-from,
.fade-leave-to { opacity: 0; }
</style>
