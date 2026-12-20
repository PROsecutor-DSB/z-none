// Checks for qk.mjs: sample -> ZIP 321 URI -> memo as a wallet returns it -> verify.
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {mkdtempSync,readFileSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {fileURLToPath} from 'node:url'
import {memoFromHex,zip321Uri} from './qk.mjs'
import {checkedBallot} from './ballot.mjs'

const cli=fileURLToPath(new URL('./qk.mjs',import.meta.url))
const run=(...a)=>JSON.parse(execFileSync(process.execPath,[cli,...a],{encoding:'utf8'}))
const dir=mkdtempSync(join(tmpdir(),'qk-'))
const checks=[]
const ok=(v,label)=>{assert(v,label);checks.push(label)}
try{
    const s=run('sample','--approve','--out',dir)
    const round=JSON.parse(readFileSync(s.round,'utf8'))
    const hex=readFileSync(s.memo,'utf8').trim()
    ok(hex.length===716,'Sample memo is 358 bytes before padding')
    const d=run('decode',s.memo)
    ok(d.message==='1'&&d.merkleTreeRoot===round.root,'CLI decodes vote and root')
    ok(run('verify',s.memo,s.round).ok===true,'CLI verifies proof against round context')
    const addr='utest1'+'q'.repeat(100)
    const {uri}=run('uri',addr,s.memo,'--amount','0.0001')
    ok(uri.startsWith('zcash:'+addr+'?amount=0.0001&memo='),'ZIP 321 URI built')
    const memoParam=new URL(uri.replace('zcash:','zcash://x/')).searchParams.get('memo')
    ok(/^[A-Za-z0-9_-]+$/.test(memoParam),'Memo parameter is base64url without padding')
    const padded=Buffer.alloc(512);Buffer.from(memoParam,'base64url').copy(padded)
    ok(padded.equals(memoFromHex(hex)),'Wallet-padded memo equals the encoded ballot')
    ok((await checkedBallot(padded,round)).ok,'Memo recovered from URI verifies')
    assert.throws(()=>zip321Uri('tmXXXXXXXX',padded));checks.push('Transparent address refused')
    let bad=false
    try{execFileSync(process.execPath,[cli,'verify','ff514b01',s.round],{stdio:'pipe'})}catch(e){bad=e.status===1}
    ok(bad,'Truncated memo fails verify with exit code 1')
}finally{rmSync(dir,{recursive:true,force:true})}
process.stdout.write(checks.map(c=>'PASS  '+c).join('\n')+'\nCLI: '+checks.length+' checks passed\n',()=>process.exit(0))
