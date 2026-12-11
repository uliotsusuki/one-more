/* One Love — Telegram Mini App. Логика интерфейса. */
'use strict';
(function(){
const VERSION='2.0.0';

/* ---------- Утилиты ---------- */
const $=(s,r=document)=>r.querySelector(s),$$=(s,r=document)=>[...r.querySelectorAll(s)];
const ic=(n,attr='')=>`<svg class="i" ${attr} aria-hidden="true"><use href="#i-${n}"/></svg>`;
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const store={
  get(k,d){try{const v=localStorage.getItem('ol:'+k);return v==null?d:JSON.parse(v)}catch(e){return d}},
  set(k,v){try{localStorage.setItem('ol:'+k,JSON.stringify(v))}catch(e){}},
  del(k){try{localStorage.removeItem('ol:'+k)}catch(e){}}};
/* Нормализация для поиска: без учёта регистра, «ё» = «е». Длина строки сохраняется — индексы совпадают с оригиналом. */
const NORM=s=>{let o='';for(const ch of String(s)){let c=ch.toLowerCase();if(c.length!==ch.length)c=ch;o+=(c==='ё'?'е':c)}return o};
const plural=(n,a,b,c)=>{n=Math.abs(n)%100;const n1=n%10;return n>10&&n<20?c:n1>1&&n1<5?b:n1===1?a:c};
const now=Date.now(),MIN=6e4,HOUR=36e5,DAY=864e5;
const pad=n=>String(n).padStart(2,'0');
const hm=t=>{const d=new Date(t);return pad(d.getHours())+':'+pad(d.getMinutes())};
const shortT=t=>{const d=new Date(t);if(d.toDateString()===new Date().toDateString())return hm(t);if(Date.now()-t<2*DAY)return'вчера';return d.toLocaleDateString('ru-RU',{day:'numeric',month:'short'})};
const dayLbl=t=>{const d=new Date(t);if(d.toDateString()===new Date().toDateString())return'Сегодня';if(d.toDateString()===new Date(Date.now()-DAY).toDateString())return'Вчера';return d.toLocaleDateString('ru-RU',{day:'numeric',month:'long'})};

/* ---------- Telegram ---------- */
const W=window.Telegram&&window.Telegram.WebApp;
const TG=W&&W.platform&&W.platform!=='unknown'?W:null;
const tgv=x=>!!(TG&&TG.isVersionAtLeast&&TG.isVersionAtLeast(x));
const MOBILE=TG?['ios','android','android_x'].includes(TG.platform):/Android|iPhone|iPad/i.test(navigator.userAgent);
const CAN_FS=!!(TG&&MOBILE&&tgv('8.0')&&TG.requestFullscreen);
const CAN_CLOUD=!!(TG&&tgv('6.9')&&TG.CloudStorage);
const CAN_HAPTIC=!!(TG&&tgv('6.1')&&TG.HapticFeedback)||('vibrate' in navigator);
const root=document.documentElement;

/* ---------- Настройки ---------- */
const DEF_S={theme:'system',glass:'mid',solid:false,font:'m',haptic:true,motion:false,fs:true,
  nOn:true,nMsg:true,nLike:true,nPreview:true,nSound:true,nVibe:true,botMsgs:false,city:1};
let S={...DEF_S,...store.get('settings',{})};

function cloudGet(key,timeout=700){
  return new Promise(res=>{if(!CAN_CLOUD)return res(null);let done=false;
    const t=setTimeout(()=>{done=true;res(null)},timeout);
    try{TG.CloudStorage.getItem(key,(err,val)=>{if(done)return;clearTimeout(t);res(!err&&val?val:null)})}catch(e){clearTimeout(t);res(null)}});
}
function cloudSet(key,val){if(!CAN_CLOUD)return;try{TG.CloudStorage.setItem(key,val,()=>{})}catch(e){}}
function cloudDel(keys){if(!CAN_CLOUD)return;try{TG.CloudStorage.removeItems(keys,()=>{})}catch(e){}}

function saveSettings(){store.set('settings',S);cloudSet('settings',JSON.stringify(S))}
const RM=()=>S.motion||matchMedia('(prefers-reduced-motion: reduce)').matches;
const sysDark=matchMedia('(prefers-color-scheme: dark)');
function effTheme(){if(S.theme!=='system')return S.theme;if(TG&&TG.colorScheme)return TG.colorScheme;return sysDark.matches?'dark':'light'}
let themingT;
function applySettings(anim){
  if(anim&&!RM()){root.classList.add('theming');clearTimeout(themingT);themingT=setTimeout(()=>root.classList.remove('theming'),280)}
  if(S.theme==='system'){TG&&TG.colorScheme?root.setAttribute('data-theme',TG.colorScheme):root.removeAttribute('data-theme')}
  else root.setAttribute('data-theme',S.theme);
  root.setAttribute('data-glass',S.glass);root.setAttribute('data-fs',S.font);
  root.toggleAttribute('data-solid',!!S.solid);
  S.motion?root.setAttribute('data-motion','reduce'):root.removeAttribute('data-motion');
  requestAnimationFrame(()=>{paintTG();segFix(false)});
}
function paintTG(){
  const bg=effTheme()==='dark'?'#000000':'#f2f2f7';
  $$('meta[name=theme-color]').forEach(m=>m.setAttribute('content',bg));
  if(!TG)return;
  try{if(tgv('6.1')){TG.setHeaderColor(bg);TG.setBackgroundColor(bg)}if(tgv('7.10'))TG.setBottomBarColor(bg)}catch(e){}
}
function haptic(kind='light'){if(!S.haptic)return;
  try{if(TG&&TG.HapticFeedback&&tgv('6.1'))TG.HapticFeedback.impactOccurred(kind);else if(navigator.vibrate)navigator.vibrate(kind==='heavy'?18:8)}catch(e){}}
function hapticSel(){if(!S.haptic)return;try{if(TG&&TG.HapticFeedback&&tgv('6.1'))TG.HapticFeedback.selectionChanged();else if(navigator.vibrate)navigator.vibrate(5)}catch(e){}}
function hapticNote(t='success'){try{if(TG&&TG.HapticFeedback&&tgv('6.1'))TG.HapticFeedback.notificationOccurred(t);else if(navigator.vibrate)navigator.vibrate([10,40,10])}catch(e){}}

/* ---------- Города России (только из cities.js) ---------- */
const CITIES=(window.RU_CITIES||[]).map(([id,name,nick,reg,clar,pop])=>({id,name,nick,reg,clar,pop,k:NORM(name),kn:NORM(nick),kr:NORM(reg)}));
const CMAP=new Map(CITIES.map(c=>[c.id,c]));
const cityName=id=>{const c=CMAP.get(+id);return c?c.name:'Не выбран'};
const cityFull=id=>{const c=CMAP.get(+id);return c?(c.clar||c.name):'Не выбран'};
if(!CMAP.has(+S.city))S.city=CITIES[0]?.id||1;

/* ---------- Демо-данные ---------- */
function seed(){const t0=now-2*DAY;return{liked:[],passed:[],history:[],blocked:[],
  likedMe:[[1,now-12*MIN],[25,now-40*MIN],[8,now-2*HOUR],[17,now-3*HOUR],[5,now-5*HOUR],[29,now-9*HOUR],[11,now-26*HOUR]],
  matches:{3:now-2*DAY-2*HOUR,2:now-4*HOUR},
  chats:{3:{unread:0,msgs:H3.map(([me,t],i)=>({id:i+1,me,t,at:t0+i*(26*HOUR/H3.length)}))},
         2:{unread:2,msgs:[{id:1,me:0,t:'Привет 🙂',at:now-3*HOUR},{id:2,me:0,t:'Как проходит воскресенье? Ёлки уже нарядил?',at:now-2.8*HOUR}]}}}}
let D=store.get('data',null)||seed();
const DEF_ME=()=>({name:'',age:'',job:'',bio:''});
let ME={...DEF_ME(),...store.get('me',{})};
const saveD=()=>store.set('data',D);
const fem=p=>p.g==='f';
const shortName=p=>(typeof SHORT!=='undefined'&&SHORT[p.id])||p.name.split(' ')[0];

/* ---------- Тост и уведомления ---------- */
let toastT;
function toast(m){const t=$('#toast');t.textContent=m;t.classList.add('on');clearTimeout(toastT);toastT=setTimeout(()=>t.classList.remove('on'),2300)}
let ac=null;
function unlockAudio(){if(ac)return;try{const C=window.AudioContext||window.webkitAudioContext;if(C)ac=new C()}catch(e){}}
function chime(){if(!ac)return;try{if(ac.state==='suspended')ac.resume();const t=ac.currentTime;
  [880,1320].forEach((f,i)=>{const o=ac.createOscillator(),g=ac.createGain();o.type='sine';o.frequency.value=f;
    g.gain.setValueAtTime(0,t+i*.09);g.gain.linearRampToValueAtTime(.12,t+i*.09+.02);g.gain.exponentialRampToValueAtTime(.001,t+i*.09+.35);
    o.connect(g).connect(ac.destination);o.start(t+i*.09);o.stop(t+i*.09+.4)})}catch(e){}}
let notifT,notifAct=null;
function notify(p,title,text,act){
  if(!S.nOn)return;
  const n=$('#notif');notifAct=act;
  n.innerHTML=`<img src="${p.ph[0]}" alt=""><span class="grow"><b>${esc(title)}</b><span>${esc(text)}</span></span>`;
  n.classList.add('on');clearTimeout(notifT);notifT=setTimeout(()=>n.classList.remove('on'),4000);
  if(S.nSound)chime();if(S.nVibe)hapticNote();
}
$('#notif').addEventListener('click',()=>{$('#notif').classList.remove('on');notifAct&&notifAct()});

/* ---------- Нажатие: лёгкий scale + haptic, без свечения и tap-highlight ---------- */
let pressed=null,pX=0,pY=0;
function unpress(){if(pressed){pressed.classList.remove('is-pressed');pressed=null}}
document.addEventListener('pointerdown',e=>{unlockAudio();const el=e.target.closest('.tap');if(!el||el.disabled)return;
  pressed=el;pX=e.clientX;pY=e.clientY;el.classList.add('is-pressed')},{passive:true});
document.addEventListener('pointermove',e=>{if(pressed&&Math.hypot(e.clientX-pX,e.clientY-pY)>10)unpress()},{passive:true});
['pointerup','pointercancel','dragstart'].forEach(t=>document.addEventListener(t,unpress,{passive:true}));
document.addEventListener('scroll',unpress,{passive:true,capture:true});
document.addEventListener('click',e=>{const el=e.target.closest('.tap');if(el&&!el.closest('.seg'))haptic('light')},true);
document.addEventListener('contextmenu',e=>{if(!e.target.closest('input,textarea'))e.preventDefault()});

/* ---------- Навигация ---------- */
const TABS=['feed','likes','chats','profile','settings'];
const nav=$('#nav'),ind=$('#ind');
let tab='feed';const overlays=[];
const RENDER={feed:()=>{},likes:renderLikes,chats:renderChats,profile:renderProfile,settings:renderSettings};
function go(v){
  if(!TABS.includes(v))return;
  const same=v===tab;tab=v;
  $$('.view:not(.overlay)').forEach(x=>x.classList.toggle('on',x.dataset.tab===v));
  $$('#nav button').forEach(b=>{const on=b.dataset.v===v;b.classList.toggle('on',on);on?b.setAttribute('aria-current','page'):b.removeAttribute('aria-current')});
  ind.style.setProperty('--i',TABS.indexOf(v));
  nav.classList.toggle('photo',v==='feed');
  setK(0,true);
  if(same){const sc=$('#v-'+v+' .scroller');sc&&sc.scrollTo({top:0,behavior:RM()?'auto':'smooth'})}
  else RENDER[v]();
  tgBack();
}
nav.addEventListener('click',e=>{const b=e.target.closest('button[data-v]');if(b)go(b.dataset.v)});

function openOverlay(id){const el=$('#v-'+id);if(!overlays.includes(id))overlays.push(id);el.classList.add('on');document.body.classList.add('ov');tgBack()}
function closeOverlay(){const id=overlays.pop();if(!id)return;$('#v-'+id).classList.remove('on');
  if(id==='chat'){closeSearch(true);cur=null;$('#msgIn').blur();RENDER[tab]()}
  if(id==='city'){$('#cityIn').blur()}
  if(!overlays.length)document.body.classList.remove('ov');tgBack();guardClose()}
$$('[data-back]').forEach(b=>b.addEventListener('click',()=>backAction()));

/* ---------- Навбар сжимается при скролле вниз и плавно возвращается при скролле вверх ---------- */
let K=0,settleT;
function setK(k,settle){K=clamp(k,0,1);nav.classList.toggle('settle',!!settle);nav.style.setProperty('--k',K.toFixed(3))}
function watchScroll(sc){let last=sc.scrollTop;
  sc.addEventListener('scroll',()=>{const st=sc.scrollTop,dy=st-last;last=st;
    const v=sc.closest('.view');v&&v.classList.toggle('scrolled',st>36);
    if(st<=4)setK(0,true);
    else{setK(K+dy/(sc.id==='feed'?160:70),false)}
    clearTimeout(settleT);settleT=setTimeout(()=>setK(K>.45?1:0,true),130);
  },{passive:true})}
$$('.view:not(.overlay) .scroller').forEach(watchScroll);
nav.addEventListener('pointerdown',()=>{if(K>0)setK(0,true)});

/* ---------- Сегменты: стеклянная «капля» под выбранным ---------- */
function segFix(anim=true){$$('.seg').forEach(g=>{let th=g.querySelector(':scope>.thumb');const on=g.querySelector(':scope>button.on');
  if(!th){th=document.createElement('span');th.className='thumb glass flat';g.prepend(th)}
  if(!on||!g.offsetWidth){th.style.opacity=0;return}
  if(!anim)th.style.transition='none';
  th.style.opacity=1;th.style.width=on.offsetWidth+'px';th.style.transform=`translateX(${on.offsetLeft}px)`;
  if(!anim){th.offsetWidth;th.style.transition=''}})}
addEventListener('resize',()=>segFix(false));

/* ---------- Шторка (модалка) ---------- */
const sheet=$('#sheet'),scrim=$('#scrim');let sheetClose=null;
function openSheet(title,body,foot='',onClose){
  sheet.innerHTML=`<div class="grab"></div><div class="sh-h"><button class="ibtn glass tap" data-x aria-label="Закрыть">${ic('x')}</button><b>${esc(title)}</b></div>
    <div class="sh-b">${body}</div>${foot?`<div class="sh-f">${foot}</div>`:''}`;
  sheetClose=onClose||null;sheet.classList.add('on');scrim.classList.add('on');
  sheet.querySelector('[data-x]').onclick=closeSheet;tgBack();segFix(false);
}
function closeSheet(){if(!sheet.classList.contains('on'))return;sheet.classList.remove('on');scrim.classList.remove('on');sheet.style.transform='';
  const f=sheetClose;sheetClose=null;f&&f();tgBack()}
scrim.addEventListener('click',closeSheet);
(function sheetDrag(){let y0=null,dy=0;
  sheet.addEventListener('pointerdown',e=>{if(!e.target.closest('.grab,.sh-h')||e.target.closest('button'))return;y0=e.clientY;dy=0;sheet.classList.add('drag');sheet.setPointerCapture(e.pointerId)});
  sheet.addEventListener('pointermove',e=>{if(y0==null)return;dy=Math.max(0,e.clientY-y0);sheet.style.transform=`translateY(${dy}px)`});
  const end=()=>{if(y0==null)return;y0=null;sheet.classList.remove('drag');sheet.style.transform='';if(dy>90)closeSheet()};
  sheet.addEventListener('pointerup',end);sheet.addEventListener('pointercancel',end)})();
function confirmSheet(title,text,okLabel,onOk){
  openSheet(title,`<p class="muted" style="margin:4px 4px 6px;line-height:1.4">${text}</p>`,
    `<button class="btn glass tap" data-c>Отмена</button><button class="btn glass tap red" data-ok>${esc(okLabel)}</button>`);
  sheet.querySelector('[data-c]').onclick=closeSheet;
  sheet.querySelector('[data-ok]').onclick=()=>{closeSheet();hapticNote('warning');onOk()};
}

/* ---------- Telegram: BackButton, безопасные зоны, полный экран ---------- */
const isOpen=()=>sheet.classList.contains('on')||overlays.length>0;
function tgBack(){if(!TG||!TG.BackButton||!tgv('6.1'))return;isOpen()?TG.BackButton.show():TG.BackButton.hide()}
function backAction(){
  if(sheet.classList.contains('on'))return closeSheet();
  if(overlays[overlays.length-1]==='chat'&&$('#v-chat').classList.contains('searching'))return closeSearch();
  if(overlays.length)return closeOverlay();
}
function guardClose(){if(!TG||!tgv('6.2'))return;try{($('#msgIn').value.trim()&&cur)?TG.enableClosingConfirmation():TG.disableClosingConfirmation()}catch(e){}}
function applyInsets(){if(!TG)return;const s=TG.safeAreaInset||{},c=TG.contentSafeAreaInset||{};
  ['top','bottom','left','right'].forEach(k=>{
    if(s[k]!=null)root.style.setProperty('--tg-safe-area-inset-'+k,s[k]+'px');
    if(c[k]!=null)root.style.setProperty('--tg-content-safe-area-inset-'+k,c[k]+'px')});
  root.classList.toggle('tg-fs',!!TG.isFullscreen);
}
function setFullscreen(on){if(!CAN_FS)return;try{on?(!TG.isFullscreen&&TG.requestFullscreen()):(TG.isFullscreen&&TG.exitFullscreen())}catch(e){}}
function initTG(){
  if(!TG)return;
  if(tgv('6.1')&&TG.BackButton){root.classList.add('tgb');TG.BackButton.onClick(backAction)}
  applyInsets();
  ['safeAreaChanged','contentSafeAreaChanged','fullscreenChanged','viewportChanged'].forEach(ev=>{try{TG.onEvent(ev,applyInsets)}catch(e){}});
  try{TG.onEvent('fullscreenFailed',()=>{})}catch(e){}
  try{TG.onEvent('themeChanged',()=>{if(S.theme==='system')applySettings(true)})}catch(e){}
  try{TG.onEvent('viewportChanged',()=>{if(!TG.isExpanded)TG.expand()})}catch(e){}
  if(!S.fs&&TG.isFullscreen)setFullscreen(false);
}
sysDark.addEventListener('change',()=>{if(S.theme==='system'&&!(TG&&TG.colorScheme))applySettings(true)});

/* Клавиатура: прячем навбар, поле ввода остаётся над клавиатурой */
(function kb(){const vv=window.visualViewport;let base=innerHeight;
  const chk=()=>{const h=vv?vv.height:innerHeight;if(h>base)base=h;const a=document.activeElement;
    document.body.classList.toggle('kb',!!(a&&a.matches('input,textarea'))&&(base-h>140||MOBILE))};
  vv&&vv.addEventListener('resize',chk);document.addEventListener('focusin',chk);document.addEventListener('focusout',()=>setTimeout(chk,60))})();

/* =========================================================
   ЛЕНТА
   ========================================================= */
const feed=$('#feed');
const candidates=()=>P.filter(p=>!D.liked.includes(p.id)&&!D.passed.includes(p.id)&&!D.blocked.includes(p.id)&&!D.matches[p.id]);
function card(p){return`<section class="card" data-id="${p.id}" aria-label="${esc(p.name)}, ${p.age}">
  <div class="ph">${p.ph.map((s,i)=>`<img src="${s}" alt="" ${i?'loading="lazy"':''} class="${i?'':'on'}">`).join('')}</div>
  <div class="shade"></div>
  <div class="bars">${p.ph.map((_,i)=>`<i class="${i?'':'on'}"></i>`).join('')}</div>
  <div class="info"><h2>${esc(p.name)}, ${p.age}${p.on?'<i class="dot" title="В сети"></i>':''}</h2>
    <div class="meta">${ic('map-pin')}<span>${esc(cityName(p.city))}${p.city===+S.city?` · ${p.km} км от вас`:''}</span></div>
    <p class="bio">${esc(p.bio)}</p>
    <div class="chips">${p.tags.map(t=>`<span class="chip glass photo">${esc(t)}</span>`).join('')}</div></div>
  <div class="acts">
    <button class="act glass photo tap" data-a="pass" aria-label="Пропустить">${ic('x')}</button>
    <button class="act glass photo tap like" data-a="like" aria-label="Нравится">${ic('heart')}</button>
  </div></section>`}
function renderFeed(){const L=candidates().sort((a,b)=>(b.city===+S.city)-(a.city===+S.city));
  feed.innerHTML=L.map(card).join('')+`<div class="empty"><div><div class="big glass">${ic('heart')}</div><h2>${L.length?'Это все анкеты':'Анкеты закончились'}</h2>
    <p>Загляните позже — новые люди появляются каждый день.</p><button class="btn glass tap" id="feedReset">${ic('rotate-ccw')}Показать пропущенные</button></div></div>`;
  $('#rewind').style.opacity=D.history.length?1:.5}
feed.addEventListener('click',e=>{
  if(e.target.closest('#feedReset')){D.passed=[];D.history=[];saveD();renderFeed();feed.scrollTop=0;return}
  const c=e.target.closest('.card');if(!c)return;const p=byId(c.dataset.id);
  const a=e.target.closest('[data-a]');
  if(a){a.dataset.a==='like'?like(p,c,a):pass(p,c);return}
  const ph=e.target.closest('.ph');if(!ph)return;
  const r=c.getBoundingClientRect(),imgs=$$('img',ph);let i=imgs.findIndex(x=>x.classList.contains('on'));
  i=clamp(i+(e.clientX-r.left<r.width/2?-1:1),0,imgs.length-1);hapticSel();
  imgs.forEach((x,j)=>x.classList.toggle('on',j===i));$$('.bars i',c).forEach((x,j)=>x.classList.toggle('on',j===i));
});
let lastTap=0;
feed.addEventListener('pointerup',e=>{const c=e.target.closest('.card');if(!c||e.target.closest('button'))return;
  const t=Date.now();if(t-lastTap<300){const p=byId(c.dataset.id);like(p,c,null,e)}lastTap=t});
function removeCard(c,cls){c.classList.add(cls);setTimeout(()=>{c.remove();$('#rewind').style.opacity=D.history.length?1:.5;badges()},RM()?0:360)}
function like(p,c,btn,ev){if(!p||c._busy)return;c._busy=1;haptic('medium');
  if(btn)btn.classList.add('done');
  if(ev&&!RM()){const r=c.getBoundingClientRect(),b=document.createElement('div');b.className='burst';b.innerHTML=`<svg viewBox="0 0 24 24"><use href="#i-heart"/></svg>`;
    b.style.left=(ev.clientX-r.left)+'px';b.style.top=(ev.clientY-r.top)+'px';c.appendChild(b)}
  D.liked.push(p.id);
  const mutual=D.likedMe.some(([id])=>id===p.id);
  if(mutual)makeMatch(p);
  saveD();setTimeout(()=>removeCard(c,'liked'),ev?520:160)}
function pass(p,c){if(c._busy)return;c._busy=1;D.passed.push(p.id);D.history.push(p.id);if(D.history.length>30)D.history.shift();saveD();removeCard(c,'out')}
$('#rewind').addEventListener('click',()=>{const id=D.history.pop();if(!id){toast('Пока нечего возвращать');return}
  D.passed=D.passed.filter(x=>x!==id);saveD();renderFeed();feed.scrollTop=0;toast('Анкета возвращена')});
function makeMatch(p){D.matches[p.id]=Date.now();D.likedMe=D.likedMe.filter(([id])=>id!==p.id);
  D.chats[p.id]=D.chats[p.id]||{unread:0,msgs:[]};saveD();badges();hapticNote('success');
  openSheet('Это взаимно!',`<div class="about-hd"><img src="${p.ph[0]}" alt="" style="width:110px;height:110px;border-radius:50%;object-fit:cover;box-shadow:0 0 0 3px var(--acc)">
    <h2 style="margin-top:12px">Вы и ${esc(shortName(p))}</h2><p>понравились друг другу</p></div>`,
    `<button class="btn glass tap" data-c>Позже</button><button class="btn pri tap" data-w>${ic('message-circle')}Написать</button>`);
  sheet.querySelector('[data-c]').onclick=closeSheet;sheet.querySelector('[data-w]').onclick=()=>{closeSheet();openChat(p.id)}}

/* =========================================================
   СИМПАТИИ
   ========================================================= */
function badges(){const nl=D.likedMe.filter(([id])=>!D.blocked.includes(id)).length;
  const nc=Object.entries(D.chats).reduce((s,[id,c])=>s+(D.blocked.includes(+id)?0:c.unread||0),0);
  const a=$('#nbLikes'),b=$('#nbChats');a.hidden=!nl;a.textContent=nl;b.hidden=!nc;b.textContent=nc}
function renderLikes(){const box=$('#likesBox');
  const M=Object.keys(D.matches).map(byId).filter(p=>p&&!D.blocked.includes(p.id));
  const L=D.likedMe.map(([id,at])=>({p:byId(id),at})).filter(x=>x.p&&!D.blocked.includes(x.p.id));
  let h='<h1>Симпатии</h1>';
  if(M.length)h+=`<h3>Пары</h3><div class="pairs">${M.map(p=>`<button class="pair tap" data-chat="${p.id}"><img src="${p.ph[0]}" alt=""><span>${esc(shortName(p))}</span></button>`).join('')}</div>`;
  h+=`<h3>Вас лайкнули${L.length?' · '+L.length:''}</h3>`;
  h+=L.length?`<div class="grid">${L.map(({p})=>`<button class="lc tap" data-p="${p.id}"><img src="${p.ph[0]}" alt="" loading="lazy">
      <span class="cap glass photo"><b>${esc(shortName(p))}, ${p.age}</b><small>${esc(cityName(p.city))}</small></span></button>`).join('')}</div>`
    :`<div class="empty" style="height:auto;padding:40px 20px"><div><div class="big glass">${ic('heart')}</div><h2>Пока пусто</h2><p>Когда кто-то поставит вам лайк, он появится здесь.</p></div></div>`;
  box.innerHTML=h}
$('#likesBox').addEventListener('click',e=>{const c=e.target.closest('[data-chat]');if(c)return openChat(+c.dataset.chat);
  const b=e.target.closest('[data-p]');if(b)profileSheet(byId(b.dataset.p))});
function profileSheet(p){
  openSheet(p.name,`<div class="hero" style="aspect-ratio:4/3.6"><img src="${p.ph[0]}" alt=""><div class="cap glass photo"><h2>${esc(p.name)}, ${p.age}</h2><p>${ic('map-pin')}${esc(cityName(p.city))} · ${esc(p.job)}</p></div></div>
    <p style="margin:14px 4px 10px;line-height:1.4">${esc(p.bio)}</p><div class="chips">${p.tags.map(t=>`<span class="chip glass">${esc(t)}</span>`).join('')}</div>`,
    `<button class="btn glass tap" data-n>${ic('x')}Скрыть</button><button class="btn pri tap" data-y>${ic('heart')}Взаимно</button>`);
  sheet.querySelector('[data-n]').onclick=()=>{D.likedMe=D.likedMe.filter(([id])=>id!==p.id);D.passed.push(p.id);saveD();closeSheet();badges();renderLikes()};
  sheet.querySelector('[data-y]').onclick=()=>{D.liked.push(p.id);closeSheet();setTimeout(()=>{makeMatch(p);renderLikes();renderFeed()},RM()?0:300)};
}

/* =========================================================
   ЧАТЫ
   ========================================================= */
function lastMsg(id){const c=D.chats[id];return c&&c.msgs[c.msgs.length-1]}
function renderChats(){const box=$('#chatsBox');
  const ids=Object.keys(D.chats).map(Number).filter(id=>byId(id)&&!D.blocked.includes(id))
    .sort((a,b)=>((lastMsg(b)||{}).at||D.matches[b]||0)-((lastMsg(a)||{}).at||D.matches[a]||0));
  box.innerHTML='<h1>Чаты</h1>'+(ids.length?`<div class="group glass strong">${ids.map(id=>{const p=byId(id),c=D.chats[id],m=lastMsg(id);
    return`<button class="ci tap" data-chat="${id}"><img class="av" src="${p.ph[0]}" alt=""><span class="grow">
      <span class="t1"><span>${esc(p.name)}</span><time>${m?shortT(m.at):''}</time></span>
      <span class="t2"><span>${m?(m.me?'Вы: ':'')+esc(m.t):'Новая пара — напишите первым'}</span>${c.unread?`<i class="ub">${c.unread}</i>`:''}</span></span></button>`}).join('')}</div>`
    :`<div class="empty" style="height:auto;padding:60px 20px"><div><div class="big glass">${ic('message-circle')}</div><h2>Нет чатов</h2><p>Поставьте взаимный лайк, чтобы начать общение.</p></div></div>`)}
$('#chatsBox').addEventListener('click',e=>{const c=e.target.closest('[data-chat]');if(c)openChat(+c.dataset.chat)});

/* ---------- Диалог ---------- */
let cur=null,typing=null;
const msgs=$('#msgs'),msgIn=$('#msgIn'),sendBtn=$('#sendBtn');
function chatOpen(id){return cur===id&&overlays.includes('chat')}
function openChat(id){const p=byId(id);if(!p)return;cur=id;
  const c=D.chats[id]=D.chats[id]||{unread:0,msgs:[]};c.unread=0;saveD();badges();
  $('#chatWho').innerHTML=`<img src="${p.ph[0]}" alt=""><span><b>${esc(p.name)}</b><small>${p.on?'в сети':(fem(p)?'была':'был')+' недавно'}</small></span>`;
  msgIn.value=store.get('draft:'+id,'');autosize();syncSend();
  closeSearch(true);renderMsgs();openOverlay('chat');
  requestAnimationFrame(()=>msgs.scrollTop=msgs.scrollHeight)}
$('#chatWho').addEventListener('click',()=>{const p=byId(cur);p&&openSheet(p.name,`<div class="hero" style="aspect-ratio:4/3.6"><img src="${p.ph[0]}" alt=""><div class="cap glass photo"><h2>${esc(p.name)}, ${p.age}</h2><p>${ic('map-pin')}${esc(cityName(p.city))} · ${esc(p.job)}</p></div></div><p style="margin:14px 4px 4px;line-height:1.4">${esc(p.bio)}</p>`)});

/* ---------- Поиск по сообщениям ---------- */
const SR={q:'',n:0,i:-1};
function hlText(t){if(!SR.q)return esc(t);const n=NORM(t),L=SR.q.length;let out='',pos=0,ix;
  while((ix=n.indexOf(SR.q,pos))>-1){out+=esc(t.slice(pos,ix))+`<mark class="hl" data-h="${SR.n++}">${esc(t.slice(ix,ix+L))}</mark>`;pos=ix+L}
  return out+esc(t.slice(pos))}
function renderMsgs(){const p=byId(cur),c=D.chats[cur];if(!p||!c)return;let h='',lastDay='';SR.n=0;
  if(!c.msgs.length)h=`<div class="empty" style="height:auto;margin:auto"><div><img class="av" src="${p.ph[0]}" alt="" style="width:88px;height:88px;margin:0 auto 10px"><h2>${esc(shortName(p))}</h2><p>Вы понравились друг другу. Напишите первым!</p>
    <div class="chips" style="justify-content:center">${['Привет! 👋','Как проходит день?','Чем любишь заниматься?'].map(t=>`<button class="chip glass tap" data-q="${esc(t)}">${esc(t)}</button>`).join('')}</div></div></div>`;
  c.msgs.forEach(m=>{const dl=dayLbl(m.at);if(dl!==lastDay){h+=`<div class="day glass">${dl}</div>`;lastDay=dl}
    h+=`<div class="m ${m.me?'out':'in'}${m._new?' new':''}" data-mid="${m.id}"><span class="tx">${hlText(m.t)}</span><span class="tm">${hm(m.at)}</span></div>`;delete m._new});
  if(typing===cur)h+='<div class="typing" aria-label="печатает"><i></i><i></i><i></i></div>';
  msgs.innerHTML=h;
  if(SR.q){if(SR.i<0||SR.i>=SR.n)SR.i=SR.n-1;markCur(false)}
  updCount()}
function updCount(){const t=$('#sCount');
  if(!SR.q)t.textContent='Введите текст для поиска';
  else if(!SR.n)t.textContent='Ничего не найдено';
  else t.textContent=`${SR.i+1} из ${SR.n}`;
  $('#noRes').hidden=!(SR.q&&!SR.n);
  $('#sUp').disabled=!SR.n||SR.i<=0;$('#sDn').disabled=!SR.n||SR.i>=SR.n-1}
function markCur(smooth){$$('mark.hl.cur',msgs).forEach(m=>m.classList.remove('cur'));
  const m=msgs.querySelector(`mark.hl[data-h="${SR.i}"]`);if(!m)return;m.classList.add('cur');
  const r=m.getBoundingClientRect(),br=msgs.getBoundingClientRect();
  const top=msgs.scrollTop+(r.top-br.top)-msgs.clientHeight/2+r.height/2;
  msgs.scrollTo({top,behavior:smooth&&!RM()?'smooth':'auto'})}
function goHit(i){if(!SR.n)return;const ni=clamp(i,0,SR.n-1);if(ni===SR.i)return;SR.i=ni;hapticSel();markCur(true);updCount()}
function runSearch(){const raw=$('#csIn').value;$('#csClr').hidden=!raw;
  SR.q=NORM(raw.trim());SR.i=-1;renderMsgs();if(!SR.q)msgs.scrollTop=msgs.scrollHeight}
function openSearch(){const v=$('#v-chat');v.classList.add('searching');$('#csIn').value='';$('#csClr').hidden=true;SR.q='';SR.i=-1;updCount();
  setTimeout(()=>$('#csIn').focus(),40);tgBack()}
function closeSearch(silent){const v=$('#v-chat');const was=v.classList.contains('searching');v.classList.remove('searching');
  const had=!!SR.q;SR.q='';SR.n=0;SR.i=-1;$('#csIn').value='';$('#noRes').hidden=true;
  if(!silent&&had){renderMsgs();msgs.scrollTop=msgs.scrollHeight}if(was)$('#csIn').blur();tgBack()}
$('#chatSearch').addEventListener('click',openSearch);
$('#csClose').addEventListener('click',()=>closeSearch());
$('#csIn').addEventListener('input',runSearch);
$('#csIn').addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();SR.i>0?goHit(SR.i-1):$('#csIn').blur()}});
$('#csClr').addEventListener('click',()=>{$('#csIn').value='';runSearch();$('#csIn').focus()});
$('#sUp').addEventListener('click',()=>goHit(SR.i-1));
$('#sDn').addEventListener('click',()=>goHit(SR.i+1));

