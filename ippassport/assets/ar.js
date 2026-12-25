/* ==========================================================
   IP PASSPORT — ARカメラ（手のひら／置く × 3D／2D）
   ページ側の window.IPC.ar = [{id,name,en,src,tint, glb?, scale?, base?, rim?}] を使う
     src … 2D表示の切り抜き画像（必須）
     glb … 3D表示のモデル（無いキャラは2Dだけになる）
   起動は [data-ar="キャラid"] のボタンから。data-ar-dim="3d|2d" で最初の表示を指定できる
   ========================================================== */
(function(){
  'use strict';
  var AR=((window.IPC||{}).ar||[]);
  if(!AR.length) return;
  var BASE=(document.currentScript&&document.currentScript.src||'').replace(/[^\/]*$/,'');
  var $=function(s,r){return (r||document).querySelector(s);};
  var $$=function(s,r){return Array.prototype.slice.call((r||document).querySelectorAll(s));};
  var reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;

  var MP_VER='1.0.1';
  var MP_MJS='https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@'+MP_VER+'/vision_bundle.mjs';
  var MP_WASM='https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@'+MP_VER+'/wasm';
  var MP_MODEL='https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';

  var root,video,canvas,ctx,hud,hudText,ui,gate,note;
  var dpr=1,W=0,H=0,facing='environment',stream=null,landmarker=null,loading=false;
  var mode='palm',current=0,images=[],hand=null,world=null,lastHandAt=-1e9,running=false,lastVT=-1;
  var sm={init:false},place={x:.5,y:.72,s:.42},palmScale=1,lastFocus=null,shotBlob=null;

  /* ---------- 3D／2D ---------- */
  var KEY='ipc:ar-dim', gl=(function(){ try{ return !!document.createElement('canvas').getContext('webgl2'); }catch(e){ return false; } })();
  var dim='3d', stage=null, stageLoading=null, ready3d=false, userYaw=0, hand0=null, hop2=-1e9;
  try{ dim=localStorage.getItem(KEY)==='2d'?'2d':'3d'; }catch(e){}
  if(!gl) dim='2d';
  function can3d(){ return gl&&!!AR[current].glb; }
  function is3d(){ return dim==='3d'&&can3d(); }
  function setDim(d,silent){
    dim=d; try{ localStorage.setItem(KEY,d); }catch(e){}
    paintSeg(); if(is3d()) prepare3d(); if(!silent) toast(is3d()?'3Dフィギュア表示':'2Dイラスト表示');
  }
  function paintSeg(){
    if(!root) return;
    $$('.ar-seg button',root).forEach(function(b){ var on=(b.getAttribute('data-d')==='3d')===is3d(); b.setAttribute('aria-pressed',String(on)); if(b.getAttribute('data-d')==='3d') b.disabled=!can3d(); });
  }
  function prepare3d(){
    if(!can3d()) return Promise.resolve();
    var c=AR[current]; ready3d=false;
    if(!stageLoading) stageLoading=import(BASE+'fig3d.js').then(function(m){ stage=new m.Stage(); });
    return stageLoading.then(function(){ return stage.use(c); }).then(function(ok){ if(ok){ ready3d=true; if(running) stage.hop(); } })
      .catch(function(){ stageLoading=stage?stageLoading:null; if(AR[current]===c&&dim==='3d'){ dim='2d'; paintSeg(); toast('3Dを読み込めないため、2Dで表示します'); } });
  }

  $$('[data-ar]').forEach(function(b){ b.addEventListener('click',function(){
    var want=b.getAttribute('data-ar'), i=AR.findIndex(function(c){return c.id===want;}), d=b.getAttribute('data-ar-dim');
    if(d&&gl) dim=d; open(i<0?0:i);
  }); });

  function build(){
    root=document.createElement('div'); root.id='arRoot'; root.setAttribute('role','dialog'); root.setAttribute('aria-modal','true'); root.setAttribute('aria-label','ARカメラ');
    var seg='<div class="ar-seg" role="group" aria-label="3Dと2Dの切り替え"><button type="button" data-d="3d">3D</button><button type="button" data-d="2d">2D</button></div>';
    root.innerHTML=
      '<video playsinline muted autoplay></video><canvas></canvas>'+
      '<button class="ar-x" aria-label="ARを閉じる">✕</button>'+
      '<div class="ar-hud" hidden><i></i><span>起動中…</span></div>'+
      '<div class="ar-ui" hidden>'+seg+'<div class="ar-chars"></div><div class="ar-row">'+
        '<button class="ar-ic ar-mode">手のひら</button><button class="ar-shutter" aria-label="撮影"></button><button class="ar-ic ar-flip">前/後</button></div></div>'+
      '<div class="ar-gate"><p class="ar-tag">IP PASSPORT / AR CAMERA</p><h2>手のひらに、<br>呼び出す。</h2>'+
        '<p class="ar-pick">どちらの姿で呼びますか？</p>'+
        '<div class="ar-dims" role="group" aria-label="表示を選ぶ"><button type="button" data-d="3d"><b>3D</b><span>立体フィギュア。手を回すと、背中まで見えます</span></button><button type="button" data-d="2d"><b>2D</b><span>イラストのまま。軽くて、絵がくっきり</span></button></div>'+
        '<button class="ar-start">カメラを起動</button><p class="ar-note">途中でも切り替えられます。映像は端末の中だけで処理され、どこにも送信されません。</p></div>'+
      '<div class="ar-shot" hidden><img alt="撮影した写真"><div><button class="ar-save">保存・シェア</button><button class="ar-back">撮り直す</button></div></div>'+
      '<div class="ar-toast" role="status" aria-live="polite"></div>';
    document.body.appendChild(root);
    video=$('video',root); canvas=$('canvas',root); ctx=canvas.getContext('2d');
    hud=$('.ar-hud',root); hudText=$('.ar-hud span',root); ui=$('.ar-ui',root); gate=$('.ar-gate',root); note=$('.ar-note',root);
    var chars=$('.ar-chars',root);
    AR.forEach(function(c,i){
      var im=new Image(); im.src=c.src; images[i]=im;
      var b=document.createElement('button'); b.type='button';
      b.innerHTML='<img src="'+c.src+'" alt=""><span>'+c.en+'</span>';
      b.addEventListener('click',function(){ pick(i); toast(c.name); });
      chars.appendChild(b);
    });
    if(AR.length<2) chars.style.display='none';
    $$('.ar-seg button',root).forEach(function(b){ b.addEventListener('click',function(){ setDim(b.getAttribute('data-d')); }); });
    $$('.ar-dims button',root).forEach(function(b){ b.addEventListener('click',function(){ setDim(b.getAttribute('data-d'),true); paintDims(); }); });
    $('.ar-x',root).addEventListener('click',close);
    $('.ar-start',root).addEventListener('click',start);
    $('.ar-mode',root).addEventListener('click',function(){
      mode=mode==='palm'?'place':'palm'; this.textContent=mode==='palm'?'手のひら':'置く'; sm.init=false;
      toast(mode==='palm'?'手のひらに向けてください':'ドラッグで移動 ／ 2本指で大きさ・向き');
    });
    $('.ar-flip',root).addEventListener('click',function(){ facing=facing==='environment'?'user':'environment'; hand0=null; openCam().catch(function(){toast('切り替えられませんでした');}); });
    $('.ar-shutter',root).addEventListener('click',shoot);
    $('.ar-save',root).addEventListener('click',saveShot);
    $('.ar-back',root).addEventListener('click',function(){ $('.ar-shot',root).hidden=true; });
    gestures();
    addEventListener('resize',resize);
    addEventListener('keydown',function(e){ if(e.key==='Escape'&&root.classList.contains('on')) close(); });
    document.addEventListener('visibilitychange',function(){ if(!document.hidden&&running&&video.paused) video.play().catch(function(){}); });
  }
  function paintDims(){ $$('.ar-dims button',root).forEach(function(b){ var d3=b.getAttribute('data-d')==='3d'; b.setAttribute('aria-pressed',String(d3===is3d())); if(d3) b.disabled=!can3d(); }); }
  function pick(i){
    current=i; userYaw=0; $$('.ar-chars button',root).forEach(function(x,j){x.setAttribute('aria-pressed',String(j===i));});
    root.style.setProperty('--ar-tint',AR[i].tint); paintSeg(); paintDims(); if(is3d()) prepare3d(); else hop2=performance.now();
  }

  /* ---------- 指の操作：1本で移動または回転、2本で大きさと向き、軽くタップでジャンプ ---------- */
  function gestures(){
    var pts={},n=0,d0=0,b0=0,a0=0,y0=0,moved=0;
    var cl=function(v,a,b){return Math.min(b,Math.max(a,v));};
    var pair=function(){ var k=Object.keys(pts); return [pts[k[0]],pts[k[1]]]; };
    var setP=function(p){ var r=canvas.getBoundingClientRect(); place.x=cl((p.x-r.left)/r.width,.05,.95); place.y=cl((p.y-r.top)/r.height,.15,.98); };
    canvas.addEventListener('pointerdown',function(e){ try{canvas.setPointerCapture(e.pointerId);}catch(_){}
      pts[e.pointerId]={x:e.clientX,y:e.clientY}; n=Object.keys(pts).length; if(n===1) moved=0;
      if(n===2){ var q=pair(); d0=Math.hypot(q[0].x-q[1].x,q[0].y-q[1].y); a0=Math.atan2(q[1].y-q[0].y,q[1].x-q[0].x); b0=mode==='place'?place.s:palmScale; y0=userYaw; moved=99; } });
    canvas.addEventListener('pointermove',function(e){ var o=pts[e.pointerId]; if(!o) return;
      var dx=e.clientX-o.x, dy=e.clientY-o.y; o.x=e.clientX; o.y=e.clientY; moved+=Math.hypot(dx,dy);
      if(n>=2){ var q=pair(); if(!q[1]) return; var r=Math.hypot(q[0].x-q[1].x,q[0].y-q[1].y)/(d0||1);
        if(mode==='place') place.s=cl(b0*r,.12,1.6); else palmScale=cl(b0*r,.5,2.2);
        userYaw=y0-(Math.atan2(q[1].y-q[0].y,q[1].x-q[0].x)-a0)*1.4; }
      else if(mode==='place'){ if(moved>6) setP(o); }
      else userYaw+=dx*.012; });
    var end=function(e){ var o=pts[e.pointerId]; delete pts[e.pointerId]; n=Object.keys(pts).length;
      if(o&&n===0&&moved<8&&e.type==='pointerup'){ var hit=sm.init&&Math.abs(o.x-sm.x)<sm.s*.45&&o.y<sm.y+sm.s*.15&&o.y>sm.y-sm.s*1.1;
        if(mode==='place'&&!hit) setP(o); else jump(); } };
    canvas.addEventListener('pointerup',end); canvas.addEventListener('pointercancel',end);
  }
  function jump(){ if(is3d()&&stage) stage.hop(); else hop2=performance.now(); }

  function open(i){
    if(!root) build();
    lastFocus=document.activeElement; root.classList.add('on'); document.body.style.overflow='hidden';
    pick(i); $$('video,audio').forEach(function(m){ if(m!==video) m.pause(); });
    resize(); $('.ar-start',root).focus();
  }
  function close(){
    running=false; if(stream){ stream.getTracks().forEach(function(t){t.stop();}); stream=null; } video.srcObject=null;
    root.classList.remove('on'); document.body.style.overflow=''; gate.hidden=false; hud.hidden=true; ui.hidden=true; $('.ar-shot',root).hidden=true;
    sm.init=false; hand=null; world=null; hand0=null; if(lastFocus&&lastFocus.focus) lastFocus.focus();
  }
  function resize(){ if(!canvas) return; dpr=Math.min(devicePixelRatio||1,2); W=canvas.clientWidth; H=canvas.clientHeight; if(!W) return;
    canvas.width=Math.round(W*dpr); canvas.height=Math.round(H*dpr); ctx.setTransform(dpr,0,0,dpr,0,0); }
  function secure(){ return location.protocol==='https:'||/^(localhost|127\.0\.0\.1)$/.test(location.hostname); }
  function start(){
    if(!secure()){ note.textContent='HTTPSのページで開いてください（file:// や http:// ではカメラを使えません）。'; note.classList.add('err'); return; }
    note.classList.remove('err'); note.textContent='カメラを起動しています…';
    openCam().then(function(){
      gate.hidden=true; hud.hidden=false; ui.hidden=false; running=true; resize(); requestAnimationFrame(loop);
      status('','手の検出を準備中…'); return hands();
    }).then(function(){ status('ok','手のひらをカメラに向けてください'); })
    .catch(function(){
      if(!stream){ note.textContent='カメラを起動できませんでした。ブラウザの設定でカメラを許可してください。'; note.classList.add('err'); return; }
      mode='place'; $('.ar-mode',root).textContent='置く'; status('warn','手の検出を読み込めません'); toast('ドラッグで移動 ／ 2本指で大きさ・向き');
    });
  }
  function openCam(){
    if(stream) stream.getTracks().forEach(function(t){t.stop();});
    if(!navigator.mediaDevices) return Promise.reject(new Error('no camera'));
    return navigator.mediaDevices.getUserMedia({video:{facingMode:facing,width:{ideal:1280},height:{ideal:720}},audio:false})
      .then(function(s){ stream=s; video.srcObject=s; return video.play(); });
  }
  function hands(){
    if(landmarker||loading) return Promise.resolve(); loading=true;
    return import(MP_MJS).then(function(m){ return m.FilesetResolver.forVisionTasks(MP_WASM).then(function(fs){
      var o={baseOptions:{modelAssetPath:MP_MODEL,delegate:'GPU'},runningMode:'VIDEO',numHands:1};
      return m.HandLandmarker.createFromOptions(fs,o).catch(function(){ o.baseOptions.delegate='CPU'; return m.HandLandmarker.createFromOptions(fs,o); });
    }); }).then(function(l){ landmarker=l; loading=false; }).catch(function(e){ loading=false; throw e; });
  }

  /* 手のひらの傾きと向き。面の向きに少しだけ寄り添って立ち、手を回すと体も回る */
  function palmPose(w,mir){
    var v=function(i){ return [(mir?-1:1)*w[i].x,-w[i].y,-w[i].z]; }, sub=function(a,b){return [a[0]-b[0],a[1]-b[1],a[2]-b[2]];};
    var o=v(0), a=sub(v(5),o), b=sub(v(17),o), m=sub(v(9),o);
    var n=[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]], l=Math.hypot(n[0],n[1],n[2])||1; n=n.map(function(x){return x/l;});
    if(n[1]<-.15||(Math.abs(n[1])<=.15&&n[2]<0)) n=n.map(function(x){return -x;});
    var k=.55, up=[n[0]*k,1-k+Math.max(0,n[1])*k,Math.min(.45,Math.max(0,n[2])*k)];
    /* 向き：真上から見た手首→中指の角度。手のひらが正面を向いているときは画面内の傾きを使う */
    var flat=Math.hypot(m[0],m[2])/(Math.hypot(m[0],m[1],m[2])||1), ang=flat>.45?Math.atan2(m[0],-m[2]):Math.atan2(m[0],m[1]);
    return {up:up,ang:ang};
  }
  function wrap(a){ while(a>Math.PI) a-=2*Math.PI; while(a<-Math.PI) a+=2*Math.PI; return a; }

  function loop(t){
    if(!running) return; requestAnimationFrame(loop);
    if(video.readyState<2||!W) return;
    var vw=video.videoWidth,vh=video.videoHeight,sc=Math.max(W/vw,H/vh),dw=vw*sc,dh=vh*sc,ox=(W-dw)/2,oy=(H-dh)/2,mir=facing==='user';
    ctx.clearRect(0,0,W,H); ctx.save(); if(mir){ctx.translate(W,0);ctx.scale(-1,1);} ctx.drawImage(video,ox,oy,dw,dh); ctx.restore();
    if(mode==='palm'&&landmarker&&video.currentTime!==lastVT){ lastVT=video.currentTime;
      try{ var r=landmarker.detectForVideo(video,t); if(r.landmarks&&r.landmarks.length){ if(t-lastHandAt>1500) hand0=null; hand=r.landmarks[0]; world=(r.worldLandmarks||[])[0]||null; lastHandAt=t; } }catch(e){} }
    var map=function(p){return {x:ox+(mir?1-p.x:p.x)*dw,y:oy+p.y*dh};}, tg=null;
    if(mode==='palm'){
      if(hand&&t-lastHandAt<600){
        var ps=[0,5,9,13,17].map(function(i){return map(hand[i]);});
        var cx=ps.reduce(function(a,p){return a+p.x;},0)/5, cy=ps.reduce(function(a,p){return a+p.y;},0)/5;
        var a=map(hand[5]),b=map(hand[17]),pw=Math.hypot(a.x-b.x,a.y-b.y),w0=map(hand[0]),m0=map(hand[9]);
        /* 手を回して横向きになっても小さくなりすぎないよう、手の長さも見る */
        var size=Math.max(pw,Math.hypot(w0.x-m0.x,w0.y-m0.y)*.62);
        /* 頭が画面の外に出ない大きさまで。2本指で広げたときは制限しない */
        var fit=Math.min(size*2.6,Math.max(H*.28,cy-76));
        tg={x:cx,y:cy+pw*.1,s:fit*palmScale,rot:Math.atan2(m0.x-w0.x,-(m0.y-w0.y))*.35,up:[0,1,.12],turn:0};
        if(world){ var pp=palmPose(world,mir); tg.up=pp.up; if(hand0===null) hand0=pp.ang; tg.turn=wrap(pp.ang-hand0); }
        status('ok',is3d()?'追従中 ／ 手を回すと向きが変わる':'追従中 ／ 2本指で大きさ');
      } else status('warn','手のひらをカメラに向けてください');
    } else { tg={x:place.x*W,y:place.y*H,s:place.s*Math.min(W,H)*1.6,rot:0,up:[0,1,.2],turn:0}; status('ok','ドラッグで移動 ／ 2本指で大きさ・向き'); }
    if(tg){
      if(!sm.init) sm={x:tg.x,y:tg.y,s:tg.s,rot:tg.rot,up:tg.up.slice(),turn:tg.turn,init:true};
      var k=mode==='palm'?.3:.5, k2=.16; sm.x+=(tg.x-sm.x)*k; sm.y+=(tg.y-sm.y)*k; sm.s+=(tg.s-sm.s)*k; sm.rot+=(tg.rot-sm.rot)*k;
      for(var i=0;i<3;i++) sm.up[i]+=(tg.up[i]-sm.up[i])*k2; sm.turn+=wrap(tg.turn-sm.turn)*k2;
      if(is3d()&&ready3d) draw3(sm,t); else draw2(sm,t);
    }
  }
  function draw3(p,t){
    var c=AR[current]; stage.size(W,H,dpr);
    stage.pose({x:p.x,y:p.y,h:Math.max(40,p.s)*(c.scale||1),up:p.up,yaw:userYaw+p.turn});
    if(stage.render(t)) ctx.drawImage(stage.canvas,0,0,W,H);
  }
  function draw2(p,t){
    var c=AR[current], img=images[current]; if(!img||!img.complete||!img.naturalWidth) return;
    var h=Math.max(40,p.s)*(c.scale||1), w=h*img.width/img.height, bob=reduce?0:Math.sin(t/620)*h*.018, j=(performance.now()-hop2)/620;
    var up=j>=0&&j<1&&!reduce?h*.24*4*j*(1-j):0;
    ctx.save(); ctx.translate(p.x,p.y); ctx.rotate(p.rot);
    ctx.save(); ctx.scale(1,.3); var g=ctx.createRadialGradient(0,0,0,0,0,w*.62); g.addColorStop(0,'rgba(0,0,0,.5)'); g.addColorStop(1,'rgba(0,0,0,0)');
    ctx.fillStyle=g; ctx.beginPath(); ctx.arc(0,0,w*.62,0,7); ctx.fill(); ctx.restore();
    ctx.save(); ctx.globalAlpha=.3+(reduce?0:.16*Math.sin(t/500)); ctx.strokeStyle=c.tint; ctx.lineWidth=Math.max(1.2,h*.006);
    ctx.beginPath(); ctx.ellipse(0,0,w*.4,w*.13,0,0,7); ctx.stroke(); ctx.restore();
    ctx.shadowColor=c.tint; ctx.shadowBlur=h*.08; ctx.drawImage(img,-w/2,-h+bob-up,w,h); ctx.restore();
  }
  function shoot(){
    var o=document.createElement('canvas'); o.width=canvas.width; o.height=canvas.height;
    var g=o.getContext('2d'); g.drawImage(canvas,0,0); var k=o.width/900;
    g.font='600 '+Math.round(20*k)+'px ui-monospace,Menlo,monospace'; g.textAlign='right'; g.textBaseline='bottom';
    g.fillStyle='rgba(255,255,255,.85)'; g.shadowColor='rgba(0,0,0,.6)'; g.shadowBlur=8*k;
    g.fillText('IP PASSPORT / '+AR[current].en, o.width-28*k, o.height-28*k);
    if(!reduce){ var f=document.createElement('div'); f.className='ar-flash'; root.appendChild(f); setTimeout(function(){f.remove();},340); }
    o.toBlob(function(b){ if(!b) return toast('保存に失敗しました'); shotBlob=b; var sh=$('.ar-shot',root); $('img',sh).src=URL.createObjectURL(b); sh.hidden=false; },'image/jpeg',.94);
  }
  function saveShot(){
    if(!shotBlob) return; var name='ip-passport-'+AR[current].id+'-'+Date.now()+'.jpg';
    var f=new File([shotBlob],name,{type:'image/jpeg'});
    if(navigator.canShare&&navigator.canShare({files:[f]})){ navigator.share({files:[f]}).catch(function(e){ if(e.name!=='AbortError') dl(); }); return; }
    dl(); function dl(){ var a=document.createElement('a'); a.href=URL.createObjectURL(shotBlob); a.download=name; a.click(); toast('保存しました'); }
  }
  function status(c,tx){ if(hudText.textContent!==tx) hudText.textContent=tx; hud.className='ar-hud '+c; }
  var tt; function toast(m){ var el=$('.ar-toast',root); el.textContent=m; el.classList.add('on'); clearTimeout(tt); tt=setTimeout(function(){el.classList.remove('on');},1700); }
})();
