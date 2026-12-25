import { EvalAgent } from './evaluation.js'
import { hasLLM, evalLLM } from './llm.js'
import { saveTrainingSession } from './user.js'
import { retrieveKnowledge } from './knowledge.js'

// 规则报告先保存；模型结果验证后替换同一快照。重复结束不会产生重复记录。
export async function finalizeTraining(options) {
  const { id, owner, createdAt, scene, sceneType, events, messages, extraMistakes = [], canUpdate = () => true, evaluationContext = '' } = options
  const history = messages.map(m => ({ role: m.role === 'user' ? 'user' : 'assistant', content: (m.role === 'user' || !m.name ? '' : m.name + '：') + m.text }))
  const baseline = { ...EvalAgent.buildReport(scene, sceneType, events), sessionId: id, createdAt, sources: retrieveKnowledge(scene + ' 诈骗 核实') }
  const makeSnapshot = report => {
    const combined = [...extraMistakes, ...(report.mistakes || [])]
    const seen = new Set()
    const mistakes = combined.filter(m => { const k = m.eventId || m.text || m.sceneDesc; if (!k || seen.has(k)) return false; seen.add(k); return true }).map((m, i) => ({
      ...m, id: id + '_m' + i, sessionId: id, scene, sceneType, icon: sceneType === 'multi' ? '🕸️' : '⚠️',
      time: createdAt, status: '待巩固', law: '依据：公安机关公开反诈提醒；具体法律适用请向正规法律服务渠道核实。'
    }))
    return { id, createdAt, report: { ...report, mistakes }, messages: messages.slice(), mistakes }
  }
  let snapshot = makeSnapshot(baseline)
  let saved = saveTrainingSession(snapshot, owner)
  if (hasLLM() && history.some(h => h.role === 'user')) {
    const result = await evalLLM({ sceneName: scene, sceneType, history, baseline, evaluationContext })
    if (!canUpdate()) return { report: snapshot.report, saved }
    if (result.ok) {
      snapshot = makeSnapshot({ ...baseline, ...result.report, sessionId: id })
      saved = saveTrainingSession(snapshot, owner)
    }
  }
  return { report: snapshot.report, saved }
}