/* ---------- Отправка ---------- */
function autosize(){msgIn.style.height='auto';msgIn.style.height=Math.min(msgIn.scrollHeight,130)+'px'}
function syncSend(){const has=!!msgIn.value.trim();sendBtn.classList.toggle('go',has);sendBtn.setAttribute('aria-label',has?'Отправить':'Голосовое сообщение')}
msgIn.addEventListener('input',()=>{autosize();syncSend();if(cur)store.set('draft:'+cur,msgIn.value);guardClose()});
msgIn.addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.shiftKey&&!MOBILE){e.preventDefault();send()}});
msgIn.addEventListener('focus',()=>setTimeout(()=>msgs.scrollTop=msgs.scrollHeight,250));
$('#composer').addEventListener('submit',e=>{e.preventDefault();send()});
sendBtn.addEventListener('pointerdown',e=>{if(document.activeElement===msgIn)e.preventDefault()}); // клавиатура не закрывается
msgs.addEventListener('click',e=>{const q=e.target.closest('[data-q]');if(q){msgIn.value=q.dataset.q;autosize();syncSend();send()}});
function send(){const t=msgIn.value.trim();if(!t){toast('Голосовые сообщения появятся позже');return}
  const c=D.chats[cur],id=cur;c.msgs.push({id:(c.msgs.at(-1)?.id||0)+1,me:1,t,at:Date.now(),_new:1});
  msgIn.value='';store.del('draft:'+id);autosize();syncSend();saveD();renderMsgs();msgs.scrollTop=msgs.scrollHeight;guardClose();
  demoReply(id)}
