// 無障礙（axe）與窄螢幕：每一頁、每個分頁、手機的每個畫面，六種寬度與深淺色
import { describe, test } from 'node:test'
import assert from 'node:assert/strict'
import AxeBuilder from '@axe-core/playwright'
import { WAYS } from '../../../app/utils/estate/ways.ts'
import { PHONE, dial, done, every, first, into, list, open, set, titleOf, town, want } from './kit.mjs'

// 9. 無障礙與窄螢幕：每一頁、每個分頁、手機的每個畫面
const TWO = ['home', 'buy-any']
const folded = (p) =>
  p.evaluate(() =>
    [...document.querySelectorAll('.edit label')]
      .filter((l) => {
        const r = document.createRange()
        r.selectNode(l.lastChild)
        return r.getClientRects().length > 1
      })
      .map((l) => l.textContent)
  ) // 選項的字折成兩行的

// 一種畫面就要好幾分鐘，同時跑四種
describe('每一種畫面', { concurrency: 4 }, () => {
  for (const [name, o, ways = Object.keys(want)] of [
    ['桌機淺色', {}],
    ['桌機深色', { colorScheme: 'dark' }, TWO],
    ['手機', PHONE],
    ['手機深色', { ...PHONE, colorScheme: 'dark' }, TWO],
    ['320 寬', { ...PHONE, viewport: { width: 320, height: 568 } }, TWO],
    ['手機橫放', { ...PHONE, viewport: { width: 750, height: 330 } }, TWO]
  ])
    for (const way of ways)
      test(`${name}：${titleOf(way)}`, async () => {
        const p = await open(way, o)
        const look = async (at) => {
          const r = await new AxeBuilder({ page: p }).analyze()
          assert.deepEqual(
            r.violations.map((v) => `${v.id} ${v.nodes[0].target} ${v.nodes[0].failureSummary.slice(0, 160)}`),
            [],
            `${name} ${way} ${at}`
          )
          assert.ok(
            await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth && document.documentElement.scrollHeight <= innerHeight),
            `${name} ${way} ${at} 整頁捲動`
          )
        }
        await look('打開')
        if (o.viewport) {
          let slider = ''
          await every(p, async (id) => {
            assert.deepEqual(await folded(p), [], `${name} ${way} 選項折行`)
            if (!slider && !(await p.locator('.out').count()) && (await p.locator('.edit input[type=range]').count())) slider = id
          })
          if (way !== 'home') {
            await into(p, 'near')
            await p.locator('#t-seen').click()
            await p.locator('.guests').waitFor()
            await p.waitForTimeout(150)
            await look('外國客景點')
            await p.locator('.out').click()
          }
          await p.locator('.legend [href="#credits"]').click()
          await p.waitForTimeout(250)
          await look('來源')
          await p.goBack()
          for (const g of ['people', 'stay', 'let', 'sub', 'far', 'risk'])
            if (await p.locator('#t-' + g).count()) {
              await into(p, g)
              await p.waitForTimeout(300)
              await look('一組 ' + g)
              await p.locator('.out').click()
            }
          if (slider) {
            const t = p.locator('#' + slider)
            if ((await t.getAttribute('aria-expanded')) !== 'true') await t.click()
            await p.waitForTimeout(350)
            await look('拉桿')
          }
          await list(p)
          await p.waitForTimeout(250)
          await look('清單')
          await first(p)
          await p.waitForTimeout(400)
          await look('一個地方')
          await p.locator('.more-of:not(.into)').click()
          await p.waitForTimeout(250)
        } else {
          for (const id of ['type', 'total', 'rent', 'more', 'people', 'let', 'sub', 'stay', 'near', 'far', 'risk'])
            if (await p.locator('#t-' + id).count()) {
              await p.locator('#t-' + id).click()
              await p.waitForTimeout(150)
              await look('打開 ' + id)
            }
          await p.keyboard.press('Escape')
          await first(p)
          await p.waitForTimeout(100)
        }
        for (const tab of way === 'home' || way.endsWith('any') ? ['area'] : ['area', 'sum']) {
          if (WAYS[way].fields) await set(p, 'tab', tab)
          await look(tab)
        }
        await done(p)
      })

  for (const [name, o] of [
    ['桌機淺色', {}],
    ['桌機深色', { colorScheme: 'dark' }],
    ['手機', PHONE],
    ['手機深色', { ...PHONE, colorScheme: 'dark' }],
    ['320 寬', { ...PHONE, viewport: { width: 320, height: 568 } }],
    ['手機橫放', { ...PHONE, viewport: { width: 750, height: 330 } }]
  ])
    test(`${name}：走進一區`, async () => {
      const p = await open('/' + town('新北市板橋區').s[0], o)
      const look = async (at) => {
        const r = await new AxeBuilder({ page: p }).analyze()
        assert.deepEqual(
          r.violations.map((v) => `${v.id} ${v.nodes[0].target} ${v.nodes[0].failureSummary.slice(0, 160)}`),
          [],
          `選社區 ${name} ${at}`
        )
        assert.ok(
          await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth && document.documentElement.scrollHeight <= innerHeight),
          `選社區 ${name} ${at} 整頁捲動`
        )
      }
      await look('打開')
      if (o.viewport) {
        await every(p, async () => assert.deepEqual(await folded(p), [], `選社區 ${name} 選項折行`))
        for (const g of ['near', 'far', 'risk']) {
          await into(p, g)
          await p.waitForTimeout(80)
          await look(g)
          if (g !== 'risk') {
            const one = p.locator('.tile:not(.out, #t-price)').first()
            await one.click()
            await p.waitForTimeout(350)
            await look(g + ' 點開一個')
            await one.click()
          }
        }
        await list(p)
        await p.waitForTimeout(250)
        await look('清單')
      } else {
        await dial(p, { sub: 0, tomb: 8 })
        await look('嫌惡設施')
        await p.locator('#t-near').click()
        await look('附近')
        await p.locator('#t-risk').click()
        await p.locator('#a-wet').click()
        await p.waitForTimeout(400)
        await look('淹水')
        await p.keyboard.press('Escape')
      }
      await p.locator('.hits tbody button').first().click()
      await p.waitForTimeout(400)
      await look('一個社區')
      if (o.viewport) {
        await p.locator('.more-of:not(.into)').click()
        await p.waitForTimeout(250)
        await look('細節')
      }
      await done(p)
    })

  for (const [name, o] of [
    ['桌機淺色', {}],
    ['桌機深色', { colorScheme: 'dark' }],
    ['手機', PHONE],
    ['手機深色', { ...PHONE, colorScheme: 'dark' }],
    ['320 寬', { ...PHONE, viewport: { width: 320, height: 568 } }],
    ['手機橫放', { ...PHONE, viewport: { width: 750, height: 330 } }]
  ])
    test(`${name}：租金地圖`, async () => {
      const p = await open('/rent-month?at=' + town('台北市萬華區').s[0], o)
      const look = async (at) => {
        const r = await new AxeBuilder({ page: p }).analyze()
        assert.deepEqual(
          r.violations.map((v) => `${v.id} ${v.nodes[0].target} ${v.nodes[0].failureSummary.slice(0, 160)}`),
          [],
          `租金地圖 ${name} ${at}`
        )
        assert.ok(
          await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth && document.documentElement.scrollHeight <= innerHeight),
          `租金地圖 ${name} ${at} 整頁捲動`
        )
      }
      await p.waitForTimeout(600)
      await look('打開')
      if (o.viewport) {
        await every(p, async () => assert.deepEqual(await folded(p), [], `租金地圖 ${name} 選項折行`))
        await p.locator('#t-rent').click()
        await p.waitForTimeout(300)
        await look('月租')
        await list(p)
        await p.waitForTimeout(300)
      } else {
        await p.locator('#t-kind').click()
        await p.waitForTimeout(150)
        await look('租什麼')
        await p.locator('#t-rent').click()
        await p.waitForTimeout(150)
        await look('月租')
        await p.keyboard.press('Escape')
      }
      await look('清單')
      while (!(await p.locator('.spot:visible, .card:visible').count())) {
        if (o.viewport && !(await p.locator('.body.pulled').count())) await list(p)
        await p.waitForTimeout(300)
        await first(p)
        await p.waitForTimeout(1300)
        await look('點了一列')
      }
      /* 拉遠的時候一列是一區，點了先飛過去 */ if (o.viewport) {
        await p.locator('.more-of:not(.into)').click()
        await p.waitForTimeout(250)
        await look('細節')
      }
      await done(p)
    })
})
