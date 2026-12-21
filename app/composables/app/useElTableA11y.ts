import type { TableInstance } from 'element-plus'

// el-table 把表頭和資料畫成兩張 <table>：讀屏器走到「68.43」念不出是哪一欄、哪一檔（WCAG 1.3.1、網站無障礙規範 HM1130109E；axe 抓不到，
// 2026-12-22 對照使用者的表格設計指南量到）。在資料那一張補一列看不見、不佔高度的欄名（照畫面上的表頭抄），名稱那一格標成列標題，兩張表
// 都給名字。欄和列是 Element 自己重畫的，所以用 MutationObserver 跟著補。scrollable：左右捲的區塊也讓鍵盤聚焦、方向鍵捲得動（axe
// scrollable-region-focusable）
export function useElTableA11y(tableRef: Ref<TableInstance | undefined>, label: string, { nameColumn, scrollable = false }: { nameColumn: number; scrollable?: boolean }) {
  // 併成兩行的表頭有兩顆按鈕（Element 自己藏著的排序鈕沒有字）；按鈕裡的 .visually-hidden 是排序狀態，不是欄名
  const headText = (cell: Element) => {
    const buttons = [...cell.querySelectorAll('button')]
    return (buttons.length ? buttons : [cell]).map((part) => {
      const copy = part.cloneNode(true) as Element
      for (const hidden of copy.querySelectorAll(':scope > .visually-hidden')) hidden.remove()
      return copy.textContent!.trim()
    }).filter(Boolean).join('、')
  }

  watch(tableRef, (table, _, onCleanup) => {
    const root = table?.$el as HTMLElement | undefined
    const head = root?.querySelector<HTMLTableElement>('.el-table__header')
    const body = root?.querySelector<HTMLTableElement>('.el-table__body')
    const rows = body?.tBodies[0]
    if (!head || !body || !rows) return

    head.setAttribute('aria-label', `${label}的欄名`)
    body.setAttribute('aria-label', label)
    if (scrollable) {
      const wrap = body.closest<HTMLElement>('.el-scrollbar__wrap')
      wrap?.setAttribute('tabindex', '0')
      wrap?.setAttribute('role', 'region')
      wrap?.setAttribute('aria-label', `${label}，可左右捲動`)
    }

    const names = body.insertBefore(document.createElement('thead'), rows)
    names.className = 'app-table-names'
    const copyNames = () => {
      const row = document.createElement('tr')
      for (const cell of head.querySelectorAll('th')) {
        const th = row.appendChild(document.createElement('th'))
        th.scope = 'col'
        const text = th.appendChild(document.createElement('span'))
        text.className = 'visually-hidden'
        text.textContent = headText(cell)
      }
      names.replaceChildren(row)
    }
    const markRows = () => {
      for (const row of rows.rows) row.cells[nameColumn]?.setAttribute('role', 'rowheader')
    }
    copyNames()
    markRows()
    const headObserver = new MutationObserver(copyNames)
    headObserver.observe(head, { childList: true, subtree: true, characterData: true })
    const rowObserver = new MutationObserver(markRows)
    rowObserver.observe(rows, { childList: true, subtree: true })
    onCleanup(() => {
      headObserver.disconnect()
      rowObserver.disconnect()
    })
  }, { flush: 'post' })
}
