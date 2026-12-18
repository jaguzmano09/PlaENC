import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { mergeInstrumentCandidates, matchesInstrumentQuery, candidateQuoteKey, quoteWatchKeys, canRequestTriiTracking, type InstrumentCandidate } from './instrument-candidates.ts'

test('allows a selected US ETF to request later prices without accepting a different instrument or market', () => {
 const vxus = {ticker:'VXUS', exchange:'US'}
 assert.equal(canRequestTriiTracking(vxus, 'VXUS', 'USD', 'etf', true), true)
 assert.equal(canRequestTriiTracking(vxus, 'VOO', 'USD', 'etf', true), false)
 assert.equal(canRequestTriiTracking(vxus, 'VXUS', 'COP', 'etf', true), false)
 assert.equal(canRequestTriiTracking(vxus, 'VXUS', 'USD', 'fund', true), false)
 assert.equal(canRequestTriiTracking(vxus, 'VXUS', 'USD', 'etf', false), false)
})

const candidate=(overrides:Partial<InstrumentCandidate>):InstrumentCandidate=>({name:'Ecopetrol',ticker:'ECOPETROL',figi:'FIGI1',exchange:'CB',currency:'COP',type:'stock',securityType:'Common Stock',participation:'',description:'Ecopetrol',...overrides})

test('orders quote-confirmed Trii candidates, then compatible candidates, then catalog',()=>{
 const result=mergeInstrumentCandidates(
  [candidate({quoteVerified:true,verifiedPrice:100}),candidate({ticker:'ANT',figi:'FIGI2',name:'Anthropic',exchange:'US',currency:'USD',triiCompatible:true})],
  [candidate({ticker:'OTHER',figi:'FIGI3',name:'Other',triiCompatible:false})],
 )
 assert.deepEqual(result.map(x=>x.ticker),['ECOPETROL','ANT','OTHER'])
})

test('keeps local shares, ADRs and ETFs distinct by identity',()=>{
 const local=candidate({})
 const adr=candidate({ticker:'EC',figi:'FIGI2',exchange:'US',currency:'USD',securityType:'ADR'})
 const fic=candidate({ticker:'VOO',figi:'FIC123',exchange:'SFC',type:'fund',securityType:'FIC'})
 const etf=candidate({ticker:'VOO',figi:'ETF123',exchange:'US',currency:'USD',type:'etf',securityType:'ETP'})
 const result=mergeInstrumentCandidates([], [local,adr,fic,etf])
 assert.equal(result.length,4)
 assert.equal(result.find(x=>x.type==='fund')?.figi,'FIC123')
})

test('keeps catalog results when Trii has no candidates',()=>{
 const catalog=[candidate({triiCompatible:false})]
 const result=mergeInstrumentCandidates([],catalog)
 assert.equal(result.length,1)
 assert.equal(result[0].ticker,catalog[0].ticker)
 assert.equal(result[0].triiCompatible,false)
})

test('ranks the exact imported local ticker above a misleading search symbol',()=>{
 const ecop=candidate({triiCompatible:true})
 const falseMatch=candidate({ticker:'ECOPECOP',figi:'MISLEADING',exchange:'TRII',currency:'',triiCompatible:true})
 assert.equal(mergeInstrumentCandidates([falseMatch,ecop],[],[],'Ecopetrol')[0].ticker,'ECOPETROL')
})

test('matches a named catalog result to an imported ANT identity and keeps the old quote historical',()=>{
 const previous=candidate({name:'ANTHROPIC PBC-CL A',ticker:'ANT',figi:'trii:us:ANT:USD',exchange:'US',currency:'USD',
  triiCompatible:true,quoteVerified:false,lastPrice:29.4,lastPriceDate:'2026-12-13T12:00:00Z'})
 const catalog=candidate({name:'ANTHROPIC PBC-CL A',ticker:'ANT',figi:'BBG0118LR3N0',exchange:'US',currency:'USD',securityType:'Common Stock'})
 const [result]=mergeInstrumentCandidates([previous],[catalog],[],'Anthropic')
 assert.equal(result.ticker,'ANT')
 assert.equal(result.figi,'BBG0118LR3N0')
 assert.equal(result.quoteVerified,false)
 assert.equal(result.lastPrice,29.4)
 assert.equal(result.lastPriceDate,'2026-12-13T12:00:00Z')
})

test('keeps verified and historical price evidence when a duplicate lacks it',()=>{
 const live=candidate({quoteVerified:true,verifiedPrice:41.2,lastPrice:null,lastPriceDate:null})
 const duplicate=candidate({name:'Ecopetrol S.A.',figi:'OTHER'})
 const [result]=mergeInstrumentCandidates([live],[duplicate])
 assert.equal(result.quoteVerified,true)
 assert.equal(result.verifiedPrice,41.2)
})

