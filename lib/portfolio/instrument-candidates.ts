export type InstrumentCandidate = {
  name:string; ticker:string; figi:string; exchange:string; type:string; currency:string
  securityType:string; participation:string; description:string
  triiCompatible?:boolean; quoteVerified?:boolean; verifiedPrice?:number|null
}

export function mergeInstrumentCandidates(trii:InstrumentCandidate[],catalog:InstrumentCandidate[],extra:InstrumentCandidate[]=[]):InstrumentCandidate[] {
  const unique=new Map<string,InstrumentCandidate>()
  for(const item of [...trii,...catalog,...extra]) {
    const key=[item.ticker,item.exchange,item.currency,item.type].map(value=>String(value??'').toUpperCase()).join('|')
    const previous=unique.get(key)
    unique.set(key,{...previous,...item,triiCompatible:Boolean(previous?.triiCompatible||item.triiCompatible),quoteVerified:Boolean(previous?.quoteVerified||item.quoteVerified)})
  }
  return Array.from(unique.values()).sort((a,b)=>Number(Boolean(b.quoteVerified))-Number(Boolean(a.quoteVerified))||Number(Boolean(b.triiCompatible))-Number(Boolean(a.triiCompatible)))
}