const REPLIES=['Ахаха, точно 😄','Звучит здорово!','А ты чем сегодня занимаешься?','Расскажи подробнее 🙂','Согласна!','Ой, как интересно','Давай! Когда тебе удобно?','Ёлки, я тоже так думаю 🎄','Мне нравится твой вайб'];
function demoReply(id){if(D.blocked.includes(id))return;setTimeout(()=>{typing=id;if(chatOpen(id)){renderMsgs();msgs.scrollTop=msgs.scrollHeight}
  setTimeout(()=>{typing=null;const c=D.chats[id];if(!c)return;const t=REPLIES[Math.floor(Math.random()*REPLIES.length)];
    c.msgs.push({id:(c.msgs.at(-1)?.id||0)+1,me:0,t,at:Date.now(),_new:1});
    if(chatOpen(id)){renderMsgs();msgs.scrollTop=msgs.scrollHeight}
    else{c.unread=(c.unread||0)+1;if(S.nMsg){const p=byId(id);notify(p,p.name,S.nPreview?t:'Новое сообщение',()=>openChat(id))}if(tab==='chats')renderChats()}
    saveD();badges()},1400+Math.random()*1200)},700)}
$('#chatMore').addEventListener('click',()=>{const p=byId(cur);if(!p)return;
  openSheet(p.name,`<div class="group">
    <button class="row tap" data-k="s"><span class="ic" style="--c:#007aff">${ic('search')}</span><span class="grow">Поиск по сообщениям</span></button>
    <button class="row tap" data-k="c"><span class="ic" style="--c:#8e8e93">${ic('trash-2')}</span><span class="grow">Очистить историю</span></button>
    <button class="row tap danger" data-k="b"><span class="ic" style="--c:#ff3b30">${ic('ban')}</span><span class="grow">Заблокировать</span></button></div>`);
  sheet.querySelector('[data-k=s]').onclick=()=>{closeSheet();openSearch()};
  sheet.querySelector('[data-k=c]').onclick=()=>{closeSheet();setTimeout(()=>confirmSheet('Очистить историю?','Сообщения в этом чате будут удалены только у вас.','Очистить',()=>{D.chats[cur].msgs=[];saveD();renderMsgs()}),RM()?0:280)};
  sheet.querySelector('[data-k=b]').onclick=()=>{closeSheet();setTimeout(()=>confirmSheet(`Заблокировать ${shortName(p)}?`,'Человек исчезнет из ленты, симпатий и чатов.','Заблокировать',()=>{D.blocked.push(p.id);delete D.matches[p.id];saveD();badges();closeOverlay();toast('Пользователь заблокирован')}),RM()?0:280)};
});

