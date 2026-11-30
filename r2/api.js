/* Juju, the one way a room talks to the server. Load order in every live room: kit2.css, kit2.js, light.js, art.js, api.js.
   Contract: runs/app/API.md and api.json. Nothing here makes data up: a room shows nothing until an answer comes.

   JUJU.get(path) .post(path,body) .patch(path,body) .del(path)   a promise of the answer. Same origin, 8 s.
       It fails with {error, say, status, ...the refusal's own fields}. error 'offline' = no server, 'slow' = 8 s passed.
       A 401 goes to the Gate with ?next= and never comes back to the caller (a wrong PIN does come back).
   JUJU.offline                 true when the page was opened as file://: every call fails at once with 'offline'.
   JUJU.poll(path, fn, {every, fail})   reads now and each 2 s, rests while the page is hidden. fn(answer) returning false ends it;
       every (ms) may be a function.
       Gives back {stop(), now()}.
   JUJU.once(button, work, {at, done})  one press, sent once: .busy until work() settles, a second tap does nothing.
       A refusal's say goes by the control (or at `at`). done(error) may return true when it dealt with a refusal itself.
       Gives back work's answer, or undefined after a refusal.
   JUJU.say(at, words, state) / JUJU.unsay(at)   words by a control or in a given place. state: stop (default), need, work.
   JUJU.copy(text)              a promise of true only when the text really is on the clipboard (works over plain http).
   JUJU.money()                 reads the money line into the Tank chip again.
   JUJU.chan(name, state)       the channel's name under the room's name. state: need, work, stop or nothing.
   JUJU.go(href)                leave for another room. JUJU.to.pact(id) .run(id) .room(film) .strip(film) .kit(film) name the hrefs.
   JUJU.esc(text) .minutes(n) .count(n) .param(key) .vessel .who
   JUJU.ready(fn)               after the kit has built the room.
   Built for every room but the Gate: the money line, the person button and its sheet with Sign out (#person, #signout).
   Looks set here for every room (the kit is not edited; a room's own <style> comes later and wins): the cat never moves and the
   rail's stands on a ledge; the Tank chip is plain text, unseen until a line is heard, shown on the phone too; the person button
   is in the phone's bar; .busy takes no tap; .juju-say; .deck .aside fills the deck so words stand next to the primary; on the
   phone .main is the screen less the 74 px bar, so a room that fits does not scroll. */
