// HNub: Harmonic Notion's hub. Data, login and photos live in Supabase.
{
const $=s=>document.querySelector(s);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const okUrl=u=>/^https:\/\//i.test(u||'')?u:'';
const pad=n=>String(n).padStart(2,'0');
const ymd=d=>`${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`;
const today=()=>ymd(new Date());
const pDate=s=>{const [y,m,d]=String(s||'').split('-').map(Number);return new Date(y,(m||1)-1,d||1)};
const fmtHM=s=>{if(!s)return'';const [h,m]=s.split(':').map(Number);return new Date(2000,0,1,h,m).toLocaleTimeString([],{hour:'numeric',minute:'2-digit'})};
const fmtDay=s=>pDate(s).toLocaleDateString([],{weekday:'short',month:'short',day:'numeric'});
const PARTS=[['S1','Soprano 1'],['S2','Soprano 2'],['A1','Alto 1'],['A2','Alto 2'],['T1','Tenor 1'],['T2','Tenor 2'],['Bari','Baritone'],['Bass','Bass'],['VP','Vocal percussion']];
const PN=Object.fromEntries(PARTS);
const TYPES={rehearsal:'Rehearsal',gig:'Gig',social:'Social',other:'Other'};
const STAT={learning:'Learning',ready:'Performance-ready',retired:'Retired'};
const WEEK=['Mon','Tue','Wed','Thu','Fri','Sat','Sun'];
const ATT=[['p','Present'],['l','Late'],['x','Excused'],['a','Absent']];
const uuid=()=>crypto.randomUUID();

const CFG=window.HNUB||{};
const sb=(CFG.url&&CFG.key&&window.supabase)?window.supabase.createClient(CFG.url,CFG.key):null;

let previewAlum=false,realPrez=false,alum=false,myStatus='active',isPrez=false,core=false,me=null,myEmail='',admin=false,lead=false,painting=false,authMode='in',recovering=false;
let songF='all',songQ='',faqQ='',curPoll=null,selCell=null,showAllUp=false;
const R={};
const S={conf:[],settings:{},members:[],active:[],alumni:[],events:[],songs:[],ann:[],forms:[],elections:[],polls:[],rsvps:[],responses:[],cands:[],avail:[],att:[],faq:[],ask:[],photos:[],tree:[]};
const names={};let status='';

const nm=id=>names[id]||(id===me?'You':'A member');
const mem=id=>S.members.find(m=>m.id===id);
const docOf=(k,id)=>S[k].find(d=>d.id===id)||{};
const myDoc=k=>docOf(k,me);
const myRsvp=eid=>(myDoc('rsvps').e||{})[eid];
const myResp=fid=>(myDoc('responses').f||{})[fid];
const myAvail=pid=>(myDoc('avail').p||{})[pid]||[];
const canLead=()=>lead;
const errMsg=e=>{const m=String(e?.message||'');if(e?.code==='42501'||/row-level security|permission/i.test(m))return"You don't have permission to change that. Ask an officer.";return m||'Something went wrong. Try again.'};
const byName=(a,b)=>nm(a.id).localeCompare(nm(b.id));
let tt=0;function toast(t,ms=3500){const el=$('#toast');el.textContent=t;el.hidden=false;clearTimeout(tt);if(ms)tt=setTimeout(()=>el.hidden=true,ms)}
function empty(t){return `<div class="empty">${esc(t)}</div>`}
function upcoming(){return S.events.filter(e=>e.date>=today()).sort((a,b)=>(a.date+(a.start||'')).localeCompare(b.date+(b.start||'')))}
function counts(eid){const c={yes:0,maybe:0,no:0};for(const r of S.rsvps){const v=(r.e||{})[eid];if(v)c[v]++}return c}

/* ---------- data ---------- */
const TABLES=['allowed','profiles','events','rsvps','attendance','songs','announcements','forms','responses','elections','candidates','polls','availability','faq','questions','photos','tree','conflicts','anon_responses','fun_days','fun_spins','icca','letters','practice','practice_config'];
async function run(p){const {error}=await p;if(error)throw error}
async function load(t){const {data,error}=await sb.from(t).select('*').limit(5000);if(error){console.warn(t,error.message);return}R[t]=data||[];derive();if(t==='profiles')checkBirthdays();if(t==='photos')signPhotos();if(t==='profiles')signAvatars();sched()}
async function W(t,p){await run(p);await load(t)}
const groupBy=(rows,key,val)=>{const m={};for(const r of rows||[]){(m[r.user_id]||(m[r.user_id]={id:r.user_id,[key]:{}}))[key][val(r).k]=val(r).v}return Object.values(m)};
const titleCase=t=>String(t||'').replace(/(^|[\s\-\/(])(\p{L})/gu,(m,a,b)=>a+b.toUpperCase());
function derive(){
  const al=R.allowed||[],pr=R.profiles||[];
  const alBy=Object.fromEntries(al.map(a=>[a.email,a]));
  for(const p of pr)names[p.id]=p.name||alBy[p.email]?.name||'';
  const mine=alBy[myEmail];admin=!!mine?.title||!!mine?.is_officer;isPrez=mine?.title==='President';lead=['President','Vice President'].includes(mine?.title);core=['President','Vice President','Music Director'].includes(mine?.title);
  const idOf=title=>pr.find(p=>alBy[p.email]?.title===title)?.id||'';
  S.settings={president:idOf('President'),vp:idOf('Vice President'),titles:Object.fromEntries(pr.filter(p=>alBy[p.email]?.title).map(p=>[p.id,alBy[p.email].title]))};
  myStatus=alBy[myEmail]?.status||'active';alum=myStatus==='alumni';
  const stOf=p=>alBy[p.email]?.status||'active';
  S.members=pr.filter(p=>(!al.length||alBy[p.email])&&stOf(p)!=='alumni').map(p=>({...p,status:stOf(p)}));
  S.active=S.members.filter(p=>p.status==='active');
  S.alumni=pr.filter(p=>alBy[p.email]&&stOf(p)==='alumni').map(p=>({...p,status:'alumni'}));
  realPrez=isPrez;if(previewAlum&&realPrez){alum=true;myStatus='alumni';admin=lead=core=isPrez=false}
  S.events=(R.events||[]).map(e=>({id:e.id,title:titleCase(e.title),type:e.type,date:e.date,start:e.start_t,end:e.end_t,loc:e.loc,notes:e.notes,abroad:e.abroad,alumni:e.alumni}));
  S.rsvps=groupBy(R.rsvps,'e',r=>({k:r.event_id,v:r.status}));
  S.att=groupBy(R.attendance,'e',r=>({k:r.event_id,v:r.status}));
  S.songs=R.songs||[];
  S.ann=(R.announcements||[]).filter(a=>!alum||a.alumni).map(a=>({...a,at:a.created_at}));
  if(alum)S.events=S.events.filter(e=>['gig','social'].includes(e.type)&&!isReh(e));
  S.forms=(R.forms||[]).map(f=>({...f,desc:f.descr,at:f.created_at}));
  S.responses=groupBy(R.responses,'f',r=>({k:r.form_id,v:{a:r.answers||{},at:r.at}}));
  S.elections=(R.elections||[]).map(e=>({...e,desc:e.descr}));
  S.cands=groupBy(R.candidates,'r',r=>({k:r.election_id,v:{link:r.link,statement:r.statement,at:r.at}}));
  S.polls=(R.polls||[]).map(p=>({...p,fromH:p.from_h,toH:p.to_h,at:p.created_at}));
  S.avail=groupBy(R.availability,'p',r=>({k:r.poll_id,v:r.slots||[]}));
  S.faq=R.faq||[];S.ask=(R.questions||[]).map(q=>({...q,at:q.created_at}));
  S.conf=R.conflicts||[];S.anon=R.anon_responses||[];
  S.photos=(R.photos||[]).map(p=>({...p,at:p.created_at}));S.tree=R.tree||[];
}

/* ---------- render ---------- */
let rq=0;function sched(){if(rq)return;rq=requestAnimationFrame(()=>{rq=0;if(!painting&&!spinning)render()})}
let curProfile=null,bdayPreview=false;
function route(){let h=location.hash.slice(1)||'home';if(h==='alumni-preview'){previewAlum=true;history.replaceState(null,'','#home');h='home';derive()}if(h==='birthday-preview'){bdayPreview=true;history.replaceState(null,'','#home');h='home';setTimeout(()=>confetti(220),300)}if(h==='profile'){curProfile=me;return'profile'}if(h.startsWith('profile-')){curProfile=h.slice(8);return'profile'}if(h.startsWith('poll-')){curPoll=h.slice(5);return'poll'}return h}
/* who an item (form, poll, election, announcement, event) is for: Active always, Abroad if ticked, Inactive never */
const forStat=(x,st)=>(st||'active')==='active'||(st==='abroad'&&!!x?.abroad);
const forMe=x=>forStat(x,myStatus);
const expectedFor=x=>S.members.filter(m=>forStat(x,m.status));
const audChk=(x,alumLabel)=>`<div class="aud"><p style="margin:18px 0 0;font-weight:600">Who gets this</p><p class="help" style="margin:2px 0 0">Active members always. Inactive members never.</p>${chk('Also include Abroad members','abroad',x.abroad)}${alumLabel?chk(alumLabel,'alumni',x.alumni):''}</div>`;
const audVals=(fd,x,alum_)=>{const o={};if(fd.get('abroad')||x.abroad)o.abroad=!!fd.get('abroad');if(alum_&&(fd.get('alumni')||x.alumni))o.alumni=!!fd.get('alumni');return o};
const audErr=r=>{if(r.error&&/abroad|alumni/.test(r.error.message))r.error={message:'Choosing who gets this needs a quick database update first: run audience-update.sql in Supabase.'};return r};
const ALUM_OFF=['practice','forms','elections','when','faq','conflicts','attendance','fun'];
function render(){
  if(mustInstall()&&!recovering){document.body.classList.add('signedout');drawHero(false);$('#view').innerHTML=installWall();return}
  const out=!me||recovering;
  document.body.classList.toggle('signedout',out);
  if(!sb){$('#view').innerHTML=setupView();drawHero(false);return}
  if(out){drawHero(false);$('#view').innerHTML=authView();return}
  if(R.allowed&&!R.allowed.length){drawHero(false);$('#view').innerHTML=`<div class="auth"><img src="hn-mark.png" alt="" style="width:110px"><h1>Members only</h1><p class="mut">${esc(myEmail)} isn't on the Harmonic Notion list. Ask an officer to add you.</p><button class="ghost" data-act="signout">Sign out</button></div>`;return}
  const r=route();
  document.querySelectorAll('#tabs a').forEach(a=>a.classList.toggle('on',a.getAttribute('href')==='#'+(r==='poll'?'when':r==='icca'?'music':r==='profile'&&curProfile!==me?'people':r)));
  $('#setbtn').hidden=!isPrez;
  document.querySelectorAll('a[href="#profile"]:not(#tabs a)').forEach(x=>x.classList.toggle('on',r==='profile'&&curProfile===me));
  const attTab=document.querySelector('#tabs a[href="#attendance"]');if(attTab)attTab.hidden=!admin;
  for(const k of ALUM_OFF){const t=document.querySelector(`#tabs a[href="#${k}"]`);if(t&&k!=='attendance')t.hidden=alum}
  document.body.classList.toggle('alum',alum);
  if(alum&&ALUM_OFF.includes(r==='poll'?'when':r)){location.replace('#home');return}
  const on=document.querySelector('#tabs a.on'),tb=$('#tabs');if(on&&tb.scrollWidth>tb.clientWidth&&(on.offsetLeft<tb.scrollLeft||on.offsetLeft+on.offsetWidth>tb.scrollLeft+tb.clientWidth))tb.scrollLeft=on.offsetLeft-16;
  drawHero(r==='home');
  if(r==='attendance'&&!admin){if(R.allowed){location.replace('#home');return}$('#view').innerHTML='<p class="mut">Loading…</p>';return}
  if(funLocked()&&r!=='fun'){location.replace('#fun');return}
  document.body.classList.toggle('gated',funLocked());
  const v={practice:vPractice,icca:vIcca,fun:vFun,conflicts:vConf,profile:vProfile,home:vHome,music:vMusic,attendance:vAtt,photos:vPhotos,tree:vTree,people:vPeople,forms:vForms,elections:vElect,when:vWhen,poll:vPoll,faq:vFaq}[r]||vHome;
  let top=status?`<div class="note">${esc(status)}</div>`:'';
  {const mp=me&&myPractice();if(mp&&mp.waiting_since&&!mp.seg_start&&location.hash!=='#practice')top+=`<div class="note stillnote"><span style="flex:1"><b>R u still rehearsing?</b> Your practice timer is paused.</span><button class="btn small" data-act="pAnswer" data-v="1">Yes</button><button class="ghost small" data-act="pAnswer" data-v="0">No</button></div>`;
   else if(mp&&mp.seg_start&&location.hash!=='#practice')top+=`<a class="note pnote" href="#practice"><span style="flex:1">● Practicing: <b data-live="${esc(mp.id)}">${fmtHMS(pSecs(mp))}</b></span><span class="small">Open timer</span></a>`}
  if(previewAlum&&realPrez)top+=`<div class="note previewbar"><span style="flex:1"><b>Alumni preview.</b> This is what alumni see. Only you can see this preview.</span><button class="btn" data-act="exitPreview">Exit preview</button></div>`;
  const mp=prof(me);if(r==='home'&&mp.id&&!mp.avatar&&!mp.nickname&&!mp.hometown)top+=`<div class="note"><span style="flex:1">Welcome to HNub, ${esc((names[me]||'').split(' ')[0]||'friend')}! Add a profile picture and a few fun facts so the group can get to know you.</span><button class="btn" data-act="editMe">Set up my profile</button></div>`;
  const y=scrollY;$('#view').innerHTML=top+v();scrollTo(0,y);
  if(r==='music')drawSongs();if(r==='faq')drawFaq();if(r==='tree')layoutTree();
}
window.addEventListener('hashchange',()=>{$('#gtip').hidden=true;selCell=null;closeSheet();render();scrollTo(0,0)});
const addBtn=(act,label,ok=admin)=>ok?`<button class="ghost" data-act="${act}">+ ${esc(label)}</button>`:'';
const head=(t,btns='')=>`<div class="hd"><h1>${esc(t)}</h1><span class="sp"></span>${btns}</div>`;

function setupView(){return `<div class="auth"><img src="hn-mark.png" alt="" style="width:110px"><h1>Almost there</h1><p class="mut">HNub isn't connected to its database yet. Add the Supabase project URL and key to config.js.</p></div>`}
function authView(){
  if(recovering)return `<form class="auth" id="authf"><img src="wordmark.png" alt="Harmonic Notion" style="width:200px"><h1>New password</h1>
   <label class="f">New password<input name="pw" type="password" autocomplete="new-password" minlength="8" required></label>
   <button class="btn wide">Save password</button><p class="err" id="autherr" role="alert"></p></form>`;
  const t={in:['Sign in','Sign in'],up:['Create your account','Create account'],reset:['Reset password','Email me a reset link']}[authMode];
  return getAppCard(false)+`<form class="auth" id="authf" novalidate><img src="wordmark.png" alt="Harmonic Notion" style="width:220px"><h1>${t[0]}</h1>
  ${authMode==='up'?'<p class="mut small" style="margin:0">Use your Vanderbilt email and choose a password.</p>':''}
  <label class="f">Vanderbilt email<input name="email" type="email" autocomplete="email" required placeholder="first.m.last@vanderbilt.edu"></label>
  ${authMode!=='reset'?`<label class="f">Password<input name="pw" type="password" autocomplete="${authMode==='up'?'new-password':'current-password'}" required></label>`:''}
  ${authMode==='up'?'<label class="f">Confirm password<input name="pw2" type="password" autocomplete="new-password" required></label><p class="help">At least 8 characters.</p>':''}
  <button class="btn wide">${t[1]}</button><p class="err" id="autherr" role="alert"></p>
  <div class="authlinks">${authMode!=='in'?'<button type="button" class="link" data-auth="in">Back to sign in</button>':'<button type="button" class="link" data-auth="up">First time? Create your account</button><button type="button" class="link" data-auth="reset">Forgot password?</button>'}</div></form>`;
}
document.addEventListener('submit',async e=>{
  if(e.target.id!=='authf')return;e.preventDefault();
  const f=e.target,fd=new FormData(f),err=$('#autherr'),b=f.querySelector('.btn');
  const email=String(fd.get('email')||'').trim().toLowerCase(),pw=String(fd.get('pw')||'');
  err.textContent='';b.disabled=true;
  try{
    if(recovering){if(pw.length<8)throw{message:'Use at least 8 characters.'};await run(sb.auth.updateUser({password:pw}));recovering=false;toast('Password updated ✓');start();render();return}
    if(!email)throw{message:'Enter your email.'};
    if(authMode==='reset'){await run(sb.auth.resetPasswordForEmail(email,{redirectTo:location.origin+location.pathname}));err.style.color='var(--cy)';err.textContent='If that email is on the list, a reset link is on its way.';return}
    if(!pw)throw{message:'Enter your password.'};
    if(authMode==='up'){
      if(pw.length<8)throw{message:'Use at least 8 characters.'};if(pw!==fd.get('pw2'))throw{message:"The passwords don't match."};
      const {data,error}=await sb.auth.signUp({email,password:pw});
      if(error)throw /database error|not_allowed|saving new user/i.test(error.message)?{message:"That email isn't on the Harmonic Notion list. Check the spelling, or ask an officer."}:/already registered|already exists/i.test(error.message)?{message:'You already have an account: sign in instead.'}:error;
      if(!data.session){err.style.color='var(--cy)';err.textContent='Check your email to confirm your account, then sign in.';return}
    }else{
      const {error}=await sb.auth.signInWithPassword({email,password:pw});
      if(error)throw /invalid login/i.test(error.message)?{message:"That email and password don't match. First time here? Create your account."}:error;
    }
  }catch(x){err.style.color='';err.textContent=x?.message||'Something went wrong.'}finally{b.disabled=false}
});

/* ---------- hero slideshow ---------- */
const purl={};
async function signPhotos(force){
  const need=S.photos.map(p=>p.path).filter(p=>force||!purl[p]);
  for(let i=0;i<need.length;i+=100){const {data}=await sb.storage.from('photos').createSignedUrls(need.slice(i,i+100),7200);for(const d of data||[])if(d.signedUrl)purl[d.path]=d.signedUrl}
  if(need.length){heroKey=null;sched()}
}
async function signAvatars(force){
  const need=(R.profiles||[]).map(p=>p.avatar).filter(p=>p&&(force||!purl[p]));
  if(!need.length)return;const {data}=await sb.storage.from('photos').createSignedUrls(need,7200);for(const d of data||[])if(d.signedUrl)purl[d.path]=d.signedUrl;sched();
}
setInterval(()=>{if(me&&sb){signPhotos(true);signAvatars(true)}},100*60*1000);
let slides=[],si=0,heroKey=null,slTimer=0,paused=false,front='A';
function shuffle(a){a=[...a];for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a}
function drawHero(on){
  const h=$('#hero');h.hidden=!on;if(!on){stopSlides();return}
  const ids=S.photos.map(p=>p.path).filter(p=>purl[p]),key=[...ids].sort().join(',');
  if(key!==heroKey){heroKey=key;slides=shuffle(ids);si=0;stopSlides();
    const st=$('#stage');
    if(!slides.length){st.innerHTML=`<div class="empty-hero"><img src="hn-mark.png" alt=""></div><img class="sl" id="slA" alt=""><img class="sl" id="slB" alt="">`}
    else{st.querySelector('.empty-hero')?.remove();showSlide()}
    $('#pp').hidden=slides.length<2;$('#dots').hidden=!slides.length;
  }
  if(slides.length>1&&!slTimer&&!paused)slTimer=setInterval(()=>{si=(si+1)%slides.length;showSlide()},3000);
  const nx=upcoming()[0];
  $('#heronext').innerHTML=nx?`<div class="k">NEXT UP · ${esc(fmtDay(nx.date).toUpperCase())}</div><div class="t">${esc(nx.title)}</div><div class="m">${esc(fmtHM(nx.start))}${nx.loc?' · '+esc(nx.loc):''}</div>`:`<div class="m">${slides.length?'':'No photos yet. Tap “Add photos” to start the slideshow.'}</div>`;
}
function showSlide(){
  if(!slides.length)return;const src=purl[slides[si]];if(!src)return;
  const a=$('#slA'),b=$('#slB'),next=front==='A'?b:a,cur=front==='A'?a:b;
  const go=()=>{next.classList.add('show');cur.classList.remove('show');front=front==='A'?'B':'A'};
  next.onload=go;next.src=src;if(next.complete&&next.naturalWidth)go();
  $('#dots').textContent=`${si+1} / ${slides.length}`;
  const nx=purl[slides[(si+1)%slides.length]];if(nx){const pre=new Image();pre.src=nx}
}
function stopSlides(){clearInterval(slTimer);slTimer=0}
$('#pp').onclick=()=>{paused=!paused;$('#pp').textContent=paused?'Play':'Pause';$('#pp').setAttribute('aria-label',paused?'Play slideshow':'Pause slideshow');if(paused)stopSlides();else drawHero(true)};

/* ---------- photos ---------- */
async function shrink(f){
  try{const bm=await createImageBitmap(f);const s=Math.min(1,1800/Math.max(bm.width,bm.height));
    if(s===1&&f.size<1.5e6&&/jpeg|png|webp/.test(f.type))return f;
    const c=document.createElement('canvas');c.width=Math.round(bm.width*s);c.height=Math.round(bm.height*s);c.getContext('2d').drawImage(bm,0,0,c.width,c.height);
    const b=await new Promise(r=>c.toBlob(r,'image/jpeg',.82));if(!b)throw new Error('encode');return b}
  catch(e){if(/jpeg|png|webp|gif/.test(f.type)&&f.size<8e6)return f;throw e}
}
let uploading=false;
async function uploadPhotos(files){
  if(!me)return;
  if(uploading){toast('Still uploading the last batch. Add more when it finishes.');return}
  const list=[...files].filter(f=>f.type.startsWith('image/')||/\.(heic|heif|jpe?g|png|webp|gif)$/i.test(f.name));
  if(!list.length){toast('No photos found in that selection.');return}
  uploading=true;let ok=0,fail=0,next=0;
  const show=()=>toast(`Uploading photos… ${ok+fail} of ${list.length} done`,0);show();
  const one=async f=>{
    const b=await shrink(f);const ext={'image/png':'png','image/webp':'webp','image/gif':'gif'}[b.type]||'jpg';const path=`${me}/${uuid()}.${ext}`;
    await run(sb.storage.from('photos').upload(path,b,{contentType:b.type||'image/jpeg'}));await run(sb.from('photos').insert({path,by:me}));
  };
  const worker=async()=>{while(next<list.length){const f=list[next++];try{await one(f);ok++}catch(e){fail++;console.warn(e)}show();if((ok+fail)%12===0)load('photos')}};
  try{await Promise.all(Array.from({length:Math.min(4,list.length)},worker))}finally{uploading=false}
  await load('photos');
  toast(fail?`${ok} added · ${fail} couldn't be uploaded (try JPEG or PNG)`:`${ok} photo${ok===1?'':'s'} added ✓`,6000);
}
async function filesFromDrop(dt){
  const entries=[...(dt.items||[])].map(i=>i.webkitGetAsEntry?.()).filter(Boolean);
  if(!entries.length)return [...(dt.files||[])];
  const out=[];
  const walk=async en=>{
    if(en.isFile){try{out.push(await new Promise((r,j)=>en.file(r,j)))}catch(e){}}
    else if(en.isDirectory){const rd=en.createReader();let batch;do{batch=await new Promise((r,j)=>rd.readEntries(r,j));for(const b of batch)await walk(b)}while(batch.length)}
  };
  for(const en of entries)await walk(en);
  return out;
}
let dragDepth=0;
const hasFiles=e=>[...(e.dataTransfer?.types||[])].includes('Files');
document.addEventListener('dragenter',e=>{if(!me||!hasFiles(e))return;e.preventDefault();dragDepth++;$('#drop').hidden=false});
document.addEventListener('dragover',e=>{if(!me||!hasFiles(e))return;e.preventDefault();e.dataTransfer.dropEffect='copy'});
document.addEventListener('dragleave',e=>{if(!me||!hasFiles(e))return;if(--dragDepth<=0){dragDepth=0;$('#drop').hidden=true}});
document.addEventListener('drop',async e=>{if(!me||!hasFiles(e))return;e.preventDefault();dragDepth=0;$('#drop').hidden=true;
  toast('Reading photos…',0);const files=await filesFromDrop(e.dataTransfer);uploadPhotos(files)});
$('#pf').onchange=e=>{const f=e.target.files;if(f&&f.length)uploadPhotos(f);e.target.value=''};
function vPhotos(){
  const ps=[...S.photos].sort((a,b)=>String(b.at||'').localeCompare(String(a.at||'')));
  return head('Photos',`<button class="btn" data-act="upload">+ Add photos</button>`)+`<p class="mut" style="margin:-4px 0 16px">${ps.length} photo${ps.length===1?'':'s'} · every photo here rotates through the Home slideshow.</p><div class="dz" data-act="upload" role="button" tabindex="0"><b>Tap to choose photos</b><span>Select as many as you want at once. On a computer, you can also drag photos or a whole folder anywhere onto this page.</span></div>`+
  (ps.length?`<div class="pgrid">${ps.map(p=>`<button data-act="photo" data-id="${esc(p.id)}" aria-label="Open photo">${purl[p.path]?`<img loading="lazy" src="${esc(purl[p.path])}" alt="">`:''}</button>`).join('')}</div>`:empty('No photos yet. Add the group chat pics here.'));
}
function photoSheet(p){
  sheet('Photo',`${purl[p.path]?`<img class="lb" src="${esc(purl[p.path])}" alt="">`:''}<p class="small mut">Added by ${esc(nm(p.by))}${p.at?' · '+esc(new Date(p.at).toLocaleDateString()):''}</p>`,
  {wide:true,onDelete:(p.by===me||admin)?async()=>{await W('photos',sb.from('photos').delete().eq('id',p.id));sb.storage.from('photos').remove([p.path])}:null});
}

/* ---------- views ---------- */
function roomSheet(ev){
  if(!ev)return;
  sheet(ev.loc?'Change the room':'Set the room',`<p class="small mut" style="margin:0">${esc(ev.title)} · ${esc(fmtDay(ev.date))}${ev.start?' · '+esc(fmtHM(ev.start)):''}</p>`+fld('Room','loc',ev.loc||'','text','required placeholder="Blair 1120" autocomplete="off"')+chk('Send everyone a notification','tell',true),
  {onSubmit:async fd=>{const loc=gv(fd,'loc');await W('events',sb.from('events').update({loc}).eq('id',ev.id));if(fd.get('tell')&&loc!==(ev.loc||''))notify('room',ev.id)}});
  setTimeout(()=>{const i=$('#shf [name=loc]');i&&i.focus()},50);
}
function eventCard(ev){
  const d=pDate(ev.date),r=myRsvp(ev.id),c=counts(ev.id);
  return `<article class="ev"><div class="when"><b>${d.toLocaleDateString([],{weekday:'short'})}</b><span>${d.getDate()}</span><i>${d.toLocaleDateString([],{month:'short'})}</i></div>
  <div><span class="tag t-${esc(ev.type)}">${esc(TYPES[ev.type]||'Event')}</span><h3>${esc(ev.title)}</h3>
  <p class="meta">${esc(fmtHM(ev.start))}${ev.end?' – '+esc(fmtHM(ev.end)):''} · ${ev.loc?esc(ev.loc):'Location TBA'}</p>
  ${ev.notes?`<p style="margin:0;white-space:pre-wrap;font-size:14px">${esc(ev.notes)}</p>`:''}
  ${admin?`<div class="rsvp">${isReh(ev)?`<button class="${ev.loc?'link':'ghost small'}" data-act="setRoom" data-id="${esc(ev.id)}">${ev.loc?'Change room':'Set room'}</button>`:''}<button class="link" data-act="editEvent" data-id="${esc(ev.id)}">Edit</button></div>`:''}</div></article>`;
}
/* ---------- push notifications ---------- */
const notify=(kind,id)=>{try{sb.functions.invoke('notify',{body:{kind,id}}).catch(()=>{})}catch(e){}};
const pushSupported=()=>'serviceWorker' in navigator&&'PushManager' in window&&'Notification' in window;
const isIOS=()=>/iPad|iPhone|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
const standalone=()=>matchMedia('(display-mode: standalone)').matches||navigator.standalone===true;
let swReg=null,pushState='unknown';
if('serviceWorker' in navigator)navigator.serviceWorker.register('sw.js').then(r=>{swReg=r;refreshPush()}).catch(()=>{});
async function refreshPush(){
  if(!pushSupported()){pushState=isIOS()&&!standalone()?'ios-install':'unsupported';sched();return}
  if(Notification.permission==='denied'){pushState='denied';sched();return}
  try{const r=swReg||await navigator.serviceWorker.ready;const sub=await r.pushManager.getSubscription();pushState=sub?'on':'off'}catch(e){pushState='off'}sched();
}
const b64u=s=>{const p='='.repeat((4-s.length%4)%4),b=atob((s+p).replace(/-/g,'+').replace(/_/g,'/'));return Uint8Array.from(b,c=>c.charCodeAt(0))};
async function pushOn(btn){
  btn.disabled=true;btn.textContent='Turning on…';
  try{
    const perm=await Notification.requestPermission();if(perm!=='granted'){pushState=perm==='denied'?'denied':'off';throw{message:'Notifications weren\'t allowed.'}}
    const {data,error}=await sb.functions.invoke('notify',{body:{kind:'key'}});
    if(error||!data?.publicKey){let why='';try{const r=error?.context;if(r){why=`${r.status} `;const t=await r.text();why+=t.slice(0,160)}else why=String(error?.message||'no reply')}catch(_){why=String(error?.message||'')}
      throw{message:`The notification server didn't answer (${why.trim()||'no key'}). Send Cameron a screenshot of this.`}}
    const r=swReg||await navigator.serviceWorker.ready;
    let sub=await r.pushManager.getSubscription();if(!sub)sub=await r.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:b64u(data.publicKey)});
    const j=sub.toJSON();await run(sb.from('push_subs').upsert({endpoint:j.endpoint,user_id:me,p256dh:j.keys.p256dh,auth:j.keys.auth}));
    pushState='on';toast('Notifications are on ✓');notify('test');
  }catch(e){toast(e?.name==='NotAllowedError'||/denied/i.test(e?.message||'')?'Notifications are blocked for HNub. Allow them in your phone or browser settings, then try again.':e?.name==='AbortError'?'Your browser couldn\'t connect to its notification service. Try again in a minute.':(e?.message||'Notifications couldn\'t be turned on.'),7000)}
  sched();
}
async function pushOff(btn){
  btn.disabled=true;try{const r=swReg||await navigator.serviceWorker.ready;const sub=await r.pushManager.getSubscription();
    if(sub){await sb.from('push_subs').delete().eq('endpoint',sub.endpoint);await sub.unsubscribe()}pushState='off';toast('Notifications are off on this device.')}catch(e){toast(errMsg(e))}sched();
}
function notifCard(){
  const st={on:['On for this device','You\'ll get notified about announcements, new forms and polls, elections, conflicts and birthdays.','<button class="ghost" data-act="pushTest">Send a test</button><button class="ghost" data-act="pushOff">Turn off</button>'],
    off:['Off','Get a notification on this device when there\'s an announcement, a new form or poll, an election, a conflict update or a birthday.','<button class="btn" data-act="pushOn">Turn on notifications</button>'],
    'ios-install':['Add HNub to your Home Screen first','On iPhone, notifications only work from the Home Screen app. In Safari tap <b>Share</b> (the square with an arrow) → <b>Add to Home Screen</b>, open HNub from your Home Screen, then come back here to turn them on.',''],
    denied:['Blocked','Notifications are blocked for HNub on this device. Turn them on in your phone or browser settings (Settings → Notifications → HNub), then come back here.',''],
    unsupported:['Not available here','This browser can\'t receive notifications. Try Chrome on Android or a computer, or HNub from your iPhone Home Screen.',''],
    unknown:['Checking…','','']}[pushState]||['','',''];
  return `<section class="card notif"><div class="row"><div style="flex:1;min-width:220px"><div class="small mut">Notifications</div><b class="ns ns-${pushState}">${st[0]}</b><p class="small mut" style="margin:6px 0 0">${st[1]}</p></div><div class="row">${st[2]}</div></div></section>`;
}
/* ---------- get the app (install prompt) ---------- */
let installEvt=null;
addEventListener('beforeinstallprompt',e=>{e.preventDefault();installEvt=e;sched()});
addEventListener('appinstalled',()=>{installEvt=null;toast('HNub is installed ✓');sched()});
const isPhone=()=>/Android|iPhone|iPad|iPod/i.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
const isAndroid=()=>/Android/i.test(navigator.userAgent);
const getAppDismissed=()=>{try{return localStorage.getItem('hnub-getapp-x')==='1'}catch(e){return false}};
function getAppCard(dismissable){
  if(standalone()||!isPhone()||(dismissable&&getAppDismissed()))return '';
  const ios=isIOS();
  const steps=ios?`<ol class="gsteps"><li>Tap the <b>Share</b> button <span class="mut">(the square with an arrow, at the bottom of Safari or top right in Chrome)</span>.</li><li>Scroll down and tap <b>Add to Home Screen</b>, then <b>Add</b>.</li><li>Open <b>HNub</b> from your Home Screen. That's the app!</li></ol>`
    :installEvt?`<button class="btn" data-act="installApp" style="margin-top:6px">Install HNub</button>`
    :`<ol class="gsteps"><li>Tap the <b>⋮</b> menu in the top right of Chrome.</li><li>Tap <b>Install app</b> or <b>Add to Home screen</b>.</li><li>Open <b>HNub</b> from your home screen.</li></ol>`;
  return `<section class="getapp"><img src="apple-touch-icon.png" alt="" class="gicon"><div style="flex:1;min-width:200px"><b>Get the HNub app</b><p class="small" style="margin:2px 0 6px;color:#d4d4d8">Put HNub on your home screen so it opens like an app${ios?' and can send you notifications':''}.</p>${steps}</div>${dismissable?'<button class="x sm" data-act="getAppX" aria-label="Dismiss">×</button>':''}</section>`;
}
const inAppBrowser=()=>/Instagram|FBAN|FBAV|GroupMe|Snapchat|Line\/|LinkedInApp|GSA\//i.test(navigator.userAgent);
const mustInstall=()=>isPhone()&&!standalone();
function installWall(){
  const ios=isIOS(),inapp=inAppBrowser();
  const steps=inapp?`<ol class="gsteps big"><li>This link opened inside another app. Tap <b>⋯</b> or the compass icon and choose <b>Open in ${ios?'Safari':'Chrome'}</b>.</li><li>Then follow the steps that appear there.</li></ol>`
    :ios?`<ol class="gsteps big"><li>Tap the <b>Share</b> button <span class="mut">(the square with an arrow, at the bottom of Safari or top right in Chrome)</span>.</li><li>Scroll down and tap <b>Add to Home Screen</b>, then <b>Add</b>.</li><li>Close this page and open <b>HNub</b> from your Home Screen.</li></ol>`
    :installEvt?`<button class="btn big" data-act="installApp" style="margin:6px 0 10px">Install HNub</button><p class="small mut">Then open HNub from your home screen.</p>`
    :`<ol class="gsteps big"><li>Tap the <b>⋮</b> menu in the top right of Chrome.</li><li>Tap <b>Install app</b> or <b>Add to Home screen</b>.</li><li>Close this page and open <b>HNub</b> from your home screen.</li></ol>`;
  return `<div class="wall"><img src="apple-touch-icon.png" alt="HNub" class="wicon"><h1>Get the HNub app</h1><p class="mut">HNub only opens from your home screen. It takes 10 seconds:</p>${steps}<p class="small mut" style="margin-top:18px">Already added it? Open <b>HNub</b> from your home screen instead of this page.</p></div>`;
}
/* ---------- Fun Wheel ---------- */
const funKey=()=>'hnub-fun-'+today();
let funSeenMem='',funLoading=false,funErr='',spinning=false;
const funSeen=()=>{if(funSeenMem===today())return true;try{return localStorage.getItem(funKey())==='1'}catch(e){return false}};
const markFunSeen=()=>{funSeenMem=today();try{localStorage.setItem(funKey(),'1')}catch(e){};if(me&&sb)sb.from('fun_spins').upsert({day:today(),user_id:me},{onConflict:'day,user_id',ignoreDuplicates:true}).then(()=>load('fun_spins'))};
const funToday=()=>(R.fun_days||[]).find(f=>f.day===today());
const funLocked=()=>!!(me&&R.profiles&&R.allowed?.length&&myStatus==='active'&&!funSeen()&&!funErr);
async function ensureFun(){
  if(funToday()||funLoading)return;funLoading=true;
  try{const {data,error}=await sb.functions.invoke('notify',{body:{kind:'fun_pick'}});if(error||!data?.fun)throw error||new Error('no pick');await load('fun_days')}
  catch(e){funErr="Today's wheel couldn't load. You can still use HNub.";}
  funLoading=false;sched();
}
const WCOL=['#2be4ee','#ff3fc8','#1a1a1f','#f4f4f5','#7c5cff','#ffcf33'];
function wheelSVG(people){
  const n=people.length,R0=150,c=160,parts=[];
  people.forEach((p,i)=>{const a0=(i/n)*2*Math.PI-Math.PI/2,a1=((i+1)/n)*2*Math.PI-Math.PI/2,big=a1-a0>Math.PI?1:0;
    const x0=c+R0*Math.cos(a0),y0=c+R0*Math.sin(a0),x1=c+R0*Math.cos(a1),y1=c+R0*Math.sin(a1);
    const col=n%WCOL.length===1&&i===n-1?WCOL[2]:WCOL[i%WCOL.length],dark=['#2be4ee','#f4f4f5','#ffcf33'].includes(col);
    const mid=(a0+a1)/2,tx=c+R0*.62*Math.cos(mid),ty=c+R0*.62*Math.sin(mid),deg=mid*180/Math.PI;
    const label=(names[p.id]||'?').split(' ')[0];
    parts.push(`<path d="M${c} ${c}L${x0.toFixed(2)} ${y0.toFixed(2)}A${R0} ${R0} 0 ${big} 1 ${x1.toFixed(2)} ${y1.toFixed(2)}Z" fill="${col}" stroke="#09090b" stroke-width="2"/>`+
      `<text x="${tx.toFixed(2)}" y="${ty.toFixed(2)}" transform="rotate(${(deg>90||deg<-90?deg+180:deg).toFixed(1)} ${tx.toFixed(2)} ${ty.toFixed(2)})" fill="${dark?'#09090b':'#f4f4f5'}" font-size="${n>14?10:n>9?12:14}" font-weight="700" text-anchor="middle" dominant-baseline="middle" font-family="Inter Tight,Inter,sans-serif">${esc(label.slice(0,12))}</text>`)});
  return `<svg viewBox="0 0 320 320" class="wsvg" aria-hidden="true"><g id="wrot" style="transform-origin:160px 160px">${parts.join('')}</g><circle cx="160" cy="160" r="26" fill="#09090b" stroke="#f4f4f5" stroke-width="3"/><text x="160" y="161" fill="#f4f4f5" font-size="13" font-weight="800" text-anchor="middle" dominant-baseline="middle" font-family="Inter Tight,sans-serif">HN</text></svg>`;
}
function spinActivity(){
  const sp=R.fun_spins||[],t=today(),ppl=[...S.active].sort((a,b)=>nm(a.id).localeCompare(nm(b.id)));
  const done=new Set(sp.filter(x=>x.day===t).map(x=>x.user_id)),yes=ppl.filter(p=>done.has(p.id)),no=ppl.filter(p=>!done.has(p.id));
  const days=[...Array(7)].map((_,i)=>{const d=new Date();d.setDate(d.getDate()-i);return ymd(d)});
  const when=id=>{const r=sp.find(x=>x.day===t&&x.user_id===id);return r?.at?new Date(r.at).toLocaleTimeString([],{hour:'numeric',minute:'2-digit'}):''};
  return `<section class="card act"><div class="row"><h2 style="flex:1">Spin activity</h2><span class="small mut">Only the President and VP see this</span></div>
   <div class="small" style="margin:6px 0 10px"><b>${yes.length}</b> of ${ppl.length} have spun today</div>
   <div class="actcols"><div><div class="small done" style="margin-bottom:4px">Spun today</div>${yes.length?yes.map(p=>`<div class="actrow">${avatar(p.id)}<span>${esc(nm(p.id))}</span><span class="small mut">${esc(when(p.id))}</span></div>`).join(''):'<p class="small mut">Nobody yet</p>'}</div>
   <div><div class="small due" style="margin-bottom:4px">Hasn't spun yet</div>${no.length?no.map(p=>`<div class="actrow">${avatar(p.id)}<span>${esc(nm(p.id))}</span></div>`).join(''):'<p class="small mut">Everyone has spun!</p>'}</div></div>
   <div class="small mut" style="margin-top:12px">Last 7 days: ${days.map(d=>`${esc(pDate(d).toLocaleDateString([],{weekday:'short'}))} ${sp.filter(x=>x.day===d).length}`).join(' · ')}</div></section>`;
}
function vFun(){
  ensureFun();
  const f=funToday(),people=[...S.active].sort((a,b)=>a.id.localeCompare(b.id));
  const seen=funSeen(),idx=f?people.findIndex(p=>p.id===f.user_id):-1;
  const intro=funLocked()?`<div class="note" style="border-left-color:var(--cy)"><span style="flex:1"><b>Daily Fun Wheel.</b> Spin today's wheel to unlock HNub.</span></div>`:'';
  const bc=pcfg(),onBreakNow=!!(bc.starts&&bc.ends&&today()>=bc.starts&&today()<=bc.ends);
  const breakNote=onBreakNow?`<div class="note" style="border-left-color:var(--warn)"><span style="flex:1"><b>🏠 Break mode</b> until ${esc(fmtDay(bc.ends))}: the wheel only picks tasks you can do from home.${lead?' Change the dates in Practice → Break settings.':''}</span></div>`:'';
  const hist=(R.fun_days||[]).filter(d=>d.day<today()).sort((a,b)=>b.day.localeCompare(a.day)).slice(0,7);
  const result=f&&seen&&!spinning?funResult(f):'';
  return head('Fun')+intro+breakNote+`<div class="funwrap"><div class="wheel"><div class="pin" aria-hidden="true"></div>${people.length?wheelSVG(people):''}</div>
   <div class="funside">${funErr?`<div class="note">${esc(funErr)}</div>`:!f?`<p class="mut">Getting today's wheel ready…</p>`:''}
   ${f&&!seen?`<p class="whoq" style="margin:0 0 14px;font-size:17px">Who has to do today's task?</p><button class="btn big" data-act="spin" ${spinning?'disabled':''}>${spinning?'Spinning…':'Spin the wheel'}</button>`:''}
   <div id="funres">${result}</div></div></div>
   ${isPrez?`<div class="card row" style="border-left:3px solid var(--warn)"><span style="flex:1"><b>See the nag.</b> <span class="small mut">Sends you the every-2-hours reminder that today's pick gets. Only you see this.</span></span><button class="ghost small" data-act="nagPreview">Send me a sample nag</button></div>`:''}
   ${lead?spinActivity():''}
   ${hist.length?`<section><h2 style="margin-bottom:10px">Earlier this week</h2>${hist.map(d=>`<div class="card row" style="flex-wrap:nowrap">${avatar(d.user_id)}<div style="flex:1"><div class="small mut">${esc(fmtDay(d.day))}</div><b>${esc(nm(d.user_id))}</b><div class="small" style="color:#d4d4d8">${esc(d.task)}</div></div>${d.done_at?'<span class="fdone sm">✓ Done</span>':''}</div>`).join('')}</section>`:''}
`;
}
function funResult(f){
  const mine=f.user_id===me;
  return `<div class="funres ${mine?'me':''}">${avatar(f.user_id,'lg')}<div class="small" style="letter-spacing:.06em;font-weight:700;color:var(--warn);margin-top:10px">${mine?"IT'S YOU!":"TODAY'S PICK"}</div>
   <h2>${esc(nm(f.user_id))}</h2>${nick(f.user_id)}<p class="task">${esc(f.task)}</p>
   ${f.done_at?`<div class="fdone">✓ Done! ${mine?'Thank you.':''}</div>`:mine?`<button class="btn fdo" data-act="funTaskDone">I did it ✓</button><div class="small mut" style="margin:8px 0 4px">HNub will bug you every 2 hours until you tap this.</div>`:lead?`<button class="link small" data-act="funTaskDone">Mark as done</button>`:'<div class="small mut" style="margin-bottom:6px">Not done yet…</div>'}
   ${funLocked()||document.body.classList.contains('gated')?`<button class="btn" data-act="funDone">Continue to HNub</button>`:`<button class="ghost small" data-act="spin">Watch it spin again</button>`}</div>`;
}
function spinWheel(){
  const f=funToday();if(!f||spinning)return;
  const people=[...(R.profiles||[])].sort((a,b)=>a.id.localeCompare(b.id)),n=people.length,idx=people.findIndex(p=>p.id===f.user_id);if(idx<0||!n)return;
  spinning=true;render();
  const g=$('#wrot');if(!g){spinning=false;return}
  const center=(idx+.5)/n*360,jitter=(Math.random()-.5)*(360/n)*.6,target=360*7-center+jitter;
  const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
  g.style.transition='none';g.style.transform='rotate(0deg)';void g.getBoundingClientRect();
  g.style.transition=reduce?'none':'transform 5.2s cubic-bezier(.12,.68,.08,1)';g.style.transform=`rotate(${target}deg)`;
  setTimeout(()=>{spinning=false;markFunSeen();$('#funres')&&($('#funres').innerHTML=funResult(f));const btn=$('[data-act=spin].big');btn&&btn.remove();$('.whoq')?.remove();confetti(120)},reduce?50:5400);
}
/* ---------- emoji picker (every emoji, searchable) ---------- */
let EMO=null,emoP=null;
const ECATS=[[0,'😀','Smileys'],[1,'👋','People'],[3,'🐸','Animals'],[4,'🍕','Food'],[5,'🛴','Travel'],[6,'⚽','Activities'],[7,'💡','Objects'],[8,'💜','Symbols'],[9,'🏳️','Flags']];
const loadEmoji=()=>emoP||(emoP=fetch('https://cdn.jsdelivr.net/npm/emojibase-data@16.0.3/en/compact.json').then(r=>{if(!r.ok)throw 0;return r.json()}).then(d=>{EMO=d.filter(e=>e.group!=null&&e.group!==2&&e.unicode).sort((a,b)=>(a.order||0)-(b.order||0)).map(e=>({u:e.unicode,g:e.group,k:((e.label||e.annotation||'')+' '+(e.tags||[]).join(' ')+' '+(e.shortcodes||[]).join(' ')).toLowerCase()}));return EMO}).catch(()=>{emoP=null;throw 0}));
function emojiPicker(onPick){
  let cat=0;const grid=$('#egrid'),q=$('#esearch'),cats=$('#ecats');if(!grid)return;
  cats.innerHTML=ECATS.map(([g,e,l])=>`<button type="button" data-g="${g}" class="${g===cat?'on':''}" aria-label="${l}" title="${l}">${e}</button>`).join('');
  const draw=()=>{if(!EMO)return;const t=q.value.trim().toLowerCase();
    const list=t?EMO.filter(e=>t.split(/\s+/).every(w=>e.k.includes(w))).slice(0,240):EMO.filter(e=>e.g===cat);
    grid.innerHTML=list.length?list.map(e=>`<button type="button" data-u="${esc(e.u)}" aria-label="${esc(e.k.split(' ').slice(0,3).join(' '))}">${esc(e.u)}</button>`).join(''):'<p class="help">No emoji match that. You can also type one into the box above.</p>';
    cats.querySelectorAll('button').forEach(b=>b.classList.toggle('on',!t&&+b.dataset.g===cat))};
  loadEmoji().then(draw).catch(()=>{grid.innerHTML='<p class="help">The emoji list didn\'t load. Type any emoji into the box above from your keyboard.</p>'});
  q.addEventListener('input',draw);
  cats.addEventListener('click',e=>{const b=e.target.closest('[data-g]');if(!b)return;cat=+b.dataset.g;q.value='';draw();grid.scrollTop=0});
  grid.addEventListener('click',e=>{const b=e.target.closest('[data-u]');if(!b)return;grid.querySelectorAll('.on').forEach(x=>x.classList.remove('on'));b.classList.add('on');onPick(b.dataset.u)});
}
/* ---------- birthdays ---------- */
const todayMD=()=>{const d=new Date();return `${pad(d.getMonth()+1)}-${pad(d.getDate())}`};
const isLeap=y=>y%4===0&&(y%100!==0||y%400===0);
function bdayToday(b){if(!b)return false;const t=todayMD();if(b===t)return true;return b==='02-29'&&t==='02-28'&&!isLeap(new Date().getFullYear())}
const birthdayPeople=()=>(R.profiles||[]).filter(p=>bdayToday(p.birthday)||(bdayPreview&&p.id===me));
function confetti(n=180){
  if(matchMedia('(prefers-reduced-motion: reduce)').matches)return;
  const c=document.createElement('canvas');c.className='confetti';document.body.appendChild(c);const x=c.getContext('2d');
  const fit=()=>{c.width=innerWidth*devicePixelRatio;c.height=innerHeight*devicePixelRatio;x.setTransform(devicePixelRatio,0,0,devicePixelRatio,0,0)};fit();addEventListener('resize',fit);
  const cols=['#2be4ee','#ff3fc8','#f4f4f5','#ffcf33','#7c5cff'],W=innerWidth,H=innerHeight;
  const ps=Array.from({length:n},(_,i)=>({x:W/2+(Math.random()-.5)*W*.3,y:H*.35,vx:(Math.random()-.5)*16,vy:-Math.random()*16-6,s:6+Math.random()*7,r:Math.random()*6,vr:(Math.random()-.5)*.4,c:cols[i%cols.length],w:Math.random()<.5}));
  const rain=Array.from({length:n/2},(_,i)=>({x:Math.random()*W,y:-20-Math.random()*H*.6,vx:(Math.random()-.5)*2,vy:2+Math.random()*3,s:5+Math.random()*6,r:Math.random()*6,vr:(Math.random()-.5)*.3,c:cols[i%cols.length],w:true}));
  const all=[...ps,...rain],t0=performance.now();
  const tick=t=>{const e=t-t0;x.clearRect(0,0,W,H);
    for(const p of all){p.vy+=.35;p.vx*=.99;p.vy=Math.min(p.vy,7);p.x+=p.vx+(p.w?Math.sin((e+p.r*300)/300)*.8:0);p.y+=p.vy;p.r+=p.vr;
      x.save();x.globalAlpha=Math.max(0,Math.min(1,(5200-e)/1200));x.translate(p.x,p.y);x.rotate(p.r);x.fillStyle=p.c;x.fillRect(-p.s/2,-p.s/4,p.s,p.s/2);x.restore()}
    if(e<5200)requestAnimationFrame(tick);else{c.remove();removeEventListener('resize',fit)}};
  requestAnimationFrame(tick);
}
let bdayChecked='';
function checkBirthdays(){
  if(!R.profiles||!me)return;const day=today();if(bdayChecked===day)return;bdayChecked=day;
  const seen=k=>{try{if(localStorage.getItem(k))return true;localStorage.setItem(k,'1')}catch(e){}return false};
  const bp=birthdayPeople();if(!bp.length)return;
  if(bp.some(p=>bdayToday(p.birthday)))notify('birthdays');
  if(bp.some(p=>p.id===me)){if(!seen('hnub-bday-me-'+day))setTimeout(()=>confetti(220),400)}
  else if(!seen('hnub-bday-'+day)){setTimeout(()=>confetti(90),400);toast(`It's ${bp.map(p=>(names[p.id]||'').split(' ')[0]||'someone').join(' and ')}'s birthday today!`,6000)}
}
function bdayBanner(){
  const bp=birthdayPeople();if(!bp.length)return'';
  const mine=bp.find(p=>p.id===me),others=bp.filter(p=>p.id!==me);
  return (mine?`<section class="bday me"><button class="bdc" data-act="confetti" aria-label="More confetti">${avatar(me,'lg')}</button><div><div class="bk">TODAY IS YOUR DAY</div><h2>Happy birthday, ${esc((names[me]||'').split(' ')[0]||'friend')}!</h2><p>The whole group has been told. Tap your picture for more confetti.</p></div></section>`:'')+
   others.map(p=>`<section class="bday"><a href="#profile-${esc(p.id)}">${avatar(p.id,'lg')}</a><div><div class="bk">BIRTHDAY TODAY</div><h2>It's ${esc(nm(p.id))}'s birthday!</h2>${nick(p.id)}<p>Make sure to wish them a happy birthday.</p></div><button class="ghost" data-act="confetti">Celebrate</button></section>`).join('');
}
let evView='list',calMonth=null,calDay=null;
try{evView=localStorage.getItem('hnub-evview')||'list'}catch(e){}
function calHTML(){
  const now=new Date();if(!calMonth)calMonth=new Date(now.getFullYear(),now.getMonth(),1);
  const y=calMonth.getFullYear(),m=calMonth.getMonth(),first=new Date(y,m,1).getDay(),n=new Date(y,m+1,0).getDate(),t=today();
  const byDay={};for(const e of S.events)(byDay[e.date]||(byDay[e.date]=[])).push(e);
  Object.values(byDay).forEach(l=>l.sort((a,b)=>String(a.start||'').localeCompare(String(b.start||''))));
  let g=['Sun','Mon','Tue','Wed','Thu','Fri','Sat'].map(d=>`<div class="cdw">${d}</div>`).join('')+'<div class="cday blank"></div>'.repeat(first);
  for(let d=1;d<=n;d++){const k=ymd(new Date(y,m,d)),ev=byDay[k]||[];
    g+=`<button class="cday ${k===t?'today':''} ${k===calDay?'sel':''} ${k<t?'past':''}" data-act="calDay" data-v="${k}" aria-label="${esc(fmtDay(k))}${ev.length?', '+ev.length+' event'+(ev.length>1?'s':''):''}"><span class="cn">${d}</span>${ev.slice(0,2).map(e=>`<span class="cev t-${esc(e.type)}">${esc(e.title)}</span>`).join('')}${ev.length>2?`<span class="cmore">+${ev.length-2}</span>`:''}<span class="cdots">${ev.slice(0,3).map(e=>`<i class="t-${esc(e.type)}"></i>`).join('')}</span></button>`}
  const sel=calDay&&byDay[calDay]||[];
  return `<div class="cal2"><div class="ch"><button class="ghost" data-act="calNav" data-v="-1" aria-label="Previous month">‹</button><b>${esc(calMonth.toLocaleDateString([],{month:'long',year:'numeric'}))}</b><button class="ghost" data-act="calNav" data-v="1" aria-label="Next month">›</button></div><div class="cgrid">${g}</div></div>
   ${calDay?`<h3 style="margin:16px 0 10px">${esc(fmtDay(calDay))}</h3>${sel.length?sel.map(eventCard).join(''):empty('Nothing on this day.')}`:'<p class="small mut" style="margin-top:10px">Tap a day to see its events.</p>'}`;
}
function annCard(a){return `<article class="card ann">${a.pinned?'<div class="pin">PINNED</div>':''}<h3>${esc(a.title)}</h3><div class="small mut">${a.at?esc(new Date(a.at).toLocaleDateString([],{month:'short',day:'numeric'})):''}${a.by?' · '+esc(nm(a.by)):''}${a.alumni&&!alum?' · <span style="color:var(--warn)">Alumni can see this</span>':''}</div>${a.body?`<p>${esc(a.body)}</p>`:''}${lead?`<button class="link" data-act="editAnn" data-id="${esc(a.id)}">Edit</button>`:''}</article>`}
const DONATE='https://give.vanderbilt.edu/campaigns/55130/donations/new?a=9246364';
const letters=()=>[...(R.letters||[])].sort((a,b)=>String(b.created_at||'').localeCompare(String(a.created_at||'')));
function letterCard(l,mine){return `<article class="card letter"><div class="row" style="gap:10px;flex-wrap:nowrap">${avatar(l.by)}<div style="flex:1;min-width:0"><b>${esc(nm(l.by)||'An HN alum')}</b><div class="small mut">${l.occasion?'For '+esc(l.occasion)+' · ':''}${l.created_at?esc(new Date(l.created_at).toLocaleDateString([],{month:'short',day:'numeric',year:'numeric'})):''}</div></div></div><p>${esc(l.body)}</p>${mine?`<div class="row"><button class="link" data-act="editLetter" data-id="${esc(l.id)}">Edit</button></div>`:realPrez&&!previewAlum?`<div class="row"><button class="link small danger" data-act="delLetter" data-id="${esc(l.id)}">Delete</button></div>`:''}</article>`}
function letterSheet(l={}){
  if(previewAlum){toast("That's just the preview: only real alumni can send letters.");return}
  sheet(l.id?'Edit your letter':'Write a Good Luck Letter',`<p class="help" style="margin-top:0">Your letter goes to everyone in HN right now, and they'll get a notification.</p>`+fld('What is it for? (optional)','occasion',l.occasion,'text','placeholder="ICCA, the Winter Concert, finals week…"')+area('Your letter','body',l.body,'required placeholder="Dear HN…" style="min-height:180px"'),
  {submit:l.id?'Save':'Send letter',onSubmit:async fd=>{const id=l.id||uuid();
    await W('letters',sb.from('letters').upsert({id,occasion:gv(fd,'occasion')||null,body:gv(fd,'body'),by:l.by||me}).then(r=>{if(r.error&&/letters/.test(r.error.message))r.error={message:'Letters need a quick database update first: run letters.sql in Supabase.'};return r}));
    if(!l.id){notify('letter',id);toast('Sent! The group will love it.')}},
   onDelete:l.id?()=>W('letters',sb.from('letters').delete().eq('id',l.id)):null});
}
function allLettersSheet(){sheet(`Good luck letters (${letters().length})`,letters().map(l=>letterCard(l,false)).join('')||empty('No letters yet.'),{wide:true})}
function vAlumHome(){
  const up=upcoming(),shown=showAllUp?up:up.slice(0,3);
  const ann=[...S.ann].sort((a,b)=>(b.pinned?1:0)-(a.pinned?1:0)||String(b.at||'').localeCompare(String(a.at||'')));
  const first=(names[me]||'').split(' ')[0]||'friend';
  return bdayBanner()+`<div class="note alumnote"><span style="flex:1"><b>Welcome back, ${esc(first)}!</b> You're an HN alum. Come see us perform, listen to the repertoire, add photos, and keep your profile up to date.</span></div>
  <div class="alumacts"><div class="card alumact"><div style="font-size:28px">💌</div><div style="flex:1"><b>Write a Good Luck Letter</b><div class="small mut">Send the current group some love before a show, ICCA or finals.</div></div><button class="btn" data-act="addLetter">Write</button></div>
  <div class="card alumact donate"><div style="font-size:28px">💸</div><div style="flex:1"><b>Donate</b><div class="small mut">(please, we are in dire need of money)</div></div><a class="btn" href="${DONATE}" target="_blank" rel="noopener">Donate</a></div></div>
  <div class="grid2"><section><div class="hd"><h2>Come see us</h2><span class="sp"></span>${up.length?`<span class="segv"><button data-act="evView" data-v="list" class="${evView==='list'?'on':''}">List</button><button data-act="evView" data-v="cal" class="${evView==='cal'?'on':''}">Calendar</button></span>`:''}</div>
  ${evView==='cal'&&up.length?calHTML():`${shown.length?shown.map(eventCard).join(''):empty('No shows on the calendar right now. Check back soon!')}
  ${up.length>3?`<button class="ghost" data-act="moreUp">${showAllUp?'Show fewer':`See all ${up.length} upcoming shows`}</button>`:''}`}</section>
  <section style="margin-top:0"><h2 style="margin-bottom:14px">News from HN</h2>${ann.length?ann.map(annCard).join(''):empty('No alumni news yet.')}
  ${(()=>{const mine=letters().filter(l=>l.by===me);return mine.length?`<h2 style="margin:28px 0 14px">Your letters</h2>${mine.map(l=>letterCard(l,true)).join('')}`:''})()}
  <div class="card row" style="margin-top:16px"><div><b>The current group</b><div class="small mut">${S.members.length} members · ${S.alumni.length} alumni on HNub</div></div><span class="sp"></span><a class="ghost" href="#people">See everyone</a></div></section></div>`;
}
function vHome(){
  if(alum)return vAlumHome();
  const up=upcoming(),shown=showAllUp?up:up.slice(0,2);
  const todo=S.forms.filter(f=>forMe(f)&&!f.closed&&!myResp(f.id)),polls=S.polls.filter(p=>forMe(p)&&!p.closed&&!myAvail(p.id).length),els=S.elections.filter(e=>forMe(e)&&isOpenE(e)&&!(e.mode==='interest'&&(myDoc('cands').r||{})[e.id]));
  const ann=[...S.ann].sort((a,b)=>(b.pinned?1:0)-(a.pinned?1:0)||String(b.at||'').localeCompare(String(a.at||'')));
  return getAppCard(true)+bdayBanner()+`<div class="grid2"><section><div class="hd"><h2>Upcoming events</h2><span class="sp"></span><span class="segv"><button data-act="evView" data-v="list" class="${evView==='list'?'on':''}">List</button><button data-act="evView" data-v="cal" class="${evView==='cal'?'on':''}">Calendar</button></span>${addBtn('addEvent','Add event')}</div>
  ${evView==='cal'?calHTML():`${shown.length?shown.map(eventCard).join(''):empty('Nothing on the calendar yet.')}
  ${up.length>2?`<button class="ghost" data-act="moreUp">${showAllUp?'Show fewer':`See all ${up.length} upcoming events`}</button>`:''}`}${(()=>{const ls=letters();return ls.length?`<div class="hd" style="margin-top:28px"><h2>Good luck letters 💌</h2><span class="sp"></span>${ls.length>2?`<button class="ghost" data-act="allLetters">Read all ${ls.length}</button>`:''}</div>${ls.slice(0,2).map(l=>letterCard(l,false)).join('')}`:''})()}</section>
  <section style="margin-top:0"><h2 style="margin-bottom:14px">Your to-dos</h2>
  ${todo.map(f=>`<div class="card row"><div><b>${esc(f.title)}</b>${f.due?`<div class="small ${f.due<today()?'due':'mut'}">Due ${esc(fmtDay(f.due))}</div>`:''}</div><span class="sp"></span><button class="btn" data-act="fill" data-id="${esc(f.id)}">Fill out</button></div>`).join('')}
  ${polls.map(p=>`<div class="card row"><div><b>${esc(p.title)}</b><div class="small mut">Mark when you're free</div></div><span class="sp"></span><a class="btn" href="#poll-${esc(p.id)}">Add times</a></div>`).join('')}
  ${els.map(e=>`<div class="card row"><div><b>Election: ${esc(e.position)}</b><div class="small mut">${e.mode==='interest'?'Sign up if interested':'Watch the speeches'}${e.deadline?' · by '+esc(fmtDeadline(e.deadline)):''}</div></div><span class="sp"></span><a class="ghost" href="#elections">${e.mode==='interest'?'Sign up':'Open'}</a></div>`).join('')}
  ${lead?S.events.filter(e=>e.date===today()&&isReh(e)).map(e=>`<div class="card row" style="border-color:var(--cy)"><div><b>Take attendance</b><div class="small mut">${esc(e.title)} today${e.start?' · '+esc(fmtHM(e.start)):''}</div></div><span class="sp"></span><button class="btn" data-act="takeAtt" data-id="${esc(e.id)}">Open</button></div>`).join(''):''}
  ${isPrez?(()=>{const d=S.conf.filter(c=>c.status!=='pending'&&c.decided_by&&c.decided_by!==me&&c.prez_seen===false);return d.length?`<div class="card" style="border-color:var(--warn)"><b>Conflict decisions to double-check</b><div class="small mut" style="margin:2px 0 8px">Decided by someone else since you last looked.</div>${d.map(c=>`<div class="row small" style="padding:6px 0;border-top:1px solid var(--line)"><span style="flex:1"><b>${esc(nm(c.user_id))}</b> · ${esc(KIND[c.kind]||'')} · ${esc(evLabel(S.events.find(e=>e.id===c.event_id)))}<br><span class="st st-${esc(c.status)}">${esc(STATUS[c.status])}</span> by ${esc(nm(c.decided_by))}</span><button class="ghost small" data-act="confSeen" data-id="${esc(c.id)}">Looks good</button></div>`).join('')}</div>`:''})():''}
  ${core&&S.conf.some(c=>c.status==='pending')?`<div class="card row"><div><b>Conflict requests</b><div class="small mut">${S.conf.filter(c=>c.status==='pending').length} waiting for review</div></div><span class="sp"></span><a class="btn" href="#conflicts">Review</a></div>`:''}
  ${!todo.length&&!polls.length&&!els.length&&!(core&&S.conf.some(c=>c.status==='pending'))?empty("You're all caught up."):''}
  <div class="hd" style="margin-top:28px"><h2>Announcements</h2><span class="sp"></span>${addBtn('addAnn','Post')}</div>
  ${ann.length?ann.map(annCard).join(''):empty('No announcements yet.')}</section></div>`;
}
const isReh=e=>/rehearsal/i.test(e?.title||'');
function attStats(uid){const e=(docOf('att',uid).e)||{};const c={p:0,l:0,x:0,a:0};for(const id in e)if(c[e[id]]!=null&&S.events.some(v=>v.id===id&&isReh(v)))c[e[id]]++;const n=c.p+c.l+c.a;c.rate=n?Math.round((c.p+c.l)/n*100):null;return c}
function vAtt(){
  const past=S.events.filter(e=>e.date<=today()&&isReh(e)).sort((a,b)=>(b.date+(b.start||'')).localeCompare(a.date+(a.start||'')));
  const rows=admin?[...S.active].sort(byName):(mem(me)?[mem(me)]:[]),my=attStats(me);
  let out=head('Attendance');
  if(false)out+=`<div class="card row" style="margin-bottom:22px"><div><div class="small mut">Your attendance</div><div class="big">${my.rate==null?'—':my.rate+'%'}</div></div><span class="sp"></span><div class="small mut">${my.p} present · ${my.l} late · ${my.x} excused · ${my.a} absent</div></div>`;
  out+=`<section><h2 style="margin-bottom:10px">${admin?'Everyone':'Your record'}</h2>${rows.length?`<div class="card" style="padding:4px 8px;overflow-x:auto"><table><thead><tr><th>Name</th><th class="n">Present</th><th class="n">Late</th><th class="n">Excused</th><th class="n">Absent</th><th class="n">Rate</th><th></th></tr></thead><tbody>${rows.map(m=>{const c=attStats(m.id);return `<tr><td><b style="font-weight:500">${esc(nm(m.id))}</b>${nick(m.id)?'<br>'+nick(m.id):''}</td><td class="n">${c.p}</td><td class="n">${c.l}</td><td class="n">${c.x}</td><td class="n">${c.a}</td><td class="n">${c.rate==null?'—':c.rate+'%'}</td><td style="width:90px"><div class="bar"><i style="width:${c.rate||0}%"></i></div></td></tr>`}).join('')}</tbody></table></div><p class="small mut">Rate counts present and late; excused absences don't count against anyone.</p>`:empty('Nobody has signed up yet.')}</section>`;
  out+=`<section><h2 style="margin-bottom:10px">Rehearsals</h2>${past.length?past.map(e=>{const t={p:0,l:0,x:0,a:0};for(const d of S.att){const v=(d.e||{})[e.id];if(t[v]!=null)t[v]++}const mine=(myDoc('att').e||{})[e.id];
    return `<div class="card row"><div><span class="tag t-${esc(e.type)}">${esc(TYPES[e.type]||'Event')}</span><b style="display:block">${esc(e.title)}</b><div class="small mut">${esc(fmtDay(e.date))}${admin?` · ${t.p} present · ${t.l} late · ${t.x} excused · ${t.a} absent`:mine?' · You: '+esc(Object.fromEntries(ATT)[mine]):''}</div></div><span class="sp"></span>${lead?`<button class="btn" data-act="takeAtt" data-id="${esc(e.id)}">${t.p+t.l+t.x+t.a?'Edit attendance':'Take attendance'}</button>`:''}</div>`}).join(''):empty('Rehearsals show up here on the day they happen.')}</section>`;
  return out;
}
const fmtDur=s=>`${Math.floor((s||0)/60)}:${String((s||0)%60).padStart(2,'0')}`;
const parseDur=t=>{t=String(t||'').trim();if(!t)return 0;const m=/^(\d+):(\d{1,2})$/.exec(t);if(m)return +m[1]*60+ +m[2];const n=parseFloat(t);return isNaN(n)?NaN:Math.round(n*60)};
const iccaData=()=>{const r=(R.icca||[]).find(x=>x.id===1)?.data||{};return {comp:r.comp||{},limit:r.limit||720,set:(r.set||[]).filter(x=>x)}};
async function saveIcca(d){await W('icca',sb.from('icca').upsert({id:1,data:d}).then(r=>{if(r.error&&/icca/.test(r.error.message))r.error={message:'The ICCA section needs a quick database update first: run overnight-update.sql in Supabase.'};return r}))}
const musicTabs=on=>`<div class="subtabs"><a href="#music" class="${on==='rep'?'on':''}">Repertoire</a><a href="#icca" class="${on==='icca'?'on':''}">ICCA</a></div>`;
function vIcca(){
  const d=iccaData(),songOf=id=>S.songs.find(x=>x.id===id),set=d.set.filter(x=>songOf(x.song_id));
  return head('Music')+musicTabs('icca')+`<section class="card icca"><div class="hd" style="margin:0"><h2>ICCA set</h2><span class="sp"></span>${core?'<button class="ghost" data-act="iccaPick">Choose songs</button>':''}</div>
   ${set.length?`<ol class="setl">${set.map((x,i)=>{const sg=songOf(x.song_id),rl=recs(sg),full=rl.find(r=>r.part==='Full');
     return `<li><span class="sn">${i+1}</span><div style="flex:1;min-width:0"><b>${esc(sg.title)}</b>${sg.artist?`<div class="small mut">${esc(sg.artist)}</div>`:''}
      <div class="tracks" style="margin-top:8px">${full?`<button class="trk ${now.path===full.path?'on':''}" data-act="play" data-id="${esc(sg.id)}" data-p="${esc(full.path)}"><span class="pi">▶</span>Full mix</button>`:''}${trackOf((sg.tracks||{})._sheet)||rl.length?`<button class="ghost small" data-act="viewSheet" data-id="${esc(sg.id)}">${trackOf((sg.tracks||{})._sheet)?'Sheet music':'Part recordings'}</button>`:''}</div></div>
      ${core&&set.length>1?`<div class="mv"><button class="ghost small" data-act="iccaMove" data-i="${i}" data-v="-1" ${i?'':'disabled'} aria-label="Move up">↑</button><button class="ghost small" data-act="iccaMove" data-i="${i}" data-v="1" ${i<set.length-1?'':'disabled'} aria-label="Move down">↓</button></div>`:''}</li>`}).join('')}</ol>`:`<p class="mut" style="margin:12px 0 0">${core?'Tap Choose songs to pick which repertoire songs are in the ICCA set.':'The ICCA set hasn\'t been picked yet.'}</p>`}</section>`;
}
function iccaPick(){
  if(!S.songs.length){toast('Add songs to the repertoire first.');return}
  const d=iccaData(),on=new Set(d.set.map(x=>x.song_id));
  const list=[...S.songs].sort((a,b)=>String(a.title).localeCompare(String(b.title)));
  sheet('Songs in the ICCA set',`<p class="small mut" style="margin:0">Check every song we're doing at ICCA.</p>`+list.map(s=>`<label class="chk"><input type="checkbox" name="song" value="${esc(s.id)}" ${on.has(s.id)?'checked':''}>${esc(s.title)}</label>`).join(''),
  {onSubmit:async fd=>{const pick=new Set(fd.getAll('song'));
    const set=d.set.filter(x=>pick.has(x.song_id)).map(x=>({song_id:x.song_id}));
    list.forEach(s=>{if(pick.has(s.id)&&!set.some(x=>x.song_id===s.id))set.push({song_id:s.id})});
    await saveIcca({set})}});
}

