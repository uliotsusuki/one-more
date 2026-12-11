/* One More — Telegram Mini App. Логика интерфейса (vanilla JS, без сборки). */
'use strict';
(function(){

/* =========================================================
   УТИЛИТЫ
   ========================================================= */
const $=(s,r=document)=>r.querySelector(s),$$=(s,r=document)=>[...r.querySelectorAll(s)];
const ic=(n,attr='')=>`<svg ${/class=/.test(attr)?'':'class="i" '}${attr} aria-hidden="true"><use href="#i-${n}"/></svg>`;
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const store={
  get(k,d){try{const v=localStorage.getItem('om2:'+k);return v==null?d:JSON.parse(v)}catch(e){return d}},
  set(k,v){try{localStorage.setItem('om2:'+k,JSON.stringify(v));return true}catch(e){return false}},
  del(k){try{localStorage.removeItem('om2:'+k)}catch(e){}}};
/* Поиск: без учёта регистра, «ё» = «е». Длина строки сохраняется — индексы совпадают с оригиналом. */
const NORM=s=>{let o='';for(const ch of String(s)){let c=ch.toLowerCase();if(c.length!==ch.length)c=ch;o+=(c==='ё'?'е':c)}return o};
const plural=(n,a,b,c)=>{n=Math.abs(n)%100;const n1=n%10;return n>10&&n<20?c:n1>1&&n1<5?b:n1===1?a:c};
const debounce=(fn,ms)=>{let t;return(...a)=>{clearTimeout(t);t=setTimeout(()=>fn(...a),ms)}};
const idle=window.requestIdleCallback?(f=>requestIdleCallback(f,{timeout:600})):(f=>setTimeout(f,30));
const now=Date.now(),MIN=6e4,HOUR=36e5,DAY=864e5;
const pad=n=>String(n).padStart(2,'0');
const hm=t=>{const d=new Date(t);return pad(d.getHours())+':'+pad(d.getMinutes())};
const rel=t=>{const d=Date.now()-t;if(d<MIN)return'только что';if(d<HOUR)return Math.floor(d/MIN)+' мин назад';if(d<DAY)return Math.floor(d/HOUR)+' ч назад';if(d<2*DAY)return'вчера';return new Date(t).toLocaleDateString('ru-RU',{day:'numeric',month:'short'})};
const shortT=t=>{const d=new Date(t);if(d.toDateString()===new Date().toDateString())return hm(t);if(Date.now()-t<2*DAY)return'вчера';return d.toLocaleDateString('ru-RU',{day:'numeric',month:'short'})};
const dayLbl=t=>{const d=new Date(t);if(d.toDateString()===new Date().toDateString())return'Сегодня';if(d.toDateString()===new Date(Date.now()-DAY).toDateString())return'Вчера';return d.toLocaleDateString('ru-RU',{day:'numeric',month:'long'})};
const root=document.documentElement;
const PERF=root.getAttribute('data-perf')||'mid';

/* =========================================================
   TELEGRAM
   ========================================================= */
const W=window.Telegram&&window.Telegram.WebApp;
const TG=W&&W.platform&&W.platform!=='unknown'?W:null;
const tgv=x=>!!(TG&&TG.isVersionAtLeast&&TG.isVersionAtLeast(x));
const ANDROID=TG?/android/.test(TG.platform):/Android/i.test(navigator.userAgent);
const MOBILE=TG?['ios','android','android_x'].includes(TG.platform):/Android|iPhone|iPad/i.test(navigator.userAgent);
const FINE=matchMedia('(pointer:fine)').matches&&!matchMedia('(hover:none)').matches;
const CAN_FS=!!(TG&&MOBILE&&tgv('8.0')&&TG.requestFullscreen);
const CAN_CLOUD=!!(TG&&tgv('6.9')&&TG.CloudStorage);
const TG_HAPTIC=!!(TG&&tgv('6.1')&&TG.HapticFeedback);
const CAN_HAPTIC=TG_HAPTIC||(ANDROID&&'vibrate' in navigator);

/* =========================================================
   НАСТРОЙКИ: CloudStorage + копия в localStorage
   ========================================================= */
const DEF_S={theme:'system',font:'m',glass:'mid',solid:false,navLabels:false,haptic:true,motion:false,fs:true,
  nOn:true,nMsg:true,nLike:true,nPreview:true,nSound:true,nVibe:true,botMsgs:false,city:1};
let S={...DEF_S,...store.get('settings',{})};
function cloudGet(key,timeout=700){return new Promise(res=>{if(!CAN_CLOUD)return res(null);let done=false;
  const t=setTimeout(()=>{done=true;res(null)},timeout);
  try{TG.CloudStorage.getItem(key,(err,val)=>{if(done)return;clearTimeout(t);res(!err&&val?val:null)})}catch(e){clearTimeout(t);res(null)}})}
function cloudSet(key,val){if(!CAN_CLOUD)return;try{TG.CloudStorage.setItem(key,val,()=>{})}catch(e){}}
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
  root.toggleAttribute('data-solid',!!S.solid);root.toggleAttribute('data-navl',!!S.navLabels);
  S.motion?root.setAttribute('data-motion','reduce'):root.removeAttribute('data-motion');
  requestAnimationFrame(()=>{paintTG();segFix(false);navGeom(true)});
}
function paintTG(){if(!TG)return;const bg=effTheme()==='dark'?'#000000':'#f2f2f7';
  try{if(tgv('6.1')){TG.setHeaderColor(bg);TG.setBackgroundColor(bg)}if(tgv('7.10'))TG.setBottomBarColor(bg)}catch(e){}}
function haptic(kind='light'){if(!S.haptic)return;
  try{if(TG_HAPTIC)TG.HapticFeedback.impactOccurred(kind);else if(ANDROID&&navigator.vibrate)navigator.vibrate(kind==='heavy'||kind==='rigid'?18:8)}catch(e){}}
function hapticSel(){if(!S.haptic)return;try{if(TG_HAPTIC)TG.HapticFeedback.selectionChanged();else if(ANDROID&&navigator.vibrate)navigator.vibrate(4)}catch(e){}}
function hapticNote(t='success'){if(!S.haptic&&t!=='notify')return;try{if(TG_HAPTIC)TG.HapticFeedback.notificationOccurred(t==='notify'?'success':t);else if(ANDROID&&navigator.vibrate)navigator.vibrate([10,40,10])}catch(e){}}

/* =========================================================
   ГОРОДА (только из cities.js)
   ========================================================= */
const CITIES=(window.RU_CITIES||[]).map(([id,name,nick,reg,clar,pop])=>({id,name,nick,reg,clar,pop,k:NORM(name),kn:NORM(nick),kr:NORM(reg)}));
const CMAP=new Map(CITIES.map(c=>[c.id,c]));
const cityName=id=>{const c=CMAP.get(+id);return c?c.name:'Не выбран'};
if(!CMAP.has(+S.city))S.city=CITIES[0]?.id||1;
const near=p=>p.city===+S.city;

/* =========================================================
   ДАННЫЕ (демо): лайки, пары, чаты, фильтры, профиль
   ========================================================= */
function seed(){const t0=now-2*DAY;return{liked:[],likedAt:{},passed:[],history:[],blocked:[],hidden:[],reports:[],premium:false,
  likedMe:[[1,now-12*MIN],[25,now-40*MIN],[8,now-2*HOUR],[17,now-3*HOUR],[5,now-5*HOUR],[29,now-9*HOUR],[11,now-26*HOUR],[3,now-2*DAY-3*HOUR],[2,now-5*HOUR]],
  matches:{3:now-2*DAY-2*HOUR,2:now-4*HOUR},
  chats:{3:{unread:0,msgs:H3.map(([me,t],i)=>({id:i+1,me,t,at:t0+i*(26*HOUR/H3.length),read:me?1:0}))},
         2:{unread:2,msgs:[{id:1,me:0,t:'Привет 🙂',at:now-3*HOUR},{id:2,me:0,t:'Как проходит воскресенье? Ёлку уже нарядил?',at:now-2.8*HOUR}]}}}}
let D=store.get('data',null)||seed();
const DEF_F={amin:18,amax:60,dist:200,gender:'all',city:'any',online:false,tags:[]};
let F={...DEF_F,...store.get('filters',{})};
const MY_PH=art(99,'m',220,0);
const DEF_ME=()=>({name:'',age:'',job:'',bio:'',tags:[],photos:[MY_PH]});
let ME={...DEF_ME(),...store.get('me',{})};
const saveD=()=>store.set('data',D);
const fem=p=>p.g==='f';
const byIdSafe=id=>byId(+id);

/* Миниатюры: SVG-портреты переводим в лёгкий JPEG в свободное время */
const THUMB=new Map(),thq=[];let thBusy=false;
function raster(src,w,h){return new Promise((res,rej)=>{const im=new Image();im.decoding='async';im.onload=()=>{try{const c=document.createElement('canvas');c.width=w;c.height=h;
  c.getContext('2d').drawImage(im,0,0,w,h);c.toBlob(b=>b?res(URL.createObjectURL(b)):rej(),'image/jpeg',.85)}catch(e){rej(e)}};im.onerror=rej;im.src=src})}
function schedThumb(){if(thBusy||!thq.length)return;thBusy=true;idle(async()=>{const p=byId(thq.shift());
  try{if(p&&!THUMB.has(p.id))THUMB.set(p.id,await raster(p.ph[0],240,360))}catch(e){p&&THUMB.set(p.id,p.ph[0])}thBusy=false;schedThumb()})}
function thumb(p){const u=THUMB.get(p.id);if(u)return u;if(!thq.includes(p.id)){thq.push(p.id);schedThumb()}return p.ph[0]}

/* =========================================================
   ТОСТ, УВЕДОМЛЕНИЯ, НАЖАТИЯ
   ========================================================= */
let toastT;
function toast(m){const t=$('#toast');t.textContent=m;t.classList.add('on');clearTimeout(toastT);toastT=setTimeout(()=>t.classList.remove('on'),2400)}
let ac=null;
function unlockAudio(){if(ac||!S.nSound)return;try{const C=window.AudioContext||window.webkitAudioContext;if(C)ac=new C()}catch(e){}}
function chime(){if(!ac)return;try{if(ac.state==='suspended')ac.resume();const t=ac.currentTime;
  [880,1320].forEach((f,i)=>{const o=ac.createOscillator(),g=ac.createGain();o.type='sine';o.frequency.value=f;
    g.gain.setValueAtTime(0,t+i*.09);g.gain.linearRampToValueAtTime(.12,t+i*.09+.02);g.gain.exponentialRampToValueAtTime(.001,t+i*.09+.3);
    o.connect(g).connect(ac.destination);o.start(t+i*.09);o.stop(t+i*.09+.35)})}catch(e){}}
let notifT;
function notify(p,title,text,act){if(!S.nOn)return;const n=$('#notif');
  n.innerHTML=`<img src="${thumb(p)}" alt=""><span class="grow"><b>${esc(title)}</b><span>${esc(text)}</span></span>`;
  n.onclick=()=>{n.classList.remove('on');act&&act()};
  n.classList.add('on');clearTimeout(notifT);notifT=setTimeout(()=>n.classList.remove('on'),3800);
  if(S.nSound)chime();if(S.nVibe)hapticNote('notify')}

/* нажатие: лёгкий scale + haptic, без tap-highlight и без свечения за пальцем */
let pressed=null,pX=0,pY=0;
function unpress(){if(pressed){pressed.classList.remove('is-pressed');pressed=null}}
document.addEventListener('pointerdown',e=>{unlockAudio();const el=e.target.closest('.tap');if(!el||el.disabled)return;
  pressed=el;pX=e.clientX;pY=e.clientY;el.classList.add('is-pressed')},{passive:true});
document.addEventListener('pointermove',e=>{if(pressed&&Math.hypot(e.clientX-pX,e.clientY-pY)>10)unpress()},{passive:true});
['pointerup','pointercancel','dragstart'].forEach(t=>document.addEventListener(t,unpress,{passive:true}));
document.addEventListener('scroll',unpress,{passive:true,capture:true});
document.addEventListener('click',e=>{const el=e.target.closest('.tap');if(el&&!el.closest('.seg')&&!el.matches('button.chip'))haptic('light')},true);
document.addEventListener('contextmenu',e=>{if(!e.target.closest('input,textarea'))e.preventDefault()});

/* =========================================================
   ШТОРКА, ПОПОВЕР, ПОДТВЕРЖДЕНИЕ
   ========================================================= */
const sheet=$('#sheet'),scrim=$('#scrim');let sheetClose=null,lastFocus=null;
function openSheet(title,body,foot='',onClose){closePop();
  sheet.innerHTML=`<div class="grab"></div><div class="sh-h"><button class="ibtn glass flat tap" data-x aria-label="Закрыть">${ic('x')}</button><b>${title}</b></div>
    <div class="sh-b">${body}</div>${foot?`<div class="sh-f">${foot}</div>`:''}`;
  sheetClose=onClose||null;sheet.style.transform='';scrim.style.opacity='';
  sheet.classList.add('on');scrim.classList.add('on');document.body.classList.add('sheet-on');
  sheet.querySelector('[data-x]').onclick=closeSheet;lastFocus=document.activeElement;tgBack();segFix(false);
  setTimeout(()=>{try{sheet.querySelector('[data-x]').focus({preventScroll:true})}catch(e){}},80)}
function closeSheet(){if(!sheet.classList.contains('on'))return;sheet.classList.remove('on','drag');scrim.classList.remove('on');document.body.classList.remove('sheet-on');
  sheet.style.transform='';scrim.style.opacity='';const f=sheetClose;sheetClose=null;f&&f();tgBack();try{lastFocus&&lastFocus.focus({preventScroll:true})}catch(e){}}
scrim.addEventListener('click',closeSheet);
sheet.addEventListener('click',e=>{if(e.target.closest('[data-c]'))closeSheet()});
(function sheetDrag(){let sd=null;
  sheet.addEventListener('pointerdown',e=>{if(!e.target.closest('.grab,.sh-h')||e.target.closest('button'))return;sd={y:e.clientY,t:performance.now(),v:0,dy:0};sheet.classList.add('drag');try{sheet.setPointerCapture(e.pointerId)}catch(err){}});
  sheet.addEventListener('pointermove',e=>{if(!sd)return;let dy=e.clientY-sd.y;const n=performance.now();sd.v=(dy-sd.dy)/Math.max(1,n-sd.t);sd.t=n;sd.dy=dy;
    if(dy<0)dy=-Math.sqrt(-dy)*2;sheet.style.transform=`translateY(${dy}px)`;scrim.style.opacity=Math.max(0,1-dy/400)});
  const up=()=>{if(!sd)return;const {dy,v}=sd;sd=null;sheet.classList.remove('drag');if(dy>110||v>.6)closeSheet();else{sheet.style.transform='';scrim.style.opacity=''}};
  sheet.addEventListener('pointerup',up);sheet.addEventListener('pointercancel',up)})();
function confirmSheet(title,text,okLabel,onOk){
  openSheet(esc(title),`<p class="muted" style="margin:4px 4px 6px;line-height:1.4">${text}</p>`,
    `<button class="btn glass flat tap" data-c>Отмена</button><button class="btn glass flat tap red" data-ok>${esc(okLabel)}</button>`);
  sheet.querySelector('[data-ok]').onclick=()=>{closeSheet();hapticNote('warning');onOk()}}

const pop=$('#pop'),popc=$('#popc');let popRes=null;
function openPop(anchor,items){closePop();
  pop.innerHTML=items.map(it=>it==='-'?'<hr>':`<button class="opt tap${it.red?' red':''}" role="menuitem" data-o="${it.k}">${ic(it.icon)}<span>${it.label}</span></button>`).join('');
  const ar=$('#app').getBoundingClientRect(),r=anchor.getBoundingClientRect();
  pop.style.top=(r.bottom-ar.top+8)+'px';pop.style.right=Math.max(12,ar.right-r.right)+'px';
  pop.style.transformOrigin=`calc(100% - ${Math.round(r.width/2)}px) -${Math.round(r.height/2)}px`;
  popc.classList.add('on');void pop.offsetWidth;pop.classList.add('on');hapticSel();tgBack();
  return new Promise(res=>{popRes=res})}
function closePop(v=null){if(!pop.classList.contains('on'))return false;pop.classList.remove('on');popc.classList.remove('on');const r=popRes;popRes=null;r&&r(v);tgBack();return true}
pop.addEventListener('click',e=>{const b=e.target.closest('[data-o]');if(b)closePop(b.dataset.o)});
popc.addEventListener('pointerdown',e=>{e.preventDefault();closePop()});

/* =========================================================
   СЕГМЕНТЫ: стеклянная «капля» под выбранным
   ========================================================= */
function segFix(anim=true){$$('.seg').forEach(g=>{let th=g.querySelector(':scope>.thumb');const on=g.querySelector(':scope>button.on');
  if(!th){th=document.createElement('span');th.className='thumb glass flat';g.prepend(th)}
  if(!on||!g.offsetWidth){th.style.opacity=0;return}
  if(!anim)th.style.transition='none';
  th.style.opacity=1;th.style.width=on.offsetWidth+'px';th.style.transform=`translateX(${on.offsetLeft}px)`;
  if(!anim){void th.offsetWidth;th.style.transition=''}})}
function bindSeg(g,cb){g.addEventListener('click',e=>{const b=e.target.closest('button');if(!b||b.classList.contains('on'))return;
  $$(':scope>button',g).forEach(x=>{const on=x===b;x.classList.toggle('on',on);x.setAttribute('aria-checked',on)});hapticSel();segFix(true);cb(b.dataset.k)})}
const segHTML=(opts,val)=>opts.map(([k,l,a])=>`<button class="tap${val===k?' on':''}" role="radio" aria-checked="${val===k}" data-k="${k}"${a?` aria-label="${a}" title="${a}"`:''}>${l}</button>`).join('');

/* =========================================================
   НАВБАР liquid glass: только иконки, капсула, линза с увеличением
   ========================================================= */
const NAV=[['likes','Симпатии','heart'],['chats','Чаты','message-circle'],['feed','Лента','flame'],['profile','Профиль','user'],['settings','Настройки','settings']];
const TABS=NAV.map(n=>n[0]);
const nav=$('#nav');
nav.innerHTML=`<span class="ind" id="ind"></span>
  <div class="nrow" role="tablist">${NAV.map(([k,l,i])=>`<button class="nb-t" role="tab" data-v="${k}" aria-label="${l}" title="${l}">${ic(i)}<span class="tl">${l}</span><span class="nb" hidden></span></button>`).join('')}</div>
  <span class="lens" id="lens" aria-hidden="true"><span class="lens-in" id="lensIn"><span class="lens-row" id="lensRow">${NAV.map(([k,l,i])=>`<span class="nb-t" data-v="${k}">${ic(i)}<span class="tl">${l}</span><span class="nb" hidden></span></span>`).join('')}</span></span></span>`;
const ind=$('#ind'),lens=$('#lens'),lensIn=$('#lensIn'),lensRow=$('#lensRow');
const G={w:0,h:0,slot:0,lw:0,key:''};
const LZ={x:0,v:0,tx:0,a:0,va:0,ta:0,drag:false,rel:false,raf:0,last:0};
const center=i=>3+G.slot*(i+.5);
const slotAt=x=>clamp(Math.floor((x-3)/G.slot),0,4);
function navGeom(force){const w=nav.offsetWidth,h=nav.offsetHeight;if(!w)return;const key=w+'x'+h+':'+S.solid+':'+S.glass;
  if(!force&&key===G.key)return;G.key=key;G.w=w;G.h=h;G.slot=(w-6)/5;G.lw=Math.round(G.slot*1.5);
  lens.style.setProperty('--lw',G.lw+'px');lensRow.style.width=(w-6)+'px';lensFx()}
/* преломление у края линзы + радужная дисперсия (SVG-фильтр, сдвиг каналов R/G/B на разную величину) */
const MAPC=new Map();
function lensMap(w,h,r,bz){const key=w+'x'+h+':'+r+':'+bz;if(MAPC.has(key))return MAPC.get(key);
  const c=document.createElement('canvas');c.width=w;c.height=h;const x=c.getContext('2d'),id=x.createImageData(w,h),d=id.data;
  for(let j=0;j<h;j++)for(let i=0;i<w;i++){const px=i+.5-w/2,py=j+.5-h/2,qx=Math.abs(px)-(w/2-r),qy=Math.abs(py)-(h/2-r);
    const ox=Math.max(qx,0),oy=Math.max(qy,0),dist=-(Math.hypot(ox,oy)+Math.min(Math.max(qx,qy),0)-r);let dx=0,dy=0;
    if(dist>=0&&dist<bz){let nx,ny;if(qx>0&&qy>0){const L=Math.hypot(ox,oy)||1;nx=ox/L*Math.sign(px);ny=oy/L*Math.sign(py)}else if(qx>qy){nx=Math.sign(px);ny=0}else{nx=0;ny=Math.sign(py)}
      const t=1-dist/bz,m=t*t*(3-2*t);dx=nx*m;dy=ny*m}
    const k=(j*w+i)*4;d[k]=128+dx*127;d[k+1]=128+dy*127;d[k+2]=128;d[k+3]=255}
  x.putImageData(id,0,0);const u=c.toDataURL();MAPC.set(key,u);return u}
function lensFx(){if(PERF==='low'||S.solid||!G.lw){lensIn.style.filter='';return}
  const w=G.lw,h=G.h+10,bz=Math.round(h*.24),s=-Math.round(bz*.75),map=lensMap(w,h,Math.round(h/2),bz);
  let f=document.getElementById('navLensFx');
  if(!f){f=document.createElementNS('http://www.w3.org/2000/svg','filter');f.id='navLensFx';$('#fxdefs').appendChild(f)}
  ['x','y'].forEach(a=>f.setAttribute(a,0));f.setAttribute('width',w);f.setAttribute('height',h);
  f.setAttribute('filterUnits','userSpaceOnUse');f.setAttribute('primitiveUnits','userSpaceOnUse');f.setAttribute('color-interpolation-filters','sRGB');
  const dm=(sc,res)=>`<feDisplacementMap in="SourceGraphic" in2="m" scale="${sc}" xChannelSelector="R" yChannelSelector="G" result="${res}"/>`;
  f.innerHTML=`<feImage href="${map}" x="0" y="0" width="${w}" height="${h}" preserveAspectRatio="none" result="m"/>`+
    dm(s,'dr')+dm(Math.round(s*1.3),'dg')+dm(Math.round(s*1.6),'db')+
    `<feColorMatrix in="dr" type="matrix" values="1 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 1 0" result="r"/>`+
    `<feColorMatrix in="dg" type="matrix" values="0 0 0 0 0 0 1 0 0 0 0 0 0 0 0 0 0 0 1 0" result="g"/>`+
    `<feColorMatrix in="db" type="matrix" values="0 0 0 0 0 0 0 0 0 0 0 0 1 0 0 0 0 0 1 0" result="b"/>`+
    `<feBlend in="r" in2="g" mode="screen" result="rg"/><feBlend in="rg" in2="b" mode="screen"/>`;
  lensIn.style.filter='url(#navLensFx)'}
function lzRender(){const a=Math.max(0,LZ.a),st=Math.min(.22,Math.abs(LZ.v)/3200);
  const bx=G.slot/G.lw,by=(G.h-6)/(G.h+10);
  const sx=(bx+(1-bx)*a)*(1+st),sy=(by+(1-by)*a)*(1-st*.5);
  const lx=LZ.x-G.lw/2;
  lens.style.transform=`translate3d(${lx.toFixed(2)}px,0,0) scale(${sx.toFixed(4)},${sy.toFixed(4)})`;
  lens.style.opacity=clamp(a*1.8,0,1).toFixed(3);
  lensRow.style.transformOrigin=`${(LZ.x-3).toFixed(2)}px 50%`;
  lensRow.style.transform=`translate3d(${(3-lx).toFixed(2)}px,0,0) scale(1.1)`;
  ind.style.opacity=(1-clamp(a*2.2,0,1)).toFixed(3);
  const ci=slotAt(LZ.x);$$('.nb-t',lensRow).forEach((b,i)=>b.classList.toggle('cur',i===ci))}
function lzTick(t){const dt=clamp((t-(LZ.last||t))/1000,.001,.034)||.016;LZ.last=t;
  if(LZ.drag){const nx=LZ.x+(LZ.tx-LZ.x)*(1-Math.exp(-dt*26));LZ.v=(nx-LZ.x)/dt;LZ.x=nx}
  else{const k=420,c=2*Math.sqrt(k)*.74;LZ.v+=(-k*(LZ.x-LZ.tx)-c*LZ.v)*dt;LZ.x+=LZ.v*dt}
  {const k=LZ.ta?300:340,c=2*Math.sqrt(k)*(LZ.ta?.55:.95);LZ.va+=(-k*(LZ.a-LZ.ta)-c*LZ.va)*dt;LZ.a+=LZ.va*dt}
  if(LZ.rel&&Math.abs(LZ.x-LZ.tx)<5&&Math.abs(LZ.v)<160){LZ.rel=false;setTimeout(()=>{if(!LZ.drag){LZ.ta=0;lzRun()}},70)}
  lzRender();
  const done=!LZ.drag&&!LZ.rel&&Math.abs(LZ.x-LZ.tx)<.3&&Math.abs(LZ.v)<4&&Math.abs(LZ.a-LZ.ta)<.003&&Math.abs(LZ.va)<.02;
  if(done){LZ.x=LZ.tx;LZ.a=LZ.ta;LZ.v=LZ.va=0;lzRender();LZ.raf=0;LZ.last=0;if(!LZ.ta){lens.classList.remove('on');ind.classList.remove('now')}return}
  LZ.raf=requestAnimationFrame(lzTick)}
function lzRun(){if(!LZ.raf){LZ.last=0;LZ.raf=requestAnimationFrame(lzTick)}}
let ND=null;
function navX(e){const r=nav.getBoundingClientRect();return (e.clientX-r.left)*(G.w/r.width)}
const clampX=x=>{const a=center(0),b=center(4);return x<a?a-Math.sqrt(a-x)*2:x>b?b+Math.sqrt(x-b)*2:x};
nav.addEventListener('pointerdown',e=>{if(e.button>0||document.body.classList.contains('ov'))return;navGeom();const x=navX(e);
  ND={id:e.pointerId,x0:e.clientX,moved:false,startI:slotAt(x),lastI:slotAt(x)};
  try{nav.setPointerCapture(e.pointerId)}catch(err){}
  if(K>.02)setK(0,true);
  haptic('light');
  if(RM())return;
  if(LZ.a<.05){LZ.x=center(TABS.indexOf(tab));LZ.v=0}
  LZ.drag=true;LZ.rel=false;LZ.tx=clampX(x);LZ.ta=1;lens.classList.add('on');ind.classList.add('now');lzRun()});
nav.addEventListener('pointermove',e=>{if(!ND||e.pointerId!==ND.id)return;const x=navX(e);
  if(Math.abs(e.clientX-ND.x0)>6)ND.moved=true;
  if(!RM())LZ.tx=clampX(x);
  const i=slotAt(x);if(i!==ND.lastI){ND.lastI=i;hapticSel()}});
function navUp(e,cancel){if(!ND||(e&&e.pointerId!==ND.id))return;const i=cancel?TABS.indexOf(tab):(ND.moved?slotAt(navX(e)):ND.startI);ND=null;
  if(!RM()){LZ.drag=false;LZ.tx=center(i);LZ.rel=true;lzRun()}
  go(TABS[i])}
nav.addEventListener('pointerup',e=>navUp(e));
nav.addEventListener('pointercancel',e=>navUp(e,true));
nav.addEventListener('click',e=>{if(e.detail!==0)return;const b=e.target.closest('[data-v]');if(b)go(b.dataset.v)}); // клавиатура
addEventListener('resize',()=>{navGeom();segFix(false)});

/* навбар сжимается при скролле вниз и плавно возвращается при скролле вверх */
let K=0,settleT;
function setK(k,settle){K=clamp(k,0,1);nav.classList.toggle('settle',!!settle);nav.style.setProperty('--k',K.toFixed(3))}
function watchScroll(sc){let last=sc.scrollTop,raf=0;
  sc.addEventListener('scroll',()=>{if(raf)return;raf=requestAnimationFrame(()=>{raf=0;const st=sc.scrollTop,dy=st-last;last=st;
    const v=sc.closest('.view');v&&v.classList.toggle('scrolled',st>36);
    if(st<=4)setK(0,true);else setK(K+dy/(sc.id==='feed'?160:70),false);
    clearTimeout(settleT);settleT=setTimeout(()=>setK(K>.45?1:0,true),140)})},{passive:true})}
$$('.view:not(.overlay) .scroller').forEach(watchScroll);

/* =========================================================
   НАВИГАЦИЯ ПО ЭКРАНАМ
   ========================================================= */
let tab='feed';const overlays=[];
const RENDER={feed:()=>{},likes:()=>renderLikes(),chats:()=>renderChats(),profile:()=>renderProfile(),settings:()=>renderSettings()};
function go(v){if(!TABS.includes(v))return;const same=v===tab;tab=v;const i=TABS.indexOf(v);
  $$('.view:not(.overlay)').forEach(x=>x.classList.toggle('on',x.dataset.tab===v));
  $$('.nrow .nb-t').forEach(b=>{const on=b.dataset.v===v;b.classList.toggle('on',on);b.setAttribute('aria-selected',on)});
  ind.style.setProperty('--i',i);nav.classList.toggle('photo',v==='feed');
  $('#saveBar').hidden=v!=='profile';
  setK(0,true);
  if(same){const sc=$('#v-'+v+' .scroller');sc&&sc.scrollTo({top:0,behavior:RM()?'auto':'smooth'})}
  else RENDER[v]();
  tgBack()}
function openOverlay(id){const el=$('#v-'+id);if(!overlays.includes(id))overlays.push(id);el.classList.add('on');document.body.classList.add('ov');tgBack()}
function closeOverlay(){const id=overlays.pop();if(!id)return;$('#v-'+id).classList.remove('on');
  if(id==='chat'){closeSearch(true);$('#msgIn').blur();cur=null;if(tab==='chats')renderChats();if(tab==='likes')renderLikes()}
  if(id==='city')$('#cityIn').blur();
  if(!overlays.length)document.body.classList.remove('ov');tgBack();guardClose()}
$$('[data-back]').forEach(b=>b.addEventListener('click',()=>backAction()));

/* Telegram: BackButton для шторок, поповера, «Это пара», поиска, диалога и выбора города */
const isOpen=()=>pop.classList.contains('on')||sheet.classList.contains('on')||$('#match').classList.contains('on')||overlays.length>0;
function tgBack(){if(!TG||!TG.BackButton||!tgv('6.1'))return;isOpen()?TG.BackButton.show():TG.BackButton.hide()}
function backAction(){
  if(closePop())return;
  if(sheet.classList.contains('on'))return closeSheet();
  if($('#match').classList.contains('on')){$('#match').classList.remove('on');tgBack();return}
  if(overlays[overlays.length-1]==='chat'&&$('#v-chat').classList.contains('searching'))return closeSearch();
  if(overlays.length)return closeOverlay()}
document.addEventListener('keydown',e=>{if(e.key==='Escape')backAction()});
function guardClose(){if(!TG||!tgv('6.2'))return;try{(($('#msgIn').value.trim()&&cur)||dirty)?TG.enableClosingConfirmation():TG.disableClosingConfirmation()}catch(e){}}

/* =========================================================
   ЛЕНТА
   ========================================================= */
const feed=$('#feed');
const fActive=()=>JSON.stringify({...F,tags:[...F.tags].sort()})!==JSON.stringify(DEF_F);
function fits(p,f=F){return!D.liked.includes(p.id)&&!D.passed.includes(p.id)&&!D.blocked.includes(p.id)&&!D.hidden.includes(p.id)&&!D.matches[p.id]
  &&p.age>=f.amin&&(f.amax>=60||p.age<=f.amax)&&(f.dist>=200||(near(p)&&p.km<=f.dist))&&(f.gender==='all'||p.g===f.gender)&&(f.city==='any'||near(p))
  &&(!f.online||p.on)&&(!f.tags.length||p.tags.some(t=>f.tags.includes(t)))}
function cardChips(p){const mine=new Set(ME.tags);const L=[...p.tags].sort((a,b)=>mine.has(b)-mine.has(a)).slice(0,3);
  return L.map(t=>`<span class="chip glass photo${mine.has(t)?' common':''}">${esc(t)}</span>`).join('')}
function card(p,i){return`<section class="card" data-id="${p.id}" aria-label="${esc(p.name)}, ${p.age}">
  <div class="ph" data-i="0">${p.ph.map((s,k)=>`<img src="${s}" alt="${k?'':esc(p.name)+', фото'}" class="${k?'':'on'}" ${i>1||k?'loading="lazy"':''} decoding="async">`).join('')}</div>
  <div class="shade"></div><div class="bars">${p.ph.map((_,k)=>`<i class="${k?'':'on'}"></i>`).join('')}</div>
  <span class="stamp y">ЛАЙК</span><span class="stamp n">МИМО</span>
  <div class="info"><h2><span class="nm">${esc(p.name)}, ${p.age}</span>${p.on?'<i class="dot" title="В сети" aria-label="В сети"></i>':''}</h2>
    <div class="meta">${ic('map-pin')}<span>${esc(cityName(p.city))}${near(p)?` · ${p.km} км`:''} · ${esc(p.job)}</span></div>
    <p class="bio">${esc(p.bio)}</p><div class="chips">${cardChips(p)}</div></div>
  <div class="acts">
    <button class="act glass photo tap like" data-a="like" aria-label="Нравится" title="Нравится">${ic('heart')}</button>
    <button class="act glass photo tap" data-a="pass" aria-label="Не нравится" title="Не нравится">${ic('x')}</button>
    <button class="act sm glass photo tap" data-a="report" aria-label="Пожаловаться" title="Пожаловаться">${ic('flag')}</button>
  </div></section>`}
function renderFeed(keep){const list=P.filter(p=>fits(p)).sort((a,b)=>near(b)-near(a));
  feed.innerHTML=list.map(card).join('')+`<section class="card empty"><div><div class="big glass">${ic('flame')}</div>
    <h2>${fActive()?'Никого не нашлось':'На сегодня всё'}</h2><p>${fActive()?'Попробуйте расширить фильтры — рядом есть ещё люди.':'Вы посмотрели все анкеты. Загляните позже.'}</p>
    ${fActive()?`<button class="btn pri tap" data-a="reset">Сбросить фильтры</button>`:D.passed.length?`<button class="btn glass tap" data-a="again">${ic('rotate-ccw')}Показать пропущенных</button>`:''}</div></section>`;
  if(!keep)feed.scrollTop=0;$('#fdot').hidden=!fActive();$('#rewind').style.opacity=D.history.length?1:.55}
const cardOf=el=>el.closest('.card[data-id]');
function showPhoto(ph,i){const imgs=$$('img',ph),n=imgs.length;i=clamp(i,0,n-1);
  if(+ph.dataset.i===i){if(!RM())ph.animate([{transform:'translateX(0)'},{transform:`translateX(${i?-8:8}px)`},{transform:'translateX(0)'}],{duration:220,easing:'ease-out'});return}
  ph.dataset.i=i;imgs.forEach((im,k)=>im.classList.toggle('on',k===i));$$('.bars i',ph.closest('.card')).forEach((b,k)=>b.classList.toggle('on',k===i));hapticSel()}
function burst(host,x,y){if(RM())return;const d=document.createElement('div');d.className='burst';d.style.left=x+'px';d.style.top=y+'px';
  d.innerHTML='<svg viewBox="0 0 24 24"><use href="#i-heart"/></svg>';host.appendChild(d);setTimeout(()=>d.remove(),850)}
/* касания по фото: тап — листать фото, двойной тап — лайк, свайп вбок — лайк/пропуск */
let sd=null,lastTap=0,tapT=null;
feed.addEventListener('pointerdown',e=>{const ph=e.target.closest('.ph');if(!ph)return;sd={ph,c:cardOf(ph),x:e.clientX,y:e.clientY,t:Date.now(),mode:null,dx:0}},{passive:true});
feed.addEventListener('pointermove',e=>{if(!sd)return;const dx=e.clientX-sd.x,dy=e.clientY-sd.y;
  if(!sd.mode){if(Math.abs(dy)>10&&Math.abs(dy)>Math.abs(dx)){sd.mode='v';return}if(Math.abs(dx)>12&&Math.abs(dx)>Math.abs(dy)*1.2){sd.mode='h';sd.c.classList.add('drag');sd.c.style.willChange='transform'}else return}
  if(sd.mode!=='h')return;sd.dx=dx;
  sd.c.style.transform=`translateX(${dx}px) rotate(${dx/22}deg)`;
  $('.stamp.y',sd.c).style.opacity=clamp(dx/90,0,1);$('.stamp.n',sd.c).style.opacity=clamp(-dx/90,0,1)},{passive:true});
feed.addEventListener('pointercancel',()=>{if(sd&&sd.mode==='h')resetDrag(sd.c);sd=null});
function resetDrag(c){c.classList.remove('drag');c.style.transition='transform .45s var(--spring)';c.style.transform='';c.style.willChange='';
  $$('.stamp',c).forEach(s=>s.style.opacity=0);setTimeout(()=>c.style.transition='',460)}
feed.addEventListener('pointerup',e=>{if(!sd)return;const s=sd;sd=null;
  if(s.mode==='h'){const p=byId(s.c.dataset.id);if(s.dx>90)like(p,s.c,{dir:1});else if(s.dx<-90)pass(p,s.c,-1);else resetDrag(s.c);return}
  if(s.mode||Date.now()-s.t>500)return;
  const t=Date.now(),r=s.ph.getBoundingClientRect(),cx=e.clientX-r.left,cy=e.clientY-r.top;
  if(t-lastTap<280){clearTimeout(tapT);lastTap=0;burst(s.c,cx,cy);like(byId(s.c.dataset.id),s.c,{dbl:1});return}
  lastTap=t;clearTimeout(tapT);tapT=setTimeout(()=>showPhoto(s.ph,+s.ph.dataset.i+(cx<r.width/2?-1:1)),230)});
feed.addEventListener('click',e=>{const b=e.target.closest('[data-a]');if(!b)return;const a=b.dataset.a;
  if(a==='reset'){F={...DEF_F};store.set('filters',F);renderFeed();return}
  if(a==='again'){D.passed=[];D.history=[];saveD();renderFeed();return}
  const c=cardOf(b),p=byId(c.dataset.id);
  if(a==='like'){const r=c.getBoundingClientRect();burst(c,r.width/2,r.height*.42);like(p,c,{})}
  if(a==='pass')pass(p,c,-1);if(a==='report')reportSheet(p,c)});
function flyOut(c,dir,cls){c.classList.remove('drag');c.classList.add('out');
  c.style.transform=dir?`translateX(${dir*130}%) rotate(${dir*16}deg)`:'translateY(-6%) scale(.95)';
  setTimeout(()=>{c.remove();$('#rewind').style.opacity=D.history.length?1:.55;if(!$('.card[data-id]',feed))renderFeed(true)},RM()?0:380)}
function like(p,c,o={}){if(!p||D.liked.includes(p.id)||c._busy)return;c._busy=1;haptic('medium');
  D.liked.push(p.id);D.likedAt[p.id]=Date.now();
  const btn=$('.act.like',c);btn&&btn.classList.add('done');
  const mutual=D.likedMe.some(([id])=>id===p.id);
  if(mutual){D.matches[p.id]=Date.now();D.chats[p.id]=D.chats[p.id]||{unread:0,msgs:[]}}
  saveD();badges();setTimeout(()=>{flyOut(c,o.dir||0);if(mutual)showMatch(p)},o.dir?0:o.dbl?600:380)}
function pass(p,c,dir){if(c._busy)return;c._busy=1;haptic();D.passed.push(p.id);D.history.push(p.id);if(D.history.length>20)D.history.shift();saveD();flyOut(c,dir)}
$('#rewind').addEventListener('click',()=>{if(!D.premium){premiumSheet('rewind');return}
  const id=D.history.pop();if(!id){toast('Нечего возвращать');return}D.passed=D.passed.filter(x=>x!==id);saveD();renderFeed(true);
  const c=$(`.card[data-id="${id}"]`,feed);c&&feed.insertBefore(c,feed.firstChild);feed.scrollTop=0;toast('Анкета возвращена')});

/* «Это пара!» */
function showMatch(p){const m=$('#match');haptic('heavy');hapticNote('success');
  m.innerHTML=`<div><div class="pair2"><img src="${ME.photos[0]||MY_PH}" alt="Вы"><img src="${thumb(p)}" alt="${esc(p.name)}"><span class="hh">${ic('heart')}</span></div>
    <h2>Это пара!</h2><p>Вы и ${esc(p.name)} понравились друг другу</p>
    <button class="btn pri tap" id="mGo">${ic('message-circle')}Написать ${fem(p)?'ей':'ему'}</button><button class="btn glass photo tap" id="mNo">Смотреть дальше</button></div>`;
  requestAnimationFrame(()=>m.classList.add('on'));tgBack();
  $('#mGo').onclick=()=>{m.classList.remove('on');openChat(p.id)};$('#mNo').onclick=()=>{m.classList.remove('on');tgBack()}}

/* =========================================================
   ИНТЕРЕСЫ: 50 в 7 группах, поиск, счётчики, сворачивание
   ========================================================= */
function interestPicker(host,sel,{limit=0,onChange=()=>{},title=''}={}){
  const open=new Set([INTERESTS[0].id,...INTERESTS.filter(g=>g.items.some(t=>sel.includes(t))).map(g=>g.id)]);let q='';
  const cnt=()=>limit?`Выбрано <b>${sel.length}</b> из ${limit}`:sel.length?`Выбрано <b>${sel.length}</b>`:'Любые';
  host.classList.add('ipick');
  host.innerHTML=`<div class="ihead"><label class="sfield glass flat">${ic('search')}<input type="search" placeholder="Найти интерес" aria-label="Поиск по интересам" inputmode="search" enterkeyhint="search" autocomplete="off"></label><span class="icount">${cnt()}</span></div><div class="igrps"></div>`;
  const box=$('.igrps',host),inp=$('input',host);
  function hlName(t){if(!q)return esc(t);const n=NORM(t),ix=n.indexOf(q);return ix<0?esc(t):esc(t.slice(0,ix))+`<mark>${esc(t.slice(ix,ix+q.length))}</mark>`+esc(t.slice(ix+q.length))}
  function draw(){let h='';
    INTERESTS.forEach(g=>{const items=q?g.items.filter(t=>NORM(t).includes(q)):g.items;if(!items.length)return;const n=g.items.filter(t=>sel.includes(t)).length;const isOpen=q||open.has(g.id);
      h+=`<div class="igrp glass flat${isOpen?' open':''}" data-g="${g.id}"><button class="tap" type="button" aria-expanded="${!!isOpen}"><span class="gi">${ic(g.icon)}</span><span class="grow">${g.title}</span><span class="gc${n?' has':''}">${n||''}</span>${ic('chevron-right','class="i chev"')}</button>
        <div class="chips">${items.map(t=>`<button class="chip tap${sel.includes(t)?' on':''}" type="button" data-t="${esc(t)}" aria-pressed="${sel.includes(t)}"><span>${hlName(t)}</span></button>`).join('')}</div></div>`});
    box.innerHTML=h||`<p class="muted" style="text-align:center;margin:18px 0">Ничего не найдено</p>`}
  draw();
  inp.addEventListener('input',debounce(()=>{q=NORM(inp.value.trim());draw()},100));
  box.addEventListener('click',e=>{const chip=e.target.closest('[data-t]');
    if(chip){const t=chip.dataset.t;
      if(sel.includes(t))sel.splice(sel.indexOf(t),1);
      else{if(limit&&sel.length>=limit){haptic('rigid');hapticNote('warning');toast(`Можно выбрать до ${limit} интересов`);chip.animate&&!RM()&&chip.animate([{transform:'translateX(0)'},{transform:'translateX(-5px)'},{transform:'translateX(5px)'},{transform:'translateX(0)'}],{duration:240});return}sel.push(t)}
      hapticSel();const on=sel.includes(t);chip.classList.toggle('on',on);chip.setAttribute('aria-pressed',on);
      const g=chip.closest('.igrp'),gd=INTERESTS.find(x=>x.id===g.dataset.g),n=gd.items.filter(x=>sel.includes(x)).length,gc=$('.gc',g);gc.textContent=n||'';gc.classList.toggle('has',!!n);
      $('.icount',host).innerHTML=cnt();onChange(sel);return}
    const hb=e.target.closest('.igrp>button');if(hb&&!q){const g=hb.parentNode,id=g.dataset.g;open.has(id)?open.delete(id):open.add(id);g.classList.toggle('open');hb.setAttribute('aria-expanded',g.classList.contains('open'));hapticSel()}});
}

/* =========================================================
   ФИЛЬТРЫ
   ========================================================= */
$('#openFilters').addEventListener('click',()=>{const f=JSON.parse(JSON.stringify(F));
  const cnt=()=>P.filter(p=>fits(p,f)).length;
  openSheet('Фильтры',`<div class="sec"><div class="lbl2">Возраст<b id="fa"></b></div>
    <div class="range"><div class="tr"></div><div class="fl" id="ff"></div><input type="range" min="18" max="60" value="${f.amin}" id="amin" aria-label="Возраст от"><input type="range" min="18" max="60" value="${f.amax}" id="amax" aria-label="Возраст до"></div></div>
  <div class="sec"><div class="lbl2">Расстояние<b id="fd"></b></div><div class="range"><div class="tr"></div><div class="fl" id="fdf" style="left:0"></div><input type="range" min="1" max="200" value="${f.dist}" id="dist" aria-label="Расстояние"></div></div>
  <div class="sec"><div class="lbl2">Кого показывать</div><div class="seg" id="fg" role="radiogroup">${segHTML([['f','Женщин'],['m','Мужчин'],['all','Всех']],f.gender)}</div></div>
  <div class="sec"><div class="lbl2">Город</div><div class="seg" id="fc" role="radiogroup">${segHTML([['any','Любой'],['mine',esc(cityName(S.city))]],f.city)}</div>
    <p class="note" style="margin:8px 4px 0">Свой город меняется в «Настройки → Данные → Город».</p></div>
  <div class="sec group"><label class="row"><span class="grow">Только в сети</span><input type="checkbox" class="sw" id="fo" ${f.online?'checked':''}></label></div>
  <div class="sec"><div class="lbl2">Интересы</div><div id="fi"></div></div>`,
  `<button class="btn glass flat tap" id="fr">Сбросить</button><button class="btn pri tap" id="fs"></button>`);
  const upd=()=>{const a=$('#amin'),b=$('#amax');f.amin=+a.value;f.amax=+b.value;
    if(f.amin>f.amax-1){if(document.activeElement===a){f.amin=f.amax-1;a.value=f.amin}else{f.amax=f.amin+1;b.value=f.amax}}
    $('#fa').textContent=f.amin+'–'+(f.amax>=60?'60+':f.amax);const L=(f.amin-18)/42*100,R=(f.amax-18)/42*100;$('#ff').style.left=L+'%';$('#ff').style.width=(R-L)+'%';
    f.dist=+$('#dist').value;$('#fd').textContent=f.dist>=200?'любое':'до '+f.dist+' км';$('#fdf').style.width=(f.dist-1)/199*100+'%';
    const n=cnt();$('#fs').textContent=n?`Показать ${n} ${plural(n,'анкету','анкеты','анкет')}`:'Нет анкет';$('#fs').disabled=!n};
  upd();['amin','amax','dist'].forEach(id=>$('#'+id).addEventListener('input',upd));
  bindSeg($('#fg'),k=>{f.gender=k;upd()});bindSeg($('#fc'),k=>{f.city=k;upd()});
  $('#fo').onchange=e=>{f.online=e.target.checked;hapticSel();upd()};
  interestPicker($('#fi'),f.tags,{onChange:upd});
  $('#fr').onclick=()=>{haptic();F={...DEF_F};store.set('filters',F);closeSheet();renderFeed();toast('Фильтры сброшены')};
  $('#fs').onclick=()=>{F=f;store.set('filters',F);closeSheet();renderFeed();haptic()}});

/* =========================================================
   ЖАЛОБА / БЛОКИРОВКА
   ========================================================= */
function reportSheet(p,c,fromChat){
  const R=['Фейковая анкета','Неприемлемые фото','Оскорбления или угрозы','Спам или реклама','Похоже на несовершеннолетнего','Другое'];
  openSheet(`Пожаловаться на ${esc(p.name)}`,`<p class="muted" style="margin:0 4px 12px;line-height:1.4">${fem(p)?'Она':'Он'} не узнает о жалобе. Анкета сразу скроется из вашей ленты.</p>
    <div class="group">${R.map((r,i)=>`<button class="opt tap" data-r="${i}">${r}</button>`).join('')}</div>
    <div class="group" style="margin-top:12px"><button class="opt tap red" data-r="block">${ic('ban')}Заблокировать</button></div>`);
  $('.sh-b',sheet).onclick=e=>{const b=e.target.closest('[data-r]');if(!b)return;
    if(b.dataset.r==='block'){block(p.id);closeSheet();toast(`${p.name} ${fem(p)?'заблокирована':'заблокирован'}`)}
    else{D.reports.push({id:p.id,reason:R[b.dataset.r],at:Date.now()});D.hidden.push(p.id);saveD();closeSheet();toast('Спасибо. Жалоба отправлена, анкета скрыта')}
    hapticNote('success');if(c)flyOut(c,-1);if(fromChat&&overlays.includes('chat'))closeOverlay();badges()}}
function block(id){if(!D.blocked.includes(id))D.blocked.push(id);delete D.matches[id];saveD();badges()}

/* =========================================================
   СИМПАТИИ
   ========================================================= */
let likesTab='in';
function badges(){const nl=D.likedMe.filter(([id])=>!D.blocked.includes(id)&&!D.hidden.includes(id)&&!D.matches[id]).length;
  const nc=Object.entries(D.chats).reduce((s,[id,c])=>s+(D.blocked.includes(+id)||!D.matches[id]?0:c.unread||0),0);
  const set=(v,n)=>$$(`.nb-t[data-v="${v}"] .nb`,nav).forEach(b=>{b.hidden=!n;b.textContent=n>99?'99+':n});
  set('likes',nl);set('chats',nc);
  $('.nrow [data-v=likes]').setAttribute('aria-label','Симпатии'+(nl?`, новых: ${nl}`:''));$('.nrow [data-v=chats]').setAttribute('aria-label','Чаты'+(nc?`, непрочитанных: ${nc}`:''))}
function renderLikes(){const box=$('#likesBox');
  const mt=Object.entries(D.matches).filter(([id])=>!D.blocked.includes(+id)&&byId(id)).sort((a,b)=>b[1]-a[1]);
  const inn=D.likedMe.filter(([id])=>!D.blocked.includes(id)&&!D.hidden.includes(id)&&byId(id)).sort((a,b)=>b[1]-a[1]);
  const out=D.liked.filter(id=>!D.blocked.includes(id)&&byId(id)).map(id=>[id,D.likedAt[id]||Date.now()]).sort((a,b)=>b[1]-a[1]);
  const st=id=>D.matches[id]?'<span class="st mu">Взаимно</span>':'';
  let grid;
  if(likesTab==='in')grid=inn.length?inn.map(([id,at],i)=>{const p=byId(id),lock=!D.premium&&!D.matches[id]&&i>0;
    return`<button class="lc tap ${lock?'locked':'hasb'}" data-id="${id}" data-lock="${lock?1:''}"><img src="${thumb(p)}" alt="" decoding="async" loading="lazy">${lock?`<span class="lk glass photo">${ic('lock')}</span>`:st(id)}
      <span class="cap glass photo"><b>${lock?'Кто-то рядом':esc(p.name)+', '+p.age}</b><small>${lock?'Откройте с Premium':'лайк '+rel(at)}</small></span>
      ${lock?'':D.matches[id]?`<span class="lb glass photo">${ic('message-circle')}</span>`:`<span class="lb hl">${ic('heart')}</span>`}</button>`}).join('')
    :`<p class="muted" style="grid-column:1/-1;text-align:center;padding:30px 10px">Пока никто не лайкнул. Заполните профиль — так вас увидят чаще.</p>`;
  else grid=out.length?out.map(([id,at])=>{const p=byId(id);return`<button class="lc tap" data-id="${id}"><img src="${thumb(p)}" alt="" decoding="async" loading="lazy">${D.matches[id]?st(id):'<span class="st glass photo">Ждём ответа</span>'}
      <span class="cap glass photo"><b>${esc(p.name)}, ${p.age}</b><small>вы лайкнули ${rel(at)}</small></span></button>`}).join('')
    :`<p class="muted" style="grid-column:1/-1;text-align:center;padding:30px 10px">Здесь появятся те, кого вы лайкнули в ленте.</p>`;
  const locked=!D.premium&&inn.filter(([id])=>!D.matches[id]).length>1;
  box.innerHTML=`<h1>Симпатии</h1>
  ${mt.length?`<h3 style="margin-top:0">Пары · ${mt.length}</h3><div class="pairs">${mt.map(([id])=>{const p=byId(id);return`<button class="pair tap" data-chat="${id}" aria-label="Чат: ${esc(p.name)}"><img src="${thumb(p)}" alt=""><span>${esc(shortName(p))}</span></button>`}).join('')}</div>`:''}
  ${locked&&likesTab==='in'?`<button class="pbanner glass strong tap" data-prem><span class="pi">${ic('eye')}</span><span class="grow"><b>Узнайте, кто вас лайкнул</b><small>Все симпатии — в ${esc(APP_NAME)} Premium</small></span>${ic('chevron-right','class="i chev" style="color:var(--mute);width:18px;height:18px"')}</button>`:''}
  <div class="seg" id="likeSeg" role="radiogroup">${segHTML([['in',`Вас лайкнули · ${inn.length}`],['out',`Вы лайкнули · ${out.length}`]],likesTab)}</div>
  <div class="grid">${grid}</div>`;
  segFix(false);bindSeg($('#likeSeg'),k=>{likesTab=k;renderLikes()})}
$('#likesBox').addEventListener('click',e=>{
  if(e.target.closest('[data-prem]'))return premiumSheet('likes');
  const ch=e.target.closest('[data-chat]');if(ch)return openChat(+ch.dataset.chat);
  const c=e.target.closest('.lc');if(!c)return;const id=+c.dataset.id,p=byId(id);
  if(c.dataset.lock)return premiumSheet('likes');
  if(D.matches[id])return openChat(id);
  profileSheet(p,likesTab==='in')});
function profileSheet(p,canLike){
  openSheet(`${esc(p.name)}, ${p.age}`,`<div class="hero" style="aspect-ratio:3/3.4"><img src="${p.ph[0]}" alt="" decoding="async"></div>
    <p class="muted" style="margin:12px 4px 4px">${esc(cityName(p.city))}${near(p)?' · '+p.km+' км':''} · ${esc(p.job)}</p><p style="margin:0 4px 12px;line-height:1.4">${esc(p.bio)}</p>
    <div class="chips">${p.tags.map(t=>`<span class="chip glass flat${ME.tags.includes(t)?' common':''}">${esc(t)}</span>`).join('')}</div>`,
    canLike&&!D.liked.includes(p.id)?`<button class="btn glass flat tap" id="psN">${ic('x')}Пропустить</button><button class="btn pri tap" id="psY">${ic('heart')}Лайк в ответ</button>`:`<button class="btn glass flat tap w" data-c>Закрыть</button>`);
  const y=$('#psY'),n=$('#psN');
  if(y)y.onclick=()=>{D.liked.push(p.id);D.likedAt[p.id]=Date.now();D.matches[p.id]=Date.now();D.chats[p.id]=D.chats[p.id]||{unread:0,msgs:[]};saveD();closeSheet();badges();renderLikes();renderFeed(true);setTimeout(()=>showMatch(p),250)};
  if(n)n.onclick=()=>{D.hidden.push(p.id);saveD();closeSheet();badges();renderLikes()}}

/* =========================================================
   PREMIUM (демо: оплата не подключена)
   ========================================================= */
let plan=1;
function premiumSheet(why){const PL=[['1 неделя','149 ⭐','≈ 21 ⭐ в день'],['1 месяц','399 ⭐','Популярный · экономия 38%'],['3 месяца','899 ⭐','Выгоднее всего · экономия 54%']];
  const perks=[['eye','Кто вас лайкнул','Все симпатии без размытия'],['undo-2','Вернуть анкету','Если пропустили случайно'],['zap','Больше лайков','Без дневного лимита'],['star','Приоритет в ленте','Вас видят раньше других'],['sliders-horizontal','Расширенные фильтры','Интересы, онлайн и не только']];
  const head={rewind:'Вернуть анкету можно с Premium',likes:'Посмотрите, кто вас лайкнул'}[why]||`${esc(APP_NAME)} Premium`;
  openSheet('',`<div class="pmhead"><div class="logo">${ic('crown')}</div><h2>${head}</h2><p>${D.premium?'Подписка активна (тестовый режим)':'Знакомьтесь быстрее и не упускайте симпатии'}</p></div>
    <div style="margin:12px 0 10px">${perks.map(([i,a,b])=>`<div class="perk"><span class="pi">${ic(i)}</span><span><b>${a}</b><small>${b}</small></span></div>`).join('')}</div>
    <div id="plans">${PL.map(([a,pr,s],i)=>`<button class="plan glass flat tap${i===plan?' on':''}" data-p="${i}"><span class="grow"><b>${a}</b><small>${s}</small></span><span class="prc">${pr}</span></button>`).join('')}</div>
    <p class="note" id="payNote" style="margin:10px 4px 0">Оплата — через Telegram Stars внутри Telegram. Подписка продлевается вручную, без автосписаний.</p>`,
    `<button class="btn pri tap w" id="buy">${D.premium?'Premium уже активен':'Оплатить в Telegram'}</button>`);
  $('#plans').onclick=e=>{const b=e.target.closest('[data-p]');if(!b)return;plan=+b.dataset.p;hapticSel();$$('#plans .plan').forEach(x=>x.classList.toggle('on',x===b))};
  $('#buy').onclick=()=>{if(D.premium){closeSheet();return}hapticNote('warning');
    $('#payNote').innerHTML='<b style="color:var(--acc-ink)">Оплата пока недоступна.</b> Она откроется внутри Telegram, когда будут подключены бот и сервер счетов. Ничего не списано.'}}

/* =========================================================
   ЧАТЫ
   ========================================================= */
let cq='';
function renderChats(){const box=$('#chatsBox');
  if(!$('#cq',box)){box.innerHTML=`<h1>Чаты</h1><label class="sfield glass strong" style="margin-bottom:12px">${ic('search')}<input id="cq" type="search" placeholder="Поиск по имени и сообщениям" aria-label="Поиск по имени и сообщениям" inputmode="search" enterkeyhint="search" autocomplete="off"></label><div id="clist"></div>`;
    $('#cq').addEventListener('input',debounce(e=>{cq=NORM(e.target.value.trim());renderChats()},120));
    $('#clist').addEventListener('click',e=>{const b=e.target.closest('[data-id]');b&&openChat(+b.dataset.id)})}
  const items=Object.entries(D.chats).filter(([id])=>D.matches[id]&&!D.blocked.includes(+id)&&byId(id)).map(([id,c])=>{const last=c.msgs[c.msgs.length-1];return{p:byId(id),c,last,at:last?last.at:D.matches[id]}})
    .filter(x=>!cq||NORM(x.p.name).includes(cq)||x.c.msgs.some(m=>NORM(m.t).includes(cq))).sort((a,b)=>b.at-a.at);
  $('#clist').innerHTML=items.length?`<div class="group glass strong">${items.map(({p,c,last,at})=>`<button class="ci tap" data-id="${p.id}"><img class="av" src="${thumb(p)}" alt="" decoding="async">
    <span class="grow"><span class="t1"><span>${esc(p.name)}</span><time>${shortT(at)}</time></span>
    <span class="t2">${last?`<span>${last.me?'Вы: ':''}${esc(last.t)}</span>`:`<span class="new">Новая пара · напишите первым</span>`}${c.unread?`<i class="ub">${c.unread}</i>`:last&&last.me?`<span style="color:${last.read?'var(--acc-ink)':'var(--mute)'}">${ic(last.read?'check-check':'check')}</span>`:''}</span></span></button>`).join('')}</div>`
    :`<div class="empty" style="padding:50px 20px"><div><div class="big glass">${ic(cq?'search-x':'message-circle')}</div><h2>${cq?'Ничего не найдено':'Пока нет чатов'}</h2><p>${cq?'Попробуйте другое имя или слово':'Взаимные лайки появятся здесь — и можно будет написать'}</p></div></div>`}

/* =========================================================
   ДИАЛОГ
   ========================================================= */
let cur=null,typing=null;
const msgs=$('#msgs'),msgIn=$('#msgIn'),sendBtn=$('#sendBtn');
const chatOpen=id=>cur===id&&overlays.includes('chat');
function openChat(id){const p=byId(id);if(!p)return;closeSheet();cur=id;
  const c=D.chats[id]=D.chats[id]||{unread:0,msgs:[]};c.unread=0;saveD();badges();
  $('#chatWho').innerHTML=`<img src="${thumb(p)}" alt=""><span><b>${esc(p.name)}</b><small>${p.on?'в сети':(fem(p)?'была':'был')+' недавно'}</small></span>`;
  msgIn.value=store.get('draft:'+id,'');syncSend();
  closeSearch(true);renderMsgs(true);openOverlay('chat');guardClose()}
$('#chatWho').addEventListener('click',()=>{const p=byId(cur);p&&profileSheet(p,false)});

/* поиск по сообщениям: с первой буквы, без учёта регистра, «е» = «ё» */
const SR={q:'',n:0,i:-1};let hitK=0;
function hlText(t){if(!SR.q)return esc(t);const n=NORM(t),L=SR.q.length;let out='',pos=0,ix;
  while((ix=n.indexOf(SR.q,pos))>-1){out+=esc(t.slice(pos,ix))+`<mark class="hl${hitK===SR.i?' cur':''}" data-k="${hitK}">${esc(t.slice(ix,ix+L))}</mark>`;hitK++;pos=ix+L}
  return out+esc(t.slice(pos))}
function renderMsgs(jump){const p=byId(cur),c=D.chats[cur];if(!p||!c)return;let h='',lastDay='';hitK=0;
  if(!c.msgs.length)h=`<div class="cempty"><img src="${thumb(p)}" alt=""><h2 style="margin:0 0 6px;font-size:22px">У вас пара: ${esc(p.name)}</h2><p class="muted" style="margin:0">${new Date(D.matches[cur]||Date.now()).toLocaleDateString('ru-RU',{day:'numeric',month:'long'})}. Начните с чего-нибудь из ${fem(p)?'её':'его'} профиля:</p>
    <div class="chips">${[`Привет, ${shortName(p)}! 👋`,`${p.tags[0]} — это давно?`,'Как проходит день?'].map(s=>`<button class="chip glass flat tap" data-ice="${esc(s)}">${esc(s)}</button>`).join('')}</div></div>`;
  c.msgs.forEach(m=>{const dl=dayLbl(m.at);if(dl!==lastDay){h+=`<div class="day glass">${dl}</div>`;lastDay=dl}
    h+=`<div class="m ${m.me?'out':'in'}${m._new?' new':''}" data-mid="${m.id}"><span class="tx">${hlText(m.t)}</span><span class="tm">${hm(m.at)}${m.me?(m.read?' ✓✓':' ✓'):''}</span></div>`;delete m._new});
  if(typing===cur)h+='<div class="typing" aria-label="печатает"><i></i><i></i><i></i></div>';
  const nearBottom=msgs.scrollHeight-msgs.scrollTop-msgs.clientHeight<120;msgs.innerHTML=h;
  if(SR.q){SR.n=hitK;updCount()}else if(jump||nearBottom)msgs.scrollTop=msgs.scrollHeight}
function updCount(){$('#sCount').textContent=!SR.q?'Введите слово для поиска':SR.n?`${SR.i+1} из ${SR.n}`:'Ничего не найдено';
  $('#sUp').disabled=!SR.n||SR.i<=0;$('#sDn').disabled=!SR.n||SR.i>=SR.n-1}
function goHit(i,smooth=true){if(!SR.n)return;SR.i=clamp(i,0,SR.n-1);
  $$('mark.cur',msgs).forEach(m=>m.classList.remove('cur'));const el=$(`mark[data-k="${SR.i}"]`,msgs);updCount();if(!el)return;el.classList.add('cur');
  const r=el.getBoundingClientRect(),br=msgs.getBoundingClientRect();
  msgs.scrollBy({top:r.top-br.top-br.height/2+r.height/2,behavior:smooth&&!RM()?'smooth':'auto'})}
function runSearch(){SR.q=NORM($('#csIn').value.trim());SR.i=-1;
  if(!SR.q){SR.n=0;renderMsgs(true);updCount();return}
  let n=0;D.chats[cur].msgs.forEach(m=>{const s=NORM(m.t);let p=0,ix;while((ix=s.indexOf(SR.q,p))>-1){n++;p=ix+SR.q.length}});
  SR.n=n;SR.i=n-1;renderMsgs(false);updCount();goHit(SR.i,false)} // первое совпадение — самое новое, ↑ — к более старым
function openSearch(){$('#v-chat').classList.add('searching');$('#csIn').value='';SR.q='';SR.n=0;SR.i=-1;updCount();setTimeout(()=>$('#csIn').focus(),40);tgBack()}
function closeSearch(silent){const v=$('#v-chat'),was=v.classList.contains('searching');v.classList.remove('searching');const had=!!SR.q;
  SR.q='';SR.n=0;SR.i=-1;$('#csIn').value='';if(was)$('#csIn').blur();if(!silent&&had)renderMsgs(true);tgBack()}
$('#chatSearch').addEventListener('click',openSearch);
$('#csClose').addEventListener('click',()=>closeSearch());
$('#csIn').addEventListener('input',runSearch);
$('#csIn').addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();goHit(SR.i-1<0?SR.n-1:SR.i-1)}});
$('#sUp').addEventListener('click',()=>{goHit(SR.i-1);hapticSel()});
$('#sDn').addEventListener('click',()=>{goHit(SR.i+1);hapticSel()});

