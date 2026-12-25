/* IP PASSPORT — 3Dフィギュア表示（three.js r170 を同梱。MIT License / three.js authors） */
import {WebGLRenderer,Scene,PerspectiveCamera,Group,HemisphereLight,DirectionalLight,MeshLambertMaterial,MeshBasicMaterial,
  Mesh,RingGeometry,CircleGeometry,CanvasTexture,Color,Vector3,Quaternion,DoubleSide,FrontSide} from 'three';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';

const Y=new Vector3(0,1,0), cache=new Map(), loader=new GLTFLoader();
const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;

export function supported(){ try{ const c=document.createElement('canvas'); return !!c.getContext('webgl2'); }catch(e){ return false; } }

let shadowTex;
function shadow(){ if(shadowTex) return shadowTex; const c=document.createElement('canvas'); c.width=c.height=128; const g=c.getContext('2d');
  const r=g.createRadialGradient(64,64,4,64,64,64); r.addColorStop(0,'rgba(0,0,0,.62)'); r.addColorStop(.55,'rgba(0,0,0,.28)'); r.addColorStop(1,'rgba(0,0,0,0)');
  g.fillStyle=r; g.fillRect(0,0,128,128); return shadowTex=new CanvasTexture(c); }

/* 手作りのGLBは前後の絵だけを持つので、陰影と縁の光はここで付ける。
   作り込んだ3Dモデル（extras.keepMaterial=true）なら素材をそのまま使う */
function dress(root,tint,uni){
  root.traverse(o=>{ if(!o.isMesh) return;
    if(o.userData.keepMaterial||(root.userData&&root.userData.keepMaterial)) return;
    const src=o.material, m=new MeshLambertMaterial({map:src.map,alphaTest:.5,side:FrontSide});
    m.alphaToCoverage=false;
    m.onBeforeCompile=s=>{ s.uniforms.uT=uni.t; s.uniforms.uRim=uni.rim; s.uniforms.uAmt=uni.amt;
      s.vertexShader='uniform float uT;varying vec3 vN2;varying vec3 vV2;\n'+s.vertexShader
        .replace('#include <begin_vertex>','#include <begin_vertex>\nfloat hy=max(position.y,0.0);transformed.x+=sin(uT*1.5)*.020*hy*hy;transformed.z+=sin(uT*1.1+.8)*.012*hy*hy;')
        .replace('#include <project_vertex>','#include <project_vertex>\nvN2=normalize(transformedNormal);vV2=normalize(-mvPosition.xyz);');
      s.fragmentShader='uniform vec3 uRim;uniform float uAmt;varying vec3 vN2;varying vec3 vV2;\n'+s.fragmentShader
        .replace('#include <opaque_fragment>','float fr=pow(1.0-clamp(dot(normalize(vN2),normalize(vV2)),0.0,1.0),3.0);outgoingLight=mix(outgoingLight,uRim,smoothstep(uAmt*.5-.21,1.0,fr)*uAmt);\n#include <opaque_fragment>'); };
    o.material=m; });
}
export function load(url){
  if(!cache.has(url)) cache.set(url,loader.loadAsync(url).then(g=>g.scene).catch(e=>{ cache.delete(url); throw e; }));
  return cache.get(url);
}

