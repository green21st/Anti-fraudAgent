<template>
	<view class="page rescue-page" :class="{ 'page--dark': isDark }">
		<nav-bar title="法律自救顾问" :dark="isDark" @toggle="toggleTheme" />

		<!-- 救助热线 -->
		<view class="hotline-row">
			<view
				v-for="h in hotlines"
				:key="h.num"
				class="card hotline-card"
				hover-class="press"
				@tap="callPhone(h.num)"
			>
				<text class="hotline-icon">{{ h.icon }}</text>
				<text class="hotline-num">{{ h.num }}</text>
				<text class="muted hotline-label">{{ h.label }}</text>
				<text class="muted hotline-desc">{{ h.desc }}</text>
			</view>
		</view>

		<!-- 追问进度 -->
		<view class="progress-card">
			<text class="progress-text">🔄 自救进度：{{ currentStep > 0 ? '已进行到第 ' + currentStep + '/6 步' : '请先描述案情，我会为你定制方案' }}</text>
		</view>

		<view class="rescue-body">
			<view class="rescue-list">
				<!-- 顾问对话 -->
				<view v-for="(m, i) in messages" :key="i" :id="'r' + i">
					<view class="row" :class="m.type === 'user' ? 'row--right' : 'row--left'">
						<view v-if="m.type !== 'user'" class="avatar-circle avatar--bot">
							<text>⚖️</text>
						</view>
						<view class="bubble" :class="m.type === 'user' ? 'bubble--user' : 'bubble--bot'">
							<text>{{ m.text }}</text>
						</view>
						<view v-if="m.type === 'user'" class="avatar-circle avatar--me">
							<text>🧑</text>
						</view>
					</view>
				</view>
				<view v-if="thinking" class="row row--left">
					<view class="avatar-circle avatar--bot">
						<text>⚖️</text>
					</view>
					<view class="bubble bubble--bot">
						<text class="typing-text">正在整理建议…</text>
					</view>
				</view>

				<!-- 六步方案 -->
				<view class="card steps-card">
					<text class="sec">🧭 被骗后六步自救方案</text>
					<view
						v-for="s in steps"
						:key="s.step"
						class="step-row"
						hover-class="press"
						@tap="tapStep(s)"
					>
						<view class="step-num" :class="{ 'step-num--done': completedSteps.includes(s.step) }">
							<text class="step-num-text">{{ completedSteps.includes(s.step) ? '✓' : s.step }}</text>
						</view>
						<view class="step-body">
							<text class="step-title">{{ s.title }}</text>
							<text class="muted step-desc">{{ s.desc }}</text>
						</view>
                    </view>
                    <view v-if="currentStep" class="complete-step" @tap="completeCurrentStep">确认第 {{ currentStep }} 步已完成（已完成 {{ completedSteps.length }}/6）</view>
                </view>

                <!-- 案件档案（方案生成后显示） -->
			<view v-if="planned" class="card dossier-card">
				<text class="sec">📁 案件档案</text>
				<view class="dossier-row">
					<text class="dossier-label">诈骗类型</text>
					<text class="dossier-val">{{ session.info.type || '-' }}</text>
				</view>
				<view class="dossier-row">
					<text class="dossier-label">转账时间</text>
					<text class="dossier-val">{{ session.info.time || '-' }}</text>
				</view>
				<view class="dossier-row">
					<text class="dossier-label">损失情况</text>
					<text class="dossier-val">{{ session.info.amount || '-' }}</text>
				</view>
				<view class="dossier-row">
					<text class="dossier-label">报警状态</text>
					<text class="dossier-val">{{ session.info.reported === null ? '待说明' : session.info.reported ? '✅ 已报警' : '⏳ 尚未报警' }}</text>
				</view>
				<view class="risk-judge" :class="riskLevel">
					<text class="risk-text">🔎 风险研判：{{ riskText }}</text>
				</view>
			</view>

			<!-- 设备安全检查 -->
			<view v-if="planned" class="card security-card">
				<text class="sec">📱 设备安全检查（立即执行）</text>
				<view class="security-item">
					<text class="security-icon">🔴</text>
					<text class="security-text">立即关闭与骗子的<strong>屏幕共享/远程控制</strong>，对方可能正在监控你的操作</text>
				</view>
				<view class="security-item">
					<text class="security-icon">🗑️</text>
					<text class="security-text">停止可疑软件的共享和远程权限；保留必要证据后，在可信环境下处理可疑软件</text>
				</view>
				<view class="security-item">
					<text class="security-icon">🚫</text>
					<text class="security-text">检查是否被设置<strong>呼叫转移</strong>，如有异常，通过运营商官方客服核查并取消</text>
				</view>
				<view class="security-item">
					<text class="security-icon">🔒</text>
					<text class="security-text">修改手机银行、支付APP密码，开启拦截境外号码</text>
				</view>
			</view>

			<!-- 二次诈骗预警 -->
			<view v-if="planned" class="card scam-card">
				<text class="sec">⚠️ 二次诈骗预警</text>
				<text class="scam-text">警惕陌生人声称“内部追款”“付费解冻”或“保证追回”，请通过正规渠道独立核实。</text>
				<text class="scam-text">案件调查和资金返还以办案机关等正规机构的处理结果为准；不向陌生人继续交费。</text>
			</view>

			<view v-if="sources.length" class="card">
                    <text class="sec">参考依据</text>
                    <view v-for="source in sources" :key="source.id" class="source-row" @tap="copySource(source)">
                        <text>{{ source.title }} · {{ source.publisher }}（点击复制来源）</text>
                    </view>
                </view>
                <!-- 免责声明 -->
				<view class="disclaimer">
					<text class="disclaimer-text">⚠️ 免责声明：本内容仅为一般性法律自救指引，不构成正式法律意见。具体案件请以公安机关、司法机关及执业律师意见为准。</text>
				</view>
				<view class="rescue-end-space"></view>
			</view>
		</view>

		<!-- 输入栏 -->
		<view class="input-bar">
			<input
				v-model="draft"
				class="input"
				placeholder="描述你的情况，如：我刚被骗了钱…"
				confirm-type="send"
				@confirm="send"
			/>
			<view class="send-btn" hover-class="press" @tap="send">
				<text class="send-text">发送</text>
			</view>
		</view>
	</view>
