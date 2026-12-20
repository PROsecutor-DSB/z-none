#!/usr/bin/env node
// QK v1 command line for wallet and app developers. Offline only.
//   node qk.mjs sample [--approve] [--out dir]   one synthetic ballot + its round context
//   node qk.mjs uri <address> <memo.hex> [--amount 0.0001] [--testnet]
//                                              ZIP 321 payment request carrying the memo
//   node qk.mjs decode <memo.hex|hex>          parse the memo fields, no verification
//   node qk.mjs verify <memo.hex|hex> <round.json>
//                                              format, round context and Semaphore proof
// A memo copied from a wallet may be the hex of 512 bytes or of the bytes
// before the zero padding. Both are accepted.
import {readFileSync,writeFileSync,mkdirSync,existsSync} from 'node:fs'
import {join} from 'node:path'
import {createHash,randomBytes} from 'node:crypto'
import {fileURLToPath} from 'node:url'
import {encodeBallot,decodeBallot,checkedBallot,MEMO_BYTES,PAYLOAD_BYTES} from './ballot.mjs'

export function memoFromHex(text){
    const hex=text.trim().replace(/^0x/i,'').replace(/\s+/g,'')
    if(!/^([0-9a-f]{2})+$/i.test(hex)||hex.length/2>MEMO_BYTES) throw new TypeError('expected hex of at most 512 bytes')
    const out=Buffer.alloc(MEMO_BYTES)
    Buffer.from(hex,'hex').copy(out)
    return out
}
// ZIP 321: memo is base64url without padding, only for shielded recipients.
// The trailing zero padding is dropped; the wallet pads the memo to 512 bytes.
export function zip321Uri(address,memo,{amount='0.0001'}={}){
    if(typeof address!=='string'||!/^[a-z0-9]+$/i.test(address)) throw new TypeError('address')
    if(/^(t|tm)[0-9a-z]/i.test(address)&&!/^tex/i.test(address)) throw new TypeError('memo needs a shielded or unified address')
    if(!/^(0|[1-9][0-9]{0,7})(\.[0-9]{1,8})?$/.test(amount)) throw new TypeError('amount in ZEC, up to 8 decimals')
    const bytes=Buffer.from(memo)
    let end=bytes.length
    while(end>0&&bytes[end-1]===0)end--
    const param=bytes.subarray(0,end).toString('base64url')
    return 'zcash:'+address+'?amount='+amount+'&memo='+param
}
function readMemo(arg){
    return memoFromHex(existsSync(arg)?readFileSync(arg,'utf8'):arg)
}
async function sample(approve,dir){
    const {Identity}=await import('@semaphore-protocol/identity')
    const {Group}=await import('@semaphore-protocol/group')
    const {generateProof}=await import('@semaphore-protocol/proof')
    const base=fileURLToPath(new URL('./node_modules/@zk-kit/semaphore-artifacts/semaphore-3.',import.meta.url))
    const ids=Array.from({length:8},()=>new Identity())
    const group=new Group(ids.map(i=>i.commitment))
    const root=String(group.root)
    const scope=BigInt('0x'+createHash('sha256').update(root+randomBytes(24).toString('hex')).digest('hex')).toString()
    const proof=await generateProof(ids[0],group,approve?1:0,BigInt(scope),3,{wasm:base+'wasm',zkey:base+'zkey'})
    const memo=encodeBallot(proof)
    mkdirSync(dir,{recursive:true})
    writeFileSync(join(dir,'memo.hex'),memo.subarray(0,PAYLOAD_BYTES).toString('hex')+'\n')
    writeFileSync(join(dir,'round.json'),JSON.stringify({root,scope,depth:3},null,2)+'\n')
    return {memo:join(dir,'memo.hex'),round:join(dir,'round.json'),bytes:PAYLOAD_BYTES,vote:approve?1:0}
}
async function main(argv){
    const [cmd,...rest]=argv
    const flag=(name,fallback)=>{const i=rest.indexOf(name);return i<0?fallback:rest[i+1]}
    if(cmd==='sample') return sample(rest.includes('--approve'),flag('--out','qk-sample'))
    if(cmd==='uri'){
        const [address,memo]=rest
        return {uri:zip321Uri(address,readMemo(memo),{amount:flag('--amount','0.0001')})}
    }
    if(cmd==='decode') return decodeBallot(readMemo(rest[0]))
    if(cmd==='verify'){
        const round=JSON.parse(readFileSync(rest[1],'utf8'))
        return checkedBallot(readMemo(rest[0]),round)
    }
    throw new Error('Usage: node qk.mjs sample|uri|decode|verify (see the header of qk.mjs)')
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
    try{
        const result=await main(process.argv.slice(2))
        process.stdout.write(JSON.stringify(result,null,2)+'\n',()=>process.exit(result?.ok===false?1:0))
    }catch(e){console.error(e.message);process.exit(2)}
}
