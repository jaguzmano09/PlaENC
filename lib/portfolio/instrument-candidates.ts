export type InstrumentCandidate = {
  name:string; ticker:string; figi:string; exchange:string; type:string; currency:string
  securityType:string; participation:string; description:string
  triiCompatible?:boolean; quoteVerified?:boolean; verifiedPrice?:number|null; lastPrice?:number|null; lastPriceDate?:string|null
}

export function mergeInstrumentCandidates(trii:InstrumentCandidate[],catalog:InstrumentCandidate[],extra:InstrumentCandidate[]=[],query=''):InstrumentCandidate[] {
  const unique=new Map<string,InstrumentCandidate>()
  for(const item of [...trii,...catalog,...extra]) {
    const key=[item.ticker,item.exchange,item.currency,item.type].map(value=>String(value??'').toUpperCase()).join('|')
    const previous=unique.get(key)
    unique.set(key,{...previous,...item,triiCompatible:Boolean(previous?.triiCompatible||item.triiCompatible),quoteVerified:Boolean(previous?.quoteVerified||item.quoteVerified)})
  }
  const normalize=(value:string)=>value.toUpperCase().replace(/[^A-Z0-9]/g,'')
  const term=normalize(query)
  const score=(item:InstrumentCandidate)=>Number(Boolean(item.quoteVerified))*100+Number(Boolean(item.triiCompatible))*50
    +Number(Boolean(term&&normalize(item.ticker)===term))*20+Number(Boolean(term&&normalize(item.name).includes(term)))*10
    +Number(item.exchange==='CB'&&item.currency==='COP'||item.exchange==='US'&&item.currency==='USD')*3
  return Array.from(unique.values()).sort((a,b)=>score(b)-score(a))
}
