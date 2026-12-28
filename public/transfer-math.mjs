/** Independent W41 calculation using the frozen W37 outer-ring choices and one dated patch. */
import {median} from './streak-math.mjs'

export function otherShape(lines){
 if(lines.length!==3||lines.some(v=>!Number.isFinite(v.angle)))throw Error('Need three complete shapes')
 const cost=a=>lines.reduce((s,line)=>s+Math.abs(((line.angle-a+270)%180)-90),0)
 const angle=lines.map(q=>q.angle).reduce((a,b)=>cost(b)<cost(a)?b:a)
 const offset=median(lines.map(q=>q.offset*(Math.abs(q.angle-angle)>90?-1:1)))
 return {angle,offset,width:median(lines.map(q=>q.width))}
}

const radii=Array.from({length:29*29},(_,i)=>{
 const x=i%29-14,y=Math.floor(i/29)-14,r2=x*x+y*y
 return {x,y,i,r2,train:r2>81&&r2<=196}
})

export function template({angle,offset,width}){
 const a=angle*Math.PI/180
 return radii.map(({x,y,i,r2,train})=>{
  const n=Math.abs(y*Math.cos(a)-x*Math.sin(a)-offset)/width
  const side=x*Math.cos(a)+y*Math.sin(a)<-1e-10?'a':'b'
  return {i,n,side,train,check:r2>25&&r2<=81&&n<=1.5,value:Math.exp(-n*n/2)}
 })
}

function fit(image,shape,positive=true){
 const pixels=template(shape)
 const sky=pixels.filter(p=>p.train&&p.n>=2.5)
 const wings=['a','b'].map(s=>pixels.filter(p=>p.train&&p.n<=1&&p.side===s))
 if(Math.min(sky.length,...wings.map(w=>w.length))<5)return {usable:false,pixels}
 const background=median(sky.map(p=>image[p.i]))
 const heights=wings.map(wing=>median(wing.map(p=>(image[p.i]-background)/p.value)))
 const height=Math.min(...heights)
 const usable=positive&&height>0
 const prediction=pixels.map(p=>height*p.value)
 return {background,heights,height,usable,prediction,pixels}
}

export function replayTransfer(image,visits,k){
 if(image.length!==841||visits.length!==4||!visits[k])throw Error('Incomplete visit')
 const shape=otherShape(visits.filter((_,i)=>i!==k).map(t=>t.line))
 const line=visits[k].line
 const current=fit(image,line,line.score>0)
 const fixed=fit(image,shape)
 const constant=median(radii.filter(p=>p.train).map(p=>image[p.i]))
 const sides=['a','b'].map(s=>fixed.pixels.filter(p=>p.check&&p.side===s))
 if(sides.some(row=>row.length<5))throw Error('Insufficient comparison pixels')
 function losses(model){
  const [a,b]=sides.map(row=>median(row.map(({i})=>Math.abs(model?.usable?
   image[i]-model.background-model.prediction[i]:image[i]-constant))))
  return {a,b,mean:(a+b)/2}
 }
 const errors={constant:losses(),sameDate:losses(current)}
 if(fixed.usable)errors.transferred=losses(fixed)
 const passed=fixed.usable&&['a','b'].every(s=>errors.transferred[s]<errors.constant[s])
 function sum(model,apply){
  const value=p=>image[p.i]-(apply?model.prediction[p.i]:0)
  const sky=median(radii.filter(p=>p.r2>=49&&p.r2<=121).map(value))
  return radii.filter(p=>p.r2<=9).reduce((a,p)=>a+value(p)-sky,0)
 }
 const sums={original:sum(null,false),transferred:sum(fixed,passed),sameDate:sum(current,line.accepted)}
 return {shape,passed,errors,sums,constant,fixed,current,testPixels:sides.map(row=>row.length)}
}

export function verifyTransfer(actual,row){
 const same=(a,b)=>Number.isFinite(a)&&Number.isFinite(b)&&Math.abs(a-b)<1e-7
 const matches=Object.entries(actual.shape).every(([k,v])=>v===row.transferred.shape[k])&&
  actual.passed===row.passed&&actual.fixed.usable===row.transferred.usable&&
  same(actual.constant,row.constant)&&same(actual.fixed.height,row.transferred.height)&&
  actual.testPixels.every((n,i)=>n===row.testPixels[i])&&
  ['original','sameDate','transferred'].every(k=>same(actual.sums[k],row.sums[k]))&&
  ['constant','sameDate','transferred'].every(k=>!actual.errors[k]?!row.losses[k]:
   ['a','b','mean'].every(s=>same(actual.errors[k][s],row.losses[k]?.[s])))
 if(!matches)throw Error('W41 comparison differs')
}
