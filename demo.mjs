// Offline reference application. Eight synthetic identities, one trusted host.
// See README for the boundaries between Zcash note encryption and Semaphore.
import assert from 'node:assert/strict'
import {createHash,randomBytes,randomInt} from 'node:crypto'
import {DatabaseSync} from 'node:sqlite'
import {fileURLToPath} from 'node:url'
import {Identity} from '@semaphore-protocol/identity'
import {Group} from '@semaphore-protocol/group'
import {generateProof} from '@semaphore-protocol/proof'
import {encodeBallot,decodeBallot,checkedBallot,MEMO_BYTES,PAYLOAD_BYTES} from './ballot.mjs'
import {orchardLoopback} from './orchard/local.mjs'
import {inspectSchedule,pairs} from './policy.mjs'

const base=fileURLToPath(new URL('./node_modules/@zk-kit/semaphore-artifacts/semaphore-3.',import.meta.url))
const artifacts={wasm:base+'wasm',zkey:base+'zkey'}
function shuffle(a){
    for(let n=a.length-1;n>0;n--){const i=randomInt(n+1);[a[n],a[i]]=[a[i],a[n]]}
    return a
}
const gates={members:8,minimum:2,depth:3,proposal:'Open an independent review',result:'final only'}
class LocalRound {
    constructor(expected){
        this.expected=Object.freeze({...expected})
        this.db=new DatabaseSync(':memory:')
        this.db.exec(`CREATE TABLE seen(tag TEXT PRIMARY KEY) WITHOUT ROWID;
            CREATE TABLE tally(n INTEGER,yes INTEGER,verdict TEXT);
            INSERT INTO tally VALUES(0,0,NULL);`)
    }
    async submit(memo){
        const v=await checkedBallot(memo,this.expected)
        if(!v.ok) return v.reason
        const db=this.db
        // No await inside the write section. The result and de-duplication
        // update belong to the same transaction on this single local host.
        db.exec('BEGIN IMMEDIATE')
        try {
            const {verdict,n}=db.prepare('SELECT verdict,n FROM tally').get()
            let status
            if(verdict!==null) status='closed'
            else if(!db.prepare('INSERT OR IGNORE INTO seen(tag) VALUES(?)').run(v.tag).changes) status='duplicate'
            else {
                if(n>=gates.members) throw Error('Roster exceeded')
                db.prepare('UPDATE tally SET n=n+1, yes=yes+?').run(+v.yes)
                status='accepted'
            }
            db.exec('COMMIT')
            return status
        }catch(e){db.exec('ROLLBACK');throw e}
    }
    finish(){
        const row=this.db.prepare('SELECT * FROM tally').get()
        if(row.verdict!==null) return row.verdict
        const decision=row.n!==gates.members?'INCOMPLETE':row.yes>=gates.minimum?'OPEN':'CLOSED'
        this.db.prepare('UPDATE tally SET verdict=?,yes=0,n=0').run(decision)
        this.db.exec('DELETE FROM seen')
        return decision
    }
    close(){this.db.close()}
}
async function run(approvals){
    const start=performance.now()
    const ids=Array.from({length:gates.members},()=>new Identity())
    const group=new Group(ids.map(i=>i.commitment))
    const root=String(group.root)
    const scope=BigInt('0x'+createHash('sha256').update(JSON.stringify({...gates,root,
        nonce:randomBytes(24).toString('hex')})).digest('hex')).toString()
    const expected={root,scope,depth:gates.depth}
    const gen=(i,yes)=>generateProof(ids[i],group,Number(yes),BigInt(scope),gates.depth,artifacts)
    const choices=shuffle(ids.map((_,i)=>i<approvals))
    const ballots=[]
    for(let i=0;i<gates.members;i++)ballots.push(await gen(i,choices[i]))
    const encoded=ballots.map(encodeBallot)
    const round=new LocalRound(expected)
    const checks=[]
    function ok(v,label){assert(v,label);checks.push(label)}
    const jsonMin=Math.min(...ballots.map(b=>Buffer.byteLength(JSON.stringify(b))))
    ok(jsonMin>MEMO_BYTES,'Plain JSON exceeds 512 bytes')
    ok(encoded.every(b=>b.length===512&&b[0]===255),'8 binary ZIP 302 memos')
    const outputs=orchardLoopback(encoded)
    ok(outputs.every(o=>o.info.ciphertextBytes===580),'8 Orchard encrypted note plaintexts')
    ok(outputs.every(o=>o.info.wrongRecipientRejected),'Unrelated incoming viewing key rejected')
    ok(outputs.every(o=>o.info.modifiedRejected),'Damaged ciphertext rejected')
    outputs.forEach(({bytes},i)=>assert.deepEqual(decodeBallot(bytes),ballots[i]))
    checks.push('All 8 ballot proofs round-trip exactly')
    const memos=outputs.map(o=>o.bytes)
    const first=memos[0]
    const edit=(at,mask=1)=>{const b=Buffer.from(first);b[at]^=mask;return b}
    for(const [b,label] of [[first.subarray(0,511),'Truncated memo'],[edit(0),'Wrong memo type'],
        [edit(3),'Wrong codec version'],[edit(511),'Nonzero padding']]){
        ok(await round.submit(b)==='format',label+' rejected')
    }
    ok(await round.submit(edit(5))==='proof','Changed vote with original proof rejected')
    const unrelated=new LocalRound({...expected,scope:String(BigInt(scope)+1n)})
    ok(await unrelated.submit(first)==='context','Different round rejected')
    unrelated.close()
    ok(await round.submit(edit(6))==='context','Different roster rejected')
    ok(await round.submit(first)==='accepted','First valid ballot counted')
    ok(await round.submit(first)==='duplicate','Replayed ballot rejected')
    const recast=orchardLoopback([encodeBallot(await gen(0,!choices[0]))])[0].bytes
    ok(await round.submit(recast)==='duplicate','Fresh proof from the same credential rejected')
    for(const b of shuffle(memos.slice(1))) assert.equal(await round.submit(b),'accepted')
    checks.push('Eight distinct credentials counted')
    const decision=round.finish()
    ok(decision===(approvals>=2?'OPEN':'CLOSED'),'Threshold result correct')
    ok(round.finish()===decision&&await round.submit(first)==='closed','Closed round stays closed')
    round.close()
    const missing=new LocalRound(expected)
    for(const b of memos.slice(0,7))assert.equal(await missing.submit(b),'accepted')
    ok(missing.finish()==='INCOMPLETE','Only seven ballots cannot finalize')
    missing.close()
    const slots=[[2,3,4,5,6,7,8],[4,6,8],[6,8],[8]]
    for(const s of slots) for(const p of pairs){
        const result=inspectSchedule(s,p[1])
        assert(result.options.includes(p))
        if(s.length===1)assert.equal(result.options.length,28)
        if(s.length===7)assert(result.certain.includes(p[1]))
    }
    assert.deepEqual(slots.map(s=>inspectSchedule(s,4).options.length),[3,6,15,28])
    checks.push('112 timing scenarios checked')
    return {decision,checks,group:gates.members,jsonMin,used:PAYLOAD_BYTES,capacity:MEMO_BYTES,
        header:first.subarray(0,4).toString('hex'),...outputs[0].info,elapsedMs:Math.round(performance.now()-start)}
}
const n=Number(process.argv[2]??2)
if(![1,2].includes(n)){console.error('Use node demo.mjs 1 or node demo.mjs 2');process.exit(2)}
try{
    const result=await run(n)
    const out=process.argv.includes('--json')?JSON.stringify(result):[
        'Z-none  /  Zcash Orchard offline fixture  /  No transaction',
        'Smallest JSON '+result.jsonMin+' B  ->  '+result.used+' B used  /  '+result.capacity+' B memo',
        ...result.checks.map(c=>'PASS  '+c),
        'Result: '+result.decision+'  /  '+result.checks.length+' checks passed'
    ].join('\n')
    process.stdout.write(out+'\n',()=>process.exit(0))
}catch(e){
    console.error('Demo stopped:',e.message)
    process.exit(1)
}
