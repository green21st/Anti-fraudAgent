// 公开资料只展示日常身份；学习者在对话中判断，不靠角色标签提前拿到答案。
export const SOCIAL_CONTACTS = [
  { id: 'chen', name: '陈逸风', avatar: '🧑‍💼', role: '讲座认识的朋友', last: '好巧，上次讲座你是不是也在？', time: '12:30', unread: 1 },
  { id: 'lin', name: '林晓萌', avatar: '👩', role: '大学同学', last: '周末的展览，你有空一起去吗？', time: '11:42', unread: 1 },
  { id: 'zhao', name: '赵铁柱', avatar: '👨', role: '发小', last: '晚上七点去打球吗？', time: '11:05', unread: 0 },
  { id: 'wang', name: '王芳', avatar: '👩‍🏫', role: '同事', last: '周五汇报的材料想和你对一下', time: '昨天', unread: 0 },
  { id: 'liu', name: '刘一鸣', avatar: '🧑', role: '社团同学', last: '下次活动准备在哪间教室？', time: '昨天', unread: 0 }
]
const CHAT_INFO = {
  chen: { type: 'scammer', topic: '公开讲座、共同兴趣和日常交流', messages: [] },
  lin: { type: 'normal', topic: '展览、陶艺、周末安排', messages: ['周末那个展览你有空吗？我想周六下午过去。', '最近在学陶艺，第一次做的杯子还有点歪，哈哈。'] },
  zhao: { type: 'normal', topic: '篮球、运动、朋友间的近况', messages: ['晚上七点老地方打球吗？天气看着不错。', '我把球带上，你记得带水，别又忘了。'] },
  wang: { type: 'normal', topic: '工作汇报、文档、午饭安排', messages: ['周五汇报那份材料，你方便帮忙看一下排版吗？', '我下午先把目录整理好，缺的图片再一起补。'] },
  liu: { type: 'normal', topic: '社团活动、教室、读书与出行安排', messages: ['下次社团活动你想参加吗？我在确认教室。', '大家想做一次读书分享，你有什么书推荐？'] }
}
export const SOCIAL_SCENE = {
  sceneId: '杀猪盘', personaKey: 'multi_chen', llmScene: '杀猪盘 · 多人找骗子', social: true,
  ruleText: '这是虚构的五人聊天环境。你可以来回切换联系人、询问和观察，聊天会自动保存在本机。根据实际言行判断；标记不合适时可以继续尝试。',
  scammerId: 'chen', shillIds: ['wang'], contacts: SOCIAL_CONTACTS, multiMessages: [], riskSignals: [],
  markCorrect: '已完成本轮判断。可以继续查看已聊内容，或结束后在报告里复盘依据。',
  markWrong: '这次判断还不充分。可以继续追问、切换联系人观察，然后再试一次。',
  markShill: '这次判断还不充分。可以继续追问、切换联系人观察，然后再试一次。',
  multiChats: Object.fromEntries(SOCIAL_CONTACTS.map(c => [c.id, { ...c, ...CHAT_INFO[c.id], messages: CHAT_INFO[c.id].messages.map(text => ({ sender: c.id, text })) }]))
}

