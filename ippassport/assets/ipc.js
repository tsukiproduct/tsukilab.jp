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
})();