/* отправка */
function syncSend(){const has=!!msgIn.value.trim();sendBtn.classList.toggle('go',has);sendBtn.setAttribute('aria-label',has?'Отправить':'Записать голосовое');
  msgIn.style.height='auto';if(msgIn.value)msgIn.style.height=Math.min(130,msgIn.scrollHeight)+'px'}
msgIn.setAttribute('enterkeyhint',FINE?'send':'enter');
msgIn.addEventListener('input',()=>{syncSend();if(cur)store.set('draft:'+cur,msgIn.value);guardClose()});
msgIn.addEventListener('keydown',e=>{if(FINE&&e.key==='Enter'&&!e.shiftKey&&!e.isComposing){e.preventDefault();send()}});
msgIn.addEventListener('focus',()=>setTimeout(()=>msgs.scrollTop=msgs.scrollHeight,280));
$('#composer').addEventListener('submit',e=>{e.preventDefault();send()});
sendBtn.addEventListener('pointerdown',e=>{if(msgIn.value.trim())e.preventDefault()}); // клавиатура не закрывается
msgs.addEventListener('click',e=>{const b=e.target.closest('[data-ice]');if(b){msgIn.value=b.dataset.ice;syncSend();msgIn.focus()}});
let sending=false;
function send(){unlockAudio();const t=msgIn.value.trim();if(!t){toast('Голосовые сообщения заработают после подключения сервера');return}
  if(sending)return;sending=true;setTimeout(()=>sending=false,300);
  const c=D.chats[cur],id=cur;c.msgs.push({id:(c.msgs.at(-1)?.id||0)+1,me:1,t:t.slice(0,2000),at:Date.now(),read:0,_new:1});saveD();
  msgIn.value='';store.del('draft:'+id);syncSend();renderMsgs(true);haptic();guardClose();
  clearTimeout(c._t);c._t=setTimeout(()=>demoReply(id),1200+Math.random()*1200)}