/* =========================================================
   ВЫБОР ГОРОДА — только города России из cities.js, без произвольного ввода
   ========================================================= */
let cityQ='',cityDone=null;
const ALPHA=CITIES.slice().sort((a,b)=>a.name.localeCompare(b.name,'ru'));
function cityRow(c,q){const sel=c.id===+S.city;let name=esc(c.name);
  if(q){const ix=c.k.indexOf(q);if(ix>-1)name=esc(c.name.slice(0,ix))+`<mark class="hl">${esc(c.name.slice(ix,ix+q.length))}</mark>`+esc(c.name.slice(ix+q.length))}
  return`<button class="crow tap${sel?' sel':''}" role="option" aria-selected="${sel}" data-city="${c.id}"><span class="grow"><b>${name}</b><small>${esc(c.reg)}</small></span>${sel?ic('check','class="i ck"'):''}</button>`}
function scoreCity(c,q){if(c.k.startsWith(q))return 0;if(c.k.split(/[\s-]/).some(w=>w.startsWith(q)))return 1;
  if(c.kn&&c.kn.split(/,\s*/).some(w=>w.startsWith(q)))return 2;if(c.k.includes(q))return 3;if(c.kr.split(/[\s()-]/).some(w=>w.startsWith(q)))return 4;return -1}
