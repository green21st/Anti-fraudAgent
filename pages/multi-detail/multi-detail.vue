<template>
	<view class="page chat-page" :class="{ 'page--dark': isDark }">
		<nav-bar :title="'私聊 · ' + focusName" :dark="isDark" @toggle="toggleTheme" />

        <view class="simulation-banner">模拟训练 · 聊天自动保存在本机，可切换联系人继续观察</view>

		<!-- 聊天区域 -->
		<view class="chat-body">
			<view class="chat-list" :class="{ 'chat-list--review': canReport, 'chat-list--feedback': !!markResult }">
				<view v-for="(m, i) in messages" :key="m.id" :id="'g' + i">
					<view class="row">
						<view class="avatar-circle" :class="{ 'avatar--mark': marked === m.sender }">
							<text>{{ person(m.sender).avatar }}</text>
						</view>
						<view class="msg-body">
							<view class="msg-head">
								<text class="msg-name" :class="{ 'msg-name--me': m.sender === 'me' }">{{ person(m.sender).name }}</text>
								<view
									v-if="m.sender !== 'me' && m.sender !== 'sys' && !completed && !solved && !(script && !scriptDone)"
									class="mark-mini"
									hover-class="press"
									@tap="mark(m.sender)"
								>
									<text class="mark-mini-text">标记此人</text>
								</view>
							</view>
							<view class="bubble" :class="m.sender === 'me' ? 'bubble--me' : (m.sender === 'sys' ? 'bubble--sys' : 'bubble--other')">
								<text>{{ m.text }}</text>
							</view>
						</view>
					</view>
				</view>
				<view v-if="thinking" class="row">
					<view class="avatar-circle">
						<text>{{ chat ? chat.avatar : '👤' }}</text>
					</view>
					<view class="msg-body">
						<view class="msg-head">
							<text class="msg-name">{{ focusName }}</text>
						</view>
						<view class="bubble bubble--other">
							<text class="typing-text">对方正在输入…</text>
						</view>
					</view>
				</view>
				<view class="chat-end-space"></view>
			</view>
		</view>

		<!-- 底部操作栏 -->
		<view class="bottom-bar">
			<view v-if="markResult" class="mark-result" :class="feedbackKind === 'success' ? 'mark-result--ok' : 'mark-result--bad'">
                <text class="mark-result-text">{{ markResult }}</text>
            </view>
            <view v-if="!completed && !solved" class="chat-input-row">
				<input
					v-model="draft"
					class="msg-input"
					placeholder="说点什么…"
                    :maxlength="1000"
					confirm-type="send"
					@confirm="send"
				/>
				<view class="send-btn" hover-class="press" @tap="send">
					<text class="send-text">发送</text>
				</view>
			</view>
			<view v-if="canReport" class="report-btn" hover-class="press" @tap="goReport">
				<text class="report-text">查看评估报告</text>
			</view>
		</view>
	</view>
</template>

<script>
import { multiDetail } from '@/utils/multi-controller.js'
export default multiDetail
</script>

<style scoped>
.chat-page .mark-mini { background: var(--card-2); border: 1rpx solid var(--line); }
.chat-page .mark-mini-text { color: var(--accent); }
.chat-page .chat-list--review { padding-bottom: 280rpx; }
.chat-page .chat-list--review.chat-list--feedback { padding-bottom: 380rpx; }
.simulation-banner { font-size: 22rpx; color: var(--text-2); padding: 12rpx 28rpx; background: var(--bg); }
	.chat-page {
		min-height: 100vh;
		background-color: var(--bg);
	}

	.signal-scroll {
		white-space: nowrap;
		background-color: var(--bg);
		flex-shrink: 0;
	}

	.signal-row {
		display: flex;
		flex-direction: row;
		padding: 16rpx 28rpx;
	}

	.signal-chip {
		display: flex;
		flex-direction: row;
		align-items: center;
		background-color: var(--card);
		border-radius: 999rpx;
		padding: 12rpx 22rpx;
		margin-right: 16rpx;
		box-shadow: var(--shadow);
	}

	.signal-icon {
		font-size: 26rpx;
		margin-right: 8rpx;
	}

	.signal-text {
		font-size: 22rpx;
		color: var(--text);
	}

	.signal-level {
		font-size: 20rpx;
		margin-left: 10rpx;
		font-weight: 700;
	}

	.signal-level--high {
		color: var(--danger);
	}

	.signal-level--mid {
		color: var(--warn);
	}

	.chat-body {
		background-color: var(--bg);
	}

	.chat-list {
		padding: 24rpx 28rpx 240rpx;
	}

	.row {
		display: flex;
		flex-direction: row;
		align-items: flex-start;
		margin-bottom: 30rpx;
	}

	.avatar--mark {
		border: 3rpx solid var(--danger);
	}

	.msg-body {
		flex: 1;
		margin-left: 18rpx;
		display: flex;
		flex-direction: column;
	}

	.msg-head {
		display: flex;
		flex-direction: row;
		align-items: center;
	}

	.msg-name {
		font-size: 22rpx;
		color: var(--text-2);
	}

	.msg-name--me {
		color: var(--accent);
		font-weight: 700;
	}

	.mark-mini {
		margin-left: 16rpx;
		background-color: rgba(245, 86, 78, 0.12);
		border-radius: 999rpx;
		padding: 8rpx 22rpx;
		flex-shrink: 0;
	}

	.mark-mini-text {
		color: var(--danger);
		font-size: 23rpx;
		font-weight: 600;
	}

	.bubble {
		max-width: 520rpx;
		padding: 20rpx 26rpx;
		border-radius: 20rpx;
		font-size: 27rpx;
		line-height: 1.5;
		margin-top: 8rpx;
	}

	.bubble--other {
		background-color: var(--card);
		color: var(--text);
		border-top-left-radius: 6rpx;
		box-shadow: var(--shadow);
	}

	.bubble--me {
		background-color: var(--green-bubble);
		color: var(--green-text);
		border-top-right-radius: 6rpx;
	}

	.typing-text {
		color: var(--text-2);
		font-size: 26rpx;
	}

	.bubble--sys {
		background-color: rgba(20, 160, 120, 0.10);
		color: var(--text-2);
		font-size: 25rpx;
		font-style: italic;
		border-radius: 16rpx;
	}

	.chat-end-space {
		height: 30rpx;
	}

	.bottom-bar {
		position: fixed;
		left: 0;
		right: 0;
		bottom: 0;
		z-index: 99;
		background-color: var(--card);
		border-top: 1rpx solid var(--line);
		padding: 20rpx 28rpx;
		padding-bottom: calc(20rpx + env(safe-area-inset-bottom));
	}

	.chat-input-row {
		display: flex;
		flex-direction: row;
		align-items: center;
	}

	.msg-input {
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

	.mark-result {
		border-radius: 16rpx;
		padding: 18rpx;
	}

	.mark-result--ok {
		background-color: rgba(34, 197, 94, 0.12);
	}

	.mark-result--bad {
		background-color: rgba(245, 86, 78, 0.12);
	}

	.mark-result-text {
		font-size: 24rpx;
		line-height: 1.5;
		color: var(--text);
	}

	.report-btn {
		margin-top: 16rpx;
		background-image: var(--grad);
		border-radius: 999rpx;
		padding: 18rpx 0;
		display: flex;
		justify-content: center;
	}

	.report-text {
		color: #FFFFFF;
		font-size: 28rpx;
		font-weight: 700;
	}
</style>
