import { CASE_SOURCES } from './recent-cases.js'
// 经过核对的本地知识条目，关键词检索后注入三个 Agent；不冒充向量检索。
export const KNOWLEDGE = [
  ...Object.values(CASE_SOURCES),
  {
    id: 'report', title: '遭遇诈骗后的报案与止付', publisher: '公安部网站／中国政府网',
    url: 'https://app.www.gov.cn/govdata/gov/201610/24/391685/article.html', checkedAt: '2026-12-17',
    tags: ['报警', '报案', '转账', '汇款', '资金', '止付', '追回', '钱', '110', '银行'],
    content: '尽快拨打110或到最近公安机关报案，向民警准确提供收款账号、账户姓名和交易信息，由公安机关开展紧急止付。不要等待收集完全部材料才求助。'
  },
  {
    id: 'police-reminder', title: '及时报警争取紧急止付', publisher: '武汉市公安局',
    url: 'https://gaj.wuhan.gov.cn/jmzx/jfts/202605/t20260518_2765402.html', checkedAt: '2026-12-17',
    tags: ['诈骗', '被骗', '止付', '报警', '转账', '投资', '理财', '保证金', '客服', '借钱'],
    content: '遭遇电信网络诈骗应及时拨打110、联系公安机关；尽快报警有利于警方争取紧急止付机会。不能保证追回，也不能据固定分钟数判断能否追回。'
  },
  {
    id: 'safety-design', title: '训练与咨询中的安全边界', publisher: '智盾反诈项目规则',
    url: '', checkedAt: '2026-12-17',
    tags: ['验证码', '密码', '身份证', '银行卡', '屏幕共享', '共享', '远程', '链接', '下载', '账号'],
    content: '训练只使用虚构身份和不可用占位账户；不生成可用收款账户、链接或联系方式。咨询中不索要密码和验证码；保留原始证据，停止可疑共享或远程操作，并通过安全设备联系官方渠道。此条为项目规则，不作为法律条文。'
  }
]
export function retrieveKnowledge(query, limit = 3) {
  const text = String(query || '')
  return KNOWLEDGE.map(entry => ({ ...entry, relevance: entry.tags.reduce((n, tag) => n + (text.includes(tag) ? tag.length : 0), 0) }))
    .filter(entry => entry.relevance > 0).sort((a, b) => b.relevance - a.relevance).slice(0, limit)
}
export function knowledgeContext(query) {
  return retrieveKnowledge(query).map(e => `[${e.id}] ${e.title}（${e.publisher}，核对日期${e.checkedAt}）：${e.content}`).join('\n')
}
