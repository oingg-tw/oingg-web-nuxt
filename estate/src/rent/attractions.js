// 觀光客去的地方：外國客、台灣人。外國客再分縣市、景點兩張表，換一種旅客，比例、順序和連結跟著換：每一列的 data-p 是各種旅客去過的比例，data-f 是最喜歡的（空的是回答的人不到 30 個），data-r 是其他旅客去過的、data-m 是不是比其他旅客常去；第幾個看選項的 data-i
const $ = (s) => document.querySelector(s), pick = $('.abroad .from'), body = $('.spots tbody'), rows = [...body.rows], shires = [...$('.shires tbody').rows], heads = [...document.querySelectorAll('.spots thead button')], county = $('.shire'), trips = [...$('.trips tbody').rows], CUT = 5 // 5% 以上的，地圖才量得到離多遠
let by = 'p'
const on = (name) => $(`[name=${name}]:checked`).value, share = (v) => v && v < 0.5 ? '不到 1' : Math.round(v)
// 網址記得選了什麼，重新整理、上一頁回來都還在
function query() { const q = new URLSearchParams(); if (on('who')) { q.set('who', on('who')); if (county.value) q.set('county', county.value) } else { if (pick.value) q.set('from', pick.value); if (on('what')) q.set('what', on('what')) } history.replaceState(null, '', location.pathname + (`${q}` && `?${q}`)) }
function draw() {
  const { n, f, i } = pick.selectedOptions[0].dataset, { value } = pick, inn = value === '有住民宿', who = inn ? '有住民宿的' : value, spot = on('what')
  for (const r of rows) {
    r.p = +r.dataset.p.split(' ')[i]; r.f = parseFloat(r.dataset.f.split(' ')[i]); r.hidden = r.p < 1; r.cells[1].textContent = r.p; r.cells[2].textContent = Number.isNaN(r.f) ? '－' : r.f.toFixed(1)
    const a = r.querySelector('a'); if (a) { if (r.p >= CUT) a.href = `/buy?at=${r.dataset.at}&from=${encodeURIComponent(value)}`; else a.removeAttribute('href') }
  }
  body.append(...[...rows].sort((a, b) => (by === 'f' && (b.f || 0) - (a.f || 0)) || b.p - a.p)); heads.forEach((b, i) => { if ('pf'[i] === by) b.parentNode.setAttribute('aria-sort', 'descending'); else b.parentNode.removeAttribute('aria-sort') })
  for (const r of shires) { const [p, q, m] = ['p', 'r', 'm'].map((k) => +r.dataset[k].split(' ')[i]); r.p = p; r.cells[1].textContent = share(p); r.cells[2].textContent = share(q); r.cells[1].classList.toggle('more', !!m); r.querySelector('small').hidden = !m }
  $('.shires tbody').append(...[...shires].sort((a, b) => b.p - a.p)); for (const r of $('.shires').rows) r.cells[2].hidden = !value
  $('.shires').hidden = !!spot; $('.spots').hidden = !spot
  $('.abroad .count').textContent = spot ? `受訪的 ${n} 位${who}旅客，1% 以上的人去過的有 ${rows.filter((r) => !r.hidden).length} 個；最喜歡哪裡，${f ? `有 ${f} 位回答` : '回答的不到 30 位，樣本太少，不列'}。`
    : inn ? `受訪的 ${n} 位把民宿列為主要住宿之一。住宿可以選好幾種，約一半的人也住旅館；問卷沒有問民宿在哪個縣市。` : `受訪的 ${n} 位${who}旅客，去過各縣市的有幾 %。`
}
function domestic() { const c = county.value; for (const r of trips) { r.hidden = !!c && r.dataset.c !== c; r.querySelector('small').hidden = !!c } $('.trips .count').textContent = `${c || '全台'} 0.5% 以上的有 ${trips.filter((r) => !r.hidden).length} 個。` }
const swap = () => { $('.abroad').hidden = !!on('who'); $('.trips').hidden = !on('who') }
const q = new URLSearchParams(location.search); for (const [e, v] of [[pick, q.get('from')], [county, q.get('county')]]) e.value = [...e.options].some((o) => o.value === v) ? v : ''
for (const [k, v] of [['who', 'tw'], ['what', 'spot']]) $(`[name=${k}][value="${q.get(k) === v ? v : ''}"]`).checked = true
county.onchange = () => { domestic(); query() }; for (const e of [pick, ...document.querySelectorAll('[name=what]')]) e.onchange = () => { draw(); query() }; for (const e of document.querySelectorAll('[name=who]')) e.onchange = () => { swap(); query() }
heads.forEach((b, i) => { b.onclick = () => { by = 'pf'[i]; draw() } }); draw(); domestic(); swap()
