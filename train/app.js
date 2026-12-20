const $=s=>document.querySelector(s), icons={
train:'M5 17V6Q5 3 12 3T19 6V17Q19 19 16 19H8Q5 19 5 17ZM5 12H19M12 4V12M8 19L5 22M16 19L19 22M8 15.5H9M15 15.5H16',
search:'M17 17L22 22M19 10.5A8.5 8.5 0 1 1 2 10.5A8.5 8.5 0 1 1 19 10.5',
swap:'M7 20V4L3 8M17 4V20L21 16',house:'M3 10L12 3L21 10V21H15V14H9V21H3Z',
moon:'M21 14A9.5 9.5 0 1 1 10 3A8 8 0 0 0 21 14Z',
clock:'M22 12a10 10 0 1 1-20 0a10 10 0 1 1 20 0M12 6V12L16 15',
sleep:'M21 11A9 9 0 1 1 13 3M6 11Q8 13 10 11M14 11Q16 13 18 11M10 16H14M16 3H21L16 8H21',
heart:'M12 21L4 13C-3 5 7 0 12 6C17 0 27 5 20 13Z',
info:'M22 12a10 10 0 1 1-20 0a10 10 0 1 1 20 0M12 7V12M12 16V16.3',
arrow:'M4 12H20M14 6L20 12L14 18',out:'M14 3H21V10M21 3L10 14M10 5H4V20H19V14',
pin:'M6 21V4H18V21L12 17Z',close:'M6 6L18 18M6 18L18 6'}
function icon(k,n=22){return '<svg aria-hidden="true" width="'+n+'" height="'+n+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="'+icons[k]+'"/></svg>'}
document.querySelectorAll('[data-i]').forEach(e=>e.innerHTML=icon(e.dataset.i))
const fromEl=$('#from'),toEl=$('#to'),out=$('#output'),page=$('#page'),modal=$('#modal'),stations=[...graph.keys()],esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
let state={saved:[],recent:[],home:'',ride:null},timer
try{Object.assign(state,JSON.parse(localStorage.getItem('swrl-v1')||'{}'))}catch{}
function save(){try{localStorage.setItem('swrl-v1',JSON.stringify(state))}catch{toast('この端末では保存できません')}}
function toast(t){clearTimeout(timer);$('#notice').textContent=t;timer=setTimeout(()=>$('#notice').textContent='',2200)}
function theme(){document.body.classList.toggle('night',state.dark??matchMedia('(prefers-color-scheme:dark)').matches);$('#theme').innerHTML=icon('moon')}
theme();$('#theme').onclick=()=>{state.dark=!document.body.classList.contains('night');theme();save()}
const nav=['検索','乗車中','保存','運行情報'],items=['search','train','pin','info']
let tab=0,mode=0,list=[],a,b,when='',kind=1
const jst=()=>new Date(Date.now()+32400000).toISOString().slice(0,16)
function popup(title,html){modal.innerHTML='<div class="bar"><h3>'+title+'</h3><button aria-label="閉じる" class="circle" onclick="modal.close()">'+icon('close')+'</button></div>'+html;modal.showModal()}
function timeLabel(){$('#when').innerHTML=icon('clock',19)+(when?when.slice(5).replace('T',' ').replace('-','/')+(kind==1?' 発':' 着'):'今すぐ出発')+' ▾'}
timeLabel()
$('#when').onclick=()=>popup('ダイヤ検索の日時','<p class="note">日本時間で指定します。Yahoo!路線情報に引き継ぎます。端末内の目安は時間帯により変わりません。</p><input aria-label="日時" id="dt" type="datetime-local" value="'+(when||jst())+'"><select id="kind" aria-label="指定方法"><option value="1">出発</option><option value="4" '+(kind==4?'selected':'')+'>到着</option></select><div class="actions"><button class="primary" onclick="setTime(true)">決定</button><button class="soft" onclick="setTime(false)">今すぐ</button></div>')
function setTime(use){when=use?$('#dt').value:'';kind=when?+$('#kind').value:1;modal.close();timeLabel();if(out.innerHTML)render()}
function norm(s){let t=s.trim().normalize('NFKC').replace(/(.)駅$/,'$1').replace(/[ヶが]/g,'ケ');return ({いちかわ:'市川',しぶや:'渋谷',ろっぽんぎ:'六本木',もとやわた:'本八幡',ふなばし:'船橋',おおみや:'大宮',とうきょう:'東京',しんじゅく:'新宿',きんしちょう:'錦糸町',市ヶ谷:'市ケ谷',四谷:'四ツ谷',明治神宮前原宿:'明治神宮前'})[t]||t}
function suggest(e,box){
 let q=norm(e.value);box.innerHTML=''
 if(!q||graph.has(q))return
 stations.filter(s=>s.includes(q)).sort((x,y)=>x.indexOf(q)-y.indexOf(q)).slice(0,6).forEach(s=>{let btn=document.createElement('button');btn.type='button';btn.className='chip';btn.textContent=s;btn.onclick=()=>{e.value=s;box.innerHTML=''};box.append(btn)})
}
function reset(){out.innerHTML='';$('#suggest').innerHTML=''}
for(let e of [fromEl,toEl]){e.onfocus=()=>e.select();e.oninput=()=>{reset();suggest(e,$('#suggest'))}}
$('#swap').onclick=()=>{[fromEl.value,toEl.value]=[toEl.value,fromEl.value];reset()}
function house(go){popup('自宅の最寄り駅','<input aria-label="自宅の最寄り駅" maxlength="40" id="hs" placeholder="駅名" value="'+esc(state.home||'市川')+'"><div class="chips" id="hslist"></div><p class="note">このブラウザだけに保存します。帰宅時はフォームの出発駅から検索します。</p><button class="primary" onclick="setHouse('+go+')">保存'+(go?'して帰宅ルートを検索':'')+'</button>');$('#hs').oninput=()=>suggest($('#hs'),$('#hslist'))}
function setHouse(go){state.home=norm($('#hs').value);save();modal.close();quick();if(go&&state.home)goHome();else if(tab===2)show(2)}
function goHome(){when='';kind=1;timeLabel();if(!state.home)return house(true);if(norm(fromEl.value)===state.home)fromEl.value=toEl.value;toEl.value=state.home;run(1)}
$('#backhome').onclick=goHome
const examples=[['市川','渋谷'],['市川','六本木'],['本八幡','渋谷'],['船橋','東京'],['大宮','新宿']]
function pair([x,y]){return esc(x)+' '+icon('arrow',17)+' '+esc(y)}
function quick(){$('#quick').innerHTML='<div class="bar"><h2>よく使う区間</h2><button class="link" onclick="house(false)">'+icon('house',16)+(esc(state.home)||'自宅を設定')+'</button></div><div class="chips">'+[...state.saved,...state.recent,...examples].filter((v,i,l)=>l.findIndex(w=>same(v,w))===i).slice(0,5).map(v=>'<button class="chip" onclick="pick(this)" data-pair="'+esc(JSON.stringify(v))+'">'+pair(v)+'</button>').join('')+'</div><p class="note">「疲れた」は乗換の少なさと始発候補を優先。所要時間は待ち時間を除く概算です。</p><button class="soft" onclick="show(3)">'+icon('info',19)+'運行情報・混雑を確認</button><details class="note"><summary>対応駅と計算方法</summary>'+about+'</details>'}
const same=(x,y)=>x[0]===y[0]&&x[1]===y[1]
const about='<p class="note">首都圏の主要'+services.length+'系統・'+graph.size+'駅名に対応。独自の簡略路線図で駅間の目安と乗換余裕（7〜16分）を合算します。列車待ち・運休・実際のダイヤ・曜日・直通の有無は未反映。各停や快速の停車駅が変わる場合があります。始発候補は一部の列車のみで、空席や混雑は未確認です。駅名は漢字で入力してください。</p>'+services.map(s=>'<details><summary>'+s[0]+(s[4]?'・'+s[4]:'')+'</summary>'+s[2].replace(/\d+/g,'')+'</details>').join('')
function pick(el){[fromEl.value,toEl.value]=JSON.parse(el.dataset.pair);show(0);run(0)}
function link(url,label,cls='full'){return '<a class="'+cls+'" rel="noopener noreferrer" target="_blank" href="'+esc(url)+'">'+label+icon('out',16)+'</a>'}
function yahoo(via=[]){let params=new URLSearchParams({from:a,to:b,ticket:'ic',type:when?kind:1});if(when){let [y,m,d,hh,min]=when.split(/[-T:]/);for(let [k,v] of Object.entries({y,m,d,hh,m1:min[0],m2:min[1]}))params.set(k,v)}
 via.forEach(v=>params.append('via',v));return 'https://transit.yahoo.co.jp/search/result?'+params}
function run(m){document.activeElement.blur();
 if(!$('#form').reportValidity())return
 a=norm(fromEl.value);b=norm(toEl.value)
 if(!a||!b||a===b){reset();return toast('異なる出発駅と到着駅を入力してください')}
 fromEl.value=a;toEl.value=b;$('#suggest').innerHTML=''
 state.recent=[[a,b],...state.recent.filter(v=>!same(v,[a,b]))].slice(0,8);save();quick()
 list=graph.has(a)&&graph.has(b)?findRoutes(a,b):[];mode=m;render();out.scrollIntoView({block:'start'})
}
$('#form').onsubmit=e=>{e.preventDefault();run(0)}
$('#tired').onclick=()=>run(1)
function bookmark(){let old=state.saved.some(v=>same(v,[a,b]));state.saved=old?state.saved.filter(v=>!same(v,[a,b])):[[a,b],...state.saved];save();render();quick();toast(old?'保存を解除しました':'区間を保存しました')}
function score(r){let starts=r.legs.filter(l=>l.origin).reduce((n,l)=>n+Math.min(l.m,18),0)
 return r.time+[0,14,5,36][mode]*(r.legs.length-1)-[0,.8,1.7,0][mode]*starts}
function render(){
 let routes=[...list].sort((x,y)=>score(x)-score(y))
 out.innerHTML='<div class="bar"><h2 class="row">'+pair([a,b])+'</h2><button class="link" onclick="bookmark()">'+icon('pin',18)+(state.saved.some(v=>same(v,[a,b]))?'保存済み':'保存')+'</button></div>'+link(yahoo(),(when?when.slice(5).replace('T',' ')+(kind==1?'発':'着'):'今の')+' ダイヤ・運賃を確認','primary')+'<div class="bar"><small>Yahoo!路線情報で開きます</small>'+link('https://www.google.com/maps/dir/?api=1&travelmode=transit&origin='+encodeURIComponent(a+'駅')+'&destination='+encodeURIComponent(b+'駅'),'Google マップ','link')+'</div>'
 if(!routes.length){out.innerHTML+='<p class="card">端末内の比較対象外です。上のリンクで経路を検索できます。</p>';return}
 out.innerHTML+='<div class="chips">'+['時間順','疲れた','始発優先','乗換少'].map((v,i)=>'<button aria-pressed="'+(mode===i)+'" class="chip '+(mode===i?'active':'')+'" onclick="mode='+i+';render()">'+v+'</button>').join('')+'</div><p class="note">'+['所要時間の短い順。','乗換の少なさと始発区間の長さを優先。','乗る駅から始発を狙える区間を優先。','乗換が少ない候補を優先。'][mode]+'全て待ち時間を除く概算です。番線・始発列車・運行状況は出発前に確認してください。</p>'
 +routes.map((r,i)=>'<article class="card result"><div class="bar"><span class="tag">'+(i?'候補 '+(i+1):['時間順 1位','疲れた日に','始発優先 1位','乗換少 1位'][mode])+'</span><strong>'+(r.legs.length===1?'乗換なし':'乗換 '+(r.legs.length-1)+' 回')+'</strong></div><div style="margin:12px 0">約 <b class="big">'+r.time+'</b> 分　<small>'+(r.time>list[0].time?'最短候補より＋'+(r.time-list[0].time)+'分':'待ち時間を除く')+'</small></div>'+r.legs.map(l=>(l.walk?'<small>乗換の余裕 ＋'+l.walk+'分</small>':'')+'<div class="leg" style="--c:#'+l.color+'"><b>'+l.a+' → '+l.b+'</b>'+l.name+hint(l)+'<details><summary>'+l.path[0]+'方面 ・ '+l.path.length+'駅 ・ 約'+l.m+'分</summary><p>'+l.path.join(' → ')+'</p></details>'+(l.origin?'<span class="tag">'+l.a+'始発を狙える区間</span>':'')+'</div>').join('')+(mode&&!r.legs.some(l=>l.origin)?'<p class="note">この候補に登録済みの始発区間はありません。</p>':'')+'<button class="soft" onclick="ride('+list.indexOf(r)+')">'+icon('train')+'この経路で乗車ガイド</button>'+link(yahoo(r.legs.slice(1).map(l=>l.a)),'ダイヤを照合する','full')+'<small>外部検索で経由駅と列車をご確認ください。</small></article>').join('')
}
function ride(i){state.ride={legs:list[i].legs,idx:0,pos:0};save();show(1)}
function advance(n){let r=state.ride;if(n<0&&r.pos===0){r.idx--;r.pos=r.legs[r.idx].path.length}else if(n>0&&r.pos===r.legs[r.idx].path.length){r.idx++;r.pos=0}else r.pos+=n;save();show(1)}
function guide(){
 let r=state.ride;if(!r)return '<h2>乗車ガイド</h2><div class="card">検索結果から経路を選ぶと、残りの駅数や次の乗換を確認できます。<button class="soft" style="margin-top:15px" onclick="show(0)">経路を探す</button></div>'
 let {legs,idx,pos}=r,l=legs[idx],next=legs[idx+1],left=l.path.length-pos
 return '<div class="bar"><h2>乗車ガイド</h2><button class="link" onclick="state.ride=null;save();show(0)">終了</button></div><p class="note">手動で進めるガイドです。実際の停車駅は車内案内で確認してください。</p><div class="card"><div class="leg" style="--c:#'+l.color+'">'+l.name+hint(l)+'<h2>現在　'+[l.a,...l.path][pos]+'</h2></div><progress max="'+l.path.length+'" value="'+pos+'"></progress><p class="big"><b>'+(left?'あと '+left+' 駅':next?'乗り換え':'到着！')+'</b></p><h2>'+l.b+(next?'で '+next.name+' へ':'で降車')+'</h2><div class="actions"><button class="primary" '+(!left&&!next?'onclick="state.ride=null;save();show(0)"':'onclick="advance(1)"')+'>'+(left?'次は '+l.path[pos]:next?'乗り換えた':'ガイド終了')+'</button><button class="soft" '+(!idx&&!pos?'disabled':'')+' onclick="advance(-1)">ひとつ戻る</button></div></div><h2>現在駅を選択</h2><div class="chips">'+[l.a,...l.path].map((s,i)=>'<button class="chip '+(i===pos?'active':'')+'" onclick="state.ride.pos='+i+';save();show(1)">'+s+'</button>').join('')+'</div><h2>この先の経路</h2>'+legs.slice(idx).map(k=>'<p class="leg" style="--c:#'+k.color+'">'+k.name+'<b>'+k.a+' → '+k.b+'</b></p>').join('')
}
function show(n){
 tab=n;$('#home').classList.toggle('hide',!!n);page.classList.toggle('hide',!n)
 $('nav').innerHTML=nav.map((v,i)=>'<button class="'+(i===n?'on':'')+'" onclick="show('+i+')">'+icon(items[i])+v+'</button>').join('')
 if(n===1)page.innerHTML=guide()
 if(n===2)page.innerHTML='<h2>自宅の最寄り駅</h2><button class="soft" onclick="house(false)">'+icon('house')+(esc(state.home)||'未設定')+' ・ 変更</button>'+['saved','recent'].map((k,i)=>'<h2>'+(i?'検索履歴':'保存した区間')+'</h2><div class="card">'+(state[k].map((v,j)=>'<div class="item"><button class="full" data-pair="'+esc(JSON.stringify(v))+'" onclick="pick(this)">'+pair(v)+'</button><button aria-label="削除" onclick="removePair('+i+','+j+')">'+icon('close',17)+'</button></div>').join('')||'まだありません')+'</div>').join('')+'<p class="note">保存先はこのブラウザのみです。</p>'
 if(n===3)page.innerHTML='<h2>運行情報</h2><p class="note">最新の遅延・運休は各サイトで確認してください。スワレルには自動反映されません。</p><section class="card">'+link('https://traininfo.jreast.co.jp/train_info/kanto.aspx','JR東日本｜関東')+link('https://www.tokyometro.jp/','東京メトロ')+link('https://www.kotsu.metro.tokyo.jp/subway/','都営地下鉄')+link('https://transit.yahoo.co.jp/diainfo/area/4','Yahoo!路線情報｜関東')+'</section><h2>混雑を調べる</h2><section class="card">'+link('https://www.jreast.co.jp/train-konzatsu/','JR東日本の混雑案内')+link('https://www.tokyometro.jp/mobiledevice/smartphone/my/howto02.html','東京メトロの号車別混雑の見方')+'</section><h2>スワレルについて</h2><section class="card">'+about+'</section>'
 window.scrollTo(0,0)
}
function removePair(i,j){state[i?'recent':'saved'].splice(j,1);save();quick();show(2);if(out.innerHTML)render()}
quick();show(0)
if('serviceWorker'in navigator)navigator.serviceWorker.register('./sw.js').catch(()=>{})
function hint(l){
 let d=services[l.id][2].replace(/\d+/g,'').split(' '),forward=d.indexOf(l.path[0])>d.indexOf(l.a)
 let no=0,note=''
 if(['市川','錦糸町'].includes(l.a)&&l.id<2)no=(l.id===0?3:1)+(forward?0:1)
 if(l.id===2&&['錦糸町','渋谷'].includes(l.a))no=forward?1:2
 if(l.b==='錦糸町'){
 if(l.id===0)note='下りエスカレーターは1号車付近。半蔵門線へは南口から1番出入口へ。'
 if(l.id===1)note='階段は'+(forward?8:7)+'号車付近。半蔵門線へは南口から1番出入口へ。'
 if(l.id===2)note='進行方向右側のドアが開きます。階段は9号車付近。JRへは1番出口へ。'
 }
 return (no?'<div class="tag" style="margin:6px 0;width:fit-content">通常 '+no+' 番線から乗車</div>':'')+(note?'<p class="note">錦糸町で降車 ・ '+note+' '+link('https://wadattsu261.com/content/kinshicho-'+(l.id===2?'metrohanzomon':'soburapid-sobuslow')+'home-info/','乗車位置の資料','link')+'</p>':'')
}
