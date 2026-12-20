// Never pass wallet secrets or confidential data into the fixture.
// Only synthetic ballots are used. The local receiver sees each plaintext.
import {spawnSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'
export function orchardLoopback(memos) {
    if(!Array.isArray(memos)||memos.length<1||memos.length>8||
        memos.some(b=>!Buffer.isBuffer(b)||b.length!==512))throw new TypeError('Expected 1–8 memos')
    const program=fileURLToPath(new URL('./run.mjs',import.meta.url))
    const child=spawnSync(process.execPath,[program],{
        input:JSON.stringify(memos.map(b=>b.toString('hex'))),encoding:'utf8',timeout:30000})
    if(child.status!==0) throw Error('Orchard harness failed. Is Node.js 24 installed?')
    const rows=JSON.parse(child.stdout)
    if(rows.length!==memos.length)throw Error('Missing note')
    return rows.map(({received,...info},i)=>{
        const bytes=Buffer.from(received,'hex')
        if(!bytes.equals(memos[i])||!info.modifiedRejected||!info.wrongRecipientRejected)
            throw Error('Orchard round trip failed')
        return {bytes,info}
    })
}