function vMusic(){
  return head('Music',addBtn('addSong','Add song'))+musicTabs('rep')+`<input class="search" id="songq" type="search" placeholder="Search songs, artists, arrangers" value="${esc(songQ)}" aria-label="Search songs">
  <div class="chips">${[['all','All'],...Object.entries(STAT)].map(([k,l])=>`<button data-act="songf" data-v="${k}" class="${songF===k?'on':''}">${esc(l)}</button>`).join('')}</div><div id="songlist"></div>`;
}
const TRACKS=[['Full','Full mix'],...PARTS,['Solo','Solo']];
const PARTOPTS=[['Full','Full mix'],['Sop','Soprano'],['S1','Soprano 1'],['S2','Soprano 2'],['Alto','Alto'],['A1','Alto 1'],['A2','Alto 2'],['Tenor','Tenor'],['T1','Tenor 1'],['T2','Tenor 2'],['Bari','Baritone'],['Bass','Bass'],['VP','Vocal percussion'],['Solo','Solo'],['Other','Other']];
const partName=k=>(PARTOPTS.find(p=>p[0]===k)||[,k])[1];
const partShort=k=>k==='Full'?'Full mix':k;
// recordings: tracks.list = [{part,path,name}]; older songs kept one per fixed slot
function recs(s){const tr=s?.tracks||{};let l=Array.isArray(tr.list)?tr.list.filter(x=>x&&x.path):TRACKS.map(([k])=>trackOf(tr[k])&&{part:k,...tr[k]}).filter(Boolean);
  const o=k=>{const i=PARTOPTS.findIndex(p=>p[0]===k);return i<0?99:i};return [...l].sort((a,b)=>o(a.part)-o(b.part))}