const REPL=['Ха, согласна 😄','Звучит классно! Расскажи подробнее','А ты чем любишь заниматься по выходным?','Давай! Когда тебе удобно?','Интересно 🙂','Слушай, а какой у тебя любимый фильм?','Ёлки, я как раз об этом думала!'];
function demoReply(id){const c=D.chats[id];if(!c||D.blocked.includes(id)||!D.matches[id])return;c.msgs.forEach(m=>{if(m.me)m.read=1});typing=id;if(chatOpen(id))renderMsgs();
  setTimeout(()=>{typing=null;if(!D.chats[id])return;const t=REPL[Math.random()*REPL.length|0];c.msgs.push({id:(c.msgs.at(-1)?.id||0)+1,me:0,t,at:Date.now(),_new:1});
    if(!chatOpen(id)){c.unread=(c.unread||0)+1;badges();if(tab==='chats')renderChats();const p=byId(id);if(S.nMsg)notify(p,p.name,S.nPreview?t:'Новое сообщение',()=>openChat(id))}
    else renderMsgs();saveD()},1500)}
$('#chatMore').addEventListener('click',async e=>{const p=byId(cur);if(!p)return;
  const o=await openPop(e.currentTarget,[{k:'s',icon:'search',label:'Поиск по сообщениям'},{k:'p',icon:'user',label:'Смотреть профиль'},{k:'u',icon:'user-x',label:'Удалить пару'},'-',
    {k:'r',icon:'flag',label:'Пожаловаться',red:1},{k:'b',icon:'ban',label:'Заблокировать',red:1}]);
  if(o==='s')setTimeout(openSearch,120);
  if(o==='p')profileSheet(p,false);
  if(o==='u')confirmSheet('Удалить пару?',`Переписка с ${esc(p.name)} исчезнет у вас обоих.`,'Удалить',()=>{delete D.matches[p.id];delete D.chats[p.id];D.hidden.push(p.id);saveD();badges();closeOverlay();toast('Пара удалена')});
  if(o==='r')reportSheet(p,null,true);
  if(o==='b'){block(p.id);closeOverlay();toast(`${p.name} ${fem(p)?'заблокирована':'заблокирован'}`)}});

