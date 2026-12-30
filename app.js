'use strict'
const $=id=>document.getElementById(id), modal=$('modal'),form=$('form')
const esc=x=>String(x).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const money=x=>(x/100).toLocaleString('ru-RU',{maximumFractionDigits:2})+' ₽', num=x=>String(x/100).replace('.',',')
const today=()=>{let d=new Date();return iso(Math.floor((+d-d.getTimezoneOffset()*60000)/86400000))}
const dateText=d=>d?new Date(d+'T12:00:00').toLocaleDateString('ru',{day:'numeric',month:'long'}):'Выбрать дату'
const uid=()=>crypto.randomUUID?.()||String(Date.now()),life=()=>s.accounts.life.balance,days=()=>s.next?Math.max(0,day(s.next)-day(today())):0
const daily=x=>days()?money(Math.floor(x/days())):'Нет периода'
const account=name=>({name,balance:0,target:0,by:''})
const fresh=()=>({version:1,rate:240000,interval:15,next:'',last:'',type:'Зарплата',use:false,off:[],work:[],rules:[],plans:[],history:[],purchases:[],batch:null,accounts:{life:account('На жизнь'),vault:account('Казна'),fund:account('Сокровищница'),trip:account('Путешествия'),health:account('Здоровье'),fun:account('Развлечения')}})
let s=fresh(),db,dbReady=false,dbError=null,tab='home',saveForm,preview,busy=false,lastRenderedTab=null
function storeState(){
 return new Promise((ok,no)=>{
  if(!db)return no(Error('Хранилище еще не инициализировано'))
  let t
  try{t=db.transaction('state','readwrite')}catch(e){no(e);return}
  t.oncomplete=ok
  t.onerror=()=>no(t.error||Error('Не удалось сохранить данные'))
  t.onabort=()=>no(t.error||Error('Сохранение отменено'))
  try{t.objectStore('state').put(s,'data')}catch(e){no(e)}
 })
}
function start(){
 return new Promise((resolve,reject)=>{
  if(!window.indexedDB){reject(Error('Браузер не поддерживает локальное хранилище IndexedDB'));return}
  let request
  try{request=indexedDB.open('kazna-v1',1)}catch(e){reject(e);return}
  request.onupgradeneeded=()=>{
   const database=request.result
   if(!database.objectStoreNames.contains('state'))database.createObjectStore('state')
  }
  request.onerror=()=>reject(request.error||Error('Не удалось открыть локальное хранилище'))
  request.onblocked=()=>reject(Error('Хранилище занято другой вкладкой. Закрой другие вкладки Kazna и обнови страницу'))
  request.onsuccess=()=>{
   db=request.result
   db.onversionchange=()=>db.close()
   let tx,q
   try{tx=db.transaction('state','readonly');q=tx.objectStore('state').get('data')}catch(e){reject(e);return}
   q.onerror=()=>reject(q.error||Error('Не удалось прочитать сохраненные данные'))
   q.onsuccess=async()=>{
    try{
     if(q.result&&typeof q.result==='object')s=q.result
     else s=fresh()
     dbReady=true
     $('storage-note').textContent='Данные сохраняются на этом устройстве'
     render()
     resolve()
    }catch(e){dbReady=false;reject(e)}
   }
  }
 })
}
function log(title,value=null){s.history.unshift({title,value,date:today()})}
const btn=(a,t,c='')=>`<button type="button" class="${c}" data-a="${a}">${t}</button>`
const row=(l,r)=>`<div class="row"><div>${l}</div>${r}</div>`
const card=x=>`<div class="card">${x}</div>`
const box=x=>`<div class="box">${x}</div>`
const field=(name,title,value='',type='text',extra='')=>`<label>${title}<input name="${name}" type="${type}" value="${esc(value)}" ${extra}></label>`
const amount=(n,t,v='')=>field(n,t,v,'text','required inputmode="decimal" placeholder="0"')
const pick=(n,t,opts,v)=>`<label>${t}<select name="${n}">${Object.entries(opts).map(([k,x])=>`<option value="${esc(k)}" ${v===k?'selected':''}>${esc(x)}</option>`).join('')}</select></label>`
const accounts=()=>Object.fromEntries(Object.entries(s.accounts).map(([k,a])=>[k,a.name]))
const firstSavings=(exclude='')=>Object.keys(s.accounts).find(id=>id!=='life'&&id!==exclude)||'life'
const check=(n,t,v=false)=>`<label><input name="${n}" type="checkbox" ${v?'checked':''}> ${t}</label>`
const types={'Зарплата':'Зарплата','Аванс':'Аванс'}
const paths={home:'M3 10L12 3 21 10V21H15V14H9V21H3Z',goals:'M3 6H21V20H3ZM3 6L17 2V6M21 11H15V15H21',add:'M12 4V20M4 12H20',plan:'M3 5H21V21H3ZM3 10H21M8 3V7M16 3V7M8 15H11',history:'M4 10A9 9 0 1 1 5 17M3 5V11H9M12 7V13L16 15'}
function reserved(id,except='',limit=''){
 return sum(s.purchases.filter(p=>p.id===id&&p.key!==except&&(!limit||!p.date||p.date<limit)).map(p=>p.value))
}
function freeLife(except='',limit=s.next){return life()-reserved('life',except,limit)}
function monthTitle(){
 const d=new Date(),m=d.toLocaleString('ru',{month:'long'})
 return '<h1>'+m[0].toUpperCase()+m.slice(1)+' <span>'+d.getFullYear()+'</span></h1>'
}
function purchaseList(){
 if(!s.purchases.length)return ''
 const rows=[...s.purchases].sort((a,b)=>(a.date||'9999').localeCompare(b.date||'9999')).map(p=>
 row(btn('buy:'+p.key,esc(p.name)+'<small>'+esc(s.accounts[p.id].name)+' · '+(p.date?dateText(p.date):'Без даты')+'</small>','link'),'<strong>'+money(p.value)+'</strong><button type="button" class="delete" data-a="remove:'+p.key+'" aria-label="Удалить: '+esc(p.name)+'"><svg viewBox="0 0 24 24"><path d="M4 6h16M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7"/></svg></button>')).join('')
 return card(rows+row('Всего запланировано','<strong>'+money(sum(s.purchases.map(p=>p.value)))+'</strong>'))
}

