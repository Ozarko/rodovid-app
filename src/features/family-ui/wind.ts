import { air } from './sway.ts'

/** How long the last cord of a staggered flight waits, as a part of the flight. */
export const spread = 0.35
/** On one cloth the old threads are out of the way by the time the new ones are seen. Leaves fall first and grow last. */
export const parting = { out: 0.55, in: 0.3, fall: 0.3, bud: 0.55 }
export const vertexShader = `
  attribute vec3 source,goal,dyeA,dyeB;
  attribute vec4 lead,cord;
  attribute vec4 armsA,armsB,seeds;
  attribute float glow,run;
  uniform float morph,stagger,scroll,bow,pulse,apart,heart;
  // When old threads are gone and new ones begin, first for boughs and then for leaves.
  uniform vec4 beats;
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
  void main(){
    // The same light that weaves the first tree, brightest at its head.
    float light=glow>pulse ? 0. : pow(max(0.,1.-(pulse-glow)/.7),2.);
    // An ember is a soft pulse that climbs one thread: x names the thread, y is its head, z its strength.
    for(int i=0;i<4;i++) if(abs(cord.w-embers[i].x)<apart){
      float off=(run-embers[i].y)/.24;
      light=max(light,embers[i].z*exp(-off*off));
    }
    float t=clamp((morph-max(cord.w,0.)*${String(spread)}*stagger)/(1.-${String(spread)}*stagger),0.,1.);
    // A thread that is drawn out stays where it lies and grows shorter from its far end.
    bool drawn=cord.y<0.||cord.z<0.;
    bool leafy=seeds.x!=0.||seeds.z!=0.;
    float gone=leafy ? beats.z : beats.x,here=leafy ? beats.w : beats.y;
    if(drawn) t=cord.z<0. ? min(1.,t/gone) : max(0.,(t-here)/(1.-here));
    float m=t<.5 ? 4.*t*t*t : 1.-pow(2.-2.*t,3.)/2.;
    // The ring goes exactly with its portrait.
    if(cord.w<0.&&heart>=0.) m=heart;
    // A drawn thread keeps to the view it belongs to and never travels with the camera.
    float s=drawn ? (cord.z<0. ? 0. : 1.) : m;
    float reach=cord.w>1.5 ? 1.-run : run;
    // A shoot without a counterpart rides on its bough while it shrinks into it, or grows out of it.
    bool coming=seeds.x<0.,going=seeds.z<0.;
    vec2 a=place(source,lens,coming ? vec2(0.) : sway(armsA,seeds.xy));
    vec2 b=place(goal,aim,going ? vec2(0.) : sway(armsB,seeds.zw));
    vec2 shoot=vec2(0.);
    // Leaves without a counterpart thin out on the way, so they never clump.
    float left=(cord.z<0. ? 1.-m : m)*1.15;
    float full=drawn ? 1.-smoothstep(left-.15,left,reach) : cord.z<=0. ? pow(1.-m,4.) : cord.y<=0. ? pow(m,4.) : 1.;
    if(going){
      vec2 root=place(vec3(armsB.xy,source.z),lens,vec2(0.));
      full=pow(1.-m,3.);
      shoot=(a-root)*full;
      a=root;
    }
    if(coming){
      vec2 root=place(vec3(armsA.xy,goal.z),aim,vec2(0.));
      full=m*m*m;
      shoot=(b-root)*full;
      b=root;
    }
    vec2 way=mix(lead.xy,lead.zw,m);
    way=length(way)>.001 ? normalize(way) : vec2(1.,0.);
    vec2 travel=b-a;
    vec2 p=mix(a,b,s)+shoot+vec2(-travel.y,travel.x)*bow*sin(3.14159*s)*(cord.w<0. ? 0. : cord.w-.5);
    float core=(.5+.35*light)*mix(thick(abs(cord.y),source.z,lens.z),thick(abs(cord.z),goal.z,aim.z),going ? 0. : coming ? 1. : s)*sqrt(full);
    // The ribbon widens around a lit thread to leave room for its halo.
    float wide=core+light*8.*sqrt(full);
    p+=vec2(way.y,-way.x)*cord.x*wide;
    rim=vec3(cord.x*wide,core,light);
    dye=mix(mix(dyeA,dyeB,m),vec3(.96,.34,.06),light);
    // How low the point lies, and whether it belongs to the tree and not to the page.
    fall=vec2(p.y,max(source.z,goal.z));
    gl_Position=vec4(p/size*vec2(2.,-2.)+vec2(-1.,1.),0.,1.);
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
