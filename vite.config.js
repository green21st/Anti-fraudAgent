import { defineConfig } from 'vite'
import uni from '@dcloudio/vite-plugin-uni'

export default defineConfig({
  // HBuilderX 插件目录是只读的依赖来源，缓存放到项目内避免复用旧缓存
  cacheDir: '.vite-cache',
  plugins: [uni()]
})