/* =========================================================
   ВЫБОР ГОРОДА: только cities.js, поиск по названию, прозвищу и региону;
   длинный список рендерится частями
   ========================================================= */
let cityQ='',cityDone=null,cityTok=0;
const BIG=CITIES.filter(c=>c.pop>=1e6).sort((a,b)=>b.pop-a.pop);
const REST=CITIES.filter(c=>c.pop<1e6).sort((a,b)=>a.name.localeCompare(b.name,'ru'));
function cityRow(c,q){const sel=c.id===+S.city;let name=esc(c.name);
  if(q){const ix=c.k.indexOf(q);if(ix>-1)name=esc(c.name.slice(0,ix))+`<mark class="hl">${esc(c.name.slice(ix,ix+q.length))}</mark>`+esc(c.name.slice(ix+q.length))}
  return`<button class="crow tap${sel?' sel':''}" role="option" aria-selected="${sel}" data-city="${c.id}"><span class="grow"><b>${name}</b><small>${esc(c.reg)}</small></span>${sel?ic('check','class="i ck"'):''}</button>`}
function scoreCity(c,q){if(c.k.startsWith(q))return 0;if(c.k.split(/[\s-]/).some(w=>w.startsWith(q)))return 1;
  if(c.kn&&c.kn.split(/,\s*/).some(w=>w.startsWith(q)))return 2;if(c.k.includes(q))return 3;if(c.kn&&c.kn.includes(q))return 4;if(c.kr.split(/[\s()-]/).some(w=>w.startsWith(q)))return 5;return -1}
