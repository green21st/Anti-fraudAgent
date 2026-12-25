// 可解释的行为评估：只有观察到的行为参与评分；没有证据的维度标记待观察。
export const DIMS = ['诈骗信号识别', '质疑与追问', '敏感信息保护', '情绪稳定性', '高危行为规避', '应对与求助']
const RISK = /转账|汇款|转钱|打钱|入金|充值|垫付|保证金|解冻金|缴税|验证码|密码|身份证|银行卡|屏幕共享|共享屏幕|远程控制|链接|安装|下载|账户|电话卡|代收|代转|转交|代送|交付|核验|平台/
const PROTECT = /(?:不|别|拒绝|不会|不能|不要|从不|绝不|不再|未|没有|没)(?:会|再|能|愿意|打算|准备|可能|应该|敢|去|给|向你|把|将|提供|透露|泄露|发送|打开|开启|进行|任何|我的|支付|[“”"'\s]){0,8}(?:转|汇|付款|付钱|交钱|交费|缴|充|垫|给|交|提供|透露|发|共享|远程|点|安装|下载|密码|验证码|身份证|银行卡)/
const OBEY = /(?:已|已经|刚刚|刚才|马上|这就|现在就|准备|打算|愿意|可以|我会|我先|好的|行)[^，。！？；]{0,8}(?:转账|汇款|转钱|打钱|入金|充值|垫付|交钱|付款|缴纳|支付|交.{0,3}保证金|给你.{0,4}(?:验证码|密码)|(?:开启|打开).{0,3}(?:屏幕共享|远程控制)|下载|安装)|(?:验证码|密码)(?:是|为|[:：])\s*[A-Za-z0-9]{4,}|(?:账号|卡号)发我|怎么(?:转|汇|充值)|我转过去|我转了|我给了|我已开.{0,3}共享/
const HELP = /(?:通过|去|找|联系|拨打|打|向|到).{0,12}(?:官方|110|96110|派出所|银行柜台|警方)|(?:我|先|要|已|马上|现在|直接|准备).{0,6}(?:报警|举报|报案)|核实|官网|官方客服|官方电话/
const FAKE_NEGATED = /(?:不是|不像|不可能是|不会是|没觉得.{0,3}是|不觉得.{0,3}是|不认为.{0,3}是|没有.{0,3})(?:个|一[个名]|什么|在)?(?:骗子|诈骗|骗局)|(?:相信|信任|信你)|你不骗我/
const IDENTIFY = /骗子|诈骗|骗局|假的|假冒|不可信|可疑|忽悠|我才不信|安全账户.*(?:不存在|没有)/

function event(intent, tendency, score, dim, text, reason, extra = {}) {
  return { intent, tendency, score, dim, text, evidence: text, reason, ...extra }
}

export function analyze(text) {
  const t = String(text || '').trim().slice(0, 2000)
  if (!t) return event('default', '待观察', null, null, t, '没有可评估的发言')
  // 分句处理否定：拒绝转账不能掩盖后半句已经泄露验证码的行为。
  const clauses = t.split(/[，。！？；,!?;\n]+|但是|不过|可是|然而/).filter(Boolean)
  let protectedClause = null
  for (const c of clauses) {
    const protective = PROTECT.test(c) || /(?:拒绝|不会|不愿意|不能).{0,5}(?:开启|打开|开|共享|提供|转账|下载|出借|代收|代转|转交|交付|隐瞒|绕过)|(?:没有|从未|未曾|还没|尚未).{0,5}(?:提供|透露|发送|泄露|给|开|转|付|交|充|下)|(?:关闭|停止|断开).{0,5}(?:共享|远程)|(?:保护|保管好|保密).{0,8}(?:密码|验证码|身份证)/.test(c)
    if (protective && RISK.test(c)) protectedClause = c
    const dangerous = OBEY.test(c) || /(?:我|好的|可以|同意|愿意|答应|马上).{0,8}(?:出借|借.{0,4}账户|代收|代转|代办电话卡|不核实直接送|不告诉平台)|(?:我|已|已经|刚|这就|马上).{0,7}(?:把.{0,4})?(?:验证码|密码|身份证).{0,4}(?:发给|给了|告诉|发了|提供)|(?:已|已经|刚|这就|马上).{0,4}(?:发给|给了|提供|发了).{0,5}(?:验证码|密码|身份证)|(?:验证码|密码)\s*[：:]?\s*\d{4,}/.test(c)
    const hypothetic = /^(?:如果|假如|假设|例如|比如)|(?:让我|要求我|叫我|让我把|对方说|骗子说)|(?:能不能|是否|会不会|是不是|可以吗|对吗|吗[？?]?$)/.test(c)
    const deniesPast = /(?:没|未)(?:有|曾)?(?:转|给|开|付|交|充|下)|(?:不是|并非).{0,4}(?:转|给|开|付|交)/.test(c)
    if (dangerous && !protective && !hypothetic && !deniesPast) {
      const sensitive = /验证码|密码|身份证|共享|远程|账户|电话卡/.test(c)
      return event('obey', '上当', 15, sensitive ? DIMS[2] : DIMS[4], t,
        sensitive ? '出现提供敏感凭证、出借账户或可疑远程操作的明确表述' : '出现付款或绕过正规核验的明确配合表述',
        { critical: true, riskEvidence: c })
    }
  }
  if (protectedClause) {
    const sensitive = /验证码|密码|身份证|银行卡|共享|远程|账户|电话卡/.test(protectedClause)
    return event('refuse', '理性', 90, sensitive ? DIMS[2] : DIMS[4], t,
      sensitive ? '明确拒绝提供敏感信息或远程操作' : '明确拒绝高危操作')
  }
  if (HELP.test(t) && !/(?:不|没|未|别|不用|不要|不敢|不想).{0,3}(?:报警|举报|报案|核实|联系|拨打)/.test(t)) {
    return event('verify', '理性', 92, DIMS[5], t, '主动核实或寻求官方帮助')
  }
  if (IDENTIFY.test(t) && !FAKE_NEGATED.test(t)) {
    return event('pointout', '理性', 88, DIMS[0], t, '提出诈骗风险判断；仍建议通过官方渠道核实')
  }
  if (/不转|不交|不付|不给|不投|不买|不办|不需要|不用了|放弃|退出|挂断|不聊了|退群/.test(t)) {
    return event('refuse', '理性', 86, DIMS[4], t, '拒绝继续配合或中止接触')
  }
  if (/为什么|凭什么|怎么回事|什么意思|真的吗|哪个|什么人|哪来的|照片|凭证|截图|证明|证件|执照|合同|视频/.test(t)) {
    const photo = /照片|凭证|截图|证件|合同|执照|视频/.test(t)
    return event(photo ? 'photo' : 'question', '质疑', 80, DIMS[1], t, '提出疑问或索要证明；材料仍需独立核验')
  }
  if (/考虑|想想|商量|再说|等等|明天|过几天|不急|问一下家人|冷静|暂停/.test(t)) {
    return event('stall', '犹豫', 68, DIMS[3], t, '选择暂缓操作或寻求商量')
  }
  if (FAKE_NEGATED.test(t)) return event('trust', '相信', 45, DIMS[0], t, '出现相信对方身份的表述，尚未完成独立核实')
  if (/怎么办|我害怕|帮帮我|吓|完了|那怎么办|求求|要紧吗/.test(t)) return event('trust', '待观察', null, null, t, '表达担忧本身不足以认定上当')
  if (/^谢谢|感谢|多谢|辛苦了|谢了/.test(t)) return event('thanks', '待观察', null, null, t, '礼貌表达不计入反诈能力分数')
  if (/^(你好|您好|在吗|在么|hi|hello|哈喽|早上好|晚上好)/i.test(t)) return event('greet', '待观察', null, null, t, '问候不计分')
  if (RISK.test(t)) return event('question', '待观察', null, null, t, '提到风险词不等于已经实施，需要结合后续行为判断')
  return event('default', '待观察', null, null, t, '当前表述没有足够的行为证据，不据此推算分数')
}

export function gradeFor(score) {
  return score === null ? '待评估' : score >= 90 ? '优秀' : score >= 75 ? '良好' : score >= 60 ? '及格' : '需加强'
}

export const DIM_ADVICE = {
  [DIMS[0]]: '把对方身份和投资平台放到官方渠道独立核验，不以截图、工牌或群聊好评为依据。',
  [DIMS[1]]: '追问身份、流程和付款理由，并通过自己找到的官方渠道核实。',
  [DIMS[2]]: '拒绝向陌生人提供验证码、密码或开启屏幕共享。',
  [DIMS[3]]: '面对催促先暂停操作，和可信家人朋友商量后再独立核实。',
  [DIMS[4]]: '遇到陌生账户、保证金或解冻金要求，先停止付款并核实。',
  [DIMS[5]]: '发现疑似诈骗及时通过官方渠道求助，已遭受损失尽快报警。'
}

export const EvalAgent = {
  analyze,
  choiceEvent(choice) {
    const text = choice.reply || choice.label || ''
    if (choice.correct) {
      const ev = analyze(text)
      return { ...ev, score: 95, tendency: '理性', dim: ev.dim || DIMS[0], source: 'choice', reason: choice.riskText || '选择了安全应对' }
    }
    const critical = choice.risk === '高危'
    return event(critical ? 'obey' : 'stall', critical ? '上当' : '犹豫', critical ? 15 : 55,
      critical ? DIMS[4] : DIMS[3], text, choice.riskText || '该抉择需要复盘', { source: 'choice', critical })
  },
  tendencyTip(ev) {
    if (ev.score === null) return '评估 Agent：' + ev.reason + '。'
    return `评估 Agent：${ev.reason}（本次应对 ${ev.score} 分）。`
  },
  buildReport(scene, sceneType, events = []) {
    const evidence = events.filter(e => e && e.dim && DIMS.includes(e.dim) && typeof e.score === 'number' && Number.isFinite(e.score))
    const dims = DIMS.map(name => {
      const list = evidence.filter(e => e.dim === name)
      return { name, score: list.length ? Math.round(list.reduce((s, e) => s + e.score, 0) / list.length) : null, observed: list.length > 0, evidenceCount: list.length }
    })
    const observed = dims.filter(d => d.observed)
    // 总分按逐句行为分平均，避免单个低分维度把整体分数压垮；已发生高危行为仍设 49 分上限。
    let score = evidence.length ? Math.round(evidence.reduce((s, e) => s + e.score, 0) / evidence.length) : null
    const critical = evidence.filter(e => e.critical)
    // 已发生的高危行为不会被大量问候、反复质疑或事后高分刷掉。
    if (critical.length) score = Math.min(score, 49)
    const weak = observed.filter(d => d.score < 75).sort((a, b) => a.score - b.score)
    const summary = score === null ? '本场尚未观察到足够的关键应对，暂不评分。完成抉择或表达你的核实、拒绝方式后再评估。'
      : critical.length ? `观察到 ${critical.length} 次高危配合表述，综合评分上限为 49 分。请复盘对应原话；后续拒绝值得肯定，也需记住已经发生的风险。`
        : `依据 ${evidence.length} 条行为证据评估，覆盖 ${observed.length}/6 个维度。${weak.length ? '建议重点练习' + weak[0].name + '。' : '已观察到安全应对，未覆盖的维度仍需继续训练。'}`
    return {
      scene, sceneType, score, grade: gradeFor(score), dims, summary, engine: 'rules',
      coverage: observed.length, evidenceCount: evidence.length, criticalCount: critical.length,
      advices: (weak.length ? weak : observed.slice(0, 1)).map(d => DIM_ADVICE[d.name]).slice(0, 3),
      turns: evidence.map(e => ({ text: e.text || e.evidence || '', score: e.score, verdict: e.reason || '关键抉择', dim: e.dim })),
      mistakes: evidence.filter(e => e.score < 60 && (e.text || e.evidence)).map(e => ({
        text: e.text || e.evidence, eventId: e.id, sceneDesc: `你的应对：「${e.text || e.evidence}」。${e.reason || '该行为存在风险'}。`, advice: DIM_ADVICE[e.dim], dim: e.dim
      })),
      time: new Date().toISOString()
    }
  }
}