function accountCards(editable=false){
 const standard=['vault','fund','trip','health','fun']
 const order=[...standard.filter(k=>s.accounts[k]),...Object.keys(s.accounts).filter(k=>!['life',...standard].includes(k))]
 const all=order.map(k=>s.accounts[k]).filter(Boolean),total=sum(all.map(a=>a.balance))
 const cards=order.map(k=>{
  const a=s.accounts[k]
  if(!a)return ''
  const target=a.target||0
  let pct,detail
  if(target){
   pct=Math.min(100,Math.round(a.balance/target*100))
   detail=pct+'% цели · осталось '+money(Math.max(0,target-a.balance))
  }else if(k==='life'){
   pct=a.balance?Math.min(100,Math.round(Math.max(0,freeLife())/a.balance*100)):0
   detail='Свободно после планов · '+pct+'%'
  }else{
   pct=total?Math.round(a.balance/total*100):0
   detail='Доля всех счетов · '+pct+'%'
  }
  const glyph={life:'↗',vault:'⌁',fund:'◉',trip:'⌖',health:'＋',fun:'✳'}[k]||'＋'
  const fillScale=pct>0?(10000/pct):100
  const meter=editable
   ?'<div class="meter"><span style="width:'+pct+'%;--fill-scale:'+fillScale+'%"></span></div>'
   :'<div class="meter"><span data-progress-target="'+pct+'" style="width:'+pct+'%;--fill-scale:'+fillScale+'%"></span></div>'
  const inner='<div class="account-head"><span class="account-name">'+esc(a.name)+'</span><span class="account-glyph">'+glyph+'</span></div><div class="account-balance">'+money(a.balance)+'</div><div class="account-detail">'+detail+'</div>'+meter
  return editable?'<button type="button" class="account-card '+k+'" data-a="acc:'+k+'">'+inner+'</button>':'<article class="account-card '+k+'">'+inner+'</article>'
 }).join('')
 const create=editable
  ?'<button type="button" class="account-card create-account-card '+(all.length%2===0?'full-row':'')+'" data-a="acc"><span class="create-account-icon"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg></span><span class="create-account-label">Создать счет</span></button>'
  :''
 return '<div class="account-grid">'+cards+create+'</div>'
}
function readonlyPurchases(){
 if(!s.purchases.length)return box('Запланированных покупок пока нет')
 return '<div class="planned-card">'+s.purchases.slice().sort((a,b)=>(a.date||'9999').localeCompare(b.date||'9999')).map(p=>row('<div>'+esc(p.name)+'<small>'+esc(s.accounts[p.id].name)+' · '+(p.date?dateText(p.date):'Без даты')+'</small></div>','<strong>'+money(p.value)+'</strong>')).join('')+row('Всего запланировано','<strong>'+money(sum(s.purchases.map(p=>p.value)))+'</strong>')+'</div>'
}
function readonlyPlans(){
 const items=s.plans.filter(p=>p.left)
 if(!items.length)return box('Нет незавершенных планов восстановления')
 return items.map(p=>'<div class="plan-summary '+p.id+'">'+row('<div>'+esc(p.name)+'<small>Вернуть в '+esc(s.accounts[p.id].name)+'</small></div>','<strong>'+money(p.left)+'</strong>')+'<progress max="'+p.total+'" value="'+(p.total-p.left)+'"></progress><small>План на следующую выплату · '+money(Math.ceil(p.left/p.count))+'</small></div>').join('')
}

