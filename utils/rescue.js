// 逐项补全事实，已知内容可修正，未说明的内容不预填成真实案情。
import { retrieveKnowledge } from './knowledge.js'

function amountNumber(token) {
  if (/^[\d,.]+$/.test(token)) return Number(token.replace(/,/g, ''))
  const digits = { 零: 0, 一: 1, 二: 2, 两: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9 }
  const units = { 十: 10, 百: 100, 千: 1000 }
  let total = 0, part = 0, digit = 0
  for (const char of token) {
    if (char in digits) digit = digits[char]
    else if (char in units) { part += (digit || 1) * units[char]; digit = 0 }
    else if (char === '万') { total += (part + digit || 1) * 10000; part = 0; digit = 0 }
  }
  return total + part + digit
}

export function updateCaseInfo(info, text) {
  const t = String(text || '')
  if (/还没报|尚未报|未报案|未报警|没报案|没有报警|不曾报警/.test(t)) info.reported = false
  else if (/已报警|已经报|报过警|报过案|报了警|报了案|打过110|做完笔录|受案回执/.test(t)) info.reported = true
  if (/没(?:有)?转|未转|还没付|没付款|未付款|尚未转|没有损失|没被骗到钱/.test(t)) { info.transferred = false; info.amount = '尚未转账' }
  else if (/(?:已|刚|先|陆续|又|我)(?:经|刚|才)?(?:转|付|汇|投|充)|损失|被骗.{0,5}(?:元|块|万)/.test(t)) info.transferred = true
  const money = t.match(/(?:转(?:了|出|过|账)?|损失(?:了)?|被骗(?:了)?|投入(?:了)?|投了|付了|汇了|充值(?:了)?)[约共\s]*([\d,一二三四五六七八九十百千万零两]+(?:\.\d+)?)\s*(万元|千元|万|千|元|块)/)
  const standalone = t.match(/^[约\s]*([\d,一二三四五六七八九十百千万零两]+(?:\.\d+)?)\s*(万元|千元|万|千|元|块)[\s。]*$/)
  const match = money || standalone
  if (match) {
    const amount = amountNumber(match[1]) * (/^万/.test(match[2]) ? 10000 : /^千/.test(match[2]) ? 1000 : 1)
    if (Number.isFinite(amount)) info.amount = amount + '元'
    if (money) info.transferred = true
  }
  const when = t.match(/(?:刚刚|刚才|今天|昨天|前天|上周|上个月|半小时(?:前)?|[\d一二三四五六七八九十两]+\s*(?:分钟|小时|天|周|个月)前)/)
  if (when && (/转|汇|付|投|被骗|损失|发生|提现/.test(t) || t.replace(/[。！!\s]/g, '') === when[0])) info.time = when[0]
  if (/(?:没|未|不曾|没有).{0,4}(?:共享|远程)/.test(t)) info.shared = false
  else if (/(?:开|用|进行|共享过|开启过).{0,6}(?:共享|远程)|共享过屏幕/.test(t)) info.shared = true
  const types = [
    [/刷单|返利|做任务/, '刷单返利'], [/客服|退款|理赔/, '冒充客服退款'],
    [/公检法|检察院|安全账户/, '冒充公检法'], [/网恋|杀猪盘|交友/, '杀猪盘'],
    [/贷款|额度|解冻金/, '网络贷款诈骗'], [/招聘|求职|HR|面试|入职/, '求职诈骗'],
    [/投资|理财|炒股|导师/, '虚假投资理财'], [/熟人|领导|亲戚|借钱/, '冒充熟人借钱']
  ]
  const hit = types.find(([re]) => re.test(t))
  if (hit) info.type = hit[1]
  return info
}

export const RescueAgent = {
  createSession() { return { stage: 0, info: { reported: null, transferred: null }, turns: 0 } },
  opening() {
    return ['先暂停付款，不再提供验证码或密码；若已经转账，请立即联系银行或支付平台官方客服，并拨打110报警，无需等聊完。', '请描述发生了什么。只需说大致经过，不要发送真实账号、密码、验证码或身份证号。']
  },
  reply(session, text) {
    const short = String(text || '').trim()
    // “没有／已经报了”等短答只补充上一轮明确追问的字段。
    if (['transferred', 'reported', 'shared'].includes(session.pending)) {
      if (/^(?:没有|没|还没|尚未|未|否|不|没有过|没转过|还没报)[。！!\s]*$/.test(short)) session.info[session.pending] = false
      else if (/^(?:有|是|是的|已经|已经报了|报了|转了|有过|开过)[。！!\s]*$/.test(short)) session.info[session.pending] = true
      if (session.pending === 'transferred' && session.info.transferred === false) session.info.amount = '尚未转账'
    }
    const info = updateCaseInfo(session.info, text)
    session.turns = (session.turns || 0) + 1
    const sources = retrieveKnowledge(text + ' 报案 止付')
    const texts = []
    if (info.transferred === true && !session.urgentShown) {
      texts.push('你提到已经发生转账。请现在就联系银行或支付平台官方客服，并拨打110报警，说明收款方和交易信息，争取止付机会；不用等我问完。')
      session.urgentShown = true
    }
    if (/黑客|内部渠道|追款|追回.*(?:保证金|手续费)|(?:先交|支付).*追回/.test(text)) texts.push('不要向声称可以内部追款的人继续付费。请独立向办案机关、银行或正规法律服务渠道核实，不承诺追回。')
    if (!info.type) { session.pending = 'type'; texts.push('对方以什么身份联系你，要求你做什么？例如投资、刷单、退款或借款。') }
    else if (info.transferred === null || info.transferred === undefined) { session.pending = 'transferred'; texts.push('是否已经向对方转账？也可以直接说“尚未转账”。') }
    else if (info.transferred && !info.time) { session.pending = 'time'; texts.push('大概什么时候转的？请先报警和联系银行，不用为了回忆准确时间延误求助。') }
    else if (info.transferred && !info.amount) { session.pending = 'amount'; texts.push('大概转出了多少金额？无需提供完整卡号或交易密码。') }
    else if (info.reported === null || info.reported === undefined) { session.pending = 'reported'; texts.push('目前是否已经报警？若还没有，请尽快拨打110或到就近公安机关报案。') }
    else if (info.shared === undefined) { session.pending = 'shared'; texts.push('是否曾开启屏幕共享或远程控制？只说明“有／没有”，不要发凭证内容。') }
    else { session.pending = ''; texts.push(...this.plan(info)) }
    const ready = !!info.type && typeof info.transferred === 'boolean' && typeof info.reported === 'boolean' && (!info.transferred || !!(info.time && info.amount))
    return { texts, plan: ready, sources }
  },
  plan(info) {
    return [
      `已知情况：${info.type || '类型待核实'}；${info.amount || '金额待补充'}；${info.time || '时间待补充'}。未确认的信息请继续补充。`,
      info.transferred ? '先联系银行或支付平台官方客服，并向110或就近公安机关报案。保存原始聊天、转账凭证、收款方信息和平台信息，按官方要求补充材料。' : '目前尚未转账，请保持暂停，不向陌生人付款或提供敏感凭证，通过自己找到的官方渠道核实对方身份。',
      '止付和追查由相关机构依法处理，无法保证追回。保留证据，警惕付费追款；需要法律咨询可联系当地公共法律服务渠道。'
    ]
  }
}
