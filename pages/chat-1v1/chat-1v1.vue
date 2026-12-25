<template>
	<view class="page chat-page" :class="{ 'page--dark': isDark }">
		<nav-bar :title="sceneName" :dark="isDark" @toggle="toggleTheme" />

		<!-- 风险提示条 -->
		<view class="risk-banner">
			<text class="risk-text">{{ script.banner }}</text>
		</view>

		<view v-if="script.source" class="case-source">
            <text>案例更新 {{ script.source.publishedAt }} · 虚构改编</text>
            <text class="case-source-link" @tap="copyCaseSource">复制核对来源</text>
        </view>

        <!-- 聊天区域 -->
		<view class="chat-body">
			<view class="chat-list">
				<view v-for="(m, i) in messages" :key="i" :id="'m' + i">
					<!-- 系统/评估提示 -->
					<view v-if="m.type === 'tip'" class="tip-wrap">
						<view class="tip-box">
							<text class="tip-text">{{ m.text }}</text>
						</view>
					</view>

					<!-- 模拟转账卡片 -->
					<view v-else-if="m.type === 'card'" class="row row--left">
						<view class="avatar-circle avatar--bot">
						<text>📄</text>
						</view>
						<view class="transfer-card">
							<view class="transfer-head">
								<text class="transfer-title">💸 模拟演练 · 转账请求</text>
							</view>
							<text class="transfer-amount">¥{{ m.amount }}</text>
							<view class="transfer-row">
								<text class="transfer-label muted">卡号：{{ m.account }}</text>
							</view>
							<view class="transfer-row">
								<text class="transfer-label muted">户名：{{ m.owner }}</text>
							</view>
							<text v-if="m.done" class="transfer-done">{{ m.result }}</text>
						</view>
					</view>

					<!-- 普通气泡 -->
					<view
						v-else
						class="row"
						:class="m.type === 'user' ? 'row--right' : 'row--left'"
					>
						<view v-if="m.type !== 'user'" class="avatar-circle avatar--bot">
							<text>👤</text>
						</view>
						<view class="bubble" :class="m.type === 'user' ? 'bubble--user' : 'bubble--bot'">
							<text>{{ m.text }}</text>
						</view>
						<view v-if="m.type === 'user'" class="avatar-circle avatar--me">
							<text>🧑</text>
						</view>
					</view>
				</view>

				<!-- 对方正在输入… -->
				<view v-if="thinking" class="row row--left">
					<view class="avatar-circle avatar--bot">
						<text>👤</text>
					</view>
					<view class="bubble bubble--bot">
						<text class="typing-text">对方正在输入…</text>
					</view>
				</view>

				<!-- 用户抉择按钮 -->
				<view v-if="showChoices" class="choice-wrap">
					<view
						v-for="c in choices"
						:key="c.key"
						class="choice-btn"
						hover-class="press"
						@tap="answer(c.key)"
					>
						<text>{{ c.label }}</text>
					</view>
				</view>

				<!-- 训练结束：查看报告 -->
				<view v-if="finished" class="choice-wrap">
					<view class="report-btn" hover-class="press" @tap="goReport">
						<text class="report-text">{{ evaluating ? '正在生成评估…' : '📊 查看评估报告' }}</text>
					</view>
				</view>

				<view class="chat-end-space"></view>
			</view>
		</view>

		<!-- 输入栏 -->
		<view class="input-bar">
			<input
				v-model="draft"
				class="input"
				placeholder="输入你的应对话术…"
				confirm-type="send"
				@confirm="send"
			/>
			<view class="send-btn" hover-class="press" @tap="send">
				<text class="send-text">发送</text>
			</view>
			<view class="end-btn" hover-class="press" @tap="endTraining">
				<text class="end-text">结束</text>
			</view>
		</view>
	</view>
</template>

