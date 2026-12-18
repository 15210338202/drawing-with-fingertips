<template>
  <div class="min-h-screen bg-paper">
    <AppHeader>
      <template #actions>
        <NuxtLink
          to="/"
          class="flex min-h-11 items-center rounded-full px-3 text-sm font-medium text-muted transition-colors hover:bg-surface-2 hover:text-ink"
        >
          首页
        </NuxtLink>
        <NuxtLink
          to="/studio"
          class="flex min-h-11 items-center rounded-full border border-line bg-surface px-3 text-sm font-medium text-ink transition-colors hover:bg-surface-2"
        >
          画室
        </NuxtLink>
      </template>
    </AppHeader>

    <main class="mx-auto max-w-5xl px-4 py-10 sm:px-6">
      <p class="text-xs font-semibold uppercase tracking-[0.2em] text-sage">Classroom studio</p>
      <h1 class="mt-2 text-3xl font-semibold tracking-wide text-ink">课堂模式</h1>
      <p class="mt-3 max-w-2xl text-sm leading-7 text-muted">
        老师创建一个房间，把 6 位房间码展示给学生；学生输入房间码、进入临时课堂画室。
        不需要账号，也不会记录学生身份。作品只会出现在本班作品墙，不会公开到其他页面。
      </p>

      <div class="mt-8 grid gap-5 lg:grid-cols-2">
        <section class="rounded-card border border-line bg-surface p-6 shadow-soft">
          <p class="text-xs font-semibold uppercase tracking-[0.18em] text-sage-strong">For teachers</p>
          <h2 class="mt-2 text-xl font-semibold text-ink">我是老师</h2>
          <p class="mt-2 text-sm leading-6 text-muted">
            创建后会得到一个 6 位房间码和一面作品墙。房间 24 小时后自动失效，最多容纳 40 件作品。
          </p>
          <button
            type="button"
            class="mt-5 inline-flex min-h-12 items-center justify-center rounded-full bg-sage px-6 text-sm font-semibold text-white shadow-soft transition-colors hover:bg-sage-strong disabled:cursor-wait disabled:opacity-60"
            :disabled="creating"
            @click="createRoom"
          >
            {{ creating ? '正在创建…' : '创建课堂房间' }}
          </button>
          <p v-if="createError" class="mt-3 text-sm leading-6 text-danger" role="alert">{{ createError }}</p>
        </section>

        <section class="rounded-card border border-line bg-surface p-6 shadow-soft">
          <p class="text-xs font-semibold uppercase tracking-[0.18em] text-sage-strong">For students</p>
          <h2 class="mt-2 text-xl font-semibold text-ink">我是学生</h2>
          <p class="mt-2 text-sm leading-6 text-muted">
            输入老师给的 6 位房间码。昵称会随机生成，例如“小画家 23 号”，不需要登录。
          </p>
          <form class="mt-5 flex flex-col gap-3 sm:flex-row" @submit.prevent="joinRoom">
            <label class="sr-only" for="classroom-code">6 位房间码</label>
            <input
              id="classroom-code"
              v-model="joinCode"
              inputmode="numeric"
              autocomplete="one-time-code"
              maxlength="6"
              placeholder="输入 6 位房间码"
              class="min-h-12 min-w-0 flex-1 rounded-2xl border border-line bg-surface-2 px-4 font-mono text-lg tracking-[0.35em] text-ink outline-none placeholder:font-sans placeholder:text-sm placeholder:tracking-normal placeholder:text-muted focus:border-sage focus:ring-2 focus:ring-sage/20"
              @input="joinCode = joinCode.replace(/\D/g, '').slice(0, 6)"
            >
            <button
              type="submit"
              class="min-h-12 rounded-full border border-sage/20 bg-sage-soft px-6 text-sm font-semibold text-sage-strong transition-colors hover:bg-sage-soft/80"
            >
              加入课堂
            </button>
          </form>
          <p v-if="joinError" class="mt-3 text-sm leading-6 text-danger" role="alert">{{ joinError }}</p>
        </section>
      </div>

      <section class="mt-6 rounded-card border border-line bg-surface-2/50 p-5 text-xs leading-6 text-muted">
        <p>
          课堂模式开关在「设置 → 课堂模式」。开启后首页会出现「课堂入口」（老师创建 / 学生加入），画室里的作品存档也会带上房间标记。
          关闭开关后，产品恢复为普通个人画室。
        </p>
        <p class="mt-1">
          隐私：课堂只保存你主动提交的那张作品图、随机昵称和风格名，不保存摄像头画面，不建立学生账号。
        </p>
      </section>
    </main>
  </div>
</template>

<script setup lang="ts">
import AppHeader from '~/components/AppHeader.vue'
import { normalizeRoomCode, saveHostKey, errorMessage } from '~/utils/classroom'

useHead({ title: '课堂模式 · 指尖绘迹' })

const router = useRouter()
const route = useRoute()
const creating = ref(false)
const createError = ref('')
const joinCode = ref('')
const joinError = ref('')

async function createRoom() {
  if (creating.value) return
  creating.value = true
  createError.value = ''
  try {
    const room = await $fetch<{ code: string, hostKey: string }>('/api/classroom/room', { method: 'POST' })
    saveHostKey(room.code, room.hostKey)
    await router.push(`/classroom/room/${room.code}`)
  }
  catch (error) {
    createError.value = errorMessage(error, '房间没有创建成功，请再试一次')
  }
  finally {
    creating.value = false
  }
}

function joinRoom() {
  const code = normalizeRoomCode(joinCode.value)
  if (!code) {
    joinError.value = '请输入 6 位数字房间码'
    return
  }
  joinError.value = ''
  router.push(`/classroom/join/${code}`)
}

onMounted(() => {
  const code = normalizeRoomCode(route.query.code)
  if (code) router.replace(`/classroom/join/${code}`)
})
</script>
