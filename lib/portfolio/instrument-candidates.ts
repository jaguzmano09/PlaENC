export type InstrumentCandidate = {
  name:string; ticker:string; figi:string; exchange:string; type:string; currency:string
  securityType:string; participation:string; description:string
  triiCompatible?:boolean; quoteVerified?:boolean; verifiedPrice?:number|null; lastPrice?:number|null; lastPriceDate?:string|null
}

const normalizeQueryText=(value:string|null|undefined)=>String(value??'')
  .normalize('NFD').replace(/[\u0300-\u036f]/g,'').toUpperCase()

// Stored positions and snapshot rows are only useful when they answer the
// current search. Returning them unconditionally pushed unrelated symbols
// (ANT, TSM) to the top of every list and hid the instrument being searched.
export function matchesInstrumentQuery(item:{ticker?:string|null;name?:string|null},query:string) {
  const words=normalizeQueryText(query).split(/\s+/).filter(Boolean)
  if(!words.length) return false
  const haystack=normalizeQueryText(`${item.ticker??''} ${item.name??''}`)
  return words.every(word=>haystack.includes(word))
}

// Trii quotes are requested with the same watch key the sync uses, so a
// candidate coming from a stored position is quoted exactly like a search hit.
export function candidateQuoteKey(item:{exchange?:string|null;ticker?:string|null;type?:string|null}) {
  if(item.type!=='stock'&&item.type!=='etf') return null
  const region=item.exchange==='CB'?'local':item.exchange==='US'?'us':null
  if(!region||!item.ticker) return null
  return `trii:watch:${region}:${item.ticker}`
}

export function canRequestTriiTracking(item: { exchange: string; ticker: string }, symbol: string, currency: string, assetType: string, marketAccess: boolean) {
  return marketAccess && ['stock', 'etf'].includes(assetType) && Boolean(symbol)
    && item.ticker === symbol
    && ((item.exchange === 'US' && currency === 'USD') || (item.exchange === 'CB' && currency === 'COP'))
}

// Deduplicated, bounded request list. Providers charge one call per key and the
// sync caps the same way, so duplicates must not consume the limit.
export function quoteWatchKeys(items:Array<{exchange?:string|null;ticker?:string|null;type?:string|null}>,limit=8) {
  const keys:string[]=[]
  const seen=new Set<string>()
  for(const item of items) {
    const key=candidateQuoteKey(item)
    if(!key||seen.has(key)) continue
    seen.add(key)
    keys.push(key)
    if(keys.length>=limit) break
  }
  return keys
}

export function mergeInstrumentCandidates(trii:InstrumentCandidate[],catalog:InstrumentCandidate[],extra:InstrumentCandidate[]=[],query=''):InstrumentCandidate[] {
  const unique=new Map<string,InstrumentCandidate>()
  for(const item of [...trii,...catalog,...extra]) {
    const key=[item.ticker,item.exchange,item.currency,item.type].map(value=>String(value??'').toUpperCase()).join('|')
    const previous=unique.get(key)
    unique.set(key,{...previous,...item,
      triiCompatible:Boolean(previous?.triiCompatible||item.triiCompatible),
      quoteVerified:Boolean(previous?.quoteVerified||item.quoteVerified),
      // A later duplicate often lacks price evidence (catalog listings have no
      // quote). Keep the first non-null evidence instead of erasing it.
      verifiedPrice:item.verifiedPrice??previous?.verifiedPrice??null,
      lastPrice:item.lastPrice??previous?.lastPrice??null,
      lastPriceDate:item.lastPriceDate??previous?.lastPriceDate??null})
  }
  const normalize=(value:string)=>value.toUpperCase().replace(/[^A-Z0-9]/g,'')
  const term=normalize(query)
  const score=(item:InstrumentCandidate)=>Number(Boolean(item.quoteVerified))*100+Number(Boolean(item.triiCompatible))*50
    +Number(Boolean(term&&normalize(item.ticker)===term))*20
    // A dated stored price is better evidence than a listing with none, but it
    // still ranks below a fresh verified quote.
    +Number(item.lastPrice!==undefined&&item.lastPrice!==null)*15
    +Number(Boolean(term&&normalize(item.name).includes(term)))*10
    +Number(item.exchange==='CB'&&item.currency==='COP'||item.exchange==='US'&&item.currency==='USD')*3
  return Array.from(unique.values()).sort((a,b)=>score(b)-score(a))
}
