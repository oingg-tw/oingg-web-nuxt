<script setup lang="ts">
// 條文頁（使用條款、隱私權政策、免責聲明）：標題、第一行（公司、文件全名與最後更新日期）、一節一節的段落與條列、最後的公司資訊與聯絡方式。
// 條列開頭「：」前面那幾個字是小標，畫成粗體（labelled）。段落間距是 main.css 的 .app-document。信箱是頁尾那一個；統一編號要公司設立後
// 才有，taxId 是 null 就不寫（同頁尾）
type Block = string | { items: string[], labelled?: boolean }
defineProps<{
  title: string
  // 接在公司名稱後面的文件全名，例如「安盈選股」網站使用條款
  fullTitle: string
  updated: string
  intro?: string[]
  sections: { title: string, blocks: Block[] }[]
  // 各份原文對公司與信箱的叫法不一樣，照原文
  contact: { title: string, intro?: string, company: string, email: string }
}>()
const CONTACT_EMAIL = 'ian.chu@oingg.com'
const { legalName, taxId } = useCompanyInfo()
const split = (item: string) => { const at = item.indexOf('：'); return [item.slice(0, at + 1), item.slice(at + 1)] as const }
// 條文裡的網址畫成連結（授權條款、Google 的說明頁）
const Linked = ({ text }: { text: string }) => text.split(/(https:\/\/[^\s）。]+)/).map((part, index) => index % 2
  ? h('a', { href: part, target: '_blank', rel: 'noopener noreferrer', class: 'hub-inline-link' }, [part, h('span', { class: 'visually-hidden' }, '（另開新視窗）')])
  : part)
Linked.props = ['text']
</script>

<template>
  <div class="app-page app-document">
    <h1 class="app-page__title app-page__title--app">{{ title }}</h1>
    <p>{{ legalName }}{{ fullTitle }}。最後更新日期：{{ updated }}</p>
    <p v-for="paragraph in intro" :key="paragraph">{{ paragraph }}</p>

    <section v-for="(section, index) in sections" :key="section.title" class="app-document__section" :aria-labelledby="`section-${index + 1}`">
      <h2 :id="`section-${index + 1}`" class="app-page__h2">{{ section.title }}</h2>
      <template v-for="(block, blockIndex) in section.blocks" :key="blockIndex">
        <p v-if="typeof block === 'string'"><Linked :text="block" /></p>
        <ul v-else>
          <li v-for="item in block.items" :key="item"><template v-if="block.labelled"><strong>{{ split(item)[0] }}</strong><Linked :text="split(item)[1]" /></template><template v-else>{{ item }}</template></li>
        </ul>
      </template>
    </section>

    <section class="app-document__section" aria-labelledby="section-contact">
      <h2 id="section-contact" class="app-page__h2">{{ contact.title }}</h2>
      <p v-if="contact.intro">{{ contact.intro }}</p>
      <ul>
        <li>{{ contact.company }}：{{ legalName }}</li>
        <li>服務名稱：安盈選股</li>
        <li>{{ contact.email }}：<a :href="`mailto:${CONTACT_EMAIL}`" class="hub-inline-link">{{ CONTACT_EMAIL }}</a></li>
        <li v-if="taxId">統一編號：{{ taxId }}</li>
      </ul>
    </section>
  </div>
</template>