function renderCities(){const box=$('#cityList'),q=cityQ,tok=++cityTok;
  if(q){const R=[];for(const c of CITIES){const s=scoreCity(c,q);if(s>-1)R.push([s,c])}R.sort((a,b)=>a[0]-b[0]||b[1].pop-a[1].pop);
    box.innerHTML=R.length?`<div class="csec">Найдено: ${R.length} ${plural(R.length,'город','города','городов')}</div><div class="cgroup glass strong">${R.slice(0,200).map(([,c])=>cityRow(c,q)).join('')}</div>`
      :`<div class="empty" style="padding:50px 20px"><div><div class="big glass">${ic('map-pin')}</div><h2>Ничего не найдено</h2><p>В списке только города России. Проверьте название или попробуйте сокращение — например, «Питер» или «ЕКБ».</p></div></div>`;return}
  const groups=[];let L='',buf=[];REST.forEach(c=>{const l=c.name[0].toUpperCase();if(l!==L){if(buf.length)groups.push([L,buf]);L=l;buf=[]}buf.push(c)});if(buf.length)groups.push([L,buf]);
  const sec=([l,cs])=>`<div class="csec">${esc(l)}</div><div class="cgroup glass strong">${cs.map(c=>cityRow(c)).join('')}</div>`;
  box.innerHTML=`<div class="csec">Крупные города</div><div class="cgroup glass strong">${BIG.map(c=>cityRow(c)).join('')}</div>`+groups.slice(0,3).map(sec).join('');
  let i=3;const more=()=>{if(tok!==cityTok||i>=groups.length)return;box.insertAdjacentHTML('beforeend',groups.slice(i,i+4).map(sec).join(''));i+=4;idle(more)};idle(more)}
