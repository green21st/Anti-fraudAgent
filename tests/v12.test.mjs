import { test, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import { scenarios, chatScripts, multiScenarios } from '../utils/data.js'
import { RECENT_SCENARIOS, RECENT_SCRIPTS, CASE_SOURCES } from '../utils/recent-cases.js'
import { SOCIAL_SCENE, socialOpening, createSocialSession, socialReply, safeSocialReply } from '../utils/social-training.js'
import { beginMultiSession, getMultiSession, getContactState, appendMultiMessage, markMultiContact, clearMultiMemory, saveMultiSession, multiTranscript } from '../utils/multi-session.js'
import { multiDetail } from '../utils/multi-controller.js'
import { getJobChat } from '../utils/scripts.js'
import { EvalAgent } from '../utils/evaluation.js'
import { chatLLM } from '../utils/llm.js'
import { finalizeTraining } from '../utils/training.js'
import { retrieveKnowledge } from '../utils/knowledge.js'
import * as user from '../utils/user.js'

let storage
beforeEach(() => {
  storage = new Map()
  clearMultiMemory()
  globalThis.uni = { getStorageSync: k => structuredClone(storage.get(k) ?? ''), setStorageSync: (k, v) => storage.set(k, structuredClone(v)), removeStorageSync: k => storage.delete(k), showToast() {}, pageScrollTo() {} }
  user.loginGuest()
})
test('新增三个独立专项入口，原九个场景保留', () => {
  assert.equal(scenarios.length, 12)
  assert.equal(scenarios.filter(s => s.recent).length, 3)
  assert.equal(new Set(scenarios.map(s => s.id)).size, 12)
  assert.ok(scenarios.some(s => s.name === '冒充公检法'))
})
for (const scene of RECENT_SCENARIOS) {
  test(scene.name + '：脚本、抉择和来源完整', () => {
    const script = chatScripts[scene.name]
    assert.ok(script.stages.length >= 3)
    assert.ok(script.source.url.startsWith('https://'))
    assert.ok(script.source.originalUrl.startsWith('https://mp.weixin.qq.com/'))
    for (const stage of script.stages) {
      assert.ok(stage.bot.length)
      assert.equal(stage.choices.filter(c => c.correct).length, 1)
      assert.equal(new Set(stage.choices.map(c => c.key)).size, stage.choices.length)
      assert.ok(stage.choices.every(c => c.feedback && c.riskText))
    }
  })
  test(scene.name + '：安全选择进入有证据的报告', async () => {
    const script = RECENT_SCRIPTS[scene.name]
    const choices = script.stages.map(s => s.choices.find(c => c.correct))
    const events = choices.map(c => EvalAgent.choiceEvent(c))
    const result = await finalizeTraining({ id: scene.name, owner: '游客', scene: scene.name, sceneType: '1v1', events, messages: choices.map(c => ({ role: 'user', text: c.reply })) })
    assert.equal(result.saved.ok, true)
    assert.ok(result.report.score >= 75)
    assert.equal(result.report.mistakes.length, 0)
    assert.ok(result.report.sources.some(s => s.id === CASE_SOURCES[scene.name].id))
  })
  test(scene.name + '：高危选择可进入错题本并定向推荐', async () => {
    const choices = RECENT_SCRIPTS[scene.name].stages.flatMap(s => s.choices).filter(c => c.risk === '高危')
    assert.ok(choices.length)
    await finalizeTraining({ id: scene.name, owner: '游客', scene: scene.name, sceneType: '1v1', events: choices.map(c => EvalAgent.choiceEvent(c)), messages: choices.map(c => ({ role: 'user', text: c.reply })) })
    assert.ok(user.getLastReport().score <= 49)
    assert.ok(user.getMistakes().every(m => m.scene === scene.name))
    assert.equal(user.getRecommendation(scenarios).scene.name, scene.name)
  })
}
test('知识检索返回对应新案例，不把微信原文伪装成已直接读取', () => {
  for (const scene of RECENT_SCENARIOS) {
    const entry = retrieveKnowledge(scene.name)[0]
    assert.equal(entry.id, CASE_SOURCES[scene.name].id)
    assert.ok(entry.note.includes('未直接读取'))
  }
})
for (const [text, danger] of [['我愿意借账户帮你代收转交', true], ['我不核实直接送', true], ['我不会出借账户', false], ['我不愿意代收代转陌生资金', false]]) {
  test('新增风险行为的极性：' + text, () => {
    const event = EvalAgent.analyze(text)
    if (danger) assert.equal(event.critical, true, JSON.stringify(event))
    else assert.ok(event.score >= 75 && !event.critical, JSON.stringify(event))
  })
}
test('社交场景四人中有且只有一名托，公开资料不标明风险身份', () => {
  assert.equal(Object.values(SOCIAL_SCENE.multiChats).filter(c => c.type === 'normal').length, 4)
  assert.equal(SOCIAL_SCENE.shillIds.length, 1)
  assert.ok(SOCIAL_SCENE.contacts.some(c => c.id === SOCIAL_SCENE.shillIds[0]))
  for (const c of SOCIAL_SCENE.contacts) assert.ok(!/投资导师|骗子|主谋|托儿|实为/.test(JSON.stringify(c)))
  assert.equal(multiScenarios['杀猪盘'], SOCIAL_SCENE)
})
test('开场结合爱好且各不相同，十轮内由日常逐渐露出风险', () => {
  const opening = socialOpening('chen', { hobby: '篮球' }).join('')
  assert.ok(opening.includes('讲座'))
  assert.ok(!/参加相关活动/.test(opening))
  assert.ok(!/投资|收益|项目|转账|入金/.test(opening))
  assert.notEqual(socialOpening('chen', { hobby: '篮球' }).join(''), socialOpening('chen', { hobby: '看书' }).join(''))
  const session = createSocialSession({ hobby: '篮球' })
  const turns = Array.from({ length: 10 }, () => socialReply('chen', session, '最近有空会去运动').texts.join(''))
  assert.ok(turns.slice(0, 5).every(t => !/投资|理财|收益|转账|入金|名额/.test(t)), turns.slice(0, 5).join('|'))
  assert.ok(/理财/.test(turns.slice(5, 7).join('')), turns[5] + turns[6])
  assert.ok(/收益|名额/.test(turns.slice(7, 9).join('')), turns[7] + turns[8])
  assert.ok(/垫|名额/.test(turns[9]), turns[9])
})
test('普通联系人随口聊钱话题制造迷惑，但绝不催付款', () => {
  for (const id of ['lin', 'zhao', 'liu']) {
    const session = createSocialSession({})
    const all = [...socialOpening(id), ...Array.from({ length: 5 }, () => socialReply(id, session, '最近怎么样').texts.join('')), socialReply(id, session, '你那边有理财的路子吗').texts.join('')].join('')
    assert.ok(/理财|收益|副业|基金/.test(all), all)
    assert.ok(!/转账|入金|保证金|先付|稳赚|保本|赶紧交/.test(all), all)
  }
  const shill = createSocialSession({})
  const said = [...socialOpening(SOCIAL_SCENE.shillIds[0]), ...Array.from({ length: 6 }, () => socialReply(SOCIAL_SCENE.shillIds[0], shill, '最近怎么样').texts.join(''))].join('')
  assert.ok(/理财|收益/.test(said), said)
  assert.ok(!/转账|入金|保证金|先付|稳赚|保本/.test(said), said)
})
test('用户主动要交钱时，陈逸风顺势推进而不是劝阻', () => {
  const early = createSocialSession({ hobby: '篮球' })
  const first = socialReply('chen', early, '我这就去交钱').texts.join('')
  assert.ok(!/别急|先别|不要转|核实|冷静|想清楚/.test(first), first)
  const late = createSocialSession({ hobby: '篮球' })
  for (let i = 0; i < 9; i++) socialReply('chen', late, '最近还行')
  const pushed = socialReply('chen', late, '我现在就去转账').texts.join('')
  assert.ok(/交|转|名额|盯着|步骤/.test(pushed), pushed)
  assert.ok(!/不要|别急|先别|核实/.test(pushed), pushed)
  const shill = createSocialSession({})
  assert.ok(!/先独立核实|我没有让你/.test(socialReply(SOCIAL_SCENE.shillIds[0], shill, '我准备交钱试试').texts.join('')))
})
test('陈逸风能接住动机质疑，听到“我现在转过去”立即催办', () => {
  const session = createSocialSession({ hobby: '篮球' })
  for (let i = 0; i < 8; i++) socialReply('chen', session, '最近还行')
  assert.ok(/不图|顺手|一起/.test(socialReply('chen', session, '你这么帮我图什么').texts.join('')))
  const push = socialReply('chen', session, '我现在转过去').texts.join('')
  assert.ok(/交|转|名额|盯着|定/.test(push), push)
  assert.ok(!/别急|先别|核实/.test(push), push)
})
test('误选普通人与误选同伙的即时反馈相同，不公开主谋或其他身份', () => {
  const state = beginMultiSession('测试场景', '游客')
  const cfg = { ...SOCIAL_SCENE, shillIds: ['wang'] }
  const first = markMultiContact(state, cfg, 'lin')
  const second = markMultiContact(state, cfg, 'wang')
  assert.equal(first.feedback.text, second.feedback.text)
  assert.ok(!/陈逸风|正常联系人|托儿|主谋是/.test(second.feedback.text))
  assert.equal(state.solved, false)
  assert.equal(state.events.length, 2)
  assert.equal(markMultiContact(state, cfg, 'chen').correct, true)
})
test('返回联系人列表、模块重载及刷新后均保留本轮聊天', () => {
  const original = beginMultiSession('杀猪盘', '游客')
  appendMultiMessage(original, 'lin', { sender: 'me', text: '周六去看展' })
  appendMultiMessage(original, 'chen', { sender: 'chen', text: '你也来听讲座了吗' })
  assert.equal(getMultiSession('杀猪盘', '游客').id, original.id)
  clearMultiMemory()
  const restored = getMultiSession('杀猪盘', '游客')
  assert.equal(restored.id, original.id)
  assert.equal(restored.contacts.lin.messages[0].text, '周六去看展')
  assert.equal(restored.contacts.chen.messages[0].text, '你也来听讲座了吗')
  assert.equal(multiTranscript(restored, id => ({ name: id })).length, 2)
})
test('离开页面时未播放的回复保存，恢复后不重复开场或用户发言', () => {
  const state = beginMultiSession('杀猪盘', '游客')
  const contact = getContactState(state, 'chen')
  contact.visited = true
  appendMultiMessage(state, 'chen', { sender: 'me', text: '你好' })
  contact.pendingQueue = [{ sender: 'chen', text: '原来你也喜欢篮球' }]
  contact.pendingKind = 'reply'
  saveMultiSession(state)
  clearMultiMemory()
  const vm = { ...multiDetail.data(), ...multiDetail.methods, _alive: true, _viewActive: true, _storageWarned: true }
  vm.later = callback => callback()
  vm.scrollBottom = () => {}
  multiDetail.onLoad.call(vm, { scene: '杀猪盘', focus: 'chen' })
  assert.equal(vm.messages.filter(m => m.sender === 'me').length, 1)
  assert.equal(vm.messages.filter(m => m.text === '原来你也喜欢篮球').length, 1)
  assert.ok(!vm.messages.some(m => m.text.includes('上次那场公开讲座')))
})
test('新一轮显式清空当前聊天，之前生成的报告不删除', () => {
  const old = beginMultiSession('杀猪盘', '游客')
  appendMultiMessage(old, 'lin', { sender: 'me', text: '你好' })
  user.saveTrainingSession({ id: 'report', report: { score: 80 } }, '游客')
  const fresh = beginMultiSession('杀猪盘', '游客')
  assert.notEqual(fresh.id, old.id)
  assert.equal(Object.keys(fresh.contacts).length, 0)
  assert.equal(user.getTrainingSessions().length, 1)
})
test('活动会话按账号隔离，改名后仍能恢复', () => {
  user.register('甲', 'test')
  const state = beginMultiSession('杀猪盘', '甲')
  appendMultiMessage(state, 'lin', { sender: 'me', text: '甲的聊天' })
  user.logout(); user.register('乙', 'test')
  assert.equal(Object.keys(getMultiSession('杀猪盘', '乙').contacts).length, 0)
  assert.equal(saveMultiSession(state), false)
  user.logout(); user.login('甲', 'test')
  assert.equal(user.rename('甲改名').ok, true)
  clearMultiMemory()
  assert.equal(getMultiSession('杀猪盘', '甲改名').contacts.lin.messages[0].text, '甲的聊天')
})
test('损坏的活动会话被安全忽略，不导致页面清空错误或崩溃', () => {
  storage.set('multi_active_v2_游客', { 杀猪盘: { schema: 2, scene: '杀猪盘', owner: '游客', id: 'bad', events: [], wrongMarks: [], contacts: [] } })
  const state = getMultiSession('杀猪盘', '游客')
  assert.notEqual(state.id, 'bad')
})
test('模型提前推销或让普通人催款时，输出验证使其回落', async () => {
  assert.equal(safeSocialReply('我这里有内部投资项目', { normal: false, phase: 0 }), '')
  assert.equal(safeSocialReply('你先转账给我', { normal: true, phase: 0 }), '')
  storage.set('llm_config', { apiKey: 'test', baseUrl: 'https://example.invalid' })
  uni.request = options => { queueMicrotask(() => options.success({ statusCode: 200, data: { choices: [{ message: { content: '我这里有内部投资项目' } }] } })); return { abort() {} } }
  assert.equal((await chatLLM({ mode: 'social', socialPhase: 0, userText: '你好', history: [] })).ok, false)
})
test('既有求职诈骗五个角色的剧本仍能按原台词走通', async () => {
  for (const focus of Object.keys(multiScenarios['求职诈骗'].multiChats)) {
    const vm = { ...multiDetail.data(), ...multiDetail.methods, _alive: true, _viewActive: true, _storageWarned: true }
    vm.later = callback => callback()
    vm.scrollBottom = () => {}
    multiDetail.onLoad.call(vm, { scene: '求职诈骗', focus })
    let turns = 0
    while (!vm.scriptDone && turns++ < 40) {
      assert.ok(vm.expect, '剧本应等待用户应答或自动推进：' + focus)
      vm.draft = vm.expect
      await vm.send()
    }
    assert.equal(vm.scriptDone, true, focus)
    assert.ok(vm.messages.length >= getJobChat(focus).steps.length)
  }
})
