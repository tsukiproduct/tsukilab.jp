const graph=new Map()
services.forEach(([line,color,raw,starts,next,border],id)=>{
 const stops=raw.split(' ').map(t=>t.replace(/\d+$/,'')),mins=raw.split(' ').map(t=>+t.match(/\d+$/)?.[0]||2)
 stops.forEach((a,i)=>{
 if(!graph.has(a))graph.set(a,[])
 for(const d of [-1,1]){
 let path=[],m=0
 for(let j=i+d;stops[j];j+=d){
 let b=stops[j]; if(b===a)break
 m+=mins[Math.max(j,j-d)];path.push(b)
 let origin=starts.split(' ').includes(a)
 if(id===1&&a==='津田沼'||id===2&&i>0||id===3||id===12&&a==='妙典'||id===9&&a==='武蔵浦和'||id===14&&a==='清澄白河')origin=origin&&d===1
 if(id===15&&a==='海浜幕張')origin=d<0; if(id===11)origin=a==='上野'?d<0:a==='東京'&&d>0
 if(id===8&&a==='南浦和')origin=d>0
 if(id===8&&a==='磯子')origin=d<0
 let name=line
 if(next){let k=stops.indexOf(border);name=Math.min(i,j)>=k?next:Math.max(i,j)>k?(d>0?line+' → '+next:next+' → '+line):line}
 graph.get(a).push({id,name,color,a,b,m,path:[...path],origin})
 }
 }
 })
})
function findRoutes(a,b){
 const results=new Map()
 for(const [transfer,bonus,penalty] of [[0,0,0],[16,5,0],[5,22,0],[0,0,8],[4,13,6],[30,0,9],[0,0,14]]){
 let used=new Set([...results.values()].flatMap(r=>r.legs.map(l=>l.id)))
 let queue=[{s:a,c:0,legs:[],time:0}],best=new Map()
 while(queue.length){
 queue.sort((x,y)=>y.c-x.c)
 let r=queue.pop()
 if(r.s===b){
 let key=r.legs.map(l=>l.id).join('-')
 if(!results.has(key))results.set(key,r)
 break
 }
 if(r.legs.length>=4)continue
 for(let edge of graph.get(r.s)){
 let {id,m,origin,b:t}=edge,last=r.legs.at(-1)
 if(last?.id===id||t===a||r.legs.some(l=>l.a===t||l.path.includes(t)))continue
 let walk=!last?0:r.s==='東京'&&[id,last.id].includes(15)?16:['東京','新宿','渋谷','池袋','大手町','飯田橋'].includes(r.s)?10:7
 let c=r.c+m+walk+(last?transfer:0)+(used.has(id)?penalty:0)+(origin?0:bonus)
 let key=t+'-'+id
 if(c>=(best.get(key)??Infinity))continue
 best.set(key,c);queue.push({s:t,c,time:r.time+m+walk,legs:[...r.legs,{...edge,walk}]})
 }
 }
 }
 let list=[...results.values()].sort((x,y)=>x.time-y.time)
 return list.filter(r=>r.time<=list[0].time+28&&!r.legs.some((l,i)=>r.legs.slice(i+1).some(k=>k.path.some(s=>l.path.includes(s)||s===l.a))))
}
