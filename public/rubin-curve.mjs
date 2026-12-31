import {esc} from './ui.mjs'

// A scatter plot of difference measurements only. Never connect separate
// passbands or interpolate the unobserved intervals between alerts.
const bands=['u','g','r','i','z','y']
const number=n=>Number(n.toFixed(2))
const tick=n=>n===0?'0':n!==0&&(Math.abs(n)>=1e6||Math.abs(n)<.01)?n.toExponential(1):
 new Intl.NumberFormat('en-US',{maximumSignificantDigits:3,notation:'compact'}).format(n)
const title=row=>row.observed+' · '+row.band+' · '+row.psfFluxNjy+
 (row.psfFluxErrNjy==null?'':' ± '+row.psfFluxErrNjy)+' nJy · '+row.diaSourceId

export function fluxFigure(rows){
 const points=rows.filter(r=>Number.isFinite(r.psfFluxNjy)&&bands.includes(r.band)&&Number.isFinite(Date.parse(r.observed)))
 if(points.length<2)return ''
 const data=points.map(row=>({row,time:Date.parse(row.observed),flux:row.psfFluxNjy,err:row.psfFluxErrNjy??0}))
 const first=Math.min(...data.map(p=>p.time)),last=Math.max(...data.map(p=>p.time))
 if(first===last)return ''
 const bottom=Math.min(0,...data.map(p=>p.flux-p.err)),top=Math.max(0,...data.map(p=>p.flux+p.err))
 if(!Number.isFinite(top-bottom))return ''
 const range=(top-bottom||1)/3
 const scale=10**Math.floor(Math.log10(range))
 const step=[1,2,2.5,5,10].find(t=>t*scale>=range)*scale
 if(!Number.isFinite(step)||step<=0)return ''
 const min=Math.floor(bottom/step),max=top===bottom?1:Math.ceil(top/step)
 const x=t=>number(66+(t-first)*364/(last-first))
 const y=v=>number(16+(max-v/step)*102/(max-min))
 const axis=[]
 for(let i=min;i<=max;i++){
  const v=i*step
  axis.push(`<path class="rb-axis${i?'':' rb-zero'}" d="M60 ${y(v)}H436"/><text text-anchor="end" x="52" y="${y(v)+4}">${tick(v)}</text>`)
 }
 const dots=data.map(({row,time,flux,err})=>{
  const a=x(time),b=y(flux),high=y(flux+err),low=y(flux-err)
  const whisker=err>0?`<path d="M${a} ${high}V${low}M${a-3} ${high}h6M${a-3} ${low}h6"/>`:''
  return `<g class="rb-band-${row.band}"><title>${esc(title(row))}</title>${whisker}<circle cx="${a}" cy="${b}" r="3.8"/></g>`
 }).join('')
 const labels=bands.filter(b=>points.some(p=>p.band===b)).map(b=>`<span class="rb-band-${b}">● ${b}</span>`).join('')
 const stamp=t=>new Date(t).toISOString().slice(5,last-first<60000?19:16).replace('T',' ')
 const bar=data.some(v=>v.err>0)?'Bars show reported uncertainty. ':''
 return `<figure class="rb-curve">
 <figcaption>Difference flux · nJy <span class="rb-bands">${labels}</span></figcaption>
 <svg viewBox="0 0 450 156" role="img" aria-label="${data.length} difference flux measurements. ${bar}Numeric values in Detection evidence.">
 ${axis.join('')}${dots}<text x="60" y="145">${stamp(first)}</text><text x="248" y="145" text-anchor="middle">UTC</text><text x="436" y="145" text-anchor="end">${stamp(last)}</text>
 </svg>
 <p>${bar}Only selected detections are shown.</p></figure>`
}