export class Stage{
  constructor(canvas){
    this.canvas=canvas||document.createElement('canvas');
    this.r=new WebGLRenderer({canvas:this.canvas,alpha:true,antialias:true,powerPreference:'high-performance'});
    this.r.setClearColor(0,0); this.scene=new Scene(); this.cam=new PerspectiveCamera(28,1,1,20000);
    this.scene.add(new HemisphereLight(0xffffff,0xb9bfd2,2.35)); const d=new DirectionalLight(0xffffff,1.15); d.position.set(-.5,.9,1); this.scene.add(d);
    this.root=new Group(); this.body=new Group(); this.root.add(this.body); this.scene.add(this.root);
    this.uni={t:{value:0},rim:{value:new Color('#ff2f92')},amt:{value:.42}};
    this.shadow=new Mesh(new CircleGeometry(.36,40),new MeshBasicMaterial({map:shadow(),transparent:true,depthWrite:false})); this.shadow.rotation.x=-Math.PI/2; this.shadow.position.y=.001;
    this.ring=new Mesh(new RingGeometry(.262,.272,72),new MeshBasicMaterial({color:'#ff2f92',transparent:true,opacity:.75,side:DoubleSide,depthWrite:false})); this.ring.rotation.x=-Math.PI/2; this.ring.position.y=.002;
    this.root.add(this.shadow,this.ring); this.models={}; this.key=null; this.hopAt=-1e9; this.q=new Quaternion(); this.q2=new Quaternion(); this.v=new Vector3(); this.ready=false;
  }
  size(w,h,dpr){ if(this.w===w&&this.h===h&&this.dpr===dpr) return; this.w=w;this.h=h;this.dpr=dpr; this.r.setPixelRatio(dpr); this.r.setSize(w,h,false);
    this.cam.aspect=w/h; this.cam.position.z=this.dist=h/2/Math.tan(this.cam.fov*Math.PI/360); this.cam.near=this.dist*.05; this.cam.far=this.dist*4; this.cam.updateProjectionMatrix(); }
  async use(c){
    const key=c.id; this.key=key; this.ready=!!this.models[key];
    if(!this.models[key]){ const g=(await load(c.glb)).clone(true); dress(g,c.tint,this.uni); this.models[key]=g; }
    if(this.key!==key) return false;
    this.body.clear(); this.body.add(this.models[key]); this.uni.rim.value.set(c.rim||c.tint); this.uni.amt.value=c.rim?.95:.42; this.ring.material.color.set(c.tint);
    const base=c.base||1; this.shadow.scale.setScalar(base); this.ring.scale.setScalar(base); this.ready=true; return true;
  }
  hop(){ this.hopAt=performance.now(); }
  /* x,y: 足元の画面位置(px)  h: 身長(px)  up: 立つ向き  yaw: 体の向き(rad) */
  pose(p){ this.root.position.set(p.x-this.w/2,this.h/2-p.y,0); this.root.scale.setScalar(p.h);
    this.v.set(p.up[0],p.up[1],p.up[2]).normalize(); this.q.setFromUnitVectors(Y,this.v); this.root.quaternion.copy(this.q); this.yaw=p.yaw; }
  render(t){
    if(!this.ready) return false; const s=reduce?0:t/1000; this.uni.t.value=s;
    let k=(performance.now()-this.hopAt)/780, y=0, spin=0, sq=reduce?0:Math.sin(s*2.1)*.008;
    if(k<1&&!reduce){ const e=k<.12?0:(k-.12)/.76; if(k<.12) sq-=.10*Math.sin(k/.12*Math.PI/2); else if(e<1){ y=.30*4*e*(1-e); spin=Math.PI*2*(e*e*(3-2*e)); sq+=.05*Math.sin(e*Math.PI); } else sq-=.08*Math.sin((k-.88)/.12*Math.PI); }
    this.body.position.y=y; this.body.scale.set(1-sq*.6,1+sq,1-sq*.6); this.body.rotation.y=(this.yaw||0)+spin;
    this.shadow.material.opacity=1-y*1.6; this.ring.material.opacity=reduce?.6:.55+.25*Math.sin(s*2);
    this.r.render(this.scene,this.cam); return true;
  }
  dispose(){ this.r.dispose(); }
}

/* ---------- ページに置く立体ビューア（カメラ不要） ----------
   <div data-fig='{"id":"mau","name":"まう","glb":"...","src":"cut.webp","tint":"#c8155f"}'></div>  */
