import {dailyFilter} from './brief-answer.mjs'
import {urls,groups,labels,site} from './settings.mjs'
import {observatories,matchesObservatory} from './observatories.mjs'
const omit=new Set('the a an for of to into with that does can how it from use uses is in on by at any been what which are has have on some project projects who get about there i me using these find show us could would do our this we yet please their new so as be will and or was were they did why where done work you want know my tell look looking telescope nancy space grace roman'.split(' '))
export function normalize(x=''){
 return String(x).normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim()
}
// Only treat a name as a filter when the query consists of observatories.
// In particular, 'Hubble constant' and field names are not instrument filters.
const aliases=new Map(observatories.flatMap(o=>o.aliases.map(alias=>[normalize(alias),o])))
function onlyNames(q){
 const names=q.split(/\s+(?:and|with|vs|plus|x)\s+|\s*[+,/&]\s*/).map(name=>aliases.get(normalize(name)))
 return names.every(Boolean)?names:[]
}
function archiveRequest(normalized){
  const archiveQuery=normalized.match(/^(?:where (?:can|do) (?:i|we) (?:find|get|download|access) |how (?:can|do) (?:i|we) (?:get|download|access) |show me |tell me about |what can i (?:learn|find) (?:from|about) |what (?:do you have|data do you have) (?:for|from) |what is |)(?:the )?(.+?)(?: data| archive| images| observations| research)?$/)
  return aliases.get(archiveQuery?.[1])
}
// Match explicit mission names when paired with a subject. Preserve text
// searches for astronomical terms that are also names, e.g. Hubble constant.
const missionTerms=[...aliases.entries()].filter(([k,v])=>v.id!=='roman').sort(([a],[b])=>b.length-a.length)
function searchScope(q){
 const exact=onlyNames(q.trim().toLowerCase())
 if(exact.length)return {missions:exact,rest:''}
 const name=archiveRequest(normalize(q))
 if(name)return {missions:[name],rest:''}
 const missions=[]
 let rest=' '+normalize(q)+' '
 if(!/\b(?:rf\d{4}|doi|arxiv)\b/.test(rest)){
   for(const [term,mission] of missionTerms){
     if(!rest.includes(' '+term+' '))continue
     if(term==='hubble'&&/\bhubble (?:constant|tension|law|parameter|flow|diagram|time|sequence|radius|expansion)\b/.test(rest))continue
     if(term==='kepler'&&/\bkepler (?:s )?(?:law|laws|equation|orbit)\b/.test(rest))continue
     if(!missions.includes(mission))missions.push(mission)
     rest=rest.replaceAll(' '+term+' ',' ')
   }
 }
 if(missions.length)rest=rest.replace(/\b(?:data|images|research|studies|observations|archive|related|records|papers|vs|mission|telescopes)\b/g,' ')
 return {missions,rest:rest.trim()}
}
const word=x=>Object.hasOwn(Object.prototype,x)?x:({lenses:'lens',lensed:'lens',lensing:'lens',cameras:'camera',galaxies:'galaxy',studies:'study',stars:'star',microlenses:'microlensing',agents:'agent',discovered:'discovery',discoveries:'discovery',planets:'planet',exoplanets:'exoplanet',tools:'tool',dips:'dip',streaks:'streak',models:'model',papers:'paper',transits:'transit',clusters:'cluster',masks:'mask',images:'image',asteroids:'asteroid',arcs:'arc',bots:'bot',reviews:'review',volunteers:'volunteer',spectroscopic:'spectra',comets:'comet',mapped:'map',mapping:'map',datasets:'dataset',failures:'failed',missed:'miss',misses:'miss',experiments:'experiment'})[x]||x
const words=s=>normalize(s).split(' ').filter(t=>t.length>1&&!omit.has(t)).map(word)
const unique=list=>[...new Set(list)]
const synonym={
 'planet':['exoplanet','transit'],'exoplanet':['planet','kepler'],'asteroid':['solar','moving'],'cosmology':['redshift','structure'],
 'ai':['ml','neural','zoobot'],'ml':['ai','neural'],'neural':['ml'],'microlensing':['microlens','lens'],
 'algorithm':['method','model'],'bot':['agent','mcp'],'spectroscopy':['spectra','grism'],'archive':['mast','dataset'],
 'transient':['supernova','alert'],'dust':['extinction'],'blind':['review','model'],'glitch':['artifact'],
 'artifact':['streak','calibration'],'streak':['artifact'],'nearby':['neighbor'],'novel':['discovery'],'agent':['bot','mcp'],
 'gravitational':['lens'],'quasar':['spectra'],'data':['dataset'],'volunteer':['citizen','zoo'],'simulate':['simulated'],
 'programming':['code'],'survey':['dataset'],'supernovae':['supernova'],'exoplanetary':['exoplanet']
}
function dictionary(text){
 const counts=new Map()
 for(const term of words(text))counts.set(term,(counts.get(term)||0)+1)
 return counts
}
export const aiGroup=r=>!r.ai?'unspecified':r.ai.includes('Planned')?'planned':r.ai==='Prior ML selection'?'prior':r.ai.includes('ML')?'ml':r.ai==='AI assistance'?'assisted':'tool'
export const compact=r=>({id:r.id,title:r.title,observatories:r.observatories,type:groups[r.source][0],date:r.date,source:r.url,...r.ai?{ai:r.ai}:{}})
const briefCard=b=>({id:b.id,question:b.question,answer:b.answer})
export function makeIndex(rows,briefs=[],model=null){
 const byId=Object.fromEntries(rows.map(r=>[r.id,r]))
 const n=rows.length,df=new Map()
 const docs=rows.map(r=>{
   const title=dictionary(r.title),subject=dictionary([r.subject,...r.topics,r.ai,r.source].join(' '))
   const f=dictionary([r.title,r.subject,...r.topics,r.by,r.note,r.ref,r.id,r.ai,r.source,r.url.split('/').at(-1),r.revision?.summary].join(' '))
   let length=0
   for(const [k,v] of f){length+=v;df.set(k,(df.get(k)||0)+1)}
   return {r,title,subject,f,length,full:normalize([r.title,r.subject,r.by,r.ref,r.id,r.note].join(' '))}
 })
 const avg=docs.reduce((t,d)=>t+d.length,0)/n
 const idf=k=>Math.log(1+(n-(df.get(k)||0)+.5)/((df.get(k)||0)+.5))
 function vec(q) {
   if(!model)return null
   const list=normalize(q).split(' ').filter(k=>!omit.has(k)&&Object.hasOwn(model.terms,k)).map(k=>model.terms[k])
   if(!list.length)return null
   const v=list.reduce((t,a)=>a.map((x,j)=>t[j]+x),Array(32).fill(0))
   const scale=Math.hypot(...v)||1
   return v.map(x=>x/scale)
 }
 function similarity(v,id) {
   const b=model?.vectors?.[id]
   return v&&Array.isArray(b)?b.reduce((total,d,j)=>total+v[j]*d,0)/(Math.hypot(...b)||1):0
 }
 function related(id,limit=4){
   if(!model||!Object.hasOwn(byId,id))return []
   const origin=model.vectors[id]
   if(!origin)return []
   const base=origin.map(x=>x/(Math.hypot(...origin)||1))
   return rows.filter(r=>r.id!==id&&r.url!==byId[id].url).map(r=>[r,similarity(base,r.id)])
    .sort((a,b)=>b[1]-a[1]).slice(0,limit).map(a=>a[0])
 }
 function search({q='',topic='',observatory='',source='',ai='',sort='',ids=null,since='',until=''}={}){
   const norm=normalize(q)
   const {missions,rest}=searchScope(q)
   const tokens=unique(words(rest)).slice(0,28)
   const expanded=unique(tokens.flatMap(x=>Object.hasOwn(synonym,x)?synonym[x]:[])).filter(k=>!tokens.includes(k))
   const v=vec(q),filtered=[]
   const high=chooseIntent(norm,tokens)
   const specific=/^(?:rf\d{4}|\d{4} \d{5}|10 [0-9])/.test(norm)
   const curated=specific?[]:high?.records||[]
   for(const {r,title,subject,f,length,full}of docs){
     if(!matchesObservatory(r,observatory)||missions.some(o=>!matchesObservatory(r,o.id)))continue
     if(topic&&!r.topics.includes(topic)||source&&source!==r.source||ids&&!ids.has(r.id))continue
     if(since&&(!r.date||r.date<since)||until&&(!r.date||r.date>until))continue
     if(ai==='assisted'?!r.ai?.includes('assistance'):ai&&ai!==aiGroup(r))continue
     let exact=0,score=0
     if(tokens.length){
       if(full.includes(norm))score+=12
       for(const k of [...tokens,...expanded]){
         const tf=f.get(k)
         if(!tf)continue
         const direct=tokens.includes(k)
         if(direct)exact++
         const boost=title.has(k)?2.75:subject.has(k)?1.6:1
         score+=(direct?1:.34)*boost*idf(k)*tf*2.2/(tf+1.2*(.32+.68*length/avg))
       }
       if(norm===r.id.toLowerCase()||norm===normalize(r.ref)||norm===normalize(r.by))score+=140
       if(!score&&!curated.includes(r.id))continue
       score*=(.56+.44*exact/tokens.length)
       if(v)score+=Math.max(similarity(v,r.id),0)*3
       if(r.source==='Papers'||r.source==='Data guide'||r.source==='Projects')score*=1.13
       if(r.source==='Cycle 1'||r.source==='NASA teams')score*=.78
       if(curated.includes(r.id))score+=22-curated.indexOf(r.id)*2
     }
     filtered.push({r,score})
   }
   return filtered.sort((a,b)=>sort==='latest'?String(b.r.date||'').localeCompare(a.r.date||'')||b.score-a.score:
     sort==='title'?a.r.title.localeCompare(b.r.title):b.score-a.score).map(a=>a.r)
 }
 const intents=briefs.map(b=>({b,keys:new Set(words(b.terms+' '+b.question))}))
 function chooseIntent(normalized,keys){
   const direct=briefs.find(t=>normalize(t.question)===normalized)
   if(direct)return direct
   // Prefer the specific experiment or use case over a broad match on "AI" or "data".
   const preferred=[
     [/\b(?:watchlist|watch list|atom feed|subscribe|notifications?)\b|\b(?:follow|watch|monitor)\b.*\b(?:topics?|telescopes?|stud(?:y|ies)|experiments?|r\d\d|positions?|alerts?|updates?|observatories)\b/,'watches'],
     [/\b(?:w38|anonymous position review|blank review sheet)\b|\bblind\b.*\b(?:two positions|four visits|r18)\b/,'blank'],
     [/\bw43\b/,'rubin-check'],
     [/\b(?:w45|review queue|review packets?|review new leads|new lead packets?|review leads|review_leads)\b|\b(?:review|reviewing|reviewers?)\b.*\b(?:new leads?|packets?|new matches)\b/,'review-queue'],
     [/\b(?:w44|w45|r19|r20|rf0584|rf0602)\b.*\b(?:current|live|latest|recent|today|newest)\b|\b(?:current|live|latest|recent|today|newest)\b.*\b(?:r19|r20|rf0584|rf0602)\b/,'rubin-live'],
     [/\b(?:r20|w44)\b|\b(?:rf0584|rf0602|rubin|lsst)\b.*\b(?:sky|background|ring plane)\b|\b(?:sky estimate|background|ring plane)\b.*\b(?:rf0584|rf0602|rubin|lsst)\b/,'sky-background'],
     [/\b(?:r19|rf0584|rf0602)\b|\b(?:rubin|lsst)\b.*\b(?:brighten\w*|motion|moving stars|gemini|claude)\b|\b(?:brighten\w*|motion|moving stars|gemini|claude)\b.*\b(?:rubin|lsst)\b/,'moving-sources'],
     [/\b(?:today|yesterday|daily brief|daily updates?|daily releases?|current edition|daily digest)\b|(?:how often|when).*(?:update|refresh)/,'daily'],
     [/\b(?:rubin|lsst)\b.*\b(?:alerts?|detections?|match(?:es)?|feed|overlap|live|roman)\b|\b(?:alerts?|detections?|match(?:es)?|feed|overlap|live|roman)\b.*\b(?:rubin|lsst)\b/,'rubin-live'],
     [/\bw42\b|\blater\b.*\b(?:observation|image|streak)\b.*\bearlier\b/,'later-streak'],
     [/\b(?:w37|w41|streak test|stripe model)\b|\b(?:streak|stripe|diagonal|band)\b.*\b(?:november|october|position|r18|brightness|aperture|measurement|fit|remove|change|spoil|r|k)\b|\b(?:november|october|position|r18|brightness|aperture|fit|fitted)\b.*\b(?:streak|stripe|diagonal|band)\b/,'streak'],
     [/(?:claude|gemini).*(?:planted|simulated|artificial|synthetic).*(?:arc|lens|curve)|(?:planted|simulated|artificial|synthetic).*(?:claude|gemini)/,'models'],
     [/\b(?:r18|two positions|positions? [kr]|k and r|r and k|four visits)\b|(?:claude|gemini).*(?:agree|october|november|two locations)/,'revisit'],
     [/\b(?:observatories|which telescopes|other telescopes|multiple telescopes|different telescopes|all telescopes|compare telescopes|new frontiers project)\b/,'observatories'],
     [/\b(?:r17|throughput|self subtraction|signal loss)\b|(?:signal|shape|faint image|light|arc).*(?:surviv|eras|retain|preserv)|(?:remov|subtract|eras|preserv).*(?:signal|surviv|calibrat|eras|retain)|(?:artificial|add).*(?:lens|arc).*(?:test|surviv)/,'response'],
     [/\b(?:r16|permutation|permutations|shuffles?|shuffled|correlated errors|shared difficulty)\b|(?:adjust|control).*(?:difficulty|scene)|independen.*(?:errors|misses)|(?:miss|error).*(?:by chance|difficult|coinciden|correlat)/,'dependence'],
     [/\b(?:r15|11 pixel|spacing|minimum gap|closest pairs?)\b|too close.*(?:find|match|detect)/,'spacing'],
     [/\b(?:api keys?|access tokens?|paid account|subscription|pay for|who pays|credits?)\b|(?:cost|free).*(?:agent|ask|access|use|queries)|(?:free|need|share).*(?:account|token|key)|(?:api|website|fieldnotes|new frontiers|site) (?:cost|free)/,'cost'],
     [/no (?:posted|existing|earlier) (?:result|example|answer)|not yet (?:answered|done)|(?:new|fresh|unfinished|untried|unanswered) (?:work|task|job|brief|question)|avoid duplicat/,'fresh'],
     [/worked example|(?:already|previously) (?:posted|done|completed)|(?:replicat|reproduc).*(?:result|work|task|example)|completed (?:job|task|brief)/,'replications'],
     [/(?:latest|newest|recent|today s|up to date).*(?:discover|news|findings|research|submissions|results|reports|papers|preprint)|what s new|what is new|new submissions|recent updates/,'latest'],
     [/outside the box|(?:different|other) (?:fields|disciplines)|novel (?:method|idea|approach)|research ideas|unusual (?:idea|approach)|brainstorm/,'ideas'],
     [/\bcycle (?:1|one)\b.*\b(?:ai|ml|machine learning|neural networks?)\b|\b(?:ai|ml|machine learning|neural networks?)\b.*\bcycle (?:1|one)\b/,'cycle-ai'],
     [/\b(?:ai|machine learning|deep learning|assistant)\b.*(?:exoplanet|\bplanet|\btransit)|(?:exoplanet|\bplanet|\btransit).*\b(?:ai|machine learning|deep learning|assistant)\b/,'planet-ai'],
     [/^(?:(?:what |which |all |active |current |research |the |roman |list |of |tell me |about |data |ongoing |using |show |me )*(?:projects|use cases|research groups|teams))$|^(?:how do i|how can i|where (?:can|do) i) find (?:research )?projects|^(?!.*\b(?:ai|ml|agent|machine learning|bot)\b)(?:who.*(?:working on|looking at|using|uses|studying)|.*(?:projects?|teams).*(?:using|analyzing|data)|what are people doing|.*use cases)/,'projects'],
     [/^(?:(?:how|where) (?:do|can|should|could) (?:i|we) (?:get )?(?:started|start|begin|get involved)(?: with (?:the )?(?:data|roman|roman data|this site))?|getting started|i m new here|what can (?:i|we) do|first steps?)$/,'join'],
     [/capture recapture|model agreement|both.*miss|miss.*both|shared (miss|error|blind)|unseen|overlap.*(model|review)|dependen.*error/,'overlap'],
     [/einstein radi|angular scale|smaller lens|small lens|lens size|scale test|size of.*lens|resolution limit/,'scale'],
     [/galaxy light|sector|fit.*foreground|foreground (subtraction|fit)|subtract.*(light|galaxy)/,'sectors'],
     [/cosj100155|cowls|jwst (position|catalog)|known lens position/,'external'],
     [/ray trac|foreground light|isothermal|lens simulat|simulated (gravitational )?lens/,'lens'],
     [/\b(ranker|ranked|ranking|logistic|new classifier|trained model|uneven arc|model train)/,'ranking'],
     [/bright(er)? (neighbor|companion|arc)|faint companion|matched (study|test|pair)|paired (review|test)|second target/,'companion'],
     [/\b(numpy|native pixels|raw pixels|one (image|pair)|npy|cutouts?|pixel values)\b/,'pixels'],
     [/\b(claude|gemini|independent reviewers?|vision models?|reviewers? miss)/,'models'],
     [/\b(agent[s]?|mcp|api|bot[s]?|programmatic|json|tokens?)\b/,'agent'],
     [/without copying|remove.*streak|line profile/,'profile'],
     [/second look|did.*mask|failed experiment|copying|didn t work/,'mask'],
     [/streak|subtract|profile|masking/,'profile'],
     [/volunteer|citizen|contribute|help|beginner|without cod|start working/,'join'],
     [/(\bred dwarf\b.*dip|\bdip[s]?\b|dimmed|red dwarf.*planet|planet.*red dwarf)/,'dips'],
     [/when.*(release|available)|download|where.*data|how.*(get|access).*data|december [78]|what data.*available|commissioning data/,'release'],
     [/microlens|primordial black hole|transient|brighten|supernova/,'transients'],
     [/\b(ai|ml|machine learning|artificial intelligence|neural networks?)\b/,'ai'],
     [/planet|kepler|\btransits?\b/,'exoplanets'],
     [/\bstars?\b|\borion\b|stellar/,'stars'],
     [/early universe|redshift|dawn/,'cosmology'],
     [/dark matter|lensing|abell|gravitational lens/,'dark-matter'],
     [/discover|our results|we found|we find|own experiment/,'original'],
     [/asteroid|solar system|comet/,'solar-system']
   ].find(([re])=>re.test(normalized))
   const ranked=intents.map(({b,keys:s})=>({b,n:keys.filter(k=>s.has(k)).length})).sort((a,b)=>b.n-a.n)
   const guess=ranked[0]
   return preferred?briefs.find(x=>x.id===preferred[1]):guess?.n>=Math.max(1,Math.ceil(keys.length*.48))?guess.b:null
 }
 function answer(q){
   const normalized=normalize(q)
   const match=archiveRequest(normalized)
   if(match){
    const example=byId[match.example]
    return {id:'observatory-'+match.id,kind:'field-note',question:'What is available for '+match.label+'?',answer:match.note,
      sources:[{title:match.provider+' archive',source:match.archive},{title:'Observatory guide',source:site+'/observatories#'+match.id},
        {title:'Browse '+match.label,source:site+'/library?observatory='+match.id},...example?[compact(example)]:[]]}
   }
   const keys=unique(words(q)).slice(0,24)
   const intent=chooseIntent(normalized,keys)
   const scoped=searchScope(q).missions
   const supportsScope=scoped.every(o=>intent?.observatories?.includes(o.id)||
     (intent?.records?.length&&intent.records.every(id=>matchesObservatory(byId[id],o.id))))
   const b=supportsScope?intent:null
   const matches=search({q}).slice(0,5)
   if(!b)return {kind:matches.length&&keys.length?'matches':'unknown',answer:matches.length&&keys.length?'These records match your wording. No prepared answer covers that question.':'I could not find a supported answer in this collection. Try a source ID or a field name.',sources:keys.length?matches.map(compact):[]}
   return {kind:'field-note',...briefCard(b),...['daily','rubin-live'].includes(b.id)?{watch:dailyFilter(normalized)}:{},sources:[...b.records.map(k=>compact(byId[k])),...b.links.map(k=>({title:({mast:'MAST release',faq:'Roman data access FAQ',quick:'MAST quick start',images:'NASA first images'})[k]||k,source:urls[k]})),...b.path?[{title:b.label||'The New Frontiers Project · supporting material',source:site+b.path}]:[]]}
 }
 return {rows,byId,search,related,answer}
}
export function nextJobs(work,{observatory='',minutes=Infinity,mb=Infinity,topic='',who='',type='',stage='',delivery='',exclude=[]}={}){
 return work.filter(w=>matchesObservatory(w,observatory)&&w.status==='open'&&!exclude.includes(w.id)&&w.minutes<=minutes&&w.mb<=mb&&(!topic||topic===w.topic)&&(!type||type===w.type)&&(!stage||stage===w.stage)
   &&(!delivery||(delivery==='verified'?Number.isSafeInteger(w.inputsBytes):delivery==='inline'?w.portable?.kind==='task data':w.portable?.kind==='source notes'))
   &&(!who||w.who.includes(who))).sort((a,b)=>a.priority-b.priority)
}