const trackOf=v=>v&&typeof v==='object'&&v.path?v:null;
function drawSongs(){
  const el=$('#songlist');if(!el)return;const q=songQ.toLowerCase();
  const list=S.songs.filter(s=>(songF==='all'||s.status===songF)&&(!q||[s.title,s.artist,s.arranger,s.soloist].join(' ').toLowerCase().includes(q))).sort((a,b)=>String(a.title).localeCompare(String(b.title)));
  el.innerHTML=list.length?`<div class="songs">${list.map(s=>{const tr=s.tracks||{};const rl=recs(s),links=Array.isArray(tr.list)?[]:TRACKS.filter(([k])=>okUrl(tr[k]));
   return `<article class="card" style="margin:0"><span class="tag">${esc(STAT[s.status]||'Learning')}</span><h3>${esc(s.title)}</h3>
  ${s.artist?`<div class="small" style="color:#d4d4d8">Originally by ${esc(s.artist)}</div>`:''}
  <div class="small mut">${[s.arranger?'Arr. '+esc(s.arranger):'',s.soloist?'Solo: '+esc(s.soloist):''].filter(Boolean).join(' · ')}</div>${s.notes?`<p style="margin:8px 0 0;white-space:pre-wrap;font-size:14px">${esc(s.notes)}</p>`:''}
  ${(()=>{const full=rl.find(r=>r.part==='Full'),others=rl.filter(r=>r!==full),hasSheet=trackOf(tr._sheet);
    const btns=[full?`<button class="trk ${now.path===full.path?'on':''}" data-act="play" data-id="${esc(s.id)}" data-p="${esc(full.path)}" aria-label="Play full mix"><span class="pi">▶</span>Full mix</button>`:'',
      hasSheet?`<button class="ghost small" data-act="viewSheet" data-id="${esc(s.id)}">View sheet music</button>`:others.length?`<button class="ghost small" data-act="viewSheet" data-id="${esc(s.id)}">Part recordings</button>`:'',
      ...(!hasSheet&&okUrl(s.sheet)?[`<a class="ghost small" href="${esc(s.sheet)}" target="_blank" rel="noopener">Sheet music ↗</a>`]:[]),
      ...links.map(([k])=>`<a class="trk" href="${esc(tr[k])}" target="_blank" rel="noopener">${esc(k)} ↗</a>`)].filter(Boolean);
    return btns.length?`<div class="tracks">${btns.join('')}</div>`:''})()}
  ${admin?`<button class="link" data-act="editSong" data-id="${esc(s.id)}">Edit</button>`:''}</article>`}).join('')}</div>`:empty(S.songs.length?'No songs match.':'No songs in the repertoire yet.');
}
async function viewSheet(s){
  const f=trackOf((s?.tracks||{})._sheet);let u='';
  if(f){const {data,error}=await sb.storage.from('photos').createSignedUrl(f.path,3600);if(error||!data?.signedUrl){toast("The sheet music couldn't be loaded.");return}u=data.signedUrl}
  const img=!!f&&(/^image\//.test(f.type||'')||/\.(png|jpe?g|webp|gif|heic)$/i.test(f.path));
  const rl=recs(s);
  const bar=rl.length?`<div class="tracks follow"><span class="small mut">Listen along:</span>${rl.map(r=>`<button type="button" class="trk ${now.path===r.path?'on':''}" data-act="play" data-id="${esc(s.id)}" data-p="${esc(r.path)}" aria-label="Play ${esc(partName(r.part))} recording"><span class="pi">${now.path===r.path&&!au.paused?'❚❚':'▶'}</span>${esc(partShort(r.part))}</button>`).join('')}${rl.length>1?`<button type="button" class="trk mixbtn" data-act="mixOpen" data-id="${esc(s.id)}" aria-expanded="false">🎚 Mix</button>`:''}</div><div id="mixslot"></div>`:'';
  if(!f){sheet(`${s.title}: part recordings`,bar.replace('Listen along:','Pick a part:')||empty('No recordings yet.'));return}
  // Phones (and tablets) can't scroll a PDF inside an iframe and only show page 1, so draw every page into the sheet instead.
  const drawPages=!img&&(matchMedia('(pointer:coarse)').matches||innerWidth<900);
  sheet(`${s.title}: sheet music`,bar+(img?`<img class="lb sheetimg" src="${esc(u)}" alt="Sheet music">`:drawPages?`<div class="pdfpages" id="pdfpages" aria-label="Sheet music for ${esc(s.title)}"><div class="small mut" style="padding:30px;text-align:center">Loading sheet music…</div></div>`:`<iframe class="pdfv" src="${esc(u)}" title="Sheet music for ${esc(s.title)}"></iframe>`),
    {wide:true,extra:`<a class="ghost" href="${esc(u)}" target="_blank" rel="noopener">Open full screen</a>`});
  if(drawPages)renderPdf(u,$('#pdfpages'),s.title);
}
let pdfjsP=null;
const loadPdfjs=()=>pdfjsP||(pdfjsP=new Promise((res,rej)=>{if(window.pdfjsLib)return res(window.pdfjsLib);const sc=document.createElement('script');sc.src='https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.min.js';
  sc.onload=()=>{const L=window.pdfjsLib;if(!L)return rej(new Error('pdf.js'));L.GlobalWorkerOptions.workerSrc='https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.worker.min.js';res(L)};sc.onerror=()=>{pdfjsP=null;rej(new Error('pdf.js'))};document.head.appendChild(sc)}));
async function renderPdf(url,box,title){
  try{const L=await loadPdfjs();const doc=await L.getDocument({url}).promise;if(!box.isConnected)return;
    box.innerHTML='';const w=Math.max(280,box.clientWidth||innerWidth-40),dpr=Math.min(2.5,devicePixelRatio||1);
    for(let i=1;i<=doc.numPages;i++){if(!box.isConnected)return;const pg=await doc.getPage(i);const v0=pg.getViewport({scale:1});const sc=w/v0.width;const v=pg.getViewport({scale:sc*dpr});
      const c=document.createElement('canvas');c.width=Math.floor(v.width);c.height=Math.floor(v.height);c.style.width=w+'px';c.style.height=Math.floor(v0.height*sc)+'px';c.setAttribute('role','img');c.setAttribute('aria-label',`${title}, page ${i} of ${doc.numPages}`);
      if(doc.numPages>1){const n=document.createElement('div');n.className='pdfpn small mut';n.textContent=`Page ${i} of ${doc.numPages}`;box.appendChild(n)}
      box.appendChild(c);await pg.render({canvasContext:c.getContext('2d'),viewport:v}).promise}
  }catch(e){if(box.isConnected)box.innerHTML=`<div class="small mut" style="padding:24px;text-align:center">The sheet music couldn't be shown here. Tap <b>Open full screen</b> below to see it.</div>`}
}
/* ---------- practice tracker ---------- */
const PCHECK=1800; // ask "still rehearsing?" every 30 minutes
const pcfg=()=>(R.practice_config||[])[0]||{title:'Break Practice',goal_hours:100};
const canPractice=()=>!alum&&(myStatus==='active'||myStatus==='abroad');
const pSecs=(p,t=Date.now())=>(p.seconds||0)+(p.seg_start&&!p.ended_at?Math.min(PCHECK,Math.max(0,(t-new Date(p.seg_start))/1000)):0);
const pSeg=(p,t=Date.now())=>p.seg_start?Math.min(PCHECK,Math.max(0,(t-new Date(p.seg_start))/1000)):0;
const pDay=p=>ymd(new Date(p.started_at));
const myPractice=()=>(R.practice||[]).find(p=>p.user_id===me&&!p.ended_at);
const fmtHMS=x=>{x=Math.floor(x);const h=Math.floor(x/3600),m=Math.floor(x%3600/60),sec=x%60;return (h?h+':'+String(m).padStart(2,'0'):m)+':'+String(sec).padStart(2,'0')};
const pDur=x=>{const m=Math.round(x/60);if(m<60)return m+' min';const h=Math.floor(m/60),r=m%60;return h+' hr'+(r?' '+r+' min':'')};
const fmtHrs=x=>{const h=x/3600;return h>=10?Math.round(h)+'':h>=1?h.toFixed(1).replace(/\.0$/,''):(Math.round(x/60)/60).toFixed(2).replace(/0$/,'')};
let pRange=(()=>{try{return localStorage.getItem('hnub-prange')||'break'}catch(e){return 'break'}})(),pTicking=false,pTimer=null;
function pInRange(p,rg=pRange){const d=pDay(p),c=pcfg(),t=today();
  if(rg==='today')return d===t;
  if(rg==='week'){const w=new Date();w.setDate(w.getDate()-6);return d>=ymd(w)&&d<=t}
  return (!c.starts||d>=c.starts)&&(!c.ends||d<=c.ends)}
function pTotals(rg=pRange){const m={};for(const p of (R.practice||[]))if(pInRange(p,rg)){m[p.user_id]=(m[p.user_id]||0)+pSecs(p)}
  return Object.entries(m).filter(([,v])=>v>=60).sort((a,b)=>b[1]-a[1])}
function pStreak(uid=me){const days=new Set((R.practice||[]).filter(p=>p.user_id===uid&&pSecs(p)>=60).map(pDay));let n=0;const d=new Date();
  if(!days.has(ymd(d)))d.setDate(d.getDate()-1);while(days.has(ymd(d))){n++;d.setDate(d.getDate()-1)}return n}
function stillQ(p){return `<div class="stillq" role="alert"><div class="sq-t">R u still rehearsing?</div><div class="small mut">Your timer paused at ${esc(pDur(p.seconds))}.</div><div class="row" style="justify-content:center;gap:10px;margin-top:12px"><button class="btn big" data-act="pAnswer" data-v="1">Yes</button><button class="ghost big" data-act="pAnswer" data-v="0">No</button></div></div>`}
function vPractice(){
  const c=pcfg(),mine=myPractice(),run=mine&&mine.seg_start,wait=mine&&mine.waiting_since&&!mine.seg_start;
  const left=c.ends?Math.ceil((pDate(c.ends)-pDate(today()))/864e5):null;
  const tot=pTotals(),me_=(pTotals('break').find(([u])=>u===me)||[,0])[1],tday=(pTotals('today').find(([u])=>u===me)||[,0])[1];
  const group=(R.practice||[]).filter(p=>pInRange(p,'break')).reduce((a,p)=>a+pSecs(p),0),goal=(c.goal_hours||0)*3600;
  const live=(R.practice||[]).filter(p=>!p.ended_at&&p.seg_start);
  const rank=pTotals('break').findIndex(([u])=>u===me);
  const pod=tot.slice(0,3),rest=tot.slice(3),max=tot[0]?.[1]||1;
  const P=(i,cls)=>{const e=pod[i];return `<div class="pod ${cls}">${e?`<a href="#profile-${esc(e[0])}" class="pod-p">${i===0?'<span class="crown">👑</span>':''}${avatar(e[0],'lg')}<b>${esc((nm(e[0])||'').split(' ')[0])}</b><span class="pod-h">${esc(fmtHrs(e[1]))} hr</span></a>`:'<div class="pod-p empty"><span class="av lg ini">?</span><b class="mut">Open spot</b><span class="pod-h">&nbsp;</span></div>'}<div class="pod-b"><span>${i+1}</span></div></div>`};
  const feed=[...(R.practice||[])].filter(p=>p.ended_at&&pSecs(p)>=60).sort((a,b)=>String(b.ended_at).localeCompare(String(a.ended_at))).slice(0,12);
  const songT=id=>(S.songs.find(x=>x.id===id)||{}).title;
  return head('Practice',lead?'<button class="ghost" data-act="pSettings">Break settings</button>':'')+
  (canPractice()?'':`<div class="note"><span>${myStatus==='inactive'?"Inactive members don't log practice, but you can still cheer everyone on.":'Only active members log practice.'}</span></div>`)+
  `<p class="mut" style="margin:-6px 0 16px">${esc(c.title||'Break Practice')}${c.starts&&c.ends?` · ${esc(fmtDay(c.starts))} – ${esc(fmtDay(c.ends))}`:''}${left!=null&&left>=0?` · <b style="color:var(--ink)">${left} day${left===1?'':'s'} left</b>`:left!=null?' · ended':''}</p>
  <div class="pracgrid">
   <section class="card ptimer ${run?'running':''} ${wait?'waiting':''}">
    ${canPractice()?(wait?stillQ(mine):`
    <div class="pring"><svg viewBox="0 0 220 220" aria-hidden="true"><defs><linearGradient id="prg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#2be4ee"/><stop offset="1" stop-color="#ff3fc8"/></linearGradient></defs>
      <circle cx="110" cy="110" r="96" class="pr-bg"/><circle cx="110" cy="110" r="96" class="pr-fg" id="pt-ring" stroke-dasharray="603.2" stroke-dashoffset="${603.2*(1-(mine?pSeg(mine):0)/PCHECK)}"/></svg>
     <div class="pr-in"><div class="small mut">${run?'Practicing':'This session'}</div><div class="pt-time" id="pt-time">${mine?fmtHMS(pSecs(mine)):'0:00'}</div><div class="small mut" id="pt-next">${run?`Check-in in ${fmtHMS(PCHECK-pSeg(mine))}`:'Ready when you are'}</div></div></div>
    <button class="pbig ${run?'stop':''}" data-act="${run?'pStop':'pStart'}">${run?'■ Stop':'▶ Start practicing'}</button>
    <p class="small mut" style="margin:12px 0 0;text-align:center">Every 30 minutes HNub pauses the timer and asks if you're still rehearsing. <button class="link small" data-act="pAdd">Forgot the timer? Add time</button></p>`):''}
   </section>
   <section>
    <div class="pstats">
     <div class="pst"><b>${esc(fmtHrs(me_))}</b><span>hours this break</span></div>
     <div class="pst"><b>${esc(pDur(tday).replace(' min','m').replace(' hr','h'))}</b><span>today</span></div>
     <div class="pst"><b>${pStreak()}${pStreak()?' 🔥':''}</b><span>day streak</span></div>
     <div class="pst"><b>${rank>=0?'#'+(rank+1):'–'}</b><span>your rank</span></div>
    </div>
    ${goal?`<div class="card pgoal"><div class="row"><b style="flex:1">Group goal</b><span class="small"><b style="color:var(--ink)">${esc(fmtHrs(group))}</b> / ${c.goal_hours} hours</span></div><div class="pbar"><span style="width:${Math.min(100,group/goal*100).toFixed(1)}%"></span></div><div class="small mut">${group>=goal?'Goal smashed! 🎉':`${esc(fmtHrs(goal-group))} hours to go, together.`}</div></div>`:''}
    ${live.length?`<div class="card plive"><div class="small" style="font-weight:700;color:var(--bad);letter-spacing:.05em">● PRACTICING NOW</div><div class="plv">${live.map(p=>`<a href="#profile-${esc(p.user_id)}" class="plc">${avatar(p.user_id)}<span><b>${esc((nm(p.user_id)||'').split(' ')[0])}</b><span class="small mut" data-live="${esc(p.id)}">${fmtHMS(pSecs(p))}</span></span></a>`).join('')}</div></div>`:''}
   </section>
  </div>
  <section><div class="hd"><h2>Leaderboard</h2><span class="sp"></span><span class="segv">${[['break','Break'],['week','This week'],['today','Today']].map(([k,l])=>`<button data-act="pRange" data-v="${k}" class="${pRange===k?'on':''}">${l}</button>`).join('')}</span></div>
   <div class="podium">${P(1,'p2')}${P(0,'p1')}${P(2,'p3')}</div>
   ${rest.length?`<div class="card plist">${rest.map(([u,v],i)=>`<a class="plr ${u===me?'me':''}" href="#profile-${esc(u)}"><span class="plr-n">${i+4}</span>${avatar(u)}<b>${esc(nm(u))}</b><span class="plr-bar"><span style="width:${(v/max*100).toFixed(1)}%"></span></span><span class="plr-h">${esc(fmtHrs(v))} hr</span></a>`).join('')}</div>`:''}
   ${!tot.length?empty(pRange==='today'?'Nobody has practiced yet today. Be the first!':'No practice logged yet. Hit Start and claim the top spot.'):''}
  </section>
  ${feed.length?`<section><h2 style="margin-bottom:12px">Recent practice</h2><div class="card pfeed">${feed.map(p=>`<div class="pfi">${avatar(p.user_id)}<div style="flex:1;min-width:0"><div><b>${esc((nm(p.user_id)||'').split(' ')[0])}</b> practiced <b>${esc(pDur(pSecs(p)))}</b>${p.song_id&&songT(p.song_id)?` · <span style="color:var(--cy)">${esc(songT(p.song_id))}</span>`:''}${p.manual?' <span class="small mut" title="Added by hand">✍️</span>':''}</div>${p.note?`<div class="small" style="color:#d4d4d8">“${esc(p.note)}”</div>`:''}<div class="small mut">${esc(fmtDay(pDay(p)))}</div></div>${p.user_id===me||lead?`<button class="link small" data-act="pDel" data-id="${esc(p.id)}" aria-label="Delete">Delete</button>`:''}</div>`).join('')}</div></section>`:''}`;
}
function pTick(){
  if(!$('#pt-time')&&!document.querySelector('[data-live]'))return;
  const t=Date.now(),mine=myPractice();
  if(mine&&mine.seg_start){$('#pt-time')&&($('#pt-time').textContent=fmtHMS(pSecs(mine,t)));
    const seg=pSeg(mine,t),r=$('#pt-ring');if(r)r.setAttribute('stroke-dashoffset',String(603.2*(1-seg/PCHECK)));
    const n=$('#pt-next');if(n)n.textContent=`Check-in in ${fmtHMS(Math.max(0,PCHECK-seg))}`;
    if(seg>=PCHECK&&!pTicking){pTicking=true;sb.rpc('practice_tick').then(()=>load('practice')).finally(()=>setTimeout(()=>pTicking=false,5000))}}
  document.querySelectorAll('[data-live]').forEach(el=>{const p=(R.practice||[]).find(x=>x.id===el.dataset.live);if(p)el.textContent=fmtHMS(pSecs(p,t))});
}
setInterval(pTick,1000);
const pErr=e=>/practice_|function/i.test(e?.message||'')&&!/Only|between|last 7/.test(e.message)?'The practice tracker needs a quick database update first: run practice.sql in Supabase.':errMsg(e);
async function pStart(b){b&&(b.disabled=true);au&&au.pause();const {error}=await sb.rpc('practice_start');if(error){toast(pErr(error));b&&(b.disabled=false);return}await load('practice');toast("Timer's running. Go get it! 🎶")}
async function pStop(b){b&&(b.disabled=true);const {data,error}=await sb.rpc('practice_stop');if(error){toast(pErr(error));b&&(b.disabled=false);return}
  await load('practice');const p=(R.practice||[]).find(x=>x.id===data);if(!p){toast("Under a minute doesn't count. Try again!");return}pNoteSheet(p,true)}
async function pAnswer(yes){const {error}=await sb.rpc('practice_answer',{yes});if(error){toast(pErr(error));return}await load('practice');
  if(yes)toast("Timer's going again. We'll check in in 30 minutes.");else{const p=[...(R.practice||[])].filter(x=>x.user_id===me&&x.ended_at).sort((a,b)=>String(b.ended_at).localeCompare(String(a.ended_at)))[0];p?pNoteSheet(p,true):toast('Timer stopped.')}}
const songOpts=()=>[['','(optional)'],...[...S.songs].sort((a,b)=>String(a.title).localeCompare(String(b.title))).map(s=>[s.id,s.title])];
function pNoteSheet(p,fresh){
  sheet(fresh?`Nice! ${pDur(pSecs(p))} logged 🎉`:'Edit practice',`<p class="help" style="margin-top:0">${fresh?'Want to say what you worked on? Totally optional.':''}</p>`+sel('Song','song',songOpts(),p.song_id||'')+fld('What did you work on?','note',p.note||'','text','placeholder="The bridge of Dreams, breathing, my solo…" maxlength="140"'),
  {submit:'Save',onSubmit:async fd=>{const {error}=await sb.rpc('practice_note',{pid:p.id,song:gv(fd,'song'),txt:gv(fd,'note')});if(error)throw{message:pErr(error)};await load('practice')}});
}
function pAddSheet(){
  const mn=new Date();mn.setDate(mn.getDate()-7);
  sheet('Add practice time',`<p class="help" style="margin-top:0">Forgot to start the timer? Add it here. Up to 3 hours at a time, from the last 7 days. It's marked ✍️ so everyone knows it was added by hand.</p>
   <div class="two">${fld('Minutes','min','30','number','required min="1" max="180" inputmode="numeric"')}${fld('Day','day',today(),'date',`required min="${ymd(mn)}" max="${today()}"`)}</div>`+sel('Song','song',songOpts(),'')+fld('What did you work on?','note','','text','maxlength="140"'),
  {submit:'Add time',onSubmit:async fd=>{const {error}=await sb.rpc('practice_add',{minutes:+gv(fd,'min'),d:gv(fd,'day'),song:gv(fd,'song'),txt:gv(fd,'note')});if(error)throw{message:pErr(error)};await load('practice');toast('Added!')}});
}
function pSettingsSheet(){const c=pcfg();
  sheet('Break settings',fld('Name','title',c.title||'Winter Break Practice','text','required')+`<div class="two">${fld('Starts','starts',c.starts||'','date')}${fld('Ends','ends',c.ends||'','date')}</div>`+fld('Group goal (hours, 0 for none)','goal',String(c.goal_hours??100),'number','min="0" max="10000" inputmode="numeric"')+'<p class="help">The leaderboard\'s "Break" view counts practice between these dates.</p>',
  {onSubmit:fd=>W('practice_config',sb.from('practice_config').update({title:gv(fd,'title'),starts:gv(fd,'starts')||null,ends:gv(fd,'ends')||null,goal_hours:+gv(fd,'goal')||0}).eq('id',1))});
}
/* ---------- mixer: every part at once, each with its own volume ---------- */
let mix=null;
const mixKey=id=>'hnub-mix-'+id;
function mixLevels(s,rl){let saved={};try{saved=JSON.parse(localStorage.getItem(mixKey(s.id))||'{}')}catch(e){}
  const hasFull=rl.some(r=>r.part==='Full');return rl.map(r=>saved[r.path]!=null?+saved[r.path]:(hasFull?(r.part==='Full'?100:0):100))}
function mixOpen(s,btn){
  const slot=$('#mixslot');if(!slot)return;
  if(mix&&mix.song===s.id&&slot.innerHTML){mixStop();slot.innerHTML='';btn&&btn.setAttribute('aria-expanded','false');btn&&btn.classList.remove('on');return}
  mixStop();const rl=recs(s);if(rl.length<2)return;
  mix={song:s.id,rl,lv:mixLevels(s,rl),mute:rl.map(()=>false),solo:rl.map(()=>false),els:null,ctx:null,playing:false,loop:false,rate:1,pos:0,timer:null,loading:false};
  btn&&btn.setAttribute('aria-expanded','true');btn&&btn.classList.add('on');
  slot.innerHTML=`<div class="mixer" id="mixer">
   <div class="mx-top"><button type="button" class="mx-pp" id="mx-pp" aria-label="Play mix">▶</button>
    <div class="mx-seekw"><input type="range" id="mx-seek" min="0" max="0" step="0.1" value="0" aria-label="Position"><div class="small mut mx-time"><span id="mx-c">0:00</span><span id="mx-d">–:–</span></div></div>
    <button type="button" class="ghost small" id="mx-b" aria-label="Back 10 seconds">−10s</button><button type="button" class="ghost small" id="mx-sp">1×</button><button type="button" class="ghost small" id="mx-lp">Loop</button></div>
   <div class="mx-rows">${rl.map((r,i)=>`<div class="mx-row" data-i="${i}"><span class="mx-n">${esc(partShort(r.part))}</span>
     <button type="button" class="mx-ms" data-k="mute" data-i="${i}" aria-label="Mute ${esc(partName(r.part))}" title="Mute">M</button><button type="button" class="mx-ms" data-k="solo" data-i="${i}" aria-label="Solo ${esc(partName(r.part))}" title="Solo">S</button>
     <input type="range" class="mx-vol" data-i="${i}" min="0" max="300" step="5" value="${mix.lv[i]}" aria-label="${esc(partName(r.part))} volume"><span class="mx-v" id="mx-v${i}">${mix.lv[i]}%</span></div>`).join('')}</div>
   <div class="row small mut" style="margin-top:6px"><span style="flex:1">Every part plays together, in sync. Slide each one from 0% to 300%.</span><button type="button" class="link small" id="mx-reset">Reset</button></div></div>`;
  const m=$('#mixer');
  m.addEventListener('input',e=>{e.stopPropagation();const t=e.target;
    if(t.classList.contains('mx-vol')){const i=+t.dataset.i;mix.lv[i]=+t.value;$('#mx-v'+i).textContent=t.value+'%';t.style.setProperty('--fill',(t.value/3)+'%');mixGains();mixSave()}
    if(t.id==='mx-seek'){mixSeek(+t.value)}});
  m.addEventListener('change',e=>e.stopPropagation());
  m.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;e.preventDefault();e.stopPropagation();
    if(b.id==='mx-pp')return mix.playing?mixPause():mixPlay();
    if(b.id==='mx-b')return mixSeek(Math.max(0,mixNow()-10));
    if(b.id==='mx-sp'){const r=[1,1.25,0.5,0.75];mix.rate=r[(r.indexOf(mix.rate)+1)%r.length];(mix.els||[]).forEach(x=>x.el.playbackRate=mix.rate);return mixUI()}
    if(b.id==='mx-lp'){mix.loop=!mix.loop;return mixUI()}
    if(b.id==='mx-reset'){const hasFull=mix.rl.some(r=>r.part==='Full');mix.lv=mix.rl.map(r=>hasFull?(r.part==='Full'?100:0):100);mix.mute=mix.mute.map(()=>false);mix.solo=mix.solo.map(()=>false);
      m.querySelectorAll('.mx-vol').forEach((x,i)=>{x.value=mix.lv[i];$('#mx-v'+i).textContent=mix.lv[i]+'%';x.style.setProperty('--fill',(mix.lv[i]/3)+'%')});try{localStorage.removeItem(mixKey(mix.song))}catch(_){};mixGains();return mixUI()}
    if(b.classList.contains('mx-ms')){const i=+b.dataset.i,k=b.dataset.k;mix[k][i]=!mix[k][i];if(k==='solo'&&mix.solo[i]&&!mix.lv[i]){mix.lv[i]=100;const x=m.querySelector(`.mx-vol[data-i="${i}"]`);x.value=100;x.style.setProperty('--fill','33%');$('#mx-v'+i).textContent='100%';mixSave()}mixGains();return mixUI()}});
  m.querySelectorAll('.mx-vol').forEach(x=>x.style.setProperty('--fill',(x.value/3)+'%'));
  mixUI();
}
function mixSave(){if(!mix)return;const o={};mix.rl.forEach((r,i)=>o[r.path]=mix.lv[i]);try{localStorage.setItem(mixKey(mix.song),JSON.stringify(o))}catch(e){}}
function mixGains(){if(!mix||!mix.els)return;const anySolo=mix.solo.some(Boolean);
  mix.els.forEach((x,i)=>{const on=anySolo?mix.solo[i]:!mix.mute[i];x.gain.gain.value=on?mix.lv[i]/100:0})}
const mixMaster=()=>mix&&mix.els?mix.els.reduce((a,b)=>(b.el.duration||0)>(a.el.duration||0)?b:a).el:null;
const mixNow=()=>{const m=mixMaster();return m?m.currentTime:(mix?.pos||0)};
async function mixLoad(){
  const C=window.AudioContext||window.webkitAudioContext;if(!C){toast("This browser can't mix tracks.");return false}
  mix.loading=true;mixUI();
  mix.ctx=new C();
  const {data,error}=await sb.storage.from('photos').createSignedUrls(mix.rl.map(r=>r.path),3*3600);
  if(!mix)return false;
  if(error||!data){mix.loading=false;mixUI();toast("The recordings couldn't be loaded.");return false}
  mix.els=mix.rl.map((r,i)=>{const el=new Audio();el.crossOrigin='anonymous';el.preload='auto';el.setAttribute('playsinline','');el.src=(data.find(d=>d.path===r.path)||data[i]||{}).signedUrl||'';el.playbackRate=mix.rate;
    const src=mix.ctx.createMediaElementSource(el),gain=mix.ctx.createGain();src.connect(gain);gain.connect(mix.ctx.destination);
    el.addEventListener('loadedmetadata',mixUI);return {el,gain}});
  mixGains();
  await Promise.all(mix.els.map(x=>new Promise(res=>{if(x.el.readyState>=3)return res();const done=()=>res();x.el.addEventListener('canplay',done,{once:true});x.el.addEventListener('error',done,{once:true});setTimeout(done,10000)})));
  if(!mix)return false;mix.loading=false;
  mixMaster().addEventListener('ended',()=>{if(!mix)return;if(mix.loop){mixSeek(0);mixPlay()}else{mixPause();mixSeek(0)}});
  return true;
}
async function mixPlay(){
  if(!mix||mix.loading)return;
  au.pause();
  if(!mix.els&&!(await mixLoad()))return;
  if(!mix)return;
  try{await mix.ctx.resume()}catch(e){}
  const t=mix.pos||mixNow();mix.els.forEach(x=>{x.el.playbackRate=mix.rate;try{x.el.currentTime=Math.min(t,(x.el.duration||t))}catch(e){}});
  await Promise.all(mix.els.map(x=>x.el.play().catch(()=>{})));
  mix.playing=true;clearInterval(mix.timer);
  mix.timer=setInterval(()=>{if(!mix)return;const m=mixMaster(),t=m.currentTime;
    for(const x of mix.els){if(x.el===m||x.el.ended||t>(x.el.duration||0))continue;if(Math.abs(x.el.currentTime-t)>0.07)x.el.currentTime=t}
    mixUI()},250);
  if('mediaSession' in navigator){try{const s=S.songs.find(x=>x.id===mix.song);navigator.mediaSession.metadata=new MediaMetadata({title:s?.title||'HNub',artist:'Custom mix',album:'Harmonic Notion · HNub',artwork:[{src:'icon-512.png',sizes:'512x512',type:'image/png'}]})}catch(e){}}
  mixUI();
}
function mixPause(){if(!mix)return;mix.pos=mixNow();(mix.els||[]).forEach(x=>x.el.pause());mix.playing=false;clearInterval(mix.timer);mixUI()}
function mixSeek(t){if(!mix)return;mix.pos=t;(mix.els||[]).forEach(x=>{try{x.el.currentTime=Math.min(t,x.el.duration||t)}catch(e){}});mixUI()}
function mixStop(){if(!mix)return;clearInterval(mix.timer);(mix.els||[]).forEach(x=>{x.el.pause();x.el.removeAttribute('src');x.el.load()});try{mix.ctx&&mix.ctx.close()}catch(e){}mix=null}
function mixUI(){if(!mix)return;const pp=$('#mx-pp');if(!pp)return;
  pp.textContent=mix.loading?'…':mix.playing?'❚❚':'▶';pp.setAttribute('aria-label',mix.playing?'Pause mix':'Play mix');
  const m=mixMaster(),d=m?.duration,t=mixNow(),sk=$('#mx-seek');
  if(isFinite(d)&&d>0){sk.max=d;if(!sk.matches(':active'))sk.value=t}
  $('#mx-c').textContent=fmtT(t);$('#mx-d').textContent=isFinite(d)?fmtT(d):'–:–';$('#mx-sp').textContent=mix.rate+'×';$('#mx-lp').classList.toggle('on',mix.loop);
  const anySolo=mix.solo.some(Boolean);
  document.querySelectorAll('.mx-ms').forEach(b=>{const i=+b.dataset.i;b.classList.toggle('on',!!mix[b.dataset.k][i])});
  document.querySelectorAll('.mx-row').forEach(r=>{const i=+r.dataset.i;r.classList.toggle('off',anySolo?!mix.solo[i]:mix.mute[i]||!mix.lv[i])})}
/* ---------- track player ---------- */
const now={song:null,path:null,part:null};
// The player is a plain <audio> element so it keeps playing when you switch apps or lock the phone.
// Only volume above 100% routes it through Web Audio (which phones pause in the background).
const newAudio=()=>{const a=new Audio();a.preload='auto';a.crossOrigin='anonymous';a.setAttribute('playsinline','');
  ['play','pause','timeupdate','loadedmetadata','ended','ratechange'].forEach(ev=>a.addEventListener(ev,()=>{if(a===au){playerUI();mediaPos()}}));
  a.addEventListener('play',()=>{if(a===au)mediaMeta()});
  a.addEventListener('error',()=>{if(a===au&&a.src)toast("That track couldn't be played.")});return a};
let au=null,actx=null,gainN=null,vol=100;try{const v=+localStorage.getItem('hnub-vol');if(v>=0&&v<=300&&localStorage.getItem('hnub-vol')!==null)vol=v}catch(e){}
function audioGraph(){
  if(actx)return actx.state==='suspended'?actx.resume():null;
  if(vol<=100)return; // not needed: keep the plain element so background play works
  const C=window.AudioContext||window.webkitAudioContext;if(!C)return;
  try{actx=new C();const src=actx.createMediaElementSource(au);gainN=actx.createGain();src.connect(gainN);gainN.connect(actx.destination);applyVol()}catch(e){actx=null;gainN=null}
}
function applyVol(){if(gainN)gainN.gain.value=vol/100;else au.volume=Math.min(1,vol/100);
  const r=$('#pl-vol');if(r&&+r.value!==vol)r.value=vol;const l=$('#pl-vl');if(l)l.textContent=vol+'%';
  if(r)r.style.setProperty('--fill',(vol/3)+'%')}
const fmtT=t=>!isFinite(t)?'0:00':`${Math.floor(t/60)}:${String(Math.floor(t%60)).padStart(2,'0')}`;
function playerUI(){const p=$('#player');if(!now.song){p.hidden=true;document.body.classList.remove('playing');return}
  const s=S.songs.find(x=>x.id===now.song);p.hidden=false;document.body.classList.add('playing');
  $('#pl-t').textContent=s?.title||'';$('#pl-p').textContent=partName(now.part||'');
  $('#pl-pp').textContent=au.paused?'▶':'❚❚';$('#pl-pp').setAttribute('aria-label',au.paused?'Play':'Pause');
  const seek=$('#pl-seek');if(!seek.matches(':active')){seek.max=au.duration||0;seek.value=au.currentTime}
  $('#pl-c').textContent=fmtT(au.currentTime);$('#pl-d').textContent=fmtT(au.duration);$('#pl-sp').textContent=au.playbackRate+'×';
  $('#pl-lp').classList.toggle('on',au.loop);
  document.querySelectorAll('.trk[data-act=play]').forEach(b=>{const on=b.dataset.p===now.path;b.classList.toggle('on',on);b.querySelector('.pi').textContent=on&&!au.paused?'❚❚':'▶'});
}
async function playTrack(songId,part){
  mixPause();
  if(now.path===part){au.paused?au.play():au.pause();return}
  const s=S.songs.find(x=>x.id===songId),t=recs(s).find(r=>r.path===part);if(!t)return;
  now.song=songId;now.path=part;now.part=t.part;au.pause();playerUI();$('#pl-c').textContent='Loading…';
  const {data,error}=await sb.storage.from('photos').createSignedUrl(t.path,3*3600);
  if(error||!data?.signedUrl){toast("That track couldn't be loaded.");return}
  if(now.path!==part)return;
  const rate=au.playbackRate,loop=au.loop;
  if(actx&&vol<=100){au.pause();au.removeAttribute('src');au=newAudio();try{actx.close()}catch(e){}actx=null;gainN=null;applyVol()} // back to the background-friendly player
  au.src=data.signedUrl;au.playbackRate=rate;au.loop=loop;
  audioGraph();try{await au.play()}catch(e){}playerUI();
}
function mediaMeta(){if(!('mediaSession' in navigator)||!now.song)return;const s=S.songs.find(x=>x.id===now.song);
  try{navigator.mediaSession.metadata=new MediaMetadata({title:s?.title||'HNub',artist:partName(now.part||'')+(s?.artist?' · '+s.artist:''),album:'Harmonic Notion · HNub',
    artwork:[{src:'icon-192.png',sizes:'192x192',type:'image/png'},{src:'icon-512.png',sizes:'512x512',type:'image/png'}]})}catch(e){}}
function mediaPos(){if(!('mediaSession' in navigator)||!au)return;try{navigator.mediaSession.playbackState=au.paused?'paused':'playing';
  if(isFinite(au.duration)&&au.duration>0)navigator.mediaSession.setPositionState({duration:au.duration,playbackRate:au.playbackRate,position:Math.min(au.currentTime,au.duration)})}catch(e){}}
if('mediaSession' in navigator){const ms=navigator.mediaSession,h=(k,f)=>{try{ms.setActionHandler(k,f)}catch(e){}};
  h('play',()=>{audioGraph();au&&au.play()});h('pause',()=>au&&au.pause());
  h('seekbackward',d=>{if(au)au.currentTime=Math.max(0,au.currentTime-(d.seekOffset||10))});
  h('seekforward',d=>{if(au)au.currentTime=Math.min(au.duration||0,au.currentTime+(d.seekOffset||10))});
  h('seekto',d=>{if(au&&d.seekTime!=null)au.currentTime=d.seekTime});
  h('stop',()=>$('#pl-x').click())}
au=newAudio();
$('#pl-pp').onclick=()=>{audioGraph();au.paused?au.play():au.pause()};
$('#pl-vol').oninput=e=>{vol=+e.target.value;if(vol>100&&!actx)audioGraph();applyVol();try{localStorage.setItem('hnub-vol',vol)}catch(_){}};
$('#pl-vol').ondblclick=()=>{vol=100;applyVol();try{localStorage.setItem('hnub-vol',vol)}catch(_){}};
applyVol();
$('#pl-seek').oninput=e=>{au.currentTime=+e.target.value;$('#pl-c').textContent=fmtT(au.currentTime)};
$('#pl-b').onclick=()=>{au.currentTime=Math.max(0,au.currentTime-10)};
$('#pl-sp').onclick=()=>{const r=[1,1.25,0.5,0.75];au.playbackRate=r[(r.indexOf(au.playbackRate)+1)%r.length]};
$('#pl-lp').onclick=()=>{au.loop=!au.loop;playerUI()};
$('#pl-x').onclick=()=>{au.pause();au.removeAttribute('src');now.song=now.part=now.path=null;playerUI()};
const prof=id=>(R.profiles||[]).find(p=>p.id===id)||{};
const titleOf=uid=>(S.settings.titles||{})[uid]||'';
const nick=id=>{const p=prof(id),n=p.nickname,e=p.nick_emoji;return n?`<span class="nick">${e?`<span class="ne">${esc(e)}</span> `:''}${esc(n)}</span>`:''};
const firstEmoji=t=>{t=String(t||'').trim();if(!t)return'';const g=window.Intl?.Segmenter?[...new Intl.Segmenter(undefined,{granularity:'grapheme'}).segment(t)].map(x=>x.segment):[...t];const e=g.find(x=>/\p{Extended_Pictographic}|\p{Regional_Indicator}/u.test(x));return e||''};
function avatar(id,cls=''){const p=prof(id),u=p.avatar&&purl[p.avatar];const ini=(nm(id)||'?').split(/\s+/).map(w=>w[0]).slice(0,2).join('').toUpperCase();
  return u?`<img class="av ${cls}" src="${esc(u)}" alt="">`:`<span class="av ini ${cls}" aria-hidden="true">${esc(ini)}</span>`}
const MONTHS=['January','February','March','April','May','June','July','August','September','October','November','December'];
const fmtBday=b=>{const m=/^(\d{2})-(\d{2})$/.exec(b||'');return m?`${MONTHS[+m[1]-1]} ${+m[2]}`:''};
const instaOk=h=>/^[A-Za-z0-9._]{1,30}$/.test(h||'');
const MSTATUS={active:'Active',abroad:'Abroad',inactive:'Inactive',alumni:'Alumni'};
const stTag=st=>st&&st!=='active'?`<span class="stag st-${esc(st)}">${esc(MSTATUS[st]||st)}</span>`:'';
function personCard(m){const t=[...new Set([titleOf(m.id),m.role].filter(Boolean).map(x=>x.trim()))].join(' · ');
  return `<a class="person pc" href="#profile-${esc(m.id)}">${avatar(m.id)}<div><b>${esc(nm(m.id))}</b>${nick(m.id)}${t?`<div class="small" style="color:var(--cy)">${esc(t)}</div>`:''}${m.status&&m.status!=='active'&&m.status!=='alumni'?`<div>${stTag(m.status)}</div>`:''}${m.grade&&m.status!=='alumni'?`<div class="small mut">${esc(m.grade)}</div>`:''}${bdayToday(m.birthday)?'<div class="small" style="color:var(--warn);font-weight:600">Birthday today!</div>':''}</div></a>`}
function vPeople(){
  return head('People',`${lead?'<button class="ghost" data-act="members">Members</button>':''}${isPrez?'<button class="ghost" data-act="settings">Officers &amp; leadership</button>':''}<a class="ghost" href="#profile">My profile</a>`)+`<p class="mut small" style="margin-top:-4px">${S.members.length} member${S.members.length===1?'':'s'} signed up · tap anyone to see their profile</p>
  ${S.members.length?`<div class="ppl">${[...S.members].sort(byName).map(personCard).join('')}</div>`:empty('Nobody has signed up yet.')}
  ${S.alumni.length?`<div class="hd" style="margin-top:30px"><h2>Alumni</h2></div><div class="ppl">${[...S.alumni].sort(byName).map(personCard).join('')}</div>`:''}`;
}

function vProfile(){
  const id=curProfile,p=prof(id);
  if(!p.id)return `<a href="#people" class="link">← People</a>`+empty(R.profiles?'That profile wasn\'t found.':'Loading…');
  const mine=id===me,t=[...new Set([titleOf(id),p.role].filter(Boolean).map(x=>x.trim()))].join(' · ');
  const ig=instaOk(p.insta)?p.insta:'';
  const facts=[['Hometown',p.hometown],['Grade',p.grade],['In HN since',p.hn_since],['Birthday',fmtBday(p.birthday)],['Favorite HN song',p.fav_song],['Favorite Broadway musical',p.fav_musical],['Instagram',ig?`<a href="https://instagram.com/${esc(ig)}" target="_blank" rel="noopener">@${esc(ig)}</a>`:'',1],['Email',p.email],['Phone',p.phone]].filter(f=>f[1]);
  return `${mine?'':'<a href="#people" class="link">← People</a>'}<section class="phead">${avatar(id,'xl')}<div><h1>${esc(nm(id))}</h1>${nick(id)}${(()=>{const st=((R.allowed||[]).find(a=>a.email===p.email)||{}).status;return st&&st!=='active'?`<div style="margin-top:8px">${stTag(st)}</div>`:''})()}${t?`<div style="color:var(--cy);font-weight:600;margin-top:8px">${esc(t)}</div>`:''}</div><span class="sp"></span>${mine?'<button class="btn" data-act="editMe">Edit profile</button>':''}</section>
  ${mine?notifCard():''}
  ${p.fun_fact?`<div class="card funfact"><div class="small mut">Fun fact</div><p>${esc(p.fun_fact)}</p></div>`:''}
  ${facts.length?`<dl class="facts">${facts.map(([k,v,html])=>`<div><dt>${esc(k)}</dt><dd>${html?v:esc(v)}</dd></div>`).join('')}</dl>`:empty(mine?'Your profile is empty. Tap “Edit profile” to fill it in.':'They haven\'t filled in their profile yet.')}
  ${mine?`<div style="margin-top:16px"><button class="ghost" data-act="signout">Sign out</button></div>`:''}`;
}
function vTree(){
  const head_=head('Family Tree',admin?`<button class="btn" data-act="addNode">+ Add someone</button>`:'')+`<p class="mut" style="margin:-4px 0 18px">Bigs and littles across every class, alumni included.${admin?' Tap anyone to edit.':''}</p>`;
  if(!S.tree.length)return head_+empty('Start the tree: add the oldest big you know, then their littles.');
  const byId=Object.fromEntries(S.tree.map(n=>[n.id,n]));
  const B1=n=>byId[n.big]&&n.big!==n.id?n.big:null;
  const B2=n=>B1(n)&&byId[n.big2]&&n.big2!==n.id&&n.big2!==n.big?n.big2:null;
  const srt=(a,b)=>String(a.cls||'').localeCompare(String(b.cls||''))||String(a.name).localeCompare(String(b.name));
  // which pairs of bigs share a little
  const partner={};for(const n of S.tree){const a=B1(n),b=B2(n);if(a&&b){(partner[a]||(partner[a]=new Set)).add(b);(partner[b]||(partner[b]=new Set)).add(a)}}
  // group a list of siblings into units: [A] or [A,B] when A and B share a little
  const units=list=>{list=[...list].sort(srt);const used=new Set,out=[];
    for(const n of list){if(used.has(n.id))continue;used.add(n.id);const p=list.find(m=>!used.has(m.id)&&partner[n.id]?.has(m.id));
      if(p){used.add(p.id);out.push([n,p])}else out.push([n])}return out};
  const placed=new Set;
  const sumW=a=>a.reduce((t,c)=>t+c.w,0);
  const build=u=>{u.forEach(n=>placed.add(n.id));const set=new Set(u.map(n=>n.id));
    const k=S.tree.filter(c=>!placed.has(c.id)&&set.has(B1(c)));
    const both=c=>u.length===2&&B2(c)&&set.has(B2(c));
    const grp=list=>units(list).filter(cu=>cu.every(n=>!placed.has(n.id))).map(build);
    if(u.length<2){const ch=grp(k);return {u,L:[],M:ch,R:[],w:Math.max(1,sumW(ch))}}
    const L=grp(k.filter(c=>!both(c)&&B1(c)===u[0].id)),M=grp(k.filter(both)),R=grp(k.filter(c=>!both(c)&&B1(c)===u[1].id));
    return {u,L,M,R,w:Math.max(2,2*Math.max(sumW(L),sumW(R))+sumW(M))}};
  const rootList=S.tree.filter(n=>!B1(n));
  const forest=units(rootList).map(build);
  // anything left over (loops) becomes its own family
  for(const n of S.tree)if(!placed.has(n.id))forest.push(build([n]));
  // people in the tree who are also on HNub get their profile photo
  const key=t=>String(t||'').toLowerCase().replace(/[^a-z]/g,'');
  const pid={};for(const p of (R.profiles||[]))pid[key(p.name||names[p.id])]=p.id;
  const face=(n,cls)=>{const id=pid[key(n.name)];if(id)return avatar(id,cls);const ini=String(n.name||'?').split(/\s+/).map(w=>w[0]).slice(0,2).join('').toUpperCase();return `<span class="av ini ${cls}" aria-hidden="true">${esc(ini)}</span>`};
  const tools=`<div class="ttools"><span class="segv"><button data-act="treeView" data-v="tree" class="${treeView==='tree'?'on':''}">Tree</button><button data-act="treeView" data-v="list" class="${treeView==='list'?'on':''}">List</button></span>${treeView==='tree'?`<span class="sp"></span><span class="zoom"><button class="ghost small" data-act="tzoom" data-v="-1" aria-label="Zoom out">−</button><button class="ghost small" data-act="tzoom" data-v="0">Fit</button><button class="ghost small" data-act="tzoom" data-v="1" aria-label="Zoom in">+</button></span>`:''}</div>`;
  if(treeView==='list'){
    const kids=id=>S.tree.filter(c=>c.id!==id&&(B1(c)===id||B2(c)===id)).sort(srt);
    const seen=new Set();
    const row=(n,from)=>{const other=B2(n)?(B1(n)===from?B2(n):B1(n)):null,ref=seen.has(n.id);seen.add(n.id);
      const co=other&&byId[other]?`<span class="tl-co">co-little with ${esc(String(byId[other].name).split(' ')[0])}</span>`:'';
      const ch=ref?'':kids(n.id).map(c=>row(c,n.id)).join('');
      return `<li><button class="tl-row" data-act="treeTap" data-id="${esc(n.id)}">${face(n,'tl-av')}<span class="tl-txt"><b>${esc(n.name)}</b><span>${n.cls?`<i class="cls">${esc(n.cls)}</i>`:''}${co}${ref?'<span class="tl-co">(shown above)</span>':''}</span></span></button>${ch?`<ul>${ch}</ul>`:''}</li>`};
    const roots=S.tree.filter(n=>!B1(n)).sort(srt);
    const rest=()=>S.tree.filter(n=>!seen.has(n.id));
    let out=roots.map(r=>`<section class="tl-fam"><ul class="tl">${row(r,null)}</ul></section>`).join('');
    while(rest().length){const n=rest()[0];out+=`<section class="tl-fam"><ul class="tl">${row(n,null)}</ul></section>`}
    return head_+tools+`<div class="tl-wrap">${out}</div>`;
  }
  const SW=150,RH=178,NW=132,NH=134,PAD=24,GAP=0.45;
  const pos={},nodes=[];let depthMax=0;
  const place=(t,x0,d)=>{depthMax=Math.max(depthMax,d);const cx=x0+t.w/2;
    t.u.forEach((n,k)=>{const x=t.u.length===2?cx+(k?0.5:-0.5):cx;pos[n.id]={x,y:d};nodes.push(n)});
    const wM=sumW(t.M);let x=cx-wM/2;for(const c of t.M){place(c,x,d+1);x+=c.w}
    x=cx-wM/2-sumW(t.L);for(const c of t.L){place(c,x,d+1);x+=c.w}
    x=cx+wM/2;for(const c of t.R){place(c,x,d+1);x+=c.w}};
  let x=0;for(const t of forest){place(t,x,0);x+=t.w+GAP}
  const W=Math.round((x-GAP)*SW+PAD*2),H=(depthMax+1)*RH-RH+NH+24;
  const X=v=>PAD+v*SW,Y=d=>12+d*RH,AV=34; // avatar centre is AV px below the node's top
  let lines='',defs='',gi=0;
  const grad=(x1,y1,x2,y2,c1,c2)=>{const g='tg'+(gi++);defs+=`<linearGradient id="${g}" gradientUnits="userSpaceOnUse" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2+.01}"><stop offset="0" stop-color="${c1}"/><stop offset="1" stop-color="${c2}"/></linearGradient>`;return `url(#${g})`};
  const tops=nodes.filter(n=>!B1(n)).map(n=>X(pos[n.id].x)).sort((a,b)=>a-b);
  for(let k=1;k<tops.length;k++)lines+=`<path d="M${tops[k-1]+40} ${Y(0)+AV}H${tops[k]-40}" class="top"/>`;
  for(const n of nodes){const a=B1(n),b=B2(n),p=pos[n.id];if(!a)continue;
    const cx=X(p.x),cy=Y(p.y)+4;
    for(const big of [a,b].filter(Boolean)){const q=pos[big];if(!q)continue;const bx=X(q.x),by=Y(q.y)+NH-6,my=(by+cy)/2;
      const c1=b?(big===a?'#2be4ee':'#ff3fc8'):'#2be4ee',c2=b?'#e9e9ee':'#ff3fc8';
      lines+=`<path class="${b?'co':''}" d="M${bx} ${by}C${bx} ${my} ${cx} ${my} ${cx} ${cy}" style="stroke:${grad(bx,by,cx,cy,c1,c2)}"/>`}}
  const isRoot=id=>!B1(byId[id]);
  return head_+tools+`<div class="fam" id="fam"><div class="tzoom" id="tzoom"><div class="tcanvas" id="tcanvas" data-w="${W}" data-h="${H}" style="width:${W}px;height:${H}px">
   <svg width="${W}" height="${H}" aria-hidden="true"><defs>${defs}</defs>${lines}</svg>
   ${nodes.map(n=>{const p=pos[n.id];return `<button class="tn2 ${isRoot(n.id)?'root':''}" id="tn-${esc(n.id)}" style="left:${X(p.x)-NW/2}px;top:${Y(p.y)}px;width:${NW}px;height:${NH}px" data-act="treeTap" data-id="${esc(n.id)}"><span class="ring">${face(n,'tv')}</span><b>${esc(n.name)}</b>${n.cls?`<i class="cls">${esc(n.cls)}</i>`:''}</button>`}).join('')}
  </div></div></div>`;
}
let treeView=(()=>{const d=innerWidth<700?'list':'tree';try{return localStorage.getItem('hnub-treeview')||d}catch(e){return d}})(),treeZoom=null;
function layoutTree(){
  const fam=$('#fam'),z0=$('#tzoom'),cv=$('#tcanvas');if(!fam||!cv)return;
  const W=+cv.dataset.w,H=+cv.dataset.h,fit=Math.min(1,(fam.clientWidth-2)/W);
  const z=Math.max(.3,Math.min(1.6,treeZoom??fit));
  cv.style.transform=`scale(${z})`;z0.style.width=W*z+'px';z0.style.height=H*z+'px';
  z0.style.margin=W*z<fam.clientWidth?'0 auto':'0';
}
addEventListener('resize',()=>{if(location.hash==='#tree'&&treeZoom==null)layoutTree()});
// drag the tree around with a mouse (touch already scrolls)
document.addEventListener('pointerdown',e=>{const f=e.target.closest('#fam');if(!f||e.pointerType!=='mouse'||e.button!==0||e.target.closest('.tn2'))return;
  const sx=e.clientX,sy=e.clientY,l=f.scrollLeft,t=f.scrollTop;f.classList.add('drag');
  const mv=ev=>{f.scrollLeft=l-(ev.clientX-sx);f.scrollTop=t-(ev.clientY-sy)},up=()=>{f.classList.remove('drag');removeEventListener('pointermove',mv);removeEventListener('pointerup',up)};
  addEventListener('pointermove',mv);addEventListener('pointerup',up)});

