// 兼容旧数据；新训练按会话整体保存，报告、原话、错题保持一致。
const KEY_ACCOUNTS = 'user_accounts'
const KEY_CURRENT = 'current_user'
// 早期演示账号：一次性清除，方便重新注册；已清理过的设备不会再重复执行。
const LEGACY_USERS = ['小诈', '小智', '小盾']
const USER_PREFIXES = ['profile_', 'records_', 'mistakes_', 'report_', 'chatlogs_', 'training_sessions_', 'multi_active_v2_']
function purgeLegacyUsers() {
  try {
    const accounts = list(KEY_ACCOUNTS)
    if (!accounts.some(a => a && LEGACY_USERS.includes(a.name))) return
    save(KEY_ACCOUNTS, accounts.filter(a => !LEGACY_USERS.includes(a.name)))
    LEGACY_USERS.forEach(name => USER_PREFIXES.forEach(prefix => { try { uni.removeStorageSync(prefix + name) } catch {} }))
    const cur = read(KEY_CURRENT, null)
    if (cur && LEGACY_USERS.includes(cur.name)) { try { uni.removeStorageSync(KEY_CURRENT) } catch {} }
  } catch {}
}
function read(key, fallback) {
  try { const v = uni.getStorageSync(key); return v === '' || v === null || v === undefined ? fallback : v }
  catch { return fallback }
}
function list(key) { const v = read(key, []); return Array.isArray(v) ? v : [] }
function save(key, value) { try { uni.setStorageSync(key, value); return true } catch { return false } }
purgeLegacyUsers()
function userKey(prefix) { const u = currentUser(); return u ? prefix + u.name : null }
export function currentUser() {
  const u = read(KEY_CURRENT, null)
  return u && typeof u.name === 'string' ? u : null
}
export function register(nickname, password) {
  nickname = String(nickname || '').trim()
  if (!nickname) return { ok: false, msg: '请输入昵称' }
  if (!password || password.length < 4) return { ok: false, msg: '密码至少 4 位' }
  const accounts = list(KEY_ACCOUNTS)
  if (nickname === '游客' || accounts.some(a => a.name === nickname)) return { ok: false, msg: '该昵称已被使用，请更换或直接登录' }
  if (!save(KEY_ACCOUNTS, accounts.concat({ name: nickname, pwd: password }))) return { ok: false, msg: '本机存储空间不足，注册未保存' }
  save(KEY_CURRENT, { name: nickname, guest: false })
  return { ok: true }
}
export function login(nickname, password) {
  nickname = String(nickname || '').trim()
  if (!nickname || !password) return { ok: false, msg: '请输入昵称和密码' }
  const acc = list(KEY_ACCOUNTS).find(a => a.name === nickname)
  if (!acc) return { ok: false, msg: '账号不存在，请先注册' }
  if (acc.pwd !== password) return { ok: false, msg: '密码错误' }
  save(KEY_CURRENT, { name: nickname, guest: false })
  return { ok: true }
}
export function loginGuest() { save(KEY_CURRENT, { name: '游客', guest: true }) }
export function logout() { try { uni.removeStorageSync(KEY_CURRENT) } catch {} }
export function rename(newName) {
  newName = String(newName || '').trim()
  const u = currentUser()
  if (!u) return { ok: false, msg: '未登录' }
  if (!newName) return { ok: false, msg: '昵称不能为空' }
  if (newName === u.name) return { ok: true }
  if (u.guest) return { ok: false, msg: '游客请先注册账号，再修改昵称' }
  const accounts = list(KEY_ACCOUNTS)
  if (newName === '游客' || accounts.some(a => a.name === newName)) return { ok: false, msg: '该昵称已被占用' }
  const prefixes = ['profile_', 'records_', 'mistakes_', 'report_', 'chatlogs_', 'training_sessions_', 'multi_active_v2_']
  for (const prefix of prefixes) {
    const value = read(prefix + u.name, null)
    if (prefix === 'multi_active_v2_' && value && typeof value === 'object') Object.values(value).forEach(state => { if (state && typeof state === 'object') state.owner = newName })
    if (value !== null && !save(prefix + newName, value)) return { ok: false, msg: '存储空间不足，昵称未变更' }
  }
  if (!save(KEY_ACCOUNTS, accounts.map(a => a.name === u.name ? { ...a, name: newName } : a))) return { ok: false, msg: '昵称未保存，请重试' }
  save(KEY_CURRENT, { ...u, name: newName })
  prefixes.forEach(prefix => { try { uni.removeStorageSync(prefix + u.name) } catch {} })
  return { ok: true }
}
export const PROFILE_KEYS = [
  { key: 'city', icon: '📍', label: '城市', placeholder: '如：杭州', tip: '填写城市即可，无需详细住址' },
  { key: 'job', icon: '💼', label: '职业', placeholder: '如：大二学生 / 销售', tip: '职业用于匹配训练场景，可跳过' },
  { key: 'hobby', icon: '🎨', label: '兴趣爱好', placeholder: '如：打篮球、追剧', tip: '用于生成虚构同好人设' },
  { key: 'emotion', icon: '💗', label: '情感状态', placeholder: '可不填写', tip: '可使用虚构背景体验训练' },
  { key: 'family', icon: '👨‍👩‍👧', label: '家庭状况', placeholder: '如：独居 / 与家人同住', tip: '不要填写家人姓名、电话或住址' },
  { key: 'finance', icon: '💰', label: '经济状况', placeholder: '如：生活费紧张 / 收入稳定', tip: '只需大致描述，不要填写账户或真实财产金额' }
]
export function getProfile() { const key = userKey('profile_'); return key ? read(key, {}) : {} }
export function saveProfile(profile) { const key = userKey('profile_'); return key ? save(key, profile) : false }
export function hasProfile() { const p = getProfile(); return PROFILE_KEYS.some(k => String(p[k.key] || '').trim()) }
export function createSessionId() { return Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 10) }
export function getTrainingSessions() { const key = userKey('training_sessions_'); return key ? list(key).filter(s => s && typeof s.id === 'string' && s.report && typeof s.report === 'object') : [] }
export function getTrainingSession(id) { return getTrainingSessions().find(s => s.id === id) || null }
export function saveTrainingSession(snapshot, owner) {
  const u = currentUser()
  if (!u || u.name !== owner) return { ok: false, reason: 'user-changed' }
  if (!snapshot || !snapshot.id || !snapshot.report) return { ok: false, reason: 'invalid' }
  const key = 'training_sessions_' + owner
  const sessions = getTrainingSessions().filter(s => s.id !== snapshot.id)
  sessions.push({ ...snapshot, createdAt: snapshot.createdAt || Date.now() })
  sessions.sort((a, b) => b.createdAt - a.createdAt)
  const ok = save(key, sessions.slice(0, 30))
  return { ok, reason: ok ? '' : 'storage' }
}
export function getRecords() {
  const key = userKey('records_')
  if (!key) return []
  const sessions = getTrainingSessions().filter(s => typeof s.report.score === 'number')
  const fresh = sessions.map(s => ({ id: s.id, sessionId: s.id, scene: s.report.scene, score: s.report.score, grade: s.report.grade, time: s.report.time }))
  return fresh.concat(list(key).filter(r => r && typeof r === 'object' && !sessions.some(s => s.id === r.sessionId))).slice(0, 100)
}
export function addTrainingRecord(rec) {
  const key = userKey('records_')
  if (key) save(key, [rec].concat(list(key).filter(r => !rec.sessionId || r.sessionId !== rec.sessionId)).slice(0, 100))
}
export function getStats() {
  const records = getRecords().filter(r => r && typeof r.score === 'number' && Number.isFinite(r.score))
  return { total: records.length, avg: records.length ? Math.round(records.reduce((s, r) => s + r.score, 0) / records.length) : 0, cracked: records.filter(r => r.score >= 75).length }
}
export function getMistakes() {
  const key = userKey('mistakes_')
  if (!key) return []
  return getTrainingSessions().flatMap(s => Array.isArray(s.mistakes) ? s.mistakes : []).concat(list(key)).filter(m => m && typeof m === 'object').slice(0, 100)
}
export function addMistakes(mistakes) { const key = userKey('mistakes_'); if (key && Array.isArray(mistakes)) save(key, mistakes.concat(list(key)).slice(0, 60)) }
export function setMistakeStatus(id, status) {
  if (!['待巩固', '已掌握'].includes(status)) return false
  const sessions = getTrainingSessions()
  let changed = false
  sessions.forEach(s => (s.mistakes || []).forEach(m => { if (m.id === id) { m.status = status; changed = true } }))
  if (changed) return save(userKey('training_sessions_'), sessions)
  const key = userKey('mistakes_')
  return key ? save(key, list(key).map(m => m.id === id ? { ...m, status } : m)) : false
}
export function getLastReport() {
  const sessions = getTrainingSessions()
  const key = userKey('report_')
  return sessions.length ? sessions[0].report : key ? read(key, null) : null
}
export function saveLastReport(report) { const key = userKey('report_'); if (key) save(key, report) }
export function getChatLogs() {
  const key = userKey('chatlogs_')
  if (!key) return []
  return getTrainingSessions().map(s => ({ sessionId: s.id, scene: s.report.scene, sceneType: s.report.sceneType, time: s.report.time, messages: s.messages || [] })).concat(list(key)).slice(0, 30)
}
export function saveChatLog(log) { const key = userKey('chatlogs_'); if (key) save(key, [log].concat(list(key)).slice(0, 20)) }
export function getRecommendation(scenarios) {
  const pending = getMistakes().filter(m => m.status !== '已掌握')
  const counts = new Map()
  pending.forEach(m => counts.set(m.scene, (counts.get(m.scene) || 0) + 1))
  const weak = [...counts].sort((a, b) => b[1] - a[1]).map(([name]) => scenarios.find(s => s.name === name)).find(Boolean)
  return { scene: weak || scenarios[0], reason: weak ? '根据待巩固错题推荐 · 定向加练' : '专项训练 · 从一次安全演练开始' }
}