function openCity(done){cityDone=done||null;cityQ='';$('#cityIn').value='';$('#cityClr').hidden=true;renderCities();$('#cityList').scrollTop=0;openOverlay('city')}
$('#cityIn').addEventListener('input',debounce(e=>{cityQ=NORM($('#cityIn').value.trim());$('#cityClr').hidden=!$('#cityIn').value;renderCities();$('#cityList').scrollTop=0},120));
$('#cityIn').addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();$('#cityIn').blur()}}); // произвольный город не принимается
$('#cityClr').addEventListener('click',()=>{$('#cityIn').value='';cityQ='';$('#cityClr').hidden=true;renderCities();$('#cityIn').focus()});
$('#cityList').addEventListener('click',e=>{const b=e.target.closest('[data-city]');if(!b)return;const c=CMAP.get(+b.dataset.city);if(!c)return;
  S.city=c.id;saveSettings();haptic();$$('.crow.sel',$('#cityList')).forEach(x=>{x.classList.remove('sel');x.querySelector('.ck')?.remove()});b.classList.add('sel');
  setTimeout(()=>{closeOverlay();toast('Город: '+c.name);renderFeed(true);cityDone?cityDone():RENDER[tab]()},RM()?0:160)});

/* =========================================================
   ПРОФИЛЬ: ввод не перерисовывает форму
   ========================================================= */
