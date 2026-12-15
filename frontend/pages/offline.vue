<template>
  <div class="min-h-screen bg-paper">
    <AppHeader />
    <main class="mx-auto flex max-w-2xl flex-col items-center px-6 py-24 text-center">
      <div class="grid h-20 w-20 place-items-center rounded-full bg-sage-soft text-3xl" aria-hidden="true">☁️</div>
      <h1 class="mt-6 text-2xl font-semibold text-ink">现在离线了</h1>
      <p class="mt-3 max-w-md text-sm leading-7 text-muted">
        画布、已保存的作品和成长档案都还在本机，可以继续使用。恢复联网后，小绘的 AI 生成和解读会自动可用。
      </p>
      <div class="mt-8 flex flex-wrap justify-center gap-3">
        <NuxtLink
          to="/studio"
          class="inline-flex min-h-11 items-center rounded-full bg-sage px-5 text-sm font-medium text-white transition-colors hover:bg-sage-strong"
        >
          回到画室
        </NuxtLink>
        <NuxtLink
          to="/archive"
          class="inline-flex min-h-11 items-center rounded-full border border-line bg-surface px-5 text-sm font-medium text-ink transition-colors hover:bg-surface-2"
        >
          看看档案
        </NuxtLink>
      </div>
    </main>
  </div>
</template>