function renderCities(){const box=$('#cityList'),q=cityQ;let h='';
  if(!q){const sel=CMAP.get(+S.city);
    if(sel)h+=`<div class="csec">Выбранный</div><div class="cgroup glass strong">${cityRow(sel)}</div>`;
    h+=`<div class="csec">Крупные города</div><div class="cgroup glass strong">${CITIES.slice(0,16).map(c=>cityRow(c)).join('')}</div>`;
    let letter='';const parts=[];let buf=[];
    ALPHA.forEach(c=>{const l=c.name[0].toUpperCase();if(l!==letter){if(buf.length)parts.push([letter,buf]);letter=l;buf=[]}buf.push(c)});if(buf.length)parts.push([letter,buf]);
    h+=parts.map(([l,cs])=>`<div class="csec">${esc(l)}</div><div class="cgroup glass strong">${cs.map(c=>cityRow(c)).join('')}</div>`).join('');
  }else{const R=[];for(const c of CITIES){const s=scoreCity(c,q);if(s>-1)R.push([s,c])}
    R.sort((a,b)=>a[0]-b[0]||b[1].pop-a[1].pop);
    h=R.length?`<div class="csec">Найдено: ${R.length} ${plural(R.length,'город','города','городов')}</div><div class="cgroup glass strong">${R.slice(0,200).map(([,c])=>cityRow(c,q)).join('')}</div>`
      :`<div class="empty" style="height:auto;padding:50px 20px"><div><div class="big glass">${ic('search-x')}</div><h2>Ничего не найдено</h2><p>Можно выбрать только город России из списка. Проверьте написание.</p></div></div>`}
  box.innerHTML=h}
