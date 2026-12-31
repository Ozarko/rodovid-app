const $ = s => document.querySelector(s)
const icons = {
 replay:'M4 4v6h6M4 10a8.5 8.5 0 1 1 1 7',
 back:'M20 12H4l7-7M4 12l7 7',
 search:'M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0ZM15 15l6 6',
 home:'M20 12a8 8 0 1 1-16 0 8 8 0 0 1 16 0ZM12 1v5m0 12v5M1 12h5m12 0h5M14 12a2 2 0 1 1-4 0 2 2 0 0 1 4 0Z',
 tree:'M2 3h7v5H2zM15 3h7v5h-7zM9 16h6v5H9zM5 8v1q0 3 7 3t7-3V8M12 12v4',
 profile:'M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM4 21a8 7 0 0 1 16 0Z',
 archive:'M4 9v11h16V9M2 4h20v5H2zM10 13h4',
 ai:'M10 4Q10 12 2 13Q10 14 10 22Q11 14 18 13Q11 12 10 4ZM19 2v6m-3-3h6',
 next:'M9 5l7 7-7 7',close:'M5 5l14 14M19 5L5 19'
}
const icon = k => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${icons[k]}"/></svg>`
for(const k of ['replay','back','search','home']) $('#'+k).insertAdjacentHTML('afterbegin',icon(k))
$('[data-close]').innerHTML=icon('close')
const pages={tree:'Дерево',profile:'Профіль',archive:'Архів',ai:'ШІ-гід'}
$('nav').innerHTML=Object.entries(pages).map(([k,v])=>`<button data-page="${k}">${icon(k)}${v}</button>`).join('')

