import { files } from './build.mjs'
import { createServer } from 'node:http'
import { readFileSync } from 'node:fs'
const base = '/light-sculpt/'
const types = {
  html: 'text/html',
  mjs: 'text/javascript',
  css: 'text/css',
  svg: 'image/svg+xml',
  json: 'application/json',
}
createServer((req, res) => {
  const path = new URL(req.url, 'http://localhost').pathname
  const file = path.slice(base.length) || 'index.html'
  if (!path.startsWith(base) || !files.includes(file)) {
    res.writeHead(404).end()
    return
  }
  res.writeHead(200, {
    'Content-Type': types[file.split('.').pop()] + '; charset=utf-8',
    'Cache-Control': 'no-store',
  })
  res.end(readFileSync('dist/' + file))
}).listen(4183, '127.0.0.1', () => console.log('http://127.0.0.1:4183' + base))
