// 外國客去過的景點：換一種旅客，比例、順序和連結跟著換。每一列的 data-p 是各種旅客的比例，順序跟選單一樣
const pick = document.querySelector('.from'), body = document.querySelector('.seen tbody'), rows = [...body.rows], CUT = 5 // 5% 以上的，地圖才量得到離多遠
function draw() {
  const { selectedIndex: i, value } = pick, all = !i
  for (const r of rows) {
    r.n = +r.dataset.p.split(' ')[i]; r.hidden = r.n < 1; r.cells[1].textContent = r.n
    const a = r.querySelector('a'); if (a) { if (r.n >= CUT) a.href = `/buy?at=${r.dataset.at}&from=${encodeURIComponent(value)}`; else a.removeAttribute('href') }
  }
  body.append(...rows.sort((a, b) => b.n - a.n))
  document.querySelector('.count').textContent = `受訪的 ${pick.selectedOptions[0].dataset.n} 位${all ? '' : value}旅客，1% 以上的人去過的有 ${rows.filter((r) => !r.hidden).length} 個。`
  history.replaceState(null, '', all ? location.pathname : `?from=${encodeURIComponent(value)}`)
}
const from = new URLSearchParams(location.search).get('from'); if (from && [...pick.options].some((o) => o.value === from)) pick.value = from
pick.onchange = draw; draw()