(()=>{
const FILE=location.protocol==='file:',HERE=location.pathname.split('/').pop()||'gate.html',GATE=HERE==='gate.html';
const q=new URLSearchParams(location.search);
const J=window.JUJU={offline:FILE,who:null,vessel:q.get('vessel')||'lot',param:k=>q.get(k)};
let leaving=false;
const never=()=>new Promise(()=>{});
class Refusal extends Error{constructor(status,body){super(body.error||'failed');Object.assign(this,body);this.status=status;this.error=body.error||'failed';this.say=body.say||(body.not_built?body.not_built+' is missing':'Failed')}}
const offline=()=>new Refusal(0,{error:'offline',say:'Offline'});
/* 0.5.1 S9: offline, the head says so and how old the copy is; the rooms keep drawing the copy they have. Back online the line goes */
/* 0.5.1 review 2: on the phone the in-app server answers with no connection and each room is a new page load, so the line is decided by
   navigator.onLine at load and on pageshow, a local answer never clears it while the device is offline, and the last time Juju was heard is kept */
let heardAt=null;try{const t=localStorage.getItem('juju.heardAt');if(t)heardAt=new Date(t)}catch(e){}
const isOff=()=>navigator.onLine===false;
const offLine=on=>{const h=document.querySelector('.head .place')||document.querySelector('.head');let e=document.getElementById('jOffline');
 if(!on){if(e)e.remove();return}if(!h)return;if(!e){e=document.createElement('p');e.id='jOffline';e.className='offline-line';e.setAttribute('role','status');h.append(e)}
 const t=heardAt&&String(heardAt.getHours()).padStart(2,'0')+':'+String(heardAt.getMinutes()).padStart(2,'0');
 e.textContent=t?`Offline. Showing what Juju had at ${t}.`:'Offline. Juju has not answered yet.'};
const offNow=()=>{if(isOff())offLine(true)};document.readyState==='loading'?addEventListener('DOMContentLoaded',offNow):offNow();addEventListener('pageshow',offNow);
addEventListener('offline',()=>offLine(true));addEventListener('online',()=>{offLine(false);if(!leaving&&J.money)J.money()});

/* ---------- calls ---------- */
async function call(method,path,body,ms=8000){
 if(FILE)throw offline();
 const c=new AbortController(),t=setTimeout(()=>c.abort(),ms),o={method,credentials:'same-origin',cache:'no-store',signal:c.signal,headers:{}};
 if(method!=='GET')o.headers['X-Juju']='1';
 if(body instanceof Blob){o.headers['Content-Type']=body.type||'application/octet-stream';o.body=body}
 else if(body!==undefined){o.headers['Content-Type']='application/json';o.body=JSON.stringify(body)}
 let r,text;
 try{r=await fetch(path,o);text=await r.text()}
 catch(e){if(!c.signal.aborted)offLine(true);throw c.signal.aborted?new Refusal(0,{error:'slow',say:'No answer'}):offline()}
 finally{clearTimeout(t)}
 let a=null;try{a=text?JSON.parse(text):{}}catch(e){a=null}
 if(isOff())offLine(true);else{heardAt=new Date();try{localStorage.setItem('juju.heardAt',heardAt.toISOString())}catch(e){}if(document.getElementById('jOffline'))offLine(false)}
 if(r.ok){if(a===null)throw new Refusal(r.status,{error:'unreadable',say:'Failed'});if(method!=='GET'&&!/^\/api\/(session|mode)/.test(path))J.moneySoon();return a}
 if(r.status===401&&!path.startsWith('/api/session')&&!GATE){toGate();return never()}
 throw new Refusal(r.status,a&&typeof a==='object'?a:{});
}
J.get=p=>call('GET',p);J.post=(p,b)=>call('POST',p,b===undefined?{}:b);J.patch=(p,b)=>call('PATCH',p,b);J.del=p=>call('DELETE',p);
/* the High Juju check asks Claude itself: up to 15 s on the server */
J.slow=(p,b)=>call('POST',p,b===undefined?{}:b,16000);
/* a call that waits longer (a YouTube channel read takes about 12 s), and a picture sent as it is */
J.long=(p,b,ms)=>call('POST',p,b===undefined?{}:b,ms||90000);J.send=(p,blob)=>call('POST',p,blob,30000);
function toGate(){if(leaving)return;leaving=true;location.replace('gate.html?next='+encodeURIComponent(location.pathname+location.search))}
J.go=href=>{leaving=true;location.href=href};
J.to={pact:id=>'pact.html?pact='+encodeURIComponent(id),run:id=>'conjuring.html?run='+encodeURIComponent(id),room:id=>'viewing-room.html?film='+encodeURIComponent(id),strip:id=>'spell-strip.html?film='+encodeURIComponent(id),kit:id=>'publish-kit.html?film='+encodeURIComponent(id)};

/* ---------- polling: one call at a time, none while hidden ---------- */
J.poll=(path,fn,o={})=>{
 let dead=false,t=null,live=false,asked=false;
 const stop=()=>{dead=true;clearTimeout(t);document.removeEventListener('visibilitychange',seen)};
 const now=async()=>{
  clearTimeout(t);if(dead||leaving)return;if(live){asked=true;return}
  live=true;asked=false;
  try{const a=await J.get(path);if(!dead&&fn(a)===false)stop()}catch(e){if(!dead&&e.error&&o.fail)o.fail(e);else if(!e.error)console.error(e)}
  live=false;if(dead)return;
  if(asked)now();else if(!document.hidden)t=setTimeout(now,(typeof o.every==='function'?o.every():o.every)||2000);
 };
 const seen=()=>{if(document.hidden)clearTimeout(t);else now()};
 document.addEventListener('visibilitychange',seen);now();
 return{stop,now};
};

/* ---------- one press, sent once ---------- */
J.once=async(b,work,o={})=>{
 if(!b||b.dataset.sending||leaving)return;
 b.dataset.sending='1';b.classList.add('busy');b.setAttribute('aria-busy','true');J.unsay(o.at||b);
 try{return await work()}
 catch(e){if(!e.error){console.error(e);e.say='Failed'}if(!(o.done&&o.done(e)))J.say(o.at||b,e.say)}
 finally{if(!leaving){delete b.dataset.sending;b.classList.remove('busy');b.removeAttribute('aria-busy')}}
};
/* where a control's words stand: the deck's aside for a deck control, else straight after its group */
const spot=(el,make)=>{
 const deck=el.closest('.deck'),box=deck?deck.querySelector('.aside'):el.matches('button,a,input,textarea,select')?null:el;
 if(box){let s=box.querySelector(':scope>.juju-say');if(!s&&make){s=document.createElement('span');box.append(s)}return s}
 const after=el.closest('.acts,.row,.stepper,.tabs')||el;let s=after.nextElementSibling;if(s&&s.classList.contains('juju-say'))return s;
 if(!make)return null;s=document.createElement('span');after.after(s);return s;
};
J.say=(at,words,state='stop')=>{if(!at)return;const s=spot(at,true);s.className='status juju-say '+state;s.setAttribute('role','status');
 s.innerHTML=(window.Art?Art.pip({state:state==='stop'?'failed':state==='work'?'now':'next'}):'')+'<span></span>';s.lastChild.textContent=words};
J.unsay=at=>{const s=at&&spot(at,false);if(s)s.remove()};

/* ---------- copy: the clipboard API is missing on plain http over Wi-Fi ---------- */
J.copy=async text=>{
 if(navigator.clipboard&&window.isSecureContext){try{await navigator.clipboard.writeText(text);return true}catch(e){}}
 const was=document.activeElement,a=document.createElement('textarea');a.value=text;a.readOnly=true;a.setAttribute('aria-hidden','true');
 a.style.cssText='position:fixed;left:0;top:0;width:1px;height:1px;padding:0;border:0;opacity:.01;font-size:16px';
 (document.querySelector('.sheet:not([hidden])')||document.body).append(a);a.focus();a.select();a.setSelectionRange(0,text.length);
 let ok=false;try{ok=document.execCommand('copy')}catch(e){}
 a.remove();if(was&&was.focus)was.focus({preventScroll:true});return ok;
};

/* ---------- words ---------- */
J.esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
J.minutes=n=>n==null?'':Math.max(1,Math.ceil(n))+' min';
J.count=n=>n==null?'':Number(n).toLocaleString('en-US');
J.chan=(name,state)=>{const p=document.querySelector('.place');if(!p)return;let c=p.querySelector('.chan');if(!name){if(c)c.remove();return}
 if(!c){c=document.createElement('span');c.className='chan';p.append(c)}c.setAttribute('data-d','');c.innerHTML=`<i class="dot ${state||''}"></i>${J.esc(name)}`};
/* the channel's own face in the head, where the room's seal stood (v5 A9): its real picture, or with none its sigil from its handle */
J.face=c=>{const m=document.querySelector('.head .seal-mark');if(!m||!c||!window.Art5)return;
 const pic=c.avatar&&/^(https?:|data:image\/|\.{0,2}\/)/.test(c.avatar)?String(c.avatar).replace(/["<>&]/g,''):undefined;
 m.innerHTML=Art5.face({pic,seed:c.handle||c.slug||c.name,state:'none',size:56});m.classList.add('hface')};
J.ready=fn=>document.readyState==='loading'?document.addEventListener('DOMContentLoaded',fn):fn();

/* ---------- the same in every room ---------- */
const css=document.createElement('style');
css.textContent=`
.cat,.cat .eyes{animation:none!important}
.rail .mark{position:relative}
.rail .mark::after{content:"";position:absolute;left:4px;right:4px;top:54px;height:6px;background:linear-gradient(180deg,var(--frame-hi),var(--frame) 2px,var(--lift) 3px,var(--ink));box-shadow:0 6px 8px -2px rgba(0,0,0,.7)}
.chip.tank:not(.heard){visibility:hidden}
.rail .who .emblem{width:22px;height:22px}
.busy{pointer-events:none}
.btn.busy,.row.busy{opacity:.6}
.deck .aside{flex:1} .deck .juju-say{margin-left:auto}
.head .offline-line{flex-basis:100%;margin:2px 0 0;color:var(--need);font:600 13px/1.3 "Josefin Sans",sans-serif}
.juju-say.stop{color:var(--stop-hi)} .juju-say.need{color:var(--need)} .juju-say.work{color:var(--work)}
[data-skin="daylight"] .juju-say.stop{color:var(--stop)}
#person .row{-webkit-mask:none;mask:none}
@media (max-width:760px){
  /* the bottom bar's 74 px is inside the screen, so a room that fits never scrolls into nothing */
  .main{min-height:calc(100vh - 74px - env(safe-area-inset-bottom));min-height:calc(100dvh - 74px - env(safe-area-inset-bottom))}
  .deck .juju-say{margin-left:0}
  .chip.tank .lbl{display:inline;font-size:14px} .chip.tank{gap:8px}
  .rail .who{display:grid;margin:0 8px;align-self:center;flex:none;width:44px;height:44px}
}`;
document.head.append(css);
/* no picture for the browser's tab: without this it asks the server for one that is not there */
if(!document.querySelector('link[rel=icon]')){const l=document.createElement('link');l.rel='icon';l.href='data:,';document.head.append(l)}

J.money=async()=>{const c=document.querySelector('.chip.tank');if(!c||GATE)return;
 try{const m=await J.get('/api/money');c.querySelector('.lbl').textContent=m.line;c.className='chip tank heard '+(m.state==='ok'?'ok':'low')}catch(e){/* no line is shown until one is heard */}};
/* J.ready, not DOMContentLoaded: kit2.js loads this file late in rooms that do not name it, and the person button must still work there */
J.ready(()=>{
 const old=document.querySelector('.chip.tank');
 if(old){const c=document.createElement(GATE?'span':'button');c.className='chip tank';c.innerHTML=old.innerHTML;c.querySelector('.lbl').textContent='';c.querySelector('.lbl').setAttribute('data-d','');old.replaceWith(c)
  if(!GATE){c.dataset.open='mojo';c.setAttribute('aria-label','Mojo Bag: money left');c.addEventListener('click',()=>J.mojo());
   document.body.insertAdjacentHTML('beforeend',`<section class="sheet" id="mojo" hidden aria-labelledby="mojoTitle"><h3 id="mojoTitle">Mojo Bag</h3><div class="total" id="mojoTotal"></div><div class="pots" id="mojoPots"></div></section>`)}}
 if(GATE)return;
 const who=document.querySelector('.rail .who');
 /* Appearance under the person in every room (flow/app.json h6; fixes.json shell r1-4: it was reachable only by URL): it opens over
    this room and Back/Close come here, with the channel in hand */
 const look=()=>{let c=q.get('ch');try{if(!/^[a-z0-9-]{1,47}$/.test(c||''))c=localStorage.getItem('juju.ch')}catch(e){}
  return 'appearance.html?from='+encodeURIComponent(HERE.replace(/\.html$/,''))+(/^[a-z0-9-]{1,47}$/.test(c||'')?'&ch='+encodeURIComponent(c):'')};
 if(who){const had=document.getElementById('person');if(had)had.remove();
  if(!who.querySelector('svg'))who.innerHTML=window.Art?Art.emblem('gate'):'';who.dataset.open='person';
  document.body.insertAdjacentHTML('beforeend',`<section class="sheet" id="person" hidden><h3 id="personName" data-d></h3><div class="rows"><button class="row" id="personMode"><span class="tile">${window.Art?Art.emblem('cauldron'):''}</span><b class="name">Thinking</b></button><a class="row" id="personLook" href="${look()}"><span class="tile">${window.Art?Art.emblem('altar'):''}</span><b class="name">Appearance</b></a><button class="row" id="signout"><span class="tile">${window.Art?Art.emblem('gate'):''}</span><b class="name">Sign out</b></button></div></section>`);
  const pm=document.getElementById('personMode');pm.addEventListener('click',()=>{Kit.sheet('person').close();if(document.getElementById('mode'))Kit.sheet('mode').open()});
  const out=document.getElementById('signout');
  out.addEventListener('click',()=>J.once(out,async()=>{await J.del('/api/session');leaving=true;location.replace('gate.html')}))}
 J.get('/api/session').then(s=>{if(!s.who){toGate();return}J.who=s.who;const p=(s.people||[]).find(x=>x.id===s.who);if(!p||!who)return;
  /* you wear your own sigil in the carved ring (v5 kit5.css: never a letter) */
  if(window.Art5)who.innerHTML=Art5.face({seed:'@'+p.id,state:'none',size:48});else who.textContent=p.name[0];who.setAttribute('aria-label',p.name);document.getElementById('personName').textContent=p.name}).catch(()=>{});
 J.money();J.mode();
});
/* one question before a long job (Ambi, 26 Nov: a tap on an idea started a whole film by itself). J.confirm({title, lines, go, stay}) -> true or false */
J.confirm=({title,lines=[],go='Go',stay='Not now',type=null,danger=false})=>new Promise(res=>{let s=document.getElementById('jconfirm');
 if(!s){document.body.insertAdjacentHTML('beforeend',`<section class="sheet" id="jconfirm" hidden aria-labelledby="jcT"><h3 id="jcT"></h3><button class="x btn bare" data-close aria-label="Close">×</button><div class="jcl"></div><label class="jct" hidden><span></span><input class="field" id="jcIn" autocomplete="off" autocapitalize="characters" spellcheck="false"></label><div class="sheetfoot jcf"><button class="btn bare" id="jcStay"></button><button class="btn need" id="jcGo"></button></div></section>`);s=document.getElementById('jconfirm');
  const st=document.createElement('style');st.textContent='#jconfirm .jcl p{margin:8px 0;color:var(--bone);font:400 16px/1.45 "Josefin Sans",sans-serif}#jconfirm .jcl p.warn{color:var(--need)}#jconfirm .jcl p.t{font-weight:600}#jconfirm .jcf{display:flex;gap:10px;justify-content:flex-end;margin-top:14px}#jconfirm .jct{display:grid;gap:8px;margin-top:10px;color:var(--ash);font:600 13px/1.3 "Josefin Sans",sans-serif;letter-spacing:.06em;text-transform:uppercase}#jconfirm .jct input{text-transform:uppercase;letter-spacing:.12em}#jconfirm #jcGo[aria-disabled=true]{opacity:.4}#jconfirm.danger #jcGo{color:var(--need);border-color:var(--need)}#jconfirm:not(.closing){animation:fadein .16s ease-out}#jconfirm .sheetfoot{position:sticky;bottom:0}';document.head.append(st)}
 s.querySelector('#jcT').textContent=title;s.querySelector('.jcl').innerHTML=lines.filter(Boolean).map(l=>typeof l==='string'?`<p>${J.esc(l)}</p>`:`<p class="${l.cls||''}">${J.esc(l.text)}</p>`).join('');
 const g=s.querySelector('#jcGo'),n=s.querySelector('#jcStay'),tl=s.querySelector('.jct'),ti=s.querySelector('#jcIn');g.textContent=go;n.textContent=stay;let done=false;
 s.classList.toggle('danger',!!danger);tl.hidden=!type;ti.value='';tl.querySelector('span').textContent=type?`Type ${type} to confirm`:'';
 const okTyped=()=>!type||ti.value.trim().toUpperCase()===String(type).toUpperCase();g.setAttribute('aria-disabled',String(!okTyped()));ti.oninput=()=>g.setAttribute('aria-disabled',String(!okTyped()));
 ti.onkeydown=e=>{if(e.key==='Enter'&&okTyped()){e.preventDefault();end(true)}};
 const end=v=>{if(done)return;done=true;ob.disconnect();Kit.sheet('jconfirm').close();res(v)};
 const ob=new MutationObserver(()=>{if(s.hidden)end(false)});ob.observe(s,{attributes:true,attributeFilter:['hidden']});
 g.onclick=()=>{if(!okTyped()){ti.focus();J.say(g,`Type ${type} first`,'need');return}end(true)};n.onclick=()=>end(false);Kit.sheet('jconfirm').open();
 /* 0.5.1 S3: the sheet fades in where it stands (no slide) and its foot is pinned, so Make it never moves under a finger; the focus waits
    for the fade and never scrolls the sheet (before: focus at 50 ms during a 40 px slide sent the first press to the sheet body) */
 const fo=()=>{if(!done)(type?ti:g).focus({preventScroll:true})};s.addEventListener('animationend',fo,{once:true});setTimeout(fo,260)});
/* delete a channel: one sheet that names what goes, and the word typed (Ambi 26 Nov) */
J.deleteChannel=async(c)=>{const name=c.handle||c.name||'this channel';
 const ok=await J.confirm({title:`Delete ${name}?`,go:'Delete',stay:'Keep it',type:'DELETE',danger:true,lines:[
  {text:'This removes the channel, its look and colours, its ideas, what Juju learned for it, and films waiting to start.',cls:'t'},
  'Films already made stay in the Cauldron. This cannot be undone here.']});
 if(!ok)return false;await call('DELETE','/api/tap/channels/'+encodeURIComponent(c.slug)+'?confirm=DELETE',undefined,20000);Kit.toast(`${J.esc(name)} is deleted`);return true};
/* how long a film takes to make here: measured 26 Nov on the phone, a 3.6 min film in 11.4 min, about 3.2 times its length */
J.makeMinutes=m=>Math.max(5,Math.round(m*3.2/5)*5);
/* Gris-gris and High Juju (Ambi, 26 Nov 2026): a chip in the head, a sheet behind it. No model is named here. */
const MCSS=document.createElement('style');MCSS.textContent=`.chip.mode{gap:8px}.chip.mode .tag{color:var(--ash);font-weight:400}.chip.mode.high{color:var(--need);border-color:var(--need)}
#mode .rows .row{display:grid;grid-template-columns:minmax(0,1fr) auto;-webkit-mask:none;mask:none;padding:8px 12px;min-height:56px;align-items:center;border:2px solid var(--line);background:var(--lift);color:var(--bone);text-align:left;font:600 16px/1.2 "Josefin Sans",sans-serif;cursor:pointer}
#mode .rows .row.on{border-color:var(--act)}#mode .rows .row small{color:var(--ash);font-weight:400}
#mode .ways{display:flex;flex-wrap:wrap;gap:8px;margin-top:10px}#mode .ways .wl{flex-basis:100%;color:var(--ash);font:600 12px/1.2 "Josefin Sans",sans-serif;letter-spacing:.06em;text-transform:uppercase}#mode .ways .btn[aria-pressed=true]{color:var(--act);border-color:var(--act)}
#mode .row .plain{display:block;margin-top:4px;color:var(--ash);font:400 14px/1.35 "Josefin Sans",sans-serif}
#mode .ways .sw{display:inline-flex;gap:10px;align-items:center}#mode .ways .sw b{min-width:3ch;color:var(--ash)}#mode .ways .sw[aria-checked=true]{color:var(--act);border-color:var(--act)}#mode .ways .sw[aria-checked=true] b{color:var(--act)}
#mode .wsay{flex-basis:100%;margin:4px 0 0;color:var(--ash);font:400 14px/1.35 "Josefin Sans",sans-serif}
#mode .say{margin-top:12px;color:var(--bone);font:400 15px/1.4 "Josefin Sans",sans-serif;background:none;border:0;padding:0;min-height:0;width:auto;resize:none}#mode .say.warn{color:var(--need)}
@media (max-width:760px){.chip.mode .tag{display:none}.head .chip.mode{display:none}}#person #personMode{display:none}@media (max-width:760px){#person #personMode{display:flex}}`;document.head.append(MCSS);
J.mode=async()=>{const head=document.querySelector('.head');if(!head||GATE)return;
 let chip=head.querySelector('.chip.mode');
 if(!chip){chip=document.createElement('button');chip.className='chip mode';chip.dataset.open='mode';const t=head.querySelector('.chip.tank');t?t.before(chip):head.append(chip);
  document.body.insertAdjacentHTML('beforeend',`<section class="sheet" id="mode" hidden aria-labelledby="modeTitle"><h3 id="modeTitle">Thinking</h3><button class="x btn bare" data-close aria-label="Close">×</button>
<div class="rows"><button class="row" id="mGris"><span>Gris-gris <small>· Recommended</small><small class="plain">The everyday mix every film is made with.</small></span><span></span></button>
<button class="row" id="mHigh" aria-label="Check High Juju"><span>High Juju<small class="plain">Claude thinks up the ideas and the storyboard. Use it sparingly.</small></span><span class="btn" id="mCheck" aria-hidden="true">Check High Juju</span></button></div>
<div class="ways"><span class="wl">High Juju reaches Claude through</span><button class="btn sw" id="wPlan" role="switch" aria-checked="false"><span>Your Claude plan</span><b>Off</b></button><button class="btn sw" id="wApi" role="switch" aria-checked="false"><span>Your own Claude key</span><b>Off</b></button><p class="wsay" id="wSay" aria-live="polite"></p></div>
<p class="say" id="mSay" aria-live="polite"></p><p class="say warn" id="mWarn" hidden></p></section>`);
  const $=id=>document.getElementById(id),put=v=>{draw(v)};
  $('mGris').addEventListener('click',()=>J.once($('mGris'),async()=>put(await J.post('/api/mode',{mode:'gris-gris'}))));
  $('mHigh').addEventListener('click',()=>{$('mSay').textContent='Checking…';J.once($('mHigh'),async()=>{const v=await J.slow('/api/mode/check');put(v);$('mSay').textContent=v.say})});
  /* 0.5.1 S4: two ways in, each open or not on its own (the answer's ways.plan.open, ways.api.open), so two switches, never a pick-one pair.
     Neither program takes a lean setting, so a press says how that way is opened (the answer's own words) */
  for(const [id,k] of [['wPlan','plan'],['wApi','api']])$(id).addEventListener('click',()=>{const w=(J.modeNow&&J.modeNow.ways||{})[k]||{};$('wSay').textContent=w.open?'Open now.':(w.say||'Not open yet.')});
 }
 const draw=v=>{const hi=v.mode==='high-juju',$=id=>document.getElementById(id);
  chip.className='chip mode'+(hi?' high':'');chip.innerHTML=`<span>${hi?'High Juju':'Gris-gris'}</span><span class="tag">· ${hi?'Use sparingly':'Recommended'}</span>`;chip.setAttribute('aria-label',hi?'High Juju, use sparingly':'Gris-gris, recommended');
  $('mGris').classList.toggle('on',!hi);$('mHigh').classList.toggle('on',hi);
  J.modeNow=v;for(const [id,k] of [['wPlan','plan'],['wApi','api']]){const on=!!(v.ways&&v.ways[k]&&v.ways[k].open);$(id).setAttribute('aria-checked',String(on));$(id).querySelector('b').textContent=on?'On':'Off'}
  /* Gris-gris is the everyday mix the films are made with; High Juju adds Claude for ideas and storyboards (Ambi 28 Nov: Gris-gris said "the Claude API is ready") */
  $('mSay').textContent=hi?`High Juju is on: Claude thinks up the ideas and the storyboard; the everyday mix does the rest. Use it sparingly.${v.room?' '+v.room+'.':''}`
   :`Gris-gris: DeepSeek writes the script, OpenRouter checks the film, Google plans the pictures.`+(v.why_not?` High Juju is not open: ${v.why_not}.`:' High Juju is ready when you want it.');
  const w=$('mWarn'),o=(v.opens||[]);w.hidden=!hi||!o.length;
  w.textContent=hi&&o.length?`Open now: ${o.map(x=>x.name).join(', ')}. Duppy Night and Duppy Day films are posted every other day or every two days, never daily.`:''};
 /* 0.5.1 review 2: 0.5.0's Lean buttons left lean false in the Door (space.js mode(): High Juju opens only on a way both open and leaned on),
    and no control sets it now, so a stored false is turned back on once: an open way is a usable way, as the switches say */
 try{let v=await J.get('/api/mode');if(v&&v.lean&&typeof v.lean==='object'&&(v.lean.plan===false||v.lean.api===false))v=await J.post('/api/mode',{lean:{plan:true,api:true}});draw(v)}catch(e){chip.remove()}};
/* The Mojo Bag (Ambi, 26 Nov 2026): the money left in every pot, opened from the head's money chip in every room, phone and web.
   Each pot has a Juju name that says its job, then its real service in small brackets. High Juju's row is the week's room. */
const PCSS=document.createElement('style');PCSS.textContent=`button.chip.tank{cursor:pointer}
#mojo .total{display:flex;align-items:baseline;gap:4px 10px;flex-wrap:wrap;margin:2px 0 14px}#mojo .total .cap{flex-basis:100%} #mojo .total .readat{flex-basis:100%;text-align:right;font-size:13px} #mojo #mojoAgain{margin-left:auto;min-height:36px;font-size:13px} #mojo .pot .nr{color:var(--ash);font:400 14px/1.2 "Josefin Sans",sans-serif;white-space:normal} #mojo .pot.stale .m i{color:var(--need)}#mojo .total .fig{font:600 34px/1 "Spectral SC",serif;color:var(--bone)}#mojo .total span{color:var(--ash);font:400 15px/1.2 "Josefin Sans",sans-serif}
#mojo .pots{display:grid;gap:8px} #mojo .svcsum{margin:6px 0 0;color:var(--ash);font:400 14px/1.35 "Josefin Sans",sans-serif} #mojo .qbar{display:block;height:6px;margin-top:8px;background:var(--line);border-radius:3px;overflow:hidden} #mojo .qbar i{display:block;height:100%;background:var(--act)} #mojo .pot.low .qbar i{background:var(--need)}
#mojo .pot{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:12px;align-items:center;min-height:56px;padding:8px 14px;border:2px solid var(--line);background:var(--lift);color:var(--bone)}
#mojo .pot b{font:600 17px/1.2 "Spectral SC",serif}#mojo .pot small{color:var(--smoke);font:400 12px/1 "Josefin Sans",sans-serif;margin-left:6px;white-space:nowrap}
#mojo .pot .m{font:600 17px/1 "Josefin Sans",sans-serif;text-align:right;white-space:nowrap}#mojo .pot.low{border-color:var(--need)}#mojo .pot.low .m{color:var(--need)}
#mojo .pot .m i{display:block;font:400 12px/1.3 "Josefin Sans",sans-serif;font-style:normal;color:var(--ash);margin-top:3px;white-space:normal;max-width:36ch;margin-left:auto}
@media (max-width:560px){#mojo .pot{grid-template-columns:minmax(0,1fr);gap:4px}#mojo .pot .m{text-align:left;white-space:normal}#mojo .pot .m i{margin-left:0;max-width:none}}`;document.head.append(PCSS);
const usd=n=>'$'+(+n).toFixed(2),num=n=>typeof n==='number'&&isFinite(n),day=s=>{const d=new Date(s+'T12:00:00');return isNaN(d)?'':d.toLocaleDateString('en-GB',{day:'numeric',month:'short'})};
/* one call: /api/purse here, the Door's GET /v1/purse on the phone (docs/PHONE-CORE.md section 3); the same rows either way */
/* only a balance read from the service is money, each with the time it was read; a service with no balance to read says so.
   A tap reads them all again; the bag does it by itself when it opens with a figure older than 10 minutes. */
const hhmm=d=>(d=>String(d.getHours()).padStart(2,'0')+':'+String(d.getMinutes()).padStart(2,'0'))(d),ago=t=>{if(!t)return'';const d=Math.max(0,Date.now()/1000-t);return d<90?'at '+hhmm(new Date(t*1000)):d<3600?Math.round(d/60)+' min ago':d<86400?Math.round(d/3600)+' h ago':new Date(t*1000).toLocaleDateString('en-GB',{day:'numeric',month:'short'})};
let mojoBusy=false,mojoReadAt=null;
J.mojo=async(again)=>{const body=document.getElementById('mojoPots'),top=document.getElementById('mojoTotal');if(!body)return;
 J.money();
 /* 0.5.1 S5: a read that ran says so, "Read at 14:05" by the button, and each row says when it was read; a read that got no answer says that */
 let p;try{p=again?await call('POST','/api/purse/refresh',{},20000):await J.get('/api/purse')}catch(e){if(again){const b=document.getElementById('mojoAgain');if(b)J.say(b,'Did not answer at '+hhmm(new Date()));return}top.innerHTML=`<span>${J.esc(e.say||'Not read yet')}</span>`;return}
 if(again)mojoReadAt=new Date();
 /* each pot as a quota card (Hermes' quota plugin): the balance or the plan's percentage, a bar for a percentage, the 7-day spend and when it was read */
 const pct=r=>r.unit==='pct_week'?Math.round(r.left):r.unit==='week'?Math.round(r.left*100):null,
  fig=r=>!num(r.left)?'<span class="nr">Not read yet</span>':pct(r)!=null?`${pct(r)}% left`:usd(r.left),
  bar=r=>num(r.left)&&pct(r)!=null?`<span class="qbar" aria-hidden="true"><i style="width:${Math.max(2,Math.min(100,pct(r)))}%"></i></span>`:'',
  until=t=>{const d=(Date.parse(t)-Date.now())/36e5;return isFinite(d)&&d>0?(d<48?`resets in ${Math.round(d)} h`:`resets in ${Math.round(d/24)} days`):''},
  /* a pot with no figure: the Door's plain reason first (reason, or note), then its 7-day line; a figure: its 7-day line, when it was read,
     and the Door's note when there is one (High Juju: the plan's week is read on the Mac, so Read again here cannot move its time) */
  why=r=>r.reason||r.note||(r.say&&r.say!==r.week_line?r.say:''),
  under=r=>(!num(r.left)?[why(r),r.week_line||'']:[r.week_line||'',r.as_of?'read '+ago(r.as_of):'',r.note||'',r.resets_at?until(r.resets_at):'',r.runs_out&&Date.parse(r.runs_out)>Date.now()-864e5?'lasts to '+day(r.runs_out):'']).filter(Boolean).join(' · ');
 /* the big figure is Juju's own money, the pill's line (/api/money's left of its cap); the services' own balances are a small line under the pots (0.5.1 S1) */
 top.innerHTML=`${num(p.left)?`<b class="fig">${usd(p.left)}</b><span>${num(p.cap)?`left of ${usd(p.cap)}`:'left'}</span>`:'<span>Not read yet</span>'}<button class="btn bare" id="mojoAgain" type="button">${mojoBusy?'Reading':'Read again'}</button>${mojoReadAt?`<span class="readat">Read at ${hhmm(mojoReadAt)}</span>`:''}`;
 body.innerHTML=(p.rows||[]).map(r=>`<div class="pot${r.low?' low':''}${r.stale?' stale':''}"><span><b>${J.esc(r.name)}</b><small>(${J.esc(r.service)})</small>${bar(r)}</span><span class="m">${fig(r)}${under(r)?`<i>${J.esc(under(r))}</i>`:''}</span></div>`).join('')+(num(p.total)?`<p class="svcsum">The services hold ${usd(p.total)} in their own accounts</p>`:'');
 const b2=document.getElementById('mojoAgain');b2.onclick=()=>{if(mojoBusy)return;mojoBusy=true;b2.textContent='Reading';J.mojo(true).finally(()=>{mojoBusy=false;const x=document.getElementById('mojoAgain');if(x)x.textContent='Read again'})};
 if(!again&&p.stale&&!mojoBusy){mojoBusy=true;b2.textContent='Reading';J.mojo(true).finally(()=>{mojoBusy=false})}};
/* the pill reads again without a relaunch (0.5.1 S2: $1.81 stood for an hour after the cap rose): on return (visibilitychange is not
   fired reliably by the phone's WebView, so focus and pageshow too), each 60 s while seen, after any change the server took (a Make), and when the bag opens */
let moneyT=0;J.moneySoon=()=>{clearTimeout(moneyT);moneyT=setTimeout(()=>{if(!leaving)J.money()},800)};
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&!leaving)J.money()});
addEventListener('focus',()=>{if(!leaving)J.money()});addEventListener('pageshow',()=>{if(!leaving)J.money()});
setInterval(()=>{if(!document.hidden&&!leaving)J.money()},60000);
/* a page brought back by the browser's Back holds old answers: read everything again */
addEventListener('pageshow',e=>{if(e.persisted)location.reload()});
})();
/* the how-to guide (0.5.1): tips per room and What's new, in guide.js; notes.js holds the release lines it reads */
(function(){if(document.querySelector('script[src="guide.js"]'))return;for(const f of ['notes.js','guide.js']){const s=document.createElement('script');s.src=f;s.async=false;document.head.appendChild(s)}})();