function openCity(done){cityDone=done||null;cityQ='';$('#cityIn').value='';$('#cityClr').hidden=true;renderCities();$('#cityList').scrollTop=0;openOverlay('city')}
$('#cityIn').addEventListener('input',e=>{cityQ=NORM(e.target.value.trim());$('#cityClr').hidden=!e.target.value;renderCities();$('#cityList').scrollTop=0});
$('#cityIn').addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();$('#cityIn').blur()}}); // Enter не принимает произвольный текст
$('#cityClr').addEventListener('click',()=>{$('#cityIn').value='';cityQ='';$('#cityClr').hidden=true;renderCities();$('#cityIn').focus()});
$('#cityList').addEventListener('click',e=>{const b=e.target.closest('[data-city]');if(!b)return;const c=CMAP.get(+b.dataset.city);if(!c)return;
  S.city=c.id;saveSettings();hapticNote('success');renderCities();
  setTimeout(()=>{closeOverlay();toast('Город: '+cityFull(c.id));renderFeed();RENDER[tab]();cityDone&&cityDone()},RM()?0:180)});

/* =========================================================
   ПРОФИЛЬ
   ========================================================= */
const MY_PH=art(99,'m',220,0);
function renderProfile(){const box=$('#profileBox');
  box.innerHTML=`<h1>Профиль</h1>
  <div class="hero"><img src="${MY_PH}" alt=""><div class="cap glass photo"><h2 id="pName">${esc(ME.name||'Ваше имя')}${ME.age?', '+esc(ME.age):''}</h2><p>${ic('map-pin')}${esc(cityFull(S.city))}</p></div></div>
  <h3>О себе</h3>
  <div class="group glass strong">
    <label class="field"><span>Имя</span><input data-f="name" value="${esc(ME.name)}" maxlength="40" autocomplete="given-name" placeholder="Как вас зовут"></label>
    <label class="field"><span>Возраст</span><input data-f="age" value="${esc(ME.age)}" inputmode="numeric" maxlength="2" placeholder="18+"></label>
    <label class="field"><span>Работа</span><input data-f="job" value="${esc(ME.job)}" maxlength="60" placeholder="Чем занимаетесь"></label>
    <label class="field"><span>Обо мне</span><textarea data-f="bio" rows="3" maxlength="400" placeholder="Пара слов о себе">${esc(ME.bio)}</textarea></label>
  </div>
  <h3>Город</h3>
  <div class="group glass strong"><button class="row tap" id="pCity"><span class="ic" style="--c:#ff9500">${ic('map-pin')}</span><span class="grow">Город</span><span class="val">${esc(cityFull(S.city))}</span>${ic('chevron-right','class="i chev"')}</button></div>
  <p class="note">Выбирается из списка городов России. Используется для ленты и расстояния.</p>`}
