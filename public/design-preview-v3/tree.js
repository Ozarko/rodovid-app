// Coordinates in the plane of the embroidered tree. Time travels along each strand.
const intro = document.querySelector('#intro')
const canvas = intro.querySelector('canvas')
const ctx = canvas.getContext('2d')
const reduce = matchMedia('(prefers-reduced-motion: reduce)')
let seed = 917
function random() {
  seed = (seed * 16807) % 2147483647
  return seed / 2147483647
}
const strands = [], buds = []
function curve(x,y,a,b,c,d,u,v,start,span,width,color) {
  const points = []
  for(let i=0;i<=24;i++){
    const t=i/24, s=1-t
    points.push([s*s*s*x+3*s*s*t*a+3*s*t*t*c+t*t*t*u,
                 s*s*s*y+3*s*s*t*b+3*s*t*t*d+t*t*t*v])
  }
  strands.push({points,start,span,width,color})
  return points
}
const honey='#ffd394', pearl='#fff3cf', ice='#91dfdb'
function twig(x,y,angle,len,n,time,tone) {
  const dx=Math.sin(angle)*len, dy=-Math.cos(angle)*len
  const bend=(random()-.5)*.65
  const span=len*3.4+52
  const p=curve(x,y,x+dx*.45-dy*bend,y+dy*.45+dx*bend,
    x+dx*.65,y+dy*.65,x+dx,y+dy,time,span,.46+n*.29,tone)
  if(n){
    const side=random()<.5?1:-1
    twig(x+dx,y+dy,angle*.88+side*.28,len*.76,n-1,time+span,tone)
    twig(...p[15],angle*.75-side*(.35+random()*.65),len*(.58+.24*random()),n-1,time+span*.625,tone)
  }else buds.push([x+dx,y+dy,time+span,random(),angle])
}
// Roots converge before the crown opens.
for(let i=0;i<54;i++){
  const side=i%2?1:-1, reach=side*(24+random()*209), y=350+random()*85
  const end=435+random()*220
  const p=curve(reach,y,reach*.62,y-45*random(),side*22,378,side*random()*13,317,
    random()*115,end,random()*1.3+.45,i%3?honey:ice)
  if(i%2===0 || i%3===0) curve(reach*.9,y+18,reach*.65,y+7,reach*.5,p[12][1],...p[12],75,end/2,.7,ice)
}
const limbs=[
 [-47,244,-139,308,-213,223],[-2,244,-116,261,-153,170],
 [-39,221,-68,229,-85,120],[12,193,-52,184,-28,80],
 [60,198,8,146,64,98],[38,249,111,208,132,149],
 [14,224,147,290,203,190],[38,282,121,312,212,255]
]
limbs.forEach(([a,b,c,d,x,y],i)=>{
  const tone=i%3===1?ice:honey
  const start=450+random()*155
  for(let j=0;j<6;j++){
    const shift=(random()-.5)*29
    const trunk=curve(shift,330,shift*1.7+7,305,shift*.78-14,295,shift*.77,265,
      start,300,.65+random()*.59,j%3?tone:pearl)
    const p=curve(...trunk[24],a+shift,b,c,d+shift,x,y,start+300,685,1.25,tone)
    if(j===0){
      for(const k of [9,14,19,24]){
        const angle=Math.atan2(p[k][0]-p[k-1][0],p[k-1][1]-p[k][1])
        twig(...p[k],angle*(k===24?.8:.38)+(random()-.5), k===24?23:32+random()*16,4,
          start+300+685*k/24,tone)
      }
    }
  }
})
const halo=document.createElement('canvas')
halo.width=halo.height=96
const light=halo.getContext('2d')
const g=light.createRadialGradient(48,48,0,48,48,48)
for(const [stop,alpha] of [[0,1],[.08,.64],[.32,.17],[1,0]]) g.addColorStop(stop,`rgba(255,196,114,${alpha})`)
light.fillStyle=g
light.fillRect(0,0,96,96)
function glow(x,y,r){ctx.drawImage(halo,x-r,y-r,2*r,2*r)}
function paint(ms){
  const scale=canvas.width/560
  ctx.setTransform(scale,0,0,scale,canvas.width/2,0)
  ctx.clearRect(-280,0,560,480)
  ctx.globalCompositeOperation='lighter'
  ctx.lineCap='round'
  for(const {points,start,span,width,color} of strands){
    if(ms<=start) continue
    const t=Math.min(24,24*(ms-start)/span)
    ctx.beginPath()
    for(let i=0;i<=t;i++)ctx.lineTo(...points[i])
    const k=Math.floor(t), [x,y]=points[k], [u,v]=points[Math.min(24,k+1)]
    ctx.lineTo(x+(u-x)*(t-k),y+(v-y)*(t-k))
    ctx.strokeStyle=color
    ctx.globalAlpha=span===300?.16:width>1.1?.32:.62
    ctx.lineWidth=width
    ctx.stroke()
    if(width>1.1 && span!==300){
      ctx.lineWidth=width*6
      ctx.globalAlpha=.028
      ctx.stroke()
    }
    if(t<24){
      ctx.globalAlpha=span===300?.14:.54
      glow(x,y,width*9)
    }
  }
  ctx.globalAlpha=Math.min(.65,ms/950)
  glow(0,317,120)
  for(const [x,y,time,r,angle] of buds){
    if(ms<time) continue
    ctx.globalAlpha=Math.min(1,(ms-time)/240)*(.28+r*.71)
    if(r>.62)glow(x,y,16*r)
    ctx.fillStyle=r>.52?pearl:ice
    ctx.beginPath()
    ctx.ellipse(x,y,.65+r,1+r*2.6,angle,0,Math.PI*2)
    ctx.fill()
  }
}
let frameId, staticTimer
function finish(){
  clearTimeout(staticTimer)
  cancelAnimationFrame(frameId)
  intro.close()
  if(!reduce.matches){
    document.querySelectorAll('.threads path').forEach(p=>p.getAnimations().forEach(a=>{a.cancel();a.play()}))
  }
}
function play(){
  if(intro.open)return
  canvas.width=Math.min(1440,Math.round(innerWidth*devicePixelRatio))
  canvas.height=Math.round(canvas.width*480/560)
  intro.showModal()
  document.querySelector('#skip').focus()
  const start=performance.now()
  function frame(now){
    const elapsed=now-start
    if(reduce.matches){paint(3000);staticTimer=setTimeout(finish,1400);return}
    if(elapsed>=3320)return finish()
    paint(elapsed*1.04)
    frameId=requestAnimationFrame(frame)
  }
  frame(start)

}
intro.oncancel=e=>{e.preventDefault();finish()}
document.querySelector('#skip').onclick=finish
document.querySelector('#replay').onclick=play
if (!reduce.matches) play()
