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
function timeLabel(){$('#when').innerHTML=icon('clock',19)+(when?when.slice(5).replace('T',' ').replace('-','/')+(kind==1?' 以降':' まで'):'現在 '+jst().slice(11))+' ▾'}
timeLabel()
$('#when').onclick=()=>popup('何時に乗る？','<p class="note">日本時間で出発・到着を指定。実際の列車はYahoo!路線情報で確認できます。</p><div class="chips"><button class="chip" onclick="plusMin(5)">5分後</button><button class="chip" onclick="plusMin(10)">10分後</button><button class="chip" onclick="plusMin(30)">30分後</button></div><p></p><input aria-label="日時" id="dt" type="datetime-local" value="'+(when||jst())+'"><select id="kind" aria-label="指定方法"><option value="1">出発</option><option value="4" '+(kind==4?'selected':'')+'>到着</option></select><div class="actions"><button class="primary" onclick="setTime(true)">決定</button><button class="soft" onclick="setTime(false)">今すぐ</button></div>')
function setTime(use){if(use&&!$('#dt').value)return $('#dt').focus();when=use?$('#dt').value:'';kind=when?+$('#kind').value:1;modal.close();timeLabel();if(out.innerHTML)render()}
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
function yahoo(via=[],from=a,to=b,at=when||jst(),type=when?kind:1){let params=new URLSearchParams({from,to,ticket:'ic',type});{let [y,m,d,hh,min]=at.split(/[-T:]/);for(let [k,v] of Object.entries({y,m,d,hh,m1:min[0],m2:min[1]}))params.set(k,v)}
 via.forEach(v=>params.append('via',v));return 'https://transit.yahoo.co.jp/search/result?'+params}
function run(m){document.activeElement.blur();
 if(!$('#form').reportValidity())return
 a=norm(fromEl.value);b=norm(toEl.value)
 if(!a||!b||a===b){reset();return toast('異なる出発駅と到着駅を入力してください')}
 fromEl.value=a;toEl.value=b;$('#suggest').innerHTML=''
 state.recent=[[a,b],...state.recent.filter(v=>!same(v,[a,b]))].slice(0,8);save();quick()
 list=graph.has(a)&&graph.has(b)?findRoutes(a,b):[];mode=m;render();out.scrollIntoView({block:'start'});return true
}
$('#form').onsubmit=e=>{e.preventDefault();run(0)}
$('#tired').onclick=()=>run(1)
function bookmark(){let old=state.saved.some(v=>same(v,[a,b]));state.saved=old?state.saved.filter(v=>!same(v,[a,b])):[[a,b],...state.saved];save();render();quick();toast(old?'保存を解除しました':'区間を保存しました')}
function score(r){let starts=r.legs.filter(l=>l.origin).reduce((n,l)=>n+Math.min(l.m,18),0)
 return r.time+[0,14,5,36][mode]*(r.legs.length-1)-[0,.8,1.7,0][mode]*starts}
