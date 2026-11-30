/* Juju's how-to guide (0.5.1). Modelled on Things 3's tutorial: it lives inside the real app, it teaches in the room you are in,
   it is offered at first use only, and Help brings it back. Here that is one carved card per room that points at the room's own main
   control; it never covers the page (no veil) and never takes a press meant for the room.
   Rules (runs/api-lead/r051/guide.json): a room's card shows on its first 2 visits or until Got it; Help under the person turns them off
   (Turn off tips) and on (Show tips); Show me again starts them over; What's new shows once on the Altar after the version changes (never on a first
   install), its lines from notes.js (made from apps/juju-shell/NOTES.json by scripts/guide/notes.py).
   Journeys: window.JUJU_GUIDE_SEEN (set by scripts/journey/run.mjs) means nothing opens by itself; the person rows still work.
   Copy: scripts/guide/copy.json (checked by scripts/guide/check.py). Keep this file's words equal to it. */
(function(){
const HERE=location.pathname.split('/').pop()||'gate.html';if(HERE==='gate.html'||window.JujuGuide)return;
const ROOM=HERE.replace(/\.html$/,''),KEY='juju.guide',TIMES=2;
const COPY={
 altar:{t:'Your channels',l:'Pick a channel to make a video for it. Want a new channel? Tap New vessel.',at:['#new','.ch[data-ch]']},
 'new-vessel':{t:'Start a new channel',l:'Start from a look, or start from a channel. Or describe it in your own words.',at:['#go','.btn.act']},
 vessel:{t:'Learn from a film',l:'Paste a YouTube link. You will see the price first.',at:['#learn','#learnform','.btn.act']},
 crossroads:{t:'Your ideas',l:'Here are some ideas for this channel. Tap Make on the one you want. The price is on the button.',at:['#go','.btn.act']},
 cauldron:{t:'In the works',l:'Your videos in the works. Tap one to see it.',at:['.thread','.card','#go']},
 'spell-strip':{t:'Watch the video',l:'If you like it, approve it. If not, tell us what to change.',at:['#go','.btn.act']},
 shelf:{t:'Ready to upload',l:'All your finished videos. Press Post it.',at:['#go','.btn.act']},
 'publish-kit':{t:'Get everything you need',l:'Copy the title. Copy the description. Upload the video to YouTube.',at:['#go','.btn.act']}};
const W={got:'Got it',newIn:"What's new in this update",row:'Help',tipsOn:'Turn off tips',tipsOff:'Show tips',again:'Show me again',news:"What's new",none:'Nothing new yet'};
const load=()=>{try{return Object.assign({on:true,rooms:{},ver:null},JSON.parse(localStorage.getItem(KEY)||'{}'))}catch(e){return{on:true,rooms:{},ver:null}}};
const save=s=>{try{localStorage.setItem(KEY,JSON.stringify(s))}catch(e){}};
const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'})[c]);
const css=document.createElement('style');css.textContent=`
.jg-card{position:fixed;z-index:60;left:12px;right:12px;bottom:calc(84px + env(safe-area-inset-bottom));max-width:380px;margin:0 auto;padding:14px 16px 12px;
 background:var(--card,#10161D);color:var(--bone,#EFE8D6);border:1.5px solid var(--act,#3BF0B8);border-radius:14px;
 box-shadow:inset 0 0 0 1px rgba(0,0,0,.5),inset 10px 14px 22px rgba(0,0,0,.45),0 10px 30px rgba(0,0,0,.55);animation:jgIn .22s ease-out both}
@media (min-width:900px){.jg-card{left:auto;right:96px;bottom:28px;margin:0;width:360px}}
.jg-card h4{margin:0 0 6px;font:600 19px/1.15 var(--name,"Spectral SC"),serif;letter-spacing:.02em;display:flex;gap:10px;align-items:center}
.jg-card h4 .jg-cat{width:26px;height:26px;flex:none;color:var(--bone,#EFE8D6)}.jg-card h4 .jg-cat svg{width:100%;height:100%}
.jg-card p{margin:0 0 4px;font:400 15px/1.45 Lato,"Josefin Sans",sans-serif;color:var(--bone,#EFE8D6)}
.jg-card ul{margin:4px 0 6px;padding-left:18px;font:400 14px/1.45 Lato,sans-serif;color:var(--ash,#AEB7BC)}
.jg-card .jg-foot{display:flex;justify-content:space-between;align-items:center;margin-top:8px;gap:10px}
.jg-card .jg-n{font:600 12px/1 "JetBrains Mono",monospace;color:var(--smoke,#808D96);letter-spacing:.06em}
.jg-card .jg-got{min-height:40px;padding:0 16px;border-radius:999px;border:1.5px solid var(--act,#3BF0B8);background:transparent;color:var(--act,#3BF0B8);font:700 14px/1 Lato,sans-serif;cursor:pointer}
.jg-card .jg-arrow{position:absolute;width:14px;height:14px;background:var(--card,#10161D);border:1.5px solid var(--act,#3BF0B8);transform:rotate(45deg)}
.jg-card .jg-arrow.down{bottom:-8.5px;border-top:0;border-left:0}.jg-card .jg-arrow.up{top:-8.5px;border-bottom:0;border-right:0}
.jg-ring{outline:2px solid var(--act,#3BF0B8)!important;outline-offset:4px;animation:jgRing 1.6s ease-in-out 3}
@keyframes jgIn{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:none}}
@keyframes jgRing{50%{outline-color:transparent}}
#jguide .rows .row{width:100%}`;
document.head.appendChild(css);
let card=null,ringed=null,cardAt=null;
const shut=()=>{if(card){card.remove();card=null}if(ringed){ringed.classList.remove('jg-ring');ringed=null}};
const target=sel=>{for(const s of sel||[]){for(const e of document.querySelectorAll(s)){const r=e.getBoundingClientRect();if(r.width>0&&r.height>0&&!e.closest('[hidden],.sheet,.jg-card'))return e}}return null};
/* the card covers no control: of bottom, top, above, below and beside the control it points at, the first spot that covers none
   (else the one that covers the fewest); a control is covered when its centre is under the card */
const CTRL='a[href],button,input,select,textarea,[data-ch],[role=button]';
const covers=()=>{const c=card.getBoundingClientRect();let n=c.top<0||c.bottom>innerHeight?99:0;
 for(const e of document.querySelectorAll(CTRL)){if(card.contains(e)||e.closest('[hidden]'))continue;const r=e.getBoundingClientRect();if(!r.width||!r.height)continue;
  const x=r.left+r.width/2,y=r.top+r.height/2;if(x>c.left&&x<c.right&&y>c.top&&y<c.bottom)n++}return n};
const place=t=>{const tr=t.getBoundingClientRect(),S=card.style,W0=innerWidth,H=innerHeight;
 const spots=[{},{bottom:'auto',top:'calc(76px + env(safe-area-inset-top))'},{bottom:(H-tr.top+12)+'px'},{bottom:'auto',top:(tr.bottom+12)+'px'}];
 const r0=W0-tr.right-24,l0=tr.left-24;
 if(r0>=200)spots.push({side:1,left:(tr.right+12)+'px',right:'auto',width:Math.min(r0,360)+'px',margin:'0'});
 if(l0>=200)spots.push({side:1,left:'auto',right:(W0-tr.left+12)+'px',width:Math.min(l0,360)+'px',margin:'0'});
 let best=null;
 for(const o of spots){const {side,...st}=o;S.cssText='';Object.assign(S,st);
  if(side){const h=card.getBoundingClientRect().height;S.bottom='auto';S.top=Math.max(8,Math.min(tr.top+tr.height/2-h/2,H-h-88))+'px'}
  const n=covers();if(!best||n<best.n)best={n,css:S.cssText,side:!!side};if(!n)break}
 S.cssText=best.css;if(best.side)return;
 const cr=card.getBoundingClientRect(),a=document.createElement('i');a.className='jg-arrow '+(tr.top<cr.top?'up':'down');
 a.style.left=Math.max(14,Math.min(cr.width-28,tr.left+tr.width/2-cr.left-7))+'px';card.appendChild(a)};
const show=({title,html,count,at,onGot})=>{shut();card=document.createElement('aside');card.className='jg-card';card.setAttribute('role','note');card.setAttribute('aria-label',title);
 const cat=window.Art&&Art.cat?`<span class="jg-cat" aria-hidden="true">${Art.cat()}</span>`:'';
 card.innerHTML=`<h4>${cat}<span>${esc(title)}</span></h4>${html}<div class="jg-foot"><span class="jg-n">${count||''}</span><button class="jg-got" type="button">${esc(W.got)}</button></div>`;
 document.body.appendChild(card);card.querySelector('.jg-got').addEventListener('click',e=>{e.stopPropagation();shut();onGot&&onGot()});
 cardAt=at;const t=target(at);if(t){ringed=t;t.classList.add('jg-ring');place(t)}
 return card};
/* a room that draws its list again (altar draw(): innerHTML) replaces the control the card points at; ring the new one and place the card again (j130 on tap) */
new MutationObserver(()=>{if(!card||!cardAt||(ringed&&ringed.isConnected))return;const t=target(cardAt);if(!t)return;ringed=t;t.classList.add('jg-ring');const a=card.querySelector('.jg-arrow');if(a)a.remove();place(t)}).observe(document.documentElement,{childList:true,subtree:true});
const roomTip=(force)=>{const c=COPY[ROOM];if(!c)return false;const s=load();if(!force&&!s.on)return false;const r=s.rooms[ROOM]||{n:0,got:false};
 if(!force&&(r.got||r.n>=TIMES))return false;r.n++;s.rooms[ROOM]=r;save(s);
 const i=Object.keys(COPY).indexOf(ROOM)+1;
 show({title:c.t,html:`<p>${esc(c.l)}</p>`,count:`TIP ${i} OF ${Object.keys(COPY).length}`,at:c.at,onGot:()=>{const s2=load();s2.rooms[ROOM]=Object.assign(s2.rooms[ROOM]||{n:1},{got:true});save(s2)}});
 card.dataset.guide='tip';card.dataset.room=ROOM;return true};
const version=async()=>{try{const v=window.J&&J.get?await J.get('/api/update'):await (await fetch('/api/update',{headers:{'X-Juju':'1'}})).json();return String(v.version||'')}catch(e){return ''}};
const newsCard=(v)=>{const lines=(window.JUJU_NOTES||{})[v]||[];
 show({title:W.newIn,html:lines.length?`<ul>${lines.slice(0,4).map(l=>`<li>${esc(l)}</li>`).join('')}</ul>`:`<p>${esc(W.none)}</p>`,count:'v'+v});card.dataset.guide='news';card.dataset.ver=v};
const whatsNew=async()=>{if(ROOM!=='altar')return false;const v=await version();if(!v)return false;const s=load();
 if(!s.ver){s.ver=v;save(s);return false} /* a first install has nothing new: the tips teach instead */
 if(s.ver===v)return false;s.ver=v;save(s);newsCard(v);return true};
/* the person sheet: one row, How to use Juju, opens a small sheet with Tips on/off, Show the tips again, What's new */
const tile=n=>`<span class="tile">${window.Art?Art.emblem(n):''}</span>`;
const addRow=()=>{const rows=document.querySelector('#person .rows');if(!rows||document.getElementById('personGuide'))return;
 const b=document.createElement('button');b.className='row';b.id='personGuide';b.type='button';
 b.innerHTML=`<span class="tile">${window.Art?Art.emblem('shelf'):''}</span><b class="name">${esc(W.row)}</b>`;
 const so=document.getElementById('signout');so?rows.insertBefore(b,so):rows.appendChild(b);
 document.body.insertAdjacentHTML('beforeend',`<section class="sheet" id="jguide" hidden aria-labelledby="jgT"><h3 id="jgT">${esc(W.row)}</h3><button class="x btn bare" data-close aria-label="Close">×</button><div class="rows"><button class="row" id="jgTips" type="button">${tile('shelf')}<b class="name"></b></button><button class="row" id="jgAgain" type="button">${tile('altar')}<b class="name">${esc(W.again)}</b></button><button class="row" id="jgNews" type="button">${tile('cauldron')}<b class="name">${esc(W.news)}</b></button></div></section>`);
 const tips=document.getElementById('jgTips');
 const paint=()=>{const on=load().on;tips.querySelector('.name').textContent=on?W.tipsOn:W.tipsOff; /* the row says what a press does */tips.setAttribute('aria-pressed',String(on));tips.dataset.on=on?'1':'0'};
 b.addEventListener('click',()=>{Kit.sheet('person').close();paint();Kit.sheet('jguide').open()});
 tips.addEventListener('click',()=>{const s=load();s.on=!s.on;save(s);paint();if(!s.on)shut()});
 document.getElementById('jgAgain').addEventListener('click',()=>{const s=load();s.on=true;s.rooms={};save(s);paint();Kit.sheet('jguide').close();setTimeout(()=>roomTip(),250)});
 document.getElementById('jgNews').addEventListener('click',async()=>{Kit.sheet('jguide').close();const v=await version();if(v)newsCard(v)});};
window.JujuGuide={COPY,W,TIMES,KEY,state:load,tip:roomTip,close:shut};
const start=async()=>{addRow();if(window.JUJU_GUIDE_SEEN)return;await new Promise(r=>setTimeout(r,900));
 if(await whatsNew())return;roomTip()};
const go=()=>{if(window.J&&J.ready)J.ready(start);else start()};
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',go);else go();
})();