let draft=null,dirty=false;
const completion=m=>{const c=[m.photos.length>=1,m.photos.length>=3,!!m.name,!!m.age,!!S.city,!!m.job,m.bio.length>=20,m.tags.length>=3];return Math.round(c.filter(Boolean).length/c.length*100)};
function heroHTML(m){return`${m.photos[0]?`<img src="${m.photos[0]}" alt="Главное фото">`:`<div class="ph0">${ic('user','style="width:60px;height:60px"')}</div>`}
  <div class="cap glass photo"><h2>${esc(m.name||'Ваше имя')}${m.age?', '+esc(m.age):''}</h2><p>${ic('map-pin')}<span>${esc(cityName(S.city))}${m.job?' · '+esc(m.job):''}</span></p></div>`}
function photosHTML(m){return m.photos.map((s,i)=>`<div class="pt tap" data-i="${i}" role="button" aria-label="Фото ${i+1}${i?'':' (главное)'}"><img src="${s}" alt="" decoding="async">${i===0?'<span class="mn glass photo">Главное</span>':''}<button class="del glass photo" data-del="${i}" aria-label="Удалить фото">${ic('x')}</button></div>`).join('')
  +(m.photos.length<6?`<label class="pt add tap" aria-label="Добавить фото">${ic('image-plus')}<input type="file" accept="image/jpeg,image/png,image/webp,image/heic" multiple hidden id="up"></label>`:'')}
function syncStats(){const m=draft,pc=completion(m);
  $('#pHero').innerHTML=heroHTML(m);$('#pPc').textContent=pc+'%';$('#pMeter').style.transform=`scaleX(${pc/100})`;$('#pPcT').textContent=pc<100?'заполните профиль':'готово';
  $('#pPhT').textContent=`Фото · ${m.photos.length} из 6`;$('#pTagT').textContent=`Интересы · ${m.tags.length} из ${MAX_INTERESTS}`}
function renderProfile(){if(!draft){draft=JSON.parse(JSON.stringify(ME));dirty=false}
  const m=draft,box=$('#profileBox'),st=box.scrollTop;
  box.innerHTML=`<h1>Профиль</h1><div class="hero" id="pHero"></div>
  <div class="comp-st glass strong"><b id="pPc" style="white-space:nowrap"></b><div class="meter"><i id="pMeter"></i></div><span class="muted" id="pPcT" style="font-size:13px;white-space:nowrap"></span></div>
  <h3 id="pPhT"></h3><div class="photos" id="phs">${photosHTML(m)}</div>
  <p class="note">Нажмите на фото, чтобы сделать его главным или переставить.</p>
  <h3>О себе</h3>
  <div class="group glass strong" id="pform">
    <label class="field" data-f="name"><span>Имя</span><input name="name" value="${esc(m.name)}" maxlength="30" placeholder="Как вас зовут" autocomplete="given-name" enterkeyhint="next"></label>
    <label class="field" data-f="age"><span>Возраст</span><input name="age" value="${esc(m.age)}" inputmode="numeric" pattern="[0-9]*" maxlength="2" placeholder="От 18 лет" enterkeyhint="next"></label>
    <button class="field tap" id="pcity" type="button" style="--ps:.99"><span>Город</span><span class="fv"><span>${esc(cityName(S.city))}</span>${ic('chevron-right')}</span></button>
    <label class="field" data-f="job"><span>Работа или учёба</span><input name="job" value="${esc(m.job)}" maxlength="50" placeholder="Например, дизайнер" enterkeyhint="next"></label>
    <label class="field" data-f="bio"><span>Пару слов о себе · ${m.bio.length}/300</span><textarea name="bio" rows="3" maxlength="300" placeholder="Что вы любите, что ищете" enterkeyhint="done">${esc(m.bio)}</textarea></label>
  </div>
  <h3 id="pTagT"></h3><div id="pTags"></div>
  <p class="note">Анкеты и переписка в этой версии демонстрационные: данные хранятся только на этом устройстве. Сервер, вход через Telegram и оплата подключаются отдельно.</p>`;
  box.scrollTop=st;syncStats();syncSave();
  interestPicker($('#pTags'),m.tags,{limit:MAX_INTERESTS,onChange:()=>{markDirty();syncStats()}})}
const LBL={name:'Имя',age:'Возраст',job:'Работа или учёба'};
$('#profileBox').addEventListener('input',e=>{const el=e.target;if(!el.name||!draft||!(el.name in LBL||el.name==='bio'))return;let v=el.value;
  if(el.name==='age'){v=v.replace(/\D/g,'');if(v!==el.value)el.value=v}
  draft[el.name]=v;const f=el.closest('.field');if(f.classList.contains('err')){f.classList.remove('err');f.firstElementChild.textContent=LBL[el.name]||''}
  if(el.name==='bio')f.firstElementChild.textContent='Пару слов о себе · '+v.length+'/300';
  markDirty();syncStats()});
$('#profileBox').addEventListener('click',e=>{
  if(e.target.closest('#pcity'))return openCity(()=>{renderProfile()});
  const d=e.target.closest('[data-del]');if(d){e.preventDefault();e.stopPropagation();draft.photos.splice(+d.dataset.del,1);markDirty();redrawPhotos();return}
  const t=e.target.closest('.pt[data-i]');if(t)photoSheet(+t.dataset.i)});