</template>

<script>
	import { rescueSteps, hotlines } from '@/utils/data.js'
	import { RescueAgent, updateCaseInfo } from '@/utils/rescue.js'
	import { lifecycleMixin } from '@/utils/lifecycle.js'
	import { matchesScript } from '@/utils/script-match.js'
	import { retrieveKnowledge } from '@/utils/knowledge.js'
	import { RESCUE_SCRIPT } from '@/utils/scripts.js'
	import { hasLLM, chatLLM } from '@/utils/llm.js'
	import { getProfile } from '@/utils/user.js'

	export default {
		mixins: [lifecycleMixin],
		data() {
			return {
				steps: rescueSteps,
				hotlines,
				currentStep: 0,
				messages: [],
				session: null,
				planned: false,
				draft: '',
				script: RESCUE_SCRIPT,
				scriptIndex: -1,
				expect: '',
				scriptDone: false,
				scriptAbort: false,
				thinking: false,
				playing: false,
				completedSteps: [],
				sources: []
			}
		},
		onLoad() {
			this.session = RescueAgent.createSession()
			this.startScript()
		},
        computed: {
            riskLevel() {
                const info = this.session ? this.session.info : {}
                return info.transferred || info.shared ? 'risk--high' : info.reported ? 'risk--mid' : 'risk--low'
            },
            riskText() {
                const info = this.session ? this.session.info : {}
                if (info.transferred) return '已发生资金转出，请立即联系银行或支付平台官方客服，并及时报警；无法保证追回。'
                if (info.shared) return '曾开启共享或远程操作，请先停止可疑操作，使用安全设备核查账户。'
                if (info.transferred === false) return '尚未转账，请保持暂停，通过官方渠道核实对方身份。'
                return '信息尚不完整，不能判断实际损失；如已转账请立即联系银行并报警。'
            }
        },
		methods: {
			startScript() {
				this.later(() => this.showStep(0), 600)
			},
			showStep(i) {
				if (this.scriptAbort) return
				const steps = (this.script && this.script.steps) || []
				if (i >= steps.length) {
					this.scriptDone = true
					this.scrollBottom()
					return
				}
				this.scriptIndex = i
				this.playing = true
				this.expect = ''
				this.scriptDone = false
				const step = steps[i]
				const bots = step.bot || []
				let delay = 700
				bots.forEach((t) => {
					this.later(() => {
						if (this.scriptAbort) return
						this.messages.push({ type: 'bot', text: t })
						this.scrollBottom()
					}, delay)
					delay += 1100
				})
				this.later(() => {
					if (this.scriptAbort) return
					// 到达第三幕：开放六步方案、案件档案与设备安全检查
					if (i >= this.script.emergencyAt) {
						this.planned = true
						if (this.currentStep < 1) this.currentStep = 1
					}
					this.playing = false
					this.expect = step.expect || ''
					this.scriptDone = !!(step.done && !step.expect)
					// 该步没有用户台词、也不是结束幕 → 自动续播下一步
					if (!this.expect && !this.scriptDone) {
						this.later(() => this.showStep(i + 1), 1400)
					}
					this.scrollBottom()
				}, delay + 300)
			},
			// 从用户这句话里补充/修正案情，让后续建议真正围绕他的情况
            updateInfo(text) {
                updateCaseInfo(this.session.info, text)
                this.sources = retrieveKnowledge(text + ' 报案 止付').filter(e => e.url)
            },
			async send() {
				const text = (this.draft || '').trim()
				if (!text || this.thinking || this.playing) return
				// 剧本阶段：说得接近剧本台词才继续播放；否则说明用户真在提问，转为真实咨询
				if (this.script && !this.scriptDone) {
					if (this.expect && matchesScript(text, this.expect)) {
						this.draft = ''
						this.messages.push({ type: 'user', text })
						this.updateInfo(text)
						this.expect = ''
						this.scrollBottom()
						this.showStep(this.scriptIndex + 1)
						return
					}
					// 用户没按剧本走，说明是在问自己的案子：清空演示案情，按他的真实描述重建
					this.scriptAbort = true
					this.script = null
					this.scriptDone = true
					this.session = RescueAgent.createSession()
					this.cancelPlayback()
					this.session.stage = 0
					this.planned = false
				}
				this.draft = ''
				this.playing = true
				this.messages.push({ type: 'user', text })
				this.scrollBottom()
				this.sources = retrieveKnowledge(text + ' 报案 止付').filter(e => e.url)
				// 救助 Agent：追问式状态机 → 还原案情后输出定制六步方案
				const result = RescueAgent.reply(this.session, text)
				let texts = result.texts || []
				// 接入大模型：始终按真实案情 + 本轮这句话生成专属回应，规则只做兜底
				if (hasLLM()) {
					this.thinking = true
					this.scrollBottom()
					const history = this.messages.slice(0, -1)
						.filter(m => m.type === 'user' || m.type === 'bot')
						.map(m => ({ role: m.type === 'user' ? 'user' : 'assistant', content: m.text }))
						.slice(-12)
					const res = await chatLLM({
						mode: 'rescue',
						info: this.session.info,
						profile: getProfile(),
						history,
						userText: text,
						maxTokens: 400
					})
					this.thinking = false
					if (!this._alive) return
					if (res && res.ok && res.texts && res.texts.length) {
						texts = res.texts
						if (result.plan) {
							texts = texts.concat(['👇 我已经把你的情况整理成六步自救方案，请按下方卡片逐条打卡，完成一步点一步。'])
						}
					}
				}
				let delay = 700
				texts.forEach((t) => {
					this.later(() => {
						this.messages.push({ type: 'bot', text: t })
						this.scrollBottom()
					}, delay)
					delay += 1100
				})
				this.later(() => { this.playing = false }, delay)
				// 方案生成后，开放六步打卡
				if (result.plan) {
					this.later(() => {
						this.planned = true
						this.currentStep = 1
						if (!hasLLM()) {
							this.messages.push({ type: 'bot', text: '👇 现在请按下方【六步自救方案】逐条打卡操作，完成一步点一步。' })
						}
						this.scrollBottom()
					}, delay + 200)
				}
			},
            tapStep(s) {
                this.currentStep = s.step
                this.messages.push({ type: 'bot', text: '【第' + s.step + '步 · ' + s.title + '】' + s.desc })
                this.scrollBottom()
            },
            completeCurrentStep() {
                if (!this.currentStep) return
                if (!this.completedSteps.includes(this.currentStep)) this.completedSteps.push(this.currentStep)
                uni.showToast({ title: '已记录完成状态', icon: 'success' })
            },
            copySource(source) { uni.setClipboardData({ data: source.url }) },
			callPhone(num) {
				uni.showModal({
					title: '拨打 ' + num,
					content: '即将呼出该求助热线，确认继续？',
					success: (res) => {
						if (res.confirm) {
							uni.makePhoneCall({ phoneNumber: num, fail: () => {} })
						}
					}
				})
			},
			// 滚到最新一条对话，而不是滚到页面底部；否则新消息会被下方六步方案卡片挡住。
			scrollBottom() {
				this.later(() => {
					const index = this.messages.length - 1
					if (index >= 0) uni.pageScrollTo({ selector: '#r' + index, offsetTop: -90, duration: 200 })
					else uni.pageScrollTo({ scrollTop: 999999, duration: 120 })
				}, 80)
			}
		}
	}