function animateHomeProgress(){
 const root=$('view')
 const reduced=window.matchMedia&&window.matchMedia('(prefers-reduced-motion: reduce)').matches
 root.querySelectorAll('.meter span[data-progress-target]').forEach(el=>{
  const target=Math.max(0,Math.min(100,Number(el.dataset.progressTarget)||0))
  if(reduced){el.style.width=target+'%';return}
  el.style.width='0%'
  requestAnimationFrame(()=>{el.style.width=target+'%'})
 })
 if(reduced)return
 root.querySelectorAll('progress').forEach(p=>{
  const target=Number(p.value)||0
  if(target<=0)return
  p.value=0
  const start=performance.now(),duration=1150
  const tick=now=>{
   const t=Math.min(1,(now-start)/duration)
   const eased=1-Math.pow(1-t,3)
   p.value=target*eased
   if(t<1)requestAnimationFrame(tick)
   else p.value=target
  }
  requestAnimationFrame(tick)
 })
}

function render(){
 const animateOnEntry=tab==='home'&&lastRenderedTab!=='home'
 lastRenderedTab=tab
 const navIcons={home:'<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M9 21V14.1528C9 13.5226 9.53726 13.0116 10.2 13.0116H13.8C14.4627 13.0116 15 13.5226 15 14.1528V21M11.3046 3.21117L3.50457 8.48603C3.18802 8.7001 3 9.04665 3 9.41605V19.2882C3 20.2336 3.80589 21 4.8 21H19.2C20.1941 21 21 20.2336 21 19.2882V9.41605C21 9.04665 20.812 8.70011 20.4954 8.48603L12.6954 3.21117C12.2791 2.92961 11.7209 2.92961 11.3046 3.21117Z"/></svg>',goals:'<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17.7599 3.04004H3.89323C3.06849 3.04004 2.40168 3.92668 2.40091 4.84004C2.3999 6.04004 3.06849 7.22671 3.89324 7.22671H19.4666C20.6448 7.22671 21.5999 6.98183 21.5999 8.16004V18.4C21.5999 19.8139 20.4538 20.96 19.0399 20.96H4.9599C3.54605 20.96 2.3999 19.8139 2.3999 18.4V5.44004"/><path d="M16.4966 13.2633L16.4799 13.28"/></svg>',add:'<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.7" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>',plan:'<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M7.14286 7.90176H16.7812M6.48512 2.4375V4.07698M17.3125 2.4375V4.07678M20.5 7.07678L20.5 18.5625C20.5 20.2194 19.1569 21.5625 17.5 21.5625H6.5C4.84315 21.5625 3.5 20.2194 3.5 18.5625V7.07678C3.5 5.41992 4.84315 4.07678 6.5 4.07678H17.5C19.1569 4.07678 20.5 5.41992 20.5 7.07678Z"/></svg>',history:'<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14.625 14.25L11.25 13.125V8.42087M20.25 12C20.25 7.02944 16.2206 3 11.25 3C6.27944 3 2.25 7.02944 2.25 12C2.25 16.9706 6.27944 21 11.25 21C14.5813 21 17.4898 19.1901 19.046 16.5M17.7811 11.0123L20.0311 13.2623L22.2811 11.0123"/></svg>'};
 $('nav').innerHTML=Object.entries({home:'Главная',goals:'Счета',add:'',plan:'Планы',history:'История'}).map(([k,v])=>btn(k,navIcons[k]+(v?`<span>${v}</span>`:''),k===tab?'active':k==='add'?'add':'')).join('')
 const list=accountCards(true)
 const plans=s.plans.filter(p=>p.left).map(p=>'<div class="plan-summary '+p.id+'">'+row(esc(p.name)+'<small>Вернуть в '+esc(s.accounts[p.id].name)+'</small>',btn('repay:'+p.key,money(p.left)))+'<progress value="'+(p.total-p.left)+'" max="'+p.total+'"></progress><small>План на следующую выплату · '+money(Math.ceil(p.left/p.count))+'</small></div>').join('')
 const batch=s.batch, pending=batch?.rows.filter(x=>!x.done&&x.value)
 const checklist=pending?.length?'<h2>Осталось распределить · '+money(sum(pending.map(r=>r.value)))+'</h2>'+card(batch.rows.map((r,i)=>r.value?row(esc(r.label),'<strong>'+money(r.value)+'</strong>'+(r.done?'✓':btn('tick:'+i,'○','check'))):'').join(''))+'<small>Нажми на кружок, когда переведешь деньги</small>':''
 const rules=s.rules.map((r,i)=>row(esc(r.name)+'<small>'+(r.type||'Каждая выплата')+' · '+esc(s.accounts[r.id]?.name||'Отдельно')+(r.until?' до '+dateText(r.until):'')+'</small>',btn('rule:'+i,money(r.amount)))).join('')
 const total=sum(Object.values(s.accounts).map(a=>a.balance))
 const pages={
 home:monthTitle()+'<div class="hero"><div class="eyebrow">ДО СЛЕДУЮЩЕЙ ВЫПЛАТЫ</div><div class="hero-value">'+money(freeLife())+'</div><div class="hero-meta">Баланс '+money(life())+' · Запланировано '+money(reserved('life','',s.next))+'</div><div class="hero-stats"><div><small>В день</small><strong>'+daily(Math.max(0,freeLife()))+'</strong></div><div><small>Дней осталось</small><strong>'+(days()||'–')+'</strong></div></div><div class="next-pay"><span>Следующая выплата</span><strong>'+(s.next?dateText(s.next):'Не указана')+'</strong></div></div>'+
 '<h2>Мои счета <small style="display:inline;color:#777;font:10px var(--mono);margin-left:5px">'+money(total)+' всего</small></h2>'+accountCards(false)+
 '<h2>Запланированные покупки</h2>'+readonlyPurchases()+
 '<h2>Восстановление накоплений</h2>'+(readonlyPlans())+
 '<h2>Последние операции</h2>'+card(s.history.slice(0,4).map(h=>row(esc(h.title)+'<small>'+esc(h.date)+'</small>',h.value===null?'':'<strong>'+money(h.value)+'</strong>')).join('')||'<p class="note">Пока нет операций</p>'),
 goals:'<h1>Счета и цели</h1>'+list+'<p class="note">Нажми на счет, чтобы изменить баланс или задать цель. Цели пополняются в порядке списка, свободный остаток идет в Сокровищницу.</p>',
 plan:'<h1>Планирование</h1>'+checklist+btn('period','Выплата · '+dateText(s.next),'wide')+'<h2>Покупки</h2>'+purchaseList()+'<small>В дневном бюджете учтены покупки со счета На жизнь до выплаты и без даты.</small>'+btn('buy','＋ Запланировать покупку','wide')+'<h2>Восстановление</h2>'+(plans||box('Здесь появятся суммы, которые нужно вернуть после покупок.'))+'<h2>Обязательные расходы</h2>'+card(rules)+btn('rule','＋ Добавить расход по графику','wide'),
 history:'<h1>История</h1>'+card(s.history.map(h=>row(esc(h.title)+'<small>'+esc(h.date)+'</small>',h.value===null?'':'<strong>'+money(h.value)+'</strong>')).join('')||'<p class="note">Пока нет операций</p>')}
 $('view').innerHTML=pages[tab]
 $('view').querySelectorAll('progress').forEach(p=>{
  const ratio=p.max>0?Math.max(0,Math.min(1,p.value/p.max)):0
  p.style.setProperty('--fill-scale',(ratio>0?100/ratio:100)+'%')
 })
 if(animateOnEntry)animateHomeProgress()
}