const KIND={absent:"Can't make it",late:'Arriving late',early:'Leaving early'};
const STATUS={pending:'Pending',approved:'Approved',denied:'Denied'};
const evLabel=e=>e?`${fmtDay(e.date)} · ${e.title}${e.start?' · '+fmtHM(e.start):''}`:'An event that was removed';
function confCard(c,review){const e=S.events.find(x=>x.id===c.event_id);
  return `<div class="card conf"><div class="row"><div style="flex:1;min-width:200px">${review?`<div class="row" style="flex-wrap:nowrap;gap:8px;margin-bottom:4px">${avatar(c.user_id)}<div><b>${esc(nm(c.user_id))}</b>${nick(c.user_id)?'<br>'+nick(c.user_id):''}</div></div>`:''}
   <b style="display:block">${esc(evLabel(e))}</b><div class="small"><span class="kind">${esc(KIND[c.kind]||'Conflict')}</span>${c.detail?' · '+esc(c.detail):''}</div>${c.reason?`<p class="small" style="margin:6px 0 0;white-space:pre-wrap;color:#d4d4d8">${esc(c.reason)}</p>`:''}</div>
   <span class="st st-${esc(c.status)}">${esc(STATUS[c.status]||c.status)}</span></div>
   ${review&&c.status!=='pending'&&c.decided_by?`<div class="small mut" style="margin-top:6px">${c.status==='approved'?'Approved':'Denied'} by ${esc(c.decided_by===me?'you':nm(c.decided_by))}</div>`:''}
   ${review&&core&&c.status==='pending'?`<div class="row" style="margin-top:10px"><button class="btn" data-act="confOk" data-id="${esc(c.id)}">Approve</button><button class="ghost" data-act="confNo" data-id="${esc(c.id)}">Deny</button></div>`:''}
   ${review&&core&&c.status!=='pending'?`<button class="link small" data-act="confReset" data-id="${esc(c.id)}">Undo decision</button>`:''}
   ${!review&&c.status==='pending'?`<button class="link small danger" data-act="confDel" data-id="${esc(c.id)}">Withdraw request</button>`:''}</div>`}
