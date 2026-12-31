// Three.js loads only on explicit selection; this public demo contains no live data.
export async function createSpatial(host, onSelect, reducedMotion){
  const THREE=await import("./vendor/three.module.js");
  const scene=new THREE.Scene();
  const camera=new THREE.PerspectiveCamera(40,1,.1,200);
  const renderer=new THREE.WebGLRenderer({antialias:true,alpha:true});
  renderer.setPixelRatio(Math.min(devicePixelRatio,2));
  host.replaceChildren(renderer.domElement);
  renderer.domElement.setAttribute("aria-hidden","true");
  const group=new THREE.Group();scene.add(group);
  scene.add(new THREE.HemisphereLight(0xffffff,0x819b88,3));
  let angle=.4,target=.4,objects=[],frame=0;
  function draw(){
    const w=host.clientWidth,h=host.clientHeight;if(!w||!h)return;
    camera.aspect=w/h;camera.updateProjectionMatrix();renderer.setSize(w,h,false);
    const distance=w<500?7.9:9;camera.position.set(distance*Math.sin(angle),4.5,distance*Math.cos(angle));camera.lookAt(0,0,0);renderer.render(scene,camera);
  }
  function animate(){
    frame=0;angle+=(target-angle)*.19;draw();
    if(Math.abs(target-angle)>.006){frame=requestAnimationFrame(animate);}
  }
  function rotate(by){
    target+=by;if(reducedMotion){angle=target;draw();}else if(!frame)frame=requestAnimationFrame(animate);
  }
  function reset(){target=.4;if(reducedMotion){angle=target;draw();}else if(!frame)frame=requestAnimationFrame(animate);}
  const observer=new ResizeObserver(draw);observer.observe(host);
  const raycaster=new THREE.Raycaster(),pointer=new THREE.Vector2();
  renderer.domElement.addEventListener("click",e=>{
    const rect=renderer.domElement.getBoundingClientRect();
    pointer.set((e.clientX-rect.left)/rect.width*2-1,-(e.clientY-rect.top)/rect.height*2+1);
    raycaster.setFromCamera(pointer,camera);const hit=raycaster.intersectObjects(objects)[0];
    if(hit)onSelect(hit.object.userData.id);
  });
  function label(text){
    const canvas=document.createElement("canvas");canvas.width=460;canvas.height=96;
    const ctx=canvas.getContext("2d");ctx.fillStyle="#f8f8f4";ctx.fillRect(0,0,460,96);ctx.strokeStyle="#98ad9c";ctx.lineWidth=3;ctx.strokeRect(2,2,456,92);
    ctx.fillStyle="#1b2624";ctx.font="600 38px Segoe UI, Arial";ctx.textAlign="center";ctx.textBaseline="middle";ctx.fillText(text,230,49,435);
    const texture=new THREE.CanvasTexture(canvas);const sprite=new THREE.Sprite(new THREE.SpriteMaterial({map:texture,depthTest:false}));sprite.scale.set(1.75,.365,1);return sprite;
  }
  function clear(){
    group.traverse(o=>{o.geometry?.dispose();if(o.material){o.material.map?.dispose();o.material.dispose();}});group.clear();objects=[];
  }
  function update(model,selected){
    clear();const points=new Map();
    const rowCount=model.rows.length;
    for(const node of model.nodes){
      const i=model.rows[node.depth].indexOf(node.id),count=model.rows[node.depth].length;
      const x=(i-(count-1)/2)*(count>2?1.59:2.5),y=(rowCount-1)/2*1.57-node.depth*1.57,z=node.depth*.65-.6;
      const pos=new THREE.Vector3(x,y,z);points.set(node.id,pos);
      const ball=new THREE.Mesh(new THREE.SphereGeometry(node.id===selected?.19:.125,24,16),new THREE.MeshStandardMaterial({color:node.id===selected?0xd6b166:0x71ac95,emissive:node.id===selected?0x5d3b0d:0x163f35,roughness:.6}));
      ball.position.copy(pos);ball.userData.id=node.id;group.add(ball);objects.push(ball);
      const names={me:"Олена Барвінчук",father:"Андрій Барвінчук",mother:"Ірина Левицька",g1:"Микола Барвінчук",g2:"Катерина Білик",g3:"Петро Левицький",g4:"Марта Коваль",child:"Софія Барвінчук"};
      const s=label(names[node.id]);s.position.copy(pos).add(new THREE.Vector3(0,-.38,0));group.add(s);
    }
    for(const {from,to} of model.edges){
      const a=points.get(from.id),b=points.get(to.id);const mid=(a.y+b.y)/2;
      const curve=new THREE.CatmullRomCurve3([a,new THREE.Vector3(a.x,mid,a.z),new THREE.Vector3(b.x,mid,b.z),b]);
      const line=new THREE.Mesh(new THREE.TubeGeometry(curve,24,.022,7,false),new THREE.MeshStandardMaterial({color:0x84c7b0,emissive:0x183b32,emissiveIntensity:.9,roughness:.62}));group.add(line);
    }
    draw();
  }
  return {update,rotate,reset};
}



