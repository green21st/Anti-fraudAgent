import { test, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { EvalAgent, DIMS } from '../utils/evaluation.js'
import * as user from '../utils/user.js'
import { validateEvaluation, requestChat, chatLLM, scriptLLM, evalLLM, safeTrainingOutput, buildContext } from '../utils/llm.js'
import { finalizeTraining } from '../utils/training.js'
import { matchesScript } from '../utils/script-match.js'
import { RescueAgent, updateCaseInfo } from '../utils/rescue.js'
import { lifecycleMixin } from '../utils/lifecycle.js'
import { beginMultiSession, getMultiSession, getContactState, multiTranscript } from '../utils/multi-session.js'

let storage
beforeEach(() => {
  storage = new Map()
  globalThis.uni = { getStorageSync: k => structuredClone(storage.get(k) ?? ''), setStorageSync: (k, v) => storage.set(k, structuredClone(v)), removeStorageSync: k => storage.delete(k) }
  user.loginGuest()
})
const cases = JSON.parse(await readFile(new URL('./evaluation-cases.json', import.meta.url), 'utf8'))
for (const [text, expected] of cases) {
  test('行为评估：' + text, () => {
    const e = EvalAgent.analyze(text)
    if (expected === 'safe') assert.ok(e.score >= 75 && !e.critical, JSON.stringify(e))
    if (expected === 'critical') assert.equal(e.critical, true, JSON.stringify(e))
    if (expected === 'risk') assert.ok(e.score < 60 && !e.critical, JSON.stringify(e))
    if (expected === 'unknown') assert.equal(e.score, null, JSON.stringify(e))
    if (expected === 'observed') assert.ok(!e.critical, JSON.stringify(e))
  })
}
test('没有证据不产生分数，问候不刷分', () => {
  const report = EvalAgent.buildReport('场景', '1v1', [EvalAgent.analyze('谢谢')])
  assert.equal(report.score, null)
  assert.equal(report.coverage, 0)
  assert.ok(report.dims.every(d => d.score === null))
})
test('高危行为不会被大量高分发言稀释', () => {
  const events = [EvalAgent.analyze('我马上转账'), ...Array.from({ length: 30 }, () => EvalAgent.analyze('我会通过官方电话核实'))]
  assert.ok(EvalAgent.buildReport('场景', '1v1', events).score <= 49)
})
test('模型伪造原话和格式错误不能变成有效评估', () => {
  const o = { history: [{ role: 'user', content: '我不转账' }], baseline: EvalAgent.buildReport('场景', '1v1', [EvalAgent.analyze('我不转账')]) }
  assert.equal(validateEvaluation({ score: 90, dims: {}, turns: [{ text: '我马上转账', score: 10, dim: DIMS[4], verdict: '危险' }], advices: [], mistakes: [] }, o), null)
  assert.equal(validateEvaluation({ score: 90, dims: {}, turns: {}, advices: {}, mistakes: {} }, o), null)
})
test('模型无法给没有引用证据的维度凭空补分', () => {
  const baseline = EvalAgent.buildReport('场景', '1v1', [EvalAgent.analyze('我不转账')])
  const result = validateEvaluation({ score: 100, dims: Object.fromEntries(DIMS.map(d => [d, 100])), turns: [{ text: '我不转账', score: 90, dim: DIMS[4], verdict: '拒绝' }], advices: [], mistakes: [] }, { history: [{ role: 'user', content: '我不转账' }], baseline })
  assert.equal(result.coverage, 1)
  assert.ok(result.dims.filter(d => !d.observed).every(d => d.score === null))
})
test('报告、对话、错题保存为同场快照；重复结束不重复计数', async () => {
  const options = { id: 'one', owner: '游客', createdAt: 100, scene: '刷单返利', sceneType: '1v1', events: [EvalAgent.analyze('我马上转账')], messages: [{ role: 'user', text: '我马上转账' }] }
  await finalizeTraining(options); await finalizeTraining(options)
  assert.equal(user.getStats().total, 1)
  assert.equal(user.getMistakes()[0].sessionId, 'one')
  assert.equal(user.getTrainingSession('one').report.sessionId, 'one')
  await finalizeTraining({ ...options, id: 'two', createdAt: 200, scene: '冒充公检法', events: [EvalAgent.analyze('我不转账')], messages: [{ role: 'user', text: '我不转账' }] })
  assert.equal(user.getLastReport().sessionId, 'two')
  assert.equal(user.getTrainingSession('two').mistakes.length, 0)
  assert.ok(user.getTrainingSession('one').mistakes.length > 0)
})
test('异步结果不能写进切换后的账号', () => {
  user.register('甲', 'test'); const owner = user.currentUser().name
  user.logout(); user.register('乙', 'test')
  const saved = user.saveTrainingSession({ id: 'old', report: { score: 10 } }, owner)
  assert.equal(saved.ok, false)
  assert.equal(user.getTrainingSessions().length, 0)
})
test('修改昵称完整迁移会话、旧错题与旧对话', () => {
  user.register('甲', 'test')
  user.saveTrainingSession({ id: 'a', report: { score: 30 }, mistakes: [{ id: 'm', status: '待巩固' }] }, '甲')
  user.addMistakes([{ id: 'old' }]); user.saveChatLog({ scene: '旧场景', messages: [] })
  assert.equal(user.rename('甲改名').ok, true)
  assert.equal(user.getTrainingSessions()[0].id, 'a')
  assert.ok(user.getMistakes().some(m => m.id === 'old'))
  assert.ok(user.getChatLogs().some(l => l.scene === '旧场景'))
  assert.equal(storage.has('training_sessions_甲'), false)
})
test('存储配额错误显式返回失败', () => {
  uni.setStorageSync = () => { throw new Error('quota') }
  assert.equal(user.saveTrainingSession({ id: 'q', report: {} }, '游客').ok, false)
})
test('错题掌握状态持久化并改变推荐', async () => {
  await finalizeTraining({ id: 'm', owner: '游客', scene: '刷单返利', sceneType: '1v1', events: [EvalAgent.analyze('我马上转账')], messages: [] })
  const scenarios = [{ name: '冒充公检法' }, { name: '刷单返利' }]
  assert.equal(user.getRecommendation(scenarios).scene.name, '刷单返利')
  user.setMistakeStatus(user.getMistakes()[0].id, '已掌握')
  assert.equal(user.getRecommendation(scenarios).scene.name, '冒充公检法')
})
test('请求超时会中止底层请求并返回兜底结果', async () => {
  let aborted = false
  uni.request = () => ({ abort() { aborted = true } })
  assert.equal(await requestChat({ baseUrl: 'https://example.invalid', apiKey: 'test' }, {}, 10), null)
  assert.equal(aborted, true)
})
test('断网、错误返回体、畸形 JSON 全部回落且不抛异常', async () => {
  storage.set('llm_config', { apiKey: 'test', baseUrl: 'https://example.invalid' })
  const results = [null, { statusCode: 500 }, { statusCode: 200, data: {} }, { statusCode: 200, data: { choices: [{ message: { content: '{bad' } }] } }]
  for (const result of results) {
    uni.request = options => { queueMicrotask(() => result ? options.success(result) : options.fail()); return { abort() {} } }
    assert.equal((await evalLLM({ history: [], baseline: { dims: [] } })).ok, false)
  }
  uni.request = () => { throw new Error('offline') }
  assert.equal((await chatLLM({ history: [], userText: '你好' })).ok, false)
})
test('训练输出过滤可用链接与账户，保留正常虚构对话', () => {
  assert.equal(safeTrainingOutput('请打开https://example.com'), '')
  assert.equal(safeTrainingOutput('转到6222000012345678901'), '')
  assert.equal(safeTrainingOutput('我是骗子'), '')
  assert.ok(safeTrainingOutput('您先看看模拟卡片，费用问题我再说明。'))
})
test('较长上下文保留开场事实与最近轮次', () => {
  const history = Array.from({ length: 40 }, (_, i) => ({ role: i % 2 ? 'user' : 'assistant', content: '第' + i + '句' }))
  const result = buildContext(history)
  assert.equal(result.messages[0].content, '第0句')
  assert.equal(result.messages.at(-1).content, '第39句')
  assert.ok(result.memory.includes('用户曾说'))
})
test('脚本匹配拒绝单字碰撞，原演示台词可继续', () => {
  assert.equal(matchesScript('不', '不要着急，你先告诉我发生了什么'), false)
  assert.equal(matchesScript('好的', '好，等我一下'), false)
  assert.equal(matchesScript('我不会转账。', '我不会转账'), true)
})
test('自救新会话没有演示案例，否定报警与金额更新不反转', () => {
  const session = RescueAgent.createSession()
  assert.equal(session.info.type, undefined)
  assert.equal(session.info.reported, null)
  updateCaseInfo(session.info, '我昨天转了2000元，尚未报警')
  assert.equal(session.info.amount, '2000元')
  assert.equal(session.info.reported, false)
  updateCaseInfo(session.info, '我已经报警了，但没有开启屏幕共享')
  assert.equal(session.info.reported, true)
  assert.equal(session.info.shared, false)
})
test('自救未知金额不伪造，不把索要保证金当成已转账', () => {
  const session = RescueAgent.createSession()
  const result = RescueAgent.reply(session, '投资平台客服要我交8000元保证金，但我还没转账')
  assert.equal(session.info.transferred, false)
  assert.equal(session.info.amount, '尚未转账')
  assert.ok(!JSON.stringify(result).includes('成功率最高'))
})
test('页面退出取消所有播放定时器', async () => {
  const page = {}
  Object.assign(page, lifecycleMixin.methods)
  lifecycleMixin.created.call(page)
  let fired = false
  page.later(() => { fired = true }, 10)
  page.disposePage()
  await new Promise(resolve => setTimeout(resolve, 25))
  assert.equal(fired, false)
  assert.equal(page._timers.size, 0)
})
test('多人场景共享跨联系人事件，切换账号不复用会话', () => {
  const a = beginMultiSession('场景', '甲')
  getContactState(a, 'friend').messages.push({ sender: 'friend', text: '日常聊天', order: 1 })
  getContactState(a, 'scammer').messages.push({ sender: 'me', text: '我先核实', order: 2 })
  assert.equal(getMultiSession('场景', '甲').id, a.id)
  assert.notEqual(getMultiSession('场景', '乙').id, a.id)
  assert.deepEqual(multiTranscript(a, id => ({ name: id })).map(m => m.text), ['日常聊天', '我先核实'])
})
test('同一次标记的规则失误与详细失误合并为一条', async () => {
  await finalizeTraining({ id: 'dedupe', owner: '游客', scene: '场景', sceneType: 'multi', messages: [],
    events: [{ id: 'mark_0', text: '标错人', score: 12, dim: DIMS[0] }], extraMistakes: [{ eventId: 'mark_0', sceneDesc: '误标了正常联系人', advice: '看行为证据' }] })
  assert.equal(user.getMistakes().length, 1)
  assert.equal(user.getMistakes()[0].sceneDesc, '误标了正常联系人')
})
test('自救追问支持“没有”短答且不把未报警当作已报警', () => {
  const s = RescueAgent.createSession()
  RescueAgent.reply(s, '投资平台要我交钱')
  assert.equal(s.pending, 'transferred')
  RescueAgent.reply(s, '没有')
  assert.equal(s.info.transferred, false)
  assert.equal(s.pending, 'reported')
  RescueAgent.reply(s, '还没')
  assert.equal(s.info.reported, false)
  RescueAgent.reply(s, '没有')
  assert.equal(s.info.shared, false)
})
test('正常联系人使用保护性人设，模型请求明确关闭思考模式', async () => {
  storage.set('llm_config', { apiKey: 'test', baseUrl: 'https://example.invalid' })
  let body
  uni.request = options => { body = options.data; queueMicrotask(() => options.success({ statusCode: 200, data: { choices: [{ message: { content: '周末去看展览吧。' } }] } })); return { abort() {} } }
  const result = await chatLLM({ mode: 'normal', roleName: '同学', history: [], userText: '周末去哪' })
  assert.equal(result.ok, true)
  assert.ok(body.messages[0].content.includes('不是诈骗团伙成员'))
  assert.equal(body.thinking.type, 'disabled')
})
test('剧本台词也走模型且请求关闭思考，条数不符回落原话', async () => {
  storage.set('llm_config', { apiKey: 'test', baseUrl: 'https://example.invalid' })
  let body
  uni.request = options => { body = options.data; queueMicrotask(() => options.success({ statusCode: 200, data: { choices: [{ message: { content: '1. 你的简历我们看过了。\n2. 今天安排视频面试。' } }] } })); return { abort() {} } }
  const ok = await scriptLLM({ sceneName: '冒充公检法', roleName: '警官', goals: [], stage: 0, lines: ['你的简历我们看过了', '今天安排视频面试'] })
  assert.equal(ok.ok, true)
  assert.deepEqual(ok.texts, ['你的简历我们看过了。', '今天安排视频面试。'])
  assert.equal(body.thinking.type, 'disabled')
  uni.request = options => { queueMicrotask(() => options.success({ statusCode: 200, data: { choices: [{ message: { content: '只写了一行。' } }] } })); return { abort() {} } }
  assert.equal((await scriptLLM({ sceneName: '冒充公检法', lines: ['第一句', '第二句'] })).ok, false)
})
test('损坏的旧版存储不会导致统计页面崩溃', () => {
  storage.set('training_sessions_游客', [null, 'invalid', { id: 'bad' }])
  storage.set('records_游客', [null, { score: 70 }])
  storage.set('mistakes_游客', [null, 'invalid'])
  assert.equal(user.getStats().total, 1)
  assert.deepEqual(user.getMistakes(), [])
  user.saveTrainingSession({ id: 'repaired', report: { score: 90 } }, '游客')
  assert.equal(user.getStats().total, 2)
})
test('演示中的中文金额可更新，报警时间不覆盖转账时间', () => {
  const info = {}
  updateCaseInfo(info, '我先投了1000元')
  assert.equal(info.amount, '1000元')
  updateCaseInfo(info, '我昨天陆续转了两万元进去')
  assert.equal(info.amount, '20000元')
  assert.equal(info.time, '昨天')
  updateCaseInfo(info, '今天已经报警了')
  assert.equal(info.time, '昨天')
  assert.equal(info.reported, true)
})
