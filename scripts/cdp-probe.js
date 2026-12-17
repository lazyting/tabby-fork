// 通过 CDP 检查 Tabby 渲染进程状态
const WebSocket = require('D:/project/tabby/node_modules/ws')
const url = process.argv[2]
const ws = new WebSocket(url)
let id = 0
const pending = new Map()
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
  } else if (msg.method === 'Log.entryAdded') {
    const e = msg.params.entry
    console.log('[LOG]', e.level, e.source, e.text?.slice(0, 300))
  } else if (msg.method === 'Runtime.exceptionThrown') {
    const d = msg.params.exceptionDetails
    console.log('[EXC]', d.text, d.exception?.description?.slice(0, 400))
  }
})
ws.on('open', async () => {
  try {
    await send('Runtime.enable')
    await send('Log.enable')
    const ev = async (expr) => {
      const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true })
      return r.result?.value
    }
    console.log('bodyText:', JSON.stringify(await ev('document.body.innerText.slice(0,300)')))
    console.log('appRootChildren:', await ev("document.querySelector('app-root')?.children?.length"))
    console.log('loadingEl:', await ev("document.querySelectorAll('.loading, app-root > div').length"))
    console.log('resources:', JSON.stringify(await ev("performance.getEntriesByType('resource').map(e=>e.name.split('/').pop()).slice(0,30)")))
    console.log('bundleLoaded:', await ev("performance.getEntriesByType('resource').some(e=>e.name.includes('bundle.js'))"))
    await new Promise(r => setTimeout(r, 2500))
  } catch (e) {
    console.log('ERR', e.message)
  }
  ws.close()
  process.exit(0)
})
ws.on('error', e => { console.log('WSERR', e.message); process.exit(1) })
