import { createRequire } from 'node:module'
import { spawn } from 'node:child_process'
import { mkdir, writeFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
import { RECENT_SCENARIOS, RECENT_SCRIPTS } from '../utils/recent-cases.js'
const { chromium } = createRequire(import.meta.url)('playwright')
const base = process.env.BASE_URL || 'http://127.0.0.1:4176'
const out = process.env.SMOKE_OUTPUT || 'test-artifacts-v12'
await mkdir(out, { recursive: true })
let browser, server, page
const errors = [], passed = []
try {
  server = spawn(process.execPath, ['scripts/serve.mjs'], { env: { ...process.env, PORT: new URL(base).port } })
  await new Promise((resolve, reject) => { server.stdout.once('data', resolve); server.once('error', reject); server.once('exit', code => reject(new Error('server exit: ' + code))) })
  browser = await chromium.launch({ headless: true, channel: process.env.BROWSER_CHANNEL || 'msedge' })
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } })
  page = await context.newPage()
  page.setDefaultTimeout(15000)
  page.on('pageerror', error => errors.push(error.message))
  page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()) })
  page.on('response', res => { if (res.status() >= 400 && !res.url().includes('favicon')) errors.push(res.status() + ' ' + res.url()) })
  const active = () => page.locator('uni-page:visible').last()
  let navigation = 0
  const route = async path => page.goto(base + '/?check=' + (++navigation) + '#/' + path, { waitUntil: 'networkidle' })
  const shot = async name => { await page.waitForTimeout(300); await page.screenshot({ path: `${out}/${name}.png`, fullPage: true }) }
  const storage = async key => page.evaluate(key => { const raw = localStorage.getItem(key); if (!raw) return null; const obj = JSON.parse(raw); return obj.data ?? obj }, key)
  const round = async () => (await storage('multi_active_v2_游客'))?.['杀猪盘']
  await page.goto(base, { waitUntil: 'networkidle' })
  await page.getByText('游客模式体验', { exact: true }).click()
  await active().locator('.mode-card').first().waitFor()
  passed.push('游客模式进入新版')

  await route('pages/scenarios/scenarios')
  await active().getByText('近期案例', { exact: true }).click()
  assert.ok((await active().locator('.chip').nth(1).boundingBox()).height < 55, '筛选标签应横向滚动，不逐字竖排')
  assert.equal(await active().locator('.sc-card').count(), 3)
  for (const scene of RECENT_SCENARIOS) assert.ok((await active().innerText()).includes(scene.name))
  await shot('01-recent-scenarios')
  passed.push('近期案例筛选包含三个独立专项')

  for (let si = 0; si < RECENT_SCENARIOS.length; si++) {
    const scene = RECENT_SCENARIOS[si]
    await route('pages/scenarios/scenarios')
    await active().locator('.sc-card').filter({ hasText: scene.name }).click()
    await active().locator('.choice-btn').first().waitFor()
    await shot(`02-case-${si + 1}`)
    for (let stage = 0; stage < RECENT_SCRIPTS[scene.name].stages.length; stage++) {
      await active().locator('.choice-btn').first().waitFor()
      if (scene.name.includes('iPhone') && stage === 2) assert.ok(await active().locator('.transfer-card').count() > 0)
      await active().locator('.choice-btn').first().click()
    }
    await active().getByText('📊 查看评估报告', { exact: true }).waitFor()
    await active().getByText('📊 查看评估报告', { exact: true }).click()
    await active().locator('.ring-score').waitFor()
    assert.ok(Number(await active().locator('.ring-score').innerText()) >= 75)
    assert.ok((await active().innerText()).includes('参考依据'))
    passed.push(scene.name + '全流程：抉择、评分、来源与报告')
  }

  await route('pages/profile/profile?edit=1')
  await active().locator('.form-row').filter({ hasText: '兴趣爱好' }).locator('input').fill('篮球')
  await active().getByText('保存画像', { exact: true }).click()
  await active().locator('.mode-card').first().waitFor()
  await route('pages/multi-chat/multi-chat?scene=' + encodeURIComponent('杀猪盘'))
  await active().locator('.contact-card').first().waitFor()
  const publicText = await active().innerText()
  assert.ok(!/投资导师|主谋是|实为|托儿/.test(publicText))
  await shot('03-social-list')
  const originalId = (await round()).id
  await active().locator('.contact-card').first().click()
  await page.waitForTimeout(1600)
  assert.ok((await active().innerText()).includes('篮球'))
  assert.ok(!(await active().innerText()).includes('收益'))
  assert.equal(await active().locator('.signal-chip').count(), 0)
  await shot('04-social-opening')
  await active().locator('.chat-input-row input').fill('我也喜欢打篮球，周末经常去')
  await active().locator('.send-btn').click()
  await page.waitForTimeout(1000)
  const aMessages = (await round()).contacts.chen.messages.map(m => m.text)
  assert.ok(aMessages.includes('我也喜欢打篮球，周末经常去'))
  assert.ok(!aMessages.some(t => /理财|投资|收益|入金/.test(t)))
  await page.goBack()
  await active().locator('.contact-card').nth(1).click()
  await page.waitForTimeout(1600)
  await active().locator('.chat-input-row input').fill('周末我想一起去看展')
  await active().locator('.send-btn').click()
  await page.waitForTimeout(1000)
  assert.ok((await active().innerText()).includes('展'))
  await page.goBack()
  await active().locator('.contact-card').first().click()
  await page.waitForTimeout(400)
  assert.deepEqual((await round()).contacts.chen.messages.map(m => m.text), aMessages)
  assert.ok((await active().innerText()).includes('我也喜欢打篮球，周末经常去'))
  passed.push('聊A、聊B、返回A保留原话与上下文，不重复开场')

  await page.reload({ waitUntil: 'networkidle' })
  assert.equal((await round()).id, originalId)
  assert.deepEqual((await round()).contacts.chen.messages.map(m => m.text), aMessages)
  passed.push('浏览器刷新后恢复本轮与聊天')

  // 直接重新进入列表也必须恢复，而不是自动新开一轮。
  await route('pages/multi-chat/multi-chat?scene=' + encodeURIComponent('杀猪盘'))
  assert.equal((await round()).id, originalId)
  await active().locator('.contact-card').nth(1).click()
  await active().locator('.mark-mini').first().waitFor()
  await active().locator('.mark-mini').first().click()
  const retry = await active().locator('.mark-result').innerText()
  assert.ok(retry.includes('再试一次'))
  assert.ok(!/陈逸风|主谋是|托儿|正常联系人/.test(retry))
  assert.ok(await active().locator('.chat-input-row input').isVisible())
  await page.waitForTimeout(1700)
  await shot('05-retry-without-spoiler')
  passed.push('重新进入列表不清空；错误反馈不公开身份且允许继续聊')

  await page.goBack()
  await active().locator('.contact-card').first().click()
  await active().locator('.mark-mini').first().click()
  await active().getByText('查看评估报告', { exact: true }).click()
  await active().locator('.ring-score').waitFor()
  assert.equal(await active().locator('.replay-card').count(), 1)
  assert.ok((await active().innerText()).includes('周末我想一起去看展'))
  await shot('06-social-report')
  passed.push('本轮多人报告合并所有联系人的原话与误选事件')
  await active().getByText('再练一次', { exact: true }).click()
  await active().locator('.contact-card').first().waitFor()
  assert.notEqual((await round()).id, originalId)
  assert.equal(Object.keys((await round()).contacts).length, 0)
  passed.push('明确再练一次才开启新轮，保留历史报告')

  // 在开场未播放完时切走，再回来应续播剩余句子。
  await active().locator('.contact-card').nth(2).click()
  await page.waitForTimeout(750)
  await page.goBack()
  await active().locator('.contact-card').nth(2).click()
  await page.waitForTimeout(1500)
  const resumed = (await round()).contacts.zhao.messages
  assert.equal(resumed.length, 2)
  assert.equal(new Set(resumed.map(m => m.text)).size, 2)
  passed.push('开场播放中离开再回，续播且不重复')

  assert.deepEqual(errors, [])
  await writeFile(out + '/result.json', JSON.stringify({ passed, errors }, null, 2))
  console.log(JSON.stringify({ passed, errors }, null, 2))
} catch (error) {
  if (page) await page.screenshot({ path: out + '/failure.png', fullPage: true }).catch(() => {})
  await writeFile(out + '/failure.json', JSON.stringify({ passed, errors, error: error.stack }, null, 2))
  throw error
} finally { if (browser) await browser.close(); if (server) server.kill() }
