// Exactly two yes votes in eight known slots. Observer only sees release time.
export const pairs=Array.from({length:8},(_,i)=>Array.from({length:7-i},(_,j)=>[i+1,i+j+2])).flat()
export function inspectSchedule(slots,second){
    if(!Array.isArray(slots)||slots.at(-1)!==8||slots.some((x,i)=>!Number.isInteger(x)||x<2||x>8||(i&&x<=slots[i-1]))) throw Error('Bad release windows')
    if(!Number.isInteger(second)||second<2||second>8)throw Error('Invalid second approval')
    const release=x=>slots.find(s=>s>=x)
    const moment=release(second),options=pairs.filter(p=>release(p[1])===moment)
    return {moment,options,certain:options[0].filter(i=>options.every(p=>p.includes(i)))}
}