function vConf(){
  const dt=c=>(S.events.find(e=>e.id===c.event_id)||{}).date||'';
  const mine=S.conf.filter(c=>c.user_id===me).sort((a,b)=>dt(a).localeCompare(dt(b)));
  const pend=S.conf.filter(c=>c.status==='pending').sort((a,b)=>dt(a).localeCompare(dt(b)));
  const done=S.conf.filter(c=>c.status!=='pending'&&dt(c)>=today()).sort((a,b)=>dt(a).localeCompare(dt(b)));
  return head('Conflicts',`<button class="btn" data-act="addConf">Request a conflict</button>`)+`<p class="mut" style="margin:-4px 0 18px">Can't make a rehearsal or event, or need to come late or leave early? Request it here and the President, VP or Music Director will approve it.</p>`+
   (admin?`<section><h2 style="margin-bottom:10px">To review (${pend.length})</h2>${pend.length?pend.map(c=>confCard(c,true)).join(''):empty('No requests waiting.')}</section>
     ${done.length?`<section><h2 style="margin-bottom:10px">Decided, upcoming</h2>${done.map(c=>confCard(c,true)).join('')}</section>`:''}`:'')+
   `<section><h2 style="margin-bottom:10px">My requests</h2>${mine.length?mine.map(c=>confCard(c,false)).join(''):empty("You haven't requested any conflicts.")}</section>`;
}
function confSheet(){
  const up=upcoming();if(!up.length){toast('There are no upcoming events to request a conflict for.');return}
  sheet('Request a conflict',sel('Event','event',up.map(e=>[e.id,evLabel(e)]),up[0].id)+sel('Conflict','kind',Object.entries(KIND),'absent')+
   fld('Details (optional)','detail','','text','placeholder="e.g. arriving around 8:30"')+area('Reason','reason','','required placeholder="Midterm, work shift, doctor appointment…"')+`<p class="help">Only officers see your reason.</p>`,
  {submit:'Send request',onSubmit:async fd=>{const ev=gv(fd,'event');if(S.conf.some(c=>c.user_id===me&&c.event_id===ev&&c.status!=='denied'))throw{message:'You already have a request for that event.'};
    const cid=uuid();await W('conflicts',sb.from('conflicts').insert({id:cid,event_id:ev,user_id:me,kind:gv(fd,'kind'),detail:gv(fd,'detail'),reason:gv(fd,'reason')}).then(r=>{if(r.error&&/conflicts/.test(r.error.message))r.error={message:'Conflicts need a quick database update first: ask Cameron to run conflicts-rehearsals.sql.'};return r}));notify('conflict_request',cid)}});
}
async function decideConf(id,status){const c=S.conf.find(x=>x.id===id);if(!c)return;
  if(!core){toast('Only the President, VP and Music Director can decide conflicts.');return}
  try{const r=await sb.from('conflicts').update({status,decided_by:status==='pending'?null:me,prez_seen:isPrez||status==='pending'}).eq('id',id);
    if(r.error&&/prez_seen/.test(r.error.message))await run(sb.from('conflicts').update({status,decided_by:status==='pending'?null:me}).eq('id',id));else if(r.error)throw r.error;
    await load('conflicts');if(status!=='pending')notify('conflict_decision',id);
    if(c.kind==='absent'&&lead){const cur=(docOf('att',c.user_id).e||{})[c.event_id];
      if(status==='approved'&&!cur)await W('attendance',sb.from('attendance').upsert({event_id:c.event_id,user_id:c.user_id,status:'x'}));
      if(status!=='approved'&&cur==='x')await W('attendance',sb.from('attendance').delete().match({event_id:c.event_id,user_id:c.user_id}))}
  }catch(e){toast(errMsg(e))}}
