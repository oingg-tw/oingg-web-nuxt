// 觀光客去的景點：外國客、台灣人兩張表。外國客換一種旅客，比例、順序和連結跟著換：每一列的 data-p 是各種旅客去過的比例，data-f 是最喜歡的（空的是回答的人不到 30 個），順序跟選單一樣
const $ = (s) => document.querySelector(s), pick = $('.abroad .from'), body = $('.abroad tbody'), rows = [...body.rows], heads = [...document.querySelectorAll('.abroad thead button')], county = $('.shire'), trips = [...$('.trips tbody').rows], CUT = 5 // 5% 以上的，地圖才量得到離多遠
let by = 'p'
const who = () => $('[name=who]:checked').value
// 網址記得選了什麼，重新整理、上一頁回來都還在
function query() { const q = new URLSearchParams(); if (who()) { q.set('who', who()); if (county.value) q.set('county', county.value) } else if (pick.value) q.set('from', pick.value); history.replaceState(null, '', location.pathname + (`${q}` && `?${q}`)) }
function draw() {
  const { selectedIndex: i, value } = pick, { n, f } = pick.selectedOptions[0].dataset
  for (const r of rows) {
    r.p = +r.dataset.p.split(' ')[i]; r.f = parseFloat(r.dataset.f.split(' ')[i]); r.hidden = r.p < 1; r.cells[1].textContent = r.p; r.cells[2].textContent = Number.isNaN(r.f) ? '－' : r.f.toFixed(1)
    const a = r.querySelector('a'); if (a) { if (r.p >= CUT) a.href = `/buy?at=${r.dataset.at}&from=${encodeURIComponent(value)}`; else a.removeAttribute('href') }
  }
  body.append(...rows.sort((a, b) => (by === 'f' && (b.f || 0) - (a.f || 0)) || b.p - a.p)); heads.forEach((b, i) => { if ('pf'[i] === by) b.parentNode.setAttribute('aria-sort', 'descending'); else b.parentNode.removeAttribute('aria-sort') })
  $('.abroad .count').textContent = `受訪的 ${n} 位${value}旅客，1% 以上的人去過的有 ${rows.filter((r) => !r.hidden).length} 個；最喜歡哪裡，${f ? `有 ${f} 位回答` : '回答的不到 30 位，樣本太少，不列'}。`
}
function domestic() { const c = county.value; for (const r of trips) { r.hidden = !!c && r.dataset.c !== c; r.querySelector('small').hidden = !!c } $('.trips .count').textContent = `${c || '全台'} 0.5% 以上的有 ${trips.filter((r) => !r.hidden).length} 個。` }
const swap = () => { $('.abroad').hidden = !!who(); $('.trips').hidden = !who() }
const q = new URLSearchParams(location.search); for (const [e, v] of [[pick, q.get('from')], [county, q.get('county')]]) e.value = [...e.options].some((o) => o.value === v) ? v : ''
$(`[name=who][value="${q.get('who') === 'tw' ? 'tw' : ''}"]`).checked = true
pick.onchange = () => { draw(); query() }; county.onchange = () => { domestic(); query() }; for (const e of document.querySelectorAll('[name=who]')) e.onchange = () => { swap(); query() }
heads.forEach((b, i) => { b.onclick = () => { by = 'pf'[i]; draw() } }); draw(); domestic(); swap()
