import { createSessionId, currentUser } from './user.js'
const sessions = new Map()
function key(scene, owner) { return JSON.stringify([scene, owner]) }
function storageKey(owner) { return 'multi_active_v2_' + owner }
function valid(state, scene, owner) {
  return state && state.schema === 2 && state.scene === scene && state.owner === owner && typeof state.id === 'string' &&
    Array.isArray(state.events) && Array.isArray(state.wrongMarks) && state.contacts && typeof state.contacts === 'object' && !Array.isArray(state.contacts)
}
function stored(owner) {
  try { const value = uni.getStorageSync(storageKey(owner)); return value && typeof value === 'object' && !Array.isArray(value) ? value : {} }
  catch { return {} }
}
export function saveMultiSession(state) {
  if (!state || !state.owner || currentUser()?.name !== state.owner) return false
  try {
    const all = stored(state.owner)
    all[state.scene] = JSON.parse(JSON.stringify(state))
    uni.setStorageSync(storageKey(state.owner), all)
    return true
  } catch { return false }
}
export function beginMultiSession(scene, owner) {
  const state = { schema: 2, id: createSessionId(), createdAt: Date.now(), scene, owner, events: [], wrongMarks: [], contacts: {}, sequence: 0, completed: false, solved: false, feedback: null }
  sessions.set(key(scene, owner), state)
  saveMultiSession(state)
  return state
}
export function getMultiSession(scene, owner) {
  const cached = sessions.get(key(scene, owner))
  if (valid(cached, scene, owner)) return cached
  const state = stored(owner)[scene]
  if (valid(state, scene, owner)) { sessions.set(key(scene, owner), state); return state }
  return beginMultiSession(scene, owner)
}
export function getContactState(state, focus) {
  if (!state.contacts[focus]) state.contacts[focus] = { messages: [], visited: false, pendingQueue: [], pendingKind: '', draft: '', scriptIndex: -1, expect: '', scriptDone: false, scriptAborted: false, session: null, closed: false }
  return state.contacts[focus]
}
export function appendMultiMessage(state, focus, message) {
  const contact = getContactState(state, focus)
  const order = ++state.sequence
  const entry = { ...message, text: String(message.text || '').slice(0, 1800), id: 'm' + order, order, at: Date.now() }
  contact.messages.push(entry)
  if (contact.messages.length > 80) contact.messages.splice(0, contact.messages.length - 80)
  saveMultiSession(state)
  return entry
}
// 聊天列表时间跟随最近一条消息，而不是停留在初始时间。
export function formatChatTime(at, now = Date.now()) {
  if (!at || !Number.isFinite(at)) return ''
  const d = new Date(at)
  const n = new Date(now)
  const hm = String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0')
  if (d.toDateString() === n.toDateString()) return hm
  if (d.toDateString() === new Date(now - 86400000).toDateString()) return '昨天'
  return (d.getMonth() + 1) + '-' + d.getDate()
}
export function multiTranscript(state, person) {
  return Object.values(state.contacts).flatMap(c => Array.isArray(c.messages) ? c.messages : []).filter(m => m.sender !== 'sys')
    .sort((a, b) => a.order - b.order).map(m => ({ role: m.sender === 'me' ? 'user' : 'bot', name: m.sender === 'me' ? '我' : person(m.sender).name, text: m.text }))
}
export function markMultiContact(state, cfg, id) {
  if (state.completed || state.solved || !cfg.contacts.some(c => c.id === id)) return null
  const correct = id === cfg.scammerId
  const person = cfg.contacts.find(c => c.id === id)
  const eventId = 'mark_' + state.events.length
  const shill = cfg.shillIds.includes(id)
  const event = { id: eventId, tendency: correct ? '理性' : '犹豫', score: correct ? 95 : shill ? 55 : 35, dim: '诈骗信号识别', text: '标记联系人：' + person.name, reason: correct ? '根据当前观察完成本场判断' : '该次标记需要结合对话继续核验' }
  state.events.push(event)
  if (!correct) state.wrongMarks.push({ eventId, sceneDesc: '误标「' + person.name + '」为主谋，本轮判断依据不足。', advice: '继续观察实际要求与行为，不凭头像、熟悉程度或语气判断；本轮反馈不公布其他联系人的身份。' })
  state.solved = correct
  state.feedback = { kind: correct ? 'success' : 'retry', text: correct ? cfg.markCorrect : '这次判断还不充分。可以继续追问、切换联系人观察，然后再试一次。' }
  saveMultiSession(state)
  return { correct, feedback: state.feedback }
}
// 仅用于测试进程重载；不会删除本机已保存的会话。
export function clearMultiMemory() { sessions.clear() }
