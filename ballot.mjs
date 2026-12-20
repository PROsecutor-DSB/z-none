// QK v1 — a strict application codec. Binary envelope follows ZIP 302.
// This codec is deliberately independent of wallets and network access.
import {Buffer} from 'node:buffer'
import {verifyProof} from '@semaphore-protocol/proof'

export const PAYLOAD_BYTES=358
export const MEMO_BYTES=512
const prefix=Buffer.from([0xff,0x51,0x4b,1])
function validate(condition,why){if(!condition)throw new TypeError(why)}
function writeField(buf,n,offset){
    validate(typeof n==='string' && /^(0|[1-9][0-9]{0,77})$/.test(n),'canonical decimal expected')
    const value=BigInt(n)
    validate(String(value)===n && value<(1n<<256n),'field out of range')
    buf.write(value.toString(16).padStart(64,'0'),offset,32,'hex')
}
function readField(buf,offset){
    return BigInt('0x'+buf.subarray(offset,offset+32).toString('hex')).toString()
}
export function encodeBallot(p) {
    validate(Number.isInteger(p.merkleTreeDepth)&&p.merkleTreeDepth>=1&&p.merkleTreeDepth<=32,'depth')
    validate(p.message==='0'||p.message==='1','binary vote')
    validate(Array.isArray(p.points)&&p.points.length===8,'proof shape')
    const out=Buffer.alloc(MEMO_BYTES)
    prefix.copy(out)
    out[4]=p.merkleTreeDepth
    out[5]=Number(p.message)
    ;[p.merkleTreeRoot,p.scope,p.nullifier,...p.points].forEach((v,i)=>writeField(out,v,6+32*i))
    return out
}
export function decodeBallot(data) {
    validate(data instanceof Uint8Array && data.length===MEMO_BYTES,'expected 512 bytes')
    const b=Buffer.from(data)
    validate(b.subarray(0,4).equals(prefix),'not a QK v1 binary memo')
    validate(b[4]>=1 && b[4]<=32 && b[5]<=1,'version fields')
    validate(!b.subarray(PAYLOAD_BYTES).some(Boolean),'nonzero padding')
    return {
        merkleTreeDepth:b[4],message:String(b[5]),merkleTreeRoot:readField(b,6),
        scope:readField(b,38),nullifier:readField(b,70),
        points:Array.from({length:8},(_,i)=>readField(b,102+32*i))
    }
}
// Only pass a trusted, previously established election context. Neither the
// sender of a transaction nor the spending amount establishes eligibility.
export async function checkedBallot(bytes,expected) {
    let p
    try { p=decodeBallot(bytes) } catch { return {ok:false,reason:'format'} }
    if(p.scope!==expected.scope||p.merkleTreeRoot!==expected.root||p.merkleTreeDepth!==expected.depth)
        return {ok:false,reason:'context'}
    try {
        if(await verifyProof(p)) return {ok:true,tag:p.nullifier,yes:p.message==='1'}
    } catch { /* No invalid proof is counted. */ }
    return {ok:false,reason:'proof'}
}
