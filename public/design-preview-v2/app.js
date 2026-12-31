// Entirely fictional family and archive.
const people = [
 ['Софія Верес','1948–2021','Коломия','Вчителька музики','Збирала колискові Покуття. У її зошиті збереглися слова пісень, які співала мати.',[1,2], 'Мати'],
 ['Михайло Верес','1919–1992','Косів','Різьбяр','Навчився різьбити у батьковій майстерні. Вирізав для Софії скриньку з грушевого дерева.',[5,6],'Батько'],
 ['Ганна Левицька','1924–2006','Кути','Ткаля','Працювала на домашньому верстаті. Дарувала онукам ткані крайки.',[7,8],'Мати'],
 ['Олена Бойко','1971','Чернівці','Редакторка','Упорядкувала мамині записи пісень і переплела їх у дві книжки.',[0,9],'Мати'],
 ['Андрій Бойко','1975','Чернівці','Архітектор','Замалював родинну хату в Коломиї перед перебудовою.',[0,9],'Батько'],
 ['Петро Верес','1889–1960','Косів','Столяр','Виготовляв дерев’яні рами й віконниці.',[],'Батько'],
 ['Ірина Коваль','1895–1972','Яворів','Кравчиня','Зберігала викрійки у полотняній торбі.',[],'Мати'],
 ['Лев Левицький','1897–1964','Кути','Пекар','Тримав пекарню разом із сестрою.',[],'Батько'],
 ['Дарина Гук','1901–1985','Вижниця','Вишивальниця','Навчила Ганну добирати кольори для крайок.',[],'Мати'],
 ['Роман Бойко','1945–2013','Чернівці','Інженер','Записував родинні свята на плівку.',[],'Батько']
].map(([name,years,place,job,bio,parents,role],id)=>({id,name,years,place,job,bio,parents,role}))
const archive=[
 [1912,5,'Книга замовлень','Перший запис про замовлення шести віконниць для школи.'],
 [1940,1,'Свідоцтво майстра','У свідоцтві зазначено фах різьбяра та місце навчання в Косові.'],
 [1956,2,'Альбом узорів','На звороті аркуша з червоним ромбом є присвята доньці Софії.'],
 [1969,0,'Зошит колискових','Дванадцять записів із Коломиї та Кутів. Поряд із першою піснею Софія зазначила ім’я матері.'],
 [1984,9,'Родинна кіноплівка','На етикетці Роман підписав усіх учасників літньої подорожі.'],
 [1998,4,'Ескіз будинку','На плані подвір’я позначено стару грушу.'],
 [2018,3,'Збірка пісень','Дві рукописні книжки з нотами та примітками Софії.']
]
const main=document.querySelector('main'), dialog=document.querySelector('#research')
const pages={tree:'Родинне дерево',profile:'Профіль',archive:'Родинний архів'}
let state={page:'tree',id:0}, trail=[]
const arrow='<svg aria-hidden="true" viewBox="0 0 24 24"><path d="m9 5 7 7-7 7"/></svg>'
function relative(id){
  const p=people[id]
  const label=p.parents.includes(state.id)?(p.role==='Мати'?'Донька':'Син'):p.role
  return `<button class="relative" data-id="${id}"><small>${label}</small><b>${p.name}</b>${p.years}</button>`
}
function vine(count){
  return `<svg aria-hidden="true" class="vine" viewBox="0 0 360 60" preserveAspectRatio="none">
    ${(count===1?['M180 60V0']:['M180 60C180 14 90 48 90 0','M180 60C180 14 270 48 270 0']).map(d=>`<path pathLength="1" d="${d}"/>`).join('')}
    <path class="leaf" d="M180 53Q155 48 153 31Q173 33 180 53M180 48Q180 21 199 16Q198 35 180 48"/>
  </svg>`
}
function tree(p){
  const children=people.filter(q=>q.parents.includes(p.id))
  return `<section class="map">
  ${p.parents.length?`<div class="pair">${p.parents.map(relative).join('')}</div>${vine(p.parents.length)}`:'<p class="empty">Батьків ще не додано</p>'}
  <h2><button class="current" data-page="profile">
    ${document.querySelector('header svg').outerHTML}
    <span>${p.name}</span><small>${p.years} · ${p.place}</small>
    <em>Відкрити профіль ${arrow}</em></button></h2>
  ${children.length?`<div class="lower">${vine(children.length)}</div><div class="pair">${children.map(q=>relative(q.id)).join('')}</div>`:'<p class="empty">Дітей у дереві не вказано</p>'}
  </section>`
}
function records(list){
  return list.map(([year,id,title,note])=>`<details><summary><time>${year}</time><span>${title}<small>${people[id].name}</small></span>${arrow}</summary>
    <p>${note}</p><button class="link" data-person="${id}">До профілю ${arrow}</button></details>`).join('')
}
function profile(p){
  const items=archive.filter(a=>a[1]===p.id)
  return `<article><h2>${p.name}</h2><p>${p.bio}</p>
  <dl><dt>${p.years.includes('–')?'Роки життя':'Рік народження'}</dt><dd>${p.years}</dd>
  <dt>Місце народження</dt><dd>${p.place}</dd><dt>Фах</dt><dd>${p.job}</dd></dl>
  <button class="link" data-page="tree">Показати в дереві ${arrow}</button>
  ${items.length?'<h3>Особистий архів</h3>'+records(items).replace(/<button.*?<\/button>/g,''):''}
  </article>`
}
function render(){
  const p=people[state.id]
  document.querySelectorAll('nav button').forEach(b=>b.setAttribute('aria-current',b.dataset.page===state.page?'page':'false'))
  main.innerHTML=`<div class="bar">${trail.length?`<button id="back" aria-label="Назад">${arrow}</button>`:''}
  <h1 tabindex="-1">${pages[state.page]}</h1>
  ${state.id!==0&&state.page==='tree'?'<button id="home">До Софії</button>':''}</div>
  ${state.page==='tree'?tree(p):state.page==='profile'?profile(p):records(archive)}
  <button id="ai"><svg aria-hidden="true" viewBox="0 0 24 24"><path d="M10 3Q10 13 2 13Q10 13 10 22Q10 13 19 13Q10 13 10 3M19 2v6m-3-3h6"/></svg>ШІ-дослідник <small>Прототип</small></button>`
}
function research(){
  const p=people[state.id], all=state.page==='archive'
  dialog.innerHTML=`<form method="dialog"><button autofocus>Закрити</button></form>
  <small>Прототип · ШІ не підключено</small><h2 id="subject">${all?'Родинний архів':p.name}</h2>
  <p>Приклад запиту для дослідження</p>
  <blockquote>${all?'У яких записах згадано пісні?':`Де шукати запис про народження у ${p.years.slice(0,4)} році? Місце — ${p.place}.`}</blockquote>
  <p>Усі дані вигадані. Запити не надсилаються.</p>`
  dialog.showModal()
}
document.addEventListener('click',e=>{
  const b=e.target.closest('button')
  if(!b||b.closest('dialog')||b.id==='replay')return
  if(b.id==='ai')return research()
  const {page,id,person}=b.dataset
  const next={page:page||(person!=null?'profile':'tree'),id:Number(id??person??(b.id==='home'?0:state.id))}
  const back=b.id==='back'
  if(!back&&next.id===state.id&&next.page===state.page)return
  const saved=back?trail.pop():null
  const direction=id!=null?(people[state.id].parents.includes(+id)?-1:1):0
  if(!back)trail.push({state,y:scrollY,opened:[...main.querySelectorAll('details')].map(d=>d.open)})
  state=saved?.state??next
  render()
  if(saved)main.querySelectorAll('details').forEach((d,i)=>d.open=saved.opened[i])
  scrollTo(0,saved?.y??0)
  main.querySelector('h1').focus({preventScroll:true})
  if(!reduce.matches)main.animate([{opacity:.35,transform:`translateY(${direction*40}px) scale(.97)`}, {opacity:1,transform:'none'}],{duration:360,easing:'cubic-bezier(.2,.7,.2,1)'})
})
render()
