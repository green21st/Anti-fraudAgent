import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { resolve } from 'node:path'
const root = fileURLToPath(new URL('..', import.meta.url))
const build = process.argv[2] === 'build'
const platform = process.argv[3] || 'h5'
const args = [resolve(root, 'node_modules/@dcloudio/vite-plugin-uni/bin/uni.js')]
if (build) args.push('build')
args.push('-p', platform)
if (!build) args.push('--host', '127.0.0.1')
const child = spawn(process.execPath, args, {
  cwd: root, stdio: 'inherit',
  env: { ...process.env, UNI_INPUT_DIR: root, UNI_OUTPUT_DIR: resolve(root, 'dist', platform), UNI_PLATFORM: platform }
})
child.on('exit', code => process.exit(code ?? 1))
