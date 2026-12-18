<template>
  <div class="min-h-screen bg-paper">
    <AppHeader>
      <template #actions>
        <NuxtLink
          to="/classroom"
          class="flex min-h-11 items-center rounded-full px-3 text-sm font-medium text-muted transition-colors hover:bg-surface-2 hover:text-ink"
        >
          课堂首页
        </NuxtLink>
      </template>
    </AppHeader>

    <main class="mx-auto max-w-2xl px-4 py-10 sm:px-6">
      <div class="rounded-card border border-line bg-surface p-6 shadow-soft sm:p-8">
        <p class="text-xs font-semibold uppercase tracking-[0.2em] text-sage">Join classroom</p>
        <h1 class="mt-2 text-3xl font-semibold tracking-wide text-ink">加入课堂画室</h1>

        <div v-if="loading" class="mt-7 text-sm text-muted">正在确认房间…</div>

        <div v-else-if="error" class="mt-7">
          <p class="rounded-2xl border border-danger/30 bg-danger/5 px-4 py-3 text-sm leading-6 text-danger" role="alert">
            {{ error }}
          </p>
          <NuxtLink
            to="/classroom"
            class="mt-5 inline-flex min-h-11 items-center rounded-full bg-sage px-5 text-sm font-medium text-white hover:bg-sage-strong"
          >
            重新输入房间码
          </NuxtLink>
        </div>

        <div v-else-if="room" class="mt-7">
          <div class="flex flex-wrap items-center gap-3">
            <span class="rounded-full bg-sage-soft px-4 py-1.5 font-mono text-lg tracking-[0.3em] text-sage-strong">
              {{ room.code }}
            </span>
            <span
              class="rounded-full px-3 py-1 text-xs"
              :class="room.open ? 'bg-sage-soft text-sage-strong' : 'bg-surface-2 text-danger'"
            >
              {{ room.open ? '可以提交作品' : '老师已关闭提交' }}
            </span>
          </div>

          <dl class="mt-6 grid gap-3 text-sm sm:grid-cols-2">
            <div class="rounded-2xl border border-line bg-surface-2/60 px-4 py-3">
              <dt class="text-xs text-muted">作品墙</dt>
              <dd class="mt-1 font-semibold text-ink">{{ room.workCount }} / 40 件作品</dd>
            </div>
            <div class="rounded-2xl border border-line bg-surface-2/60 px-4 py-3">
              <dt class="text-xs text-muted">你的课堂昵称</dt>
              <dd class="mt-1 font-semibold text-ink">{{ nickname }}</dd>
            </div>
          </dl>

          <p class="mt-5 text-sm leading-6 text-muted">
            进入后会打开触屏优先的画室。画完并让小绘生成作品后，在作品结果页点击「提交到课堂墙」。
            不需要登录，昵称只保存在当前标签页。
          </p>

          <button
            v-if="room.open"
            type="button"
            class="mt-6 inline-flex min-h-12 w-full items-center justify-center rounded-full bg-sage px-6 text-sm font-semibold text-white shadow-soft transition-colors hover:bg-sage-strong sm:w-auto"
            @click="enterStudio"
          >
            进入课堂画室
          </button>
          <p v-else class="mt-6 text-sm text-danger">老师已经关闭了这个房间，暂时不能提交新作品。</p>
        </div>
      </div>
    </main>
  </div>
</template>

<script setup lang="ts">
import AppHeader from '~/components/AppHeader.vue'
import { errorMessage, makeRandomNickname, normalizeRoomCode } from '~/utils/classroom'
import type { PublicClassroomRoom } from '~/utils/classroom'

const route = useRoute()
const router = useRouter()
const classroom = useClassroomStore()

const code = computed(() => normalizeRoomCode(route.params.code))
const room = ref<PublicClassroomRoom | null>(null)
const loading = ref(true)
const error = ref('')
const nickname = ref('')

useHead({ title: '加入课堂 · 指尖绘迹' })

onMounted(async () => {
  if (!code.value) {
    error.value = '房间码是 6 位数字'
    loading.value = false
    return
  }

  try {
    const result = await $fetch<PublicClassroomRoom>(`/api/classroom/room/${code.value}`, {
      query: { meta: '1' },
    })
    room.value = result
    const saved = window.sessionStorage.getItem(`classroom:nickname:${code.value}`)
    nickname.value = saved || makeRandomNickname()
    if (!saved) window.sessionStorage.setItem(`classroom:nickname:${code.value}`, nickname.value)
  }
  catch (err) {
    error.value = errorMessage(err, '房间不存在或已过期')
  }
  finally {
    loading.value = false
  }
})

function enterStudio() {
  if (!room.value || !code.value) return
  classroom.enterRoom(code.value, nickname.value)
  router.push({ path: '/studio', query: { room: code.value } })
}
</script>