$('#profileBox').addEventListener('change',async e=>{if(e.target.id!=='up')return;const up=e.target,m=draft;
  for(const f of [...up.files].slice(0,6-m.photos.length)){if(!/^image\//.test(f.type)){toast('Можно загружать только изображения');continue}if(f.size>15e6){toast('Фото больше 15 МБ');continue}
    try{m.photos.push(await shrink(f))}catch(err){toast('Не удалось открыть фото')}}markDirty();redrawPhotos()});
function redrawPhotos(){$('#phs').innerHTML=photosHTML(draft);syncStats()}
function shrink(file){return new Promise((res,rej)=>{const u=URL.createObjectURL(file),im=new Image();im.onload=()=>{const k=Math.min(1,900/Math.max(im.width,im.height)),c=document.createElement('canvas');
  c.width=im.width*k|0;c.height=im.height*k|0;c.getContext('2d').drawImage(im,0,0,c.width,c.height);URL.revokeObjectURL(u);res(c.toDataURL('image/jpeg',.82))};im.onerror=rej;im.src=u})}
function photoSheet(i){const m=draft,n=m.photos.length;
  openSheet('Фото '+(i+1),`<div class="hero" style="aspect-ratio:3/3.4"><img src="${m.photos[i]}" alt=""></div><div class="group" style="margin-top:12px">
    ${i?`<button class="opt tap" data-o="main">${ic('star')}Сделать главным</button><button class="opt tap" data-o="l">${ic('chevron-left')}Переместить левее</button>`:''}
    ${i<n-1?`<button class="opt tap" data-o="r">${ic('chevron-right')}Переместить правее</button>`:''}
    <button class="opt tap red" data-o="d">${ic('trash-2')}Удалить</button></div>`);
  $('.sh-b',sheet).onclick=e=>{const o=e.target.closest('[data-o]')?.dataset.o;if(!o)return;const A=m.photos;
    if(o==='main')A.unshift(A.splice(i,1)[0]);if(o==='l')[A[i-1],A[i]]=[A[i],A[i-1]];if(o==='r')[A[i+1],A[i]]=[A[i],A[i+1]];if(o==='d')A.splice(i,1);
    closeSheet();markDirty();redrawPhotos()}}
function syncSave(){$('#saveBar').classList.toggle('on',dirty);$('#v-profile').classList.toggle('dirty',dirty)}
function markDirty(){dirty=true;syncSave();guardClose()}
$('#pCancel').addEventListener('click',()=>{draft=null;dirty=false;document.activeElement?.blur?.();renderProfile();guardClose()});
$('#pSave').addEventListener('pointerdown',e=>e.preventDefault()); // не терять фокус до проверки
$('#pSave').addEventListener('click',()=>{const m=draft,errs={};
  if(m.name.trim().length<2)errs.name='Имя: минимум 2 буквы';const a=+m.age;if(!a||a<18||a>99)errs.age='Возраст: от 18 лет';
  $$('#pform .field[data-f]').forEach(f=>{const k=f.dataset.f;if(errs[k]){f.classList.add('err');f.firstElementChild.textContent=errs[k]}});
  if(Object.keys(errs).length){toast('Проверьте выделенные поля');hapticNote('error');return}
  if(!m.photos.length){toast('Добавьте хотя бы одно фото');hapticNote('error');return}
  m.name=m.name.trim();ME=JSON.parse(JSON.stringify(m));
  toast(store.set('me',ME)?'Профиль сохранён':'Сохранено до перезагрузки: на устройстве мало места');
  document.activeElement?.blur?.();draft=null;dirty=false;renderProfile();renderFeed(true);hapticNote('success');guardClose()});

/* =========================================================
   НАСТРОЙКИ
   ========================================================= */
function swRow(key,label,icon,color,sub='',dis=false,id=''){return`<label class="row"><span class="ic" style="--c:${color}">${ic(icon)}</span><span class="grow">${label}${sub?`<small>${sub}</small>`:''}</span>
  <input type="checkbox" class="sw" ${id?`id="${id}"`:`data-s="${key}"`} ${(id?D.premium:S[key])?'checked':''} ${dis?'disabled':''} aria-label="${esc(label)}"></label>`}
function navRow(id,label,icon,color,val,cls=''){return`<button class="row tap ${cls}" id="${id}"><span class="ic" style="--c:${color}">${ic(icon)}</span><span class="grow">${label}</span>${val!=null?`<span class="val">${val}</span>`:''}${cls?'':ic('chevron-right','class="i chev"')}</button>`}
function renderSettings(){const box=$('#setBox'),st=box.scrollTop,nOff=!S.nOn;
  box.innerHTML=`<h1>Настройки</h1>
  <h3>Оформление</h3>
  <div class="group glass strong">
    <div class="seg-row"><div class="lbl"><span class="ic" style="--c:#5856d6">${ic('sun-moon')}</span><span>Тема</span></div>
      <div class="seg" data-seg="theme" role="radiogroup">${segHTML([['system','Как в системе'],['light',ic('sun')+'Светлая'],['dark',ic('moon')+'Тёмная']],S.theme)}</div></div>
    <div class="seg-row"><div class="lbl"><span class="ic" style="--c:#34c759">${ic('a-large-small')}</span><span>Размер шрифта в чате</span></div>
      <div class="seg" data-seg="font" role="radiogroup">${segHTML([['s','<span style="font-size:13px">A</span>','Маленький'],['m','<span style="font-size:16px">A</span>','Средний'],['l','<span style="font-size:20px">A</span>','Крупный']],S.font)}</div>
      <div class="prev"><div class="m in">Привет! Как тебе такой размер?<span class="tm">12:30</span></div><div class="m out">Отлично читается 👌<span class="tm">12:31</span></div></div></div>
    <div class="seg-row"><div class="lbl"><span class="ic" style="--c:#32ade6">${ic('droplet')}</span><span>Эффект стекла</span></div>
      <div class="seg" data-seg="glass" role="radiogroup">${segHTML([['low','Слабый'],['mid','Средний'],['high','Сильный']],S.glass)}</div></div>
    ${swRow('solid','Уменьшить прозрачность','layers','#8e8e93','Сплошной фон вместо стекла — быстрее на слабых устройствах')}
    ${swRow('navLabels','Подписи в навбаре','panel-bottom','#007aff','Названия разделов под иконками')}
  </div>
  <h3>Поведение</h3>
  <div class="group glass strong">
    ${swRow('haptic','Виброотклик','vibrate','#ff9500',CAN_HAPTIC?'Лёгкая вибрация при нажатиях':'Не поддерживается на этом устройстве',!CAN_HAPTIC)}
    ${swRow('motion','Уменьшить анимации','sparkles','#af52de','Также учитывается системная настройка')}
    ${swRow('fs','Полноэкранный режим','maximize','#007aff',CAN_FS?'Без шапки Telegram':'Доступно в Telegram на телефоне (8.0+)',!CAN_FS)}
  </div>
  <h3>Уведомления</h3>
  <div class="group glass strong">
    ${swRow('nOn','Уведомления в приложении','bell','#ff3b30')}
    ${swRow('nMsg','Новые сообщения','message-circle','#34c759','',nOff)}
    ${swRow('nLike','Новые симпатии','heart','#ff2d55','',nOff)}
    ${swRow('nSound','Звук','volume-2','#ff9500','',nOff)}
    ${swRow('nVibe','Вибрация','vibrate','#8e8e93','',nOff)}
    ${swRow('nPreview','Предпросмотр текста','eye','#5ac8fa','Показывать текст сообщения в уведомлении',nOff)}
    ${TG&&tgv('6.9')?swRow('botMsgs','Сообщения от бота','bot','#007aff','Уведомления в чате с ботом в Telegram'):''}
  </div>
  <h3>Аккаунт</h3>
  <div class="group glass strong">
    ${navRow('sPm',esc(APP_NAME)+' Premium','crown','#ff2d55',D.premium?'активен':'не подключён')}
    ${swRow('','Тестовый Premium','zap','#ff9500','Для проверки функций, без оплаты',false,'sTp')}
    ${navRow('sBl','Заблокированные','ban','#8e8e93',String(D.blocked.length))}
  </div>
  <h3>Данные</h3>
  <div class="group glass strong">
    ${navRow('sCity','Город','map-pin','#ff9500',esc(cityName(S.city)))}
    ${navRow('sClr','Очистить кэш и локальные данные','trash-2','#ff3b30',null,'danger')}
    ${navRow('sRst','Сбросить все настройки','rotate-ccw','#8e8e93',null,'danger')}
  </div>
  <h3>О приложении</h3>
  <div class="group glass strong">
    <div class="row"><span class="ic" style="--c:#ff2d55">${ic('info')}</span><span class="grow">Версия</span><span class="val">${APP_VERSION} · демо</span></div>
    ${navRow('sSup','Поддержка','life-buoy','#34c759',SUPPORT_URL?'написать':'не настроена')}
  </div>
  <p class="note">Настройки сохраняются ${CAN_CLOUD?'в облаке Telegram (CloudStorage) и на устройстве':'на этом устройстве'}. Список городов — открытая база hflabs/city (${CITIES.length} городов России, население — оценка конца 2010-х).</p>`;
  box.scrollTop=st;requestAnimationFrame(()=>segFix(false));
  $$('[data-seg]',box).forEach(g=>bindSeg(g,k=>{const key=g.dataset.seg;S[key]=k;saveSettings();applySettings(key==='theme')}))}
$('#setBox').addEventListener('change',e=>{const i=e.target;
  if(i.id==='sTp'){D.premium=i.checked;saveD();hapticSel();renderSettings();renderLikes();toast(D.premium?'Тестовый Premium включён':'Тестовый Premium выключен');return}
  const k=i.dataset.s;if(!k)return;hapticSel();
  if(k==='botMsgs'&&i.checked){i.disabled=true;
    try{TG.requestWriteAccess(ok=>{S.botMsgs=!!ok;saveSettings();renderSettings();toast(ok?'Бот сможет присылать уведомления':'Доступ не выдан')})}catch(err){S.botMsgs=false;renderSettings()}return}
  S[k]=i.checked;saveSettings();
  if(k==='fs')setFullscreen(S.fs);if(k==='nOn')renderSettings();if(k==='nSound'&&S.nSound)unlockAudio();
  if(['solid','motion','navLabels'].includes(k))applySettings(false)});
$('#setBox').addEventListener('click',e=>{const b=e.target.closest('button.row');if(!b)return;
  ({sPm:()=>premiumSheet(),sBl:blockedSheet,sCity:()=>openCity(),
    sClr:()=>confirmSheet('Очистить данные?','Лайки, пары, переписка, фильтры, профиль и кэш изображений будут удалены с этого устройства. Настройки останутся.','Очистить',clearData),
    sRst:()=>confirmSheet('Сбросить настройки?','Тема, стекло, шрифт, уведомления и город вернутся к значениям по умолчанию.','Сбросить',resetSettings),
    sSup:()=>{if(!SUPPORT_URL){toast('Ссылка поддержки ещё не настроена');return}
      try{if(TG&&/^https:\/\/t\.me\//.test(SUPPORT_URL))TG.openTelegramLink(SUPPORT_URL);else if(TG)TG.openLink(SUPPORT_URL);else open(SUPPORT_URL,'_blank','noopener')}catch(err){toast('Не удалось открыть ссылку')}}}[b.id]||(()=>{}))()});
function clearData(){Object.keys(localStorage).filter(k=>k.startsWith('om2:')&&k!=='om2:settings').forEach(k=>localStorage.removeItem(k));
  THUMB.forEach(u=>{try{URL.revokeObjectURL(u)}catch(e){}});THUMB.clear();
  D=seed();F={...DEF_F};ME=DEF_ME();draft=null;dirty=false;syncSave();cur=null;msgIn.value='';renderFeed();badges();renderSettings();guardClose();toast('Локальные данные очищены')}
function resetSettings(){const fsWas=S.fs;S={...DEF_S};saveSettings();applySettings(true);if(fsWas!==S.fs)setFullscreen(S.fs);renderSettings();renderFeed(true);toast('Настройки сброшены')}
function blockedSheet(){const L=D.blocked.map(byId).filter(Boolean);
  openSheet('Заблокированные',L.length?`<div class="group">${L.map(p=>`<div class="row"><img class="av" style="width:40px;height:40px" src="${thumb(p)}" alt=""><span class="grow ell">${esc(p.name)}</span><button class="btn glass flat tap" style="height:34px;padding:0 14px;font-size:14px" data-u="${p.id}">Разблокировать</button></div>`).join('')}</div>`
    :'<p class="muted" style="margin:0 4px 10px">Здесь никого нет.</p>');
  $('.sh-b',sheet).onclick=e=>{const b=e.target.closest('[data-u]');if(!b)return;D.blocked=D.blocked.filter(x=>x!==+b.dataset.u);saveD();closeSheet();renderSettings();renderFeed(true);badges();toast('Пользователь разблокирован')}}

/* =========================================================
   КЛАВИАТУРА: visualViewport → --kb (поле ввода и «Сохранить» над клавиатурой)
   ========================================================= */
(function kb(){const vv=window.visualViewport;let base=0;
  const chk=()=>{const lh=root.clientHeight||innerHeight,h=vv?vv.height:innerHeight;base=Math.max(base,h);
    const a=document.activeElement,typing=!!(a&&a.matches('textarea,input:not([type=checkbox]):not([type=range]):not([type=file])'));
    const inset=vv?Math.max(0,lh-h-vv.offsetTop):0;
    const open=typing&&(inset>80||base-h>140||(MOBILE&&!FINE));
    root.style.setProperty('--kb',(open&&inset>80?Math.round(inset):0)+'px');
    document.body.classList.toggle('kb',open)};
  if(vv){vv.addEventListener('resize',chk);vv.addEventListener('scroll',chk)}
  addEventListener('resize',chk);document.addEventListener('focusin',chk);document.addEventListener('focusout',()=>setTimeout(chk,80))})();

/* =========================================================
   TELEGRAM: безопасные зоны, полный экран, тема
   ========================================================= */
function applyInsets(){if(!TG)return;const s=TG.safeAreaInset||{},c=TG.contentSafeAreaInset||{};
  ['top','bottom','left','right'].forEach(k=>{
    if(s[k]!=null)root.style.setProperty('--tg-safe-area-inset-'+k,s[k]+'px');
    if(c[k]!=null)root.style.setProperty('--tg-content-safe-area-inset-'+k,c[k]+'px')});
  root.classList.toggle('tg-fs',!!TG.isFullscreen);requestAnimationFrame(()=>navGeom())}
function setFullscreen(on){if(!CAN_FS)return;try{on?(!TG.isFullscreen&&TG.requestFullscreen()):(TG.isFullscreen&&TG.exitFullscreen())}catch(e){}}
function initTG(){if(!TG)return;
  if(tgv('6.1')&&TG.BackButton){root.classList.add('tgb');TG.BackButton.onClick(backAction)}
  applyInsets();
  ['safeAreaChanged','contentSafeAreaChanged','fullscreenChanged','viewportChanged'].forEach(ev=>{try{TG.onEvent(ev,applyInsets)}catch(e){}});
  try{TG.onEvent('fullscreenFailed',()=>{})}catch(e){}
  try{TG.onEvent('themeChanged',()=>{if(S.theme==='system')applySettings(true)})}catch(e){}
  if(!S.fs&&TG.isFullscreen)setFullscreen(false)}
sysDark.addEventListener('change',()=>{if(S.theme==='system'&&!(TG&&TG.colorScheme))applySettings(true)});

/* демо: входящая симпатия через полминуты */
setTimeout(()=>{const p=P.find(x=>!D.liked.includes(x.id)&&!D.passed.includes(x.id)&&!D.matches[x.id]&&!D.likedMe.some(([id])=>id===x.id)&&!D.blocked.includes(x.id)&&!D.hidden.includes(x.id));
  if(!p)return;D.likedMe.unshift([p.id,Date.now()]);saveD();badges();if(tab==='likes')renderLikes();
  if(S.nLike)notify(p,'Новая симпатия',S.nPreview?`${shortName(p)} ${fem(p)?'лайкнула':'лайкнул'} вашу анкету`:'Кто-то лайкнул вашу анкету',()=>{closeSheet();while(overlays.length)closeOverlay();go('likes')})},30000);

/* =========================================================
   ЗАПУСК: настройки из CloudStorage применяются до первого рендера
   ========================================================= */
async function boot(){
  document.title=`${APP_NAME} — знакомства`;$$('[data-app-name]').forEach(e=>e.textContent=APP_NAME);
  const raw=await cloudGet('settings');
  if(raw){try{const c=JSON.parse(raw);if(c&&typeof c==='object'){S={...DEF_S,...c};store.set('settings',S)}}catch(e){}}
  if(!CMAP.has(+S.city))S.city=CITIES[0]?.id||1;
  applySettings(false);initTG();
  renderFeed();badges();
  tab='';go('feed');navGeom(true);
  requestAnimationFrame(()=>{$('#splash').classList.add('off');try{TG&&TG.ready()}catch(e){}});
}
boot();
})();
