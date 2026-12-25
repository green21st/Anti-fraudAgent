// 页面退出、训练结束后取消播放队列，异步结果通过 alive 检查丢弃。
export const lifecycleMixin = {
  created() {
    this._alive = true
    this._timers = new Set()
  },
  onUnload() { this.disposePage() },
  beforeUnmount() { this.disposePage() },
  methods: {
    later(fn, delay = 0) {
      if (!this._alive) return null
      const timer = setTimeout(() => {
        this._timers.delete(timer)
        if (this._alive) fn()
      }, delay)
      this._timers.add(timer)
      return timer
    },
    cancelPlayback() {
      if (this._timers) this._timers.forEach(clearTimeout)
      if (this._timers) this._timers.clear()
    },
    disposePage() {
      this._alive = false
      this.cancelPlayback()
    }
  }
}
