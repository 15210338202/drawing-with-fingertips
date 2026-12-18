<template>
  <div
    v-if="!online"
    class="sticky top-0 z-[70] border-b border-amber-300/60 bg-amber-50 px-4 py-2 text-center text-xs leading-5 text-amber-900"
    role="status"
    aria-live="polite"
  >
    当前离线：画布、档案和已缓存作品仍可使用，AI 生成需要恢复联网。
  </div>
</template>

<script setup lang="ts">
const online = useOnline()
</script>
