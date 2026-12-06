/* ==========================================================
   IP PASSPORT — 共通スクリプト
   ページ側で window.IPC = { ids:[...], names:{id:'NAME'}, ar:[...] } を定義する
   ========================================================== */
(function(){
  'use strict';
  document.documentElement.classList.remove('no-js');
  var C = window.IPC || {ids:[], names:{}, ar:[]};
  var $ = function(s,r){return (r||document).querySelector(s);};
  var $$ = function(s,r){return Array.prototype.slice.call((r||document).querySelectorAll(s));};
  var reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------- 記録（この端末だけに保存） ---------- */
  var KEY='ipc:v1';
  function load(){ try{ return JSON.parse(localStorage.getItem(KEY)) || {visits:{}}; }catch(e){ return {visits:{}}; } }
  function save(d){ try{ localStorage.setItem(KEY, JSON.stringify(d)); }catch(e){} }
  function record(id, via, tag){
    var d=load(); var list=d.visits[id]||(d.visits[id]=[]);
    var now=Date.now();
    if(via==='web'){
      var lastWeb=list.filter(function(v){return v.via==='web';}).pop();
      if(lastWeb && now-lastWeb.t < 6*3600e3) return false;   // 6時間以内の再訪は数えない
    }
    list.push({t:now, via:via, tag:tag||''});
    if(list.length>60) list.splice(0, list.length-60);
    save(d); return true;
  }
  function visits(id){ return (load().visits[id]||[]); }
  function fmt(t){ var d=new Date(t); var p=function(n){return ('0'+n).slice(-2);};
    return d.getFullYear()%100+'.'+p(d.getMonth()+1)+'.'+p(d.getDate())+' '+p(d.getHours())+':'+p(d.getMinutes()); }
  function fmtDate(t){ var d=new Date(t); var p=function(n){return ('0'+n).slice(-2);};
    return p(d.getFullYear()%100)+'.'+p(d.getMonth()+1)+'.'+p(d.getDate()); }

  /* ---------- URL: ?nfc=1 / ?tag=xxx / ?id=mau ---------- */
  var q=new URLSearchParams(location.search);
  var viaNfc = q.has('nfc') || q.has('tag');
  var tag = q.get('tag') || (q.get('nfc')!=='1' ? q.get('nfc') : '') || '';
  var focusId = q.get('id') && C.ids.indexOf(q.get('id'))>=0 ? q.get('id') : (C.ids[0]||null);
  if(q.has('nfc')||q.has('tag')||q.has('id')){
    try{ history.replaceState(null,'',location.pathname+location.hash); }catch(e){}
  }

  var fresh=null;
  if(focusId){
    if(viaNfc){ record(focusId,'nfc',tag); fresh=focusId; }
    else { C.ids.forEach(function(id){ if(id===focusId) record(id,'web'); }); }
  }

  /* ---------- NFCでかざした直後の演出 ---------- */
  if(viaNfc && focusId){
    var ov=document.createElement('div');
    ov.className='nfc-intro'; ov.setAttribute('role','status');
    var n=visits(focusId).filter(function(v){return v.via==='nfc';}).length;
    ov.innerHTML='<div><div class="ring" aria-hidden="true"><i></i><i></i><i></i><b>NFC</b></div>'+
      '<div class="l1">IDENTITY FOUND</div>'+
      '<div class="l2">'+(C.names[focusId]||focusId)+'</div>'+
      '<div class="l3">STAMP #'+('0'+n).slice(-2)+' · '+fmtDate(Date.now())+'</div>'+
      '<button class="skip" type="button">パスポートをひらく</button></div>';
    document.body.appendChild(ov);
    var close=function(){ ov.classList.add('out'); setTimeout(function(){ov.remove();},500); };
    ov.querySelector('.skip').addEventListener('click',close);
    setTimeout(close, reduce?400:1700);
  }

  /* ---------- スタンプ描画 ---------- */
  function rand(seed){ var x=Math.sin(seed)*10000; return x-Math.floor(x); }
  function renderStamps(){
    $$('.passport[data-id]').forEach(function(pp){
      var id=pp.getAttribute('data-id');
      var layer=$('.stamps',pp); if(!layer) return;
      var list=visits(id).filter(function(v){return v.via==='nfc';});
      layer.innerHTML='';
      var show=list.slice(-5);
      show.forEach(function(v,i){
        var s=document.createElement('div');
        var idx=list.length-show.length+i+1;
        var r=rand(v.t/1000);
        var rot=(-24+r*48).toFixed(1);
        s.className='stamp'+((fresh===id && i===show.length-1)?' new':'');
        s.style.setProperty('--rot','rotate('+rot+'deg)');
        s.style.transform='rotate('+rot+'deg)';
        s.style.right=(6+rand(v.t/777)*46).toFixed(1)+'%';
        s.style.top=(12+rand(v.t/333)*52).toFixed(1)+'%';
        s.innerHTML='<div>'+(C.stampWord||'ENTRY')+'<b>#'+('0'+idx).slice(-2)+'</b>'+fmtDate(v.t)+'</div>';
        layer.appendChild(s);
      });
      var empty=$('.stamp-empty',pp);
      if(empty) empty.hidden = list.length>0;
    });
    var total=0; C.ids.forEach(function(id){ total+=visits(id).filter(function(v){return v.via==='nfc';}).length; });
    $$('[data-stamp-count]').forEach(function(el){ el.textContent=('0'+total).slice(-2); });
  }

  /* ---------- 記録の一覧 ---------- */
  function renderLog(){
    $$('[data-log]').forEach(function(ul){
      var all=[];
      C.ids.forEach(function(id){ visits(id).forEach(function(v){ all.push({id:id,t:v.t,via:v.via}); }); });
      all.sort(function(a,b){return b.t-a.t;});
      ul.innerHTML='';
      if(!all.length){ ul.innerHTML='<li class="empty">まだ記録はありません。ここが、最初の1行になります。</li>'; return; }
      all.slice(0,12).forEach(function(v){
        var li=document.createElement('li');
        var who = C.ids.length>1 ? (C.names[v.id]+' / ') : '';
        li.innerHTML='<span>'+who+(v.via==='nfc'?'グッズにかざして来た':'Webから来た')+'</span><span>'+fmt(v.t)+'</span>';
        ul.appendChild(li);
      });
    });
  }

  /* ---------- 出会った記録（一覧ページ・ほかのIP） ---------- */
  function renderMet(){
    var d=load().visits, met=0, total=$$('[data-meet]').length;
    $$('[data-meet]').forEach(function(a){
      var ids=a.getAttribute('data-meet').split(',');
      var seen=ids.some(function(id){return (d[id]||[]).length>0;});
      a.classList.toggle('met',seen); if(seen) met++;
    });
    $$('[data-met-count]').forEach(function(el){ el.textContent=met; });
    $$('[data-met-total]').forEach(function(el){ el.textContent=total; });
    $$('.meter i').forEach(function(el){ el.style.width=(total?met/total*100:0)+'%'; });
  }
  renderStamps(); renderLog(); renderMet();

  /* ---------- スクロールで現れる ---------- */
  if('IntersectionObserver' in window){
    var io=new IntersectionObserver(function(es){ es.forEach(function(e){ if(e.isIntersecting){ e.target.classList.add('in'); io.unobserve(e.target);} }); },{rootMargin:'0px 0px -8% 0px',threshold:.08});
    $$('.rv').forEach(function(el){ io.observe(el); });
    var hero=$('.hero'), dock=$('.dock');
    if(hero && dock){
      new IntersectionObserver(function(es){ dock.classList.toggle('show', !es[0].isIntersecting); },{threshold:.15}).observe(hero);
    }
  } else { $$('.rv').forEach(function(el){ el.classList.add('in'); }); }

  /* ---------- MV再生 ---------- */
  $$('.player').forEach(function(p){
    var v=$('video',p), b=$('.play',p);
    if(!v||!b) return;
    b.addEventListener('click',function(){
      v.controls=true; var pr=v.play(); if(pr&&pr.catch) pr.catch(function(){});
    });
    v.addEventListener('play',function(){
      p.classList.add('playing');
      $$('.hero-media video').forEach(function(h){ h.pause(); });
      $$('audio').forEach(function(a){ a.pause(); });
      $$('.player video').forEach(function(o){ if(o!==v) o.pause(); });
    });
  });
  $$('[data-jump]').forEach(function(a){
    a.addEventListener('click',function(e){
      var t=document.getElementById(a.getAttribute('data-jump')); if(!t) return;
      e.preventDefault(); t.scrollIntoView({behavior:reduce?'auto':'smooth',block:'start'});
      var btn=$('.play',t); if(a.hasAttribute('data-autoplay') && btn) setTimeout(function(){btn.click();}, reduce?0:500);
    });
  });
  // 画面外に出たヒーロー動画は止めて電池を節約
  $$('.hero-media video').forEach(function(v){
    if(reduce){ v.removeAttribute('autoplay'); v.pause(); return; }
    if('IntersectionObserver' in window) new IntersectionObserver(function(es){
      if(es[0].isIntersecting){ if(!$$('.player.playing').length){ var pr=v.play(); if(pr&&pr.catch) pr.catch(function(){}); } } else v.pause();
    }).observe(v);
  });

  /* ---------- 設定画の拡大 ---------- */
  var lb=null;
  $$('[data-zoom]').forEach(function(a){
    a.addEventListener('click',function(e){
      e.preventDefault();
      if(!lb){
        lb=document.createElement('dialog'); lb.className='lightbox';
        lb.innerHTML='<div class="lb-scroll"><img alt=""></div><button class="lb-close" aria-label="閉じる">✕</button><p class="lb-hint">ピンチ・スクロールで拡大して見られます</p>';
        document.body.appendChild(lb);
        lb.querySelector('.lb-close').addEventListener('click',function(){lb.close();});
        lb.addEventListener('click',function(ev){ if(ev.target===lb) lb.close(); });
      }
      var img=lb.querySelector('img'); img.src=a.getAttribute('href'); img.alt=a.getAttribute('data-alt')||'';
      if(lb.showModal) lb.showModal(); else window.open(a.href,'_blank');
    });
  });

  /* ---------- タブ（まう／にゃう／ムリねこ） ---------- */
  $$('[role=tablist]').forEach(function(list){
    var tabs=$$('[role=tab]',list);
    function sel(i,focus){
      tabs.forEach(function(t,j){
        var on=i===j; t.setAttribute('aria-selected',String(on)); t.tabIndex=on?0:-1;
        var p=document.getElementById(t.getAttribute('aria-controls')); if(p) p.hidden=!on;
      });
      if(focus) tabs[i].focus();
    }
    tabs.forEach(function(t,i){
      t.addEventListener('click',function(){sel(i);});
      t.addEventListener('keydown',function(e){
        var n=e.key==='ArrowRight'?i+1:e.key==='ArrowLeft'?i-1:null; if(n===null) return;
        e.preventDefault(); sel((n+tabs.length)%tabs.length,true);
      });
    });
    var start=tabs.findIndex(function(t){return t.getAttribute('data-id')===focusId;});
    sel(start<0?0:start);
  });

  /* ---------- カセットデッキ ---------- */
  $$('[data-deck]').forEach(function(deck){
    var a=$('audio',deck), play=$('[data-play]',deck), seek=$('input[type=range]',deck);
    var cur=$('[data-cur]',deck), dur=$('[data-dur]',deck);
    var t2=function(s){ s=Math.max(0,Math.floor(s||0)); return Math.floor(s/60)+':'+('0'+s%60).slice(-2); };
    play.addEventListener('click',function(){ if(a.paused){ var pr=a.play(); if(pr&&pr.catch) pr.catch(function(){}); } else a.pause(); });
    a.addEventListener('play',function(){ deck.classList.add('playing'); play.textContent='❚❚'; play.setAttribute('aria-label','一時停止');
      $$('video').forEach(function(v){ v.pause(); }); });
    a.addEventListener('pause',function(){ deck.classList.remove('playing'); play.textContent='▶'; play.setAttribute('aria-label','再生'); });
    a.addEventListener('loadedmetadata',function(){ dur.textContent=t2(a.duration); seek.max=a.duration; });
    a.addEventListener('timeupdate',function(){ cur.textContent=t2(a.currentTime); if(!seek.matches(':active')) seek.value=a.currentTime; });
    seek.addEventListener('input',function(){ a.currentTime=+seek.value; });
    $$('[data-skip]',deck).forEach(function(b){ b.addEventListener('click',function(){ a.currentTime=Math.max(0,a.currentTime+(+b.getAttribute('data-skip'))); }); });
    // NFCでかざして開いたら、演出のあとに再生ボタンへ案内（iPhoneは音つき自動再生ができない）
    if(viaNfc){ setTimeout(function(){ play.focus({preventScroll:true}); play.animate && play.animate([{transform:'scale(1)'},{transform:'scale(1.12)'},{transform:'scale(1)'}],{duration:700,iterations:3}); }, reduce?400:1900); }
  });

  /* ==========================================================
     ARカメラ（手のひら／置く）
     ========================================================== */
  var AR=(C.ar||[]);
  if(!AR.length) return;
  var MP_VER='1.0.1';
  var MP_MJS='https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@'+MP_VER+'/vision_bundle.mjs';
  var MP_WASM='https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@'+MP_VER+'/wasm';
  var MP_MODEL='https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';
  var root,video,canvas,ctx,hud,hudText,ui,gate,note;
  var dpr=1,W=0,H=0,facing='environment',stream=null,landmarker=null,loading=false;
  var mode='palm',current=0,images=[],hand=null,lastHandAt=0,running=false,lastVT=-1;
  var sm={x:0,y:0,s:0,rot:0,init:false},place={x:.5,y:.72,s:.42},palmScale=1,lastFocus=null,shotBlob=null;

  $$('[data-ar]').forEach(function(b){ b.addEventListener('click',function(){
    var want=b.getAttribute('data-ar'); var i=AR.findIndex(function(c){return c.id===want;}); open(i<0?0:i);
  }); });

  function build(){
    root=document.createElement('div'); root.id='arRoot'; root.setAttribute('role','dialog'); root.setAttribute('aria-modal','true'); root.setAttribute('aria-label','ARカメラ');
    root.innerHTML=
      '<video playsinline muted autoplay></video><canvas></canvas>'+
      '<button class="ar-x" aria-label="ARを閉じる">✕</button>'+
      '<div class="ar-hud" hidden><i></i><span>起動中…</span></div>'+
      '<div class="ar-ui" hidden><div class="ar-chars"></div><div class="ar-row">'+
        '<button class="ar-ic ar-mode">手のひら</button><button class="ar-shutter" aria-label="撮影"></button><button class="ar-ic ar-flip">前/後</button></div></div>'+
      '<div class="ar-gate"><p class="ar-tag">IP PASSPORT / AR CAMERA</p><h2>手のひらに、<br>呼び出す。</h2>'+
        '<p>カメラを手のひらに向けるだけ。机の上に置くこともできます。</p>'+
        '<button class="ar-start">カメラを起動</button><p class="ar-note">映像は端末の中だけで処理され、どこにも送信されません。</p></div>'+
      '<div class="ar-shot" hidden><img alt="撮影した写真"><div><button class="ar-save">保存・シェア</button><button class="ar-back">撮り直す</button></div></div>'+
      '<div class="ar-toast" role="status" aria-live="polite"></div>';
    document.body.appendChild(root);
    video=$('video',root); canvas=$('canvas',root); ctx=canvas.getContext('2d');
    hud=$('.ar-hud',root); hudText=$('.ar-hud span',root); ui=$('.ar-ui',root); gate=$('.ar-gate',root); note=$('.ar-note',root);
    var chars=$('.ar-chars',root);
    AR.forEach(function(c,i){
      var im=new Image(); im.src=c.src; images[i]=im;
      var b=document.createElement('button'); b.type='button'; b.setAttribute('aria-pressed',String(i===current));
      b.innerHTML='<img src="'+c.src+'" alt=""><span>'+c.en+'</span>';
      b.addEventListener('click',function(){ current=i; $$('button',chars).forEach(function(x,j){x.setAttribute('aria-pressed',String(j===i));}); toast(c.name); });
      chars.appendChild(b);
    });
    if(AR.length<2) chars.style.display='none';
    $('.ar-x',root).addEventListener('click',close);
    $('.ar-start',root).addEventListener('click',start);
    $('.ar-mode',root).addEventListener('click',function(){
      mode=mode==='palm'?'place':'palm'; this.textContent=mode==='palm'?'手のひら':'置く'; sm.init=false;
      toast(mode==='palm'?'手のひらに向けてください':'タップで置く／ピンチで大きさ');
    });
    $('.ar-flip',root).addEventListener('click',function(){ facing=facing==='environment'?'user':'environment'; openCam().catch(function(){toast('切り替えられませんでした');}); });
    $('.ar-shutter',root).addEventListener('click',shoot);
    $('.ar-save',root).addEventListener('click',saveShot);
    $('.ar-back',root).addEventListener('click',function(){ $('.ar-shot',root).hidden=true; });
    var p0=0,b0=0,dist=function(t){return Math.hypot(t[0].clientX-t[1].clientX,t[0].clientY-t[1].clientY);};
    var cl=function(v,a,b){return Math.min(b,Math.max(a,v));};
    var setP=function(p){ var r=canvas.getBoundingClientRect(); place.x=cl((p.clientX-r.left)/r.width,.05,.95); place.y=cl((p.clientY-r.top)/r.height,.15,.98); };
    canvas.addEventListener('touchstart',function(e){ if(e.touches.length===2){p0=dist(e.touches);b0=mode==='place'?place.s:palmScale;} else if(mode==='place') setP(e.touches[0]); },{passive:true});
    canvas.addEventListener('touchmove',function(e){ if(e.touches.length===2&&p0){ var r=dist(e.touches)/p0; if(mode==='place') place.s=cl(b0*r,.12,1.6); else palmScale=cl(b0*r,.5,2.2);} else if(mode==='place') setP(e.touches[0]); },{passive:true});
    canvas.addEventListener('touchend',function(){p0=0;},{passive:true});
    canvas.addEventListener('click',function(e){ if(mode==='place') setP(e); });
    addEventListener('resize',resize);
    addEventListener('keydown',function(e){ if(e.key==='Escape'&&root.classList.contains('on')) close(); });
  }
  function open(i){
    if(!root) build();
    current=i; $$('.ar-chars button',root).forEach(function(x,j){x.setAttribute('aria-pressed',String(j===i));});
    lastFocus=document.activeElement; root.classList.add('on'); document.body.style.overflow='hidden';
    $$('video,audio').forEach(function(m){ if(m!==video) m.pause(); });
    resize(); $('.ar-start',root).focus();
  }
  function close(){
    running=false; if(stream){ stream.getTracks().forEach(function(t){t.stop();}); stream=null; } video.srcObject=null;
    root.classList.remove('on'); document.body.style.overflow=''; gate.hidden=false; hud.hidden=true; ui.hidden=true; $('.ar-shot',root).hidden=true;
    sm.init=false; hand=null; if(lastFocus&&lastFocus.focus) lastFocus.focus();
  }
  function resize(){ if(!canvas) return; dpr=Math.min(devicePixelRatio||1,2); W=canvas.clientWidth; H=canvas.clientHeight; if(!W) return;
    canvas.width=Math.round(W*dpr); canvas.height=Math.round(H*dpr); ctx.setTransform(dpr,0,0,dpr,0,0); }
  function secure(){ return location.protocol==='https:'||/^(localhost|127\.0\.0\.1)$/.test(location.hostname); }
  function start(){
    if(!secure()){ note.textContent='HTTPSのページで開いてください（file:// や http:// ではカメラを使えません）。'; note.classList.add('err'); return; }
    note.textContent='カメラを起動しています…';
    openCam().then(function(){
      gate.hidden=true; hud.hidden=false; ui.hidden=false; running=true; resize(); requestAnimationFrame(loop);
      status('','手の検出を準備中…'); return hands();
    }).then(function(){ status('ok','手のひらをカメラに向けてください'); })
    .catch(function(){
      if(!stream){ note.textContent='カメラを起動できませんでした。ブラウザの設定でカメラを許可してください。'; note.classList.add('err'); return; }
      mode='place'; $('.ar-mode',root).textContent='置く'; status('warn','手の検出を読み込めません'); toast('タップで置く／ピンチで大きさ');
    });
  }
  function openCam(){
    if(stream) stream.getTracks().forEach(function(t){t.stop();});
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
  function loop(t){
    if(!running) return; requestAnimationFrame(loop);
    if(video.readyState<2||!W) return;
    var vw=video.videoWidth,vh=video.videoHeight,sc=Math.max(W/vw,H/vh),dw=vw*sc,dh=vh*sc,ox=(W-dw)/2,oy=(H-dh)/2,mir=facing==='user';
    ctx.clearRect(0,0,W,H); ctx.save(); if(mir){ctx.translate(W,0);ctx.scale(-1,1);} ctx.drawImage(video,ox,oy,dw,dh); ctx.restore();
    if(mode==='palm'&&landmarker&&video.currentTime!==lastVT){ lastVT=video.currentTime;
      try{ var r=landmarker.detectForVideo(video,t); if(r.landmarks&&r.landmarks.length){ hand=r.landmarks[0]; lastHandAt=t; } }catch(e){} }
    var map=function(p){return {x:ox+(mir?1-p.x:p.x)*dw,y:oy+p.y*dh};}, tg=null;
    if(mode==='palm'){
      if(hand&&t-lastHandAt<600){
        var ps=[0,5,9,13,17].map(function(i){return map(hand[i]);});
        var cx=ps.reduce(function(a,p){return a+p.x;},0)/5, cy=ps.reduce(function(a,p){return a+p.y;},0)/5;
        var a=map(hand[5]),b=map(hand[17]),pw=Math.hypot(a.x-b.x,a.y-b.y),w0=map(hand[0]),m0=map(hand[9]);
        tg={x:cx,y:cy+pw*.1,s:pw*2.6*palmScale,rot:Math.atan2(m0.x-w0.x,-(m0.y-w0.y))*.35};
        status('ok','TRACKING ／ ピンチで大きさ');
      } else status('warn','手のひらをカメラに向けてください');
    } else { tg={x:place.x*W,y:place.y*H,s:place.s*Math.min(W,H)*1.6,rot:0}; status('ok','タップで移動 ／ ピンチで大きさ'); }
    if(tg){ if(!sm.init){sm.x=tg.x;sm.y=tg.y;sm.s=tg.s;sm.rot=tg.rot;sm.init=true;}
      var k=mode==='palm'?.3:.5; sm.x+=(tg.x-sm.x)*k; sm.y+=(tg.y-sm.y)*k; sm.s+=(tg.s-sm.s)*k; sm.rot+=(tg.rot-sm.rot)*k; draw(sm,t); }
  }
  function draw(p,t){
    var c=AR[current], img=images[current]; if(!img||!img.complete||!img.naturalWidth) return;
    var h=Math.max(40,p.s)*(c.scale||1), w=h*img.width/img.height, bob=reduce?0:Math.sin(t/620)*h*.018;
    ctx.save(); ctx.translate(p.x,p.y); ctx.rotate(p.rot);
    ctx.save(); ctx.scale(1,.3); var g=ctx.createRadialGradient(0,0,0,0,0,w*.62); g.addColorStop(0,'rgba(0,0,0,.5)'); g.addColorStop(1,'rgba(0,0,0,0)');
    ctx.fillStyle=g; ctx.beginPath(); ctx.arc(0,0,w*.62,0,7); ctx.fill(); ctx.restore();
    ctx.save(); ctx.globalAlpha=.3+(reduce?0:.16*Math.sin(t/500)); ctx.strokeStyle=c.tint; ctx.lineWidth=Math.max(1.2,h*.006);
    ctx.beginPath(); ctx.ellipse(0,0,w*.4,w*.13,0,0,7); ctx.stroke(); ctx.restore();
    ctx.shadowColor=c.tint; ctx.shadowBlur=h*.08; ctx.drawImage(img,-w/2,-h+bob,w,h); ctx.restore();
  }
  function shoot(){
    var o=document.createElement('canvas'); o.width=canvas.width; o.height=canvas.height;
    var g=o.getContext('2d'); g.drawImage(canvas,0,0); var k=o.width/900;
    g.font='600 '+Math.round(20*k)+'px ui-monospace,Menlo,monospace'; g.textAlign='right'; g.textBaseline='bottom';
    g.fillStyle='rgba(255,255,255,.85)'; g.shadowColor='rgba(0,0,0,.6)'; g.shadowBlur=8*k;
    g.fillText('IP PASSPORT / '+AR[current].en, o.width-28*k, o.height-28*k);
    o.toBlob(function(b){ if(!b) return toast('保存に失敗しました'); shotBlob=b; var sh=$('.ar-shot',root); $('img',sh).src=URL.createObjectURL(b); sh.hidden=false; },'image/jpeg',.94);
  }
  function saveShot(){
    if(!shotBlob) return; var name='ip-passport-'+AR[current].id+'-'+Date.now()+'.jpg';
    var f=new File([shotBlob],name,{type:'image/jpeg'});
    if(navigator.canShare&&navigator.canShare({files:[f]})){ navigator.share({files:[f]}).catch(function(e){ if(e.name!=='AbortError') dl(); }); return; }
    dl(); function dl(){ var a=document.createElement('a'); a.href=URL.createObjectURL(shotBlob); a.download=name; a.click(); toast('保存しました'); }
  }
  function status(c,tx){ if(hudText.textContent!==tx) hudText.textContent=tx; hud.className='ar-hud '+c; }
  var tt; function toast(m){ var el=$('.ar-toast',root); el.textContent=m; el.classList.add('on'); clearTimeout(tt); tt=setTimeout(function(){el.classList.remove('on');},1600); }
})();