$('#profileBox').addEventListener('input',e=>{const f=e.target.dataset.f;if(!f)return;let v=e.target.value;
  if(f==='age'){v=v.replace(/\D/g,'');e.target.value=v}ME[f]=v;store.set('me',ME);
  $('#pName').textContent=(ME.name||'Ваше имя')+(ME.age?', '+ME.age:'')});
$('#profileBox').addEventListener('click',e=>{if(e.target.closest('#pCity'))openCity()});

/* =========================================================
   НАСТРОЙКИ
   ========================================================= */
function seg(key,opts){return`<div class="seg" role="radiogroup" data-s="${key}">${opts.map(([v,l,i])=>`<button class="tap${S[key]===v?' on':''}" role="radio" aria-checked="${S[key]===v}" data-v="${v}">${i?ic(i):''}${l}</button>`).join('')}</div>`}
function sw(key,label,icon,color,sub='',dis=false){return`<label class="row"><span class="ic" style="--c:${color}">${ic(icon)}</span><span class="grow">${label}${sub?`<small>${sub}</small>`:''}</span>
  <input type="checkbox" class="sw" data-k="${key}" ${S[key]?'checked':''} ${dis?'disabled':''} aria-label="${esc(label)}"></label>`}
function renderSettings(){const box=$('#setBox'),st=box.scrollTop;const nOff=!S.nOn;
  const storage=CAN_CLOUD?'Telegram CloudStorage — синхронизируются между вашими устройствами':'на этом устройстве (localStorage)';
  box.innerHTML=`<h1>Настройки</h1>
  <h3>Оформление</h3>
  <div class="group glass strong">
    <div class="seg-row"><div class="lbl"><span class="ic" style="--c:#5856d6">${ic('sun-moon')}</span><span>Тема</span></div>
      ${seg('theme',[['light','Светлая','sun'],['dark','Тёмная','moon'],['system','Системная','smartphone']])}</div>
    <div class="seg-row"><div class="lbl"><span class="ic" style="--c:#32ade6">${ic('droplet')}</span><span>Интенсивность стекла</span></div>
      ${seg('glass',[['low','Низкая'],['mid','Средняя'],['high','Высокая']])}</div>
    ${sw('solid','Уменьшить прозрачность','layers','#8e8e93','Сплошные панели вместо стекла')}
  </div>
  <p class="note">«Системная» следует теме Telegram${TG?'':' и устройства'} и меняется вместе с ней.</p>
  <h3>Чат</h3>
  <div class="group glass strong">
    <div class="seg-row"><div class="lbl"><span class="ic" style="--c:#34c759">${ic('a-large-small')}</span><span>Размер шрифта в чате</span></div>
      ${seg('font',[['s','Мелкий'],['m','Обычный'],['l','Крупный'],['xl','Огромный']])}
      <div class="prev" style="margin-top:12px;background:var(--fill)"><div class="m in">Привет! Как тебе такой размер?<span class="tm">12:30</span></div><div class="m out">Отлично читается 👌<span class="tm">12:31</span></div></div></div>
  </div>
  <h3>Взаимодействие</h3>
  <div class="group glass strong">
    ${sw('haptic','Виброотклик','vibrate','#ff9500',CAN_HAPTIC?'Лёгкая отдача при нажатиях':'Не поддерживается на этом устройстве',!CAN_HAPTIC)}
    ${sw('motion','Уменьшить анимации','sparkles','#af52de','Системная настройка учитывается всегда')}
    ${CAN_FS?sw('fs','Полноэкранный режим','maximize','#007aff','Без шапки Telegram'):''}
  </div>
  <h3>Уведомления</h3>
  <div class="group glass strong">
    ${sw('nOn','Уведомления в приложении','bell','#ff3b30')}
    ${sw('nMsg','Новые сообщения','message-circle','#34c759','',nOff)}
    ${sw('nLike','Новые симпатии','heart','#ff2d55','',nOff)}
    ${sw('nPreview','Показывать текст','eye','#5ac8fa','Текст сообщения в баннере',nOff)}
    ${sw('nSound','Звук','volume-2','#ff9500','',nOff)}
    ${sw('nVibe','Вибрация','vibrate','#8e8e93','',nOff)}
    ${TG&&tgv('6.9')?sw('botMsgs','Сообщения от бота','bot','#007aff','Уведомления в чате с ботом One Love'):''}
  </div>
  <h3>Город</h3>
  <div class="group glass strong"><button class="row tap" id="sCity"><span class="ic" style="--c:#ff9500">${ic('map-pin')}</span><span class="grow">Выбранный город</span><span class="val">${esc(cityFull(S.city))}</span>${ic('chevron-right','class="i chev"')}</button></div>
  <h3>Данные</h3>
  <div class="group glass strong">
    <button class="row tap danger" id="sClear"><span class="ic" style="--c:#ff3b30">${ic('trash-2')}</span><span class="grow">Очистить данные<small>Лайки, чаты, черновики и профиль</small></span></button>
    <button class="row tap danger" id="sReset"><span class="ic" style="--c:#8e8e93">${ic('rotate-ccw')}</span><span class="grow">Сбросить настройки<small>Вернуть значения по умолчанию</small></span></button>
  </div>
  <p class="note">Настройки хранятся: ${storage}.</p>
  <h3>О приложении</h3>
  <div class="group glass strong"><button class="row tap" id="sAbout"><span class="ic" style="--c:#ff2d55">${ic('info')}</span><span class="grow">О приложении</span><span class="val">${VERSION}</span>${ic('chevron-right','class="i chev"')}</button></div>`;
  box.scrollTop=st;requestAnimationFrame(()=>segFix(false))}