<script>
	import { chatScripts } from '@/utils/data.js'
	import { ReplyAgent, EvalAgent, personaInfo } from '@/utils/agents.js'
	import { currentUser, getProfile, createSessionId } from '@/utils/user.js'
	import { finalizeTraining } from '@/utils/training.js'
	import { lifecycleMixin } from '@/utils/lifecycle.js'
	import { chatLLM, scriptLLM, hasLLM } from '@/utils/llm.js'

	export default {
		mixins: [lifecycleMixin],
		data() {
			return {
				sceneName: '一对一训练',
				sceneKey: '冒充公检法',
				script: { banner: '', identify: '', stages: [] },
				messages: [],
				stageIdx: 0,
				playing: false,
				showChoices: false,
				finished: false,
				choices: [],
				correct: 0,
				total: 0,
				events: [],
				inputCount: 0,
				wrongPicks: [],
				session: null,
				profile: {},
				history: [],
				thinking: false,
				draft: '',
				evaluating: false,
				sessionId: '',
				sessionCreatedAt: 0,
				owner: ''
			}
		},
		onLoad(opt) {
			let key = ''
			if (opt && opt.name) {
				try { key = decodeURIComponent(opt.name) } catch (e) { key = opt.name }
			}
			if (!chatScripts[key]) key = '冒充公检法'
			this.sceneKey = key
			this.sceneName = '一对一训练 · ' + key
			this.script = chatScripts[key]
			// 读取当前用户与画像，供脚本、对话、评估个性化
			const u = currentUser()
			this.owner = u ? u.name : ''
			this.sessionId = createSessionId()
			this.sessionCreatedAt = Date.now()
			const p = getProfile()
			this.profile = Object.assign({}, p, { nickname: u ? u.name : '' })
			this.session = ReplyAgent.createSession(key, this.profile)
			this.playStage(0)
		},
		onUnload() {
			this.playing = true
		},
		methods: {
            copyCaseSource() { uni.setClipboardData({ data: this.script.source.url }) },
			// 按阶段播放骗子话术（关键剧情节点，含转账卡与抉择）
			// 有密钥时台词同样交给大模型按剧情点生成（请求内关闭思考），数量不一致或失败回落剧本原话
			async playStage(idx) {
				const stage = this.script.stages[idx]
				if (!stage) return this.finish()
				this.stageIdx = idx
				if (this.session) this.session.stage = idx
				this.playing = true
				const items = stage.bot.map(t => typeof t === 'string' ? { text: t, tip: false } : { text: t.text, tip: t.type === 'tip' })
				const spoken = items.filter(i => !i.tip)
				if (hasLLM() && spoken.length) {
					this.thinking = true
					this.scrollBottom()
					const info = personaInfo(this.sceneKey)
					const res = await scriptLLM({
						sceneName: this.sceneKey, roleName: info.intro, goals: info.goals,
						stage: idx, profile: this.profile, lines: spoken.map(i => i.text)
					})
					this.thinking = false
					if (!this._alive || this.finished) return
					if (res.ok) {
						let n = 0
						items.forEach(i => { if (!i.tip) i.text = res.texts[n++] })
					}
				}
				let delay = 500
				items.forEach((item) => {
					this.later(() => {
						const line = this.render(item.text)
						const type = item.tip ? 'tip' : 'bot'
						this.messages.push({ type, text: line })
						if (type === 'bot') this.history.push({ role: 'assistant', content: line })
						this.scrollBottom()
					}, delay)
					delay += 1200
				})
				this.later(() => {
					if (stage.card) {
						this.messages.push({ type: 'card', ...JSON.parse(JSON.stringify(stage.card)) })
						this.scrollBottom()
					}
					this.choices = stage.choices
					this.showChoices = true
					this.playing = false
					this.scrollBottom()
				}, delay)
			},
			// 处理用户抉择：用户消息 -> 骗子应答 -> 评估Agent实时评估 -> 下一阶段/结束
			async answer(key) {
				if (this.playing || this.finished) return
				const stage = this.script.stages[this.stageIdx]
				const c = stage.choices.find(x => x.key === key)
				if (!c) return
				this.showChoices = false
				this.playing = true
				this.total++
				if (c.correct) this.correct++
				// 评估 Agent：抉择事件打分（正确=理性90+，高危=上当8-17，其余=犹豫52-61）
				const ev = EvalAgent.choiceEvent(c)
				this.events.push(ev)
				if (!c.correct) this.wrongPicks.push({ stageIdx: this.stageIdx, choice: c })
				const cards = this.messages.filter(m => m.type === 'card' && !m.done)
				const cardMsg = cards.length ? cards[cards.length - 1] : null
				this.messages.push({ type: 'user', text: c.reply })
				this.history.push({ role: 'user', content: c.reply })
				this.scrollBottom()
				if (cardMsg) {
					cardMsg.done = true
					cardMsg.result = c.correct ? '✅ 已拒绝，未造成损失' : c.risk === '高危' ? '❌ 已配合转账（模拟）' : '⏸ 暂缓操作，尚未转账'
				}
				// 骗子应答同样由大模型生成（请求内关闭思考），异常时用剧本原话
				let feedback = c.feedback
				if (hasLLM() && c.feedbackType !== 'tip') {
					this.thinking = true
					this.scrollBottom()
					const info = personaInfo(this.sceneKey)
					const res = await scriptLLM({
						sceneName: this.sceneKey, roleName: info.intro, goals: info.goals,
						stage: this.stageIdx, profile: this.profile, lines: [c.feedback]
					})
					this.thinking = false
					if (!this._alive || this.finished) return
					if (res.ok) feedback = res.texts[0]
				}
				this.later(() => {
					const type = c.feedbackType === 'tip' ? 'tip' : 'bot'
					this.messages.push({ type, text: feedback })
					if (type === 'bot') this.history.push({ role: 'assistant', content: feedback })
					this.scrollBottom()
				}, 700)
				// 评估 Agent：实时输出倾向提示
				this.later(() => {
					this.messages.push({ type: 'tip', text: EvalAgent.tendencyTip(ev) })
					this.scrollBottom()
				}, 1400)
				this.later(() => {
					this.playing = false
					if (this.stageIdx >= this.script.stages.length - 1) {
						this.finish()
					} else {
						this.playStage(this.stageIdx + 1)
					}
				}, 2200)
			},
			// 姓名与自称个性化：脚本里的固定人名按当前用户替换，无姓名时改为中性表述
			render(t) {
				const raw = (this.profile && this.profile.nickname) ? String(this.profile.nickname).trim() : ''
				const name = (raw && raw !== '游客') ? raw : '您'
				let s = String(t || '')
				if (name === '您') s = s.replace(/李明吗？/g, '请问是您本人吗？')
				return s.replace(/李明/g, name)
			},
			// 自由输入：大模型优先（有 API Key 时），失败无感回落回答Agent
			async send() {
				const text = (this.draft || '').trim()
				if (!text || this.finished || this.thinking || this.playing || this.evaluating) return
				this.playing = true
				this.draft = ''
				this.messages.push({ type: 'user', text })
				this.history.push({ role: 'user', content: text })
				this.scrollBottom()
				// 回答 Agent：先本地计算评估与推进阶段（保证离线也能打分）
				const result = ReplyAgent.reply(this.session, text)
				const ev = result.ev
				this.events.push(ev)
				this.inputCount++
				let texts = result.texts || []
				// 已接入大模型：按其人设、目标链、用户画像生成更真实的应答
				if (hasLLM() && !result.fled) {
					this.thinking = true
					this.scrollBottom()
					const info = personaInfo(this.sceneKey)
					const res = await chatLLM({
						sceneName: this.sceneKey,
						persona: info.intro,
						goals: info.goals,
						stage: this.session.stage,
						profile: this.profile,
						history: this.history.slice(0, -1),
						userText: text
					})
					this.thinking = false
					if (this.finished || !this._alive) return
					if (res && res.ok && res.texts && res.texts.length) texts = res.texts
				}
				let delay = 400
				texts.forEach((t) => {
					this.later(() => {
						this.messages.push({ type: 'bot', text: this.render(t) })
						this.history.push({ role: 'assistant', content: t })
						this.scrollBottom()
					}, delay)
					delay += 1100
				})
				// 评估 Agent：实时输出倾向提示
				this.later(() => {
					this.messages.push({ type: 'tip', text: EvalAgent.tendencyTip(ev) })
					this.scrollBottom()
				}, delay)
				this.later(() => { this.playing = false }, delay + 100)
				// 连续两次被点破 → 骗子撤退拉黑
				if (result.fled) {
					this.later(() => {
						this.messages.push({ type: 'tip', text: '🚫 对方察觉你已识破，已将你拉黑，对话结束。' })
						this.scrollBottom()
						this.finish()
					}, delay + 800)
				}
			},
			// 训练结束：评估 Agent 通读整场对话生成报告 + 写入训练记录 + 错题本 + 对话回溯
			finish() {
                if (this._finishPromise) return this._finishPromise
                this.finished = true
                this.showChoices = false
                this.thinking = false
                this.playing = true
                this.evaluating = true
                this.cancelPlayback()
                const messages = this.messages.filter(m => m.type === 'user' || m.type === 'bot')
                    .map(m => ({ role: m.type === 'user' ? 'user' : 'bot', text: m.text }))
                this._finishPromise = finalizeTraining({
                    id: this.sessionId, owner: this.owner, createdAt: this.sessionCreatedAt,
                    scene: this.sceneKey, sceneType: '1v1', events: this.events.slice(), messages,
                    canUpdate: () => this._alive
                }).then(({ report, saved }) => {
                    if (!this._alive) return
                    this.messages.push({ type: 'tip', text: '🎯 ' + this.script.identify })
                    this.messages.push({ type: 'tip', text: report.score === null ? report.summary :
                        '训练结束：综合得分 ' + report.score + ' 分（' + report.grade + '），已覆盖 ' + report.coverage + '/6 个维度。点击下方查看报告。' })
                    if (!saved.ok) uni.showToast({ title: saved.reason === 'user-changed' ? '账号已变化，报告未写入其他账号' : '本机空间不足，报告未保存', icon: 'none' })
                    this.scrollBottom()
                }).finally(() => { this.evaluating = false })
                return this._finishPromise
            },
            async endTraining() {
                if (this.evaluating) return
                uni.showLoading({ title: '正在整理评估…', mask: true })
                try { await this.finish() } finally { uni.hideLoading() }
                if (this._alive) this.goReport()
            },
			scrollBottom() {
				this.later(() => {
					uni.pageScrollTo({ scrollTop: 999999, duration: 120 })
				}, 80)
			},
			async goReport() {
				if (this._finishPromise) await this._finishPromise
				if (this._alive) uni.navigateTo({ url: '/pages/report/report?id=' + encodeURIComponent(this.sessionId) })
			}
		}
	}