function show(title,html,save,label='Сохранить',calc){
 saveForm=save;preview=calc
 form.innerHTML=row('<h2>'+title+'</h2>',btn('close','Закрыть','link'))+html+'<output id="out"></output><p class="err" id="err"></p>'+(save?'<button class="primary">'+label+'</button>':'')
 if(!modal.open)modal.showModal()
 modal.scrollTop=0;update()
}
const values=()=>Object.fromEntries(new FormData(form))
function update(){try{$('out').innerHTML=preview?preview(values()):'';const transfer=$('transfer-preview');if(transfer){const v=values(),dest=s.accounts[v.destination],sourceId=transfer.dataset.source,source=s.accounts[sourceId];transfer.innerHTML=dest&&source?'На '+esc(dest.name)+' будет переведено <strong>'+money(source.balance)+'</strong><br>Новый баланс: <strong>'+money(dest.balance+source.balance)+'</strong>':''}}catch(e){$('out').textContent=e.message}}
form.oninput=update
form.onchange=update
form.onsubmit=async e=>{
 e.preventDefault();if(busy)return
 busy=true;const old=structuredClone(s)
 try{await saveForm(values());await storeState();modal.close();render()}
 catch(err){s=old;$('err').textContent=err.message}
 finally{busy=false}
}
function action(a,k){
 if(!dbReady){$('storage-note').textContent=dbError?'Хранилище недоступно: '+dbError:'Подожди, загружаем данные…';return}
 if(busy)return
 if(a==='close')return modal.close()
 if(paths[a]&&a!=='add'){if(tab!==a){tab=a;render()}window.scrollTo(0,0);return}
 if(a==='add')return show('Добавить',[['pay','Выплата'],['spend','Расход'],['buy','Покупка'],['balance','Корректировка остатка'],['rule','Обязательный платеж']].map(([x,t])=>btn(x,t,'wide')).join(''))
 if(a==='balance'||a==='acc'){
 let id=a==='balance'?'life':k,old=s.accounts[id]||account('')
 const deleteControl=id&&id!=='life'?'<div class="account-delete-wrap"><p class="note">При удалении счета весь остаток можно перевести на другой счет. Запланированные покупки и планы восстановления тоже будут перенесены.</p>'+btn('delete-account:'+id,'Удалить счет','danger-action')+'</div>':''
 return show(id?'Изменить счет':'Новый счет',(id==='life'?'':field('name','Название',old.name,'text','required maxlength="60"'))+amount('balance','Фактический остаток, ₽',num(old.balance))+(id==='life'?'':amount('target','Цель, ₽ · 0 без цели',num(old.target))+field('by','Срок достижения',old.by,'date')+deleteControl),v=>{
 const x={name:v.name||old.name,balance:cents(v.balance),target:cents(v.target||0),by:v.by||''};s.accounts[id||uid()]=x;log('Сверка · '+x.name,x.balance-old.balance)
 },'Сохранить',v=>id==='life'?box('В день · '+daily(Math.max(0,cents(v.balance)-reserved('life','',s.next)))):'')
 }
 if(a==='delete-account'){
  const source=s.accounts[k]
  if(!source||k==='life')return
  const destinations=Object.fromEntries(Object.entries(s.accounts).filter(([id])=>id!==k).map(([id,x])=>[id,x.name]))
  const destinationDefault=Object.keys(destinations).includes('fund')?'fund':Object.keys(destinations)[0]
  return show('Удалить счет',
   box('Счет <strong>'+esc(source.name)+'</strong> · '+money(source.balance))+
   pick('destination','Куда перевести остаток',destinations,destinationDefault)+
   '<div id="transfer-preview" class="transfer-preview" data-source="'+esc(k)+'"></div>'+
   '<p class="note">Все запланированные покупки, планы восстановления и обязательные платежи, привязанные к этому счету, будут перенесены на выбранный счет. Сам счет будет удален.</p>'+btn('close','Отмена','wide'),
   v=>{
    const destinationId=v.destination
    if(!s.accounts[k])throw Error('Счет уже удален')
    if(!destinationId||destinationId===k||!s.accounts[destinationId])throw Error('Выбери счет для перевода')
    const from=s.accounts[k],to=s.accounts[destinationId],amount=from.balance
    to.balance+=amount
    for(const item of s.purchases)if(item.id===k)item.id=destinationId
    for(const item of s.plans)if(item.id===k)item.id=destinationId
    for(const item of s.rules)if(item.id===k)item.id=destinationId
    if(s.batch?.rows)for(const item of s.batch.rows)if(item.id===k){item.id=destinationId;if(item.label===from.name)item.label=to.name}
    delete s.accounts[k]
    if(amount>0)log('Перевод · '+from.name+' → '+to.name,amount)
    log('Удален счет · '+from.name,null)
   },'Удалить и перевести')
 }
 if(a==='period')return show('График выплат',field('last','Последняя выплата',s.last,'date')+field('next','Следующая выплата',s.next,'date','required'),v=>{s.next=v.next;s.last=v.last;log('Следующая выплата · '+v.next)},'Сохранить',v=>v.last?box('Прогноз · '+dateText(forecast(v.last,s))):'')
 if(a==='rule'){
 let r=s.rules[k]||{name:'',amount:0,id:(s.accounts.vault?'vault':firstSavings()),type:'',until:''}
 return show('Обязательный расход',field('name','Название',r.name,'text','required')+amount('value','Сумма, ₽',num(r.amount))+pick('id','Куда направить',{'':'Оплатить отдельно',...accounts()},r.id)+pick('type','Когда',{'':'Каждая выплата',...types},r.type)+field('until','Дата окончания',r.until,'date')+(k!==undefined?check('remove','Удалить правило'):''),v=>{
 if(v.remove){s.rules.splice(+k,1);return}
 s.rules[k??s.rules.length]={name:v.name,id:v.id,amount:cents(v.value),type:v.type,until:v.until}
 })
 }
 if(a==='remove'){
 const p=s.purchases.find(x=>x.key===k)
 if(!p)return
 const after=s.accounts[p.id].balance-reserved(p.id,k)
 return show('Удалить покупку?',box(esc(p.name)+' · '+money(p.value))+
 (p.id==='life'?'':row('После планов · '+esc(s.accounts[p.id].name),'<strong>'+money(after)+'</strong>'))+
 row('На жизнь до выплаты','<strong>'+money(freeLife(k))+'</strong>')+
 row('В день','<strong>'+daily(Math.max(0,freeLife(k)))+'</strong>')+
 '<small>Изменится только прогноз. Деньги со счета не спишутся.</small>'+btn('close','Отмена','wide'),()=>{
 s.purchases=s.purchases.filter(x=>x.key!==k)
 },'Удалить из плана')
 }
 if(a==='spend'||a==='buy'){
 const buy=a==='buy',p=s.purchases.find(x=>x.key===k),id=p?.id||(buy?(s.accounts.fund?'fund':firstSavings()):'life')
 return show(buy?'Покупка':'Расход',amount('value','Сумма, ₽',p?num(p.value):'')+field('name','Название',p?.name||'')+pick('id','Откуда списать',accounts(),id)+(buy?field('date','Планируемая дата',p?.date||'','date')+pick('mode','Действие',{plan:'Сохранить план',now:'Покупка совершена'},'plan'):'')+pick('count','Вернуть на счет',{'0':'Не восстанавливать','1':'Как можно скорее','2':'За 2 выплаты','3':'За 3 выплаты','4':'За 4 выплаты'},String(p?.count??(buy?1:0))),v=>{
 if(p)s.purchases=s.purchases.filter(x=>x.key!==k)
 
 const value=cents(v.value),name=v.name||(buy?'Покупка':'Расход'),acc=s.accounts[v.id]
 if(!value)throw Error('Укажи стоимость')
 if(v.mode==='plan'){s.purchases.push({name,id:v.id,date:v.date,count:+v.count,value,key:k||uid()});tab='plan';return}
 if(value>acc.balance)throw Error('На счете недостаточно денег. Проверь остаток или источник.')
 acc.balance-=value;log(name+' · '+acc.name,-value)
 if(+v.count)s.plans.push({id:v.id,key:uid(),name,total:value,left:value,count:+v.count})
 },'Подтвердить',v=>{
 if(!v.value)return ''
 let x=cents(v.value),rest=s.accounts[v.id].balance-reserved(v.id,k)-x
 const projected=freeLife(k)-(v.id==='life'&&(v.mode!=='plan'||!s.next||!v.date||v.date<s.next)?x:0)
 return box('После покупки · '+money(rest)+'<br>На жизнь · '+money(projected)+'<br>В день · '+daily(Math.max(0,projected))+(+v.count?'<br>План возврата без учета дохода · '+split(x,+v.count).map(money).join(' + '):''))
 })
 }
 if(a==='repay'){
 const p=s.plans.find(x=>x.key===k)
 return show('Восстановление',box(esc(p.name)+' · осталось '+money(p.left))+amount('value','Уже вернула из внешних средств, ₽','0')+check('cancel','Завершить план без возврата остатка'),v=>{
 const x=cents(v.value);if(x>p.left)throw Error('Сумма больше остатка')
 if(s.batch?.rows.some(r=>r.plan===k&&!r.done&&r.value))throw Error('Сначала заверши текущее распределение')
 p.left=v.cancel?0:p.left-x;s.accounts[p.id].balance+=x;log('Восстановление · '+p.name,x)
 })
 }
 if(a==='pay'){
 if(s.batch?.rows.some(r=>r.value&&!r.done))return show('Есть незавершенные переводы',box('Заверши текущий чек-лист в разделе "Планы".'))
 const d=today()
 let rows=[],signature=''
 const total=v=>sum(rows.map((_,i)=>cents(v['r'+i])))
 return show('Новая выплата',amount('income','Получено, ₽')+pick('type','Тип выплаты',types,s.type)+field('last','Дата поступления',d,'date','required')+field('next','Следующая выплата',forecast(d,s),'date','required')+'<div id="parts"></div>',v=>{
 if(!rows.length||total(v)!==cents(v.income))throw Error('Распредели всю выплату без остатка')
 rows.forEach((r,i)=>{r.value=cents(v['r'+i]);if(r.plan&&r.value>s.plans.find(p=>p.key===r.plan).left)throw Error('Проверь сумму возврата')})
 s.next=v.next;s.last=v.last;s.type=v.type==='Аванс'?'Зарплата':'Аванс'
 s.batch={rows,amount:cents(v.income)};log(v.type+' · '+v.last,cents(v.income));tab='plan'
 },'Сохранить чек-лист',v=>{
 const sig=JSON.stringify([v.income,v.last,v.next,v.type])
 if(sig!==signature){
 rows=[];$('parts').innerHTML=''
 if(!v.income||!cents(v.income))return ''
 rows=allocate(s,cents(v.income),v.last,v.next,v.type)
 const fallback=s.accounts.fund?'fund':firstSavings();if(!rows.some(r=>r.id===fallback&&!r.plan))rows.push({id:fallback,label:s.accounts[fallback].name,value:0,want:0,done:false})
 $('parts').innerHTML='<h2>Распределение</h2>'+rows.map((r,i)=>amount('r'+i,r.label?esc(r.label)+(r.value<r.want?' · нужно '+money(r.want):''):'Сумма',num(r.value))).join('')
 signature=sig
 }
 return box('На покупки из бюджета до выплаты · '+money(reserved('life','',v.next))+'<br>Осталось распределить · '+money(cents(v.income)-total(values()))+'<br>Баланс изменится после отметки перевода')
 })
 }
 if(a==='tick'){
 const r=s.batch.rows[k]
 return show('Подтвердить перевод',box(esc(r.label)+' · '+money(r.value))+'<small>Подтверди, если уже распределила эту сумму. Приложение не отправляет деньги.</small>',()=>{if(!r.done){confirmRow(s,r);log('Распределено · '+r.label,r.value)}},'Готово')
 }
 if(a==='settings')return show('Настройки',amount('rate','Бюджет на день, ₽',num(s.rate))+field('interval','Интервал выплат, дней',s.interval,'number','min="1" max="90" required')+check('use','Вычитать остаток из суммы на жизнь',s.use)+field('off','Выходные дополнительно · ГГГГ-ММ-ДД через пробел',s.off.join(' '))+field('work','Рабочие исключения · ГГГГ-ММ-ДД через пробел',s.work.join(' '))+'<h2>Данные на этом устройстве</h2>'+btn('backup','Скачать копию JSON','wide')+btn('restore','Восстановить из файла','wide')+'<p class="note">Копия содержит суммы в открытом виде. Храни ее в личной папке. Облачной синхронизации нет.</p>',v=>{
 s.rate=cents(v.rate);s.interval=+v.interval;s.use=!!v.use
 for(let k of ['off','work']){s[k]=v[k].split(/[ ,]+/).filter(Boolean);if(s[k].some(d=>!Number.isInteger(day(d))||iso(day(d))!==d))throw Error('Проверь даты')}
 })
 if(a==='backup'){
 const el=document.createElement('a');el.href=URL.createObjectURL(new Blob([JSON.stringify(s)],{type:'application/json'}));el.download='Kazna-'+today()+'.json';el.click();setTimeout(()=>URL.revokeObjectURL(el.href),60000);return
 }
 if(a==='restore')return show('Восстановить копию',field('copy','Файл Казны','','file','accept=".json" required')+check('ok','Заменить текущие данные данными из файла'),async v=>{
 if(!v.ok)throw Error('Подтверди замену данных')
 const x=JSON.parse(await v.copy.text())
 validate(x);s=x;tab='home'
 },'Восстановить')
}
function validate(x){
 const fail=()=>{throw Error('Формат резервной копии не подходит')}
 const id=k=>typeof k==='string'&&/^[a-z0-9-]+$/.test(k)
 const cash=n=>Number.isSafeInteger(n)&&n>=0
 if(x.version!==1||!cash(x.rate)||!Number.isInteger(x.interval)||x.interval<1||x.interval>90||typeof x.next!=='string'||typeof x.last!=='string')fail()
 for(const k of ['rules','plans','purchases','history','off','work'])if(!Array.isArray(x[k]))fail()
 if(!x.accounts||!x.accounts.life)fail()
 for(const [k,a] of Object.entries(x.accounts))if(!id(k)||!cash(a.balance)||!cash(a.target)||typeof a.name!=='string'||typeof a.by!=='string')fail()
 for(const p of [...x.plans,...x.purchases])if(!id(p.key)||!id(p.id)||!Object.hasOwn(x.accounts,p.id)||!Number.isInteger(p.count)||p.count<0||p.count>4)fail()
 for(const p of x.plans)if(!cash(p.left)||!cash(p.total)||p.left>p.total||!p.count)fail()
 for(const p of x.purchases)if(!cash(p.value))fail()
 for(const r of [...x.rules,...(x.batch?.rows||[])])if((r.id!==''&&(!id(r.id)||!Object.hasOwn(x.accounts,r.id)))||!cash(r.value??r.amount))fail()
 for(const h of x.history)if(h.value!==null&&!Number.isSafeInteger(h.value))fail()
 if(x.batch&&(!Array.isArray(x.batch.rows)||sum(x.batch.rows.map(r=>r.value))!==x.batch.amount))fail()
}
form.addEventListener('input',e=>{if(e.target.name==='last'&&e.target.value){try{form.elements.next.value=forecast(e.target.value,s)}catch{form.elements.next.value=''}}},true)
document.addEventListener('click',e=>{const b=e.target.closest('[data-a]');if(b)action(...b.dataset.a.split(':'))})
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&db&&!modal.open)render()})
setInterval(()=>{if(db&&!modal.open)render()},60000)
if('serviceWorker'in navigator&&location.protocol!=='file:')navigator.serviceWorker.register('./sw.js').catch(()=>{$('nav').title='Офлайн-режим недоступен'})
start().catch(e=>{dbError=e.message||String(e);$('storage-note').textContent='Не удалось открыть хранилище: '+dbError;$('view').innerHTML='<div class="box">Не удалось загрузить данные. Проверь разрешение на хранение данных сайта и обнови страницу</div>';console.error('Kazna storage error',e)})