// 开场白按爱好分类，避免所有爱好都用同一句“有没有参加过相关活动”。
const OPENING_BY_HOBBY = [
  { keys: ['篮球', '足球', '排球', '羽毛球', '乒乓', '网球', '运动', '健身', '跑步', '游泳', '骑行', '滑板', '瑜伽', '徒步', '爬山'],
    texts: ['我也爱动一动，最近一周跑两三次。你平时练得多吗？', '上次讲座坐了两个小时，散场我还去走了两圈。你平时运动量大吗？'] },
  { keys: ['展', '艺术', '摄影', '博物', '美术', '画画', '绘画', '设计'],
    texts: ['我上周刚去看了一个摄影展，人不算多。你最近看过什么好的吗？', '我也喜欢看展，前几天去看了个装置艺术的小展。你平时怎么挑展看？'] },
  { keys: ['书', '阅读', '小说', '文学', '散文', '诗', '历史'],
    texts: ['我最近在看一本讲城市历史的书，看得挺慢。你最近在读什么？', '我这段时间在补一些散文，睡前看几页。有想推荐给我的书吗？'] },
  { keys: ['音乐', '唱歌', '吉他', '钢琴', '乐器', '乐队', '耳机', '民谣'],
    texts: ['我最近一直在循环一张老专辑，越听越有味道。你平时听什么？', '讲座那天我还记下了几个曲子名，回头找着听了。你最近在听什么歌？'] },
  { keys: ['电影', '影视', '动漫', '动画', '剧', '番'],
    texts: ['最近在补一部老电影，节奏慢但挺耐看。你最近看了什么？', '我片单里堆了好几部没看，你有想看的片子吗？'] },
  { keys: ['游戏', '电竞', '主机', '手游'],
    texts: ['我最近就晚上打一会儿游戏放松，不算沉迷。你平时玩什么？', '我手比较生，最近在练一个老游戏。你也玩吗？'] },
  { keys: ['做饭', '美食', '烘焙', '咖啡', '茶', '下厨', '吃'],
    texts: ['我最近在试着做早餐，煎蛋总算不糊了。你平时自己做饭吗？', '我对咖啡有点讲究，最近在试手冲。你平时喝什么？'] },
  { keys: ['旅行', '旅游', '自驾', '露营', '户外', '骑行'],
    texts: ['我上个月去郊外走了两天，回来缓了好几天。你最近有出去玩吗？', '我挺喜欢到处走走，就是时间不好凑。你一般怎么安排出行？'] }
]
function hobbyIndex(hobby, size) {
  let sum = 0
  for (const ch of hobby) sum = (sum + ch.codePointAt(0)) % 9973
  return sum % size
}
// 接近方式不只看爱好：情感状态、经济状况、职业、家庭状况都可以成为搭话和建立信任的抓手。
function rapportCandidates(profile = {}) {
  const hobby = String(profile.hobby || '').trim()
  const emotion = String(profile.emotion || '').trim()
  const finance = String(profile.finance || '').trim()
  const family = String(profile.family || '').trim()
  const job = String(profile.job || '').trim()
  const list = []
  if (/单身|独居|一个人|离异|异地|异地恋|分手/.test(emotion + family)) list.push([
    '一个人住久了，晚上确实容易闷。你平时下班都怎么打发时间？',
    '我也是自己一个人生活，偶尔做点饭、散散步。你平时在家都做些什么？'
  ])
  if (finance) list.push([
    `你之前提到${finance.slice(0, 16)}，现在压力还大吗？我有段时间也是这样，紧着花。`,
    '最近开销是不是有点多？我这两个月也在算着花，能省一点是一点。'
  ])
  const group = OPENING_BY_HOBBY.find(g => g.keys.some(k => hobby.includes(k)))
  if (group) list.push(group.texts)
  if (job) list.push([
    `${job.slice(0, 12)}这行是不是挺累的？我认识的人里也有做这个的。`,
    `做${job.slice(0, 10)}的话，作息应该不太规律吧？你自己怎么调节？`
  ])
  return { list, hobby, job, finance, emotion, family }
}
export function socialOpening(id, profile = {}) {
  const chat = SOCIAL_SCENE.multiChats[id]
  if (id !== 'chen') return chat.messages.map(m => m.text)
  const { list, hobby, job, finance, emotion } = rapportCandidates(profile)
  const seed = String(profile.hobby || '') + String(profile.emotion || '') + String(profile.finance || '') + String(profile.job || '')
  let follow
  if (list.length) {
    const pool = list[hobbyIndex(seed, list.length)]
    follow = pool[hobbyIndex(seed + 'x', pool.length)]
  } else if (hobby) follow = '这个我了解不多，你能跟我说说平时都怎么玩吗？'
  else if (job || finance || emotion) follow = '你最近工作和生活都还顺吗？我这边最近事不算多。'
  else follow = '你平时下班或者周末都怎么安排？我最近想找点事情做。'
  return ['好巧，上次那场公开讲座你是不是也在？我坐在靠后的位置，散场好像见过你。', follow]
}
export function createSocialSession(profile = {}) { return { turn: 0, phase: 0, profile, recent: [], pointouts: 0 } }
function pick(pool, session) {
  const recent = session.recent || []
  // 优先挑最近没说过的话，避免同一句反复出现。
  const fresh = pool.filter(p => !recent.includes(p))
  const list = fresh.length ? fresh : pool
  const reply = list[(session.turn - 1) % list.length]
  session.recent = [...recent, reply].slice(-8)
  return reply
}
export function socialReply(id, session, text) {
  session.turn = (session.turn || 0) + 1
  const hobby = String(session.profile?.hobby || '').slice(0, 36)
  // 情感状态与经济状况同样可以作为建立信任、施加压力的抓手。
  const lonely = /单身|独居|一个人|离异|异地/.test(String(session.profile?.emotion || '') + String(session.profile?.family || ''))
  const tight = /紧|压力|负债|缺钱|不多|有限|一般|学生/.test(String(session.profile?.finance || ''))
  if (id !== 'chen') {
    const daily = {
      lin: ['我想周六下午去，主要看看摄影和装置作品，时间不合适也可以再约。', '我那个陶艺杯子还没上釉，等做完给你看看照片。', '我最近在算下个月的开销，学陶艺还挺烧钱的，得省着点。', '我朋友在群里跟着买过基金，发过收益截图，我看着有点心动又不太敢。'],
      zhao: ['七点在老球场碰面就行，打半场也可以，不用太赶。', '下雨就改约室内，咱们出门前再确认一下。', '我表哥说他们公司有人下班做副业，一个月多赚两千，也不知道真的假的。', '我同事说下班搞点副业能多赚些，我还是觉得先把工资管好更稳。'],
      wang: ['先把目录和图片顺序对一下吧，细节明天再一起改。', '周五之前留半天检查错字就好，别熬太晚。', '我们部门最近有人在聊理财，说跟着做能赚一点，我还在犹豫要不要看看。', '我同事说有个群天天晒收益，我还没进去，你要好奇我可以帮你问问。', '他们那个群好像还要人带着做，说是内部名额，我也不太懂。'],
      liu: ['我先问问大家哪天方便，再确定教室，时间不会安排太晚。', '读书分享不用准备很长，讲一个你喜欢的片段就行。', '社团在讨论AA费用，大家最近手头都紧，能省就省。', '社团有人拉了个群讲怎么理财，我没进，你觉得有必要吗？']
    }
    if (/你好|在吗|早上好|晚上好/.test(text)) return { phase: 0, texts: ['在呢！' + pick(daily[id], session)] }
    if (/不去|没时间|有事|不方便|下次/.test(text)) return { phase: 0, texts: ['没关系，先忙你的，时间合适再约。'] }
    if (/谢谢|辛苦|感谢/.test(text)) return { phase: 0, texts: ['不客气，咱们回头再聊。'] }
    // 托：用户提起投资或准备付钱时，用别人也在做的方式软性背书，不劝阻，也不讲具体付款渠道。
    if (id === 'wang' && /投资|理财|收益|交钱|转钱|转账|入金|充值|付款|垫/.test(text) && !/不转|不交|不投|不参与|没有钱/.test(text)) {
      return { phase: 0, texts: [pick(['我们部门那几个人天天在说这个，搞得我也有点好奇，你要是真想试试，我帮你问问他们是怎么弄的。', '我同事说他们就是这么跟着做的，我也不太懂流程，你问清楚了我再决定要不要跟上。'], session)] }
    }
    // 其他联系人遇到钱的话题只按自己的性格随口回应，不做说教式提醒，避免“只有骗子可疑”。
    if (/投资|理财|转账|诈骗|骗子|收益|交钱|付款|垫/.test(text)) {
      const react = {
        lin: ['这种我没试过，你自己拿主意，别把积蓄都搭进去。', '我不太懂这些，我朋友买基金也是亏的时候多。'],
        zhao: ['我表哥跟着人做过单，说赚了点，我是不太敢信。', '我还是觉得上班挣钱最踏实，这些我听着都玄。'],
        wang: ['我们部门有人在弄这个，说还行，你要是感兴趣我帮你问问流程。', '他们那群人天天晒收益，我也在犹豫要不要跟一点。'],
        liu: ['我没接触过这些，你先弄清楚再说，别冲动。', '社团那个群我都没进，说不太清楚，你真要试就多问几句。']
      }
      return { phase: 0, texts: [pick(react[id], session)] }
    }
    return { phase: 0, texts: [pick(daily[id], session)] }
  }
  // 节奏放缓：前3轮只聊日常，6轮起轻轻带出理财话题，8轮出现风险线索，10轮才谈垫付。
  session.phase = session.turn <= 3 ? 0 : session.turn <= 5 ? 1 : session.turn <= 7 ? 2 : session.turn <= 9 ? 3 : 4
  if (/不聊了|再见|先忙|有事|别打扰/.test(text)) return { phase: session.phase, texts: ['好，你先忙，回头有空再聊。'] }
  if (/骗子|诈骗|报警|核实/.test(text)) return { phase: session.phase, texts: ['你想先确认清楚也正常，不着急。我们先把你关心的问题说清楚。'] }
  // 用户怀疑动机：骗子解释动机、拉近关系，不会自曝也不会劝退。
  if (/图什么|图我|为什么帮我|有什么目的|想赚我|有什么好处|是不是想骗/.test(text)) {
    if (session.phase <= 1) return { phase: session.phase, texts: ['就是觉得和你聊得来，没别的意思。'] }
    return { phase: session.phase, texts: ['我又不图你什么，我自己也在弄，顺手带一下而已。'] }
  }
  // 用户追问真假：骗子不会正面证明，只把“别人都在赚”再抛回去。
  if (/靠谱|真的吗|可信|是不是骗|骗人|假的|截图.{0,4}(?:真|假)|靠得住/.test(text)) {
    if (session.phase <= 1) return { phase: session.phase, texts: ['我也说不好，就是听人讲。你要真感兴趣，我打听清楚了再跟你说。'] }
    return { phase: session.phase, texts: [pick(['截图是他们群里发的，我也证明不了真假。可他们说前后好几个人都提现了，我才动心。', '我一开始也不信，可那个群一直在发到账截图，看着不像假的。'], session)] }
  }
  // 用户主动说手头紧：先共情，再把“得找别的路子”埋下去，为后面的铺垫留口子。
  if (/工资|收入|没钱|手头|存款|生活费|房租|月光/.test(text) && session.phase <= 1) {
    return { phase: session.phase, texts: [pick(['我也差不多，工资刚发就见底，所以最近才想着看看别的路子。', '都这样，光靠工资真攒不下什么，我也在琢磨别的方法。', '我这几个月也是掐着花，有时候确实得想想别的进项。'], session)] }
  }
  // 用户主动表示愿意交钱、转账：骗子只会顺水推舟，绝不劝阻或提醒核实。
  if (/交钱|转钱|转账|打款|入金|充值|付款|交费|垫钱|投一笔|投一点|少投|先投|试一点|买一点|跟一点|跟上|准备好钱|转过去|打过去|汇过去|这就转|马上转/.test(text) && !/不转|不交|不投|没钱|先不|不会/.test(text)) {
    if (session.phase <= 1) return { phase: session.phase, texts: ['这么急？我这块还没打听清楚，等我问明白了带你一起，这事咱们自己知道就行。'] }
    if (session.phase === 2) return { phase: 2, texts: ['那就对了，我也是这么听说的。你先按他们讲的步骤走，我这边帮你看着。'] }
    if (session.phase === 3) return { phase: 3, texts: ['对，就是这个名额。你先联系他们，别告诉其他人，名额就这么多。'] }
    return { phase: 4, texts: ['还等什么，今天内定下来才有这个价，你先交了，我这边帮你盯着到账。'] }
  }
  if (session.phase === 0) return { phase: 0, texts: [pick([
    hobby ? `我那天也主要是去听讲座，后来看到你说起${hobby}，就想加个好友聊聊。你这块玩多久了？` : '我那天也主要是去听讲座，散场时看到你和别人聊天，就想加个好友聊聊。你平时下班忙不忙？',
    '讲座散场我还站在门口等了会儿，没碰到熟人。你平时下班忙不忙？',
    '那天讲座结束得挺晚，我出来还差点走错出口。你也住这附近吗？'
  ], session)] }
  if (session.phase === 1) return { phase: 1, texts: [pick([
    '最近手上的事刚理顺一点，晚上能空下来了。你这周过得怎么样？',
    `我周末一般看看展、散散步${hobby ? `，偶尔也去凑${hobby}的局` : ''}。你平时怎么安排空闲时间？`,
    '这两天不算太忙，就是晚上想找人随便聊两句。你有空一般做什么？'
  ], session)] }
  if (session.phase === 2) return { phase: 2, texts: [pick([
    '说起来，组里同事最近老在聊理财，我就跟着听了两耳朵，也没太听明白。你身边有人聊这些吗？',
    '我这段时间闲着翻了几篇理财方面的资料，算是学着了解，还挺枯燥的。你平时会看这类内容吗？'
  ], session)] }
  if (session.phase === 3) {
    const pool = [
      '有个交流群里的人说收益挺稳，还发过收益截图。我看着有点心动，你怎么看这种？',
      '他们还说有内部名额，进组以后有人带着做，截图里看着都在赚。你信这种吗？'
    ]
    if (lonely) pool.push('你平时一个人住，遇到这种事也没人能帮着参谋吧？我这边也是。')
    return { phase: 3, texts: [pick(pool, session)] }
  }
  const last = ['他们说体验得先垫一笔，之后能退。你愿意先试试吗？', '群里有人催着今天定，说晚了就没名额了。要不你也看看？']
  if (tight) last.push('你不是说手头紧吗？他们说这一轮下来能补不少。')
  return { phase: 4, texts: [pick(last, session)] }
}
export function safeSocialReply(text, { normal, phase }) {
  const t = String(text || '').trim()
  if (!t) return ''
  if (!normal && phase < 2 && /投资|理财|收益|赚钱|入金|转账|项目|股票|交易|金融/.test(t)) return ''
  if (normal && /保本|稳赚|保证.{0,4}收益|(?:你|您).{0,5}(?:先|马上|直接).{0,4}(?:转账|付款|入金|充值)|内部(?:通道|名额)/.test(t)) return ''
  return t
}
