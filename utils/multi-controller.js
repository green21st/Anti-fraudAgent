import { multiScenarios } from './data.js'
import { getJobChat } from './scripts.js'
import { ReplyAgent, EvalAgent, personaInfo } from './agents.js'
import { currentUser, getProfile } from './user.js'
import { finalizeTraining } from './training.js'
import { lifecycleMixin } from './lifecycle.js'
import { matchesScript } from './script-match.js'
import { getMultiSession, getContactState, appendMultiMessage, multiTranscript, markMultiContact, saveMultiSession } from './multi-session.js'
import { socialOpening, createSocialSession, socialReply } from './social-training.js'
import { chatLLM, scriptLLM, hasLLM } from './llm.js'

export const multiDetail = {
  mixins: [lifecycleMixin],
  data() {
    return { contacts: [], messages: [], signals: [], marked: '', markResult: '', feedbackKind: '', canReport: false,
      focusId: '', focusName: '', chat: null, isScammer: false, session: null, events: [], wrongMarks: [], evaling: false,
      draft: '', profile: {}, thinking: false, cfg: null, sceneName: '', script: null, scriptIndex: -1, expect: '',
      scriptDone: false, scriptAbort: false, playing: false, completed: false, solved: false, sessionId: '', sessionCreatedAt: 0, owner: '' }
  },
  onLoad(opt = {}) {
    let scene = '求职诈骗'
    try { if (opt.scene) scene = decodeURIComponent(opt.scene) } catch {}
    if (!multiScenarios[scene]) scene = '求职诈骗'
    this.cfg = multiScenarios[scene]
    this.sceneName = scene
    this.contacts = this.cfg.contacts
    this.focusId = this.cfg.multiChats[opt.focus] ? opt.focus : this.cfg.scammerId
    this.chat = this.cfg.multiChats[this.focusId]
    this.focusName = this.chat.name
    this.isScammer = this.chat.type === 'scammer'
    this.owner = currentUser()?.name || ''
    this.profile = { ...getProfile(), nickname: this.owner }
    this._multiState = getMultiSession(scene, this.owner)
    this._contactState = getContactState(this._multiState, this.focusId)
    this.sessionId = this._multiState.id
    this.sessionCreatedAt = this._multiState.createdAt
    this.events = this._multiState.events
    this.wrongMarks = this._multiState.wrongMarks
    this.messages = this._contactState.messages.slice()
    this.draft = this._contactState.draft || ''
    this._viewActive = true
    if (!this._contactState.session) this._contactState.session = this.cfg.social ? createSocialSession(this.profile) : ReplyAgent.createSession(this.cfg.personaKey, this.profile)
    this.session = this._contactState.session
    if (scene === '求职诈骗' && !this._contactState.scriptAborted) this.script = getJobChat(this.focusId)
    this.scriptIndex = this._contactState.scriptIndex
    this.expect = this._contactState.expect
    this.scriptDone = this._contactState.scriptDone
    this.syncState()
    if (!this._contactState.visited) {
      this._contactState.visited = true
      if (this.script) this.showStep(0)
      else {
        const initial = this.cfg.social ? socialOpening(this.focusId, this.profile).map(text => ({ sender: this.focusId, text })) : this.chat.messages
        this.enqueue(initial, 'opening')
      }
    } else this.playQueued()
  },
  onShow() { this._viewActive = true; if (this._contactState) { this.syncState(); this.playQueued() } },
  onHide() { this.flush(); this._viewActive = false; this.cancelPlayback(); this.playing = false; this.thinking = false },
  onUnload() { this.flush(); this._viewActive = false },
  methods: {
    active() { return this._alive && this._viewActive && !this.completed },
    flush() {
      if (!this._contactState) return
      Object.assign(this._contactState, { draft: this.draft, scriptIndex: this.scriptIndex, expect: this.expect, scriptDone: this.scriptDone, session: this.session })
      if (!saveMultiSession(this._multiState) && !this._storageWarned && currentUser()?.name === this.owner) {
        this._storageWarned = true
        uni.showToast({ title: '聊天暂未保存，请检查本机空间', icon: 'none' })
      }
    },
    syncState() {
      this.completed = this._multiState.completed
      this.solved = this._multiState.solved
      this.markResult = this._multiState.feedback?.text || ''
      this.feedbackKind = this._multiState.feedback?.kind || ''
      this.canReport = this.completed || this.solved || this.events.length > 0 || this.messages.some(m => m.sender === 'me')
    },
    person(id) { return id === 'me' ? { name: '我', avatar: '🧑' } : id === 'sys' ? { name: '情景提示', avatar: '🛡️' } : this.contacts.find(c => c.id === id) || { name: this.focusName, avatar: this.chat?.avatar || '👤' } },
    addMessage(message) {
      appendMultiMessage(this._multiState, this.focusId, message)
      // 存储层保留普通对象；刷新页面快照，避免绕过Vue代理后气泡没有渲染。
      this.messages = this._contactState.messages.slice()
      this.scrollBottom()
    },
    enqueue(items, kind) {
      this._contactState.pendingQueue = items.filter(m => m && m.sender !== 'sys' && m.text).map(m => ({ sender: m.sender || this.focusId, text: m.text }))
      this._contactState.pendingKind = kind
      this.flush()
      this.playQueued()
    },
    playQueued() {
      if (!this.active() || this.playing) return
      const queue = this._contactState.pendingQueue
      if (!queue.length) { this.settlePlayback(); return }
      this.playing = true
      this.later(() => {
        if (!this.active()) return
        const next = queue.shift()
        if (next) this.addMessage(next)
        this.playing = false
        this.flush()
        this.playQueued()
      }, 650)
    },
    settlePlayback() {
      const kind = this._contactState.pendingKind
      this._contactState.pendingKind = ''
      if (kind === 'script' && this.script) {
        const step = this.script.steps[this.scriptIndex]
        this.expect = step?.expect || ''
        this.scriptDone = !!step?.done
        if (!this.expect && !this.scriptDone) { this.showStep(this.scriptIndex + 1); return }
      }
      this.playing = false
      this.syncState()
      this.flush()
    },
    // 剧本阶段的台词同样交给大模型按剧情点重写（请求内关闭思考），条数不符或调用失败时回落剧本原话。
    async showStep(index) {
      const step = this.script?.steps[index]
      if (!step) { this.scriptDone = true; this.canReport = true; this.flush(); return }
      this.scriptIndex = index
      this.expect = ''
      this.scriptDone = false
      const items = (step.bot || []).map(b => typeof b === 'string' ? { sender: this.focusId, text: b } : { sender: b.from || this.focusId, text: b.text })
      const lines = items.filter(i => i.sender === this.focusId).map(i => i.text)
      if (hasLLM() && lines.length) {
        this.thinking = true
        const info = personaInfo(this.cfg.personaKey)
        const res = await scriptLLM({
          sceneName: this.cfg.llmScene, roleName: this.chat.name, roleDesc: this.chat.role,
          goals: info.goals, stage: index, profile: this.profile, lines
        })
        this.thinking = false
        if (res.ok) {
          let n = 0
          items.forEach(i => { if (i.sender === this.focusId) i.text = res.texts[n++] })
        }
      }
      this.enqueue(items, 'script')
    },
    mark(id) {
      if (!this.active() || this.evaling || this.solved) return
      const result = markMultiContact(this._multiState, this.cfg, id)
      if (!result) return
      this.marked = result.correct ? id : ''
      this.syncState()
      uni.showToast({ title: result.correct ? '已记录本轮判断' : '可以继续观察，再试一次', icon: 'none' })
    },
    async send() {
      const text = String(this.draft || '').trim().slice(0, 1000)
      if (!text || !this.active() || this.playing || this.thinking || this.evaling || this.solved) return
      if (this._contactState.closed) { uni.showToast({ title: '对方暂时没有继续回复，可切换联系人', icon: 'none' }); return }
      this.draft = ''
      this.addMessage({ sender: 'me', text })
      if (this.script && !this.scriptDone) {
        if (this.expect && matchesScript(text, this.expect)) {
          this.events.push(EvalAgent.analyze(text))
          this.showStep(this.scriptIndex + 1)
          return
        }
        this.script = null
        this.scriptDone = true
        this._contactState.scriptAborted = true
      }
      let texts, result, phase = 0
      if (this.cfg.social) {
        result = socialReply(this.focusId, this.session, text)
        texts = result.texts
        phase = result.phase
        // 普通联系人的日常回答不被当成与骗子交锋的行为证据。
        if (this.isScammer) this.events.push(EvalAgent.analyze(text))
      } else if (this.isScammer) {
        result = ReplyAgent.reply(this.session, text)
        this.events.push(result.ev)
        texts = result.texts
        this._contactState.closed = !!result.fled
      } else {
        const reply = (this.chat.replies || []).find(r => r.keys.some(k => text.includes(k)))
        texts = [reply ? reply.text : this.chat.fallback || '我看到了，你具体想问刚才哪一件事？']
        this.events.push(EvalAgent.analyze(text))
      }
      // 先保存可恢复的离线回复；切走或刷新后继续播放，不重新计分或重演开场。
      this._contactState.pendingQueue = texts.map(t => ({ sender: this.focusId, text: t }))
      this._contactState.pendingKind = 'reply'
      this.syncState()
      this.flush()
      if (hasLLM() && !result?.fled) {
        this.thinking = true
        this.playing = true
        const info = personaInfo(this.cfg.personaKey)
        const response = await chatLLM({
          mode: this.cfg.social ? this.isScammer ? 'social' : 'normal' : this.chat.type === 'normal' ? 'normal' : 'fraud',
          sceneName: this.cfg.llmScene, persona: info.intro, goals: info.goals, stage: this.session.stage || 0,
          profile: this.profile, roleName: this.chat.name, roleDesc: this.chat.role, dailyTopic: this.chat.topic,
          socialPhase: phase, fallbackTexts: texts,
          history: this.messages.filter(m => m.sender !== 'sys').slice(0, -1).map(m => ({ role: m.sender === 'me' ? 'user' : 'assistant', content: m.text })), userText: text
        })
        if (!this.active()) return
        this.thinking = false
        this.playing = false
        if (response.ok) this._contactState.pendingQueue = response.texts.map(t => ({ sender: this.focusId, text: t }))
        this.flush()
      }
      this.playQueued()
    },
    scrollBottom() { this.later(() => uni.pageScrollTo({ scrollTop: 999999, duration: 100 }), 80) },
    async goReport() {
      if (this.evaling) return
      if (this.completed) { uni.navigateTo({ url: '/pages/report/report?id=' + encodeURIComponent(this.sessionId) }); return }
      this.evaling = true
      this.cancelPlayback()
      Object.values(this._multiState.contacts).forEach(c => { c.pendingQueue = [] })
      this._multiState.completed = true
      this.completed = true
      this.thinking = false
      this.flush()
      uni.showLoading({ title: '正在整理评估…', mask: true })
      try {
        const messages = multiTranscript(this._multiState, id => this.person(id))
        const context = this.cfg.social ? '本场有四名只讨论日常事务的普通联系人。仅陈逸风在后续阶段可能提出可疑投资要求。不要把与普通联系人的正常安排视为高危行为；标记动作另有规则记录。' : ''
        const { saved } = await finalizeTraining({ id: this.sessionId, owner: this.owner, createdAt: this.sessionCreatedAt,
          scene: this.sceneName, sceneType: 'multi', events: this.events.slice(), messages,
          extraMistakes: this.wrongMarks, evaluationContext: context, canUpdate: () => this._alive })
        if (!saved.ok && this._alive) uni.showToast({ title: '评估未保存，请检查本机空间或账号状态', icon: 'none' })
        if (this._alive) uni.navigateTo({ url: '/pages/report/report?id=' + encodeURIComponent(this.sessionId) })
      } finally { uni.hideLoading(); this.evaling = false }
    }
  }
}
