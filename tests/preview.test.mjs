import test from 'node:test'
import assert from 'node:assert/strict'
import http from 'node:http'
import { once } from 'node:events'
import { spawn } from 'node:child_process'
import { mkdtemp, mkdir, copyFile, writeFile, rm, realpath } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const source = fileURLToPath(new URL('../scripts/serve.mjs', import.meta.url))
const launcher = fileURLToPath(new URL('../打开预览.cmd', import.meta.url))

async function fixture(t, name = '项目 中文 space ') {
  const project = await mkdtemp(join(tmpdir(), name))
  t.after(() => rm(project, { recursive: true, force: true }))
  await mkdir(join(project, 'scripts'))
  await mkdir(join(project, 'dist/h5/assets'), { recursive: true })
  await copyFile(source, join(project, 'scripts/serve.mjs'))
  await copyFile(launcher, join(project, '打开预览.cmd'))
  await writeFile(join(project, 'dist/h5/index.html'), '<title>测试作品</title>')
  await writeFile(join(project, 'dist/h5/assets/app.js'), 'window.previewWorks = true')
  return project
}

function launch(project, port, windowsLauncher = false) {
  const command = windowsLauncher ? process.env.ComSpec || 'cmd.exe' : process.execPath
  const args = windowsLauncher ? ['/d', '/s', '/c', `chcp 936 >nul & call "${join(project, '打开预览.cmd')}"`] : [join(project, 'scripts/serve.mjs')]
  const child = spawn(command, args, {
    cwd: tmpdir(),
    env: { ...process.env, PORT: String(port), ZHIDUN_PREVIEW_NO_BROWSER: '1' },
    stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true, windowsVerbatimArguments: windowsLauncher
  })
  let output = ''
  child.stdout.setEncoding('utf8')
  child.stderr.setEncoding('utf8')
  child.stdout.on('data', chunk => { output += chunk })
  child.stderr.on('data', chunk => { output += chunk })
  return { child, output: () => output, closed: new Promise(resolve => child.once('close', code => resolve({ code, output }))) }
}

async function stop(run, windowsLauncher = false) {
  if (run.child.exitCode !== null) return
  if (windowsLauncher && process.platform === 'win32') {
    const killer = spawn('taskkill.exe', ['/PID', String(run.child.pid), '/T', '/F'], { stdio: 'ignore', windowsHide: true })
    await once(killer, 'close')
  } else run.child.kill()
  await run.closed
}

async function ready(run) {
  const end = Date.now() + 8000
  while (Date.now() < end) {
    const url = run.output().match(/http:\/\/127\.0\.0\.1:\d+\//)?.[0]
    if (url) return url
    if (run.child.exitCode !== null) throw new Error(run.output())
    await new Promise(resolve => setTimeout(resolve, 30))
  }
  throw new Error('Preview did not start: ' + run.output())
}

async function finished(run) {
  let timer
  try {
    return await Promise.race([run.closed, new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('Launcher did not exit: ' + run.output())), 8000) })])
  } finally { clearTimeout(timer) }
}

test('preview serves a Chinese and spaced directory from another working directory', async t => {
  const project = await fixture(t)
  const run = launch(project, 0)
  try {
    const url = await ready(run)
    assert.equal((await fetch(url)).status, 200)
    const asset = await fetch(url + 'assets/app.js')
    assert.match(asset.headers.get('content-type'), /javascript/)
    assert.match(await asset.text(), /previewWorks/)
    const health = await (await fetch(url + '__zhidun_preview__')).json()
    assert.equal(health.root, await realpath(join(project, 'dist/h5')))
    assert.equal((await fetch(url + 'missing.js')).status, 404)
  } finally { await stop(run) }
})

test('a repeated start reuses the same project and exits successfully', async t => {
  const project = await fixture(t)
  const first = launch(project, 0)
  let second
  try {
    const url = await ready(first)
    second = launch(project, new URL(url).port)
    const result = await finished(second)
    assert.equal(result.code, 0)
    assert.match(result.output, /已经启动/)
    assert.ok(result.output.includes(url))
    assert.equal((await fetch(url)).status, 200)
  } finally { if (second) await stop(second); await stop(first) }
})

test('an unrelated busy port is preserved and repeated starts reuse the fallback port', async t => {
  const project = await fixture(t)
  const occupied = http.createServer((req, res) => res.end('another application'))
  occupied.listen(0, '127.0.0.1')
  await once(occupied, 'listening')
  const port = occupied.address().port
  const first = launch(project, port)
  let second
  try {
    const url = await ready(first)
    assert.notEqual(Number(new URL(url).port), port)
    assert.equal(await (await fetch(`http://127.0.0.1:${port}/`)).text(), 'another application')
    second = launch(project, port)
    const result = await finished(second)
    assert.equal(result.code, 0)
    assert.ok(result.output.includes(url))
    assert.match(result.output, /已经启动/)
  } finally {
    if (second) await stop(second)
    await stop(first)
    occupied.closeAllConnections()
    await new Promise(resolve => occupied.close(resolve))
  }
})

test('different extracted copies do not reuse each other', async t => {
  const projectA = await fixture(t, '版本 A ')
  const projectB = await fixture(t, '版本 B ')
  const first = launch(projectA, 0)
  let second
  try {
    const urlA = await ready(first)
    second = launch(projectB, new URL(urlA).port)
    const urlB = await ready(second)
    assert.notEqual(urlA, urlB)
    const health = await (await fetch(urlB + '__zhidun_preview__')).json()
    assert.equal(health.root, await realpath(join(projectB, 'dist/h5')))
  } finally { if (second) await stop(second); await stop(first) }
})

test('an occupied service with a hanging response cannot block startup', async t => {
  const project = await fixture(t)
  const occupied = http.createServer(() => {})
  occupied.listen(0, '127.0.0.1')
  await once(occupied, 'listening')
  const run = launch(project, occupied.address().port)
  try { assert.equal((await fetch(await ready(run))).status, 200) }
  finally {
    await stop(run)
    occupied.closeAllConnections()
    await new Promise(resolve => occupied.close(resolve))
  }
})

test('missing built files produce an extraction message and a failure exit', async t => {
  const project = await fixture(t)
  await rm(join(project, 'dist/h5/index.html'))
  const run = launch(project, 0)
  try {
    const result = await finished(run)
    assert.equal(result.code, 1)
    assert.match(result.output, /全部解压缩/)
    assert.doesNotMatch(result.output, /http:\/\//)
  } finally { await stop(run) }
})

test('the Windows launcher survives redirected output, codepage changes and repeated starts', { skip: process.platform !== 'win32' }, async t => {
  const project = await fixture(t)
  const first = launch(project, 0, true)
  let second
  try {
    const url = await ready(first)
    assert.equal((await fetch(url)).status, 200)
    second = launch(project, new URL(url).port, true)
    const result = await finished(second)
    assert.equal(result.code, 0)
    assert.match(result.output, /已经启动/)
    assert.doesNotMatch(first.output() + result.output, /not recognized|EADDRINUSE|不是内部或外部命令/)
  } finally { if (second) await stop(second, true); await stop(first, true) }
})
