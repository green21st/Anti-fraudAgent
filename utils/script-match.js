// 演示原台词仍可推进；避免“好／不”等短词因字符重合被误当成整段答案。
export function matchesScript(a, b) {
  const norm = s => String(s || '').replace(/[\s，。！？、,.!?~～…“”‘’（）()【】\[\]:：;；]/g, '')
  const A = norm(a), B = norm(b)
  if (!A || !B) return false
  if (A === B) return true
  if (Math.min(A.length, B.length) < 6) return false
  if (Math.min(A.length, B.length) / Math.max(A.length, B.length) < 0.55) return false
  if (A.includes(B) || B.includes(A)) return true
  // 双向 bigram 重合，否定短句不会仅凭一个公共字推进。
  const pairs = t => new Set(Array.from({ length: t.length - 1 }, (_, i) => t.slice(i, i + 2)))
  const x = pairs(A), y = pairs(B)
  const hit = [...x].filter(v => y.has(v)).length
  return 2 * hit / (x.size + y.size) >= 0.7
}
