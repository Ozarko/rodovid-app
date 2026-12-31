import { createSpatial } from "./spatial.js";
const $ = (id) => document.getElementById(id);
const people = {
  me:{name:"Олена Барвінчук",dates:"1989 —",parents:["father","mother"],children:["child"],description:"Твоя точка відліку. Звідси починається подорож до попередніх поколінь."},
  father:{name:"Андрій Барвінчук",dates:"1962 —",parents:["g1","g2"],children:["me"],description:"Виріс у невеликому містечку. У родинному архіві збереглися записи про його дитинство."},
  mother:{name:"Ірина Левицька",dates:"1964 —",parents:["g3","g4"],children:["me"],description:"Збирала історії близьких і передавала їх наступному поколінню."},
  g1:{name:"Микола Барвінчук",dates:"1934 — 2007",parents:[],children:["father"],description:"Уявний запис про дідуся. Відомості про рік народження потребують джерела."},
  g2:{name:"Катерина Білик",dates:"1938 — 2016",parents:[],children:["father"],description:"Історія одного покоління, яку можна продовжити документами й спогадами."},
  g3:{name:"Петро Левицький",dates:"1935 — 2004",parents:[],children:["mother"],description:"Вигаданий запис про дідуся по материній лінії."},
  g4:{name:"Марта Коваль",dates:"1940 — 2019",parents:[],children:["mother"],description:"Вигаданий запис про бабусю, що демонструє профіль особи в родоводі."},
  child:{name:"Софія Барвінчук",dates:"2015 —",parents:["me"],children:[],description:"Наймолодше покоління цього демонстраційного дерева."}
};
let root="me", selected="me", direction="parents", mode="2d", currentPage="tree", spatialView=null;
const reduced = matchMedia("(prefers-reduced-motion: reduce)");
const mobile = matchMedia("(max-width:620px)");
const svg = $("diagram");
const ns="http://www.w3.org/2000/svg";
const button = (text, handler, className) => {
  const el=document.createElement("button");el.type="button";el.textContent=text;
  if(className)el.className=className;el.addEventListener("click",handler);return el;
};
function el(tag, attrs={}, text=""){
  const node=document.createElementNS(ns,tag);
  Object.entries(attrs).forEach(([key,value])=>node.setAttribute(key,String(value)));
  if(text)node.textContent=text;return node;
}
function levels(){
  const rows=[[root]];for(let n=0;n<2;n++){
    const next=[...new Set(rows[n].flatMap(id=>people[id][direction]))];if(!next.length)break;rows.push(next);
  }
  return rows;
}
function nameParts(name){const [first,...rest]=name.split(" ");return [first,rest.join(" ")];}
function layout(){
  const rows=levels(), small=mobile.matches;
  const width=small?340:800, rowHeight=small?117:140, height=Math.max(small?300:365,rows.length*rowHeight+34);
  const nodes=[],edges=[], positions=new Map();
  const field=small?320:720, start=small?10:50;
  rows.forEach((row,index)=>{
    row.forEach((id,i)=>{
      const w=row.length>=4?(small?73:156):(small?132:172);
      const cx=start+field*(i+.5)/row.length, cy=48+index*rowHeight;
      const item={id,x:cx,y:cy,w,h:small?64:58,depth:index};nodes.push(item);positions.set(id,item);
    });
  });
  rows.slice(0,-1).forEach((row)=>row.forEach(id=>people[id][direction].forEach(target=>{
    if(positions.has(target))edges.push({from:positions.get(id),to:positions.get(target)});
  })));
  return {width,height,rowHeight,rows,nodes,edges};
}
function renderTree(animate=false){
  const model=layout();
  svg.setAttribute("viewBox",`0 0 ${model.width} ${model.height}`);
  svg.replaceChildren();
  model.rows.forEach((_,i)=>{
    const y=model.rowHeight*i+15;
    svg.append(el("text",{x:6,y,class:"generation-label"},i===0?"Фокус":i===1?(direction==="parents"?"Батьки":"Діти"):(direction==="parents"?"Діди й бабусі":"Онуки")));
    svg.append(el("path",{d:`M6 ${y+8} H${model.width-6}`,class:"generation-rule"}));
  });
  model.edges.forEach(({from,to})=>{
    const a=from.y+from.h/2,b=to.y-to.h/2,m=(a+b)/2;
    svg.append(el("path",{d:`M ${from.x} ${a} V ${m} H ${to.x} V ${b}`,pathLength:"1",class:"branch"+(from.id===selected||to.id===selected?" active":"")}));
  });
  model.nodes.forEach((node)=>renderNode(node));
  $("map-title").textContent=direction==="parents"?"Лінія предків":"Лінія нащадків";
  $("map-meta").textContent=model.rows.length+" покол. · "+model.nodes.length+" осіб";
  const list=$("people-list");list.replaceChildren();
  model.nodes.forEach(({id})=>{
    const b=button(people[id].name+" | "+people[id].dates,()=>selectPerson(id));
    b.setAttribute("aria-pressed",String(id===selected));list.append(b);
  });
  if(animate&&!reduced.matches){$("map").classList.remove("reframe");requestAnimationFrame(()=> $("map").classList.add("reframe"));}
  if(mode==="3d"){void updateSpatial(model);}
}
function renderNode(node){
  const {id,x,y,w,h}=node,p=people[id],active=id===selected;
  const group=el("g",{transform:`translate(${x-w/2},${y-h/2})`,class:"person-node"+(active?" active":"")+(id===root?" is-root":""),role:"button",tabindex:"0","aria-label":p.name+", "+p.dates,"aria-pressed":active});
  group.append(el("rect",{width:w,height:h}));
  const [first,last]=nameParts(p.name);
  const compact=mobile.matches||w<150;
  if(compact){
    group.append(el("text",{x:w/2,y:19,"text-anchor":"middle",class:"node-name"},first));
    group.append(el("text",{x:w/2,y:33,"text-anchor":"middle",class:"node-name"},last));
    group.append(el("text",{x:w/2,y:50,"text-anchor":"middle",class:"node-date"},p.dates));
  }else{
    group.append(el("circle",{cx:13,cy:15,r:3.3}));
    group.append(el("text",{x:22,y:24,class:"node-name"},p.name));
    group.append(el("text",{x:22,y:42,class:"node-date"},p.dates));
  }
  group.addEventListener("click",()=>selectPerson(id));
  group.addEventListener("keydown",e=>{if(e.key===" "||e.key==="Enter"){e.preventDefault();selectPerson(id);}});
  svg.append(group);
}
function relation(id){
  if(id==="me")return "Твоя точка відліку";
  if(people.me.parents.includes(id))return "Батьківське покоління";
  if(people.me.children.includes(id))return "Наступне покоління";
  return "Покоління дідів і бабусь";
}
function renderDossier(){
  const p=people[selected];
  $("relation").textContent=relation(selected);
  $("person-number").textContent="Особа "+String(Object.keys(people).indexOf(selected)+1).padStart(2,"0");
  $("initials").textContent=p.name.split(" ").map(s=>s[0]).join("");
  $("person-name").textContent=p.name;
  $("person-dates").textContent=p.dates;
  $("person-description").textContent=p.description;
  const focus=$("focus");focus.disabled=selected===root;focus.firstChild.textContent=selected===root?"У центрі дерева ":"Показати родовід ";
  const box=$("relatives");box.replaceChildren();
  for(const [type,group] of [["Батьки",p.parents],["Діти",p.children]])for(const id of group){
    const b=button(people[id].name,()=>selectPerson(id,true),"relative-button");
    const label=document.createElement("span");label.textContent=type;b.append(label);box.append(b);
  }
  if(!box.children.length){const text=document.createElement("p");text.textContent="Немає інших записів.";box.append(text);}
}
function selectPerson(id, reframe=false){
  const visible=layout().nodes.some(n=>n.id===id);
  selected=id;if(reframe&&!visible)root=id;
  renderDossier();renderTree(true);
  $("announcement").textContent="Обрано: "+people[id].name;
}
function setRoot(id){
  root=id;selected=id;renderDossier();renderTree(true);
  $("announcement").textContent="У центрі дерева: "+people[id].name;
}
function setDirection(value){
  direction=value;
  $("ancestors").setAttribute("aria-pressed",String(value==="parents"));
  $("descendants").setAttribute("aria-pressed",String(value==="children"));
  selected=root;renderDossier();renderTree(true);
}
async function updateSpatial(model){
  if(mode!=="3d")return;
  try{
    spatialView??=await createSpatial($("spatial-host"),id=>selectPerson(id),reduced.matches);
    if(mode!=="3d")return;
    spatialView.update(model,selected);
  }catch{
    mode="2d";$("diagram").style.display="block";$("spatial-host").hidden=true;$("rotation").hidden=true;
    $("flat").setAttribute("aria-pressed","true");$("spatial").setAttribute("aria-pressed","false");
    $("map-hint").textContent="Просторовий режим недоступний на цьому пристрої.";
  }
}
function setMode(value){
  mode=value;$("flat").setAttribute("aria-pressed",String(value==="2d"));$("spatial").setAttribute("aria-pressed",String(value==="3d"));
  $("diagram").style.display=value==="2d"?"block":"none";
  $("spatial-host").hidden=value!=="3d";$("rotation").hidden=value!=="3d";
  $("map-hint").textContent=value==="3d"?"Поворот кнопками; вибір людини у списку":"Торкнись імені, щоб відкрити профіль";
  if(value==="3d")void updateSpatial(layout());
}
const timelineData=[["1934","g1","Народження","Рік народження, зазначений у вигаданій метричній книзі."],["1940","g4","Народження","Приклад запису з сімейного архіву."],["1962","father","Народження","Уявна подія в родинній хроніці."],["1989","me","Народження","Початок особистої історії."],["2015","child","Народження","Нове покоління в родині."]];
function renderTimeline(){
  const box=$("timeline");box.replaceChildren();
  timelineData.forEach(([year,id,title,desc])=>{
    const row=document.createElement("article");row.className="ledger-row";
    const t=document.createElement("time");t.textContent=year;
    const info=document.createElement("div"),h=document.createElement("h3"),p=document.createElement("p");
    h.textContent=title+" · "+people[id].name;p.textContent=desc;info.append(h,p);
    row.append(t,info,button("До профілю",()=>{navigate("tree");setRoot(id);}));box.append(row);
  });
}
function renderArchive(){
  const items=[["1934","Метрична книга","Демонстраційний запис про народження Миколи Барвінчука."],["1962","Реєстраційний запис","Приклад джерела, що підтверджує дату події."],["1989","Сімейний документ","Приклад приватного джерела з обмеженим доступом."]];
  const box=$("archive");box.replaceChildren();
  items.forEach(([year,title,desc])=>{
    const row=document.createElement("article");row.className="ledger-row";
    const t=document.createElement("time");t.textContent=year;
    const info=document.createElement("div"),h=document.createElement("h3"),p=document.createElement("p");h.textContent=title;p.textContent=desc;info.append(h,p);
    const b=button("Опис джерела",()=>{p.textContent=p.textContent===desc?desc+" Оригінал не додано. Це лише вигадана демонстрація.":desc;});
    row.append(t,info,b);box.append(row);
  });
}
function navigate(page){
  currentPage=page;
  document.querySelectorAll("[data-page]").forEach(b=>{b.removeAttribute("aria-current");if(b.dataset.page===page)b.setAttribute("aria-current","page");});
  ["tree","timeline","archive"].forEach(id=>$(id+"-page").hidden=id!==page);
  $("page-title").textContent={tree:"Твоє місце в історії.",timeline:"З покоління в покоління.",archive:"Пам’ять у документах."}[page];
  $("page-subtitle").textContent={tree:"Досліджуй зв’язки між поколіннями, починаючи з себе.",timeline:"Події, дати та поворотні моменти родини.",archive:"Джерела, які стоять за кожною історією."}[page];
  if(page==="tree")renderTree();if(page==="timeline")renderTimeline();if(page==="archive")renderArchive();
}
function renderSearch(query=""){
  const box=$("search-results");box.replaceChildren();
  const ids=Object.keys(people).filter(id=>people[id].name.toLocaleLowerCase("uk").includes(query.trim().toLocaleLowerCase("uk")));
  ids.forEach(id=>{
    const wrap=document.createElement("div");wrap.setAttribute("role","listitem");
    const b=button(people[id].name,()=>{$("search-dialog").close();navigate("tree");setRoot(id);});
    const dates=document.createElement("small");dates.textContent=people[id].dates;b.append(dates);wrap.append(b);box.append(wrap);
  });
  if(!ids.length)box.textContent="Нічого не знайдено.";
}
$("search-toggle").addEventListener("click",()=>{$("search-input").value="";renderSearch();$("search-dialog").showModal();$("search-input").focus();});
$("search-close").addEventListener("click",()=>$("search-dialog").close());
$("search-input").addEventListener("input",e=>renderSearch(e.target.value));
$("ancestors").addEventListener("click",()=>setDirection("parents"));
$("descendants").addEventListener("click",()=>setDirection("children"));
$("home").addEventListener("click",()=>{setDirection("parents");setRoot("me");});
$("focus").addEventListener("click",()=>setRoot(selected));
$("flat").addEventListener("click",()=>setMode("2d"));
$("spatial").addEventListener("click",()=>setMode("3d"));
$("rotate-left").addEventListener("click",()=>spatialView?.rotate(-.35));
$("rotate-right").addEventListener("click",()=>spatialView?.rotate(.35));
$("rotate-reset").addEventListener("click",()=>spatialView?.reset());
$("map-profile").addEventListener("click",()=>document.querySelector(".dossier").scrollIntoView({behavior:reduced.matches?"instant":"smooth",block:"start"}));
$("person-history").addEventListener("click",()=>navigate("timeline"));
document.querySelectorAll("[data-page]").forEach(b=>b.addEventListener("click",()=>navigate(b.dataset.page)));
mobile.addEventListener("change",()=>{if(currentPage==="tree")renderTree()});
document.querySelectorAll("[data-style]").forEach(b=>b.addEventListener("click",()=>{
  document.documentElement.dataset.style=b.dataset.style;
  document.querySelectorAll("[data-style]").forEach(x=>x.setAttribute("aria-pressed",String(x===b)));
}));
renderDossier();renderTree();