</script>

<style scoped>
.complete-step, .source-row { font-size: 24rpx; color: var(--accent); padding-top: 24rpx; line-height: 1.6; }
	.rescue-page {
		min-height: 100vh;
		background-color: var(--bg);
	}

	.hotline-row {
		display: flex;
		flex-direction: row;
		padding: 16rpx 32rpx 0;
	}

	.hotline-card {
		flex: 1;
		display: flex;
		flex-direction: column;
		align-items: center;
		padding: 24rpx 12rpx;
		margin-right: 20rpx;
	}

	.hotline-icon {
		font-size: 44rpx;
	}

	.hotline-num {
		font-size: 36rpx;
		font-weight: 800;
		color: var(--accent);
		margin-top: 8rpx;
	}

	.hotline-label {
		font-size: 22rpx;
		margin-top: 4rpx;
	}

	.hotline-desc {
		font-size: 20rpx;
		margin-top: 4rpx;
	}

	.progress-card {
		background-color: rgba(124, 58, 237, 0.1);
		border-left: 6rpx solid var(--accent);
		border-radius: 8rpx;
		margin: 20rpx 32rpx 0;
		padding: 16rpx 20rpx;
	}

	.progress-text {
		color: var(--text);
		font-size: 25rpx;
		font-weight: 600;
	}

	.rescue-body {
		background-color: var(--bg);
	}

	.rescue-list {
		padding: 24rpx 28rpx 220rpx;
	}

	.row {
		display: flex;
		flex-direction: row;
		align-items: flex-start;
		margin-bottom: 26rpx;
	}

	.row--right {
		justify-content: flex-end;
	}

	.row--left {
		justify-content: flex-start;
	}

	.avatar--bot {
		background-color: rgba(124, 58, 237, 0.14);
		margin-right: 16rpx;
	}

	.avatar--me {
		background-color: var(--accent-soft);
		margin-left: 16rpx;
	}

	.bubble {
		max-width: 490rpx;
		padding: 22rpx 26rpx;
		border-radius: 20rpx;
		font-size: 27rpx;
		line-height: 1.6;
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

	.steps-card {
		margin: 8rpx 0 24rpx;
	}

	.step-row {
		display: flex;
		flex-direction: row;
		align-items: flex-start;
		padding: 18rpx 0;
		border-bottom: 1rpx solid var(--line);
	}

	.step-num {
		width: 52rpx;
		height: 52rpx;
		border-radius: 50%;
		background-color: var(--card-2);
		display: flex;
		align-items: center;
		justify-content: center;
		margin-right: 20rpx;
		flex-shrink: 0;
	}

	.step-num--done {
		background-image: var(--grad);
	}

	.step-num-text {
		color: var(--text);
		font-size: 26rpx;
		font-weight: 700;
	}

	.step-num--done .step-num-text {
		color: #FFFFFF;
	}

	.step-body {
		flex: 1;
		display: flex;
		flex-direction: column;
	}

	.step-title {
		font-size: 28rpx;
		font-weight: 700;
		color: var(--text);
	}

	.step-desc {
		font-size: 24rpx;
		margin-top: 6rpx;
		line-height: 1.5;
	}

	.disclaimer {
		background-color: rgba(255, 159, 67, 0.1);
		border-radius: 16rpx;
		padding: 20rpx 24rpx;
	}

	.disclaimer-text {
		color: var(--warn);
		font-size: 22rpx;
		line-height: 1.6;
	}

	.rescue-end-space {
		height: 30rpx;
	}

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
		padding: 14rpx 28rpx;
		margin-left: 16rpx;
	}

	.send-text {
		color: #FFFFFF;
		font-size: 26rpx;
		font-weight: 600;
	}

	/* 案件档案 */
	.dossier-card {
		margin-bottom: 24rpx;
	}

	.dossier-row {
		display: flex;
		flex-direction: row;
		align-items: center;
		justify-content: space-between;
		padding: 12rpx 0;
		border-bottom: 1rpx dashed var(--line);
	}

	.dossier-row:last-of-type {
		border-bottom: none;
	}

	.dossier-label {
		font-size: 26rpx;
		color: var(--text-2);
	}

	.dossier-val {
		font-size: 27rpx;
		color: var(--text);
		font-weight: 600;
		text-align: right;
		max-width: 70%;
	}

	.risk-judge {
		margin-top: 18rpx;
		border-radius: 14rpx;
		padding: 18rpx 22rpx;
	}

	.risk--high {
		background-color: rgba(245, 86, 78, 0.12);
	}

	.risk--mid {
		background-color: rgba(245, 158, 11, 0.12);
	}

	.risk--low {
		background-color: rgba(34, 197, 94, 0.12);
	}

	.risk-text {
		font-size: 26rpx;
		color: var(--text);
		line-height: 1.5;
	}

	/* 设备安全检查 */
	.security-card {
		margin-bottom: 24rpx;
	}

	.security-item {
		display: flex;
		flex-direction: row;
		align-items: flex-start;
		margin-top: 14rpx;
	}

	.security-icon {
		font-size: 28rpx;
		margin-right: 14rpx;
		flex-shrink: 0;
	}

	.security-text {
		font-size: 25rpx;
		line-height: 1.55;
		color: var(--text);
	}

	/* 二次诈骗预警 */
	.scam-card {
		margin-bottom: 24rpx;
		background-color: rgba(245, 86, 78, 0.08);
		border: 1rpx solid rgba(245, 86, 78, 0.3);
	}

	.scam-text {
		display: block;
		font-size: 25rpx;
		line-height: 1.6;
		color: var(--text);
		margin-top: 10rpx;
	}
</style>
