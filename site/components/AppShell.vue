<script setup lang="ts">
import SiteHeader from './SiteHeader.vue'
import SiteFooter from './SiteFooter.vue'

defineProps<{ page: 'home' | 'plugins' | 'guides' }>()
</script>

<template>
  <div class="site-shell">
    <SiteHeader :page="page" />
    <main>
      <slot />
    </main>
    <SiteFooter />
  </div>
</template>