export function mount(el){
  if(el._fig) return el._fig; const list=[].concat(JSON.parse(el.getAttribute('data-fig'))); let cur=0, dim='3d', on=false, stage=null, yaw=-.45, vel=0, drag=null, last=0, idle=0, pitch=.13;
  el.classList.add('figv'); el.innerHTML='<canvas tabindex="0" role="img"></canvas><img alt="" hidden><div class="figv-seg" role="group" aria-label="表示の切り替え"><button type="button" data-d="3d" aria-pressed="true">3D</button><button type="button" data-d="2d" aria-pressed="false">2D</button></div><p class="figv-hint">ドラッグで回す ／ タップでジャンプ</p>';
  const cv=el.querySelector('canvas'), im=el.querySelector('img'), hint=el.querySelector('.figv-hint');
  const c=()=>list[cur];
  const label=()=>{ if(chars) [...chars.children].forEach((b,i)=>b.setAttribute('aria-pressed',String(i===cur))); el.dispatchEvent(new CustomEvent('figchange',{detail:c()})); cv.setAttribute('aria-label',c().name+'の3Dフィギュア。左右キーで回せます'); im.alt=c().name; im.src=c().src; el.style.setProperty('--fig-tint',c().tint); el.style.setProperty('--fig-size',c().size||1); };
  const setDim=d=>{ dim=d; el.dataset.dim=d; cv.hidden=d!=='3d'; im.hidden=d!=='2d'; hint.textContent=d==='3d'?'ドラッグで回す ／ タップでジャンプ':'タップでジャンプ'; el.querySelectorAll('.figv-seg button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.d===d))); };
  const show=i=>{ cur=i; yaw=-.45; vel=0; label(); el.classList.add('loading'); if(stage) stage.use(c()).then(()=>{el.classList.remove('loading'); stage.hop();}).catch(()=>{el.classList.remove('loading'); setDim('2d');}); };
  const hop2=()=>{ if(!reduce&&im.animate) im.animate([{transform:'translateY(0) scale(1.03,.95)'},{transform:'translateY(-12%) scale(.98,1.03)',offset:.45},{transform:'translateY(0) scale(1)'}],{duration:620,easing:'ease-out'}); };
  el.querySelectorAll('.figv-seg button').forEach(b=>b.addEventListener('click',()=>setDim(b.dataset.d)));
  let chars=null;
  if(list.length>1&&!el.hasAttribute('data-fig-nochars')){ chars=document.createElement('div'); chars.className='figv-chars'; chars.setAttribute('role','group'); chars.setAttribute('aria-label','キャラクターを選ぶ');
    list.forEach((x,i)=>{ const b=document.createElement('button'); b.type='button'; b.setAttribute('aria-label',x.name); b.innerHTML='<img src="'+x.src+'" alt="">'; b.addEventListener('click',()=>show(i)); chars.appendChild(b); }); el.appendChild(chars); }
  im.addEventListener('click',hop2);
  cv.addEventListener('pointerdown',e=>{ drag={x:e.clientX,m:0}; cv.setPointerCapture(e.pointerId); });
  cv.addEventListener('pointermove',e=>{ if(!drag) return; const d=e.clientX-drag.x; drag.x=e.clientX; drag.m+=Math.abs(d); yaw+=d*.012; vel=d*.012; idle=performance.now(); });
  const up=()=>{ if(drag&&drag.m<6) stage&&stage.hop(); drag=null; }; cv.addEventListener('pointerup',up); cv.addEventListener('pointercancel',()=>{drag=null;});
  cv.addEventListener('keydown',e=>{ if(e.key==='ArrowLeft') yaw-=.3; else if(e.key==='ArrowRight') yaw+=.3; else if(e.key==='Enter'||e.key===' ') stage&&stage.hop(); else return; e.preventDefault(); idle=performance.now(); });
  const frame=t=>{ if(!on) return; requestAnimationFrame(frame); if(dim!=='3d'||!stage) return;
    const w=cv.clientWidth,h=cv.clientHeight; if(!w) return; stage.size(w,h,Math.min(devicePixelRatio||1,2)); const dt=Math.min(.05,(t-last)/1000||0); last=t;
    if(!drag){ vel*=.93; yaw+=vel; if(!reduce&&performance.now()-idle>2600){ const goal=Math.sin((t-t0)/2300)*.82; yaw+=(goal-Math.atan2(Math.sin(yaw),Math.cos(yaw)))*Math.min(1,dt*1.5); } }
    const sz=(c().size||1), k=w<480?.68:.78;  stage.pose({x:w/2,y:h*.875,h:h*k*sz,up:[0,Math.cos(pitch),Math.sin(pitch)],yaw}); stage.render(t); };
  const t0=performance.now(); label(); setDim('3d');
  if(!supported()){ setDim('2d'); el.querySelector('.figv-seg').hidden=true; }
  else new IntersectionObserver(es=>{ const v=es[0].isIntersecting; if(v&&!stage){ stage=new Stage(cv); show(cur); } if(v&&!on){ on=true; requestAnimationFrame(frame); } else if(!v) on=false; },{rootMargin:'120px'}).observe(el);
  return el._fig={show,get index(){return cur},setDim,hop:()=>dim==='3d'?stage&&stage.hop():hop2()};
}
if(typeof document!=='undefined') document.querySelectorAll('[data-fig]').forEach(mount);
