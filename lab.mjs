// Локальная лаборатория. Доступ только с того же компьютера.
// Разрешены только два встроенных сценария с одноразовыми ключами.
import {createServer} from 'node:http'
import {execFile} from 'node:child_process'
import {fileURLToPath} from 'node:url'
import {readFileSync} from 'node:fs'
const host='127.0.0.1', port=8787
const origin='http://'+host+':'+port
const page=readFileSync(new URL('./index.html',import.meta.url),'utf8')
const script=fileURLToPath(new URL('./demo.mjs',import.meta.url))
let running=false
const server=createServer((req,res)=>{
    const send=(status,data,type='application/json')=>{
        res.writeHead(status,{'Content-Type':type+'; charset=utf-8','Cache-Control':'no-store',
            'X-Content-Type-Options':'nosniff','X-Frame-Options':'DENY','Referrer-Policy':'no-referrer',
            'Content-Security-Policy':"default-src 'none'; connect-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'"})
        res.end(data)
    }
    if(req.headers.host!==host+':'+port) return send(403,'{}')
    if(req.method==='GET' && req.url==='/') return send(200,page,'text/html')
    if(req.method==='GET'&&req.url==='/policy.mjs') return send(200,readFileSync(new URL('./policy.mjs',import.meta.url)),'text/javascript')
    if(req.method!=='POST'||req.headers.origin!==origin||req.headers['x-qk']!=='local-test'||
        !['/run/1','/run/2'].includes(req.url)) return send(404,'{}')
    if(running) return send(409,'{}')
    running=true
    execFile(process.execPath,[script,req.url.slice(-1),'--json'],{timeout:120000},(err,stdout)=>{
        running=false
        if(err) return send(500,'{}')
        try{
            const r=JSON.parse(stdout.trim().split('\n').at(-1))
            send(200,JSON.stringify(r))
        }catch{return send(500,'{}')}
    })
})
server.listen(port,host,()=>console.log('Open',origin,'· stop with Ctrl+C'))