function vForms(){
  const fs=[...S.forms].sort((a,b)=>String(a.due||'9').localeCompare(String(b.due||'9')));
  return head('Forms & to-dos',addBtn('addForm','New form',canLead()))+
  (fs.length?fs.map(f=>{const r=myResp(f.id),n=S.responses.filter(d=>(d.f||{})[f.id]).length;return `<article class="card"><div class="row"><div>${f.anon?'<span class="tag anon">Anonymous</span>':''}<h3>${esc(f.title)}</h3>${canLead()&&f.abroad?'<div class="small" style="color:var(--cy)">Includes Abroad members</div>':''}
  <div class="small">${r?'<span class="done">Done ✓</span>':f.closed?'<span class="mut">Closed</span>':!forMe(f)?'<span class="mut">Not required for you</span>':f.due?`<span class="${f.due<today()?'due':'mut'}">Due ${esc(fmtDay(f.due))}</span>`:'<span class="mut">To do</span>'}</div></div><span class="sp"></span>
  ${!f.closed&&!(f.anon&&r)?`<button class="${r||!forMe(f)?'ghost':'btn'}" data-act="fill" data-id="${esc(f.id)}">${r?'Edit answers':'Fill out'}</button>`:''}</div>
  ${f.desc?`<p style="margin:8px 0 0;white-space:pre-wrap;font-size:14px">${esc(f.desc)}</p>`:''}
  ${admin||canLead()?`<div class="row">${admin?`<button class="link" data-act="resp" data-id="${esc(f.id)}">Responses (${n}/${expectedFor(f).length})</button>`:''}${canLead()?`<button class="link" data-act="editForm" data-id="${esc(f.id)}">Edit</button>`:''}</div>`:''}</article>`}).join(''):empty('No forms right now.'));
}
const isOpenE=e=>!!e.open&&(!e.deadline||new Date(e.deadline)>new Date());
const fmtDeadline=d=>{const x=new Date(d);return x.toLocaleDateString([],{weekday:'short',month:'short',day:'numeric'})+' at '+x.toLocaleTimeString([],{hour:'numeric',minute:'2-digit'})};
function vElect(){
  const run_=id=>S.cands.filter(c=>(c.r||{})[id]).map(c=>({uid:c.id,...c.r[id]})).sort((a,b)=>String(a.at||'').localeCompare(String(b.at||'')));
  const card=e=>{const cs=run_(e.id),mine=cs.find(c=>c.uid===me),interest=e.mode==='interest';
    const btn=isOpenE(e)?(interest?`<button class="${mine?'ghost':'btn'}" data-act="signup" data-id="${esc(e.id)}">${mine?'Remove my name':'Add my name'}</button>`:`<button class="${mine?'ghost':'btn'}" data-act="run" data-id="${esc(e.id)}">${mine?'Edit my submission':'Submit a video'}</button>`):'';
    const rm=c=>isPrez&&c.uid!==me?`<button class="link small danger" data-act="dropCand" data-id="${esc(e.id)}" data-u="${esc(c.uid)}">Remove</button>`:'';
    const list=interest
      ?(cs.length?`<ol class="signup">${cs.map(c=>`<li><span class="row" style="flex-wrap:nowrap;gap:10px">${avatar(c.uid)}<span><b>${esc(nm(c.uid))}</b>${nick(c.uid)?' '+nick(c.uid):''}</span></span>${rm(c)}</li>`).join('')}</ol>`:`<p class="mut small">Nobody has signed up yet.</p>`)
      :(cs.length?`<div class="cands">${cs.map(c=>`<div class="cand"><div class="row" style="flex-wrap:nowrap">${avatar(c.uid)}<div><b>${esc(nm(c.uid))}</b>${nick(c.uid)?'<br>'+nick(c.uid):''}</div></div>${okUrl(c.link)?`<div><a class="btn" style="margin-top:8px" href="${esc(c.link)}" target="_blank" rel="noopener">▶ Watch speech</a></div>`:''}${c.statement?`<p>${esc(c.statement)}</p>`:''}${!okUrl(c.link)&&!c.statement?'<p class="mut small">No video yet.</p>':''}${rm(c)}</div>`).join('')}</div>`:`<p class="mut small">No submissions yet.</p>`);
    return `<section class="card"><div class="row"><div><span class="tag ${isOpenE(e)?'t-gig':''}">${isOpenE(e)?'Open':'Closed'}</span> <span class="tag">${interest?'Interest sign-up':'Video submissions'}</span><h2>${esc(e.position)}</h2></div><span class="sp"></span>${btn}${isPrez?`<button class="link" data-act="editElection" data-id="${esc(e.id)}">Edit</button>`:''}</div>
    ${e.desc?`<p style="margin:8px 0 0;white-space:pre-wrap;font-size:14px">${esc(e.desc)}</p>`:''}
    ${e.deadline?`<div class="small" style="margin-top:8px;color:${isOpenE(e)?'var(--warn)':'var(--mut)'}">${isOpenE(e)?(interest?'Sign-ups close ':'Submissions close '):'Closed '}${esc(fmtDeadline(e.deadline))}</div>`:''}
    <div class="small mut" style="margin:12px 0 4px">${cs.length} ${interest?'signed up':'submitted'}</div>${list}</section>`};
  return head('Elections',isPrez?'<button class="ghost" data-act="addElection">+ Open a position</button>':'')+
   (S.elections.length?[...S.elections].sort((a,b)=>(b.open?1:0)-(a.open?1:0)||String(b.created_at||'').localeCompare(String(a.created_at||''))).map(card).join(''):empty('No positions are open right now.'));
}
function vFaq(){return head('Questions?',`<button class="btn" data-act="ask">Ask a question</button>`+addBtn('addFaq','Add answer',core))+`<input class="search" id="faqq" type="search" placeholder="Search questions" value="${esc(faqQ)}" aria-label="Search FAQ"><div id="faqlist"></div>`}
function drawFaq(){
  const el=$('#faqlist');if(!el)return;const q=faqQ.toLowerCase();
  const list=S.faq.filter(f=>!q||(f.q+' '+f.a).toLowerCase().includes(q)).sort((a,b)=>String(a.q).localeCompare(String(b.q)));
  const pend=[...S.ask].sort((a,b)=>String(a.at||'').localeCompare(String(b.at||'')));
  el.innerHTML=(list.length?list.map(f=>`<details class="q"><summary>${esc(f.q)}</summary><div class="a">${esc(f.a)}${lead?`<div><button class="link" data-act="editFaq" data-id="${esc(f.id)}">Edit</button></div>`:''}</div></details>`).join(''):empty(S.faq.length?'No questions match.':'No answered questions yet.'))+
  (pend.length?`<h2 style="margin:28px 0 10px">Waiting for an answer (${pend.length})</h2>${pend.map(a=>`<div class="card row"><span style="flex:1">${esc(a.q)}</span>${core?`<button class="ghost" data-act="answer" data-id="${esc(a.id)}">Answer</button>`:a.by===me?'<span class="small mut">You asked</span>':''}</div>`).join('')}`:'');
}
function vWhen(){
  const ps=[...S.polls].sort((a,b)=>String(b.at||'').localeCompare(String(a.at||'')));
  return head('Find A Time',addBtn('addPoll','Launch a poll',canLead()))+`<p class="mut" style="margin:-4px 0 16px">Everyone paints when they're free; the grid lights up where the group overlaps.${canLead()?'':' Only the President or Vice President can launch a poll.'}</p>`+
  (ps.length?ps.map(p=>{const n=S.avail.filter(d=>((d.p||{})[p.id]||[]).length).length;return `<a class="card row" style="text-decoration:none;color:inherit" href="#poll-${esc(p.id)}"><div><b>${esc(p.title)}</b><div class="small mut">${p.mode==='week'?'Weekly · '+esc((p.cols||[]).join(', ')):esc((p.cols||[]).length+' dates')} · ${n} responded${p.closed?' · closed':''}</div></div><span class="sp"></span><span class="${myAvail(p.id).length?'done':'due'} small">${myAvail(p.id).length?'Responded ✓':'Add your times'}</span></a>`}).join(''):empty('No polls yet.'));
}
const colHead=(p,c)=>p.mode==='week'?esc(c):(()=>{const x=pDate(c);return `${esc(x.toLocaleDateString([],{weekday:'short'}))}<br>${esc(x.toLocaleDateString([],{month:'numeric',day:'numeric'}))}`})();
const colName=(p,c)=>p.mode==='week'?({Mon:'Mondays',Tue:'Tuesdays',Wed:'Wednesdays',Thu:'Thursdays',Fri:'Fridays',Sat:'Saturdays',Sun:'Sundays'}[c]||c):fmtDay(c);
const slotLabel=(p,s)=>{const m=p.fromH*60+s*30;return new Date(2000,0,1,Math.floor(m/60),m%60).toLocaleTimeString([],{hour:'numeric',minute:'2-digit'})};
function gridHTML(p,id,cellFn){
  const cols=p.cols||[],per=Math.max(1,(p.toH-p.fromH)*2);
  let h=`<div class="g" id="${id}" style="grid-template-columns:56px repeat(${cols.length},minmax(40px,1fr))"><div></div>${cols.map(c=>`<div class="h">${colHead(p,c)}</div>`).join('')}`;
  for(let s=0;s<per;s++){h+=`<div class="t">${s%2?'':esc(slotLabel(p,s))}</div>`;for(let d=0;d<cols.length;d++)h+=cellFn(d*per+s,s)}
  return h+'</div>';
}
function whoAt(p,i){
  const resp=S.avail.map(d=>({uid:d.id,s:new Set((d.p||{})[p.id]||[])})).filter(r=>r.s.size);
  const ids=new Set(resp.map(r=>r.uid));
  return {yes:resp.filter(r=>r.s.has(i)).map(r=>nm(r.uid)).sort(),no:resp.filter(r=>!r.s.has(i)).map(r=>nm(r.uid)).sort(),
    none:expectedFor(p).filter(m=>!ids.has(m.id)).map(m=>nm(m.id)).sort()};
}
function whoHTML(p,i){const cols=p.cols||[],per=Math.max(1,(p.toH-p.fromH)*2),w=whoAt(p,i);
  return `<b>${esc(colName(p,cols[Math.floor(i/per)]))}, ${esc(slotLabel(p,i%per))}</b>
   <div class="wl"><span class="done">Free (${w.yes.length})</span>${esc(w.yes.join(', ')||'Nobody')}</div>
   <div class="wl"><span class="due">Not free (${w.no.length})</span>${esc(w.no.join(', ')||'Nobody')}</div>
   ${w.none.length?`<div class="wl mut"><span>No response yet (${w.none.length})</span>${esc(w.none.join(', '))}</div>`:''}`}
function vPoll(){
  const p=S.polls.find(x=>x.id===curPoll);if(!p)return `<a href="#when" class="link">← All polls</a>`+empty(R.polls?'That poll was removed.':'Loading poll…');
  const cols=p.cols||[],per=Math.max(1,(p.toH-p.fromH)*2),mine=new Set(myAvail(p.id));
  const resp=S.avail.map(d=>({uid:d.id,s:new Set((d.p||{})[p.id]||[])})).filter(r=>r.s.size),N=resp.length;
  const cnt=i=>resp.filter(r=>r.s.has(i)).length,lab=i=>`${colName(p,cols[Math.floor(i/per)])}, ${slotLabel(p,i%per)}`;
  const best=[];for(let i=0;i<cols.length*per;i++){const c=cnt(i);if(c)best.push([i,c])}best.sort((a,b)=>b[1]-a[1]||a[0]-b[0]);
  const mineG=gridHTML(p,'mine',(i,s)=>`<div class="c ${mine.has(i)?'on':''} ${s%2?'':'hr'}" data-i="${i}" title="${esc(lab(i))}"></div>`);
  const grpG=gridHTML(p,'group',(i,s)=>{const c=cnt(i),pc=N?Math.round(c/N*100):0;return `<div class="c ${s%2?'':'hr'} ${selCell===i?'sel':''}" data-i="${i}" style="background:color-mix(in srgb,var(--cy) ${pc}%,var(--s2))" title="${c}/${N}"></div>`});
  let who=`<p class="small mut">Hover over a square (or tap it on a phone) to see exactly who is and isn't free.</p>`;
  if(selCell!=null)who=`<div class="who">${whoHTML(p,selCell)}</div>`;
  return `<a href="#when" class="link">← All polls</a>`+head(p.title,canLead()?`<button class="ghost" data-act="editPoll" data-id="${esc(p.id)}">Edit</button>`:'')+`<p class="mut" style="margin:-4px 0 18px">${p.mode==='week'?'General weekly availability':'Specific dates'} · ${N} responded${p.closed?' · closed':''}</p>
  <div class="pgrids"><div><h2 style="margin-bottom:6px">Your availability</h2><p class="small mut" style="margin:0 0 8px">${p.closed?'This poll is closed.':"Press and drag to paint when you're free. Drag over painted squares to erase."}</p><div class="gwrap">${mineG}</div></div>
  <div><h2 style="margin-bottom:6px">Group</h2><div class="legend">0/${N}<i></i>${N}/${N} free</div><div class="gwrap">${grpG}</div>${who}
  ${best.length?`<h2 style="margin:18px 0 6px">Best times</h2><ol style="margin:0;padding-left:20px">${best.slice(0,5).map(([i,c])=>`<li>${esc(lab(i))}: <b>${c} of ${N}</b></li>`).join('')}</ol>`:''}</div></div>`;
}

/* ---------- sheets ---------- */
let shDirty=false,shArmed=0;
function closeSheet(){mixStop();$('#sh').hidden=true;$('#sh').innerHTML='';shDirty=false;shArmed=0}
function askClose(){ // closing a sheet with unsaved typing needs a second tap
  if(!shDirty)return closeSheet();
  if(Date.now()-shArmed<4000)return closeSheet();
  shArmed=Date.now();const e=$('#sherr');if(e){e.style.color='var(--warn)';e.textContent='You have unsaved changes. Tap × again to discard them.';setTimeout(()=>{if(e.isConnected&&Date.now()-shArmed>=3900){e.textContent='';e.style.color=''}},4000)}}
function sheet(title,body,{submit='Save',onSubmit,onDelete,extra,wide}={}){
  $('#sh').innerHTML=`<form class="sheet ${wide?'wide':''}" id="shf" novalidate><header><h3>${esc(title)}</h3><button type="button" class="x" data-act="close" aria-label="Close">×</button></header><div class="sb">${body}</div>
  <footer>${onDelete?'<button type="button" class="ghost danger" id="shdel">Delete</button>':''}${extra||''}<span class="sp"></span><span class="err" id="sherr" role="alert"></span>${onSubmit?`<button class="btn" id="shok">${esc(submit)}</button>`:''}</footer></form>`;
  $('#sh').hidden=false;const f=$('#shf');shDirty=false;shArmed=0;if(onSubmit){f.addEventListener('input',()=>{shDirty=true});f.addEventListener('change',()=>{shDirty=true});f.addEventListener('click',e=>{if(e.target.closest('[data-qa],#addq,#addrec,[data-rmrow]'))shDirty=true})}
  f.onsubmit=async e=>{e.preventDefault();if(!onSubmit)return;const b=$('#shok');for(const el of f.querySelectorAll('[required]'))if(!String(el.value).trim()){$('#sherr').textContent='Please fill in the required fields.';el.focus();return}
    b.disabled=true;const t=b.textContent;b.textContent='Saving…';try{await onSubmit(new FormData(f),f);closeSheet()}catch(err){$('#sherr').textContent=errMsg(err);b.disabled=false;b.textContent=t}};
  if(onDelete){const d=$('#shdel');let armed=false;d.onclick=async()=>{if(!armed){armed=true;d.textContent='Tap again to confirm';return}try{await onDelete();closeSheet()}catch(err){$('#sherr').textContent=errMsg(err)}}}
  setTimeout(()=>f.querySelector('input:not([type=checkbox]):not([type=file]),textarea,select')?.focus({preventScroll:true}),30);
}
const fld=(label,name,val='',type='text',extra='')=>`<label class="f">${esc(label)}<input name="${name}" type="${type}" value="${esc(val)}" ${extra}></label>`;
const area=(label,name,val='',extra='')=>`<label class="f">${esc(label)}<textarea name="${name}" ${extra}>${esc(val)}</textarea></label>`;
const sel=(label,name,opts,val)=>`<label class="f">${esc(label)}<select name="${name}">${opts.map(([k,l])=>`<option value="${esc(k)}" ${k===val?'selected':''}>${esc(l)}</option>`).join('')}</select></label>`;
const chk=(label,name,on)=>`<label class="chk"><input type="checkbox" name="${name}" ${on?'checked':''}>${esc(label)}</label>`;
const gv=(fd,k)=>String(fd.get(k)||'').trim();
const nul=v=>v===''?null:v;