// Entirely fictional records. Parent indices also determine the reverse links.
const people=[
 ['Софія Верес','1948–2021','Коломия',0,[1,2],1967,'Закінчила училище ткацтва'],
 ['Михайло Верес','1919–1992','Косів',1,[5,6],1946,'Переїхав до Коломиї'],
 ['Ганна Левицька','1924–2006','Коломия',0,[7,8],1951,'Відкрила швейну майстерню'],
 ['Олена Бойко','1971','Коломия',0,[0,9],1994,'Почала викладати музику'],
 ['Андрій Бойко','1975','Коломия',1,[0,9],1998,'Відкрив книгарню'],
 ['Петро Верес','1891–1962','Косів',1,[],1912,'Став майстром кераміки'],
 ['Ірина Коваль','1897–1980','Кути',0,[],1917,'Оселилася в Косові'],
 ['Іван Левицький','1899–1970','Снятин',1,[],1922,'Переїхав до Коломиї'],
 ['Марія Дуб','1902–1986','Коломия',0,[],1920,'Почала вчителювати'],
 ['Ярослав Бойко','1946–2018','Кути',1,[],1969,'Переїхав до Коломиї']
].map(([name,dates,town,male,parents,year,event],id)=>({
 id,name,dates,town,male,parents,year,event,born:dates.slice(0,4),
 initials:name.split(' ').map(s=>s[0]).join('')
}))
const children=p=>people.filter(c=>c.parents.includes(p.id))
const parents=p=>p.parents.map(i=>people[i])
const role=(p,up)=>up?(p.male?'Батько':'Мати'):(p.male?'Син':'Донька')
let state={id:0,page:'tree',depth:0}
history.replaceState(state,'')
function go(id,page='tree'){
 if(id!==state.id || page!==state.page){
   state={id,page,depth:state.depth+1}
   history.pushState(state,'')
 }
 render()
}
window.onpopstate=e=>{
 if(!e.state)return
 document.querySelectorAll('dialog[open]').forEach(d=>d.close())
 state=e.state
 render()
}
$('#back').onclick=()=>history.back()
$('#home').onclick=()=>go(0)
const badge=p=>`<span class="badge" aria-hidden="true">${p.initials}</span>`
function branch(list,up){
 if(!list.length)return `<div class="empty">${up?'Немає записів про батьків':'Немає записів про дітей'}<button data-page="archive">Переглянути архів ${icon('next')}</button></div>`
 const paths=list.map((_,i)=>{
   const x=list.length===1?180:i?270:90
   return [-1,0,1].map(n=>`<path pathLength="1" d="M${x} 0 C${x+n*12} 40 ${180+n*16} 20 180 64"/>`).join('')+`<circle cx="${x}" cy="3" r="3"/>`
 }).join('')
 return `<div class="branch ${up?'up':'down'}">
 <div class="relatives">${list.map(q=>`<button data-id="${q.id}">${badge(q)}<span>${role(q,up)}${q.id===0?' · Ви':''}</span><b>${q.name}</b><small>${q.dates}</small></button>`).join('')}</div>
 <svg class="threads" aria-hidden="true" viewBox="0 0 360 64" preserveAspectRatio="none">${paths}<circle cx="180" cy="61" r="3"/></svg></div>`
}
function tree(p){
 return `<div class="map">${branch(parents(p),true)}
 <button class="center" data-page="profile">${badge(p)}<span><em>${p.id?'У фокусі':'Ви'} · ${p.town}</em><b>${p.name}</b><small>${p.dates}</small></span>${icon('next')}<span class="sr">Відкрити профіль</span></button>
 ${branch(children(p),false)}</div>`
}
function sources(p){
 return `<details><summary>Запис про народження</summary>Книга реєстрації за ${p.born} рік, аркуш ${12+p.id}. Місце народження — ${p.town}.</details>
 <details><summary>Родинний щоденник</summary>Сторінка ${30+p.id}, ${p.year} рік. «${p.event}».</details>`
}
function reading(p,page){
 const heading=`<button class="subject" data-page="tree">${badge(p)}<span><b>${p.name}</b><small>${p.dates} · ${p.town}</small></span>${icon('tree')}</button>`
 const events=[[p.born,'Народження, '+p.town],[p.year,p.event]]
 if(p.dates.length>4)events.push([p.dates.slice(-4),'Смерть'])
 const kin=[...parents(p),...children(p)]
 const body={
 profile:`<h2>Життєпис</h2>${events.map(([y,t])=>`<p class="event"><strong>${y}</strong>${t}</p>`).join('')}<h2>Джерела</h2>${sources(p)}`,
 archive:`<h2>Особисті джерела</h2>${sources(p)}<h2>Родинні записи</h2>${kin.map(q=>`<button class="record" data-source="${q.id}"><span>${q.name}<small>Запис про народження · ${q.born}</small></span>${icon('next')}</button>`).join('')}`,
 ai:`<h2>Про що дізнатися?</h2>
 <details><summary>Що відомо про цю людину?</summary>Місце народження — ${p.town} (${p.born}). У щоденнику за ${p.year} рік є згадка «${p.event}».<button data-page="archive">До джерел ${icon('next')}</button></details>
 <details><summary>Хто поруч у дереві?</summary>${kin.map(q=>`<button data-id="${q.id}">${role(q,p.parents.includes(q.id))} · ${q.name}</button>`).join('')}</details>
 <details><summary>Що ще варто перевірити?</summary>${parents(p).length?'Звірте імена батьків із записом про шлюб. Дати шлюбу в архіві поки немає.':'Пошукайте повний запис про народження за '+p.born+' рік, щоб встановити імена батьків.'}</details><p>Демо ШІ-гіда використовує готові відповіді без підключення до мережі.</p>`
 }
 return `<article><h1>${pages[page]}</h1>${heading}${body[page]}<footer>Усі люди й записи вигадані.</footer></article>`
}
function render(){
 const {page,id,depth}=state,p=people[id],main=$('main')
 $('#back').disabled=!depth
 document.querySelectorAll('nav button').forEach(b=>b.setAttribute('aria-current',b.dataset.page===page?'page':'false'))
 main.innerHTML=page==='tree'?tree(p):reading(p,page)
 main.setAttribute('aria-label',pages[page]+' · '+p.name)
 main.scrollTop=0
 main.focus({preventScroll:true})
}
const finder=$('#finder'),input=$('input')
function results(){
 const list=people.filter(p=>[p.name,p.dates,p.town].join(' ').toLowerCase().includes(input.value.trim().toLowerCase()))
 $('#finder section').innerHTML=list.map(p=>`<button class="record" data-id="${p.id}">${badge(p)}<span>${p.name}${p.id?'':' · Ви'}<small>${p.dates} · ${p.town}</small></span>${icon('next')}</button>`).join('')||'<p role="status">Збігів немає. Спробуйте прізвище або рік.</p>'
}
$('#search').onclick=()=>{
 input.value=''
 results()
 finder.showModal()
 input.focus()
}
input.oninput=results
input.onkeydown=e=>{if(e.key==='Enter')$('#finder section button')?.click()}
document.onclick=e=>{
 const b=e.target.closest('button')
 if(!b)return
 const {id,page,source,close}=b.dataset
 if(close!==undefined || id!==undefined)finder.close()
 if(id!==undefined)go(+id)
 if(page)go(state.id,page)
 if(source!==undefined){
  go(+source,'archive')
  $('details').open=true
 }
}
render()
