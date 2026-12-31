<!-- 深淺色的按鈕。按下去換成哪一種在 look.js：它要比畫面早跑，不等 Vue -->
<template>
  <button type="button" class="look">
    <span class="moon">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 14.2A8.3 8.3 0 1 1 9.8 4a6.6 6.6 0 0 0 10.2 10.2z" /></svg>
      <span class="vh">換成深色</span>
    </span>
    <span class="sun">
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="12" cy="12" r="4.2" />
        <path d="M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.3 5.3l1.5 1.5M17.2 17.2l1.5 1.5M18.7 5.3l-1.5 1.5M6.8 17.2l-1.5 1.5" />
      </svg>
      <span class="vh">換成淺色</span>
    </span>
  </button>
</template>