function render(){
 let routes=[...list].sort((x,y)=>score(x)-score(y))
 out.innerHTML='<div class="bar"><h2 class="row">'+pair([a,b])+'</h2><button class="link" onclick="bookmark()">'+icon('pin',18)+(state.saved.some(v=>same(v,[a,b]))?'保存済み':'保存')+'</button></div>'+'<p class="note">'+(when?when.slice(5).replace('T',' ')+(kind==1?' 以降に出発':' までに到着'):'現在 <span id="nowstamp">'+jst().slice(11)+'</span> 以降に出発')+'</p>'+link(yahoo(),'何時何分発に乗る？','primary')+'<div class="bar"><small>Yahoo!路線情報の「発」を確認</small>'+link('https://www.google.com/maps/dir/?api=1&travelmode=transit&origin='+encodeURIComponent(a+'駅')+'&destination='+encodeURIComponent(b+'駅'),'Google マップ','link')+'</div>'
 if(!routes.length){out.innerHTML+='<p class="card">端末内の比較対象外です。上のリンクで経路を検索できます。</p>';return}
 out.innerHTML+='<div class="chips">'+['時間順','疲れた','始発優先','乗換少'].map((v,i)=>'<button aria-pressed="'+(mode===i)+'" class="chip '+(mode===i?'active':'')+'" onclick="mode='+i+';render()">'+v+'</button>').join('')+'</div><p class="note">'+['所要時間の短い順。','乗換の少なさと始発区間の長さを優先。','乗る駅から始発を狙える区間を優先。','乗換が少ない候補を優先。'][mode]+'全て待ち時間を除く概算です。番線・始発列車・運行状況は出発前に確認してください。</p>'
 +routes.map((r,i)=>'<article class="card result"><div class="bar"><span class="tag">'+(i?'候補 '+(i+1):['時間順 1位','疲れた日に','始発優先 1位','乗換少 1位'][mode])+'</span><strong>'+(r.legs.length===1?'乗換なし':'乗換 '+(r.legs.length-1)+' 回')+'</strong></div><div style="margin:12px 0">約 <b class="big">'+r.time+'</b> 分　<small>'+(r.time>list[0].time?'最短候補より＋'+(r.time-list[0].time)+'分':'待ち時間を除く')+'</small></div>'+timeBox(r)+r.legs.map(l=>(l.walk?'<small>乗換の余裕 ＋'+l.walk+'分</small>':'')+'<div class="leg" style="--c:#'+l.color+'"><b>'+l.a+' → '+l.b+'</b>'+l.name+hint(l)+'<details><summary>'+l.path[0]+'方面 ・ '+l.path.length+'駅 ・ 約'+l.m+'分</summary><p>'+l.path.join(' → ')+'</p></details>'+(l.origin?'<span class="tag">'+l.a+'始発を狙える区間</span>':'')+'</div>').join('')+(mode&&!r.legs.some(l=>l.origin)?'<p class="note">この候補に登録済みの始発区間はありません。</p>':'')+'<button class="soft" onclick="ride('+list.indexOf(r)+')">'+icon('train')+'この経路で乗車ガイド</button>'+'</article>').join('')
}
function ride(i){state.ride={legs:list[i].legs,idx:0,pos:0,at:when,type:kind};save();show(1)}
function advance(n){let r=state.ride;if(n<0&&r.pos===0){r.idx--;r.pos=r.legs[r.idx].path.length}else if(n>0&&r.pos===r.legs[r.idx].path.length){r.idx++;r.pos=0}else r.pos+=n;save();show(1)}
function guide(){
 let r=state.ride;if(!r)return '<h2>乗車ガイド</h2><div class="card">検索結果から経路を選ぶと、残りの駅数や次の乗換を確認できます。<button class="soft" style="margin-top:15px" onclick="show(0)">経路を探す</button></div>'
 let {legs,idx,pos}=r,l=legs[idx],next=legs[idx+1],left=l.path.length-pos
 return '<div class="bar"><h2>乗車ガイド</h2><button class="link" onclick="state.ride=null;save();show(0)">終了</button></div>'+departurePanel(r)+'<p class="note"><button class="soft" onclick="alarmForm(-1)">出発・降車アラーム</button>手動で進めるガイドです。実際の停車駅は車内案内で確認してください。</p><div class="card"><div class="leg" style="--c:#'+l.color+'">'+l.name+hint(l)+'<h2>現在　'+[l.a,...l.path][pos]+'</h2></div><progress max="'+l.path.length+'" value="'+pos+'"></progress><p class="big"><b>'+(left?'あと '+left+' 駅':next?'乗り換え':'到着！')+'</b></p><h2>'+l.b+(next?'で '+next.name+' へ':'で降車')+'</h2><div class="actions"><button class="primary" '+(!left&&!next?'onclick="state.ride=null;save();show(0)"':'onclick="advance(1)"')+'>'+(left?'次は '+l.path[pos]:next?'乗り換えた':'ガイド終了')+'</button><button class="soft" '+(!idx&&!pos?'disabled':'')+' onclick="advance(-1)">ひとつ戻る</button></div></div><h2>現在駅を選択</h2><div class="chips">'+[l.a,...l.path].map((s,i)=>'<button class="chip '+(i===pos?'active':'')+'" onclick="state.ride.pos='+i+';save();show(1)">'+s+'</button>').join('')+'</div><h2>この先の経路</h2>'+legs.slice(idx).map(k=>'<p class="leg" style="--c:#'+k.color+'">'+k.name+'<b>'+k.a+' → '+k.b+'</b></p>').join('')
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

const localDate=ms=>new Date(ms+32400000).toISOString().slice(0,16)
const epoch=s=>Date.parse(s+':00+09:00')
function plusMin(n){$('#dt').value=localDate(Date.now()+60000*n);$('#kind').value=1}
$('#nowride').onclick=()=>{when='';kind=1;timeLabel();if(run(0))window.open(yahoo(),'_blank','noopener,noreferrer')}
function trip(min){
 const ref=epoch(when||jst()),start=ref-(kind===4?min*60000:0)
 return [localDate(start),localDate(start+min*60000)]
}
function range(min){
 let [x,y]=trip(min)
 const cross=x.slice(0,10)!==y.slice(0,10);return (cross&&kind===4?'前日 ':'')+x.slice(11)+' → '+(cross&&kind!==4?'翌日 ':'')+y.slice(11)
}
function timeBox(r){
 const i=list.indexOf(r),via=r.legs.slice(1).map(l=>l.a)
 return '<div class="times"><small>発車時刻は未取得です</small>'+link(yahoo(via),'発車時刻を確認する','full')+'<small>Yahoo!路線情報で'+(via.length?via.join('・')+'経由と':'')+'路線名を確認してください。</small><button class="link wide" onclick="editDeparture('+i+')">確認した時刻を保存</button></div>'
}
let lastMinute=''
function refreshTimes(){
 const now=jst();if(now===lastMinute)return
 lastMinute=now
 if(tab===1&&state.ride&&!state.ride.at&&!state.ride.legs[state.ride.idx-1]?.arr){let l=state.ride.legs[state.ride.idx],el=document.querySelector("#page .times a");if(el)el.href=yahoo([],l.a,l.b,now,1)};if(when)return
 timeLabel()
 if($('#nowstamp'))$('#nowstamp').textContent=now.slice(11)
 document.querySelectorAll('[data-min]').forEach(el=>el.textContent=range(+el.dataset.min))
 document.querySelectorAll('#output a[href^="https://transit.yahoo.co.jp/search/result"]').forEach(el=>el.href=yahoo(new URL(el.href).searchParams.getAll('via')))
}
let alarmPair,defaults,ctx
function alarmForm(i){
 const rideMode=i===-1,route=list[i],l=rideMode?state.ride.legs[state.ride.idx]:null
 alarmPair=l?[l.a,l.b]:[norm(fromEl.value),norm(toEl.value)]
 let def=localDate(Date.now()+600000)
 defaults=l?[l.dep||def,l.arr||def]:route?trip(route.time):[when&&kind===1?when:def,when&&kind===4?when:def]
 let choice=rideMode&&!l.arr&&l.dep?0:rideMode||route||kind===4?1:0
 popup('アラーム','<p class="note">'+pairText(alarmPair)+'</p><select aria-label="お知らせの種類" id="action" onchange="changeTarget()"><option>出発</option><option>降車</option></select><label>予定時刻（日本時間）<input id="target" type="datetime-local" value="'+defaults[choice]+'"></label><label>お知らせ<select id="lead">'+[0,1,3,5,10,15,30].map(n=>'<option value="'+n+'" '+(n===3?'selected':'')+'>'+(n?n+'分前':'時刻ちょうど')+'</option>').join('')+'</select></label><p id="at" class="tag"></p><p id="alarmwarning" role="alert"></p><p class="note">'+(l?'保存していない時刻には仮の値が入ります。':'')+'時刻表や車内案内で予定時刻を確認して調整してください。遅延には連動しません。</p><button class="primary" onclick="arm()">画面内アラームを設定</button><p class="note">この画面を開いている間だけ動作します。音量や端末設定により音が出ない場合があります。</p><button class="soft" onclick="calendarFile()">通知付きカレンダー用ファイル</button><p class="note">画面を閉じる場合は、ダウンロードした予定をカレンダーに追加し、通知時刻を確認してください。</p>')
 $('#action').selectedIndex=choice;$('#target').oninput=$('#lead').onchange=previewAlarm;previewAlarm()
}
function pairText(p){return p.filter(Boolean).map(esc).join(' → ')}
function changeTarget(){if(defaults.includes($('#target').value))$('#target').value=defaults[$('#action').selectedIndex];previewAlarm()}
function previewAlarm(){
 let target=epoch($('#target').value),lead=+$('#lead').value,ms=target-lead*60000
 let valid=Number.isFinite(ms)&&ms>Date.now()
 $('#at').textContent=Number.isFinite(ms)?localDate(ms).slice(5).replace('T',' ').replace('-','/')+' にお知らせ':''
 $('#alarmwarning').textContent=valid?'':'通知が今より後になるように設定してください。'
 if(valid)return {ms,target,lead,action:$('#action').value,pair:alarmPair}
}
function arm(){
 let v=previewAlarm();if(!v)return
 try{ctx??=new AudioContext();ctx.resume().catch(()=>{})}catch{}
 state.alarms=state.alarms||[]
 state.alarms.push({...v,id:Date.now()});state.alarms.sort((x,y)=>x.ms-y.ms)
 save();modal.close();tick();window.scrollTo(0,0);toast('画面内アラームを設定しました')
}
function ring(){
 try{navigator.vibrate?.([200,120,200]);if(ctx?.state!=='running')return
 for(let n of [0,.32,.64]){let o=ctx.createOscillator(),g=ctx.createGain(),t=ctx.currentTime+n;o.frequency.value=880;g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(.17,t+.02);g.gain.linearRampToValueAtTime(0,t+.23);o.connect(g).connect(ctx.destination);o.start(t);o.stop(t+.24)}
 }catch{}
}
function removeAlarm(id){state.alarms=state.alarms.filter(v=>v.id!==id);save();tick()}
function manageAlarm(id){
 const v=state.alarms.find(x=>x.id===id);if(!v)return
 popup(v.action+'アラーム','<p>'+pairText(v.pair)+'</p><p class="note">'+localDate(v.ms).replace('T',' ')+' に画面内でお知らせ</p><button class="tired" onclick="removeAlarm('+id+');modal.close()">解除する</button>')
}
let nextRing=0,displayKey=''
function tick(){
 refreshTimes()
 const alarms=state.alarms||[],now=Date.now(),first=alarms[0],due=first&&first.ms<=now
 if(due&&now>=nextRing){
 if(now-first.ms<60000)ring()
 if(!nextRing){if(modal.open)modal.close();window.scrollTo(0,0)}
 nextRing=now+4000
 }
 if(!due)nextRing=0
 let key=alarms.map(v=>v.id+'-'+(v.ms<=now)).join(',')
 if(key!==displayKey){
 displayKey=key
 $('#alerts').innerHTML=alarms.map(v=>'<div class="alarmbar '+(v.ms<=now?'ring':'')+'"><button onclick="'+(v.ms<=now?'removeAlarm':'manageAlarm')+'('+v.id+')">'+icon('clock',18)+localDate(v.ms).slice(5).replace('T',' ').replace('-','/')+' '+esc(v.pair[v.action==='降車'?1:0])+' '+v.action+(v.lead?v.lead+'分前':'時刻')+(v.ms<=now?' ・ 停止':' ・ 設定中')+'</button></div>').join('')
 }
 if(due)$('#alerts').classList.add('urgent');else $('#alerts').classList.remove('urgent')
}
function calendarFile(){
 const v=previewAlarm();if(!v)return
 const stamp=n=>new Date(n).toISOString().replace(/[-:]/g,'').split('.')[0]+'Z'
 const label=('スワレル '+v.action+' '+v.pair.join(' → ')).replace(/[\\,;\r\n]/g,' ')
 let lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Tsukilab//Suwareru//JA','BEGIN:VEVENT','UID:'+Date.now()+'@tsukilab.jp','DTSTAMP:'+stamp(Date.now()),'DTSTART:'+stamp(v.target),'DTEND:'+stamp(v.target+60000),'SUMMARY:'+label,'BEGIN:VALARM','ACTION:DISPLAY','TRIGGER:'+(v.lead?'-PT'+v.lead+'M':'PT0S'),'DESCRIPTION:'+label,'END:VALARM','END:VEVENT','END:VCALENDAR','']
 const enc=new TextEncoder()
 const body=lines.map(s=>{let result='',bytes=0;for(let char of s){let n=enc.encode(char).length;if(bytes+n>75){result+='\r\n ';bytes=1}result+=char;bytes+=n}return result}).join('\r\n')
 const anchor=document.createElement('a');anchor.href=URL.createObjectURL(new Blob([body],{type:'text/calendar;charset=utf-8'}));anchor.download='suwareru.ics';document.body.append(anchor);anchor.click();anchor.remove();setTimeout(()=>URL.revokeObjectURL(anchor.href),60000)
}
tick();setInterval(tick,1000);document.addEventListener('visibilitychange',tick);window.addEventListener('pageshow',tick)

function departurePanel(r){
 const l=r.legs[r.idx],prev=r.legs[r.idx-1],n=r.legs[r.idx+1]
 const at=prev?.arr||r.at||jst(),type=prev?.arr?1:r.type||1
 const text=v=>esc(v.slice(5).replace('-','/').replace('T',' '))
 return '<section class="times"><small>'+l.a+' → '+l.b+' ・ '+l.name+'</small>'+(l.dep?'<h2 style="margin:5px 0">'+text(l.dep)+' 発</h2>'+(l.arr?'<b>'+text(l.arr)+' 着</b>':'')+'<p class="note">保存した時刻 ・ 遅延は反映されません</p>':'<h2 style="margin:5px 0">発車時刻は未登録です</h2>')+link(yahoo([],l.a,l.b,at,type),l.a+'発のダイヤを確認','full')+'<button class="primary" onclick="editDeparture(-1)">'+(l.dep?'保存した時刻を変更':'確認した時刻を保存')+'</button>'+(n?'<button class="full" onclick="editDeparture(-1,'+(r.idx+1)+')">次の '+n.a+'発　'+(n.dep?text(n.dep):'時刻を登録')+'</button>':'')+'</section>'
}

function editDeparture(i,idx=0){
 const r=i<0?state.ride:{legs:list[i].legs.map(l=>({...l})),idx:0,pos:0,at:when,type:kind}
 if(arguments.length===1&&i<0)idx=r.idx

 const l=r.legs[idx],prev=r.legs[idx-1]
 let date=(l.dep||prev?.arr||prev?.dep||r.at||jst()).slice(0,10)
 popup(l.a+'発の列車','<p class="note">'+l.name+' ・ '+l.b+'まで<br>時刻表で確認した時刻を入力してください。保存すると乗車ガイドがこの経路に切り替わります。</p><form id="depform"><label>乗車日（日本時間）<input type="date" id="day" required value="'+date+'"></label><label>'+l.a+' 発<input type="time" required id="leave" value="'+(l.dep?.slice(11)||'')+'"></label><label>'+l.b+' 着（任意）<input type="time" id="reach" value="'+(l.arr?.slice(11)||'')+'"></label><p id="err" role="alert"></p><button class="primary">乗車ガイドに保存</button></form>')
 $('#depform').onsubmit=e=>{
 e.preventDefault()
 let dep=$('#day').value+'T'+$('#leave').value,arr=$('#reach').value?$('#day').value+'T'+$('#reach').value:''
 if(arr&&arr<dep)arr=localDate(epoch(arr)+86400000)
 const next=r.legs[idx+1]
 if(arr&&(epoch(arr)-epoch(dep)>6*3600000||arr===dep))return $('#err').textContent='到着時刻を確認してください。'
 if(prev&&dep<(prev.arr||prev.dep||'')||next?.dep&&(arr||dep)>next.dep)return $('#err').textContent='前後の列車と時刻が重なっています。乗車日も確認してください。'
 Object.assign(l,{dep,arr});state.ride=r;save();modal.close();show(1)
 }
}