function evSheet(ev={}){
  sheet(ev.id?'Edit event':'New event',fld('Title','title',ev.title,'text','required placeholder="Tuesday rehearsal"')+sel('Type','type',Object.entries(TYPES),ev.type||'rehearsal')+fld('Date','date',ev.date||today(),'date','required')+`<div class="two">${fld('Starts','start',ev.start||'19:00','time')}${fld('Ends','end',ev.end||'','time')}</div>`+fld('Location','loc',ev.loc)+area('Notes','notes',ev.notes)+audChk(ev,'Also notify alumni (shows and socials only)'),
  {onSubmit:async fd=>{const nid=ev.id||uuid();await W('events',sb.from('events').upsert({id:nid,title:titleCase(gv(fd,'title')),type:gv(fd,'type'),date:gv(fd,'date'),start_t:gv(fd,'start'),end_t:gv(fd,'end'),loc:gv(fd,'loc'),notes:gv(fd,'notes'),...audVals(fd,ev,true)}).then(audErr));if(!ev.id&&!/rehearsal/i.test(gv(fd,'title')))notify('event',nid)},
   onDelete:ev.id?()=>W('events',sb.from('events').delete().eq('id',ev.id)):null});
}
/* ---------- audio compression (WAV/AIFF/big files -> MP3) ---------- */
const needsMp3=f=>!/\.(mp3|m4a|aac)$/i.test(f.name)&&!/mpeg|mp4|aac/.test(f.type)||f.size>8*1024*1024;
let lameP=null;
const loadLame=()=>lameP||(lameP=new Promise((res,rej)=>{if(window.lamejs)return res(window.lamejs);const sc=document.createElement('script');sc.src='https://cdn.jsdelivr.net/npm/lamejs@1.2.1/lame.min.js';sc.onload=()=>window.lamejs?res(window.lamejs):rej({message:"The audio compressor didn't load."});sc.onerror=()=>{lameP=null;rej({message:"The audio compressor didn't load. Check your connection and try again."})};document.head.appendChild(sc)}));
async function toMp3(file,onP){
  const lame=await loadLame();onP(0);
  const C=window.AudioContext||window.webkitAudioContext;const ctx=new C();
  let buf;try{buf=await ctx.decodeAudioData(await file.arrayBuffer())}catch(e){throw{message:`${file.name} couldn't be read as audio. Try exporting it as an MP3.`}}finally{try{ctx.close()}catch(_){}}
  const rate=buf.sampleRate,len=buf.length,chs=buf.numberOfChannels,mono=new Int16Array(len);
  const data=[...Array(chs)].map((_,c)=>buf.getChannelData(c));
  for(let i=0;i<len;i++){let v=0;for(let c=0;c<chs;c++)v+=data[c][i];v/=chs;mono[i]=v<-1?-32768:v>1?32767:v*32767}
  const enc=new lame.Mp3Encoder(1,rate,128),out=[],B=1152;let t=performance.now();
  for(let i=0;i<len;i+=B){const o=enc.encodeBuffer(mono.subarray(i,i+B));if(o.length)out.push(new Uint8Array(o));
    if(performance.now()-t>40){onP(Math.round(i/len*100));await new Promise(r=>setTimeout(r));t=performance.now()}}
  const f=enc.flush();if(f.length)out.push(new Uint8Array(f));onP(100);
  return new File(out,file.name.replace(/\.\w+$/,'')+'.mp3',{type:'audio/mpeg'});
}
function songSheet(s={}){
  const tr=s.tracks||{},old=recs(s);
  const partSel=(name,v)=>`<select name="${name}" aria-label="Part" class="psel">${PARTOPTS.map(([k,l])=>`<option value="${esc(k)}" ${k===v?'selected':''}>${esc(l)}</option>`).join('')}</select>`;
  const oldRow=(r,i)=>`<div class="trow" data-path="${esc(r.path)}">${partSel('part_'+i,r.part)}<span class="small mut tname">${esc(r.name||'Uploaded recording')}</span><label class="ghost small" style="cursor:pointer">Replace<input type="file" name="up_${i}" accept="audio/*,.mp3,.m4a,.wav,.aac" hidden></label><label class="chk small" style="margin:0"><input type="checkbox" name="rm_${i}">Remove</label></div>`;
  let n=old.length;
  const newRow=i=>`<div class="trow" data-new="1">${partSel('part_'+i,'Full')}<span class="small mut tname">Choose a file</span><label class="ghost small" style="cursor:pointer">Upload<input type="file" name="up_${i}" accept="audio/*,.mp3,.m4a,.wav,.aac" hidden></label><button type="button" class="link small danger" data-rmrow>Remove</button></div>`;
  sheet(s.id?'Edit song':'Add song',fld('Title','title',s.title,'text','required')+fld('Originally performed by','artist',s.artist,'text','placeholder="e.g. Fleetwood Mac"')+`<div class="two">${fld('Arranger','arranger',s.arranger)}${fld('Soloist(s)','soloist',s.soloist)}</div>`+sel('Status','status',Object.entries(STAT),s.status||'learning')+
   `<p style="margin:16px 0 2px;font-weight:600">Sheet music</p><div class="trow"><span class="small mut tname" style="flex:1">${trackOf(tr._sheet)?esc(tr._sheet.name||'Uploaded'):'No sheet music yet'}</span><label class="ghost small" style="cursor:pointer">${trackOf(tr._sheet)?'Replace':'Upload PDF or image'}<input type="file" name="up__sheet" accept="application/pdf,image/*,.pdf" hidden></label>${trackOf(tr._sheet)?'<label class="chk small" style="margin:0"><input type="checkbox" name="rm__sheet">Remove</label>':''}</div>`+
   area('Notes','notes',s.notes)+
   `<p style="margin:20px 0 2px;font-weight:600">Part recordings</p><p class="help" style="margin:0 0 6px">Add one recording per part and pick which part it is: Soprano, or Soprano 1 and 2, and so on. Members play them right in HNub. WAVs and big files are compressed to MP3 automatically when you save.</p>
   <div id="recs">${old.map(oldRow).join('')}${old.length?'':newRow(n++)}</div><button type="button" class="ghost small" id="addrec" style="margin-top:10px">+ Add a recording</button>`,
  {wide:true,onSubmit:async(fd,f)=>{
    const drop=[],list=[],ups=[];
    for(const row of f.querySelectorAll('#recs .trow')){
      const i=row.querySelector('select').name.slice(5),part=row.querySelector('select').value,file=fd.get('up_'+i),path=row.dataset.path;
      if(path&&fd.get('rm_'+i)){drop.push(path);continue}
      if(file&&file.size){if(file.size>400*1024*1024)throw{message:`The ${partName(part)} file is too big to work with. Try a shorter or smaller export.`};ups.push({part,file,old:path});continue}
      if(path)list.push({part,path,name:(old.find(r=>r.path===path)||{}).name||''});
    }
    let sheetRec=trackOf(tr._sheet);const sf=fd.get('up__sheet');
    if(fd.get('rm__sheet')&&sheetRec){drop.push(sheetRec.path);sheetRec=null}
    if(sf&&sf.size&&sf.size>15*1024*1024)throw{message:'The sheet music file is over 15 MB.'};
    const total=ups.length+(sf&&sf.size?1:0);let k=0;
    for(const u of ups){const n=++k;
      if(needsMp3(u.file)){u.file=await toMp3(u.file,p=>{$('#shok').textContent=`Compressing ${partName(u.part)} (${n} of ${total})… ${p}%`})}
      if(u.file.size>15*1024*1024)throw{message:`The ${partName(u.part)} recording is still over 15 MB after compressing. Is it very long?`};
      $('#shok').textContent=`Uploading ${n} of ${total}…`;const ext=(u.file.name.match(/\.(\w+)$/)||[,'mp3'])[1].toLowerCase(),path=`${me}/tracks/${uuid()}.${ext}`;
      await run(sb.storage.from('photos').upload(path,u.file,{contentType:u.file.type||'audio/mpeg'}));if(u.old)drop.push(u.old);list.push({part:u.part,path,name:u.file.name})}
    if(sf&&sf.size){$('#shok').textContent=`Uploading ${++k} of ${total}…`;const ext=(sf.name.match(/\.(\w+)$/)||[,'pdf'])[1].toLowerCase(),path=`${me}/sheets/${uuid()}.${ext}`;
      await run(sb.storage.from('photos').upload(path,sf,{contentType:sf.type||'application/pdf'}));if(sheetRec)drop.push(sheetRec.path);sheetRec={path,name:sf.name,type:sf.type||''}}
    const tracks={list};if(sheetRec)tracks._sheet=sheetRec;
    await W('songs',sb.from('songs').upsert({id:s.id||uuid(),title:gv(fd,'title'),artist:gv(fd,'artist'),arranger:gv(fd,'arranger'),soloist:gv(fd,'soloist'),status:gv(fd,'status'),sheet:s.sheet||'',notes:gv(fd,'notes'),tracks}).then(r=>{if(r.error&&/artist/.test(r.error.message))r.error={message:'Songs need a quick database update first: run song-update.sql in Supabase.'};return r}));
    if(drop.length)sb.storage.from('photos').remove(drop);
  },onDelete:s.id?async()=>{const paths=[...old.map(r=>r.path),trackOf(tr._sheet)?.path].filter(Boolean);await W('songs',sb.from('songs').delete().eq('id',s.id));if(paths.length)sb.storage.from('photos').remove(paths)}:null});
  const f=$('#shf');
  $('#addrec').onclick=()=>{$('#recs').insertAdjacentHTML('beforeend',newRow(n++));$('#recs .trow:last-child select').focus()};
  f.addEventListener('click',e=>{const b=e.target.closest('[data-rmrow]');if(b)b.closest('.trow').remove()});
  f.addEventListener('change',e=>{const m=e.target.name?.match(/^up_(.+)$/);if(!m||!e.target.files[0])return;const t=e.target.closest('.trow').querySelector('.tname');t.textContent='Ready: '+e.target.files[0].name;t.style.color='var(--cy)'});
}
function annSheet(a={}){
  sheet(a.id?'Edit announcement':'Post announcement',fld('Headline','title',a.title,'text','required')+area('Message','body',a.body)+(lead?chk('Pin to the top','pinned',a.pinned):'')+audChk(a,'Also show to alumni (and notify them)'),
  {submit:a.id?'Save':'Post',onSubmit:async fd=>{const nid=a.id||uuid();await W('announcements',sb.from('announcements').upsert({id:nid,title:gv(fd,'title'),body:gv(fd,'body'),pinned:lead?!!fd.get('pinned'):!!a.pinned,by:a.by||me,...audVals(fd,a,true)}).then(audErr));if(!a.id)notify('announcement',nid)},
   onDelete:a.id&&lead?()=>W('announcements',sb.from('announcements').delete().eq('id',a.id)):null});
}
const QTYPES=[['short','Short answer'],['long','Paragraph'],['choice','Multiple choice'],['checks','Checkboxes'],['yesno','Yes / No'],['scale','Agree / disagree scale'],['date','Date']];
const SCALE=['Strongly Disagree','Disagree','Neutral','Agree','Strongly Agree'];
const hasOpts=t=>t==='choice'||t==='checks';
const normQ=q=>({id:q.id||'q'+uuid().slice(0,8),label:q.label||'',type:q.type||(q.opts?'choice':'long'),opts:q.opts||[],required:!!q.required,comment:!!q.comment});
const cellText=(a,q)=>{const v=ansText((a||{})[q.id]),c=String((a||{})[q.id+'__c']||'').trim();return c?(v?v+' — “'+c+'”':'“'+c+'”'):v};
const shuffleStable=(a,seed)=>{let h=0;for(const ch of String(seed))h=(h*31+ch.charCodeAt(0))|0;return [...a].map(x=>{let k=h;for(const ch of String(x.id))k=(k*33+ch.charCodeAt(0))|0;return [k,x]}).sort((p,q)=>p[0]-q[0]).map(p=>p[1])};
const ansText=v=>Array.isArray(v)?v.join(', '):String(v??'');
function formSheet(f={}){
  let qs=(f.fields||[]).map(normQ);
  const qCard=(q,k)=>`<div class="qcard" data-k="${k}">
    <div class="qtop"><span class="qn">${k+1}</span><input class="qlabel" data-f="label" value="${esc(q.label)}" placeholder="Question" aria-label="Question ${k+1}">
      <select data-f="type" aria-label="Answer type">${QTYPES.map(([v,l])=>`<option value="${v}" ${q.type===v?'selected':''}>${l}</option>`).join('')}</select></div>
    ${q.type==='scale'?`<div class="qopts small mut">${SCALE.join(' · ')}</div>`:''}${hasOpts(q.type)?`<div class="qopts">${q.opts.map((o,n)=>`<div class="qopt"><span class="qmark ${q.type==='checks'?'sq':''}"></span><input data-o="${n}" value="${esc(o)}" placeholder="Option ${n+1}" aria-label="Option ${n+1}"><button type="button" class="x sm" data-qa="delopt" data-o="${n}" aria-label="Remove option">×</button></div>`).join('')}<button type="button" class="link small" data-qa="addopt">+ Add option</button></div>`:''}
    <div class="qbot"><label class="sw"><input type="checkbox" data-f="required" ${q.required?'checked':''}><span></span>Required</label><label class="sw"><input type="checkbox" data-f="comment" ${q.comment?'checked':''}><span></span>Comment box</label><span class="sp"></span>
      <button type="button" class="ghost small" data-qa="up" ${k?'':'disabled'} aria-label="Move up">↑</button><button type="button" class="ghost small" data-qa="down" ${k<qs.length-1?'':'disabled'} aria-label="Move down">↓</button><button type="button" class="ghost small danger" data-qa="del">Delete</button></div></div>`;
  const draw=()=>{$('#qb').innerHTML=qs.length?qs.map(qCard).join(''):`<div class="empty small">No questions: members will just tick “I've done this.” Add questions to collect answers.</div>`};
  sheet(f.id?'Edit form':'New form',fld('Title','title',f.title,'text','required placeholder="Spring tour forms"')+area('Instructions (optional)','desc',f.desc,'style="min-height:60px"')+`<div class="two">${fld('Due date (optional)','due',f.due,'date')}<div></div></div>`+
   (f.id&&S.responses.some(d=>(d.f||{})[f.id])?(f.anon?'<p class="help" style="margin-top:14px"><b>Anonymous</b>: this can\'t be turned off once people have responded.</p>':''):`<label class="fo" style="margin-top:14px"><input type="checkbox" name="anon" ${f.anon?'checked':''}><span><b>Anonymous responses</b><span class="small mut" style="display:block">Names aren't saved with answers. You'll still see who has submitted, but not who wrote what. People can't edit after submitting.</span></span></label>`)+
   `<p style="margin:22px 0 8px;font-weight:600">Questions</p><div id="qb"></div><button type="button" class="ghost" id="addq" style="margin-top:10px">+ Add question</button>`+audChk(f)+chk('Closed (no more responses)','closed',f.closed),
  {wide:true,onSubmit:fd=>{
    qs=qs.map(q=>({...q,label:q.label.trim(),opts:hasOpts(q.type)?q.opts.map(o=>o.trim()).filter(Boolean):[]}));
    const bad=qs.findIndex(q=>!q.label);if(bad>=0)throw{message:`Question ${bad+1} needs some text.`};
    const few=qs.findIndex(q=>hasOpts(q.type)&&q.opts.length<2);if(few>=0)throw{message:`Question ${few+1} needs at least two options.`};
    const nid=f.id||uuid();return W('forms',sb.from('forms').upsert({id:nid,title:gv(fd,'title'),descr:gv(fd,'desc'),due:nul(gv(fd,'due')),fields:qs.map(q=>({id:q.id,label:q.label,type:q.type,...(hasOpts(q.type)?{opts:q.opts}:{}),required:q.required,...(q.comment?{comment:true}:{})})),closed:!!fd.get('closed'),anon:f.id&&S.responses.some(d=>(d.f||{})[f.id])?!!f.anon:!!fd.get('anon'),...audVals(fd,f)}).then(audErr).then(r=>{if(r.error&&/anon/.test(r.error.message))r.error={message:'Anonymous forms need a quick database update first: run anon-forms.sql in Supabase.'};return r})).then(()=>{if(!f.id)notify('form',nid)})},
   onDelete:f.id?()=>W('forms',sb.from('forms').delete().eq('id',f.id)):null});
  draw();
  $('#addq').onclick=()=>{qs.push(normQ({type:'short'}));draw();$('#qb .qcard:last-child .qlabel').focus()};
  const qb=$('#qb');
  qb.addEventListener('input',e=>{const c=e.target.closest('.qcard');if(!c)return;const q=qs[+c.dataset.k];
    if(e.target.dataset.f==='label')q.label=e.target.value;else if(e.target.dataset.o!=null)q.opts[+e.target.dataset.o]=e.target.value});
  qb.addEventListener('change',e=>{const c=e.target.closest('.qcard');if(!c)return;const q=qs[+c.dataset.k];
    if(e.target.dataset.f==='type'){q.type=e.target.value;if(hasOpts(q.type)&&q.opts.length<2)q.opts=[...q.opts,'',''].slice(0,Math.max(2,q.opts.length));draw()}
    if(e.target.dataset.f==='required')q.required=e.target.checked;
    if(e.target.dataset.f==='comment')q.comment=e.target.checked});
  qb.addEventListener('click',e=>{const b=e.target.closest('[data-qa]');if(!b)return;const c=b.closest('.qcard'),k=+c.dataset.k,q=qs[k],a=b.dataset.qa;
    if(a==='del')qs.splice(k,1);if(a==='up'&&k)[qs[k-1],qs[k]]=[qs[k],qs[k-1]];if(a==='down'&&k<qs.length-1)[qs[k+1],qs[k]]=[qs[k],qs[k+1]];
    if(a==='addopt'){q.opts.push('');draw();c.parentElement&&$(`#qb .qcard[data-k="${k}"] .qopt:last-of-type input`)?.focus();return}
    if(a==='delopt')q.opts.splice(+b.dataset.o,1);draw()});
}
function fillSheet(f){
  const r=myResp(f.id)||{},a=r.a||{},qs=(f.fields||[]).map(normQ);
  const lab=q=>`${esc(q.label)}${q.required?' <span class="req" aria-label="required">*</span>':''}`;
  const field=q=>{const v=a[q.id];
    if(q.type==='short')return `<label class="f">${lab(q)}<input name="${q.id}" value="${esc(ansText(v))}" ${q.required?'data-req':''}></label>`;
    if(q.type==='date')return `<label class="f">${lab(q)}<input type="date" name="${q.id}" value="${esc(ansText(v))}" ${q.required?'data-req':''}></label>`;
    if(q.type==='long')return `<label class="f">${lab(q)}<textarea name="${q.id}" style="min-height:70px" ${q.required?'data-req':''}>${esc(ansText(v))}</textarea></label>`;
    if(q.type==='scale')return `<fieldset class="fq" ${q.required?'data-req':''} data-q="${q.id}"><legend>${lab(q)}</legend><div class="scale">${SCALE.map((o,n)=>`<label class="sp${n}"><input type="radio" name="${q.id}" value="${esc(o)}" ${v===o?'checked':''}><i></i><span>${esc(o)}</span></label>`).join('')}</div></fieldset>`;
    const opts=q.type==='yesno'?['Yes','No']:q.opts,multi=q.type==='checks',sel=new Set(Array.isArray(v)?v:[v]);
    return `<fieldset class="fq" ${q.required?'data-req':''} data-q="${q.id}"><legend>${lab(q)}</legend>${opts.map(o=>`<label class="fo"><input type="${multi?'checkbox':'radio'}" name="${q.id}" value="${esc(o)}" ${sel.has(o)?'checked':''}>${esc(o)}</label>`).join('')}</fieldset>`};
  if(f.anon&&r.at){sheet(f.title,`<div class="anonban"><b>ANONYMOUS FORM</b><span>You've already submitted this form. Anonymous answers can't be edited, because nothing links them to you.</span></div>`);return}
  sheet(f.title,(f.anon?`<div class="anonban"><b>THIS FORM IS ANONYMOUS</b><span>Your name is not saved with your answers. Nobody, not even the President, can see what you wrote. Once you submit, you can't edit it.</span></div>`:'')+(f.desc?`<p style="white-space:pre-wrap;margin-top:0">${esc(f.desc)}</p>`:'')+(qs.some(q=>q.required)?'<p class="small mut" style="margin:0 0 4px"><span class="req">*</span> Required</p>':'')+(qs.length?qs.map(q=>`<div class="qwrap">${field(q)}${q.comment?`<label class="cmt"><span>Comment (optional)</span><textarea name="${q.id}__c" rows="2" placeholder="Add a comment…">${esc(a[q.id+'__c']||'')}</textarea></label>`:''}</div>`).join(''):chk("I've done this",'done',r.at)),
  {submit:f.anon?'Submit anonymously':qs.length?'Submit':'Save',onSubmit:async(fd,form)=>{
    if(!qs.length&&!fd.get('done'))return W('responses',sb.from('responses').delete().match({form_id:f.id,user_id:me}));
    const ans={};for(const q of qs){ans[q.id]=q.type==='checks'?fd.getAll(q.id).map(String):gv(fd,q.id);if(q.comment&&gv(fd,q.id+'__c'))ans[q.id+'__c']=gv(fd,q.id+'__c')}
    form.querySelectorAll('.missing').forEach(el=>el.classList.remove('missing'));
    const miss=qs.filter(q=>q.required&&!(Array.isArray(ans[q.id])?ans[q.id].length:String(ans[q.id]).trim()));
    if(miss.length){miss.forEach(q=>(form.querySelector(`[data-q="${q.id}"]`)||form.querySelector(`[name="${q.id}"]`)?.closest('label'))?.classList.add('missing'));
      const first=form.querySelector('.missing');first?.scrollIntoView({block:'center',behavior:'smooth'});
      throw{message:`Please answer the required question${miss.length>1?'s':''} (${miss.length}).`}}
    if(f.anon){await run(sb.from('anon_responses').insert({form_id:f.id,answers:ans}));await W('responses',sb.from('responses').upsert({form_id:f.id,user_id:me,answers:{},at:new Date().toISOString().slice(0,10)+'T12:00:00Z'}));load('anon_responses');return}
    await W('responses',sb.from('responses').upsert({form_id:f.id,user_id:me,answers:ans,at:new Date().toISOString()}))}});
}
function respSheet(f){
  if(f.anon){const qs=(f.fields||[]).map(normQ),rows=shuffleStable(S.anon.filter(a=>a.form_id===f.id),f.id),done=S.responses.filter(d=>(d.f||{})[f.id]).map(d=>d.id),missing=expectedFor(f).filter(m=>!done.includes(m.id));
    const csv=[qs.map(q=>q.label),...rows.map(r=>qs.map(q=>cellText(r.answers,q)))].map(row=>row.map(c=>`"${String(c).replace(/"/g,'""')}"`).join(',')).join('\n');
    sheet(`Responses: ${f.title}`,`<div class="anonban sm"><b>ANONYMOUS</b><span>Answers are shown without names, in a shuffled order.</span></div><div style="overflow-x:auto"><table><thead><tr><th>#</th>${qs.map(q=>`<th>${esc(q.label)}</th>`).join('')}</tr></thead><tbody>${rows.map((r,i)=>`<tr><td class="mut">${i+1}</td>${qs.map(q=>`<td>${esc(cellText(r.answers,q))}</td>`).join('')}</tr>`).join('')||`<tr><td colspan="9" class="mut">No responses yet.</td></tr>`}</tbody></table></div>
     <h3 style="margin:18px 0 6px">Submitted (${done.length})</h3><p style="margin:0" class="mut">${esc(done.map(nm).sort().join(', ')||'Nobody yet')}</p>
     <h3 style="margin:14px 0 6px">Still waiting on (${missing.length})</h3><p style="margin:0">${esc(missing.map(m=>nm(m.id)).join(', ')||'Nobody: everyone on the roster is done!')}</p>`,{wide:true,extra:`<button type="button" class="ghost" id="cpcsv">Copy as CSV</button>`});
    $('#cpcsv').onclick=async e=>{try{await navigator.clipboard.writeText(csv);e.target.textContent='Copied ✓'}catch(_){e.target.textContent='Copy failed'}};return}
  const qs=f.fields||[],rows=S.responses.filter(d=>(d.f||{})[f.id]).map(d=>({uid:d.id,...d.f[f.id]})),missing=expectedFor(f).filter(m=>!rows.find(r=>r.uid===m.id));
  const csv=[['Name',...qs.map(q=>q.label),'Submitted'],...rows.map(r=>[nm(r.uid),...qs.map(q=>cellText(r.a,normQ(q))),r.at||''])].map(row=>row.map(c=>`"${String(c).replace(/"/g,'""')}"`).join(',')).join('\n');
  sheet(`Responses: ${f.title}`,`<div style="overflow-x:auto"><table><thead><tr><th>Name</th>${qs.map(q=>`<th>${esc(q.label)}</th>`).join('')}${qs.length?'':'<th>Done</th>'}</tr></thead><tbody>${rows.map(r=>`<tr><td>${esc(nm(r.uid))}</td>${qs.map(q=>`<td>${esc(cellText(r.a,normQ(q)))}</td>`).join('')}${qs.length?'':'<td class="done">✓</td>'}</tr>`).join('')||`<tr><td colspan="9" class="mut">No responses yet.</td></tr>`}</tbody></table></div>
   <h3 style="margin:18px 0 6px">Still waiting on (${missing.length})</h3><p style="margin:0">${esc(missing.map(m=>nm(m.id)).join(', ')||'Nobody: everyone on the roster is done!')}</p>`,{wide:true,extra:`<button type="button" class="ghost" id="cpcsv">Copy as CSV</button>`});
  $('#cpcsv').onclick=async e=>{try{await navigator.clipboard.writeText(csv);e.target.textContent='Copied ✓'}catch(_){e.target.textContent='Copy failed'}};
}
function elSheet(e={}){
  if(!isPrez){toast('Only the President can open positions.');return}
  const mode=e.mode||'interest';
  sheet(e.id?'Edit position':'Open a position',fld('Position','position',e.position,'text','required placeholder="Music Director"')+area('Description','desc',e.desc,'placeholder="What the role involves, deadlines, when voting happens…"')+
   `<p style="margin:16px 0 6px;font-weight:600">How should people put themselves forward?</p>
   <label class="fo"><input type="radio" name="mode" value="interest" ${mode==='interest'?'checked':''}><span><b>Interest sign-up sheet</b><span class="small mut" style="display:block">Members tap to add their name to a list everyone can see.</span></span></label>
   <label class="fo"><input type="radio" name="mode" value="video" ${mode==='video'?'checked':''}><span><b>Open video submissions</b><span class="small mut" style="display:block">Candidates post a link to a speech video, plus a written statement.</span></span></label>`+
   (()=>{const d=e.deadline?new Date(e.deadline):null;return `<div class="two">${fld('Deadline (optional)','dl_d',d?ymd(d):'','date')}${fld('Time','dl_t',d?`${pad(d.getHours())}:${pad(d.getMinutes())}`:'23:59','time')}</div><p class="help">After the deadline, sign-ups close and it leaves everyone's Home to-dos.</p>`})()+
   audChk(e)+chk('Open (members can sign up / submit)','open',e.id?e.open:true)+(e.id?'<p class="help">Switching type keeps everyone already on the list.</p>':''),
  {onSubmit:fd=>{const nid=e.id||uuid();return W('elections',sb.from('elections').upsert({id:nid,position:gv(fd,'position'),descr:gv(fd,'desc'),mode:gv(fd,'mode')||'interest',open:!!fd.get('open'),deadline:gv(fd,'dl_d')?new Date(`${gv(fd,'dl_d')}T${gv(fd,'dl_t')||'23:59'}`).toISOString():null,...audVals(fd,e)}).then(audErr).then(r=>{if(r.error&&/mode|deadline/.test(r.error.message))r.error={message:'Elections need a quick database update first: run elections-update.sql in Supabase.'};return r})).then(()=>{if(!e.id)notify('election',nid)})},
   onDelete:e.id?()=>W('elections',sb.from('elections').delete().eq('id',e.id)):null});
}
function runSheet(e){

  const c=(myDoc('cands').r||{})[e.id]||{};
  sheet(`Video submission: ${e.position}`,fld('Link to your speech video','link',c.link,'url','placeholder="https://youtu.be/…"')+`<p class="help">Upload it to YouTube as <b>Unlisted</b> (or Google Drive, shared with “anyone with the link”) and paste the link.</p>`+area('Statement','statement',c.statement,'placeholder="Why you\'re running"'),
  {submit:'Submit',onSubmit:async fd=>{const link=gv(fd,'link');if(link&&!okUrl(link))throw{message:'The link must start with https://'};
     await W('candidates',sb.from('candidates').upsert({election_id:e.id,user_id:me,link,statement:gv(fd,'statement'),at:new Date().toISOString()}))},
   onDelete:c.at?()=>W('candidates',sb.from('candidates').delete().match({election_id:e.id,user_id:me})):null});
  if(c.at)$('#shdel').textContent='Withdraw';
}
function pollSheet(p={}){
  if(p.id){sheet('Edit poll',fld('Title','title',p.title,'text','required')+audChk(p)+chk('Closed (no more responses)','closed',p.closed)+`<p class="help">Days and times are fixed once a poll launches, so answers stay put.</p>`,
    {onSubmit:fd=>W('polls',sb.from('polls').update({title:gv(fd,'title'),closed:!!fd.get('closed'),...audVals(fd,p)}).eq('id',p.id).then(audErr)),onDelete:async()=>{await W('polls',sb.from('polls').delete().eq('id',p.id));location.hash='when'}});return}
  let mode='dates';const picked=new Set();const cm=new Date();cm.setDate(1);
  const hrs=Array.from({length:25},(_,h)=>[String(h),h===24?'Midnight':new Date(2000,0,1,h).toLocaleTimeString([],{hour:'numeric'})]);
  sheet('Launch a poll',fld('What are we scheduling?','title','','text','required placeholder="Extra rehearsal before ICCA"')+
   `<div class="mode"><button type="button" data-m="dates" class="on">Specific dates</button><button type="button" data-m="week">Days of the week</button></div>
   <div id="dtSec"><div class="cal" id="cal"></div><p class="help" id="dtn">Tap dates to include them (up to 21).</p></div>
   <div id="wkSec" hidden><div class="wk">${WEEK.map(d=>`<label><input type="checkbox" name="wk" value="${d}" ${['Sat','Sun'].includes(d)?'':'checked'}><span>${d}</span></label>`).join('')}</div><p class="help">For general, recurring availability: no specific dates.</p></div>
   <div class="two">${sel('Earliest time','fromH',hrs.slice(0,24),'9')}${sel('Latest time','toH',hrs.slice(1),'22')}</div>`+audChk({}),
  {submit:'Launch',onSubmit:async fd=>{const fh=+gv(fd,'fromH'),th=+gv(fd,'toH');if(th<=fh)throw{message:'The latest time must be after the earliest.'};
     const cols=mode==='week'?WEEK.filter(d=>fd.getAll('wk').includes(d)):[...picked].sort();
     if(!cols.length)throw{message:mode==='week'?'Pick at least one day.':'Tap at least one date.'};if(cols.length>21)throw{message:'Pick 21 dates or fewer.'};
     const id=uuid();await W('polls',sb.from('polls').insert({id,title:gv(fd,'title'),mode,cols,from_h:fh,to_h:th,by:me,...audVals(fd,{})}).then(audErr));notify('poll',id);location.hash='poll-'+id}});
  const drawCal=()=>{const y=cm.getFullYear(),m=cm.getMonth(),first=(new Date(y,m,1).getDay()+6)%7,n=new Date(y,m+1,0).getDate();
    let g=WEEK.map(d=>`<div class="dw">${d[0]}</div>`).join('')+'<div></div>'.repeat(first);
    for(let d=1;d<=n;d++){const k=ymd(new Date(y,m,d));g+=`<button type="button" class="d ${picked.has(k)?'on':''} ${k<today()?'past':''}" data-d="${k}" aria-pressed="${picked.has(k)}">${d}</button>`}
    $('#cal').innerHTML=`<div class="ch"><button type="button" class="ghost" data-nav="-1" aria-label="Previous month">‹</button><span>${esc(cm.toLocaleDateString([],{month:'long',year:'numeric'}))}</span><button type="button" class="ghost" data-nav="1" aria-label="Next month">›</button></div><div class="cg">${g}</div>`;
    $('#dtn').textContent=picked.size?`${picked.size} date${picked.size===1?'':'s'} picked`:'Tap dates to include them (up to 21).'};
  drawCal();
  $('#shf').addEventListener('click',e=>{const m=e.target.closest('[data-m]'),d=e.target.closest('[data-d]'),nv=e.target.closest('[data-nav]');
    if(m){mode=m.dataset.m;document.querySelectorAll('.mode button').forEach(b=>b.classList.toggle('on',b===m));$('#dtSec').hidden=mode!=='dates';$('#wkSec').hidden=mode!=='week'}
    if(d){const k=d.dataset.d;picked.has(k)?picked.delete(k):picked.add(k);drawCal()}
    if(nv){cm.setMonth(cm.getMonth()+ +nv.dataset.nav);drawCal()}});
}
function hnTerms(){const out=[],y=new Date().getFullYear();for(let k=y;k>=2010;k--)out.push('Fall '+k,'Spring '+k);return out.filter(t=>!(t==='Fall '+y&&new Date().getMonth()<7))}
async function squareAvatar(f){
  const bm=await createImageBitmap(f);const side=Math.min(bm.width,bm.height),n=Math.min(600,side);
  const c=document.createElement('canvas');c.width=c.height=n;c.getContext('2d').drawImage(bm,(bm.width-side)/2,(bm.height-side)/2,side,side,0,0,n,n);
  const b=await new Promise(r=>c.toBlob(r,'image/jpeg',.85));if(!b)throw{message:"That picture couldn't be read. Try a JPEG or PNG."};return b;
}
function meSheet(){
  const p=prof(me),[bm,bd]=(p.birthday||'-').split('-');
  const opt=(l)=>[['',l],];
  sheet('Edit profile',fld('Your name','name',p.name||names[me]||'','text','required maxlength="60" placeholder="What the group calls you"')+`<p class="help" style="margin:4px 0 10px">Go by something different? Change it here (e.g. Leon → Leo).</p><div class="avedit">${avatar(me,'lg')}<button type="button" class="ghost" id="avbtn">Choose profile picture</button><input type="file" name="avatar" accept="image/*" hidden></div>`+
   `<div class="nickrow">${fld('Fuck fuck name','nickname',p.nickname,'text','maxlength="40" placeholder="Shows in a bubble under your name"')}${fld('Emoji','nick_emoji',p.nick_emoji,'text','maxlength="16" placeholder="🦆" inputmode="text" autocomplete="off"')}</div>
   <div class="epick" id="epick"><input class="esearch" id="esearch" type="search" placeholder="Search emoji (scooter, frog, crown…)" aria-label="Search emoji"><div class="ecats" id="ecats"></div><div class="egrid" id="egrid"><p class="help">Loading emoji…</p></div></div>`+
   `<div class="two">${fld('Hometown','hometown',p.hometown,'text','placeholder="Nashville, TN"')}${sel('Grade','grade',[['','Choose…'],...['First-year','Sophomore','Junior','Senior','Grad student'].map(g=>[g,g])],p.grade||'')}</div>`+
   `<div class="two">${sel('In HN since','hn_since',[['','Choose…'],...hnTerms().map(t=>[t,t])],p.hn_since||'')}<div></div></div>`+
   `<div class="two">${sel('Birthday month','bm',[['','Month'],...MONTHS.map((m,i)=>[String(i+1).padStart(2,'0'),m])],bm||'')}${sel('Birthday day','bd',[['','Day'],...Array.from({length:31},(_,i)=>[String(i+1).padStart(2,'0'),String(i+1)])],bd||'')}</div>`+
   `<label class="f">Favorite HN song<input name="fav_song" value="${esc(p.fav_song||'')}" list="hnsongs" placeholder="Pick from our songs or type one"></label><datalist id="hnsongs">${[...S.songs].sort((a,b)=>String(a.title).localeCompare(String(b.title))).map(x=>`<option value="${esc(x.title)}">`).join('')}</datalist>`+fld('Favorite Broadway musical','fav_musical',p.fav_musical)+
   fld('Instagram handle','insta',p.insta?'@'+p.insta:'','text','placeholder="@yourhandle" autocapitalize="off"')+area('Fun fact','fun_fact',p.fun_fact,'style="min-height:70px"')+
   fld('Role in the group','role',p.role,'text','placeholder="Optional, e.g. social chair"')+fld('Phone','phone',p.phone,'tel')+`<p class="help">Everything here is visible to the group.</p>`,
  {onSubmit:async fd=>{
    const ig=gv(fd,'insta').replace(/^https?:\/\/(www\.)?instagram\.com\//i,'').replace(/^@/,'').replace(/\/.*$/,'');
    if(ig&&!instaOk(ig))throw{message:'That Instagram handle has characters Instagram doesn\'t allow.'};
    const m=gv(fd,'bm'),d=gv(fd,'bd');if(!!m!==!!d)throw{message:'Pick both a birthday month and day, or neither.'};
    const em=firstEmoji(gv(fd,'nick_emoji'));if(gv(fd,'nick_emoji')&&!em)throw{message:'The emoji box needs an emoji, not letters.'};
    const row={nick_emoji:em,nickname:gv(fd,'nickname'),hometown:gv(fd,'hometown'),grade:gv(fd,'grade'),hn_since:gv(fd,'hn_since'),name:gv(fd,'name'),birthday:m?`${m}-${d}`:'',fav_song:gv(fd,'fav_song'),fav_musical:gv(fd,'fav_musical'),insta:ig,fun_fact:gv(fd,'fun_fact'),role:gv(fd,'role'),phone:gv(fd,'phone')};
    const f=fd.get('avatar');
    if(f&&f.size){$('#shok').textContent='Uploading picture…';const b=await squareAvatar(f);const path=`${me}/avatar-${uuid()}.jpg`;
      await run(sb.storage.from('photos').upload(path,b,{contentType:'image/jpeg'}));row.avatar=path;if(p.avatar)sb.storage.from('photos').remove([p.avatar])}
    const {error}=await sb.from('profiles').update(row).eq('id',me);
    if(error)throw /column/i.test(error.message)?{message:'Profiles need a quick database update first. Ask Cameron to run profile-update.sql.'}:error;
    await load('profiles');
  }});
  emojiPicker(u=>{$('#shf [name=nick_emoji]').value=u;shDirty=true});
  const avIn=$('#shf [name=avatar]');
  $('#avbtn').onclick=()=>{const g=document.createElement('div');g.className='guide';g.innerHTML=`<div class="gbox" role="dialog" aria-modal="true" aria-labelledby="gt"><h3 id="gt">Picture guidelines</h3><p>This should <b>not</b> be a “good” picture of you. Make it fun, weird, and flirty — that’s what HN is all about!</p><div class="row" style="justify-content:flex-end"><button type="button" class="ghost" data-g="no">Cancel</button><button type="button" class="btn" data-g="ok">Got it, pick a photo</button></div></div>`;
    $('#shf').appendChild(g);g.querySelector('[data-g=ok]').focus();
    g.onclick=e=>{const b=e.target.closest('[data-g]');if(!b&&e.target!==g)return;g.remove();if(b?.dataset.g==='ok')avIn.click()}};
  $('#shf [name=avatar]').onchange=async e=>{const f=e.target.files[0];if(!f)return;const u=URL.createObjectURL(f);const a=$('#shf .avedit .av');a.outerHTML=`<img class="av lg" src="${u}" alt="">`};
}
const TITLES=['President','Vice President','Music Director','Treasurer','PR Chair','Choreographer'];
function membersSheet(){
  if(!lead){toast('Only the President or Vice President can manage members.');return}
  const pr=R.profiles||[],al=[...(R.allowed||[])].map(a=>{const p=pr.find(x=>x.email===a.email);return {...a,name:p?.name||a.name,joined:!!p}}).sort((a,b)=>a.name.localeCompare(b.name));
  const canRm=a=>a.email!==myEmail&&(isPrez||(!a.title&&!a.is_officer));
  const canSt=a=>a.title!=='President'&&a.email!==myEmail&&(isPrez||(!a.title&&!a.is_officer));
  const ord={active:0,abroad:1,inactive:2,alumni:3};al.sort((a,b)=>(ord[a.status||'active']-ord[b.status||'active'])||a.name.localeCompare(b.name));
  sheet('Members',`<p class="help" style="margin-top:0">Only these ${al.length} Vanderbilt emails can sign in to HNub. Add new members after auditions, and remove people who have left or graduated. Removing someone signs them out of HNub and stops their notifications.${isPrez?'':' Only the President can change or remove board members.'}</p>
   <details class="sthelp"><summary class="small">What do Abroad, Inactive and Alumni do?</summary><ul class="small mut"><li><b>Abroad</b>: can still open HNub, but get no notifications or to-dos, except forms, polls, elections, announcements and events where you tick “Also include Abroad members.” Left out of attendance and the Fun Wheel.</li><li><b>Inactive</b>: can still open HNub, but never get notifications or to-dos, and aren't counted on anything.</li><li><b>Alumni</b>: see the alumni version of HNub: shows and socials, the repertoire, photos, people, the Family Tree, and announcements you tick “Also show to alumni.” They're only notified when you tick that box. They lose any board title.</li></ul></details>
   <div class="nfsum small mut" id="nfsum"></div>
   <div class="mlist">${al.map(a=>`<div class="mrow"><div style="flex:1;min-width:0"><b>${esc(a.name)}</b>${a.title?` <span class="small" style="color:var(--cy)">${esc(a.title)}</span>`:''}<div class="small mut" style="overflow-wrap:anywhere">${esc(a.email)}${a.joined?'':' · <span style="color:var(--warn)">hasn\'t signed up yet</span>'}</div>${a.joined&&a.status!=='alumni'?`<span class="nf" data-nf="${esc(a.email)}"></span>`:''}</div><div class="mact">${canSt(a)?`<select data-status="${esc(a.email)}" aria-label="Status for ${esc(a.name)}">${Object.entries(MSTATUS).map(([k,l])=>`<option value="${k}" ${(a.status||'active')===k?'selected':''}>${l}</option>`).join('')}</select>`:stTag(a.status)}${canRm(a)?`<button type="button" class="ghost small danger" data-act="rmMember" data-email="${esc(a.email)}">Remove</button>`:''}</div></div>`).join('')}</div>
   ${isPrez?'<a class="ghost small" href="#alumni-preview" style="margin-top:12px;display:inline-flex">Preview what alumni see</a>':''}
   <h4 style="margin:20px 0 0">Add a member</h4>`+fld('Full name','name','','text','placeholder="First Last" autocomplete="off"')+fld('Vanderbilt email','email','','email','placeholder="first.last@vanderbilt.edu" autocomplete="off" autocapitalize="off"')+`<p class="help">They'll be a Member. ${isPrez?'Give them a title in Officers &amp; leadership.':'The President can give them a title.'} Then send them the HNub link so they can create a password.</p>`,
  {submit:'Add member',onSubmit:async fd=>{
    const name=gv(fd,'name'),email=gv(fd,'email').toLowerCase();
    if(!name||!email)throw{message:'Enter their name and email.'};
    if(!/^[^@\s]+@vanderbilt\.edu$/.test(email))throw{message:'Use their @vanderbilt.edu email.'};
    if(al.some(a=>a.email===email))throw{message:'That email is already on the list.'};
    try{await W('allowed',sb.from('allowed').insert({email,name:titleCase(name),is_officer:false,title:null}))}
    catch(err){throw /row-level|permission|policy/i.test(err.message||'')?{message:'Adding members needs a quick database update first: run members-rooms-reminders.sql in Supabase.'}:err}
    toast(`${titleCase(name)} can now sign up for HNub.`);setTimeout(membersSheet,60)}});
  fillNotif(al);
  $('#shf').addEventListener('change',async e=>{const el=e.target.closest('[data-status]');if(!el)return;e.stopPropagation();
    const email=el.dataset.status,st=el.value,who=al.find(a=>a.email===email);el.disabled=true;
    try{const {error}=await sb.rpc('set_member_status',{target:email,new_status:st});
      if(error)throw /set_member_status|function/i.test(error.message)&&!/President|Vice/.test(error.message)?{message:'Member status needs a quick database update first: run members-status.sql in Supabase.'}:error;
      await Promise.all([load('allowed'),load('profiles')]);toast(`${who?.name||'Member'} is now ${MSTATUS[st]}.`);shDirty=false;membersSheet()}
    catch(err){toast(errMsg(err));el.value=who?.status||'active';el.disabled=false}},true);
}
async function fillNotif(al){
  const box=$('#nfsum');if(!box)return;box.textContent='Checking who has notifications on…';
  const {data,error}=await sb.rpc('notif_status');
  if(!$('#nfsum'))return;
  if(error){box.textContent=/notif_status|function/i.test(error.message)?'To see who has notifications on, run notif-status.sql in Supabase.':'Couldn\'t check notifications right now.';return}
  const on=new Map((data||[]).map(r=>[r.user_id,r]));const pr=R.profiles||[];
  let n=0,tot=0;
  for(const a of al){const el=document.querySelector(`[data-nf="${CSS.escape(a.email)}"]`);if(!el)continue;tot++;
    const p=pr.find(x=>x.email===a.email),r=p&&on.get(p.id);if(r)n++;
    el.className='nf '+(r?'on':'off');el.textContent=r?`🔔 Notifications on${r.devices>1?` · ${r.devices} devices`:''}`:'🔕 Notifications off'}
  box.innerHTML=`<b style="color:var(--ink)">${n} of ${tot}</b> signed-up members have notifications on.${n<tot?' Remind the rest to turn them on in their Profile.':''}`;
}
async function rmMember(b){
  const email=b.dataset.email;
  if(b.dataset.armed!=='1'){b.dataset.armed='1';b.textContent='Tap again to remove';setTimeout(()=>{if(b.isConnected){b.dataset.armed='';b.textContent='Remove'}},4000);return}
  b.disabled=true;b.textContent='Removing…';
  try{await run(sb.from('allowed').delete().eq('email',email));await Promise.all([load('allowed'),load('profiles')]);
    const ok=!(R.allowed||[]).some(a=>a.email===email);
    if(!ok)throw{message:'Removing members needs a quick database update first: run members-rooms-reminders.sql in Supabase.'};
    toast('Removed.');shDirty=false;membersSheet()}
  catch(err){toast(errMsg(err));b.disabled=false;b.textContent='Remove';b.dataset.armed=''}
}
function setSheet(){
  if(!isPrez){toast('Only the President can change officers.');return}
  const pnm=em=>((R.profiles||[]).find(p=>p.email===em)||{}).name;const al=[...(R.allowed||[])].filter(a=>a.status!=='alumni').map(a=>({...a,name:pnm(a.email)||a.name})).sort((a,b)=>a.name.localeCompare(b.name));
  sheet('Officers & leadership',`<p class="help" style="margin-top:0">Anyone with a title other than Member is on the board: they can post events, songs and announcements, see attendance, form responses and conflict requests, and edit the Family Tree. The President and VP also edit or delete announcements and answers, take attendance, and launch forms and Find A Time polls. The President, VP and Music Director answer questions and approve or deny conflicts. Only the President changes this list and runs elections.</p>`+
   `<div style="overflow-x:auto"><table><thead><tr><th>Member</th><th>Title</th></tr></thead><tbody>${al.map((a,i)=>`<tr><td style="overflow-wrap:anywhere">${esc(a.name)}<div class="small mut">${esc(a.email)}</div></td><td><select name="t${i}" aria-label="Title for ${esc(a.name)}" style="padding:8px;border-radius:8px;background:var(--bg);border:1px solid var(--line);min-width:128px;max-width:100%">${[['','Member'],...TITLES.map(t=>[t,t])].map(([k,l])=>`<option value="${esc(k)}" ${(a.title||'')===k?'selected':''}>${esc(l)}</option>`).join('')}</select></td></tr>`).join('')}</tbody></table></div>`,
  {wide:true,onSubmit:async fd=>{
    const next=al.map((a,i)=>({a,t:gv(fd,'t'+i)||null}));
    const n=t=>next.filter(x=>x.t===t).length;
    if(n('President')!==1)throw{message:'Pick exactly one President.'};
    if(n('Vice President')>1)throw{message:'Pick only one Vice President.'};
    const ch=next.filter(x=>x.t!==(x.a.title||null)||!!x.t!==!!x.a.is_officer);
    ch.sort((x,y)=>(x.a.email===myEmail)-(y.a.email===myEmail)); // change your own title last, so you keep permission until the end
    for(const x of ch)await run(sb.from('allowed').update({is_officer:!!x.t,title:x.t}).eq('email',x.a.email));
    await load('allowed')}});
}
function whoSheet(ev){
  const by={yes:[],maybe:[],no:[]};for(const r of S.rsvps){const v=(r.e||{})[ev.id];if(v)by[v].push(r.id)}
  sheet(ev.title,[['yes','Going'],['maybe','Maybe'],['no',"Can't make it"]].map(([k,l])=>`<h3 style="margin:14px 0 4px">${l} (${by[k].length})</h3><p style="margin:0" class="mut">${esc(by[k].map(id=>nm(id)).sort().join(', ')||'Nobody yet')}</p>`).join(''));
}
function attSheet(ev){
  const ms=[...S.active].sort(byName);
  const cur=uid=>(docOf('att',uid).e||{})[ev.id];
  sheet(`Attendance: ${ev.title}`,`<p class="small mut" style="margin-top:0">${esc(fmtDay(ev.date))} · taps save instantly.</p>`+(ms.length?ms.map(m=>`<div class="attrow"><b>${esc(nm(m.id))} ${nick(m.id)}${(()=>{const c=S.conf.find(c=>c.user_id===m.id&&c.event_id===ev.id&&c.status==='approved');return c?` <span class="st st-approved">${esc(KIND[c.kind])}</span>`:''})()}</b><span class="seg">${ATT.map(([k,l])=>`<button type="button" data-act="mark" data-id="${esc(ev.id)}" data-u="${esc(m.id)}" data-v="${k}" class="${cur(m.id)===k?'on':''}">${l}</button>`).join(' ')}</span></div>`).join(''):empty('Nobody is on the roster yet.')),
  {extra:ms.length?`<button type="button" class="ghost" id="allp">Mark the rest present</button><span class="small mut">(approved absences become Excused)</span>`:''});
  const b=$('#allp');if(b)b.onclick=async()=>{b.disabled=true;const exc=id=>S.conf.some(c=>c.user_id===id&&c.event_id===ev.id&&c.status==='approved'&&c.kind==='absent');const rows=ms.filter(m=>!cur(m.id)).map(m=>({event_id:ev.id,user_id:m.id,status:exc(m.id)?'x':'p'}));
    try{if(rows.length)await W('attendance',sb.from('attendance').upsert(rows));rows.forEach(r=>document.querySelector(`[data-act=mark][data-u="${CSS.escape(r.user_id)}"][data-v=${r.status}]`)?.classList.add('on'));b.textContent='Done ✓'}catch(e){$('#sherr').textContent=errMsg(e)}};
}
function nodeSheet(n={}){
  const desc=id=>{const out=new Set([id]);let grew=true;while(grew){grew=false;for(const x of S.tree)if((out.has(x.big)||out.has(x.big2))&&!out.has(x.id)){out.add(x.id);grew=true}}return out};
  const bad=n.id?desc(n.id):new Set();
  const people=S.tree.filter(x=>!bad.has(x.id)).sort((a,b)=>String(a.name).localeCompare(String(b.name))).map(x=>[x.id,x.name+(x.cls?' · '+x.cls:'')]);
  sheet(n.id?`Edit ${n.name}`:'Add to the family tree',fld('Name','name',n.name,'text','required')+fld('Class / year joined','cls',n.cls,'text','placeholder="Fall 2024"')+
   sel('Their big','big',[['','No big (start of a line)'],...people],n.big||'')+sel('Second big (if they have co-bigs)','big2',[['','None'],...people],n.big2||'')+`<p class="help">Two bigs who share a little? Pick one as “Their big” and the other as “Second big.”</p>`,
  {onSubmit:async fd=>{const big=nul(gv(fd,'big')),big2=nul(gv(fd,'big2'));
     if(big2&&!big)throw{message:'Pick “Their big” first, then the second big.'};if(big2&&big2===big)throw{message:'The two bigs need to be different people.'};
     await W('tree',sb.from('tree').upsert({id:n.id||uuid(),name:gv(fd,'name'),cls:gv(fd,'cls'),big,big2}))},
   onDelete:n.id?async()=>{await run(sb.from('tree').update({big:n.big||null}).eq('big',n.id));await run(sb.from('tree').update({big2:null}).eq('big2',n.id));await W('tree',sb.from('tree').delete().eq('id',n.id))}:null});
}
function askSheet(){sheet('Ask a question',area('Your question','q','','required')+`<p class="help">An officer will answer it here in Questions?.</p>`,{submit:'Ask',onSubmit:fd=>W('questions',sb.from('questions').insert({q:gv(fd,'q'),by:me}))})}
function faqSheet(f={},fromAsk){
  sheet(fromAsk?'Answer question':f.id?'Edit answer':'Add answer',area('Question','q',f.q,'required style="min-height:60px"')+area('Answer','a',fromAsk?'':f.a,'required'),
  {onSubmit:async fd=>{await W('faq',sb.from('faq').upsert({id:fromAsk||!f.id?uuid():f.id,q:gv(fd,'q'),a:gv(fd,'a')}));if(fromAsk)await W('questions',sb.from('questions').delete().eq('id',f.id))},
   onDelete:f.id&&(fromAsk?core:lead)?()=>fromAsk?W('questions',sb.from('questions').delete().eq('id',f.id)):W('faq',sb.from('faq').delete().eq('id',f.id)):null});
}

/* ---------- interactions ---------- */
document.addEventListener('click',async e=>{
  const au=e.target.closest('[data-auth]');if(au){authMode=au.dataset.auth;return render()}
  const b=e.target.closest('[data-act]');
  if(!b){if(e.target===$('#sh'))askClose();return}
  const a=b.dataset.act,id=b.dataset.id,find=k=>S[k].find(x=>x.id===id);
  if(a==='close')return askClose();
  if(a==='getAppX'){try{localStorage.setItem('hnub-getapp-x','1')}catch(_){}return render()}
  if(a==='installApp'){if(installEvt){installEvt.prompt();installEvt.userChoice.finally(()=>{installEvt=null;sched()})}return}
  if(a==='signout'){closeSheet();await sb.auth.signOut();return}
  if(!me)return;
  if(a==='rsvp'){const v=b.dataset.v,cur=myRsvp(id);b.parentElement.querySelectorAll('[data-v]').forEach(x=>x.classList.toggle('on',x===b&&cur!==v));
    try{await W('rsvps',cur===v?sb.from('rsvps').delete().match({event_id:id,user_id:me}):sb.from('rsvps').upsert({event_id:id,user_id:me,status:v}))}catch(err){toast(errMsg(err))}return}
  if(a==='mark'){const u=b.dataset.u,v=b.dataset.v,cur=(docOf('att',u).e||{})[id];b.parentElement.querySelectorAll('button').forEach(x=>x.classList.toggle('on',x===b&&cur!==v));
    try{await W('attendance',cur===v?sb.from('attendance').delete().match({event_id:id,user_id:u}):sb.from('attendance').upsert({event_id:id,user_id:u,status:v}))}catch(err){$('#sherr').textContent=errMsg(err)}return}
  if(a==='dropCand'){if(!isPrez)return;try{await W('candidates',sb.from('candidates').delete().match({election_id:id,user_id:b.dataset.u}))}catch(err){toast(errMsg(err))}return}
  if(a==='who')return whoSheet(find('events'));
  if(a==='moreUp'){showAllUp=!showAllUp;return render()}
  if(a==='songf'){songF=b.dataset.v;return render()}
  if(a==='photo')return photoSheet(find('photos'));
  if(a==='play')return playTrack(id,b.dataset.p);
  if(a==='addConf')return confSheet();
  if(a==='confetti')return confetti(160);
  if(a==='evView'){evView=b.dataset.v;try{localStorage.setItem('hnub-evview',evView)}catch(_){}return render()}
  if(a==='calNav'){calMonth=new Date(calMonth.getFullYear(),calMonth.getMonth()+ +b.dataset.v,1);return render()}
  if(a==='calDay'){calDay=calDay===b.dataset.v?null:b.dataset.v;return render()}
  if(a==='iccaPick')return iccaPick();
  if(a==='iccaMove'){const d=iccaData(),set=d.set.filter(x=>S.songs.some(s=>s.id===x.song_id)),i=+b.dataset.i,j=i+ +b.dataset.v;if(j<0||j>=set.length)return;[set[i],set[j]]=[set[j],set[i]];try{await saveIcca({set:set.map(x=>({song_id:x.song_id}))})}catch(err){toast(errMsg(err))}return}
  if(a==='spin')return spinWheel();
  if(a==='members')return membersSheet();
  if(a==='pStart')return pStart(b);
  if(a==='pStop')return pStop(b);
  if(a==='pAnswer')return pAnswer(b.dataset.v==='1');
  if(a==='pAdd')return pAddSheet();
  if(a==='pSettings')return lead&&pSettingsSheet();
  if(a==='pRange'){pRange=b.dataset.v;try{localStorage.setItem('hnub-prange',pRange)}catch(e){}return render()}
  if(a==='pDel'){if(b.dataset.armed!=='1'){b.dataset.armed='1';b.textContent='Tap again to delete';return}const {error}=await sb.rpc('practice_delete',{pid:id});if(error){toast(pErr(error));return}await load('practice');toast('Deleted.');return}
  if(a==='nagPreview'){b.disabled=true;try{const {data,error}=await sb.functions.invoke('notify',{body:{kind:'nag_preview'}});if(error)throw error;
    toast(data?.sent?'Sent! Check your phone.':data?.error?'Deploy the newest notify function first.':'Turn on notifications in your Profile first.')}catch(e){toast('Deploy the newest notify function first.')}b.disabled=false;return}
  if(a==='funTaskDone'){const f=funToday();if(!f)return;b.disabled=true;const {error}=await sb.rpc('fun_mark_done',{d:f.day});
    if(error){b.disabled=false;toast(/fun_mark_done|function/i.test(error.message)?'Marking tasks done needs a quick database update first: run fun-nag.sql in Supabase.':errMsg(error));return}
    await load('fun_days');toast(f.user_id===me?'Done! The nagging stops now.':'Marked as done.');return}
  if(a==='mixOpen'){const s=S.songs.find(x=>x.id===id);if(s)mixOpen(s,b);return}
  if(a==='addLetter')return letterSheet();
  if(a==='editLetter')return letterSheet((R.letters||[]).find(l=>l.id===id));
  if(a==='allLetters')return allLettersSheet();
  if(a==='delLetter'){if(b.dataset.armed!=='1'){b.dataset.armed='1';b.textContent='Tap again to delete';return}try{await W('letters',sb.from('letters').delete().eq('id',id));toast('Letter deleted.');if(!$('#sh').hidden)allLettersSheet()}catch(err){toast(errMsg(err))}return}
  if(a==='exitPreview'){previewAlum=false;derive();location.hash='people';render();return}
  if(a==='rmMember')return rmMember(b);
  if(a==='setRoom'){if(!admin)return;return roomSheet(find('events'))}
  if(a==='funDone'){markFunSeen();document.body.classList.remove('gated');location.hash='home';return}
  if(a==='pushOn')return pushOn(b);
  if(a==='pushOff')return pushOff(b);
  if(a==='pushTest'){notify('test');toast('Test sent. It should arrive in a few seconds.');return}
  if(a==='signup'){const on=!!((myDoc('cands').r||{})[id]);b.disabled=true;
    try{await W('candidates',on?sb.from('candidates').delete().match({election_id:id,user_id:me}):sb.from('candidates').upsert({election_id:id,user_id:me,link:'',statement:'',at:new Date().toISOString()}))}catch(err){toast(errMsg(err))}finally{b.disabled=false}return}
  if(a==='confOk')return decideConf(id,'approved');
  if(a==='confNo')return decideConf(id,'denied');
  if(a==='confReset')return decideConf(id,'pending');
  if(a==='confSeen'){if(!isPrez)return;try{await W('conflicts',sb.from('conflicts').update({prez_seen:true}).eq('id',id))}catch(err){toast(errMsg(err))}return}
  if(a==='confDel'){try{await W('conflicts',sb.from('conflicts').delete().eq('id',id))}catch(err){toast(errMsg(err))}return}
  if(a==='viewSheet')return viewSheet(find('songs'));
  if(a==='upload')return $('#pf').click();
  if(['addForm','editForm','addPoll','editPoll'].includes(a)&&!canLead()){toast('Only the President or Vice President can do that.');return}
  ({addEvent:()=>evSheet(),editEvent:()=>evSheet(find('events')),addSong:()=>songSheet(),editSong:()=>songSheet(find('songs')),addAnn:()=>annSheet(),editAnn:()=>lead?annSheet(find('ann')):null,
    addForm:()=>formSheet(),editForm:()=>formSheet(find('forms')),fill:()=>fillSheet(find('forms')),resp:()=>respSheet(find('forms')),
    addElection:()=>elSheet(),editElection:()=>elSheet(find('elections')),run:()=>runSheet(find('elections')),takeAtt:()=>lead?attSheet(find('events')):toast('Only the President and VP take attendance.'),
    addPoll:()=>pollSheet(),editPoll:()=>pollSheet(find('polls')),editMe:()=>meSheet(),settings:()=>setSheet(),
    addNode:()=>admin&&nodeSheet(),jumpNode:()=>{const el=document.getElementById('tn-'+id);if(el){el.scrollIntoView({behavior:'smooth',block:'center',inline:'center'});el.classList.remove('flash');void el.offsetWidth;el.classList.add('flash')}},editNode:()=>admin?nodeSheet(find('tree')):null,treeTap:()=>{const n=find('tree');if(!n)return;if(admin)return nodeSheet(n);const k=t=>String(t||'').toLowerCase().replace(/[^a-z]/g,''),p=(R.profiles||[]).find(p=>k(p.name||names[p.id])===k(n.name));if(p)location.hash='profile-'+p.id;else toast(`${n.name}${n.cls?' · '+n.cls:''}`)},
    treeView:()=>{treeView=b.dataset.v;try{localStorage.setItem('hnub-treeview',treeView)}catch(e){};render()},
    tzoom:()=>{const cv=$('#tcanvas'),fam=$('#fam');if(!cv)return;const v=+b.dataset.v,cur=treeZoom??Math.min(1,(fam.clientWidth-2)/+cv.dataset.w);treeZoom=v===0?null:Math.max(.3,Math.min(1.6,cur*(v>0?1.25:.8)));layoutTree()},ask:()=>askSheet(),addFaq:()=>core&&faqSheet(),editFaq:()=>lead&&faqSheet(find('faq')),answer:()=>core&&faqSheet(find('ask'),true)})[a]?.();
});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!$('#sh').hidden)askClose();if((e.key==='Enter'||e.key===' ')&&e.target.classList?.contains('dz')){e.preventDefault();$('#pf').click()}});
document.addEventListener('input',e=>{if(e.target.id==='songq'){songQ=e.target.value;drawSongs()}if(e.target.id==='faqq'){faqQ=e.target.value;drawFaq()}});