test('keeps a stored prior price when a Trii candidate arrives without one',()=>{
 const stored=candidate({name:'ANTHROPIC PBC-CL A',ticker:'ANT',figi:'trii:us:ANT:USD',exchange:'US',currency:'USD',
  triiCompatible:true,quoteVerified:false,lastPrice:29.4,lastPriceDate:'2026-12-13T12:00:00Z'})
 const discovered=candidate({name:'ANTHROPIC PBC-CL A',ticker:'ANT',figi:'trii:us:ANT',exchange:'US',currency:'USD',triiCompatible:true,quoteVerified:false})
 const [result]=mergeInstrumentCandidates([stored],[discovered])
 assert.equal(result.lastPrice,29.4)
 assert.equal(result.lastPriceDate,'2026-12-13T12:00:00Z')
})

test('ranks a candidate with a stored price above an identical listing without one',()=>{
 const linked=candidate({name:'ANTHROPIC PBC-CL A',ticker:'ANT',figi:'trii:watch:us:ANT',exchange:'US',currency:'USD',
  triiCompatible:true,quoteVerified:false,lastPrice:29.4,lastPriceDate:'2026-12-13T12:00:00Z'})
 const bare=candidate({name:'Anthropic',ticker:'ANT',figi:'TRII',exchange:'US',currency:'',triiCompatible:true,quoteVerified:false})
 assert.equal(mergeInstrumentCandidates([bare,linked],[],[],'ANT')[0].lastPrice,29.4)
})

test('excludes linked positions that do not answer the search term',()=>{
 const ant=candidate({name:'ANTHROPIC PBC-CL A',ticker:'ANT',figi:'trii:watch:us:ANT'})
 const tsm=candidate({name:'Taiwan Semiconductor Manufacturing (ADR, NYSE)',ticker:'TSM',figi:'trii:watch:us:TSM'})
 assert.equal(matchesInstrumentQuery(ant,'vxus'),false)
 assert.equal(matchesInstrumentQuery(tsm,'vxus'),false)
})

test('keeps a linked position when the search names or symbol matches',()=>{
 const ant=candidate({name:'ANTHROPIC PBC-CL A',ticker:'ANT'})
 assert.equal(matchesInstrumentQuery(ant,'ANT'),true)
 assert.equal(matchesInstrumentQuery(ant,'anthropic'),true)
 assert.equal(matchesInstrumentQuery(ant,'anthropic ant'),true)
})

test('compares names without accents or case',()=>{
 const fund=candidate({name:'Acciones y Valores FIC',ticker:''})
 assert.equal(matchesInstrumentQuery(fund,'ACCIONES'),true)
})

test('never returns stored candidates for an empty search',()=>{
 const ant=candidate({name:'ANTHROPIC PBC-CL A',ticker:'ANT'})
 assert.equal(matchesInstrumentQuery(ant,'   '),false)
})

test('builds the same watch key the sync uses for local and US symbols',()=>{
 assert.equal(candidateQuoteKey({exchange:'CB',ticker:'ECOPETROL',type:'stock'}),'trii:watch:local:ECOPETROL')
 assert.equal(candidateQuoteKey({exchange:'US',ticker:'ANT',type:'etf'}),'trii:watch:us:ANT')
})

test('does not quote funds or listings without a Trii market',()=>{
 assert.equal(candidateQuoteKey({exchange:'CB',ticker:'123532',type:'fund'}),null)
 assert.equal(candidateQuoteKey({exchange:'SFC',ticker:'',type:'fund'}),null)
 assert.equal(candidateQuoteKey({exchange:'LSE',ticker:'VOD',type:'stock'}),null)
 assert.equal(candidateQuoteKey({exchange:'US',ticker:'',type:'stock'}),null)
})

test('deduplicates and bounds quote requests like the sync',()=>{
 const keys=quoteWatchKeys([
  {exchange:'US',ticker:'ANT',type:'stock'},
  {exchange:'US',ticker:'ANT',type:'stock'},
  {exchange:'CB',ticker:'ECOPETROL',type:'stock'},
  {exchange:'CB',ticker:'ECOPETROL',type:'etf'},
  ...Array.from({length:10},(_,index)=>({exchange:'US',ticker:'S'+index,type:'stock'})),
 ])
 assert.equal(keys.length,8)
 assert.deepEqual(keys.slice(0,2),['trii:watch:us:ANT','trii:watch:local:ECOPETROL'])
})
