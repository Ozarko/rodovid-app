import { air } from './sway.ts'

/** How long the last cord of a staggered flight waits, as a part of the flight. */
export const spread = 0.35
/** On one cloth the old threads are out of the way by the time the new ones are seen. Leaves fall first and grow last. */
export const parting = { out: 0.55, in: 0.3, fall: 0.3, bud: 0.55 }
/** New threads of a page that is already open. None has to leave first, so they come with the words. */
export const arriving = { out: 0, in: 0, fall: 0, bud: 0.4 }
/** On its way a thread leads with one end and keeps the other one in the old tree for a while. */
export const sliding = { from: 0, head: 0.82, tail: 0.24, till: 1, stagger: 1 }
/** Behind a portrait the threads stay close together and are gone from the middle of the page before its words come. */
export const following = { from: 0.1, head: 0.86, tail: 0.08, till: 0.74, stagger: 0.35 }
export const vertexShader = `
  attribute vec3 source,goal,dyeA,dyeB;
  attribute vec4 lead,cord;
  attribute vec4 armsA,armsB,seeds;
  attribute float glow,run;
  // A thread on its way: how far along this point is, where the thread ends at first, where it begins at last,
  // and whether it slides at all. 1: its new width is one of the world, 2: of the page.
  attribute vec4 slide;
  uniform float morph,stagger,scroll,pulse,apart,heart,part;
  // When old threads are gone and new ones begin, first for boughs and then for leaves.
  uniform vec4 beats;
  // When the head of a sliding thread sets off and arrives, and then the same for its tail.
  uniform vec4 gait;
  uniform vec3 lens,aim;
  uniform vec2 size;
  uniform vec3 embers[4];
  varying vec3 dye,rim;
  varying vec2 fall;
  ${air}
  vec2 place(vec3 p,vec3 eye,vec2 free){
    return p.z<.5 ? (p.xy+free-eye.xy)*eye.z : p.xy-vec2(0.,p.z>1.5 ? scroll : 0.);
  }
  float thick(float width,float space,float zoom){
    return max(.95,space<.5 ? width*zoom : width);
  }
  float glide(float x){ x=clamp(x,0.,1.); return x*x*(3.-2.*x); }
  void main(){
    // The same light that weaves the first tree, brightest at its head.
    float light=glow>pulse ? 0. : pow(max(0.,1.-(pulse-glow)/.7),2.);
    // An ember is a soft pulse that climbs one thread: x names the thread, y is its head, z its strength.
    // Threads on their way are in another order, so an ember would light the wrong one.
    for(int i=0;i<4;i++) if(stagger<.01&&abs(cord.w-embers[i].x)<apart){
      float off=(run-embers[i].y)/.24;
      light=max(light,embers[i].z*exp(-off*off));
    }
    float late=cord.w>1.5 ? cord.w-2. : max(cord.w,0.);
    float t=clamp((morph-late*${String(spread)}*stagger)/(1.-${String(spread)}*stagger),0.,1.);
    // A thread that is drawn out stays where it lies and grows shorter from its far end.
    bool drawn=cord.y<0.||cord.z<0.;
    bool leafy=seeds.x!=0.||seeds.z!=0.;
    float gone=leafy ? beats.z : beats.x,here=leafy ? beats.w : beats.y;
    if(drawn) t=cord.z<0. ? min(1.,t/gone) : max(0.,(t-here)/(1.-here));
    // A twig that hides in its bough, or comes out of it, belongs to the view of that bough all the time.
    bool hides=leafy&&cord.z==0.,shows=leafy&&cord.y==0.;
    if(hides) t=min(1.,t/gone);
    if(shows) t=max(0.,(t-here)/(1.-here));
    float m=t<.5 ? 4.*t*t*t : 1.-pow(2.-2.*t,3.)/2.;
    // The ring goes exactly with its portrait.
    if(cord.w<0.&&heart>=0.) m=heart;
    // A drawn thread keeps to the view it belongs to and never travels with the camera.
    float s=drawn ? (cord.z<0. ? 0. : 1.) : m;
    float reach=cord.w>1.5 ? 1.-run : run;
    bool slides=slide.w>.5;
    vec2 a=place(source,slides||shows ? aim : lens,sway(armsA,seeds.xy));
    vec2 b=place(goal,hides ? lens : aim,sway(armsB,seeds.zw));
    float left=(cord.z<0. ? 1.-m : m)*1.15;
    float full=drawn ? 1.-smoothstep(left-.15,left,reach) : 1.;
    if(slides){
      // It runs along its own way: the head goes first and the tail follows, so for a while it hangs between both trees.
      float head=mix(slide.y,1.,glide((t-gait.x)/(gait.y-gait.x)));
      float tail=mix(0.,slide.z,glide((t-gait.z)/(gait.w-gait.z)));
      float soft=.001+.05*sin(3.14159*t);
      full=smoothstep(tail-.001,tail+soft,slide.x)*(1.-smoothstep(head-soft,head+.001,slide.x));
    }
    vec2 way=mix(lead.xy,lead.zw,m);
    way=length(way)>.001 ? normalize(way) : vec2(1.,0.);
    vec2 p=mix(a,b,s);
    float core=(.5+.35*light)*mix(thick(abs(cord.y),slides ? 1. : source.z,lens.z),thick(abs(cord.z),slides ? slide.w-1. : goal.z,aim.z),s)*sqrt(full);
    // A hidden twig leaves no dot behind.
    if(hides) core*=1.-smoothstep(.8,1.,m);
    if(shows) core*=smoothstep(0.,.2,m);
    // The ribbon widens around a lit thread to leave room for its halo.
    float wide=core+light*8.*sqrt(full);
    p+=vec2(way.y,-way.x)*cord.x*wide;
    rim=vec3(cord.x*wide,core,light);
    dye=mix(mix(dyeA,dyeB,m),vec3(.96,.34,.06),light);
    // How low the point lies, and whether it belongs to the tree and not to the page.
    fall=vec2(p.y,max(source.z,goal.z));
    gl_Position=vec4(p/size*vec2(2.,-2.)+vec2(-1.,1.),0.,1.);
    if(part>.5&&(goal.z>1.5)!=(part>1.5)) gl_Position=vec4(2.,2.,2.,1.);
  }`
export const fragmentShader = `
  uniform float eaves;
  varying vec3 dye,rim;
  varying vec2 fall;
  void main(){
    // The tree ends at the thread under the menu.
    if(fall.y<.5&&fall.x<eaves) discard;
    float off=abs(rim.x)-rim.y;
    float thread=1.-smoothstep(-.4,.6,off);
    float halo=.42*rim.z*pow(clamp(1.-off/(8.*rim.z+.001),0.,1.),2.);
    gl_FragColor=vec4(dye,rim.z<.01 ? 1. : max(thread,halo));
    #include <colorspace_fragment>
  }`
