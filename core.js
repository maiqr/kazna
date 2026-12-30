'use strict'
const day=d=>Date.parse(d+'T00:00:00Z')/86400000
const iso=n=>new Date(n*86400000).toISOString().slice(0,10)
function forecast(d,s){
 let n=day(d)+s.interval
 while(n>day(d)&&!s.work.includes(iso(n))&&([0,6].includes(new Date(n*86400000).getUTCDay())||s.off.includes(iso(n))))n--
 if(n<=day(d))throw Error('Проверь календарь и интервал выплат')
 return iso(n)
}
function cents(x){
 const v=String(x).replace(/\s/g,'').replace(',','.')
 if(!/^\d{1,10}(\.\d{1,2})?$/.test(v))throw Error('Введи сумму с точностью до копейки')
 return Math.round(Number(v)*100)
}
const sum=a=>a.reduce((x,y)=>x+y,0)
function split(total,count){return Array.from({length:count},(_,i)=>Math.floor(total/count)+(i<total%count?1:0))}
function allocate(s,amount,date,next,type){
 const days=day(next)-day(date)
 if(!(days>0))throw Error('Следующая выплата должна быть позже текущей')
 let left=amount,rows=[]
 function give(id,label,want,plan=null){
  let value=Math.min(left,Math.max(0,want))
  if(want>0)rows.push({id,label,value,want,plan,done:false})
  left-=value
 }
 for(const r of s.rules)if((!r.type||r.type===type)&&(!r.until||r.until>=date))give(r.id,r.name,r.amount)
 give('life','На жизнь',s.rate*days-(s.use?Math.max(0,s.accounts.life.balance-sum((s.purchases||[]).filter(p=>p.id==='life'&&(!p.date||p.date<next)).map(p=>p.value))):0))
 for(const p of s.plans)if(p.left)give(p.id,'Возврат · '+p.name,Math.ceil(p.left/p.count),p.key)
 for(const [id,a] of Object.entries(s.accounts))if(a.target){
 let gap=a.target-a.balance-sum(s.plans.filter(p=>p.id===id).map(p=>p.left))
 if(gap>0)give(id,a.name,Math.ceil(gap/(a.by?Math.max(1,1+Math.floor((day(a.by)-day(date))/s.interval)):1)))
 }
 const fallback=s.accounts.fund?'fund':Object.keys(s.accounts).find(id=>id!=='life')||'life'
 if(left>0)give(fallback,s.accounts[fallback].name,left)
 return rows
}
function confirmRow(s,r){
 if(r.done)return
 const p=r.plan&&s.plans.find(x=>x.key===r.plan)
 if(p){
  if(r.value>p.left)throw Error('Сумма превышает остаток возврата')
  p.left-=r.value
  p.count=Math.max(1,p.count-1)
 }
 if(r.id)s.accounts[r.id].balance+=r.value
 r.done=true
}
if(typeof module!=='undefined')module.exports={forecast,cents,day,iso,sum,split,allocate,confirmRow}
