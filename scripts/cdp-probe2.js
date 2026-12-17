// 重新加载页面并捕获启动阶段的 JS 异常
const WebSocket = require('D:/project/tabby/node_modules/ws')
const url = process.argv[2]
const ws = new WebSocket(url)
let id = 0
const pending = new Map()
const logs = []
function send (method, params = {}) {
  return new Promise((resolve, reject) => {
    const mid = ++id
    pending.set(mid, { resolve, reject })
    ws.send(JSON.stringify({ id: mid, method, params }))
  })
}
ws.on('message', raw => {
  const msg = JSON.parse(raw.toString())
  if (msg.id && pending.has(msg.id)) {
    const { resolve, reject } = pending.get(msg.id)
    pending.delete(msg.id)
    msg.error ? reject(new Error(JSON.stringify(msg.error))) : resolve(msg.result)
    return
  }
  if (msg.method === 'Log.entryAdded') {
    const e = msg.params.entry
    logs.push(`[LOG ${e.level}/${e.source}] ${String(e.text).slice(0, 400)}`)
  }
  if (msg.method === 'Runtime.exceptionThrown') {
    const d = msg.params.exceptionDetails
    logs.push(`[EXC] ${d.text} :: ${String(d.exception?.description || '').slice(0, 600)}`)
  }
  if (msg.method === 'Runtime.consoleAPICalled' && ['error', 'warning'].includes(msg.params.type)) {
    const t = msg.params.args.map(a => a.value ?? a.description ?? a.type).join(' ')
    logs.push(`[CONSOLE ${msg.params.type}] ${String(t).slice(0, 500)}`)
  }
})
ws.on('open', async () => {
  await send('Runtime.enable')
  await send('Log.enable')
  await send('Page.enable')
  await send('Page.reload', { ignoreCache: true })
  await new Promise(r => setTimeout(r, 8000))
  const r = await send('Runtime.evaluate', { expression: "document.body.innerText.slice(0,200)", returnByValue: true })
  console.log('BODY AFTER RELOAD:', JSON.stringify(r.result?.value))
  console.log('--- captured', logs.length, 'entries')
  for (const l of logs.slice(0, 25)) console.log(l)
  ws.close()
  process.exit(0)
})
ws.on('error', e => { console.log('WSERR', e.message); process.exit(1) })