$('#setBox').addEventListener('click',e=>{
  const b=e.target.closest('.seg button');
  if(b){const key=b.closest('.seg').dataset.s;if(S[key]===b.dataset.v)return;S[key]=b.dataset.v;saveSettings();hapticSel();
    $$('button',b.parentNode).forEach(x=>{const on=x===b;x.classList.toggle('on',on);x.setAttribute('aria-checked',on)});segFix(true);
    applySettings(key==='theme');return}
  if(e.target.closest('#sCity'))return openCity();
  if(e.target.closest('#sAbout'))return aboutSheet();
  if(e.target.closest('#sClear'))return confirmSheet('Очистить данные?','Будут удалены лайки, пары, переписки, черновики и профиль. Настройки останутся.','Очистить',clearData);
  if(e.target.closest('#sReset'))return confirmSheet('Сбросить настройки?','Тема, стекло, шрифт, уведомления и город вернутся к значениям по умолчанию.','Сбросить',resetSettings);
});
$('#setBox').addEventListener('change',e=>{const k=e.target.dataset.k;if(!k)return;const on=e.target.checked;hapticSel();
  if(k==='botMsgs'&&on){e.target.disabled=true;
    try{TG.requestWriteAccess(ok=>{S.botMsgs=!!ok;saveSettings();renderSettings();toast(ok?'Бот сможет присылать уведомления':'Доступ не выдан')})}catch(err){S.botMsgs=false;renderSettings()}
    return}
  S[k]=on;saveSettings();
  if(k==='fs')setFullscreen(on);
  if(k==='nOn')renderSettings();
  applySettings(false)});
function clearData(){Object.keys(localStorage).filter(k=>k.startsWith('ol:')&&k!=='ol:settings').forEach(k=>localStorage.removeItem(k));
  cloudDel(['data','me']);D=seed();ME=DEF_ME();cur=null;saveD();badges();renderFeed();RENDER[tab]();toast('Данные очищены')}
function resetSettings(){const fsWas=S.fs;S={...DEF_S};saveSettings();applySettings(true);if(fsWas!==S.fs)setFullscreen(S.fs);
  renderSettings();renderFeed();toast('Настройки сброшены')}
function aboutSheet(){
  const rows=[['Версия',VERSION],['Платформа',TG?TG.platform:'браузер'],['Telegram WebApp',TG?TG.version:'—'],
    ['Полный экран',CAN_FS?(TG.isFullscreen?'включён':'доступен'):'не поддерживается'],['Хранение настроек',CAN_CLOUD?'CloudStorage':'localStorage'],
    ['Городов в списке',String(CITIES.length)],['Иконки','Lucide (ISC)'],['Шрифт','системный']];
  openSheet('О приложении',`<div class="about-hd"><span class="logo">${ic('heart')}</span><h2>One Love</h2><p>Знакомства в Telegram</p></div>
    <div class="group">${rows.map(([a,b])=>`<div class="row noic"><span class="grow">${a}</span><span class="val">${esc(b)}</span></div>`).join('')}</div>
    <p class="note" style="margin:12px 6px 0">Демо-версия: анкеты и переписки хранятся только на этом устройстве.</p>`)}

/* ---------- Демо: входящая симпатия через некоторое время ---------- */
setTimeout(()=>{const p=P.find(x=>!D.liked.includes(x.id)&&!D.passed.includes(x.id)&&!D.matches[x.id]&&!D.likedMe.some(([id])=>id===x.id)&&!D.blocked.includes(x.id));
  if(!p)return;D.likedMe.unshift([p.id,Date.now()]);saveD();badges();if(tab==='likes')renderLikes();
  if(S.nLike)notify(p,'Новая симпатия',S.nPreview?`${shortName(p)} ${fem(p)?'лайкнула':'лайкнул'} вашу анкету`:'Кто-то лайкнул вашу анкету',()=>{if(overlays.length)closeOverlay();go('likes')})},30000);

/* =========================================================
   ЗАПУСК: настройки (CloudStorage → localStorage) применяются до первого рендера
   ========================================================= */
async function boot(){
  const raw=await cloudGet('settings');
  if(raw){try{const c=JSON.parse(raw);if(c&&typeof c==='object'){S={...DEF_S,...c};store.set('settings',S)}}catch(e){}}
  if(!CMAP.has(+S.city))S.city=CITIES[0]?.id||1;
  applySettings(false);initTG();
  renderFeed();badges();
  go('feed');
  requestAnimationFrame(()=>{$('#splash').classList.add('off');try{TG&&TG.ready()}catch(e){}});
}
boot();
})();
