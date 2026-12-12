import { readFileSync, writeFileSync, readdirSync } from 'node:fs'
import { join, extname } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('..', import.meta.url))
const dist = join(root, 'dist')
const file = name => readFileSync(join(dist, name), 'utf8')
const mime = { '.png': 'image/png', '.woff2': 'font/woff2', '.woff': 'font/woff', '.svg': 'image/svg+xml', '.pack': 'application/octet-stream' }

function asUrl(name) {
  const content = readFileSync(join(dist, name)).toString('base64')
  return 'data:' + mime[extname(name)] + ';base64,' + content
}

const deps = ['react', 'react-dom', 'scheduler', '@fontsource/jersey-10', '@fontsource/chakra-petch']
const notices = deps.map(dep => dep + '\n\n' + readFileSync(join(root, 'node_modules', dep, 'LICENSE'), 'utf8')).join('\n\n')
writeFileSync(join(dist, 'notices.txt'), notices)

const art = readdirSync(join(dist, 'art')).filter(x => x.endsWith('.png')).map(x => 'art/' + x)
const assets = Object.fromEntries([...art, 'voice.pack'].map(x => [x, asUrl(x)]))
const html = file('index.html')
  .replace('<link rel="preload" href="./art/moonrise.png" as="image" />', '')
  .replace('./ghost.svg', asUrl('ghost.svg'))
  .replace(/<link rel="stylesheet"[^>]*href="([^"]+)"[^>]*>/, (_, path) => {
    const css = file(path).replace(/url\(\.\/([^)]+)\)/g, (_, name) => 'url(' + asUrl('assets/' + name) + ')')
    return '<style>' + css + '</style>'
  })
  .replace(/<script type="module"[^>]*src="([^"]+)"[^>]*><\/script>/, (_, path) => {
    const code = file(path).replace(/<\/script/gi, '<\\/script')
    return '<script>window.ghostAssets=' + JSON.stringify(assets) + '</script>\n<script type="module">' + code + '</script>'
  })
  .replace('</body>', '<script type="text/plain" id="notices">' + notices + '</script>\n</body>')

if (html.includes('src="./') || html.includes('href="./') || !html.includes('window.ghostAssets=')) {
  throw new Error('Check portable build for external files')
}
writeFileSync(join(dist, 'ghost-race.html'), html)
console.log('Created dist/ghost-race.html (' + (Buffer.byteLength(html) / 1e6).toFixed(1) + ' MB)')
