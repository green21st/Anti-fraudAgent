import http from 'node:http'
import { readFile, realpath, stat } from 'node:fs/promises'
import { resolve, extname, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { spawn } from 'node:child_process'

const project = fileURLToPath(new URL('..', import.meta.url))
const args = process.argv.slice(2)
const root = resolve(project, args.find(arg => !arg.startsWith('--')) || 'dist/h5')
const preferredPort = Number(process.env.PORT ?? 4173)
const healthPath = '/__zhidun_preview__'
const mime = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' }

function openBrowser(url) {
  if (!args.includes('--open') || process.env.ZHIDUN_PREVIEW_NO_BROWSER === '1') return
  try {
    const command = process.platform === 'win32' ? 'cmd.exe' : process.platform === 'darwin' ? 'open' : 'xdg-open'
    const parameters = process.platform === 'win32' ? ['/d', '/s', '/c', `start "" "${url}"`] : [url]
    const browser = spawn(command, parameters, { detached: true, stdio: 'ignore', windowsHide: true, windowsVerbatimArguments: process.platform === 'win32' })
    browser.on('error', () => console.log(`请手动在浏览器打开：${url}`))
    browser.unref()
  } catch { console.log(`请手动在浏览器打开：${url}`) }
}

function probe(port, identity) {
  return new Promise(resolveProbe => {
    const request = http.get({ host: '127.0.0.1', port, path: healthPath }, response => {
      let data = ''
      response.setEncoding('utf8')
      response.on('data', chunk => {
        data += chunk
        if (data.length > 8192) request.destroy()
      })
      response.on('error', () => resolveProbe(false))
      response.on('end', () => {
        try {
          const other = JSON.parse(data)
          resolveProbe(response.statusCode === 200 && other.app === identity.app && other.protocol === identity.protocol && other.root === identity.root)
        } catch { resolveProbe(false) }
      })
    })
    // The total deadline also covers another service that keeps a response open.
    const deadline = setTimeout(() => request.destroy(), 800)
    request.on('close', () => clearTimeout(deadline))
    request.on('error', () => resolveProbe(false))
  })
}

function createServer(identity) {
  return http.createServer(async (req, res) => {
    try {
      const pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname)
      if (pathname === healthPath) {
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' })
        res.end(JSON.stringify(identity))
        return
      }
      let file = resolve(root, '.' + pathname)
      if (file !== root && !file.startsWith(root + sep)) { res.writeHead(403); res.end(); return }
      try { if ((await stat(file)).isDirectory()) file = resolve(file, 'index.html') }
      catch { if (!extname(file)) file = resolve(root, 'index.html') }
      const data = await readFile(file)
      res.writeHead(200, { 'Content-Type': mime[extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' })
      res.end(data)
    } catch { res.writeHead(404); res.end('Not found') }
  })
}

function listen(server, port) {
  return new Promise((resolveListen, reject) => {
    const failed = error => { server.removeListener('listening', ready); reject(error) }
    const ready = () => { server.removeListener('error', failed); resolveListen(server.address().port) }
    server.once('error', failed)
    server.once('listening', ready)
    server.listen(port, '127.0.0.1')
  })
}

async function main() {
  if (!Number.isInteger(preferredPort) || preferredPort < 0 || preferredPort > 65535) throw new Error('端口设置无效，请使用0到65535之间的整数。')
  let canonicalRoot
  try {
    if (!(await stat(resolve(root, 'index.html'))).isFile()) throw new Error('missing index')
    canonicalRoot = await realpath(root)
  } catch { throw new Error('未找到完整预览文件。请右键ZIP选择“全部解压缩”，再运行解压后文件夹中的启动程序。') }
  const identity = { app: 'zhidun-antifraud', protocol: 1, root: canonicalRoot }
  for (let offset = 0; offset < 30; offset++) {
    const port = preferredPort === 0 ? 0 : preferredPort + offset
    if (port > 65535) break
    const server = createServer(identity)
    let actualPort
    try { actualPort = await listen(server, port) }
    catch (error) {
      if (error.code !== 'EADDRINUSE') throw error
      if (await probe(port, identity)) {
        const url = `http://127.0.0.1:${port}/`
        console.log(`作品预览已经启动，正在打开已有预览：${url}`)
        openBrowser(url)
        return
      }
      continue
    }
    server.on('error', error => console.error('预览运行错误：', error.message))
    const url = `http://127.0.0.1:${actualPort}/`
    console.log(`智盾反诈本地预览：${url}\n预览期间保留此窗口，关闭窗口或按 Ctrl+C 可停止。`)
    if (offset > 0) console.log('原端口被其他程序占用，已自动选用上方地址。')
    openBrowser(url)
    return
  }
  throw new Error('附近端口均被占用，请关闭不用的预览窗口，或设置PORT后重试。')
}

main().catch(error => { console.error('预览启动失败：', error.message); process.exitCode = 1 })
