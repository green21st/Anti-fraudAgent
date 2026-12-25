import { readdir, readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { parse, compileTemplate } from '@vue/compiler-sfc'
import { parse as parseJS } from '@babel/parser'
async function check(dir) {
  let count = 0
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    if (['node_modules', 'dist', 'unpackage', '.git'].includes(entry.name)) continue
    const path = resolve(dir, entry.name)
    if (entry.isDirectory()) { count += await check(path); continue }
    if (!/\.(?:js|mjs|vue)$/.test(entry.name)) continue
    const source = await readFile(path, 'utf8')
    if (entry.name.endsWith('.vue')) {
      const { descriptor, errors } = parse(source, { filename: path })
      if (errors.length) throw new Error(path + ': ' + errors.join('; '))
      if (descriptor.script) parseJS(descriptor.script.content, { sourceType: 'module' })
      if (descriptor.template) {
        const result = compileTemplate({ source: descriptor.template.content, filename: path, id: 'check', compilerOptions: { isCustomElement: tag => ['view', 'text', 'scroll-view', 'input'].includes(tag) } })
        if (result.errors.length) throw new Error(path + ': ' + result.errors.join('; '))
      }
    } else parseJS(source, { sourceType: 'module' })
    count++
  }
  return count
}
console.log('语法与模板检查通过：' + await check(process.cwd()) + ' 个文件')
