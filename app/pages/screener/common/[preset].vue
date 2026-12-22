<script setup lang="ts">
// 條件說明頁 2026-11-26 收進選股策略頁（使用者：「篩選個別頁面 似乎資訊量也沒有大到值得自己一頁」→「蓋成方案C」）：舊網址 301 到那一組的段落；
// 已經拿掉的那幾組（2026-12-22）轉到頁首。不認得的代稱照舊 404
const slug = currentTemplateSlug(String(useRoute().params.preset))
const retired = RETIRED_TEMPLATE_SLUGS.includes(slug)
const { templates, loadTemplatesIfNeeded } = useScreenerTemplateList()
if (!retired) await loadTemplatesIfNeeded()
if (!retired && !templates.value.some(template => template.slug === slug)) throw createError({ statusCode: 404, statusMessage: '找不到這組篩選條件', fatal: true })
await navigateTo(retired ? STRATEGIES_PATH : `${STRATEGIES_PATH}#${slug}`, { redirectCode: 301 })
</script>

<template>
  <div />
</template>