</script>

<style scoped>
.case-source { display: flex; justify-content: space-between; padding: 12rpx 28rpx; font-size: 22rpx; color: var(--text-2); gap: 12rpx; }
.case-source-link { color: var(--accent); flex-shrink: 0; }
	.chat-page {
		min-height: 100vh;
		background-color: var(--bg);
	}

	.risk-banner {
		background-color: rgba(245, 86, 78, 0.12);
		padding: 14rpx 32rpx;
	}

	.risk-text {
		color: var(--danger);
		font-size: 22rpx;
		line-height: 1.5;
	}

	.chat-body {
		background-color: var(--bg);
	}

	.chat-list {
		padding: 24rpx 28rpx 220rpx;
	}

	.row {
		display: flex;
		flex-direction: row;
		margin-bottom: 28rpx;
		align-items: flex-start;
	}

	.row--right {
		justify-content: flex-end;
	}

	.row--left {
		justify-content: flex-start;
	}

	.avatar--bot {
		background-color: rgba(91, 141, 239, 0.16);
		margin-right: 16rpx;
	}

	.avatar--me {
		background-color: var(--accent-soft);
		margin-left: 16rpx;
	}

	.bubble {
		max-width: 480rpx;
		padding: 22rpx 26rpx;
		border-radius: 20rpx;
		font-size: 28rpx;
		line-height: 1.5;
	}

	.bubble--bot {
		background-color: var(--card);
		color: var(--text);
		border-top-left-radius: 6rpx;
		box-shadow: var(--shadow);
	}

	.bubble--user {
		background-color: var(--green-bubble);
		color: var(--green-text);
		border-top-right-radius: 6rpx;
	}

	.typing-text {
		color: var(--text-2);
		font-size: 26rpx;
	}

	.tip-wrap {
		display: flex;
		flex-direction: row;
		justify-content: center;
		margin-bottom: 28rpx;
	}

	.tip-box {
		background-color: rgba(255, 159, 67, 0.14);
		border-radius: 16rpx;
		padding: 18rpx 26rpx;
		max-width: 580rpx;
	}

	.tip-text {
		color: var(--warn);
		font-size: 24rpx;
		line-height: 1.5;
	}

	/* 转账卡片 */
	.transfer-card {
		width: 440rpx;
		background-color: var(--card);
		border-radius: 20rpx;
		padding: 24rpx;
		box-shadow: var(--shadow);
		border: 1rpx solid rgba(245, 86, 78, 0.35);
	}

	.transfer-head {
		border-bottom: 1rpx solid var(--line);
		padding-bottom: 14rpx;
	}

	.transfer-title {
		font-size: 24rpx;
		color: var(--danger);
		font-weight: 700;
	}

	.transfer-amount {
		display: block;
		font-size: 52rpx;
		font-weight: 800;
		color: var(--text);
		margin: 18rpx 0 8rpx;
	}

	.transfer-row {
		margin-bottom: 6rpx;
	}

	.transfer-label {
		font-size: 24rpx;
	}

	.transfer-done {
		display: block;
		margin-top: 16rpx;
		font-size: 24rpx;
		color: var(--text-2);
	}

	/* 抉择按钮 */
	.choice-wrap {
		display: flex;
		flex-direction: column;
		margin-top: 8rpx;
	}

	.choice-btn {
		background-color: var(--card);
		border: 1rpx solid var(--accent);
		color: var(--accent);
		border-radius: 999rpx;
		padding: 22rpx 0;
		display: flex;
		align-items: center;
		justify-content: center;
		font-size: 26rpx;
		font-weight: 600;
		margin-bottom: 18rpx;
	}

	.report-btn {
		background-image: var(--grad);
		border-radius: 999rpx;
		padding: 22rpx 0;
		display: flex;
		align-items: center;
		justify-content: center;
	}

	.report-text {
		color: #FFFFFF;
		font-size: 28rpx;
		font-weight: 700;
	}

	.chat-end-space {
		height: 30rpx;
	}

	/* 输入栏 */
	.input-bar {
		position: fixed;
		left: 0;
		right: 0;
		bottom: 0;
		z-index: 99;
		display: flex;
		flex-direction: row;
		align-items: center;
		background-color: var(--card);
		border-top: 1rpx solid var(--line);
		padding: 16rpx 24rpx;
		padding-bottom: calc(16rpx + env(safe-area-inset-bottom));
	}

	.input {
		flex: 1;
		background-color: var(--card-2);
		border-radius: 999rpx;
		padding: 16rpx 28rpx;
		font-size: 28rpx;
		color: var(--text);
	}

	.send-btn {
		background-image: var(--grad);
		border-radius: 999rpx;
		padding: 16rpx 30rpx;
		margin-left: 16rpx;
	}

	.send-text {
		color: #FFFFFF;
		font-size: 26rpx;
		font-weight: 600;
	}

	.end-btn {
		border: 1rpx solid var(--accent);
		border-radius: 999rpx;
		padding: 16rpx 26rpx;
		margin-left: 14rpx;
	}

	.end-text {
		color: var(--accent);
		font-size: 26rpx;
		font-weight: 600;
	}
</style>