let paint=null;
document.addEventListener('pointerdown',e=>{
  const g=e.target.closest('#group .c');if(g){selCell=+g.dataset.i;return render()}
  const c=e.target.closest('#mine .c');if(!c||!me)return;const p=S.polls.find(x=>x.id===curPoll);if(!p||p.closed)return;
  e.preventDefault();painting=true;const set=new Set(myAvail(p.id)),i=+c.dataset.i;paint={pid:p.id,add:!set.has(i),set};apply(c);
});
function apply(c){const i=+c.dataset.i;paint.add?paint.set.add(i):paint.set.delete(i);c.classList.toggle('on',paint.add)}
document.addEventListener('pointermove',e=>{const tip=$('#gtip');
  if(!paint&&e.pointerType==='mouse'){const g=e.target.closest?.('#group .c');const p=g&&S.polls.find(x=>x.id===curPoll);
    if(p){const i=+g.dataset.i;if(tip.dataset.i!==String(i)){tip.innerHTML=whoHTML(p,i);tip.dataset.i=i}tip.hidden=false;
      const r=tip.getBoundingClientRect(),x=Math.min(e.clientX+16,innerWidth-r.width-8),y=e.clientY+18+r.height>innerHeight?e.clientY-r.height-12:e.clientY+18;tip.style.left=x+'px';tip.style.top=Math.max(8,y)+'px'}
    else if(!tip.hidden){tip.hidden=true;tip.dataset.i=''}}
  if(!paint)return;const c=document.elementFromPoint(e.clientX,e.clientY)?.closest('#mine .c');if(c)apply(c)});
const endPaint=async()=>{if(!paint)return;const {pid,set}=paint;paint=null;painting=false;
  try{await W('availability',sb.from('availability').upsert({poll_id:pid,user_id:me,slots:[...set].sort((a,b)=>a-b)}))}catch(err){toast(errMsg(err))}sched()};
document.addEventListener('pointerup',endPaint);document.addEventListener('pointercancel',endPaint);

/* ---------- boot ---------- */
let chan=null,started=false;
async function start(){
  if(started)return;started=true;refreshPush();
  render();
  await Promise.all(TABLES.map(load));
  const pend={};
  chan=sb.channel('hnub');
  TABLES.forEach(t=>chan.on('postgres_changes',{event:'*',schema:'public',table:t},()=>{clearTimeout(pend[t]);pend[t]=setTimeout(()=>load(t),300)}));
  chan.subscribe();
  document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'&&me)TABLES.forEach(load)});
}
function stop(){started=false;if(chan){sb.removeChannel(chan);chan=null}for(const k in R)delete R[k];derive();}
if(!sb)render();
else{
  sb.auth.onAuthStateChange((ev,session)=>{
    if(ev==='PASSWORD_RECOVERY'){recovering=true;me=session?.user?.id||null;return render()}
    const u=session?.user;
    if(u&&u.id!==me){me=u.id;myEmail=String(u.email||'').toLowerCase();if(!recovering)setTimeout(start,0)}
    else if(!u&&me){me=null;myEmail='';stop()}
    render();
  });
}
}
