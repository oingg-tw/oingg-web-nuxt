import type { LoanKind, MyLoan, MyLoans } from '~/utils/my-loans'

// 讀者填的貸款，安盈選貸每一頁共用（2026-12-26）。只存在這個瀏覽器（localStorage），不進 cookie、不傳到伺服器：頁面上這樣寫，也因此
// 伺服器不知道內容。沒來過的人，伺服器直接畫例子；來過的只記得有幾筆（useLayoutHint，只有一個數字），先排好同樣多筆、用骨架蓋住（pending），讀到再換
const KEY = 'oingg:my-loans'

export function useMyLoans() {
  const count = useLayoutHint('my-loans', -1)
  const mine = useState<MyLoans>('my-loans', exampleLoans)
  const loaded = useState('my-loans-loaded', () => false)
  // 還是一開始放的例子，沒改過
  const untouched = computed(() => count.value < 0)
  const pending = computed(() => !loaded.value && !untouched.value)

  onMounted(() => {
    if (!loaded.value) {
      const saved = readSaved()
      if (saved) mine.value = saved
      else count.value = -1
      loaded.value = true
    }
    // 讀完之後的才是讀者自己改的
    watch(mine, (next) => {
      count.value = next.loans.length
      try {
        localStorage.setItem(KEY, JSON.stringify(next))
      } catch {
        // 存不了就只留在這一次瀏覽
      }
    }, { deep: true })
  })

  const loans = computed<MyLoan[]>(() => (pending.value ? Array.from({ length: count.value }, (_, index) => exampleLoan('mortgage', index + 1)) : mine.value.loans))

  // 換掉整份清單，十秒內可以復原
  function replace(next: MyLoan[], text: string) {
    const previous = mine.value.loans
    mine.value.loans = next
    undoToast(text, () => { mine.value.loans = previous }, () => {})
  }

  return {
    mine,
    loans,
    figures: computed(() => loans.value.map(loanFigures)),
    pending,
    untouched,
    add: (kind: LoanKind) => { mine.value.loans.push(newLoan(kind, Math.max(0, ...mine.value.loans.map(loan => loan.id)) + 1)) },
    remove: (loan: MyLoan) => replace(mine.value.loans.filter(({ id }) => id !== loan.id), `已拿掉這筆${LOAN_KINDS[loan.kind].name}`),
    clear: () => replace([], '已全部清掉')
  }
}

function readSaved() {
  try {
    return savedLoans(localStorage.getItem(KEY))
  } catch {
    return null
  }
}
