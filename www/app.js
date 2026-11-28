/* ManaSystems v2 – Cefia Sécurité. Application web + Android (Capacitor), données Supabase. */
'use strict';
(()=>{
/* ================= outils ================= */
const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)];
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const uuid=()=>crypto.randomUUID?crypto.randomUUID():'10000000-1000-4000-8000-100000000000'.replace(/[018]/g,c=>(c^crypto.getRandomValues(new Uint8Array(1))[0]&15>>c/4).toString(16));
const pad=n=>String(n).padStart(2,'0');
const ymd=d=>{d=new Date(d);return `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`};
const addD=(d,n)=>{const x=new Date(d);x.setDate(x.getDate()+n);return x};
const dayStart=d=>{const x=new Date(d);x.setHours(0,0,0,0);return x};
const fD=t=>t?new Date(t).toLocaleDateString('fr-FR',{weekday:'long',day:'numeric',month:'long',year:'numeric'}):'–';
const fDs=t=>t?new Date(t).toLocaleDateString('fr-FR',{weekday:'short',day:'2-digit',month:'short',year:'numeric'}):'–';
const fT=t=>t?new Date(t).toLocaleTimeString('fr-FR',{hour:'2-digit',minute:'2-digit'}):'–';
const fDT=t=>t?new Date(t).toLocaleString('fr-FR',{day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit'}):'–';
const fDTs=t=>t?new Date(t).toLocaleString('fr-FR',{day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit',second:'2-digit'}):'–';
const fLong=t=>t?new Date(t).toLocaleString('fr-FR',{weekday:'short',day:'2-digit',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit'}):'–';
const localInput=t=>{const d=new Date(t);return `${ymd(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}`};
const eur=n=>(+n||0).toLocaleString('fr-FR',{style:'currency',currency:'EUR'});
const mins=(a,b)=>a&&b?Math.round((new Date(b)-new Date(a))/6e4):null;
const fMin=m=>m==null?'–':m<60?`${m} min`:`${Math.floor(m/60)} h ${pad(m%60)}`;
const norm=s=>String(s??'').normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase();
const isNative=!!(window.Capacitor&&window.Capacitor.isNativePlatform&&window.Capacitor.isNativePlatform());
const plug=n=>window.Capacitor&&window.Capacitor.Plugins&&window.Capacitor.Plugins[n];
const distM=(a,b)=>{if(!a||!b||a.lat==null||b.lat==null||a.lat===''||b.lat==='')return null;const R=6371e3,r=x=>x*Math.PI/180,dl=r(b.lat-a.lat),dg=r(b.lng-a.lng),h=Math.sin(dl/2)**2+Math.cos(r(a.lat))*Math.cos(r(b.lat))*Math.sin(dg/2)**2;return Math.round(2*R*Math.asin(Math.sqrt(h)))};
const fDist=m=>m==null?'':m<1000?`${m} m`:`${(m/1000).toFixed(1).replace('.',',')} km`;
const lines=s=>String(s||'').split(/\r?\n/).map(x=>x.trim()).filter(Boolean);
const nl2br=s=>esc(s).replace(/\n/g,'<br>');
const debounce=(f,ms)=>{let t;return(...a)=>{clearTimeout(t);t=setTimeout(()=>f(...a),ms)}};

/* ================= configuration et état ================= */
const CFG=window.CONFIG||{};
const configured=CFG.SUPABASE_URL&&!/VOTRE-PROJET/.test(CFG.SUPABASE_URL);
const sb=configured&&window.supabase?window.supabase.createClient(CFG.SUPABASE_URL,CFG.SUPABASE_ANON_KEY,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:false}}):null;
const S={settings:{},profiles:[],partners:[],groups:[],sites:[],access:[],systems:[],courses:[],models:[],missions:[],logs:[],alerts:[]};
const T={};          // état des tableaux (tri, page, sélection)
const F={};          // filtres des écrans
let ME=null,uid=null,ROLE='en_attente',channel=null,loaded=false;
const ROLEL={admin:'Administrateur',exploitant:'Exploitant (PC)',agent:'Agent de sécurité',technicien:'Technicien',en_attente:'En attente de validation'};
const isStaff=()=>ROLE==='admin'||ROLE==='exploitant',isAdmin=()=>ROLE==='admin',isField=()=>ROLE==='agent'||ROLE==='technicien';
const by=(arr,id)=>(id&&arr.find(x=>x.id===id))||{};
const site=id=>by(S.sites,id),prof=id=>by(S.profiles,id),partner=id=>by(S.partners,id),group=id=>by(S.groups,id),model=id=>by(S.models,id),sys=id=>by(S.systems,id),mission=id=>by(S.missions,id);
const pname=id=>{const p=prof(id);return p.fullName||p.email||''};
const fieldUsers=()=>S.profiles.filter(p=>['agent','technicien','admin','exploitant'].includes(p.role)&&p.active!==false);
const agentsOnly=()=>S.profiles.filter(p=>(p.role==='agent'||p.role==='technicien')&&p.active!==false);
const PALETTE=['#22428b','#f06d27','#2e9e5b','#8e44ad','#c0392b','#16a085','#d35400','#2c3e50','#e84393','#0984e3','#6c5ce7','#b7950b'];
const ucolor=id=>{const p=prof(id);if(p.color)return p.color;let h=0;for(const c of String(id||''))h=(h*31+c.charCodeAt(0))>>>0;return PALETTE[h%PALETTE.length]};
const initials=n=>String(n||'?').split(/\s+/).filter(Boolean).slice(0,2).map(x=>x[0].toUpperCase()).join('');
const tele=s=>String(s&&s.teletrans||'').split(',').map(x=>x.trim()).filter(Boolean);

/* ================= conversion base <-> application ================= */
const snake=k=>k.replace(/[A-Z]/g,c=>'_'+c.toLowerCase());
const camel=k=>k.replace(/_([a-z])/g,(_,c)=>c.toUpperCase());
function toDB(o){const r={};for(const[k,v]of Object.entries(o)){if(v===undefined||k==='num'&&!v)continue;r[snake(k)]=v===''?null:v}return r}
function fromDB(r){const o={};for(const[k,v]of Object.entries(r))o[camel(k)]=v;return o}
const TABLES={settings:'settings',profiles:'profiles',partners:'partners',groups:'site_groups',sites:'sites',access:'access_means',systems:'systems',courses:'round_courses',models:'report_models',missions:'missions',logs:'logs',alerts:'alerts'};

/* ================= écriture (avec file d'attente hors-ligne) ================= */
const OBX='ms2-outbox',CACHE='ms2-cache';
let outbox=[];try{outbox=JSON.parse(localStorage.getItem(OBX))||[]}catch(e){}
const saveOb=()=>{try{localStorage.setItem(OBX,JSON.stringify(outbox))}catch(e){}};
const netErr=e=>!navigator.onLine||/fetch|network|Failed|timeout|Load failed/i.test((e&&(e.message||e.details))||String(e));
async function exec(j){const q=sb.from(TABLES[j.t]||j.t);let r;
  if(j.op==='ins')r=await q.insert(j.row).select();
  else if(j.op==='upd')r=await q.update(j.row).eq('id',j.id).select();
  else if(j.op==='ups')r=await q.upsert(j.row).select();
  else r=await q.delete().eq('id',j.id);
  if(r.error)throw r.error;return r.data}
function applyLocal(t,rows){for(const row of rows||[]){const o=fromDB(row);if(t==='settings'){S.settings={...S.settings,...o};continue}const arr=S[t];if(!arr||!Array.isArray(arr))continue;const i=arr.findIndex(x=>x.id===o.id);if(i>=0)arr[i]={...arr[i],...o};else arr.unshift(o)}}
/** Enregistre un objet. Renvoie la ligne enregistrée (ou null si mise en attente / refus). */
async function save(t,obj,id,{quiet=false,queue=false}={}){
  if(!sb)return null;const row=toDB(obj);const j=id?{t,op:'upd',id,row}:{t,op:'ins',row:{id:row.id||uuid(),...row}};
  if(queue&&outbox.length){outbox.push(j);saveOb();optimistic(j);updNet();return null}
  try{const data=await exec(j);applyLocal(t,data);scheduleRender();return data&&data[0]?fromDB(data[0]):null}
  catch(e){if(queue&&netErr(e)){outbox.push(j);saveOb();optimistic(j);updNet();toast('Hors-ligne : envoi automatique au retour du réseau');return null}
    if(!quiet)toast('Refusé : '+frErr(e));return null}}
function optimistic(j){if(j.op==='upd'){const arr=S[j.t];const o=arr&&arr.find(x=>x.id===j.id);if(o)Object.assign(o,fromDB(j.row))}else if(j.op==='ins')applyLocal(j.t,[j.row]);scheduleRender()}
async function del(t,id,{quiet=false}={}){if(!sb)return false;try{await exec({t,op:'del',id});S[t]=S[t].filter(x=>x.id!==id);scheduleRender();return true}catch(e){if(!quiet)toast('Refusé : '+frErr(e));return false}}
let flushing=false;
async function flush(){if(!sb||flushing||!outbox.length)return updNet();flushing=true;
  while(outbox.length){try{await exec(outbox[0])}catch(e){if(netErr(e))break;toast('Une saisie hors-ligne a été refusée : '+frErr(e))}outbox.shift();saveOb()}
  flushing=false;updNet();if(!outbox.length)loadAll()}
function updNet(){const e=$('#net');if(!e)return;const off=!navigator.onLine;e.classList.toggle('off',off||outbox.length>0);e.textContent=off?`Hors-ligne${outbox.length?` · ${outbox.length} en attente`:''}`:outbox.length?`Envoi… (${outbox.length})`:'En ligne'}
addEventListener('online',flush);addEventListener('offline',updNet);
const frErr=e=>{const m=(e&&(e.message||e.error_description))||String(e);return /Invalid login/i.test(m)?'E-mail ou mot de passe incorrect.':/already registered/i.test(m)?'Un compte existe déjà avec cet e-mail.':/Password should|at least/i.test(m)?'Mot de passe trop court (8 caractères minimum).':/row-level security|permission denied/i.test(m)?'droits insuffisants pour cette action.':netErr(e)?'pas de connexion internet.':m};

/* ================= chargement des données ================= */
function saveCache(){try{localStorage.setItem(CACHE,JSON.stringify({uid,ME,S:{...S,missions:S.missions.slice(0,400),logs:S.logs.slice(0,100)}}))}catch(e){}}
function loadCache(){try{const c=JSON.parse(localStorage.getItem(CACHE));if(c&&c.uid===uid){Object.assign(S,c.S);return c.ME}}catch(e){}return null}
async function q(t,build){let b=sb.from(TABLES[t]).select('*');if(build)b=build(b);const{data,error}=await b;if(error)throw error;return(data||[]).map(fromDB)}
async function loadAll(){if(!sb||!uid)return;
  try{
    const since=addD(new Date(),-60).toISOString();
    const jobs={settings:q('settings'),profiles:q('profiles',b=>b.order('full_name')),partners:q('partners',b=>b.order('name')),groups:q('groups',b=>b.order('name')),
      sites:q('sites',b=>b.order('name')),access:q('access'),systems:q('systems'),courses:q('courses',b=>b.order('name')),models:q('models',b=>b.order('created_at')),
      missions:q('missions',b=>isStaff()?b.or(`created_at.gte."${since}",planned_at.gte."${since}",status.in.(non_affectee,affectee,en_route,sur_place,a_valider)`).order('created_at',{ascending:false}).limit(3000):b.order('created_at',{ascending:false}).limit(500)),
      logs:q('logs',b=>b.gte('ts',addD(new Date(),-14).toISOString()).order('ts',{ascending:false}).limit(500)),
      alerts:q('alerts',b=>b.is('handled_at',null).order('ts',{ascending:false}))};
    const keys=Object.keys(jobs),res=await Promise.all(Object.values(jobs));
    keys.forEach((k,i)=>{if(k==='settings')S.settings=res[i][0]||{};else S[k]=res[i]});
    ME={...ME,...by(S.profiles,uid)};loaded=true;saveCache();render();sosBar();
    if(isField())scheduleReminders();
  }catch(e){if(!netErr(e))toast('Chargement : '+frErr(e));loaded=true;render()}}
/* Missions plus anciennes (historique, recherche par période) */
async function loadMissionsRange(from,to){const{data,error}=await sb.from('missions').select('*').gte('created_at',new Date(from).toISOString()).lt('created_at',new Date(to).toISOString()).limit(5000);if(error){toast(frErr(error));return}applyLocal('missions',data)}

/* ================= temps réel ================= */
function subscribe(){if(!sb||channel)return;
  channel=sb.channel('ms2');
  for(const[t,tbl]of[['missions','missions'],['profiles','profiles'],['alerts','alerts'],['logs','logs'],['sites','sites'],['settings','settings']]){
    channel.on('postgres_changes',{event:'*',schema:'public',table:tbl},p=>{
      if(p.eventType==='DELETE'){if(Array.isArray(S[t]))S[t]=S[t].filter(x=>x.id!==p.old.id);scheduleRender();return}
      const o=fromDB(p.new);
      if(t==='settings'){S.settings=o;scheduleRender();return}
      const prev=by(S[t],o.id);
      if(t==='missions')onMissionChange(prev,o,p.eventType);
      if(t==='alerts'&&p.eventType==='INSERT'&&isStaff()&&!o.handledAt){beep(true);notify('ALERTE AGENT',`${pname(o.userId)} a déclenché une alerte`)}
      if(t==='alerts'&&o.handledAt){S.alerts=S.alerts.filter(x=>x.id!==o.id);sosBar();scheduleRender();return}
      if(t==='profiles'&&o.id===uid&&prev.role&&o.role!==prev.role){location.reload();return}
      applyLocal(t,[p.new]);if(t==='alerts')sosBar();scheduleRender()})}
  channel.on('postgres_changes',{event:'INSERT',schema:'public',table:'mission_events'},p=>{const e=fromDB(p.new);(EVC[e.missionId]=EVC[e.missionId]||[]).push(e);if(route().name==='mission')scheduleRender()});
  channel.subscribe()}
const EVC={};   // historique des missions (cache)
function onMissionChange(prev,o,ev){
  if(isField()){
    if(o.agentId===uid&&o.status==='affectee'&&(prev.agentId!==uid||ev==='INSERT')){beep();notify('Nouvelle mission',`${missionTitle(o)} · ${site(o.siteId).name||''}`);toast('Nouvelle mission : '+(site(o.siteId).name||''));
      if(!site(o.siteId).id)setTimeout(loadAll,800)}
    if(o.status==='non_affectee'&&o.category==='immediate'&&ev==='INSERT'&&ME&&ME.availability==='disponible'){beep();notify('Mission disponible',`${o.motif||''} · à accepter`);setTimeout(loadAll,800)}
  }
  if(isStaff()&&ev==='INSERT'&&o.status==='non_affectee'&&o.createdBy!==uid)beep();
  if(isStaff()&&o.status==='a_valider'&&prev.status!=='a_valider')toast(`Rapport à valider : mission ${o.num}`);
}

/* ================= notifications, son, GPS ================= */
let actx=null;
function beep(alarm){try{actx=actx||new (window.AudioContext||window.webkitAudioContext)();const n=alarm?6:3;for(let i=0;i<n;i++){const o=actx.createOscillator(),g=actx.createGain();o.frequency.value=alarm?(i%2?660:990):880;o.connect(g);g.connect(actx.destination);const t=actx.currentTime+i*.35;g.gain.setValueAtTime(.35,t);g.gain.exponentialRampToValueAtTime(.001,t+.3);o.start(t);o.stop(t+.3)}}catch(e){}}
function notify(title,body){const LN=plug('LocalNotifications');if(LN){LN.schedule({notifications:[{id:Math.floor(Math.random()*1e6)+1000,title,body,schedule:{at:new Date(Date.now()+300)}}]}).catch(()=>{});return}
  try{if('Notification'in window&&Notification.permission==='granted')new Notification(title,{body,icon:'logo.jpg'})}catch(e){}}
async function getPos(){try{const G=plug('Geolocation');
  if(G){const p=await G.getCurrentPosition({enableHighAccuracy:true,timeout:15000});return{lat:p.coords.latitude,lng:p.coords.longitude,acc:p.coords.accuracy}}
  if(navigator.geolocation)return await new Promise(r=>navigator.geolocation.getCurrentPosition(p=>r({lat:p.coords.latitude,lng:p.coords.longitude,acc:p.coords.accuracy}),()=>r(null),{enableHighAccuracy:true,timeout:15000,maximumAge:30000}))}catch(e){}return null}
async function scheduleReminders(){const LN=plug('LocalNotifications');if(!LN)return;
  try{const perm=await LN.requestPermissions();if(perm.display!=='granted')return;const p=await LN.getPending();if(p.notifications&&p.notifications.length)await LN.cancel({notifications:p.notifications.map(n=>({id:n.id}))});
    const now=Date.now(),list=[];for(const m of S.missions){if(m.agentId!==uid||m.status!=='affectee'||!m.plannedAt)continue;const at=Date.parse(m.plannedAt)-30*6e4;
      if(at>now&&at<now+3*864e5)list.push({id:list.length+1,title:'Mission dans 30 minutes',body:`${fT(m.plannedAt)} · ${m.motif||''} · ${site(m.siteId).name||''}`,schedule:{at:new Date(at),allowWhileIdle:true}})}
    if(list.length)await LN.schedule({notifications:list.slice(0,40)})}catch(e){}}
/* position envoyée toutes les 2 minutes quand l'agent est disponible ou en mission */
let lastSent=0;
async function sendPosition(force){if(!isField()||!sb||!uid)return;const active=myActive();if(!force&&!(ME&&ME.availability==='disponible')&&!active)return;
  if(!force&&Date.now()-lastSent<100000)return;const p=await getPos();if(!p)return;lastSent=Date.now();
  const{error}=await sb.from('positions').insert({lat:p.lat,lng:p.lng,acc:p.acc,mission_id:active?active.id:null});if(!error&&ME){ME.lastLat=p.lat;ME.lastLng=p.lng;ME.lastSeen=new Date().toISOString()}return p}
setInterval(()=>sendPosition(false),120000);
const myActive=()=>S.missions.find(m=>m.agentId===uid&&['en_route','sur_place'].includes(m.status));

/* ================= vocabulaire des missions ================= */
const ST={non_affectee:['1-Non affectée','st1'],affectee:['2-Affectée','st2'],en_route:['3-En route','st3'],sur_place:['4-Sur place','st4'],terminee:['5-Terminée','st5'],a_valider:['5-Rapport à valider','st5'],cloturee:['Clôturée','st6'],annulee:['Annulée','st7']};
const OPEN=['non_affectee','affectee','en_route','sur_place','a_valider'];
const CAT={immediate:'Immédiate',programmee:'Programmée',technique:'Intervention technique'};
const stBadge=m=>{const s=ST[m.status]||[m.status,''];let x=s[0];if(['en_route','sur_place'].includes(m.status)){const since=m.status==='sur_place'?m.onsiteAt:m.enrouteAt;x+=` : ${mins(since,Date.now())} min`}return `<span class="badge ${s[1]}">${esc(x)}</span>`};
const missionTitle=m=>m.category==='technique'?`Intervention technique n° ${m.num||'…'}`:m.category==='programmee'?`Mission mobile de sécurité planifiée n° ${m.num||'…'}`:`Mission mobile de sécurité immédiate n° ${m.num||'…'}`;
const mStart=m=>m.plannedAt||m.createdAt;                         // déclenchement
const mDelay=m=>m.onsiteAt?mins(m.category==='immediate'?(m.tlsAlarmAt||m.createdAt):(m.plannedAt||m.createdAt),m.onsiteAt):null;
const isLate=m=>{if(!['non_affectee','affectee','en_route'].includes(m.status))return false;
  if(m.category==='immediate'){const s=site(m.siteId);const max=s.maxArrival||30;return mins(m.createdAt,Date.now())>max}
  return m.plannedAt&&Date.now()>Date.parse(m.plannedAt)+((m.startWindowMin||0)+5)*6e4};
function settingsList(k){const v=S.settings[k];return Array.isArray(v)?v:[]}
function modelFor(m){const st=S.settings;let id=null;
  if(m.reportModelId)id=m.reportModelId;
  else if(m.category==='immediate')id=(st.motifModels||{})[m.motif]||st.defaultModelImm;
  else if(m.category==='programmee')id=(st.typeModels||{})[m.motif]||st.defaultModelProg;
  else id=st.defaultModelTech;
  return model(id).id?model(id):(S.models[0]||{name:'Rapport',questions:[]})}
function recipients(m){const s=site(m.siteId),out=new Set();
  for(const pid of[s.clientId,s.tlsId,s.ordererId,m.ordererId]){const p=partner(pid);if(p.email&&p.reports!==false)out.add(p.email)}
  for(const c of s.contacts||[])if(c.rep&&c.email)out.add(c.email);
  for(const e of String(S.settings.reportEmails||'').split(/[;,\s]+/))if(/@/.test(e))out.add(e);
  return[...out]}

/* ================= interface : composants ================= */
function toast(m){const t=$('#toast');if(!t)return;t.textContent=m;t.hidden=false;clearTimeout(toast.t);toast.t=setTimeout(()=>t.hidden=true,4200)}
let onSubmitFn=null,onCloseFn=null;
/** Fenêtre : body = HTML. Si submit est fourni, le contenu est un formulaire. */
function modal(title,body,{submit,submitLabel='Enregistrer',wide=false,danger=false,onOpen,onClose,noFooter=false}={}){
  const d=$('#dlg');d.className='dlg'+(wide?' wide':'');onSubmitFn=submit||null;onCloseFn=onClose||null;
  d.innerHTML=`<div class="dhead"><h3>${esc(title)}</h3><button type="button" class="x" data-act="close" aria-label="Fermer">×</button></div>
  <form id="dform" novalidate><div class="dbody">${body}</div>${noFooter?'':`<div class="dfoot"><button type="button" class="btn ghost" data-act="close">${submit?'Annuler':'Fermer'}</button>${submit?`<button class="btn ${danger?'red':''}" id="dsub">${esc(submitLabel)}</button>`:''}</div>`}</form>`;
  $('#ov').hidden=false;document.body.classList.add('noscroll');
  const f=$('#dform');f.onsubmit=async e=>{e.preventDefault();if(!onSubmitFn)return close();if(!f.reportValidity())return;const b=$('#dsub');if(b){b.disabled=true;b.textContent='…'}
    try{const r=await onSubmitFn(formObj(f),f);if(r!==false)close()}finally{if(b&&document.body.contains(b)){b.disabled=false;b.textContent=submitLabel}}};
  const first=d.querySelector('input:not([type=hidden]):not([readonly]),select,textarea');if(first&&!isNative)setTimeout(()=>first.focus(),50);
  if(onOpen)onOpen(d)}
function close(){$('#ov').hidden=true;document.body.classList.remove('noscroll');$('#dlg').innerHTML='';const f=onCloseFn;onCloseFn=null;if(f)f()}
function confirmBox(msg,fn,{label='Confirmer',danger=true}={}){modal('Confirmation',`<p>${msg}</p>`,{submit:async()=>{await fn()},submitLabel:label,danger})}
function formObj(f){const o={};for(const el of f.elements){if(!el.name||el.disabled)continue;
  if(el.type==='checkbox'){if(el.dataset.multi!=null){(o[el.name]=o[el.name]||[]);if(el.checked)o[el.name].push(el.value)}else o[el.name]=el.checked}
  else if(el.type==='radio'){if(el.checked)o[el.name]=el.value}
  else if(el.type==='number')o[el.name]=el.value===''?null:+el.value
  else if(el.type==='file')o[el.name]=el.files
  else o[el.name]=el.value.trim()}
  return o}
/* champs de formulaire */
const fld=(label,inner,{cls='',hint=''}={})=>`<label class="fld ${cls}"><span>${label}</span>${inner}${hint?`<small>${hint}</small>`:''}</label>`;
const inp=(name,val,{type='text',req=false,ph='',attrs=''}={})=>`<input name="${name}" type="${type}" value="${esc(val??'')}" ${req?'required':''} placeholder="${esc(ph)}" ${attrs}>`;
const txa=(name,val,{rows=3,ph='',req=false}={})=>`<textarea name="${name}" rows="${rows}" placeholder="${esc(ph)}" ${req?'required':''}>${esc(val??'')}</textarea>`;
const opts=(list,val,empty)=>`${empty!=null?`<option value="">${esc(empty)}</option>`:''}${list.map(o=>{const[v,l]=Array.isArray(o)?o:[o,o];return `<option value="${esc(v)}" ${String(v)===String(val??'')?'selected':''}>${esc(l)}</option>`}).join('')}`;
const sel=(name,list,val,{empty=null,req=false,attrs=''}={})=>`<select name="${name}" ${req?'required':''} ${attrs}>${opts(list,val,empty)}</select>`;
const yn=(name,val)=>`<div class="seg"><label><input type="radio" name="${name}" value="oui" ${val===true?'checked':''}> Oui</label><label><input type="radio" name="${name}" value="non" ${val===false?'checked':''}> Non</label><label><input type="radio" name="${name}" value="" ${val==null?'checked':''}> Non renseigné</label></div>`;
const ynv=v=>v==='oui'?true:v==='non'?false:null;
const badgeYN=v=>v===true?'<span class="badge ok">Oui</span>':v===false?'<span class="badge no">Non</span>':'<span class="muted">Non renseigné</span>';
const nr=v=>v==null||v===''?'<span class="muted">Non renseigné</span>':esc(v);
/* sélecteur de site avec recherche (≥ 3 caractères : nom, n° télétransmetteur ou adresse) */
const siteLabel=s=>`${s.name}${tele(s).length?' — '+tele(s).join(', '):''}${s.address?' — '+s.address:''}`;
function sitePicker(name,val,{req=true,id='sp'+Math.random().toString(36).slice(2,7)}={}){
  const s=site(val);return `<div class="picker"><input type="hidden" name="${name}" value="${esc(val||'')}" data-picker="${id}"><input class="pick-in" data-pick="${id}" value="${esc(s.id?siteLabel(s):'')}" placeholder="Saisir au moins 3 caractères (nom, n° télétransmetteur, adresse)" autocomplete="off" ${req?'required':''}><div class="pick-list" id="${id}" hidden></div></div>`}
document.addEventListener('input',e=>{const el=e.target;if(!el.dataset||!el.dataset.pick)return;const id=el.dataset.pick,box=document.getElementById(id),hid=document.querySelector(`[data-picker="${id}"]`);hid.value='';
  const v=norm(el.value);if(v.length<3){box.hidden=true;return}
  const res=S.sites.filter(s=>s.active!==false&&norm(siteLabel(s)+' '+(s.clientCode||'')).includes(v)).slice(0,30);
  box.innerHTML=res.length?res.map(s=>`<button type="button" class="pick-it" data-pickset="${id}" data-id="${esc(s.id)}"><b>${esc(s.name)}</b><small>${esc([tele(s).join(', '),s.address].filter(Boolean).join(' · '))}</small></button>`).join(''):'<div class="muted pad">Aucun site trouvé</div>';box.hidden=false});
document.addEventListener('click',e=>{const b=e.target.closest('[data-pickset]');if(b){const id=b.dataset.pickset,s=site(b.dataset.id);document.querySelector(`[data-picker="${id}"]`).value=s.id;const i=document.querySelector(`[data-pick="${id}"]`);i.value=siteLabel(s);document.getElementById(id).hidden=true;i.dispatchEvent(new CustomEvent('picked',{bubbles:true,detail:s}));return}
  if(!e.target.closest('.picker'))$$('.pick-list').forEach(x=>x.hidden=true)});

/* tableau avec tri, pagination, sélection, recherche */
function table(id,cols,rows,{select=false,page=25,rowAttr=null,empty='Aucune donnée'}={}){
  const st=T[id]=T[id]||{sort:null,dir:1,page:0,sel:new Set()};
  let list=rows;if(st.sort!=null){const c=cols[st.sort];const k=c.sv||(r=>r[c.k]);list=[...rows].sort((a,b)=>{const x=k(a),y=k(b);return(x==null||x==='')-(y==null||y==='')||(x>y?1:x<y?-1:0)*st.dir})}
  const pages=Math.max(1,Math.ceil(list.length/page));if(st.page>=pages)st.page=pages-1;const view=list.slice(st.page*page,st.page*page+page);
  for(const s of[...st.sel])if(!rows.some(r=>r.id===s))st.sel.delete(s);
  const pg=pages>1?`<div class="pager">${st.page>0?`<button class="pgb" data-tp="${id}" data-p="0">«</button><button class="pgb" data-tp="${id}" data-p="${st.page-1}">‹</button>`:''}${Array.from({length:pages},(_,i)=>i).filter(i=>Math.abs(i-st.page)<3||i===0||i===pages-1).map((i,j,a)=>`${j&&i-a[j-1]>1?'<span>…</span>':''}<button class="pgb ${i===st.page?'on':''}" data-tp="${id}" data-p="${i}">${i+1}</button>`).join('')}${st.page<pages-1?`<button class="pgb" data-tp="${id}" data-p="${st.page+1}">›</button><button class="pgb" data-tp="${id}" data-p="${pages-1}">»</button>`:''}</div>`:'';
  return `<div class="tblbar">${select?`<span class="muted">${st.sel.size} ligne(s) sélectionnée(s)</span>`:''}<span class="muted">${list.length} résultat(s)</span><span class="sp"></span>${pg}</div>
  <div class="tblwrap"><table class="tbl stack"><thead><tr>${select?`<th class="ck"><input type="checkbox" data-tall="${id}" ${view.length&&view.every(r=>st.sel.has(r.id))?'checked':''} aria-label="Tout sélectionner"></th>`:''}${cols.map((c,i)=>`<th ${c.k||c.sv?`class="sortable" data-ts="${id}" data-i="${i}"`:''}>${esc(c.label)}${st.sort===i?(st.dir>0?' ▲':' ▼'):''}</th>`).join('')}</tr></thead>
  <tbody>${view.length?view.map(r=>`<tr ${rowAttr?rowAttr(r):''}>${select?`<td class="ck"><input type="checkbox" data-tsel="${id}" value="${esc(r.id)}" ${st.sel.has(r.id)?'checked':''} aria-label="Sélectionner"></td>`:''}${cols.map(c=>`<td data-l="${esc(c.label)}">${c.r?c.r(r):esc(r[c.k]??'')}</td>`).join('')}</tr>`).join(''):`<tr><td colspan="${cols.length+(select?1:0)}" class="empty">${esc(empty)}</td></tr>`}</tbody></table></div>`}
document.addEventListener('click',e=>{const t=e.target;
  if(t.dataset.ts){const st=T[t.dataset.ts];const i=+t.dataset.i;if(st.sort===i)st.dir*=-1;else{st.sort=i;st.dir=1}render();return}
  if(t.dataset.tp){T[t.dataset.tp].page=+t.dataset.p;render();return}});
document.addEventListener('change',e=>{const t=e.target;
  if(t.dataset.tsel){const st=T[t.dataset.tsel];t.checked?st.sel.add(t.value):st.sel.delete(t.value);render();return}
  if(t.dataset.tall){const st=T[t.dataset.tall];const ids=$$(`[data-tsel="${t.dataset.tall}"]`).map(x=>x.value);ids.forEach(i=>t.checked?st.sel.add(i):st.sel.delete(i));render()}});
const selected=id=>[...((T[id]||{}).sel||[])];

/* menus déroulants */
const dd=(label,items,{cls='btn'}={})=>`<div class="dd"><button type="button" class="${cls}" data-dd>${label} ▾</button><div class="ddm" hidden>${items.filter(Boolean).map(([l,act,extra])=>`<button type="button" ${act?`data-act="${act}"`:''} ${extra||''}>${l}</button>`).join('')}</div></div>`;
document.addEventListener('click',e=>{const b=e.target.closest('[data-dd]');$$('.ddm').forEach(m=>{if(!b||m!==b.nextElementSibling)m.hidden=true});if(b){const m=b.nextElementSibling;m.hidden=!m.hidden}});

/* export CSV et fichiers */
async function saveFile(name,blob){
  const FS=plug('Filesystem'),SH=plug('Share');
  if(isNative&&FS){try{const b64=await new Promise(r=>{const fr=new FileReader();fr.onload=()=>r(String(fr.result).split(',')[1]);fr.readAsDataURL(blob)});
      const w=await FS.writeFile({path:name,data:b64,directory:'CACHE'});if(SH)await SH.share({title:name,url:w.uri});else toast('Fichier enregistré : '+name);return}catch(e){if(!/cancel/i.test(e.message||''))toast('Partage impossible : '+(e.message||''));return}}
  const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},2000)}
function csv(name,head,rows){const c=v=>{const s=String(v??'');return /[;"\n]/.test(s)?'"'+s.replace(/"/g,'""')+'"':s};
  saveFile(name,new Blob(['﻿'+[head,...rows].map(r=>r.map(c).join(';')).join('\r\n')],{type:'text/csv;charset=utf-8'}))}
function parseCSV(txt){txt=txt.replace(/^﻿/,'');const first=txt.split(/\r?\n/)[0]||'';const sep=(first.match(/;/g)||[]).length>=(first.match(/,/g)||[]).length?';':(first.includes('\t')?'\t':',');
  const rows=[];let row=[],cur='',q=false;for(let i=0;i<txt.length;i++){const c=txt[i];
    if(q){if(c==='"'){if(txt[i+1]==='"'){cur+='"';i++}else q=false}else cur+=c}
    else if(c==='"')q=true;else if(c===sep){row.push(cur);cur=''}else if(c==='\n'||c==='\r'){if(c==='\r'&&txt[i+1]==='\n')i++;row.push(cur);rows.push(row);row=[];cur=''}else cur+=c}
  if(cur||row.length){row.push(cur);rows.push(row)}return rows.filter(r=>r.some(x=>String(x).trim()))}

/* envoi de photos / documents dans le stockage Supabase */
async function shrink(file,max=1600){if(!/^image\//.test(file.type))return file;try{const img=await new Promise((r,j)=>{const i=new Image();i.onload=()=>r(i);i.onerror=j;i.src=URL.createObjectURL(file)});
  const k=Math.min(1,max/Math.max(img.width,img.height));if(k===1&&file.size<900e3)return file;const c=document.createElement('canvas');c.width=Math.round(img.width*k);c.height=Math.round(img.height*k);c.getContext('2d').drawImage(img,0,0,c.width,c.height);
  return await new Promise(r=>c.toBlob(b=>r(b||file),'image/jpeg',.82))}catch(e){return file}}
async function upload(file,folder){if(!sb)return null;const f=await shrink(file);const ext=(file.name.split('.').pop()||'jpg').toLowerCase().replace(/[^a-z0-9]/g,'')||'jpg';
  const path=`${folder}/${Date.now()}-${Math.random().toString(36).slice(2,8)}.${/^image\//.test(file.type)?'jpg':ext}`;
  const{error}=await sb.storage.from('media').upload(path,f,{contentType:/^image\//.test(file.type)?'image/jpeg':file.type||'application/octet-stream',upsert:false});
  if(error){toast('Envoi du fichier impossible : '+frErr(error));return null}return sb.storage.from('media').getPublicUrl(path).data.publicUrl}

/* géocodage d'adresse (OpenStreetMap) */
async function geocode(addr){try{const r=await fetch('https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=fr&q='+encodeURIComponent(addr),{headers:{'Accept-Language':'fr'}});const j=await r.json();if(j&&j[0])return{lat:+j[0].lat,lng:+j[0].lon}}catch(e){}return null}

/* ================= navigation ================= */
function route(){const h=(location.hash||'#/').slice(1);const p=h.split('?')[0].split('/').filter(Boolean);
  const qs=new URLSearchParams(h.split('?')[1]||'');return{name:p[0]||'',a:p[1]||'',b:p[2]||'',qs,path:h}}
const go=h=>{if(location.hash!==h)location.hash=h;else render()};
addEventListener('hashchange',()=>{close();window.scrollTo(0,0);render()});
let rq=0;const scheduleRender=()=>{if(rq)return;rq=requestAnimationFrame(()=>{rq=0;render()})};
const V={};          // écrans
function render(){if(!ME||!$('#view'))return;
  const r=route();
  if(isField()&&!(r.name==='a'||r.name.startsWith('a-'))&&!['mission','parametres'].includes(r.name)){location.replace('#/a');return}
  const view=V[r.name]||V[''];
  // éviter de re-rendre un écran pendant une saisie
  const ae=document.activeElement;if(ae&&$('#view').contains(ae)&&/INPUT|TEXTAREA|SELECT/.test(ae.tagName)&&ae.dataset.f==null&&rendered===r.path&&!force){return}
  const fk=ae&&ae.dataset&&ae.dataset.f,caret=fk&&ae.selectionStart;force=false;
  try{const html=view(r);if(html!=null){const keepY=rendered===r.path?window.scrollY:0;$('#view').innerHTML=html;rendered=r.path;if(keepY)window.scrollTo(0,keepY)}if(after){const f=after;after=null;f()}
    if(fk){const el=document.querySelector(`[data-f="${fk}"]`);if(el){el.focus();try{el.setSelectionRange(caret,caret)}catch(e){}}}}
  catch(e){console.error(e);$('#view').innerHTML=`<div class="card pad"><h3>Erreur d’affichage</h3><p class="muted">${esc(e.message)}</p></div>`}
  markNav(r)}
let rendered='',after=null,force=false;const rerender=()=>{force=true;render()};const afterRender=f=>{after=f};
function markNav(r){$$('#side a').forEach(a=>{const k=a.dataset.k;a.classList.toggle('on',!!k&&(k.split(',').includes(r.name)))})}

/* ================= délégation des actions ================= */
const A={};          // actions (data-act)
document.addEventListener('click',e=>{const b=e.target.closest('[data-act]');if(!b||b.disabled)return;const f=A[b.dataset.act];if(!f)return;e.preventDefault();
  $$('.ddm').forEach(m=>m.hidden=true);f(b.dataset.id,b,e)});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!$('#ov').hidden)close();if(e.key==='Enter'){const r=e.target.closest('tr[data-href]');if(r)go(r.dataset.href)}});
document.addEventListener('click',e=>{const r=e.target.closest('tr[data-href],[data-href]:not(a)');if(r&&!e.target.closest('input,button,a,select,label'))go(r.dataset.href)});
A.close=()=>close();
A.logout=async()=>{try{await sb.auth.signOut()}catch(e){}localStorage.removeItem(CACHE);location.hash='';location.reload()};
A.back=()=>history.length>1?history.back():go('#/');

/* ================= recherche globale ================= */
document.addEventListener('input',e=>{if(e.target.id!=='gsearch')return;const v=norm(e.target.value),box=$('#gres');if(v.length<3){box.hidden=true;return}
  const ss=S.sites.filter(s=>norm(siteLabel(s)).includes(v)).slice(0,8).map(s=>`<a href="#/site/${s.id}/resume"><b>Site</b> ${esc(s.name)}<small>${esc([tele(s).join(', '),s.address].filter(Boolean).join(' · '))}</small></a>`);
  const ms=S.missions.filter(m=>String(m.num).includes(v)||norm(m.orderRef).includes(v)).slice(0,6).map(m=>`<a href="#/mission/${m.id}"><b>Mission</b> n° ${esc(m.num)} · ${esc(site(m.siteId).name||'')}<small>${esc(m.motif||'')} · ${fDT(m.createdAt)}</small></a>`);
  const sy=S.systems.filter(x=>norm(`${x.name} ${x.teletrans} ${x.ref}`).includes(v)).slice(0,6).map(x=>`<a href="#/site/${x.siteId}/systemes"><b>Système</b> ${esc(x.name||x.kind)}<small>${esc(site(x.siteId).name||'')} · ${esc(x.teletrans||'')}</small></a>`);
  const all=[...ss,...ms,...sy];box.innerHTML=all.length?all.join(''):'<p class="muted pad">Aucun résultat</p>';box.hidden=false});
document.addEventListener('click',e=>{const b=$('#gres');if(b&&!e.target.closest('.gsearch'))b.hidden=true;if(e.target.closest('#gres a')){b.hidden=true;$('#gsearch').value=''}});

/* ================= alertes agents (SOS) ================= */
function sosBar(){const el=$('#sos');if(!el)return;if(!isStaff()){el.innerHTML='';return}
  el.innerHTML=S.alerts.filter(a=>!a.handledAt).map(a=>`<div class="sosbar"><b>ALERTE AGENT</b> ${esc(pname(a.userId)||'Agent')} · ${fT(a.ts)}${a.lat?` · <a href="https://www.google.com/maps?q=${a.lat},${a.lng}" target="_blank" rel="noopener">voir la position</a>`:''}${prof(a.userId).phone?` · <a href="tel:${esc(prof(a.userId).phone)}">appeler ${esc(prof(a.userId).phone)}</a>`:''}<span class="sp"></span><button class="btn sm light" data-act="ackSos" data-id="${esc(a.id)}">Prise en compte</button></div>`).join('')}
A.ackSos=async id=>{await save('alerts',{handledAt:new Date().toISOString(),handledBy:uid},id);S.alerts=S.alerts.filter(a=>a.id!==id);sosBar()};

/* ================= icônes ================= */
const IC={
  home:'<path d="M3 11l9-8 9 8v10h-6v-6H9v6H3z"/>',
  live:'<path d="M3 12h4l3-7 4 14 3-7h4"/>',
  map:'<path d="M9 4l-6 2v14l6-2 6 2 6-2V4l-6 2-6-2zM9 4v14M15 6v14"/>',
  site:'<path d="M4 21V5l8-3 8 3v16M9 21v-5h6v5M8 8h2M14 8h2M8 12h2M14 12h2"/>',
  car:'<path d="M5 17h14M6 17l1.5-6h9L18 17M7 17v3M17 17v3M8 14h.01M16 14h.01"/>',
  cal:'<path d="M4 6h16v15H4zM4 10h16M8 3v5M16 3v5"/>',
  user:'<path d="M12 12a4 4 0 100-8 4 4 0 000 8zM4 21c1-4 4-6 8-6s7 2 8 6"/>',
  tool:'<path d="M14 7l3-3 3 3-3 3M4 20l9-9M13 11l-2-2a4 4 0 01-5-5l3 3 2-2-3-3a4 4 0 015 5l2 2"/>',
  book:'<path d="M5 4h11a3 3 0 013 3v13H8a3 3 0 01-3-3zM5 17a3 3 0 013-3h11"/>',
  euro:'<path d="M17 6a7 7 0 100 12M4 10h9M4 14h9"/>',
  gear:'<path d="M12 15a3 3 0 100-6 3 3 0 000 6z"/><path d="M19 12a7 7 0 00-.1-1l2-1.6-2-3.4-2.4 1a7 7 0 00-1.7-1L14.5 3h-4l-.3 2.6a7 7 0 00-1.7 1l-2.4-1-2 3.4 2 1.6a7 7 0 000 2l-2 1.6 2 3.4 2.4-1a7 7 0 001.7 1l.3 2.6h4l.3-2.6a7 7 0 001.7-1l2.4 1 2-3.4-2-1.6c.1-.3.1-.7.1-1z"/>',
  list:'<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>',
  plus:'<path d="M12 5v14M5 12h14"/>',
  bell:'<path d="M6 16V11a6 6 0 1112 0v5l2 2H4zM10 21h4"/>',
  check:'<path d="M4 12l5 5L20 6"/>',
  pin:'<path d="M12 21s-7-6.5-7-12a7 7 0 1114 0c0 5.5-7 12-7 12z"/><circle cx="12" cy="9" r="2.5"/>',
};
const ic=(n,s=20)=>`<svg class="ic" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${IC[n]||''}</svg>`;

/* filtres d'écran : <input data-f="clé"> */
const fset=debounce(()=>{for(const t in T)T[t].page=0;render()},180);
document.addEventListener('input',e=>{const k=e.target.dataset&&e.target.dataset.f;if(!k)return;F[k]=e.target.type==='checkbox'?e.target.checked:e.target.value;if(e.target.tagName==='SELECT'||e.target.type==='date'||e.target.type==='checkbox'||e.target.type==='radio')render();else fset()});

/* ================= structure de l'écran ================= */
function shell(){
  const staff=isStaff();
  $('#app').innerHTML=staff?`
  <aside id="side"><a class="sbrand" href="#/" aria-label="Accueil"><img src="logo.jpg" alt="Cefia Sécurité"></a>
    <nav aria-label="Modules">
      <a href="#/live" data-k="live">${ic('live',22)}<span>Tableau de bord Live</span></a>
      <a href="#/carte" data-k="carte">${ic('map',22)}<span>Map Interactive</span></a>
      <a href="#/sites" data-k="sites,site">${ic('site',22)}<span>Sites &amp; Systèmes</span></a>
      <a href="#/missions" data-k="missions,mission,planning,affectation">${ic('car',22)}<span>Missions de Sécurité</span></a>
      <a href="#/techniques" data-k="techniques">${ic('tool',22)}<span>Interventions Techniques</span></a>
      <a href="#/main-courante" data-k="main-courante">${ic('book',22)}<span>Main courante</span></a>
      <a href="#/facturation" data-k="facturation">${ic('euro',22)}<span>Facturation</span></a>
    </nav></aside>
  <div class="mainc">
    <header class="topbar"><button class="hamb" data-act="side" aria-label="Menu">☰</button>
      <div class="gsearch"><span class="gsi">${ic('list',16)}</span><input id="gsearch" placeholder="Saisir au moins 3 caractères pour rechercher vos sites, missions ou systèmes…" autocomplete="off"><div id="gres" class="gres" hidden></div></div>
      <span class="sp"></span><span class="net" id="net">En ligne</span>
      <a class="tbi" href="#/parametres/compte" title="Paramètres">${ic('gear',20)}</a>
      <div class="dd"><button class="who" data-dd><span class="av" style="background:${ucolor(uid)}">${esc(initials(ME.fullName||ME.email))}</span><span class="wn">${esc(ME.fullName||ME.email)}<small>${esc(ROLEL[ROLE])}</small></span></button>
        <div class="ddm right" hidden><a href="#/parametres/compte">Mon compte</a><a href="#/parametres/societe">Ma société</a><a href="#/parametres/utilisateurs">Mes utilisateurs</a><a href="#/parametres/partenaires">Mes sociétés partenaires</a><a href="#/parametres/missions">Mes paramètres de mission</a><button data-act="logout">Déconnexion</button></div></div>
    </header>
    <div id="sos"></div>
    <main id="view"></main>
    <footer class="foot">© ${new Date().getFullYear()} ManaSystems · Cefia Sécurité</footer>
  </div>`:`
  <div class="agentapp">
    <header class="atop"><img src="logo.jpg" alt="Cefia"><div class="atitle">ManaSystems<small id="adispo"></small></div><span class="sp"></span><span class="net" id="net">En ligne</span><button class="btn sos" data-act="sos">SOS</button></header>
    <main id="view" class="aview"></main>
    <nav class="abar" id="side">
      <a href="#/a" data-k="a,mission">${ic('car',22)}<span>Missions</span></a>
      <a href="#/a-planning" data-k="a-planning">${ic('cal',22)}<span>Planning</span></a>
      <a href="#/a-mc" data-k="a-mc">${ic('book',22)}<span>Main courante</span></a>
      <a href="#/a-profil" data-k="a-profil,parametres">${ic('user',22)}<span>Profil</span></a>
    </nav>
  </div>`;
  updNet()}
A.side=()=>document.body.classList.toggle('sideopen');
document.addEventListener('click',e=>{if(e.target.closest('#side a'))document.body.classList.remove('sideopen')});

/* ================= connexion ================= */
function authView(mode,msg){
  $('#app').hidden=true;const a=$('#auth');a.hidden=false;
  const head=`<img src="logo.jpg" alt="Cefia Sécurité" class="alogo"><h1>ManaSystems</h1>`;
  if(!configured){a.innerHTML=`<div class="authcard">${head}<p class="c">Application non configurée.</p><p>Renseignez l’adresse et la clé Supabase dans <strong>www/config.js</strong>.</p></div>`;return}
  if(mode==='pending'){a.innerHTML=`<div class="authcard">${head}<p class="c">Compte créé : ${esc(ME?.email||'')}</p><p>Votre accès doit être validé par un administrateur de Cefia Sécurité. Revenez ici une fois prévenu.</p><div class="row"><button class="btn ghost" data-act="logout">Se déconnecter</button><span class="sp"></span><button class="btn" onclick="location.reload()">Vérifier à nouveau</button></div></div>`;return}
  if(mode==='disabled'){a.innerHTML=`<div class="authcard">${head}<p class="c">Compte désactivé</p><p>Votre accès a été suspendu. Contactez votre responsable.</p><button class="btn ghost" data-act="logout">Se déconnecter</button></div>`;return}
  const su=mode==='signup';
  a.innerHTML=`<div class="authcard">${head}<p class="c">${su?'Créer votre compte':'Plateforme d’exploitation Cefia Sécurité'}</p>
  <form id="af">${su?'<label class="fld"><span>Nom et prénom</span><input name="n" required autocomplete="name"></label><label class="fld"><span>Téléphone</span><input name="t" type="tel" autocomplete="tel"></label>':''}
  <label class="fld"><span>E-mail</span><input name="e" type="email" required autocomplete="email"></label>
  <label class="fld"><span>Mot de passe</span><input name="p" type="password" required minlength="8" autocomplete="${su?'new-password':'current-password'}"></label>
  <p class="msg" id="amsg">${esc(msg||'')}</p><button class="btn big">${su?'Créer mon compte':'Se connecter'}</button></form>
  <div class="c2"><button class="link" id="sw">${su?'J’ai déjà un compte':'Créer un compte'}</button>${su?'':' · <button class="link" id="fg">Mot de passe oublié</button>'}</div></div>`;
  $('#sw').onclick=()=>authView(su?'login':'signup');
  if($('#fg'))$('#fg').onclick=async()=>{const em=$('#af').e.value.trim();if(!em)return $('#amsg').textContent='Saisissez votre e-mail, puis cliquez à nouveau sur « Mot de passe oublié ».';
    const{error}=await sb.auth.resetPasswordForEmail(em,{redirectTo:location.origin+location.pathname});$('#amsg').textContent=error?frErr(error):'Si ce compte existe, un e-mail de réinitialisation vient d’être envoyé.'};
  $('#af').onsubmit=async e=>{e.preventDefault();const f=e.target,em=f.e.value.trim(),pw=f.p.value;$('#amsg').textContent='Connexion…';
    if(su){const{data,error}=await sb.auth.signUp({email:em,password:pw,options:{data:{full_name:f.n.value.trim(),phone:f.t.value.trim()}}});if(error)return $('#amsg').textContent=frErr(error);
      if(data.session)return start(data.session);return authView('login','Compte créé. Connectez-vous.')}
    const{data,error}=await sb.auth.signInWithPassword({email:em,password:pw});if(error)return $('#amsg').textContent=frErr(error);start(data.session)}}

async function start(sess){uid=sess.user.id;let p=null;const cached=loadCache();
  try{const{data,error}=await sb.from('profiles').select('*').eq('id',uid).maybeSingle();if(error)throw error;p=data?fromDB(data):null}
  catch(e){if(!netErr(e))return authView('login','Erreur : '+frErr(e));p=cached}
  ME=p||{email:sess.user.email};ROLE=p?p.role:'en_attente';
  if(ROLE==='en_attente')return authView('pending');
  if(p&&p.active===false)return authView('disabled');
  $('#auth').hidden=true;$('#app').hidden=false;shell();
  if(!location.hash||location.hash==='#')location.replace(isField()?'#/a':'#/');
  render();await loadAll();subscribe();flush();
  if(isField()){sendPosition(true);try{if(!isNative&&'Notification'in window&&Notification.permission==='default')Notification.requestPermission()}catch(e){}}
  else try{if('Notification'in window&&Notification.permission==='default')Notification.requestPermission()}catch(e){}
}
async function boot(){if(!sb)return authView('login');
  sb.auth.onAuthStateChange((ev,sess)=>{if(ev==='SIGNED_OUT'){channel=null;authView('login')}if(ev==='PASSWORD_RECOVERY')setTimeout(()=>A.pwd(),500)});
  let sess=null;try{sess=(await sb.auth.getSession()).data.session}catch(e){}
  if(sess)start(sess);else authView('login')}

/* ================= accueil (guide) ================= */
V['']=()=>{const c=(t,cls,items)=>`<div class="gcol"><div class="ghead ${cls}">${t}</div>${items.map(([h,icn,l])=>`<a class="gitem" href="${h}">${ic(icn,20)}<span>${l}</span><b>›</b></a>`).join('')}</div>`;
  const open=S.missions.filter(m=>OPEN.includes(m.status)),free=open.filter(m=>m.status==='non_affectee'),late=open.filter(isLate),todo=S.missions.filter(m=>m.status==='a_valider');
  return `<div class="phead"><h1>Bonjour ${esc((ME.fullName||'').split(' ')[0]||'')}</h1><p class="muted">${fD(Date.now())}</p></div>
  <div class="kpis">
    <a class="kpi" href="#/live"><b>${open.length}</b><span>missions en cours</span></a>
    <a class="kpi ${free.length?'warn':''}" href="#/live"><b>${free.length}</b><span>non affectée(s)</span></a>
    <a class="kpi ${late.length?'bad':''}" href="#/live"><b>${late.length}</b><span>en retard</span></a>
    <a class="kpi ${todo.length?'warn':''}" href="#/missions?st=a_valider"><b>${todo.length}</b><span>rapport(s) à valider</span></a>
    <a class="kpi" href="#/carte"><b>${agentsOnly().filter(a=>dispo(a)==='disponible').length}</b><span>agent(s) disponible(s)</span></a>
  </div>
  <div class="guide">
  ${c('Général','g1',[['#/sites/nouveau','site','Je crée mes sites'],['#/sites','list','Je trouve mes sites'],['#/missions','car','Je trouve mes missions de sécurité'],['#/parametres/utilisateurs','user','Je gère mes utilisateurs'],['#/parametres/partenaires','user','J’invite et je gère mes partenaires']])}
  ${c('Agent de sécurité','g2',[['#/missions/lancer','car','Je crée une mission de sécurité'],['#/planning','cal','Je planifie une mission de sécurité'],['#/affectation','user','J’affecte les missions programmées à mes agents']])}
  ${c('Technicien','g3',[['#/techniques/planifier','cal','Je crée et je planifie une intervention technique'],['#/techniques','tool','Je trouve mes interventions techniques']])}
  ${c('Exploitation','g4',[['#/main-courante','book','Je tiens la main courante'],['#/facturation','euro','Je prépare ma facturation'],['#/parametres/missions','gear','Je règle mes rapports et motifs']])}
  </div>`};

/* ================= disponibilité des agents ================= */
function dispo(p){if(!p)return 'indisponible';if(S.missions.some(m=>m.agentId===p.id&&['en_route','sur_place'].includes(m.status)))return 'en_mission';
  if(p.availability!=='disponible')return 'indisponible';
  if(S.settings.dispoAuto&&(!p.lastSeen||Date.now()-Date.parse(p.lastSeen)>30*6e4))return 'indisponible';return 'disponible'}
const DISPO={disponible:['Disponible','ok'],indisponible:['Indisponible','no'],en_mission:['En mission','st3']};
const dispoBadge=p=>{const d=DISPO[dispo(p)];return `<span class="badge ${d[1]}">${d[0]}</span>`};

/* ================= tableau de bord live ================= */
let liveTick=30;setInterval(()=>{if(route().name!=='live')return;liveTick--;if(liveTick<=0){liveTick=30;loadAll()}const e=$('#ltick');if(e)e.textContent=liveTick;else return;if(liveTick%10===0)render()},1000);
V.live=()=>{const f=F.liveCat||'all';
  let list=S.missions.filter(m=>OPEN.includes(m.status)&&(m.category==='immediate'||!m.plannedAt||Date.parse(m.plannedAt)<Date.now()+2*3600e3));
  if(f!=='all')list=list.filter(m=>m.category===f);
  const cols=[
    {label:'Statut',sv:r=>Object.keys(ST).indexOf(r.status),r:m=>stBadge(m)+(isLate(m)?' <span class="badge bad">En retard</span>':'')},
    {label:'Temps d’intervention',sv:r=>-Date.parse(mStart(r)),r:m=>`<b>${fMin(Math.max(0,mins(mStart(m),Date.now())))}</b>`},
    {label:'N° télétransmetteur',sv:r=>site(r.siteId).teletrans,r:m=>esc(site(m.siteId).teletrans||'–')},
    {label:'Site',sv:r=>site(r.siteId).name,r:m=>`<a href="#/site/${m.siteId}/resume">${esc(site(m.siteId).name||'–')}</a>`},
    {label:'Client',sv:r=>partner(site(r.siteId).clientId).name,r:m=>esc(partner(site(m.siteId).clientId).name||'')},
    {label:'N° Intervention',k:'num',r:m=>`<a href="#/mission/${m.id}">${esc(m.num||'…')}</a><br><small class="muted">${esc(CAT[m.category])} · ${esc(m.motif||'')}</small>`},
    {label:'Agent',sv:r=>pname(r.agentId),r:m=>m.agentId?`${esc(pname(m.agentId))}${prof(m.agentId).phone?`<br><a href="tel:${esc(prof(m.agentId).phone)}">${esc(prof(m.agentId).phone)}</a>`:''}`:`<button class="btn sm orange" data-act="assign" data-id="${m.id}">Affecter</button>`},
    {label:'Actions',r:m=>`<a class="btn sm ghost" href="#/mission/${m.id}">Ouvrir</a>`}];
  return `<div class="phead row"><h1>${ic('live',26)} Tableau de bord Live</h1><span class="sp"></span>
    <div class="seg" role="radiogroup" aria-label="Filtre">${[['all','Toutes'],['immediate','Immédiate'],['programmee','Programmée'],['technique','Technique']].map(([v,l])=>`<label><input type="radio" name="lc" data-f="liveCat" value="${v}" ${f===v?'checked':''}> ${l}</label>`).join('')}</div>
    <a class="btn orange" href="#/missions/lancer">${ic('plus',16)} Lancer une mission</a></div>
  <p class="muted small">Mise à jour des données dans <b id="ltick">${liveTick}</b> secondes · temps réel activé · ${fDTs(Date.now())}</p>
  <div class="card">${table('live',cols,list.sort((a,b)=>OPEN.indexOf(a.status)-OPEN.indexOf(b.status)||Date.parse(mStart(a))-Date.parse(mStart(b))),{rowAttr:m=>`class="${isLate(m)?'late':''}"`,empty:'Aucune mission en cours.'})}</div>
  <div class="legend"><b>Légende :</b> ${Object.entries(ST).filter(([k])=>k!=='terminee').map(([,v])=>`<span class="badge ${v[1]}">${v[0]}</span>`).join(' ')} <span class="badge bad">En retard</span> = délai d’arrivée dépassé (délai maximum du site, 30 min par défaut) ou mission programmée non démarrée.</div>`};

/* ================= carte ================= */
let MAP=null,MAPK=null;
V.carte=()=>{const mode=F.mapMode||'direct',view=F.mapView||'carte';
  const html=`<div class="phead row"><h1>${ic('map',26)} Map Interactive</h1><span class="muted">Géolocalisez vos équipes et missions</span><span class="sp"></span>
    <div class="seg">${[['direct','Mode en direct'],['analytique','Mode analytique']].map(([v,l])=>`<label><input type="radio" name="mm" data-f="mapMode" value="${v}" ${mode===v?'checked':''}> ${l}</label>`).join('')}</div></div>
  <div class="row wrap gap">
    <div class="seg">${[['carte','Carte'],['tableau','Vue tableau']].map(([v,l])=>`<label><input type="radio" name="mv" data-f="mapView" value="${v}" ${view===v?'checked':''}> ${l}</label>`).join('')}</div>
    ${mode==='direct'?`<label class="chk"><input type="checkbox" data-f="mapSites" ${F.mapSites?'checked':''}> Afficher tous les sites</label><label class="chk"><input type="checkbox" data-f="mapOff" ${F.mapOff?'checked':''}> Afficher les agents indisponibles</label>`
      :`<label class="fld inl"><span>Du</span><input type="date" data-f="mapFrom" value="${esc(F.mapFrom||ymd(addD(new Date(),-30)))}"></label><label class="fld inl"><span>au</span><input type="date" data-f="mapTo" value="${esc(F.mapTo||ymd(new Date()))}"></label>`}
    <button class="btn ghost sm" data-act="myPos">${ic('pin',14)} Ma position</button></div>
  ${view==='carte'?'<div id="map" class="bigmap"></div>':''}<div id="maptbl"></div>
  <p class="muted small">Survolez ou touchez un marqueur pour obtenir le détail (agent, mission, site). Les positions des agents sont envoyées toutes les 2 minutes quand ils sont disponibles ou en mission.</p>`;
  afterRender(()=>drawMap(mode,view));return html};
function drawMap(mode,view){
  const agents=S.profiles.filter(p=>['agent','technicien'].includes(p.role)&&p.active!==false&&(F.mapOff||dispo(p)!=='indisponible'));
  const open=S.missions.filter(m=>OPEN.includes(m.status));
  if(view==='tableau'||!window.L){
    if(mode==='direct')$('#maptbl').innerHTML=`<div class="card">${table('mapag',[
      {label:'Agent',sv:r=>pname(r.id),r:p=>`<span class="dot" style="background:${ucolor(p.id)}"></span> ${esc(pname(p.id))}`},
      {label:'Rôle',r:p=>esc(ROLEL[p.role])},{label:'État',r:p=>dispoBadge(p)},
      {label:'Mission en cours',r:p=>{const m=S.missions.find(x=>x.agentId===p.id&&['affectee','en_route','sur_place'].includes(x.status));return m?`<a href="#/mission/${m.id}">n° ${m.num}</a> · ${esc(site(m.siteId).name||'')}`:'–'}},
      {label:'Dernière position',sv:r=>r.lastSeen||'',r:p=>p.lastSeen?`${fDT(p.lastSeen)}${p.lastLat?` · <a target="_blank" rel="noopener" href="https://www.google.com/maps?q=${p.lastLat},${p.lastLng}">voir</a>`:''}`:'–'},
      {label:'Téléphone',r:p=>p.phone?`<a href="tel:${esc(p.phone)}">${esc(p.phone)}</a>`:'–'}],agents)}</div>`;
    else $('#maptbl').innerHTML=analyticTable();
    if(view==='tableau')return}
  if(!window.L){$('#map').innerHTML='<p class="pad muted">Carte indisponible hors connexion.</p>';return}
  let keep=null;if(MAP){if(MAPK===mode)keep={c:MAP.getCenter(),z:MAP.getZoom()};MAP.remove();MAP=null}MAPK=mode;
  MAP=L.map('map',{zoomControl:true}).setView([48.86,2.35],10);
  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'© OpenStreetMap'}).addTo(MAP);
  const pts=[];
  const pinIcon=(color,label,cls='')=>L.divIcon({className:'mk '+cls,html:`<div class="mkp" style="background:${color}">${esc(label)}</div>`,iconSize:[30,30],iconAnchor:[15,15]});
  if(mode==='direct'){
    if(F.mapSites)for(const s of S.sites)if(s.lat!=null&&s.lat!==''&&!open.some(m=>m.siteId===s.id)){L.circleMarker([s.lat,s.lng],{radius:6,color:'#22428b',weight:2,fillOpacity:.35}).addTo(MAP).bindTooltip(`<b>${esc(s.name)}</b><br>${esc(s.address||'')}`).on('click',()=>go(`#/site/${s.id}/resume`));pts.push([s.lat,s.lng])}
    for(const m of open){const s=site(m.siteId);if(s.lat==null||s.lat==='')continue;const late=isLate(m);
      L.marker([s.lat,s.lng],{icon:pinIcon(late?'#c0392b':m.status==='non_affectee'?'#f06d27':'#22428b','!','mission')}).addTo(MAP)
       .bindTooltip(`<b>Mission n° ${m.num}</b> · ${esc(ST[m.status][0])}<br>${esc(s.name)}<br>${esc(m.motif||'')}${m.agentId?'<br>Agent : '+esc(pname(m.agentId)):''}`).on('click',()=>go(`#/mission/${m.id}`));pts.push([s.lat,s.lng])}
    for(const p of agents){if(p.lastLat==null)continue;const d=dispo(p);
      L.marker([p.lastLat,p.lastLng],{icon:pinIcon(d==='indisponible'?'#999':ucolor(p.id),initials(pname(p.id)),'agent')}).addTo(MAP)
       .bindTooltip(`<b>${esc(pname(p.id))}</b><br>${DISPO[d][0]} · ${fDT(p.lastSeen)}${p.phone?'<br>'+esc(p.phone):''}`);pts.push([p.lastLat,p.lastLng])}
  }else{
    const from=Date.parse(F.mapFrom||ymd(addD(new Date(),-30))),to=Date.parse(F.mapTo||ymd(new Date()))+864e5;const cnt={};
    for(const m of S.missions){const t=Date.parse(mStart(m));if(t<from||t>=to||m.status==='annulee')continue;cnt[m.siteId]=(cnt[m.siteId]||0)+1}
    for(const[id,n]of Object.entries(cnt)){const s=site(id);if(s.lat==null||s.lat==='')continue;
      L.circleMarker([s.lat,s.lng],{radius:Math.min(30,6+Math.sqrt(n)*4),color:'#f06d27',weight:2,fillOpacity:.45}).addTo(MAP).bindTooltip(`<b>${esc(s.name)}</b><br>${n} mission(s)`).on('click',()=>go(`#/site/${id}/missions`));pts.push([s.lat,s.lng])}}
  if(keep)MAP.setView(keep.c,keep.z);else if(pts.length)MAP.fitBounds(pts,{padding:[40,40],maxZoom:14});
  setTimeout(()=>MAP&&MAP.invalidateSize(),200)}
function analyticTable(){const from=Date.parse(F.mapFrom||ymd(addD(new Date(),-30))),to=Date.parse(F.mapTo||ymd(new Date()))+864e5;const by={};
  for(const m of S.missions){const t=Date.parse(mStart(m));if(t<from||t>=to||m.status==='annulee')continue;const o=by[m.siteId]=by[m.siteId]||{id:m.siteId,n:0,d:[],imm:0};o.n++;if(m.category==='immediate')o.imm++;const d=mDelay(m);if(d!=null)o.d.push(d)}
  const rows=Object.values(by);return `<div class="card">${table('mapan',[{label:'Site',sv:r=>site(r.id).name,r:r=>`<a href="#/site/${r.id}/missions">${esc(site(r.id).name||'–')}</a>`},{label:'Missions',k:'n'},{label:'dont immédiates',k:'imm'},{label:'Délai moyen d’arrivée',sv:r=>r.d.length?r.d.reduce((a,b)=>a+b,0)/r.d.length:null,r:r=>r.d.length?fMin(Math.round(r.d.reduce((a,b)=>a+b,0)/r.d.length)):'–'}],rows)}</div>`}
A.myPos=async()=>{toast('Localisation…');const p=await getPos();if(!p)return toast('Position indisponible');if(MAP){L.circleMarker([p.lat,p.lng],{radius:8,color:'#2e9e5b',fillOpacity:.8}).addTo(MAP).bindTooltip('Vous êtes ici');MAP.setView([p.lat,p.lng],13)}};

/* ================= missions de sécurité : liste ================= */
function missionFilters(prefix,cats){const k=x=>prefix+x;
  return `<div class="filters">
    <input type="search" data-f="${k('q')}" value="${esc(F[k('q')]||'')}" placeholder="Rechercher (n°, site, adresse, télétransmetteur, réf.)">
    ${cats?`<select data-f="${k('cat')}">${opts([['','Immédiates et programmées'],['immediate','Immédiates'],['programmee','Programmées']],F[k('cat')]||'')}</select>`:''}
    <select data-f="${k('st')}">${opts([['','Tous les statuts'],['open','En cours (non clôturées)'],...Object.entries(ST).map(([v,l])=>[v,l[0]])],F[k('st')]||'')}</select>
    <select data-f="${k('ag')}">${opts([['','Tous les agents'],['none','Non affectées'],...fieldUsers().map(p=>[p.id,pname(p.id)])],F[k('ag')]||'')}</select>
    <label class="fld inl"><span>Du</span><input type="date" data-f="${k('from')}" value="${esc(F[k('from')]||'')}"></label>
    <label class="fld inl"><span>au</span><input type="date" data-f="${k('to')}" value="${esc(F[k('to')]||'')}"></label>
    <select data-f="${k('cl')}">${opts([['','Tous les clients'],...S.partners.filter(p=>p.kind==='client').map(p=>[p.id,p.name])],F[k('cl')]||'')}</select>
  </div>`}
let rangeLoaded=addD(new Date(),-60).getTime();
function filterMissions(prefix,list){const k=x=>F[prefix+x]||'';
  if(k('cat'))list=list.filter(m=>m.category===k('cat'));
  if(k('st'))list=k('st')==='open'?list.filter(m=>OPEN.includes(m.status)):list.filter(m=>m.status===k('st'));
  if(k('ag'))list=k('ag')==='none'?list.filter(m=>!m.agentId):list.filter(m=>m.agentId===k('ag'));
  if(k('cl'))list=list.filter(m=>site(m.siteId).clientId===k('cl'));
  if(k('from')){const t=Date.parse(k('from'));if(t<rangeLoaded){rangeLoaded=t;loadMissionsRange(t,Date.now()+864e5*400).then(render)}list=list.filter(m=>Date.parse(mStart(m))>=t)}
  if(k('to')){const t=Date.parse(k('to'))+864e5;list=list.filter(m=>Date.parse(mStart(m))<t)}
  if(k('q')){const v=norm(k('q'));list=list.filter(m=>{const s=site(m.siteId);return norm(`${m.num} ${s.name} ${s.address} ${s.teletrans} ${m.orderRef} ${m.motif} ${pname(m.agentId)}`).includes(v)})}
  return list}
V.missions=r=>{
  if(r.a==='lancer')return launchView(r);
  if(r.qs.get('st')&&F.mst==null)F.mst=r.qs.get('st');
  const list=filterMissions('m',S.missions.filter(m=>m.category!=='technique')).sort((a,b)=>Date.parse(b.createdAt)-Date.parse(a.createdAt));
  const cols=[
    {label:'Date de création',sv:r=>r.createdAt,r:m=>esc(fLong(m.createdAt))},
    {label:'Date planifiée',sv:r=>r.plannedAt||'',r:m=>m.plannedAt?esc(fLong(m.plannedAt)):'<span class="muted">Immédiate</span>'},
    {label:'N°',k:'num',r:m=>`<a href="#/mission/${m.id}">${esc(m.num||'…')}</a>`},
    {label:'Nom',sv:r=>site(r.siteId).name,r:m=>esc(site(m.siteId).name||'–')},
    {label:'N° télétransmetteur',sv:r=>site(r.siteId).teletrans,r:m=>esc(site(m.siteId).teletrans||'')},
    {label:'Adresse',r:m=>esc(site(m.siteId).address||'')},
    {label:'Motif / type',k:'motif'},
    {label:'Statut',sv:r=>r.status,r:m=>stBadge(m)},
    {label:'Agent',sv:r=>pname(r.agentId),r:m=>esc(pname(m.agentId)||'–')}];
  return `<div class="phead row"><h1>${ic('car',26)} Liste des missions mobiles de sécurité</h1><span class="sp"></span>
    <a class="btn orange" href="#/missions/lancer">${ic('plus',16)} Lancer une mission</a><a class="btn" href="#/planning">${ic('cal',16)} Planifier</a><a class="btn" href="#/affectation">${ic('user',16)} Affecter</a>
    ${dd('Exporter',[['Exporter en CSV (Excel)','expMissions']])}</div>
  ${missionFilters('m',true)}
  <div class="card"><div class="selbar">${dd('Actions',[['Affecter la sélection','assignSel','data-id="missions"'],['Annuler la sélection','cancelSel','data-id="missions"'],isAdmin()&&['Supprimer la sélection','delSel','data-id="missions"']],{cls:'btn sm'})}</div>
  ${table('missions',cols,list,{select:true,rowAttr:m=>`data-href="#/mission/${m.id}" class="click ${isLate(m)?'late':''}"`})}</div>`};
A.expMissions=()=>{const list=filterMissions('m',S.missions.filter(m=>m.category!=='technique'));
  csv(`missions-${ymd(new Date())}.csv`,['N°','Catégorie','Motif / type','Créée le','Planifiée le','Site','N° télétransmetteur','Adresse','Client','Statut','Agent','Affectée','En route','Sur place','Délai (min)','Fin','Clôturée','Réf. commande','Synthèse'],
    list.map(m=>{const s=site(m.siteId);return[m.num,CAT[m.category],m.motif,fDT(m.createdAt),m.plannedAt?fDT(m.plannedAt):'',s.name,s.teletrans,s.address,partner(s.clientId).name,ST[m.status][0],pname(m.agentId),fDT(m.assignedAt),fDT(m.enrouteAt),fDT(m.onsiteAt),mDelay(m)??'',fDT(m.doneAt),fDT(m.closedAt),m.orderRef,m.synthesis]}))};
A.cancelSel=id=>{const ids=selected(id).filter(x=>!['cloturee','annulee'].includes(mission(x).status));if(!ids.length)return toast('Sélectionnez des missions non clôturées');
  modal(`Annuler ${ids.length} mission(s)`,fld('Motif d’annulation',txa('reason','',{rows:2})),{danger:true,submitLabel:'Annuler les missions',submit:async o=>{for(const i of ids)await save('missions',{status:'annulee',cancelReason:o.reason},i);T[id].sel.clear();toast('Missions annulées')}})};
A.delSel=id=>{const ids=selected(id);if(!ids.length)return toast('Sélectionnez des lignes');confirmBox(`Supprimer définitivement ${ids.length} élément(s) ? Cette action est irréversible.`,async()=>{for(const i of ids)await del('missions',i,{quiet:true});T[id].sel.clear();toast('Supprimé')},{label:'Supprimer'})};

/* ================= lancement d'une mission immédiate ================= */
function launchView(r){const pre=r.qs.get('site')||'';
  afterRender(()=>{const f=$('#launch');if(!f)return;f.onsubmit=async e=>{e.preventDefault();const o=formObj(f);if(!o.siteId)return toast('Choisissez un site dans la liste');if(!o.motif)return toast('Choisissez un motif');
      const b=f.querySelector('button.big');b.disabled=true;
      const row={category:'immediate',siteId:o.siteId,motif:o.motif,orderRef:o.orderRef,tlsAlarmAt:o.tls?new Date(o.tls).toISOString():null,memoAgent:o.memoAgent,memoCogi:o.memoCogi,memoClient:o.memoClient,ordererId:o.ordererId||null,agentId:o.agentId||null,perimeterKm:+o.perimeterKm||50};
      const m=await save('missions',row);b.disabled=false;if(m){toast(`Mission n° ${m.num} lancée`);go('#/mission/'+m.id)}};
    f.addEventListener('picked',e=>{const s=e.detail;const ag=f.querySelector('[name=agentId]');ag.innerHTML=agentOptions(s,'');const st=f.querySelector('#lsite');st.innerHTML=siteCard(s,true)})});
  return `<div class="phead row"><button class="btn ghost" data-act="back">←</button><div><h1>Lancement immédiat d’une mission mobile de sécurité</h1><p class="muted">Intervention sous alarme, levée de doute, etc.</p></div></div>
  <form id="launch" class="grid2" novalidate>
   <div class="card pad"><h3>Informations principales</h3>
    ${fld('Site *',sitePicker('siteId',pre))}
    ${fld('Motif *',sel('motif',settingsList('motifs'),'',{empty:'Sélectionner un motif',req:true}))}
    ${fld('Réf. cde mission / intervention',inp('orderRef','',{ph:'Renseignez la réf. de commande'}))}
    ${fld('Donneur d’ordre',sel('ordererId',S.partners.filter(p=>p.active!==false).map(p=>[p.id,p.name]),'',{empty:'— Celui de la fiche site —'}))}
    <details><summary class="link">Ajouter une date de réception de l’alarme du TLS</summary>${fld('Date et heure de réception de l’alarme',inp('tls','',{type:'datetime-local'}),{hint:'Le délai d’arrivée sera calculé depuis cette heure.'})}</details>
    ${fld('Affecter directement à un agent',`<select name="agentId">${agentOptions(site(pre),'')}</select>`,{hint:'Laissez vide pour proposer la mission à tous les agents disponibles (ils pourront l’accepter dans l’application).'})}
    ${fld('Périmètre de détection de l’agent (km)',`<input type="range" name="perimeterKm" min="1" max="100" value="50" oninput="this.nextElementSibling.textContent=this.value+' km'"><b>50 km</b>`)}
   </div>
   <div class="card pad"><h3>Mémos</h3>
    ${fld('Mémo agent (à l’intention de l’intervenant)',txa('memoAgent','',{rows:3}))}
    ${fld('Mémo COGI / PC',txa('memoCogi','',{rows:2}))}
    ${fld('Mémo client',txa('memoClient','',{rows:2}))}
    <div id="lsite">${pre?siteCard(site(pre),true):''}</div>
   </div>
   <div class="span2 right"><button class="btn big orange">Lancer la mission</button></div>
  </form>`}
function agentOptions(s,val){const list=agentsOnly().map(p=>({p,d:dispo(p),km:distM({lat:p.lastLat,lng:p.lastLng},s&&s.lat!=null?s:null)}))
  .sort((a,b)=>(a.d==='disponible'?0:a.d==='en_mission'?1:2)-(b.d==='disponible'?0:b.d==='en_mission'?1:2)||(a.km??1e12)-(b.km??1e12));
  return `<option value="">— Ne pas affecter maintenant —</option>`+list.map(({p,d,km})=>`<option value="${p.id}" ${p.id===val?'selected':''}>${esc(pname(p.id))} · ${DISPO[d][0]}${km!=null?' · '+fDist(km):''}</option>`).join('')}
function siteCard(s,compact){if(!s||!s.id)return '';const am=S.access.filter(a=>a.siteId===s.id&&a.active!==false);
  return `<div class="infocard"><h4><a href="#/site/${s.id}/resume">${esc(s.name)}</a></h4>
  <dl class="kv"><dt>N° télétransmetteur</dt><dd>${nr(s.teletrans)}</dd><dt>Adresse</dt><dd>${nr(s.address)}</dd><dt>Client</dt><dd>${nr(partner(s.clientId).name)}</dd>
  <dt>Moyens d’accès</dt><dd>${am.length?am.map(a=>`<span class="badge st2">${esc(a.kind)}</span>`).join(' '):'<span class="muted">Non renseigné</span>'}</dd>
  ${compact?'':`<dt>Consignes</dt><dd>${nl2br(s.instructions)||'<span class="muted">Non renseigné</span>'}</dd>`}</dl></div>`}

/* ================= affectation ================= */
A.assign=id=>{const m=mission(id),s=site(m.siteId);
  const list=agentsOnly().map(p=>({p,d:dispo(p),km:distM({lat:p.lastLat,lng:p.lastLng},s.lat!=null?s:null)})).sort((a,b)=>(a.d==='disponible'?0:a.d==='en_mission'?1:2)-(b.d==='disponible'?0:b.d==='en_mission'?1:2)||(a.km??1e12)-(b.km??1e12));
  modal(`Affecter la mission n° ${m.num}`,`<p class="muted">${esc(s.name||'')} · ${esc(m.motif||'')}${m.plannedAt?' · '+fLong(m.plannedAt):''}</p>
   <div class="alist">${list.map(({p,d,km})=>`<label class="aitem"><input type="radio" name="agentId" value="${p.id}" ${m.agentId===p.id?'checked':''}><span class="av" style="background:${ucolor(p.id)}">${esc(initials(pname(p.id)))}</span><span class="grow"><b>${esc(pname(p.id))}</b><small>${esc(ROLEL[p.role])}${p.phone?' · '+esc(p.phone):''}${km!=null?' · à '+fDist(km):''}</small></span>${dispoBadge(p)}</label>`).join('')||'<p class="muted">Aucun agent. Validez des comptes « Agent » dans Paramètres › Mes utilisateurs.</p>'}
   ${m.agentId?`<label class="aitem"><input type="radio" name="agentId" value=""><span class="grow"><b>Désaffecter</b><small>Remettre la mission en attente</small></span></label>`:''}</div>`,
   {submitLabel:'Affecter',submit:async o=>{if(o.agentId===undefined)return toast('Choisissez un agent'),false;await save('missions',{agentId:o.agentId||null},id);toast(o.agentId?`Mission affectée à ${pname(o.agentId)}`:'Mission désaffectée')}})};
A.assignSel=tid=>{const ids=selected(tid).filter(x=>!['cloturee','annulee','terminee','a_valider'].includes(mission(x).status));if(!ids.length)return toast('Sélectionnez des missions à affecter');
  modal(`Affecter ${ids.length} mission(s)`,fld('Agent',sel('agentId',agentsOnly().map(p=>[p.id,`${pname(p.id)} · ${DISPO[dispo(p)][0]}`]),'',{empty:'— Désaffecter —'})),
   {submitLabel:'Affecter',submit:async o=>{for(const i of ids)await save('missions',{agentId:o.agentId||null},i,{quiet:true});T[tid].sel.clear();toast('Affectation enregistrée')}})};
document.addEventListener('change',async e=>{const t=e.target;if(!t.dataset.assign)return;await save('missions',{agentId:t.value||null},t.dataset.assign);toast(t.value?`Affectée à ${pname(t.value)}`:'Désaffectée')});

/* ================= fiche mission ================= */
const POSC={};
async function loadEvents(id){const{data}=await sb.from('mission_events').select('*').eq('mission_id',id).order('ts');EVC[id]=(data||[]).map(fromDB);scheduleRender()}
async function loadTrack(id){const{data}=await sb.from('positions').select('*').eq('mission_id',id).order('ts').limit(2000);POSC[id]=(data||[]).map(fromDB);scheduleRender()}
V.mission=r=>{const m=mission(r.a);
  if(!m.id){if(loaded&&!V.mission.tried){V.mission.tried=1;sb.from('missions').select('*').eq('id',r.a).maybeSingle().then(({data})=>{if(data){applyLocal('missions',[data]);render()}})}return `<div class="card pad">${loaded?'Mission introuvable.':'Chargement…'}</div>`}
  V.mission.tried=0;
  if(isField())return agentMission(m);
  if(!EVC[m.id]){EVC[m.id]=[];loadEvents(m.id)}
  const s=site(m.siteId),tab=F.mtab||'rapport',ag=prof(m.agentId);
  const tl=[['Déclenchement de la mission',m.category==='immediate'?(m.tlsAlarmAt||m.createdAt):m.plannedAt||m.createdAt,m.tlsAlarmAt?'Réception alarme TLS':''],['Affectée à un agent de sécurité',m.assignedAt],['En route',m.enrouteAt],['Arrivé sur site',m.onsiteAt,mDelay(m)!=null?`Délai : ${fMin(mDelay(m))}`:''],['Fin de la mission',m.doneAt],[m.status==='annulee'?'Mission annulée':'Mission clôturée',m.closedAt||m.cancelledAt],['Envoi de rapport',m.reportSentAt]];
  const canAct=!['cloturee','annulee'].includes(m.status);
  const tabs=[['memos','Mémos'],['planif','Planification'],['rapport','Rapport'],['photos',`Photos (${(m.photos||[]).length})`],['parcours','Parcours agent'],['rondes','Rondes contrôlées'],['historique','Historique']];
  let body='';
  if(tab==='memos')body=`<dl class="kv"><dt>Mémo agent</dt><dd>${nl2br(m.memoAgent)||'<span class="muted">Pas de mémo renseigné</span>'}</dd><dt>Mémo COGI / PC</dt><dd>${nl2br(m.memoCogi)||'<span class="muted">Pas de mémo renseigné</span>'}</dd><dt>Mémo client</dt><dd>${nl2br(m.memoClient)||'<span class="muted">Pas de mémo renseigné</span>'}</dd></dl><button class="btn sm ghost" data-act="editMemos" data-id="${m.id}">Modifier les mémos</button>`;
  if(tab==='planif')body=`<dl class="kv"><dt>Catégorie</dt><dd>${esc(CAT[m.category])}</dd><dt>${m.category==='programmee'?'Type':'Motif'}</dt><dd>${nr(m.motif)}</dd><dt>Créée le</dt><dd>${fDTs(m.createdAt)} par ${esc(pname(m.createdBy)||'–')}</dd>
    ${m.plannedAt?`<dt>Début planifié</dt><dd>${fLong(m.plannedAt)}</dd><dt>Durée théorique</dt><dd>${fMin(m.durationMin)}</dd><dt>Temps autorisé pour démarrer</dt><dd>${m.startWindowMin?fMin(m.startWindowMin):'Sans (heure fixe)'}</dd>`:''}
    ${m.tlsAlarmAt?`<dt>Réception alarme TLS</dt><dd>${fDTs(m.tlsAlarmAt)}</dd>`:''}<dt>Réf. commande</dt><dd>${nr(m.orderRef)}</dd><dt>Donneur d’ordre</dt><dd>${nr(partner(m.ordererId||s.ordererId).name)}</dd><dt>Périmètre de détection</dt><dd>${m.perimeterKm||50} km</dd>
    ${m.onsiteDist!=null?`<dt>Distance au site lors de l’arrivée</dt><dd>${fDist(m.onsiteDist)}</dd>`:''}${m.cancelReason?`<dt>Motif d’annulation</dt><dd>${esc(m.cancelReason)}</dd>`:''}</dl>`;
  if(tab==='rapport')body=reportView(m);
  if(tab==='photos')body=`<div class="photos">${(m.photos||[]).map(p=>`<a href="${esc(p.url)}" target="_blank" rel="noopener"><img src="${esc(p.url)}" alt="Photo" loading="lazy"><small>${fDT(p.ts)}</small></a>`).join('')||'<p class="muted">Aucune photo.</p>'}</div><label class="btn sm ghost">Ajouter des photos<input type="file" accept="image/*" multiple hidden data-upm="${m.id}"></label>`;
  if(tab==='parcours'){if(!POSC[m.id]){POSC[m.id]=[];loadTrack(m.id)}const pts=POSC[m.id];body=`<div id="trackmap" class="midmap"></div><p class="muted small">${pts.length} position(s) enregistrée(s) pendant la mission.</p>`;afterRender(()=>trackMap(m,pts))}
  if(tab==='rondes')body=(m.checkpoints||[]).length?`<table class="tbl"><thead><tr><th>Point de contrôle</th><th>Heure</th><th>Position</th></tr></thead><tbody>${m.checkpoints.map(c=>`<tr><td>${esc(c.name||c.point)}</td><td>${fDTs(c.ts)}</td><td>${c.lat?`<a target="_blank" rel="noopener" href="https://www.google.com/maps?q=${c.lat},${c.lng}">voir</a>`:'–'}</td></tr>`).join('')}</tbody></table>${courseCheck(m)}`:'<p class="muted">Aucun point de contrôle scanné.</p>'+courseCheck(m);
  if(tab==='historique')body=`<ul class="hist">${(EVC[m.id]||[]).map(e=>`<li><b>${fDTs(e.ts)}</b> ${esc(e.label)}</li>`).join('')||'<li class="muted">Chargement…</li>'}</ul>`;
  return `<div class="phead row"><button class="btn ghost" data-act="back" aria-label="Retour">←</button>
   <div><h1>${m.category==='programmee'?ic('cal',24):m.category==='technique'?ic('tool',24):ic('car',24)} ${esc(missionTitle(m))}</h1><span class="badge st2">${m.category==='programmee'?'Type':'Motif'} : ${esc(m.motif||'–')}</span> ${stBadge(m)} ${isLate(m)?'<span class="badge bad">En retard</span>':''}</div><span class="sp"></span>
   ${dd('Actions',[canAct&&[m.agentId?'Réaffecter / désaffecter':'Affecter à un agent','assign',`data-id="${m.id}"`],m.status==='a_valider'&&['Valider et clôturer le rapport','validate',`data-id="${m.id}"`],canAct&&m.agentId&&m.status==='affectee'&&['Passer « En route »','forceSt',`data-id="${m.id}" data-s="en_route"`],canAct&&m.agentId&&['affectee','en_route'].includes(m.status)&&['Passer « Sur place »','forceSt',`data-id="${m.id}" data-s="sur_place"`],canAct&&m.agentId&&['en_route','sur_place'].includes(m.status)&&['Terminer la mission','forceSt',`data-id="${m.id}" data-s="terminee"`],['Dupliquer en nouvelle mission','dupM',`data-id="${m.id}"`],m.category!=='immediate'&&canAct&&['Modifier la planification','editPlan',`data-id="${m.id}"`],canAct&&['Annuler','cancelM',`data-id="${m.id}"`],isAdmin()&&['Supprimer','delM',`data-id="${m.id}"`]])}
   ${dd('Rapport',[['Télécharger le rapport (PDF)','repPdf',`data-id="${m.id}"`],['Envoyer le rapport','repSend',`data-id="${m.id}"`],['Modifier le rapport','repEdit',`data-id="${m.id}"`]])}</div>
  <div class="mgrid">
   <div class="card pad"><ul class="timeline">${tl.map(([l,t,x])=>`<li class="${t?'on':''}"><b>${l}</b><span>${t?fDTs(t):'—'}</span>${x&&t?`<em class="badge st2">${esc(x)}</em>`:''}</li>`).join('')}</ul></div>
   <div class="mcol">
    <div class="card pad"><h3>Informations du site</h3>${s.id?`<dl class="kv"><dt>N° Télétransmetteur</dt><dd>${nr(s.teletrans)}</dd><dt>Nom</dt><dd><a href="#/site/${s.id}/resume">${esc(s.name)}</a></dd><dt>Adresse</dt><dd>${nr(s.address)}${s.lat?` · <a target="_blank" rel="noopener" href="https://www.google.com/maps?q=${s.lat},${s.lng}">carte</a>`:''}</dd><dt>Moyens d’accès</dt><dd>${S.access.filter(a=>a.siteId===s.id&&a.active!==false).map(a=>`<span class="badge st2">${esc(a.kind)}</span>`).join(' ')||'<span class="muted">Non renseigné</span>'}</dd>${m.systemId?`<dt>Système</dt><dd>${esc(sys(m.systemId).kind)} · ${esc(sys(m.systemId).name||'')} ${sys(m.systemId).teletrans?'· '+esc(sys(m.systemId).teletrans):''}</dd>`:''}</dl>`:'<p class="muted">Site supprimé.</p>'}</div>
    <div class="card pad"><h3>${m.category==='technique'?'Technicien intervenant':'Guard intervenant'}</h3>${ag.id?`<div class="person"><span class="av big" style="background:${ucolor(ag.id)}">${esc(initials(pname(ag.id)))}</span><div><b>${esc(pname(ag.id))}</b><br><span class="muted">${esc(ROLEL[ag.role]||'')}</span>${ag.phone?`<br><a href="tel:${esc(ag.phone)}">${esc(ag.phone)}</a>`:''}<br>${dispoBadge(ag)}</div></div>`:`<p class="muted">Aucun agent affecté.</p>${canAct?`<button class="btn orange sm" data-act="assign" data-id="${m.id}">Affecter</button>`:''}`}</div>
    <div class="card"><div class="tabs">${tabs.map(([k,l])=>`<button class="tab ${tab===k?'on':''}" data-act="mtab" data-id="${k}">${l}</button>`).join('')}</div><div class="pad">${body}</div></div>
    <div class="card pad"><h3>Client final &amp; contacts</h3>${actorsBlock(s,m)}</div>
   </div></div>`};
A.mtab=k=>{F.mtab=k;rerender()};
function actorsBlock(s,m){const rows=[];const add=(id,role)=>{const p=partner(id);if(p.id)rows.push(`<div class="actor"><b>${esc(p.name)}</b><small>${role}${p.phone?` · <a href="tel:${esc(p.phone)}">${esc(p.phone)}</a>`:''}${p.email?' · '+esc(p.email):''}</small></div>`)};
  add(s.clientId,'Client');add(s.tlsId,'Télésurveilleur (TLS)');add((m&&m.ordererId)||s.ordererId,'Donneur d’ordre');
  for(const c of s.contacts||[])rows.push(`<div class="actor"><b>${esc(c.name)}</b><small>${esc(c.role||'Contact client')}${c.phone?` · <a href="tel:${esc(c.phone)}">${esc(c.phone)}</a>`:''}${c.email?' · '+esc(c.email):''}${c.rep?' · reçoit les rapports':''}</small></div>`);
  rows.push(`<div class="actor"><b>${esc(S.settings.companyName||'Cefia Sécurité')}</b><small>Administrateur créateur${S.settings.companyPhone?' · '+esc(S.settings.companyPhone):''}</small></div>`);
  return rows.join('')}
function courseCheck(m){const cs=S.courses.filter(c=>c.siteId===m.siteId);if(!cs.length)return '';const done=new Set((m.checkpoints||[]).map(c=>c.point));
  return cs.map(c=>`<h4>${esc(c.name)}</h4><ul class="checks">${(c.points||[]).map(p=>`<li class="${done.has(p.id)?'ok':'ko'}">${done.has(p.id)?'✔':'✘'} ${esc(p.name)}</li>`).join('')}</ul>`).join('')}
function trackMap(m,pts){if(!window.L||!$('#trackmap'))return;const mp=L.map('trackmap');L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'© OpenStreetMap'}).addTo(mp);
  const s=site(m.siteId),b=[];if(s.lat!=null&&s.lat!==''){L.marker([s.lat,s.lng]).addTo(mp).bindTooltip(esc(s.name));b.push([s.lat,s.lng])}
  if(pts.length){const ll=pts.map(p=>[p.lat,p.lng]);L.polyline(ll,{color:'#f06d27',weight:4}).addTo(mp);pts.forEach(p=>L.circleMarker([p.lat,p.lng],{radius:4,color:'#22428b'}).addTo(mp).bindTooltip(fDTs(p.ts)));b.push(...ll)}
  for(const c of m.checkpoints||[])if(c.lat){L.circleMarker([c.lat,c.lng],{radius:6,color:'#2e9e5b',fillOpacity:.9}).addTo(mp).bindTooltip(`${esc(c.name)} · ${fT(c.ts)}`);b.push([c.lat,c.lng])}
  if(b.length)mp.fitBounds(b,{padding:[30,30],maxZoom:16});else mp.setView([48.86,2.35],10)}
document.addEventListener('change',async e=>{const id=e.target.dataset&&e.target.dataset.upm;if(!id)return;const files=[...e.target.files];if(!files.length)return;toast('Envoi des photos…');const m=mission(id);const ph=[...(m.photos||[])];
  for(const f of files){const url=await upload(f,'missions/'+id);if(url)ph.push({url,ts:new Date().toISOString(),by:uid})}await save('missions',{photos:ph},id,{queue:isField()});toast('Photos ajoutées')});
A.editMemos=id=>{const m=mission(id);modal('Mémos de la mission',fld('Mémo agent',txa('memoAgent',m.memoAgent))+fld('Mémo COGI / PC',txa('memoCogi',m.memoCogi))+fld('Mémo client',txa('memoClient',m.memoClient)),{submit:async o=>{await save('missions',o,id)}})};
A.forceSt=(id,b)=>{const s=b.dataset.s;confirmBox(`Passer la mission au statut « ${ST[s][0]} » à la place de l’agent ?`,async()=>{await save('missions',{status:s},id);toast('Statut mis à jour')},{danger:false})};
A.validate=id=>confirmBox('Valider le rapport et clôturer la mission ?',async()=>{await save('missions',{status:'cloturee'},id);toast('Mission clôturée');setTimeout(()=>A.repSend(id),300)},{danger:false,label:'Valider et clôturer'});
A.cancelM=id=>modal('Annuler la mission',fld('Motif d’annulation',txa('reason','',{rows:2})),{danger:true,submitLabel:'Annuler la mission',submit:async o=>{await save('missions',{status:'annulee',cancelReason:o.reason},id);toast('Mission annulée')}});
A.delM=id=>confirmBox('Supprimer définitivement cette mission et son historique ?',async()=>{if(await del('missions',id)){toast('Mission supprimée');go('#/missions')}},{label:'Supprimer'});
A.dupM=id=>{const m=mission(id);if(m.category==='technique')return go(`#/techniques/planifier?site=${m.siteId}`);if(m.category==='programmee')return A.newEvent(null,null,null,{siteId:m.siteId,motif:m.motif});go(`#/missions/lancer?site=${m.siteId}`)};

/* ================= rapport : affichage, saisie, PDF, envoi ================= */
function answerText(q,v){if(v==null||v==='')return '';if(q.type==='oui_non')return v===true||v==='oui'?'Oui':v===false||v==='non'?'Non':String(v);if(Array.isArray(v))return v.join(', ');return String(v)}
function reportView(m){const md=modelFor(m),a=m.answers||{};const qs=md.questions||[];
  const has=qs.some(q=>a[q.id]!=null&&a[q.id]!=='')||m.agentReport||m.synthesis;
  if(!has)return `<p class="muted">Le rapport n’a pas encore été rempli par l’agent.</p><button class="btn sm ghost" data-act="repEdit" data-id="${m.id}">Remplir le rapport</button>`;
  return `<p class="muted small">Modèle : ${esc(md.name)}</p><table class="tbl qa"><thead><tr><th>Questions</th><th>Réponses</th></tr></thead><tbody>
   ${qs.map(q=>{const v=a[q.id];const t=answerText(q,v);return `<tr><td>${esc(q.label)}</td><td>${q.type==='oui_non'&&t?`<span class="badge ${t==='Oui'?'ok':'no'}">${t}</span>`:esc(t)||'<span class="muted">–</span>'}</td></tr>`}).join('')}
   <tr><td>Rapport de l’agent</td><td>${nl2br(m.agentReport)||'<span class="muted">–</span>'}</td></tr>
   <tr><td>Synthèse pour le centre de télésurveillance</td><td>${nl2br(m.synthesis)||'<span class="muted">–</span>'}</td></tr></tbody></table>`}
function reportForm(m){const md=modelFor(m),a=m.answers||{};
  return (md.questions||[]).map(q=>{const v=a[q.id],n='q_'+q.id;
    if(q.type==='oui_non')return fld(esc(q.label),`<div class="seg big"><label><input type="radio" name="${n}" value="oui" ${v===true||v==='oui'?'checked':''}> Oui</label><label><input type="radio" name="${n}" value="non" ${v===false||v==='non'?'checked':''}> Non</label></div>`);
    if(q.type==='choix')return fld(esc(q.label),sel(n,q.options||[],v,{empty:'—'}));
    if(q.type==='multi')return fld(esc(q.label),`<div class="checks2">${(q.options||[]).map(o=>`<label class="chk"><input type="checkbox" data-multi name="${n}" value="${esc(o)}" ${(Array.isArray(v)?v:[]).includes(o)?'checked':''}> ${esc(o)}</label>`).join('')}</div>`);
    if(q.type==='nombre')return fld(esc(q.label),inp(n,v,{type:'number'}));
    return fld(esc(q.label),txa(n,v,{rows:2}))}).join('')
  +fld('Rapport de l’agent *',txa('agentReport',m.agentReport,{rows:5,req:true,ph:'Déroulé de l’intervention, constatations, actions réalisées…'}))
  +fld('Synthèse pour le centre de télésurveillance',txa('synthesis',m.synthesis||'',{rows:2,ph:'Ex. : Aucune anomalie constatée'}))}
function collectReport(m,o){const md=modelFor(m),ans={};for(const q of md.questions||[]){let v=o['q_'+q.id];if(q.type==='oui_non')v=v==='oui'?true:v==='non'?false:null;if(q.type==='multi')v=v||[];ans[q.id]=v}
  return{answers:ans,agentReport:o.agentReport,synthesis:o.synthesis,reportModelId:md.id||null}}
A.repEdit=id=>{const m=mission(id);modal(`Rapport · mission n° ${m.num}`,reportForm(m),{wide:true,submit:async o=>{await save('missions',collectReport(m,o),id);toast('Rapport enregistré')}})};
A.repSend=async id=>{const m=mission(id),s=site(m.siteId),to=recipients(m);
  modal('Envoyer le rapport',`<p>Le rapport PDF va être téléchargé, puis votre messagerie s’ouvrira avec le message prêt. <b>Joignez le PDF</b> au message avant de l’envoyer.</p>
   ${fld('Destinataires',inp('to',to.join(', '),{ph:'adresse@exemple.fr, …'}),{hint:'Destinataires automatiques : client, télésurveilleur, donneur d’ordre et contacts « reçoit les rapports » de la fiche site, et adresses de Ma société.'})}`,
   {submitLabel:'Télécharger le PDF et écrire le message',submit:async o=>{await A.repPdf(id);
     const subj=`Rapport ${CAT[m.category].toLowerCase()} n° ${m.num} – ${s.name||''}`;
     const body=`Bonjour,\n\nVeuillez trouver ci-joint le rapport de la mission n° ${m.num}.\n\nSite : ${s.name||''} (${s.teletrans||'–'})\nAdresse : ${s.address||''}\n${m.category==='programmee'?'Type':'Motif'} : ${m.motif||''}\nArrivée sur site : ${fDT(m.onsiteAt)}${mDelay(m)!=null?` (délai ${fMin(mDelay(m))})`:''}\nFin de mission : ${fDT(m.doneAt)}\nAgent : ${pname(m.agentId)}\n\nSynthèse : ${m.synthesis||'–'}\n\nCordialement,\n${S.settings.companyName||'Cefia Sécurité'}\n${S.settings.companyPhone||''}`;
     setTimeout(()=>{location.href=`mailto:${String(o.to||'').replace(/\s+/g,'')}?subject=${encodeURIComponent(subj)}&body=${encodeURIComponent(body)}`},600);
     await save('missions',{reportSentAt:new Date().toISOString()},id,{quiet:true})}})};

/* ================= planning des missions programmées ================= */
const MONTHS=['janvier','février','mars','avril','mai','juin','juillet','août','septembre','octobre','novembre','décembre'];
const WD=['Lun.','Mar.','Mer.','Jeu.','Ven.','Sam.','Dim.'];
const mondayOf=d=>{const x=dayStart(d);x.setDate(x.getDate()-((x.getDay()+6)%7));return x};
function planned(from,to,{cats=['programmee'],agent=''}={}){return S.missions.filter(m=>m.plannedAt&&cats.includes(m.category)&&m.status!=='annulee'&&Date.parse(m.plannedAt)>=from&&Date.parse(m.plannedAt)<to&&(!agent||(agent==='none'?!m.agentId:m.agentId===agent))).sort((a,b)=>Date.parse(a.plannedAt)-Date.parse(b.plannedAt))}
const evChip=m=>`<a class="ev ${m.agentId?'':'free'} ${m.category==='technique'?'tech':''}" href="#/mission/${m.id}" style="${m.agentId?`border-left-color:${ucolor(m.agentId)}`:''}" title="${esc(`${fT(m.plannedAt)} · ${site(m.siteId).name||''} · ${m.motif||''}${m.agentId?' · '+pname(m.agentId):' · non affectée'}`)}"><b>${fT(m.plannedAt)}</b> ${esc(site(m.siteId).name||'')} <small>${esc(m.motif||'')}${m.agentId?' · '+esc(initials(pname(m.agentId))):''}</small>${['cloturee','a_valider'].includes(m.status)?' ✔':''}</a>`;
V.planning=r=>{const mode=F.calMode||'mois';const d=F.calD?new Date(F.calD):new Date();const ag=F.calAg||'';const cats=F.calTech?['programmee','technique']:['programmee'];
  let title='',grid='';
  if(mode==='mois'){const first=new Date(d.getFullYear(),d.getMonth(),1),start=mondayOf(first),end=addD(start,42);const evs=planned(start.getTime(),end.getTime(),{cats,agent:ag});title=`${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
    grid=`<div class="cal month">${WD.map(w=>`<div class="cwd">${w}</div>`).join('')}${Array.from({length:42},(_,i)=>{const day=addD(start,i),k=ymd(day),list=evs.filter(m=>ymd(m.plannedAt)===k);
      return `<div class="cday ${day.getMonth()!==d.getMonth()?'out':''} ${k===ymd(new Date())?'today':''}"><button class="cnum" data-act="newEvent" data-id="${k}" title="Créer un événement ce jour">${day.getDate()}</button>${list.slice(0,4).map(evChip).join('')}${list.length>4?`<button class="link small" data-act="calDay" data-id="${k}">+ ${list.length-4} autre(s)</button>`:''}</div>`}).join('')}</div>`}
  else if(mode==='semaine'){const start=mondayOf(d),evs=planned(start.getTime(),addD(start,7).getTime(),{cats,agent:ag});title=`Semaine du ${start.toLocaleDateString('fr-FR',{day:'numeric',month:'long',year:'numeric'})}`;
    grid=`<div class="cal week">${Array.from({length:7},(_,i)=>{const day=addD(start,i),k=ymd(day),list=evs.filter(m=>ymd(m.plannedAt)===k);return `<div class="wcol ${k===ymd(new Date())?'today':''}"><button class="wh" data-act="calDay" data-id="${k}">${WD[i]} ${day.getDate()}</button>${list.map(evChip).join('')||'<span class="muted small">—</span>'}<button class="link small" data-act="newEvent" data-id="${k}">+ Ajouter</button></div>`}).join('')}</div>`}
  else{const start=dayStart(d),evs=planned(start.getTime(),addD(start,1).getTime(),{cats,agent:ag});title=fD(start);
    grid=`<div class="cal day">${Array.from({length:24},(_,h)=>{const list=evs.filter(m=>new Date(m.plannedAt).getHours()===h);return `<div class="hrow"><span class="hh">${pad(h)}:00</span><div class="hev">${list.map(evChip).join('')}</div></div>`}).join('')}</div>`}
  return `<div class="phead row"><h1>${ic('cal',26)} Planning des évènements planifiés</h1><span class="sp"></span><a class="btn" href="#/affectation">${ic('user',16)} Affecter</a><button class="btn orange" data-act="newEvent">${ic('plus',16)} Créer un évènement</button></div>
  <div class="card pad"><div class="row wrap gap"><span class="muted small">Fuseau horaire : Europe/Paris · Planning de la société : ${esc(S.settings.companyName||'')}</span><span class="sp"></span>
   <select data-f="calAg">${opts([['','Tous les agents'],['none','Non affectés'],...fieldUsers().map(p=>[p.id,pname(p.id)])],ag)}</select>
   <label class="chk"><input type="checkbox" data-f="calTech" ${F.calTech?'checked':''}> Interventions techniques</label></div>
   <div class="calbar"><button class="btn ghost sm" data-act="calNav" data-id="0" title="Aujourd’hui">Aujourd’hui</button><button class="btn ghost sm" data-act="calNav" data-id="-1" aria-label="Précédent">‹</button><button class="btn ghost sm" data-act="calNav" data-id="1" aria-label="Suivant">›</button>
    <h2>${esc(title)}</h2><span class="sp"></span><div class="seg">${[['mois','Mois'],['semaine','Semaine'],['jour','Jour']].map(([v,l])=>`<label><input type="radio" name="cm" data-f="calMode" value="${v}" ${mode===v?'checked':''}> ${l}</label>`).join('')}</div>
    <button class="btn ghost sm" data-act="myPlanning">Mon planning</button></div>
   ${grid}</div>`};
A.calNav=n=>{n=+n;const mode=F.calMode||'mois';let d=F.calD?new Date(F.calD):new Date();if(!n)d=new Date();else if(mode==='mois')d=new Date(d.getFullYear(),d.getMonth()+n,1);else d=addD(d,n*(mode==='semaine'?7:1));F.calD=d.toISOString();
  const from=addD(d,-40).getTime();if(from<rangeLoaded){rangeLoaded=from;loadMissionsRange(from,Date.now()+400*864e5).then(render)}render()};
A.calDay=k=>{F.calMode='jour';F.calD=new Date(k+'T12:00').toISOString();render()};
A.myPlanning=()=>{F.calAg=uid;render()};

/* création d'un évènement programmé (avec récurrence) */
A.newEvent=(day,b,e,pre={})=>{const d=day&&/^\d{4}-/.test(day)?day:ymd(new Date());const tech=pre.category==='technique';
  modal('Créer un évènement programmé',`<div class="grid2">
   <div>${fld('Site *',sitePicker('siteId',pre.siteId||''))}
    ${fld('Type d’évènement programmé *',sel('motif',settingsList('missionTypes'),pre.motif||'',{empty:'Choisir le type',req:true}))}
    ${fld('Réf. cde mission / intervention',inp('orderRef',''))}
    ${fld('Mémo agent (à l’intention de l’intervenant)',txa('memoAgent','',{rows:2}))}
    ${fld('Mémo COGI',txa('memoCogi','',{rows:2}))}${fld('Mémo client',txa('memoClient','',{rows:2}))}
    ${fld('Périmètre de détection de l’agent',`<input type="range" name="perimeterKm" min="1" max="100" value="50" oninput="this.nextElementSibling.textContent=this.value+' km'"><b>50 km</b>`)}</div>
   <div><div class="note">Attention, <b>la durée minimum d’un évènement est de 30 min.</b> La prestation sera lancée et pourra être réalisée à la date et l’heure de début de l’évènement.</div>
    ${fld('Date et heure du début de l’évènement *',inp('start',`${d}T${pre.time||'20:00'}`,{type:'datetime-local',req:true}))}
    ${fld('Durée théorique de réalisation (minutes, minimum 30) *',inp('durationMin',pre.durationMin||30,{type:'number',req:true,attrs:'min="30" step="5"'}))}
    ${fld('Temps autorisé pour démarrer l’évènement *',`<div class="seg"><label><input type="radio" name="win" value="0" checked> Sans (démarrage à heure fixe)</label><label><input type="radio" name="win" value="1"> Avec (délai pour le démarrer)</label></div>`)}
    ${fld('Délai pour démarrer (minutes)',inp('startWindowMin',60,{type:'number',attrs:'min="0" step="5"'}))}
    ${fld('Agent',sel('agentId',agentsOnly().map(p=>[p.id,pname(p.id)]),'',{empty:'— Affecter plus tard —'}))}
    ${fld('Récurrence',sel('rec',[['none','Aucune (une seule fois)'],['daily','Tous les jours'],['weekdays','Du lundi au vendredi'],['weekly','Chaque semaine, les jours cochés']],'none'))}
    <div class="checks2">${WD.map((w,i)=>`<label class="chk"><input type="checkbox" data-multi name="days" value="${(i+1)%7}"> ${w}</label>`).join('')}</div>
    ${fld('Jusqu’au (inclus)',inp('until',ymd(addD(new Date(d),30)),{type:'date'}))}</div></div>`,
   {wide:true,submitLabel:'Créer l’évènement',submit:async o=>{if(!o.siteId)return toast('Choisissez un site dans la liste'),false;if((o.durationMin||0)<30)return toast('Durée minimum : 30 minutes'),false;
     const start=new Date(o.start);if(isNaN(start))return toast('Date de début invalide'),false;const until=o.until?new Date(o.until+'T23:59'):start;
     const dates=[];if(o.rec==='none')dates.push(start);else for(let x=new Date(start);x<=until&&dates.length<366;x=addD(x,1)){const wd=x.getDay();
       if(o.rec==='daily'||(o.rec==='weekdays'&&wd>0&&wd<6)||(o.rec==='weekly'&&(o.days||[]).includes(String(wd))))dates.push(new Date(x))}
     if(!dates.length)return toast('Aucune date ne correspond à la récurrence choisie'),false;
     const series=dates.length>1?uuid():null;
     const rows=dates.map(dt=>toDB({id:uuid(),category:'programmee',siteId:o.siteId,motif:o.motif,orderRef:o.orderRef,memoAgent:o.memoAgent,memoCogi:o.memoCogi,memoClient:o.memoClient,perimeterKm:+o.perimeterKm||50,plannedAt:dt.toISOString(),durationMin:o.durationMin,startWindowMin:o.win==='1'?(o.startWindowMin||0):0,agentId:o.agentId||null,seriesId:series}));
     const{data,error}=await sb.from('missions').insert(rows).select();if(error){toast('Refusé : '+frErr(error));return false}applyLocal('missions',data);render();toast(`${rows.length} évènement(s) créé(s)`)}})};
A.editPlan=id=>{const m=mission(id);const series=m.seriesId?S.missions.filter(x=>x.seriesId===m.seriesId&&!['cloturee','annulee'].includes(x.status)&&Date.parse(x.plannedAt)>=Date.parse(m.plannedAt)):[];
  modal('Modifier la planification',`${fld('Date et heure de début',inp('start',localInput(m.plannedAt||Date.now()),{type:'datetime-local',req:true}))}${fld('Durée théorique (minutes)',inp('durationMin',m.durationMin||30,{type:'number',attrs:'min="30"'}))}${fld('Délai pour démarrer (minutes, 0 = heure fixe)',inp('startWindowMin',m.startWindowMin||0,{type:'number'}))}
   ${fld(m.category==='technique'?'Motif':'Type',sel('motif',m.category==='technique'?settingsList('techMotifs'):settingsList('missionTypes'),m.motif))}
   ${series.length>1?`<label class="chk"><input type="checkbox" name="all"> Appliquer l’heure, la durée et le type aux ${series.length} évènements suivants de la série</label>`:''}`,
   {submit:async o=>{const st=new Date(o.start);if(o.all&&series.length>1){const h=st.getHours(),mi=st.getMinutes();for(const x of series){const dt=new Date(x.plannedAt);dt.setHours(h,mi,0,0);await save('missions',{plannedAt:dt.toISOString(),durationMin:o.durationMin,startWindowMin:o.startWindowMin,motif:o.motif},x.id,{quiet:true})}toast('Série modifiée')}
     else{await save('missions',{plannedAt:st.toISOString(),durationMin:o.durationMin,startWindowMin:o.startWindowMin,motif:o.motif},id);toast('Planification modifiée')}}})};

/* ================= affectation des évènements planifiés ================= */
V.affectation=()=>{const d=F.affD||ymd(new Date()),f=F.affF||'tous',start=new Date(d+'T00:00');
  let list=planned(start.getTime(),addD(start,1).getTime(),{cats:['programmee','technique']});
  if(f==='affectes')list=list.filter(m=>m.agentId);if(f==='non')list=list.filter(m=>!m.agentId);
  const st=T.aff=T.aff||{sel:new Set()};const ags=agentsOnly();
  return `<div class="phead row"><h1>${ic('user',26)} Affectation des évènements planifiés</h1><span class="sp"></span><a class="btn" href="#/planning">${ic('cal',16)} Planning</a></div>
  <div class="affgrid"><div class="card pad">
   <div class="row wrap gap"><label class="fld inl"><span>Jour</span><input type="date" data-f="affD" value="${esc(d)}"></label>
    <button class="btn ghost sm" data-act="affNav" data-id="-1">‹</button><button class="btn ghost sm" data-act="affNav" data-id="0">Aujourd’hui</button><button class="btn ghost sm" data-act="affNav" data-id="1">›</button>
    <div class="seg">${[['affectes','Affectés'],['non','Non affectés'],['tous','Tous']].map(([v,l])=>`<label><input type="radio" name="af" data-f="affF" value="${v}" ${f===v?'checked':''}> ${l}</label>`).join('')}</div></div>
   <h2>${esc(fD(start))}</h2>
   <p class="muted small">Cochez des évènements puis cliquez sur un agent à droite pour les lui affecter, ou choisissez directement l’agent sur chaque ligne.</p>
   <div class="afflist">${list.map(m=>`<div class="affrow ${m.agentId?'':'free'}" style="${m.agentId?`border-left-color:${ucolor(m.agentId)}`:''}"><input type="checkbox" data-affsel value="${m.id}" ${st.sel.has(m.id)?'checked':''} aria-label="Sélectionner">
     <span class="hh">${fT(m.plannedAt)}</span><a class="grow" href="#/mission/${m.id}"><b>${esc(site(m.siteId).name||'–')}</b> <small>(${esc(site(m.siteId).teletrans||'')}) · ${esc(m.motif||'')} · ${fMin(m.durationMin)}${m.category==='technique'?' · technique':''}</small></a>
     ${['cloturee','a_valider','en_route','sur_place'].includes(m.status)?stBadge(m):`<select data-assign="${m.id}" aria-label="Agent">${opts(ags.map(p=>[p.id,pname(p.id)]),m.agentId,'— Non affecté —')}</select>`}</div>`).join('')||'<p class="muted pad">Aucun évènement ce jour.</p>'}</div></div>
  <div class="card pad agpanel"><h3>Agents</h3><p class="muted small">${st.sel.size} évènement(s) sélectionné(s)</p>
   ${ags.map(p=>{const n=planned(start.getTime(),addD(start,1).getTime(),{cats:['programmee','technique'],agent:p.id}).length;return `<button class="agbtn" data-act="affTo" data-id="${p.id}"><span class="av" style="background:${ucolor(p.id)}">${esc(initials(pname(p.id)))}</span><span class="grow"><b>${esc(pname(p.id))}</b><small>${n} évènement(s) ce jour</small></span>${dispoBadge(p)}</button>`}).join('')||'<p class="muted">Aucun agent actif.</p>'}</div></div>`};
document.addEventListener('change',e=>{if(e.target.dataset.affsel==null)return;const st=T.aff;e.target.checked?st.sel.add(e.target.value):st.sel.delete(e.target.value);rerender()});
A.affNav=n=>{n=+n;F.affD=n?ymd(addD(new Date((F.affD||ymd(new Date()))+'T12:00'),n)):ymd(new Date());T.aff&&T.aff.sel.clear();render()};
A.affTo=async id=>{const ids=[...(T.aff||{sel:new Set()}).sel];if(!ids.length)return toast('Cochez d’abord des évènements à gauche');for(const i of ids)await save('missions',{agentId:id},i,{quiet:true});T.aff.sel.clear();toast(`${ids.length} évènement(s) affecté(s) à ${pname(id)}`);render()};

/* ================= interventions techniques ================= */
V.techniques=r=>{if(r.a==='planifier')return techForm(r);
  const list=filterMissions('t',S.missions.filter(m=>m.category==='technique')).sort((a,b)=>Date.parse(b.createdAt)-Date.parse(a.createdAt));
  const cols=[{label:'Date de création',sv:r=>r.createdAt,r:m=>fLong(m.createdAt)},{label:'Date planifiée',sv:r=>r.plannedAt,r:m=>fLong(m.plannedAt)},{label:'Arrivée sur site',sv:r=>r.onsiteAt||'',r:m=>m.onsiteAt?fLong(m.onsiteAt):'–'},
    {label:'N°',k:'num',r:m=>`<a href="#/mission/${m.id}">${esc(m.num||'…')}</a>`},{label:'N° télétransmetteur du site',r:m=>esc(site(m.siteId).teletrans||'')},{label:'Nom',sv:r=>site(r.siteId).name,r:m=>esc(site(m.siteId).name||'–')},
    {label:'Adresse',r:m=>esc(site(m.siteId).address||'')},{label:'Statut',sv:r=>r.status,r:m=>stBadge(m)},{label:'Motif',k:'motif'},{label:'Technicien',sv:r=>pname(r.agentId),r:m=>esc(pname(m.agentId)||'–')},
    {label:'Nom du système',r:m=>esc(sys(m.systemId).name||'')},{label:'N° télétransmetteur du système',r:m=>esc(sys(m.systemId).teletrans||'')},{label:'Type de système',r:m=>esc(sys(m.systemId).kind||'')}];
  return `<div class="phead row"><h1>${ic('tool',26)} Liste des interventions techniques</h1><span class="sp"></span><a class="btn orange" href="#/techniques/planifier">${ic('plus',16)} Planifier une intervention</a>${dd('Exporter',[['Exporter en CSV (Excel)','expTech']])}</div>
  ${missionFilters('t',false)}
  <div class="card"><div class="selbar">${dd('Actions',[['Affecter la sélection','assignSel','data-id="tech"'],['Annuler la sélection','cancelSel','data-id="tech"'],isAdmin()&&['Supprimer la sélection','delSel','data-id="tech"']],{cls:'btn sm'})}</div>${table('tech',cols,list,{select:true,rowAttr:m=>`data-href="#/mission/${m.id}" class="click"`})}</div>`};
A.expTech=()=>{const list=filterMissions('t',S.missions.filter(m=>m.category==='technique'));csv(`interventions-techniques-${ymd(new Date())}.csv`,['N°','Créée le','Planifiée le','Arrivée','Fin','Site','N° télétransmetteur','Adresse','Statut','Motif','Technicien','Système','Type de système','N° télétransmetteur système','Rapport'],
  list.map(m=>{const s=site(m.siteId),y=sys(m.systemId);return[m.num,fDT(m.createdAt),fDT(m.plannedAt),fDT(m.onsiteAt),fDT(m.doneAt),s.name,s.teletrans,s.address,ST[m.status][0],m.motif,pname(m.agentId),y.name,y.kind,y.teletrans,m.agentReport]}))};
function techForm(r){const pre=r.qs.get('site')||'';
  afterRender(()=>{const f=$('#techf');if(!f)return;
    const fill=s=>{f.querySelector('[name=systemId]').innerHTML=opts(S.systems.filter(x=>x.siteId===s.id).map(x=>[x.id,`${x.kind} · ${x.name||''} ${x.teletrans?'('+x.teletrans+')':''}`]),'','— Aucun système précis —')};
    if(pre)fill(site(pre));f.addEventListener('picked',e=>fill(e.detail));
    f.onsubmit=async e=>{e.preventDefault();const o=formObj(f);if(!o.siteId)return toast('Choisissez un site dans la liste');if(!f.reportValidity())return;
      const m=await save('missions',{category:'technique',siteId:o.siteId,systemId:o.systemId||null,motif:o.motif,agentId:o.agentId||null,plannedAt:new Date(o.start).toISOString(),durationMin:o.durationMin||60,orderRef:o.orderRef,memoAgent:o.memoAgent,memoCogi:o.memoCogi});
      if(m){toast(`Intervention n° ${m.num} planifiée`);go('#/mission/'+m.id)}}});
  return `<div class="phead row"><button class="btn ghost" data-act="back">←</button><h1>Je crée et je planifie une intervention technique</h1></div>
  <form id="techf" class="grid2" novalidate><div class="card pad"><h3>Intervention</h3>
   ${fld('Site *',sitePicker('siteId',pre))}${fld('Système concerné',`<select name="systemId"><option value="">— Aucun système précis —</option></select>`)}
   ${fld('Motif *',sel('motif',settingsList('techMotifs'),'',{empty:'Choisir le motif',req:true}))}${fld('Réf. commande',inp('orderRef',''))}</div>
   <div class="card pad"><h3>Planification</h3>${fld('Date et heure *',inp('start',`${ymd(addD(new Date(),1))}T09:00`,{type:'datetime-local',req:true}))}${fld('Durée prévue (minutes)',inp('durationMin',60,{type:'number',attrs:'min="15" step="15"'}))}
   ${fld('Technicien',sel('agentId',S.profiles.filter(p=>['technicien','agent','admin','exploitant'].includes(p.role)&&p.active!==false).sort((a,b)=>(a.role==='technicien'?0:1)-(b.role==='technicien'?0:1)).map(p=>[p.id,`${pname(p.id)} (${ROLEL[p.role]})`]),'',{empty:'— Affecter plus tard —'}))}
   ${fld('Mémo technicien',txa('memoAgent','',{rows:3}))}${fld('Mémo COGI / PC',txa('memoCogi','',{rows:2}))}</div>
   <div class="span2 right"><button class="btn big orange">Planifier l’intervention</button></div></form>`}

/* ================= sites : liste ================= */
V.sites=r=>{if(r.a==='nouveau'){location.replace('#/sites');setTimeout(()=>A.newSite(),200);return null}
  if(r.a==='importer')return importView();if(r.a==='groupes')return groupsView();
  let list=S.sites;const v=norm(F.sq||'');
  if(v)list=list.filter(s=>norm(`${s.name} ${s.teletrans} ${s.address} ${s.clientCode} ${s.tags}`).includes(v));
  if(F.sg)list=list.filter(s=>s.groupId===F.sg);if(F.sc)list=list.filter(s=>s.clientId===F.sc);
  if(F.se)list=list.filter(s=>F.se==='actif'?s.active!==false:s.active===false);
  const cols=[{label:'N° télétransmetteur',k:'teletrans',r:s=>`<a href="#/site/${s.id}/resume">${esc(s.teletrans||'–')}</a>`},{label:'Nom',k:'name',r:s=>`<a href="#/site/${s.id}/resume">${esc(s.name)}</a>`},{label:'Adresse',k:'address'},
    {label:'Client',sv:r=>partner(r.clientId).name,r:s=>esc(partner(s.clientId).name||'')},{label:'Groupe',sv:r=>group(r.groupId).name,r:s=>s.groupId?`<span class="tag" style="background:${esc(group(s.groupId).color||'#22428b')}">${esc(group(s.groupId).name)}</span>`:''},
    {label:'Date de création',sv:r=>r.createdAt,r:s=>fLong(s.createdAt)},{label:'État',sv:r=>r.active!==false,r:s=>s.active===false?'<span class="badge no">Inactif</span>':'<span class="badge ok">Actif</span>'}];
  return `<div class="phead row"><h1>${ic('site',26)} Liste des sites</h1><span class="sp"></span><button class="btn orange" data-act="newSite">${ic('plus',16)} Créer un site</button>
    <a class="btn" href="#/sites/importer">Importer</a><a class="btn" href="#/sites/groupes">Gérer les groupes de sites</a>${dd('Exporter',[['Exporter en CSV (Excel)','expSites']])}</div>
  <div class="filters"><input type="search" data-f="sq" value="${esc(F.sq||'')}" placeholder="Rechercher (nom, n° télétransmetteur, adresse, code client, tags)">
   <select data-f="sg">${opts([['','Tous les groupes'],...S.groups.map(g=>[g.id,g.name])],F.sg||'')}</select>
   <select data-f="sc">${opts([['','Tous les clients'],...S.partners.filter(p=>p.kind==='client').map(p=>[p.id,p.name])],F.sc||'')}</select>
   <select data-f="se">${opts([['','Tous les états'],['actif','Actifs'],['inactif','Inactifs']],F.se||'')}</select></div>
  <div class="card"><div class="selbar">${dd('Actions',[['Activer la sélection','sitesAct','data-id="1"'],['Désactiver la sélection','sitesAct','data-id="0"'],['Changer de groupe','sitesGroup'],isAdmin()&&['Supprimer la sélection','sitesDel']],{cls:'btn sm'})}</div>
  ${table('sites',cols,list,{select:true,rowAttr:s=>`data-href="#/site/${s.id}/resume" class="click"`})}</div>`};
A.expSites=()=>csv(`sites-${ymd(new Date())}.csv`,['N° télétransmetteur','Nom','Adresse','Latitude','Longitude','Type','Groupe','Client','Télésurveilleur','Donneur d’ordre','Code client','Réf. commande','Tags','Ronde extérieure','Ronde intérieure','Consignes','Infos d’accès','Infos issues','Délai max (min)','État'],
  S.sites.map(s=>[s.teletrans,s.name,s.address,s.lat,s.lng,s.stype,group(s.groupId).name,partner(s.clientId).name,partner(s.tlsId).name,partner(s.ordererId).name,s.clientCode,s.orderRef,s.tags,s.rondeExt==null?'':s.rondeExt?'Oui':'Non',s.rondeInt==null?'':s.rondeInt?'Oui':'Non',s.instructions,s.accessInfo,s.issuesInfo,s.maxArrival,s.active===false?'Inactif':'Actif']));
A.sitesAct=async v=>{const ids=selected('sites');if(!ids.length)return toast('Sélectionnez des sites');for(const i of ids)await save('sites',{active:v==='1'},i,{quiet:true});T.sites.sel.clear();toast('Sites mis à jour')};
A.sitesGroup=()=>{const ids=selected('sites');if(!ids.length)return toast('Sélectionnez des sites');modal('Changer de groupe',fld('Groupe',sel('groupId',S.groups.map(g=>[g.id,g.name]),'',{empty:'— Aucun groupe —'})),{submit:async o=>{for(const i of ids)await save('sites',{groupId:o.groupId||null},i,{quiet:true});T.sites.sel.clear();toast('Groupe modifié')}})};
A.sitesDel=()=>{const ids=selected('sites');if(!ids.length)return toast('Sélectionnez des sites');confirmBox(`Supprimer définitivement ${ids.length} site(s) avec leurs systèmes, moyens d’accès et parcours ? Les missions passées restent dans l’historique.`,async()=>{for(const i of ids)await del('sites',i,{quiet:true});T.sites.sel.clear();toast('Sites supprimés')},{label:'Supprimer'})};

/* formulaire principal d'un site */
function siteMainForm(s={}){return `<div class="grid2">
  ${fld('Nom du site *',inp('name',s.name,{req:true}))}${fld('N° télétransmetteur',inp('teletrans',s.teletrans,{ph:'Plusieurs : séparés par des virgules'}))}
  ${fld('Adresse',inp('address',s.address,{ph:'N°, rue, code postal, ville'}),{cls:'span2',hint:'La position GPS est calculée automatiquement depuis l’adresse (modifiable dans « Informations de reconnaissance »).'})}
  ${fld('Type de site',sel('stype',settingsList('siteTypes'),s.stype,{empty:'Type inconnu'}))}${fld('Groupe de sites',sel('groupId',S.groups.map(g=>[g.id,g.name]),s.groupId,{empty:'— Aucun —'}))}
  ${fld('Client',sel('clientId',S.partners.filter(p=>p.active!==false).map(p=>[p.id,p.name]),s.clientId,{empty:'— Aucun —'}))}${fld('Télésurveilleur (TLS)',sel('tlsId',S.partners.filter(p=>p.active!==false).map(p=>[p.id,p.name]),s.tlsId,{empty:'— Aucun —'}))}
  ${fld('Donneur d’ordre',sel('ordererId',S.partners.filter(p=>p.active!==false).map(p=>[p.id,p.name]),s.ordererId,{empty:'— Aucun —'}))}${fld('Code client',inp('clientCode',s.clientCode))}
  ${fld('Réf. commande',inp('orderRef',s.orderRef))}${fld('Tags',inp('tags',s.tags,{ph:'Ex. : VIP, chantier, nuit'}))}
  ${fld('Délai maximum d’arrivée (minutes)',inp('maxArrival',s.maxArrival,{type:'number',ph:'30'}))}${fld('Périmètre de présence sur site (mètres)',inp('perimeter',s.perimeter??300,{type:'number'}),{hint:'Distance maximale entre l’agent et le site pour valider « Arrivé sur site ».'})}
  </div>`}
const cleanSite=o=>({name:o.name,teletrans:o.teletrans,address:o.address,stype:o.stype,groupId:o.groupId||null,clientId:o.clientId||null,tlsId:o.tlsId||null,ordererId:o.ordererId||null,clientCode:o.clientCode,orderRef:o.orderRef,tags:o.tags,maxArrival:o.maxArrival,perimeter:o.perimeter});
A.newSite=()=>modal('Créer un site',siteMainForm(),{wide:true,submitLabel:'Créer le site',submit:async o=>{const row=cleanSite(o);if(row.address){const g=await geocode(row.address);if(g)Object.assign(row,g)}
  const s=await save('sites',row);if(s){toast('Site créé');go(`#/site/${s.id}/resume`)}else return false}});

/* import CSV */
function importView(){return `<div class="phead row"><button class="btn ghost" data-act="back">←</button><h1>Importer des sites</h1></div>
  <div class="card pad"><p>Préparez un fichier Excel avec une ligne par site, puis enregistrez-le au format <b>CSV (séparateur point-virgule)</b> : Fichier › Enregistrer sous › « CSV (séparateur : point-virgule) ».</p>
  <p>Colonnes reconnues (la première ligne doit contenir les titres) : <b>Nom</b> (obligatoire), N° télétransmetteur, Adresse, Code postal, Ville, Type, Groupe, Client, Télésurveilleur, Code client, Réf. commande, Tags, Consignes, Infos d’accès, Latitude, Longitude, Délai max.</p>
  <div class="row wrap gap"><button class="btn ghost" data-act="csvModel">Télécharger le modèle</button><label class="btn">Choisir le fichier CSV<input type="file" accept=".csv,text/csv,text/plain" hidden id="impfile"></label>
   <label class="chk"><input type="checkbox" id="impgeo" checked> Calculer la position GPS depuis l’adresse (≈ 1 seconde par site)</label></div>
  <div id="impprev"></div></div>`}
A.csvModel=()=>csv('modele-import-sites.csv',['Nom','N° télétransmetteur','Adresse','Code postal','Ville','Type','Groupe','Client','Télésurveilleur','Code client','Réf. commande','Tags','Consignes','Infos d’accès','Latitude','Longitude','Délai max'],[['SCI ETOILE','1264','6 rue de l’Amiral Hamelin','75116','Paris','Bureaux','Paris Ouest','GORON SA','GORON SA','','','','Ronde extérieure et intérieure','Clé en pochette 12','','','30']]);
let IMP=[];
document.addEventListener('change',async e=>{if(e.target.id!=='impfile')return;const f=e.target.files[0];if(!f)return;let txt=await f.text();if(/�/.test(txt)){const b=await f.arrayBuffer();txt=new TextDecoder('windows-1252').decode(b)}
  const rows=parseCSV(txt);if(rows.length<2)return toast('Fichier vide ou illisible');const H=rows[0].map(norm);
  const col=(...names)=>H.findIndex(h=>names.some(n=>h.includes(n)));
  const c={name:col('nom'),tt:col('teletrans','transmetteur'),ad:col('adresse'),cp:col('code postal','cp'),ville:col('ville'),type:col('type'),grp:col('groupe'),cli:col('client'),tls:col('telesurv','tls'),cc:col('code client'),ref:col('ref'),tags:col('tag'),cons:col('consigne'),acc:col('acces'),lat:col('latitude','lat'),lng:col('longitude','lng','lon'),max:col('delai')};
  if(c.name<0)return toast('Colonne « Nom » introuvable');
  const g=(r,i)=>i>=0?String(r[i]??'').trim():'';
  IMP=rows.slice(1).map(r=>({name:g(r,c.name),teletrans:g(r,c.tt),address:[g(r,c.ad),[g(r,c.cp),g(r,c.ville)].filter(Boolean).join(' ')].filter(Boolean).join(', '),stype:g(r,c.type),_grp:g(r,c.grp),_cli:c.cli!==c.cc?g(r,c.cli):'',_tls:g(r,c.tls),clientCode:g(r,c.cc),orderRef:g(r,c.ref),tags:g(r,c.tags),instructions:g(r,c.cons),accessInfo:g(r,c.acc),lat:parseFloat(g(r,c.lat).replace(',','.'))||null,lng:parseFloat(g(r,c.lng).replace(',','.'))||null,maxArrival:parseInt(g(r,c.max))||null})).filter(x=>x.name);
  $('#impprev').innerHTML=`<h3>${IMP.length} site(s) prêts à importer</h3><div class="tblwrap"><table class="tbl"><thead><tr><th>Nom</th><th>N° télétransmetteur</th><th>Adresse</th><th>Client</th><th>Groupe</th></tr></thead><tbody>${IMP.slice(0,15).map(x=>`<tr><td>${esc(x.name)}</td><td>${esc(x.teletrans)}</td><td>${esc(x.address)}</td><td>${esc(x._cli)}</td><td>${esc(x._grp)}</td></tr>`).join('')}</tbody></table></div>${IMP.length>15?`<p class="muted">… et ${IMP.length-15} autre(s)</p>`:''}<button class="btn orange big" data-act="doImport">Importer ${IMP.length} site(s)</button><p id="impst" class="muted"></p>`});
A.doImport=async(_,b)=>{b.disabled=true;const geo=$('#impgeo').checked;const findOrMake=async(tbl,name,extra)=>{if(!name)return null;const arr=S[tbl];let x=arr.find(p=>norm(p.name)===norm(name));if(!x)x=await save(tbl,{name,...extra},null,{quiet:true});return x?x.id:null};
  let n=0;for(const x of IMP){$('#impst').textContent=`Import ${n+1} / ${IMP.length}…`;const row={...x};delete row._grp;delete row._cli;delete row._tls;
    row.groupId=await findOrMake('groups',x._grp,{});row.clientId=await findOrMake('partners',x._cli,{kind:'client'});row.tlsId=await findOrMake('partners',x._tls,{kind:'telesurveilleur'});
    if(geo&&row.lat==null&&row.address){const p=await geocode(row.address);if(p)Object.assign(row,p);await new Promise(r=>setTimeout(r,1000))}
    if(await save('sites',row,null,{quiet:true}))n++}
  toast(`${n} site(s) importé(s)`);IMP=[];go('#/sites')};

/* groupes de sites */
function groupsView(){return `<div class="phead row"><button class="btn ghost" data-act="back">←</button><h1>Groupes de sites</h1><span class="sp"></span><button class="btn orange" data-act="editGroup">${ic('plus',16)} Nouveau groupe</button></div>
  <div class="card">${table('groups',[{label:'Groupe',k:'name',r:g=>`<span class="tag" style="background:${esc(g.color||'#22428b')}">${esc(g.name)}</span>`},{label:'Sites',sv:g=>S.sites.filter(s=>s.groupId===g.id).length,r:g=>S.sites.filter(s=>s.groupId===g.id).length},{label:'',r:g=>`<button class="btn sm ghost" data-act="editGroup" data-id="${g.id}">Modifier</button> <button class="btn sm ghost" data-act="delGroup" data-id="${g.id}">Supprimer</button>`}],S.groups)}</div>`}
A.editGroup=id=>{const g=by(S.groups,id);modal(id?'Modifier le groupe':'Nouveau groupe',fld('Nom *',inp('name',g.name,{req:true}))+fld('Couleur',inp('color',g.color||'#22428b',{type:'color'})),{submit:async o=>{await save('groups',o,id||null)}})};
A.delGroup=id=>confirmBox('Supprimer ce groupe ? Les sites ne sont pas supprimés.',async()=>{await del('groups',id)});

/* ================= fiche site ================= */
const STABS=[['resume','Résumé','home'],['infos','Informations générales','list'],['rondes','Parcours de rondes contrôlées','check'],['reconnaissance','Informations de reconnaissance','pin'],['contacts','Rôles sociétés & contacts','user'],['consignes','Consignes & moyens d’accès','book'],['intervenants','Intervenants','user'],['systemes','Systèmes de sécurité','gear'],['missions','Missions de sécurité','car'],['tracabilite','Traçabilité','list']];
V.site=r=>{const s=site(r.a);if(!s.id)return `<div class="card pad">${loaded?'Site introuvable.':'Chargement…'}</div>`;const tab=r.b||'resume';
  const am=S.access.filter(a=>a.siteId===s.id),sy=S.systems.filter(x=>x.siteId===s.id),cs=S.courses.filter(c=>c.siteId===s.id),ms=S.missions.filter(m=>m.siteId===s.id).sort((a,b)=>Date.parse(mStart(b))-Date.parse(mStart(a)));
  let body='';
  if(tab==='resume'){body=`<div class="card pad"><h3>Informations de reconnaissance</h3><dl class="kv"><dt>Type</dt><dd>${nr(s.stype||'Type inconnu')}</dd><dt>Mode de localisation</dt><dd>${s.locMode==='gps'?'Par position GPS':'Par l’adresse géolocalisée (conseillé)'}</dd><dt>Adresse</dt><dd>${nr(s.address)}${s.lat?` · <a target="_blank" rel="noopener" href="https://www.google.com/maps?q=${s.lat},${s.lng}">carte</a>`:' · <span class="badge no">non géolocalisé</span>'}</dd><dt>Information d’accès</dt><dd>${nl2br(s.accessInfo)||nr('')}</dd><dt>Information d’issues</dt><dd>${nl2br(s.issuesInfo)||nr('')}</dd><dt>Notes supplémentaires</dt><dd>${nl2br(s.notes)||nr('')}</dd></dl></div>
    <div class="card pad"><h3>Photos / documents</h3>${docsBlock(s)}</div>
    <div class="card pad"><h3>Moyens d’accès</h3>${am.length?am.map(a=>`<div class="actor"><b>${esc(a.kind)}</b><small>Emplacement : ${esc(a.location||'–')}${a.code?' · code : '+esc(a.code):''}${a.notes?' · '+esc(a.notes):''}${a.active===false?' · inactif':''}</small></div>`).join(''):'<p class="muted">Non renseigné</p>'}</div>
    <div class="card pad"><h3>Historique des missions mobiles de sécurité</h3>${ms.slice(0,6).map(m=>`<div class="actor"><a href="#/mission/${m.id}">${esc(CAT[m.category])} n° ${m.num}</a> ${stBadge(m)}<small>${fDT(mStart(m))} · ${esc(m.motif||'')} · ${esc(pname(m.agentId)||'')}</small></div>`).join('')||'<p class="muted">Aucune mission.</p>'}${ms.length>6?`<a href="#/site/${s.id}/missions">Voir plus</a>`:''}</div>`}
  if(tab==='infos')body=`<div class="card pad"><h3>Informations principales</h3><dl class="kv"><dt>Nom</dt><dd>${esc(s.name)}</dd><dt>N° télétransmetteur</dt><dd>${nr(s.teletrans)}</dd><dt>Type</dt><dd>${nr(s.stype)}</dd><dt>Groupe</dt><dd>${nr(group(s.groupId).name)}</dd><dt>Code client</dt><dd>${nr(s.clientCode)}</dd><dt>Réf. commande</dt><dd>${nr(s.orderRef)}</dd><dt>Tags</dt><dd>${nr(s.tags)}</dd><dt>État</dt><dd>${s.active===false?'<span class="badge no">Inactif</span>':'<span class="badge ok">Actif</span>'}</dd><dt>Créé le</dt><dd>${fDT(s.createdAt)}${s.createdBy?' par '+esc(pname(s.createdBy)):''}</dd></dl></div>
    <div class="card pad"><h3>Personnalisation / organisation</h3><dl class="kv"><dt>Délai maximum d’arrivée</dt><dd>${s.maxArrival?fMin(s.maxArrival):'30 min (par défaut)'}</dd><dt>Périmètre de présence</dt><dd>${s.perimeter||300} m</dd></dl></div>
    <div class="row gap"><button class="btn" data-act="editSite" data-id="${s.id}">Modifier</button><button class="btn ghost" data-act="toggleSite" data-id="${s.id}">${s.active===false?'Activer':'Désactiver'} le site</button><button class="btn ghost" data-act="dupSite" data-id="${s.id}">Dupliquer (utiliser comme modèle)</button>${isAdmin()?`<button class="btn ghost red" data-act="delSite" data-id="${s.id}">Supprimer</button>`:''}</div>`;
  if(tab==='rondes')body=`<div class="card pad"><div class="row"><h3>Parcours de rondes contrôlées</h3><span class="sp"></span><button class="btn sm" data-act="editCourse" data-id="" data-site="${s.id}">${ic('plus',14)} Créer un nouveau parcours</button></div>
    <p class="muted small">Chaque point de contrôle reçoit un code. Imprimez les étiquettes QR et collez-les sur place : l’agent les scanne avec l’appareil photo du téléphone pendant sa ronde (ou saisit le code).</p>
    ${cs.map(c=>`<div class="course"><div class="row"><h4>${esc(c.name)}</h4><span class="sp"></span><button class="btn sm ghost" data-act="printQR" data-id="${c.id}">Imprimer les QR codes</button><button class="btn sm ghost" data-act="editCourse" data-id="${c.id}">Modifier</button><button class="btn sm ghost" data-act="delCourse" data-id="${c.id}">Supprimer</button></div>${c.notes?`<p class="muted">${esc(c.notes)}</p>`:''}
      <ol class="pts">${(c.points||[]).map(p=>`<li><b>${esc(p.name)}</b> <code>${esc(p.code)}</code>${p.consigne?` — ${esc(p.consigne)}`:''}</li>`).join('')||'<li class="muted">Aucun point</li>'}</ol></div>`).join('')||'<p class="muted">Aucun parcours.</p>'}</div>`;
  if(tab==='reconnaissance')body=`<div class="card pad"><h3>Informations de reconnaissance</h3><dl class="kv"><dt>Type</dt><dd>${nr(s.stype)}</dd><dt>Adresse</dt><dd>${nr(s.address)}</dd><dt>Position GPS</dt><dd>${s.lat?`${(+s.lat).toFixed(5)}, ${(+s.lng).toFixed(5)}`:nr('')}</dd><dt>Information d’accès</dt><dd>${nl2br(s.accessInfo)||nr('')}</dd><dt>Information d’issues</dt><dd>${nl2br(s.issuesInfo)||nr('')}</dd><dt>Notes supplémentaires</dt><dd>${nl2br(s.notes)||nr('')}</dd></dl>
    <div id="smap" class="midmap"></div><div class="row gap wrap"><button class="btn" data-act="editReco" data-id="${s.id}">Modifier</button><button class="btn ghost" data-act="geoSite" data-id="${s.id}">Recalculer la position depuis l’adresse</button><button class="btn ghost" data-act="hereSite" data-id="${s.id}">Utiliser ma position actuelle</button></div><p class="muted small">Astuce : touchez la carte pour placer le site précisément.</p></div>
    <div class="card pad"><h3>Photos / documents</h3>${docsBlock(s,true)}</div>`;
  if(tab==='contacts')body=`<div class="card pad"><h3>Rôles sociétés</h3><dl class="kv"><dt>Client</dt><dd>${nr(partner(s.clientId).name)}</dd><dt>Télésurveilleur (TLS)</dt><dd>${nr(partner(s.tlsId).name)}</dd><dt>Donneur d’ordre</dt><dd>${nr(partner(s.ordererId).name)}</dd></dl><button class="btn sm ghost" data-act="editSite" data-id="${s.id}">Modifier les rôles</button></div>
    <div class="card pad"><div class="row"><h3>Contacts du site</h3><span class="sp"></span><button class="btn sm" data-act="editContact" data-id="${s.id}" data-i="-1">${ic('plus',14)} Ajouter un contact</button></div>
    ${(s.contacts||[]).map((c,i)=>`<div class="actor"><b>${esc(c.name)}</b><small>${esc(c.role||'')}${c.phone?` · <a href="tel:${esc(c.phone)}">${esc(c.phone)}</a>`:''}${c.email?' · '+esc(c.email):''}${c.rep?' · <span class="badge ok">reçoit les rapports</span>':''}${c.urgent?' · <span class="badge st2">à appeler en urgence</span>':''}</small><span class="sp"></span><button class="btn sm ghost" data-act="editContact" data-id="${s.id}" data-i="${i}">Modifier</button></div>`).join('')||'<p class="muted">Aucun contact.</p>'}</div>`;
  if(tab==='consignes')body=`<div class="card pad"><h3>Consignes</h3><dl class="kv"><dt>Ronde extérieure</dt><dd>${badgeYN(s.rondeExt)}</dd><dt>Ronde intérieure</dt><dd>${badgeYN(s.rondeInt)}</dd><dt>Consignes supplémentaires</dt><dd>${nl2br(s.instructions)||nr('')}</dd></dl><button class="btn sm" data-act="editConsignes" data-id="${s.id}">Modifier les consignes</button></div>
    <div class="card pad"><div class="row"><h3>Gestion des moyens d’accès</h3><span class="sp"></span><button class="btn sm" data-act="editAccess" data-site="${s.id}">${ic('plus',14)} Ajouter un moyen d’accès</button></div>
    ${table('am-'+s.id,[{label:'Pochette',k:'pouch'},{label:'Type d’accès',k:'kind'},{label:'Marque',k:'brand'},{label:'Référence',k:'ref'},{label:'Plomb',k:'seal'},{label:'Emplacement',k:'location'},{label:'Code',k:'code'},{label:'Observations',k:'notes'},{label:'Photos',r:a=>[a.photo,a.placePhoto].filter(Boolean).map(u=>`<a href="${esc(u)}" target="_blank" rel="noopener"><img class="thumb" src="${esc(u)}" alt=""></a>`).join('')},{label:'Actif',r:a=>a.active===false?'<span class="badge no">Non</span>':'<span class="badge ok">Oui</span>'},{label:'Actions',r:a=>`<button class="btn sm ghost" data-act="editAccess" data-id="${a.id}" data-site="${s.id}">Modifier</button> <button class="btn sm ghost" data-act="delAccess" data-id="${a.id}">Supprimer</button>`}],am)}</div>`;
  if(tab==='intervenants'){const ids=new Set(s.agents||[]);body=`<div class="card pad"><h3>Intervenants habilités</h3><p class="muted small">Les agents cochés peuvent consulter la fiche du site dans l’application, même sans mission en cours (utile pour les agents réguliers du site).</p>
    <form id="intf">${agentsOnly().map(p=>`<label class="aitem"><input type="checkbox" data-multi name="agents" value="${p.id}" ${ids.has(p.id)?'checked':''}><span class="av" style="background:${ucolor(p.id)}">${esc(initials(pname(p.id)))}</span><span class="grow"><b>${esc(pname(p.id))}</b><small>${esc(ROLEL[p.role])}</small></span></label>`).join('')||'<p class="muted">Aucun agent.</p>'}<button class="btn" data-act="saveInterv" data-id="${s.id}">Enregistrer</button></form></div>`}
  if(tab==='systemes')body=`<div class="card pad"><div class="row"><h3>Systèmes de sécurité</h3><span class="sp"></span><button class="btn sm" data-act="editSystem" data-site="${s.id}">${ic('plus',14)} Ajouter un système</button></div>
    ${table('sy-'+s.id,[{label:'Type',k:'kind'},{label:'Nom',k:'name'},{label:'Réf. cde système',k:'ref'},{label:'N° télétransmetteur',k:'teletrans'},{label:'Temporaire',r:x=>x.temporary?'Oui':'Non'},{label:'Marque',k:'brand'},{label:'Modèle',k:'model'},{label:'Informations techniques',k:'techInfo'},{label:'Actions',r:x=>`<a class="btn sm ghost" href="#/techniques/planifier?site=${s.id}">Planifier une intervention</a> <button class="btn sm ghost" data-act="editSystem" data-id="${x.id}" data-site="${s.id}">Modifier</button> <button class="btn sm ghost" data-act="delSystem" data-id="${x.id}">Supprimer</button>`}],sy)}</div>`;
  if(tab==='missions')body=`<div class="card">${table('sm-'+s.id,[{label:'Date',sv:r=>mStart(r),r:m=>fLong(mStart(m))},{label:'N°',k:'num',r:m=>`<a href="#/mission/${m.id}">${m.num}</a>`},{label:'Catégorie',r:m=>esc(CAT[m.category])},{label:'Motif / type',k:'motif'},{label:'Statut',r:m=>stBadge(m)},{label:'Agent',r:m=>esc(pname(m.agentId)||'–')},{label:'Délai',r:m=>fMin(mDelay(m))}],ms,{rowAttr:m=>`data-href="#/mission/${m.id}" class="click"`})}</div>`;
  if(tab==='tracabilite'){if(!TRC[s.id]){TRC[s.id]=[];loadTrace(s.id)}body=`<div class="card pad"><h3>Traçabilité</h3><ul class="hist"><li><b>${fDTs(s.createdAt)}</b> Création du site${s.createdBy?' par '+esc(pname(s.createdBy)):''}</li>${TRC[s.id].map(e=>`<li><b>${fDTs(e.ts)}</b> Mission n° ${esc(mission(e.missionId).num||'')} · ${esc(e.label)}</li>`).join('')}</ul></div>`}
  if(tab==='reconnaissance')afterRender(()=>siteMap(s));
  return `<div class="phead row"><button class="btn ghost" data-act="back" aria-label="Retour">←</button><h1>${ic('site',26)} ${esc(s.name)}</h1>${s.teletrans?`<span class="badge st2">N° Télétransmetteur ${esc(s.teletrans)}</span>`:''}${s.active===false?'<span class="badge no">Inactif</span>':''}<span class="sp"></span>
   ${dd('Créer une mission',[['Mission immédiate','goLaunch',`data-id="${s.id}"`],['Mission programmée','newEvtSite',`data-id="${s.id}"`],['Intervention technique','goTech',`data-id="${s.id}"`]],{cls:'btn orange'})}</div>
  <div class="sgrid"><nav class="card stabs">${STABS.map(([k,l,i])=>`<a href="#/site/${s.id}/${k}" class="${tab===k?'on':''}">${ic(i,16)} ${l}</a>`).join('')}</nav><div class="scol">${body}</div></div>`};
const TRC={};async function loadTrace(id){const ids=S.missions.filter(m=>m.siteId===id).map(m=>m.id).slice(0,200);if(!ids.length)return;const{data}=await sb.from('mission_events').select('*').in('mission_id',ids).order('ts',{ascending:false}).limit(300);TRC[id]=(data||[]).map(fromDB);scheduleRender()}
A.goLaunch=id=>go(`#/missions/lancer?site=${id}`);A.goTech=id=>go(`#/techniques/planifier?site=${id}`);A.newEvtSite=id=>A.newEvent(null,null,null,{siteId:id});
A.editSite=id=>{const s=site(id);modal('Modifier le site',siteMainForm(s),{wide:true,submit:async o=>{const row=cleanSite(o);if(row.address&&row.address!==s.address&&s.locMode!=='gps'){const g=await geocode(row.address);if(g)Object.assign(row,g)}await save('sites',row,id);toast('Site enregistré')}})};
A.toggleSite=id=>save('sites',{active:site(id).active===false},id);
A.dupSite=async id=>{const s=site(id);const{id:_,createdAt,createdBy,...rest}=s;const n=await save('sites',{...rest,name:s.name+' (copie)',teletrans:''});if(!n)return;
  for(const a of S.access.filter(x=>x.siteId===id)){const{id:__,createdAt:___,...r}=a;await save('access',{...r,siteId:n.id},null,{quiet:true})}
  for(const c of S.courses.filter(x=>x.siteId===id)){const{id:__,createdAt:___,...r}=c;await save('courses',{...r,siteId:n.id,points:(c.points||[]).map(p=>({...p,id:uuid(),code:ptCode()}))},null,{quiet:true})}
  toast('Site dupliqué : complétez le nom et le n° télétransmetteur');go(`#/site/${n.id}/infos`)};
A.delSite=id=>confirmBox('Supprimer définitivement ce site, ses systèmes, moyens d’accès et parcours ?',async()=>{if(await del('sites',id)){toast('Site supprimé');go('#/sites')}},{label:'Supprimer'});
A.editReco=id=>{const s=site(id);modal('Informations de reconnaissance',`${fld('Type',sel('stype',settingsList('siteTypes'),s.stype,{empty:'Type inconnu'}))}${fld('Mode de localisation',sel('locMode',[['adresse','Par l’adresse géolocalisée (conseillé)'],['gps','Par position GPS (saisie manuelle)']],s.locMode||'adresse'))}
  ${fld('Adresse',inp('address',s.address))}<div class="grid2">${fld('Latitude',inp('lat',s.lat,{type:'number',attrs:'step="any"'}))}${fld('Longitude',inp('lng',s.lng,{type:'number',attrs:'step="any"'}))}</div>
  ${fld('Information d’accès',txa('accessInfo',s.accessInfo,{ph:'Portail, digicode, parking, accès véhicule…'}))}${fld('Information d’issues',txa('issuesInfo',s.issuesInfo,{ph:'Issues de secours, sorties…'}))}${fld('Notes supplémentaires',txa('notes',s.notes))}`,
  {wide:true,submit:async o=>{const row={stype:o.stype,locMode:o.locMode,address:o.address,lat:o.lat,lng:o.lng,accessInfo:o.accessInfo,issuesInfo:o.issuesInfo,notes:o.notes};if(o.locMode!=='gps'&&o.address&&(o.address!==s.address||o.lat==null)){const g=await geocode(o.address);if(g)Object.assign(row,g)}await save('sites',row,id)}})};
A.geoSite=async id=>{const s=site(id);if(!s.address)return toast('Renseignez d’abord l’adresse');toast('Recherche de l’adresse…');const g=await geocode(s.address);if(!g)return toast('Adresse introuvable : placez le site en touchant la carte');await save('sites',{...g,locMode:'adresse'},id);toast('Position mise à jour')};
A.hereSite=async id=>{toast('Localisation…');const p=await getPos();if(!p)return toast('Position indisponible');await save('sites',{lat:p.lat,lng:p.lng,locMode:'gps'},id);toast('Position du site enregistrée')};
function siteMap(s){if(!window.L||!$('#smap'))return;const mp=L.map('smap');L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'© OpenStreetMap'}).addTo(mp);let mk=null;
  if(s.lat!=null&&s.lat!==''){mk=L.marker([s.lat,s.lng]).addTo(mp);L.circle([s.lat,s.lng],{radius:s.perimeter||300,color:'#f06d27',weight:1,fillOpacity:.08}).addTo(mp);mp.setView([s.lat,s.lng],16)}else mp.setView([48.86,2.35],10);
  mp.on('click',e=>confirmBox(`Placer le site à cet endroit (${e.latlng.lat.toFixed(5)}, ${e.latlng.lng.toFixed(5)}) ?`,async()=>{await save('sites',{lat:e.latlng.lat,lng:e.latlng.lng,locMode:'gps'},s.id);toast('Position enregistrée')},{danger:false}))}
function docsBlock(s,edit){const docs=s.docs||[];return `<div class="photos">${docs.map((d,i)=>`<div class="doc"><a href="${esc(d.url)}" target="_blank" rel="noopener">${/\.(jpe?g|png|webp|gif)$/i.test(d.url)?`<img src="${esc(d.url)}" alt="" loading="lazy">`:'<span class="file">📄</span>'}<small>${esc(d.name||'Document')}</small></a>${edit?`<button class="x" data-act="delDoc" data-id="${s.id}" data-i="${i}" aria-label="Supprimer">×</button>`:''}</div>`).join('')||'<p class="muted">Non renseigné</p>'}</div>
  <label class="btn sm ghost">Ajouter photos / documents<input type="file" multiple hidden data-updoc="${s.id}"></label>`}
document.addEventListener('change',async e=>{const id=e.target.dataset&&e.target.dataset.updoc;if(!id)return;const files=[...e.target.files];toast('Envoi…');const docs=[...(site(id).docs||[])];
  for(const f of files){const url=await upload(f,'sites/'+id);if(url)docs.push({url,name:f.name,ts:new Date().toISOString()})}await save('sites',{docs},id);toast('Documents ajoutés')});
A.delDoc=(id,b)=>confirmBox('Retirer ce document de la fiche ?',async()=>{const docs=[...(site(id).docs||[])];docs.splice(+b.dataset.i,1);await save('sites',{docs},id)});
A.editContact=(id,b)=>{const s=site(id),i=+b.dataset.i,c=i>=0?s.contacts[i]:{};
  modal(i>=0?'Modifier le contact':'Ajouter un contact',`${fld('Nom *',inp('name',c.name,{req:true}))}${fld('Fonction / rôle',inp('role',c.role,{ph:'Ex. : Responsable du site, gardien'}))}<div class="grid2">${fld('Téléphone',inp('phone',c.phone,{type:'tel'}))}${fld('E-mail',inp('email',c.email,{type:'email'}))}</div>
   <label class="chk"><input type="checkbox" name="rep" ${c.rep?'checked':''}> Reçoit les rapports de mission</label><label class="chk"><input type="checkbox" name="urgent" ${c.urgent?'checked':''}> À appeler en cas d’urgence</label>
   ${i>=0?'<label class="chk"><input type="checkbox" name="_del"> Supprimer ce contact</label>':''}`,
  {submit:async o=>{const list=[...(s.contacts||[])];const{_del,...rest}=o;if(_del)list.splice(i,1);else if(i>=0)list[i]=rest;else list.push(rest);await save('sites',{contacts:list},id)}})};
A.editConsignes=id=>{const s=site(id);modal('Consignes',`${fld('L’agent doit-il réaliser une ronde extérieure ?',yn('rondeExt',s.rondeExt))}${fld('L’agent doit-il réaliser une ronde intérieure ?',yn('rondeInt',s.rondeInt))}${fld('Consignes supplémentaires',txa('instructions',s.instructions,{rows:6}))}`,
  {submit:async o=>{await save('sites',{rondeExt:ynv(o.rondeExt),rondeInt:ynv(o.rondeInt),instructions:o.instructions},id)}})};
A.saveInterv=async id=>{const o=formObj($('#intf'));await save('sites',{agents:o.agents||[]},id);toast('Intervenants enregistrés')};
A.editAccess=(id,b)=>{const a=by(S.access,id),sid=b.dataset.site;
  modal(id?'Modifier le moyen d’accès':'Ajouter un moyen d’accès',`<div class="grid2">${fld('Type d’accès *',sel('kind',['Clé','Badge','Code','Télécommande','Carte','Cadenas','Autre'],a.kind||'Clé'))}${fld('Emplacement',sel('location',['Embarqué','Coffre PC','Boîte à clés sur site','Chez le client','Autre'],a.location||'Embarqué'))}
   ${fld('Pochette',inp('pouch',a.pouch))}${fld('Code (digicode, alarme…)',inp('code',a.code))}${fld('Marque',inp('brand',a.brand))}${fld('Référence',inp('ref',a.ref))}${fld('Plomb (n° de scellé)',inp('seal',a.seal))}
   ${fld('Photo du moyen d’accès',`<input type="file" accept="image/*" name="photoF">`)}${fld('Photo du lieu d’accès',`<input type="file" accept="image/*" name="placeF">`)}</div>${fld('Observations',txa('notes',a.notes))}<label class="chk"><input type="checkbox" name="active" ${a.active!==false?'checked':''}> Actif</label>`,
  {wide:true,submit:async o=>{const{photoF,placeF,...row}=o;if(photoF&&photoF[0])row.photo=await upload(photoF[0],'acces/'+sid);if(placeF&&placeF[0])row.placePhoto=await upload(placeF[0],'acces/'+sid);row.siteId=sid;await save('access',row,id||null)}})};
A.delAccess=id=>confirmBox('Supprimer ce moyen d’accès ?',()=>del('access',id));
A.editSystem=(id,b)=>{const x=by(S.systems,id),sid=b.dataset.site;
  modal(id?'Modifier le système':'Ajouter un système',`<div class="grid2">${fld('Type',sel('kind',['Vidéo','Alarme','Contrôle d’accès','Incendie','Autre'],x.kind||'Alarme'))}${fld('Nom',inp('name',x.name))}${fld('Réf. cde système',inp('ref',x.ref))}${fld('N° télétransmetteur',inp('teletrans',x.teletrans))}
   ${fld('Système temporaire',`<div class="seg"><label><input type="radio" name="temporary" value="oui" ${x.temporary?'checked':''}> Oui</label><label><input type="radio" name="temporary" value="non" ${!x.temporary?'checked':''}> Non</label></div>`)}<span></span>
   ${fld('Marque',inp('brand',x.brand,{ph:'Verisure, Egide, Predetec…'}))}${fld('Modèle',inp('model',x.model))}</div>${fld('Transmissions',txa('trans',(x.transmissions||[]).join('\n'),{rows:2,ph:'Une par ligne : IP, GSM, RTC…'}))}${fld('Informations techniques',txa('techInfo',x.techInfo,{rows:4}))}`,
  {wide:true,submit:async o=>{const{trans,...row}=o;row.temporary=o.temporary==='oui';row.transmissions=lines(trans);row.siteId=sid;await save('systems',row,id||null)}})};
A.delSystem=id=>confirmBox('Supprimer ce système ?',()=>del('systems',id));
const ptCode=()=>'MS-'+Math.random().toString(36).slice(2,8).toUpperCase();
A.editCourse=(id,b)=>{const c=by(S.courses,id),sid=c.siteId||b.dataset.site;
  modal(id?'Modifier le parcours':'Créer un nouveau parcours',`${fld('Nom du parcours *',inp('name',c.name,{req:true}))}${fld('Notes supplémentaires',txa('notes',c.notes,{rows:2}))}
   ${fld('Points de contrôle (un par ligne, dans l’ordre de la ronde)',txa('pts',(c.points||[]).map(p=>p.name+(p.consigne?' | '+p.consigne:'')).join('\n'),{rows:7,ph:'Portail principal | vérifier la fermeture\nQuai n° 3\nLocal TGBT'}),{hint:'Facultatif : ajoutez une consigne après une barre « | ». Les codes des points existants sont conservés.'})}`,
  {wide:true,submit:async o=>{const old=c.points||[];const pts=lines(o.pts).map(l=>{const[n,...cs]=l.split('|');const name=n.trim();const prev=old.find(p=>p.name===name);return{id:prev?prev.id:uuid(),code:prev?prev.code:ptCode(),name,consigne:cs.join('|').trim()}});
    await save('courses',{siteId:sid,name:o.name,notes:o.notes,points:pts},id||null)}})};
A.delCourse=id=>confirmBox('Supprimer ce parcours ?',()=>del('courses',id));
A.printQR=id=>{const c=by(S.courses,id),s=site(c.siteId);const w=window.open('','_blank');if(!w)return toast('Autorisez l’ouverture de fenêtres pour imprimer');
  w.document.write(`<!doctype html><meta charset="utf-8"><title>QR codes – ${esc(c.name)}</title><style>body{font-family:Arial;margin:12mm}.g{display:grid;grid-template-columns:repeat(3,1fr);gap:8mm}.q{border:1px dashed #999;padding:4mm;text-align:center;break-inside:avoid}.q img{width:42mm;height:42mm}h1{font-size:16px}b{display:block;margin-top:2mm}small{color:#555}</style>
  <h1>${esc(s.name)} · ${esc(c.name)}</h1><div class="g">${(c.points||[]).map((p,i)=>`<div class="q"><img src="https://api.qrserver.com/v1/create-qr-code/?size=300x300&data=${encodeURIComponent(p.code)}" alt=""><b>${i+1}. ${esc(p.name)}</b><small>${esc(p.code)} · ManaSystems</small></div>`).join('')}</div><script>setTimeout(()=>print(),1500)<\/script>`);w.document.close()};

/* ================= paramètres ================= */
const PTABS=[['compte','Mon compte','user'],['societe','Ma société','site'],['utilisateurs','Mes utilisateurs','user'],['partenaires','Mes sociétés partenaires','user'],['missions','Mes paramètres de mission','gear'],['modeles','Modèles de rapport','list']];
V.parametres=r=>{const tab=r.a||'compte';if(isField()&&tab!=='compte')return go('#/a-profil'),null;
  let body='';const st=S.settings;
  if(tab==='compte')body=`<div class="card pad"><h3>Mon compte</h3><dl class="kv"><dt>Nom</dt><dd>${nr(ME.fullName)}</dd><dt>E-mail</dt><dd>${esc(ME.email)}</dd><dt>Téléphone</dt><dd>${nr(ME.phone)}</dd><dt>Rôle</dt><dd>${esc(ROLEL[ROLE])}</dd></dl>
    <div class="row gap wrap"><button class="btn" data-act="editMe">Modifier mes informations</button><button class="btn ghost" data-act="pwd">Changer mon mot de passe</button><button class="btn ghost" data-act="logout">Déconnexion</button></div></div>`;
  if(tab==='societe')body=`<div class="card pad"><h3>Ma société</h3><dl class="kv"><dt>Raison sociale</dt><dd>${nr(st.companyName)}</dd><dt>Téléphone (PC)</dt><dd>${nr(st.companyPhone)}</dd><dt>E-mail</dt><dd>${nr(st.companyEmail)}</dd><dt>Adresse</dt><dd>${nr(st.companyAddress)}</dd><dt>SIRET</dt><dd>${nr(st.companySiret)}</dd><dt>Copie des rapports à</dt><dd>${nr(st.reportEmails)}</dd></dl>${isAdmin()?'<button class="btn" data-act="editCompany">Modifier</button>':''}</div>`;
  if(tab==='utilisateurs'){const wait=S.profiles.filter(p=>p.role==='en_attente');
    body=`${wait.length?`<div class="card pad warnbox"><h3>${wait.length} compte(s) en attente de validation</h3>${wait.map(p=>`<div class="actor"><b>${esc(p.fullName||p.email)}</b><small>${esc(p.email)}${p.phone?' · '+esc(p.phone):''} · inscrit le ${fDT(p.createdAt)}</small><span class="sp"></span>${isAdmin()?`<button class="btn sm" data-act="editUser" data-id="${p.id}">Valider et choisir le rôle</button>`:''}</div>`).join('')}</div>`:''}
    <div class="card pad"><div class="row"><h3>Mes utilisateurs</h3><span class="sp"></span><button class="btn sm orange" data-act="inviteUser">${ic('plus',14)} Ajouter un utilisateur</button></div>
    ${table('users',[{label:'Utilisateur',sv:r=>pname(r.id),r:p=>`<span class="av" style="background:${ucolor(p.id)}">${esc(initials(pname(p.id)))}</span> ${esc(pname(p.id))}${p.id===uid?' (vous)':''}`},{label:'Rôle',sv:r=>r.role,r:p=>esc(ROLEL[p.role]||p.role)},{label:'E-mail / téléphone',r:p=>`${esc(p.email)}${p.phone?'<br>'+esc(p.phone):''}`},
      {label:'Carte pro',r:p=>p.cardNo?`${esc(p.cardNo)}${p.cardExp?`<br><small class="${Date.parse(p.cardExp)<Date.now()+60*864e5?'red':'muted'}">exp. ${new Date(p.cardExp).toLocaleDateString('fr-FR')}</small>`:''}`:'–'},{label:'Société',r:p=>esc(partner(p.partnerId).name||S.settings.companyName||'')},
      {label:'État',sv:r=>r.active!==false,r:p=>p.active===false?'<span class="badge no">Inactif</span>':'<span class="badge ok">Actif</span>'},{label:'Disponibilité',r:p=>['agent','technicien'].includes(p.role)?dispoBadge(p):''},
      {label:'',r:p=>isAdmin()?`<button class="btn sm ghost" data-act="editUser" data-id="${p.id}">Modifier</button>`:''}],S.profiles.filter(p=>p.role!=='en_attente'))}</div>`}
  if(tab==='partenaires')body=`<div class="card pad"><div class="row"><h3>Mes sociétés partenaires</h3><span class="sp"></span><button class="btn sm orange" data-act="editPartner">${ic('plus',14)} Ajouter une société</button></div>
    <p class="muted small">Clients, télésurveilleurs (TLS), donneurs d’ordre et sous-traitants. Les tarifs servent au calcul de la facturation.</p>
    ${table('partners',[{label:'Société',k:'name',r:p=>`<b>${esc(p.name)}</b>`},{label:'Rôle',k:'kind',r:p=>esc(PKIND[p.kind]||p.kind)},{label:'Contact',r:p=>esc([p.contact,p.phone,p.email].filter(Boolean).join(' · '))},{label:'Sites',r:p=>S.sites.filter(s=>[s.clientId,s.tlsId,s.ordererId].includes(p.id)).length},{label:'Tarifs HT',r:p=>p.kind==='client'||p.rateImm||p.rateHour?`${eur(p.rateImm)} / mission · ${eur(p.rateHour)} / h · ${eur(p.rateTech)} / interv. tech.`:'–'},{label:'État',r:p=>p.active===false?'<span class="badge no">Inactif</span>':'<span class="badge ok">Actif</span>'},{label:'',r:p=>`<button class="btn sm ghost" data-act="editPartner" data-id="${p.id}">Modifier</button>`}],S.partners)}</div>`;
  if(tab==='missions')body=`<div class="card pad"><h3>Application mobile</h3><p><b>Contrôle automatique de la disponibilité des agents :</b> ${st.dispoAuto?'<span class="badge ok">Activé</span>':'<span class="badge no">Désactivé</span>'}</p><p class="muted small">Activé : un agent qui n’a pas donné de position depuis 30 minutes passe automatiquement « indisponible » et n’apparaît plus sur la carte. Désactivé : le statut reste celui choisi par l’agent dans l’application.</p>
     <h3>Validation des rapports de missions</h3><p>${st.reportValidation==='manuelle'?'<span class="badge st5">Manuelle</span> Les rapports restent « à valider » quand l’agent a terminé : vous pouvez les corriger, puis vous validez la mission pour la clôturer et envoyer le rapport.':'<span class="badge ok">Automatique</span> La mission est clôturée automatiquement dès que l’agent a terminé son rapport.'}</p>
     ${isAdmin()?'<button class="btn" data-act="editMissionSettings">Modifier ces réglages</button>':''}</div>
    <div class="card pad"><h3>Listes</h3><dl class="kv"><dt>Motifs de mission immédiate</dt><dd>${settingsList('motifs').length} motifs</dd><dt>Types de mission programmée</dt><dd>${esc(settingsList('missionTypes').join(', '))}</dd><dt>Motifs d’intervention technique</dt><dd>${esc(settingsList('techMotifs').join(', '))}</dd><dt>Types de site</dt><dd>${esc(settingsList('siteTypes').join(', '))}</dd></dl>${isAdmin()?'<button class="btn" data-act="editLists">Modifier les listes</button>':''}</div>
    <div class="card pad"><h3>Modèle de rapport par défaut</h3><dl class="kv"><dt>Mission immédiate</dt><dd>${nr(model(st.defaultModelImm).name)}</dd><dt>Mission programmée</dt><dd>${nr(model(st.defaultModelProg).name)}</dd><dt>Intervention technique</dt><dd>${nr(model(st.defaultModelTech).name)}</dd></dl>
     <h4>Modèle de rapport par motif de mission immédiate</h4>${mapTable('motifModels',settingsList('motifs'),st.defaultModelImm)}<h4>Modèle de rapport par type de mission programmée</h4>${mapTable('typeModels',settingsList('missionTypes'),st.defaultModelProg)}
     ${isAdmin()?'<button class="btn" data-act="editModelMap">Modifier les modèles par défaut et par motif</button> <a class="btn ghost" href="#/parametres/modeles">Gérer les modèles de rapport</a>':''}</div>`;
  if(tab==='modeles')body=`<div class="card pad"><div class="row"><h3>Modèles de rapport</h3><span class="sp"></span>${isAdmin()?`<button class="btn sm orange" data-act="editModel">${ic('plus',14)} Nouveau modèle</button>`:''}</div>
    <p class="muted small">Un modèle est la liste des questions que l’agent remplit à la fin de sa mission (en plus du « Rapport de l’agent » et de la « Synthèse pour le centre de télésurveillance »).</p>
    ${S.models.map(md=>`<div class="course"><div class="row"><h4>${esc(md.name)}</h4><span class="sp"></span>${isAdmin()?`<button class="btn sm ghost" data-act="editModel" data-id="${md.id}">Modifier</button><button class="btn sm ghost" data-act="dupModel" data-id="${md.id}">Dupliquer</button><button class="btn sm ghost" data-act="delModel" data-id="${md.id}">Supprimer</button>`:''}</div><ol class="pts">${(md.questions||[]).map(q=>`<li>${esc(q.label)} <small class="muted">(${QTYPE[q.type]||q.type}${q.options&&q.options.length?' : '+esc(q.options.join(', ')):''})</small></li>`).join('')}</ol></div>`).join('')}</div>`;
  return `<div class="phead row"><button class="btn ghost" data-act="back">←</button><h1>Paramètres</h1><span class="muted">${esc(S.settings.companyName||'')}</span></div>
  <div class="sgrid"><nav class="card stabs">${PTABS.filter(t=>!isField()||t[0]==='compte').map(([k,l,i])=>`<a href="#/parametres/${k}" class="${tab===k?'on':''}">${ic(i,16)} ${l}</a>`).join('')}</nav><div class="scol">${body}</div></div>`};
const PKIND={client:'Client',telesurveilleur:'Télésurveilleur (TLS)',donneur_ordre:'Donneur d’ordre',sous_traitant:'Sous-traitant',autre:'Autre'};
const QTYPE={oui_non:'Oui / Non',choix:'Choix unique',multi:'Choix multiples',texte:'Texte libre',nombre:'Nombre'};
function mapTable(key,list,def){const map=S.settings[key]||{};const rows=list.filter(x=>map[x]);return rows.length?`<table class="tbl"><thead><tr><th>Motif / type</th><th>Modèle</th></tr></thead><tbody>${rows.map(x=>`<tr><td>${esc(x)}</td><td>${esc(model(map[x]).name||'?')}</td></tr>`).join('')}</tbody></table>`:`<p class="muted small">Tous utilisent le modèle par défaut (${esc(model(def).name||'–')}).</p>`}
A.editMe=()=>modal('Mes informations',fld('Nom et prénom',inp('fullName',ME.fullName,{req:true}))+fld('Téléphone',inp('phone',ME.phone,{type:'tel'})),{submit:async o=>{const r=await save('profiles',o,uid);if(r)Object.assign(ME,o)}});
A.pwd=()=>modal('Changer mon mot de passe',fld('Nouveau mot de passe (8 caractères minimum)',`<input name="p" type="password" minlength="8" required autocomplete="new-password">`)+fld('Confirmer',`<input name="p2" type="password" minlength="8" required autocomplete="new-password">`),
  {submit:async o=>{if(o.p!==o.p2)return toast('Les deux mots de passe sont différents'),false;const{error}=await sb.auth.updateUser({password:o.p});if(error)return toast(frErr(error)),false;toast('Mot de passe modifié')}});
A.editCompany=()=>{const st=S.settings;modal('Ma société',`${fld('Raison sociale',inp('companyName',st.companyName))}<div class="grid2">${fld('Téléphone du PC',inp('companyPhone',st.companyPhone,{type:'tel'}))}${fld('E-mail',inp('companyEmail',st.companyEmail,{type:'email'}))}</div>${fld('Adresse',inp('companyAddress',st.companyAddress))}${fld('SIRET',inp('companySiret',st.companySiret))}${fld('Recevoir une copie de chaque rapport (e-mails séparés par des virgules)',inp('reportEmails',st.reportEmails))}`,
  {submit:async o=>{await save('settings',o,1)}})};
A.editMissionSettings=()=>{const st=S.settings;modal('Paramètres de missions',`${fld('Contrôle automatique de la disponibilité des agents',sel('dispoAuto',[['1','Activé'],['0','Désactivé']],st.dispoAuto?'1':'0'))}${fld('Validation des rapports de missions',sel('reportValidation',[['auto','Automatique'],['manuelle','Manuelle']],st.reportValidation||'auto'))}`,
  {submit:async o=>{await save('settings',{dispoAuto:o.dispoAuto==='1',reportValidation:o.reportValidation},1)}})};
A.editLists=()=>modal('Listes (une valeur par ligne)',`${fld('Motifs de mission immédiate',txa('motifs',settingsList('motifs').join('\n'),{rows:8}))}${fld('Types de mission programmée',txa('missionTypes',settingsList('missionTypes').join('\n'),{rows:6}))}${fld('Motifs d’intervention technique',txa('techMotifs',settingsList('techMotifs').join('\n'),{rows:5}))}${fld('Types de site',txa('siteTypes',settingsList('siteTypes').join('\n'),{rows:5}))}`,
  {wide:true,submit:async o=>{await save('settings',{motifs:lines(o.motifs),missionTypes:lines(o.missionTypes),techMotifs:lines(o.techMotifs),siteTypes:lines(o.siteTypes)},1)}});
A.editModelMap=()=>{const st=S.settings,mods=S.models.map(m=>[m.id,m.name]);const mm=st.motifModels||{},tm=st.typeModels||{};
  modal('Modèles de rapport',`<div class="grid2">${fld('Par défaut : mission immédiate',sel('defaultModelImm',mods,st.defaultModelImm))}${fld('Par défaut : mission programmée',sel('defaultModelProg',mods,st.defaultModelProg))}${fld('Par défaut : intervention technique',sel('defaultModelTech',mods,st.defaultModelTech))}</div>
   <h4>Par motif de mission immédiate</h4><div class="grid2">${settingsList('motifs').map((x,i)=>fld(esc(x),sel('mm_'+i,mods,mm[x],{empty:'— Modèle par défaut —'}))).join('')}</div>
   <h4>Par type de mission programmée</h4><div class="grid2">${settingsList('missionTypes').map((x,i)=>fld(esc(x),sel('tm_'+i,mods,tm[x],{empty:'— Modèle par défaut —'}))).join('')}</div>`,
  {wide:true,submit:async o=>{const m1={},m2={};settingsList('motifs').forEach((x,i)=>{if(o['mm_'+i])m1[x]=o['mm_'+i]});settingsList('missionTypes').forEach((x,i)=>{if(o['tm_'+i])m2[x]=o['tm_'+i]});
    await save('settings',{defaultModelImm:o.defaultModelImm||null,defaultModelProg:o.defaultModelProg||null,defaultModelTech:o.defaultModelTech||null,motifModels:m1,typeModels:m2},1)}})};
A.editModel=id=>{const md=by(S.models,id);const qtxt=(md.questions||[]).map(q=>`${q.label} | ${q.type}${q.options&&q.options.length?' | '+q.options.join(' ; '):''}`).join('\n');
  modal(id?'Modifier le modèle':'Nouveau modèle de rapport',`${fld('Nom du modèle *',inp('name',md.name,{req:true}))}
   ${fld('Questions (une par ligne)',txa('qs',qtxt,{rows:12,ph:'Site correctement fermé ? | oui_non\nÉtat de l’alarme | choix | Armée ; Désarmée ; En défaut\nActions réalisées | multi | Appel client ; Photos\nObservations | texte'}),{hint:'Format : <b>Question | type | options séparées par « ; »</b>. Types : oui_non, choix, multi, texte, nombre.'})}`,
  {wide:true,submit:async o=>{const old=md.questions||[];const qs=lines(o.qs).map((l,i)=>{const[lab,ty,op]=l.split('|').map(x=>(x||'').trim());const type=QTYPE[ty]?ty:'texte';const prev=old.find(q=>q.label===lab);return{id:prev?prev.id:'q'+Date.now().toString(36)+i,label:lab,type,options:op?op.split(';').map(x=>x.trim()).filter(Boolean):[]}}).filter(q=>q.label);
    await save('models',{name:o.name,questions:qs},id||null)}})};
A.dupModel=async id=>{const md=model(id);await save('models',{name:md.name+' (copie)',questions:md.questions})};
A.delModel=id=>confirmBox('Supprimer ce modèle ? Les rapports déjà remplis restent consultables seulement si le modèle existe : préférez le modifier.',()=>del('models',id),{label:'Supprimer'});
A.editUser=id=>{const p=prof(id);modal('Utilisateur : '+(p.fullName||p.email),`<p class="muted">${esc(p.email)}</p>
  <div class="grid2">${fld('Nom et prénom',inp('fullName',p.fullName))}${fld('Téléphone',inp('phone',p.phone,{type:'tel'}))}
  ${fld('Rôle',sel('role',[['agent','Agent de sécurité'],['technicien','Technicien'],['exploitant','Exploitant (PC / opérateur)'],['admin','Administrateur'],['en_attente','En attente (aucun accès)']],p.role==='en_attente'?'agent':p.role,{attrs:p.id===uid?'disabled':''}))}
  ${fld('État',sel('active',[['1','Actif'],['0','Inactif (accès bloqué)']],p.active===false?'0':'1',{attrs:p.id===uid?'disabled':''}))}
  ${fld('Couleur (planning, carte)',inp('color',p.color||ucolor(p.id),{type:'color'}))}${fld('Société (sous-traitant)',sel('partnerId',S.partners.filter(x=>x.kind==='sous_traitant').map(x=>[x.id,x.name]),p.partnerId,{empty:S.settings.companyName||'Ma société'}))}
  ${fld('N° carte professionnelle',inp('cardNo',p.cardNo))}${fld('Expiration de la carte',inp('cardExp',p.cardExp,{type:'date'}))}</div>${fld('Qualifications',inp('quals',p.quals,{ph:'SSIAP 1, cynophile, H0B0…'}))}
  <p class="muted small">Rôles : l’<b>agent</b> et le <b>technicien</b> utilisent l’application terrain ; l’<b>exploitant</b> gère sites, missions et planning ; l’<b>administrateur</b> a en plus les utilisateurs et les paramètres.</p>`,
  {wide:true,submit:async o=>{const row={fullName:o.fullName,phone:o.phone,color:o.color,partnerId:o.partnerId||null,cardNo:o.cardNo,cardExp:o.cardExp||null,quals:o.quals};if(id!==uid){row.role=o.role;row.active=o.active==='1'}await save('profiles',row,id);toast('Utilisateur enregistré')}})};
A.inviteUser=()=>{const link=location.origin+location.pathname;modal('Ajouter un utilisateur',`<ol class="steps"><li>Envoyez ce lien à la personne (ou installez-lui l’application Android) : <div class="copy"><code>${esc(link)}</code></div></li><li>Elle clique sur <b>« Créer un compte »</b> et choisit son mot de passe.</li><li>Son compte apparaît ici, en haut de « Mes utilisateurs », avec le bouton <b>Valider et choisir le rôle</b>.</li></ol>`,
  {submitLabel:'Copier le lien',submit:async()=>{try{await navigator.clipboard.writeText(link);toast('Lien copié')}catch(e){toast(link)}}})};
A.editPartner=id=>{const p=by(S.partners,id);modal(id?'Modifier la société':'Ajouter une société partenaire',`<div class="grid2">${fld('Nom *',inp('name',p.name,{req:true}))}${fld('Rôle',sel('kind',Object.entries(PKIND),p.kind||'client'))}
  ${fld('Contact',inp('contact',p.contact))}${fld('Téléphone',inp('phone',p.phone,{type:'tel'}))}${fld('E-mail (reçoit les rapports)',inp('email',p.email,{type:'email'}))}${fld('Adresse',inp('address',p.address))}
  ${fld('Tarif HT par mission immédiate (€)',inp('rateImm',p.rateImm||0,{type:'number',attrs:'step="0.01"'}))}${fld('Tarif HT de l’heure, missions programmées (€)',inp('rateHour',p.rateHour||0,{type:'number',attrs:'step="0.01"'}))}
  ${fld('Tarif HT par intervention technique (€)',inp('rateTech',p.rateTech||0,{type:'number',attrs:'step="0.01"'}))}${fld('État',sel('active',[['1','Actif'],['0','Inactif']],p.active===false?'0':'1'))}</div>${fld('Notes',txa('notes',p.notes,{rows:2}))}`,
  {wide:true,submit:async o=>{o.active=o.active==='1';await save('partners',o,id||null)}})};

/* ================= main courante ================= */
const LCAT=['Information','Incident','Anomalie','Consigne','Appel','Relève','Alarme','Ronde'];
V['main-courante']=()=>{let list=S.logs;const v=norm(F.lq||'');if(v)list=list.filter(l=>norm(`${l.text} ${site(l.siteId).name} ${pname(l.createdBy)}`).includes(v));if(F.lc)list=list.filter(l=>l.cat===F.lc);if(F.ls)list=list.filter(l=>l.siteId===F.ls);
  return `<div class="phead row"><h1>${ic('book',26)} Main courante</h1><span class="sp"></span><button class="btn orange" data-act="newLog">${ic('plus',16)} Nouvelle entrée</button>${dd('Exporter',[['Exporter en CSV','expLogs'],['Exporter en PDF','pdfLogs']])}</div>
  <div class="filters"><input type="search" data-f="lq" value="${esc(F.lq||'')}" placeholder="Rechercher"><select data-f="lc">${opts([['','Toutes les catégories'],...LCAT.map(x=>[x,x])],F.lc||'')}</select><select data-f="ls">${opts([['','Tous les sites'],...S.sites.map(s=>[s.id,s.name])],F.ls||'')}</select></div>
  <div class="card">${table('logs',[{label:'Date',sv:r=>r.ts,r:l=>fDT(l.ts)},{label:'Catégorie',k:'cat',r:l=>`<span class="badge ${l.cat==='Incident'||l.cat==='Alarme'?'bad':l.cat==='Anomalie'?'st5':'st2'}">${esc(l.cat)}</span>`},{label:'Site',r:l=>l.siteId?`<a href="#/site/${l.siteId}/resume">${esc(site(l.siteId).name||'')}</a>`:''},{label:'Mission',r:l=>l.missionId?`<a href="#/mission/${l.missionId}">n° ${esc(mission(l.missionId).num||'')}</a>`:''},{label:'Texte',r:l=>nl2br(l.text)},{label:'Auteur',r:l=>esc(pname(l.createdBy))},{label:'',r:l=>`<button class="btn sm ghost" data-act="newLog" data-id="${l.id}">Modifier</button>`}],list)}</div>
  <p class="muted small">Les 14 derniers jours sont affichés.</p>`};
A.newLog=id=>{const l=by(S.logs,id);modal(id?'Modifier l’entrée':'Nouvelle entrée de main courante',`<div class="grid2">${fld('Date et heure',inp('ts',localInput(l.ts||Date.now()),{type:'datetime-local',req:true}))}${fld('Catégorie',sel('cat',LCAT,l.cat||'Information'))}</div>${fld('Site',sitePicker('siteId',l.siteId||'',{req:false}))}${fld('Texte *',txa('text',l.text,{rows:5,req:true}))}`,
  {submit:async o=>{await save('logs',{ts:new Date(o.ts).toISOString(),cat:o.cat,siteId:o.siteId||null,text:o.text},id||null)}})};
A.expLogs=()=>csv(`main-courante-${ymd(new Date())}.csv`,['Date','Catégorie','Site','Mission','Texte','Auteur'],S.logs.map(l=>[fDT(l.ts),l.cat,site(l.siteId).name,mission(l.missionId).num,l.text,pname(l.createdBy)]));

/* ================= facturation ================= */
V.facturation=()=>{const mo=F.fm||ymd(new Date()).slice(0,7);const from=new Date(mo+'-01T00:00'),to=new Date(from.getFullYear(),from.getMonth()+1,1);
  if(from.getTime()<rangeLoaded){rangeLoaded=from.getTime();loadMissionsRange(from,Date.now()+400*864e5).then(render)}
  const rows=billing(from,to);const tot=rows.reduce((a,r)=>a+r.ht,0);
  return `<div class="phead row"><h1>${ic('euro',26)} Facturation</h1><span class="sp"></span><label class="fld inl"><span>Mois</span><input type="month" data-f="fm" value="${esc(mo)}"></label>${dd('Exporter',[['Détail des missions (CSV)','expBill'],['Relevés par client (PDF)','pdfBill']])}</div>
  <div class="kpis"><div class="kpi"><b>${eur(tot)}</b><span>total HT du mois</span></div><div class="kpi"><b>${eur(tot*1.2)}</b><span>total TTC (TVA 20 %)</span></div><div class="kpi"><b>${rows.reduce((a,r)=>a+r.list.length,0)}</b><span>missions facturables</span></div></div>
  <div class="card">${table('bill',[{label:'Client',sv:r=>r.name,r:r=>`<b>${esc(r.name)}</b>`},{label:'Missions immédiates',k:'imm'},{label:'Heures programmées',sv:r=>r.hours,r:r=>r.hours.toFixed(2).replace('.',',')+' h'},{label:'Interventions techniques',k:'tech'},{label:'Montant HT',sv:r=>r.ht,r:r=>`<b>${eur(r.ht)}</b>`},{label:'',r:r=>r.id?`<button class="btn sm ghost" data-act="pdfBill" data-id="${r.id}">Relevé PDF</button>`:''}],rows)}</div>
  <p class="muted small">Missions clôturées du mois, regroupées par client de la fiche site. Tarifs : Paramètres › Mes sociétés partenaires. Les missions sans client apparaissent dans « Sans client ».</p>`};
function billing(from,to){const map={};for(const m of S.missions){if(m.status!=='cloturee')continue;const t=Date.parse(mStart(m));if(t<from.getTime()||t>=to.getTime())continue;
  const cid=site(m.siteId).clientId||'';const p=partner(cid);const r=map[cid]=map[cid]||{id:cid,name:p.name||'Sans client',imm:0,hours:0,tech:0,ht:0,list:[]};r.list.push(m);
  if(m.category==='immediate'){r.imm++;r.ht+=+p.rateImm||0}else if(m.category==='technique'){r.tech++;r.ht+=+p.rateTech||0}else{const h=(m.durationMin||mins(m.onsiteAt,m.doneAt)||0)/60;r.hours+=h;r.ht+=h*(+p.rateHour||0)}}
  return Object.values(map).sort((a,b)=>b.ht-a.ht)}
A.expBill=()=>{const mo=F.fm||ymd(new Date()).slice(0,7);const from=new Date(mo+'-01T00:00'),to=new Date(from.getFullYear(),from.getMonth()+1,1);
  csv(`facturation-${mo}.csv`,['Client','N°','Catégorie','Motif / type','Date','Site','Agent','Durée (h)','Montant HT'],billing(from,to).flatMap(r=>r.list.map(m=>{const p=partner(r.id);const h=m.category==='programmee'?(m.durationMin||0)/60:'';const ht=m.category==='immediate'?+p.rateImm||0:m.category==='technique'?+p.rateTech||0:h*(+p.rateHour||0);return[r.name,m.num,CAT[m.category],m.motif,fDT(mStart(m)),site(m.siteId).name,pname(m.agentId),h===''?'':h.toFixed(2).replace('.',','),ht.toFixed(2).replace('.',',')]})))};

/* ================= PDF ================= */
const P=s=>String(s??'').replace(/[’‘]/g,"'").replace(/[“”«»]/g,'"').replace(/[  ]/g,' ').replace(/€/g,'EUR').replace(/[–—]/g,'-').replace(/→/g,'->').replace(/…/g,'...').replace(/[✔]/g,'OK').replace(/[✘]/g,'X').replace(/[^\x00-\xff]/g,'');
let LOGO=null;
async function dataUrl(url){try{const r=await fetch(url,{mode:'cors'});const b=await r.blob();return await new Promise(res=>{const fr=new FileReader();fr.onload=()=>res(fr.result);fr.readAsDataURL(b)})}catch(e){return null}}
async function imgSize(d){return await new Promise(r=>{const i=new Image();i.onload=()=>r([i.width,i.height]);i.onerror=()=>r([4,3]);i.src=d})}
function pdfDoc(title,sub){const{jsPDF}=window.jspdf;const doc=new jsPDF({unit:'mm',format:'a4'});const W=210,M=14;let y=12;
  if(LOGO)doc.addImage(LOGO,'JPEG',M,y,28,18);
  doc.setFont('helvetica','bold');doc.setFontSize(9);doc.setTextColor(34,66,139);const st=S.settings;
  doc.text(P(st.companyName||'Cefia Sécurité'),W-M,y+4,{align:'right'});doc.setFont('helvetica','normal');doc.setTextColor(90);
  [st.companyAddress,st.companyPhone,st.companyEmail,st.companySiret?'SIRET '+st.companySiret:''].filter(Boolean).forEach((l,i)=>doc.text(P(l),W-M,y+8+i*4,{align:'right'}));
  y=36;doc.setDrawColor(240,109,39);doc.setLineWidth(.8);doc.line(M,y,W-M,y);y+=8;
  doc.setTextColor(34,66,139);doc.setFont('helvetica','bold');doc.setFontSize(15);doc.text(P(title),M,y);y+=6;
  if(sub){doc.setFontSize(10);doc.setTextColor(90);doc.setFont('helvetica','normal');doc.text(P(sub),M,y);y+=4}
  const ctx={doc,W,M,y:y+4,
    need(h){if(this.y+h>282){doc.addPage();this.y=16}},
    section(t){this.need(14);doc.setFillColor(34,66,139);doc.rect(M,this.y,W-2*M,7,'F');doc.setTextColor(255);doc.setFont('helvetica','bold');doc.setFontSize(10);doc.text(P(t),M+2,this.y+5);this.y+=10;doc.setTextColor(30);doc.setFont('helvetica','normal')},
    kv(rows,kw=58){doc.setFontSize(9.5);for(const[k,v]of rows){const lines=doc.splitTextToSize(P(v==null||v===''?'-':v),W-2*M-kw-2);const h=Math.max(1,lines.length)*4.6+1.6;this.need(h);
      doc.setFont('helvetica','bold');doc.setTextColor(70);doc.text(P(k),M,this.y+3.6);doc.setFont('helvetica','normal');doc.setTextColor(20);doc.text(lines,M+kw,this.y+3.6);
      doc.setDrawColor(225);doc.setLineWidth(.2);doc.line(M,this.y+h,W-M,this.y+h);this.y+=h+.6}this.y+=3},
    para(t){doc.setFontSize(9.5);const lines=doc.splitTextToSize(P(t||'-'),W-2*M);for(const l of lines){this.need(5);doc.text(l,M,this.y+3.6);this.y+=4.6}this.y+=3},
    foot(){const n=doc.getNumberOfPages();for(let i=1;i<=n;i++){doc.setPage(i);doc.setFontSize(8);doc.setTextColor(140);doc.text(P(`${S.settings.companyName||'Cefia Sécurité'} - ManaSystems - édité le ${fDT(Date.now())}`),M,291);doc.text(`${i} / ${n}`,W-M,291,{align:'right'})}}};
  return ctx}
async function ensureLogo(){if(!LOGO)LOGO=await dataUrl('logo.jpg')}
A.repPdf=async id=>{if(!window.jspdf)return toast('Module PDF indisponible');toast('Préparation du PDF…');await ensureLogo();const m=mission(id),s=site(m.siteId),md=modelFor(m);
  const c=pdfDoc(`Rapport - ${missionTitle(m)}`,`${CAT[m.category]} · ${m.motif||''} · ${ST[m.status][0]}`);
  c.section('Mission');c.kv([['N° de mission',m.num],['Catégorie',CAT[m.category]],[m.category==='programmee'?'Type':'Motif',m.motif],['Réf. commande',m.orderRef],['Donneur d’ordre',partner(m.ordererId||s.ordererId).name],[m.category==='technique'?'Technicien':'Agent intervenant',pname(m.agentId)]].concat(m.systemId?[['Système',`${sys(m.systemId).kind} ${sys(m.systemId).name||''} ${sys(m.systemId).teletrans||''}`]]:[]));
  c.section('Site');c.kv([['Nom',s.name],['N° télétransmetteur',s.teletrans],['Adresse',s.address],['Client',partner(s.clientId).name],['Télésurveilleur',partner(s.tlsId).name]]);
  c.section('Chronologie');c.kv([['Déclenchement',fDTs(m.category==='immediate'?(m.tlsAlarmAt||m.createdAt):m.plannedAt)],['Affectation',fDTs(m.assignedAt)],['Départ (en route)',fDTs(m.enrouteAt)],['Arrivée sur site',fDTs(m.onsiteAt)+(mDelay(m)!=null?`  (délai : ${fMin(mDelay(m))})`:'')],['Fin de mission',fDTs(m.doneAt)],['Clôture',fDTs(m.closedAt)]]);
  c.section(`Rapport (${md.name})`);c.kv((md.questions||[]).map(q=>[q.label,answerText(q,(m.answers||{})[q.id])]),95);
  c.section('Rapport de l’agent');c.para(m.agentReport);
  c.section('Synthèse pour le centre de télésurveillance');c.para(m.synthesis);
  if((m.checkpoints||[]).length){c.section('Rondes contrôlées');c.kv(m.checkpoints.map(k=>[k.name||k.point,fDTs(k.ts)]))}
  const ph=(m.photos||[]).slice(0,8);if(ph.length){c.section(`Photos (${(m.photos||[]).length})`);let x=c.M,lastH=0;for(const p of ph){const d=await dataUrl(p.url);if(!d)continue;const[w,h]=await imgSize(d);const ww=86,hh=Math.min(70,ww*h/w);c.need(hh+8);
      if(x+ww>c.W-c.M+1){x=c.M;c.y+=lastH+8;lastH=0}try{c.doc.addImage(d,'JPEG',x,c.y,ww,hh)}catch(e){}c.doc.setFontSize(8);c.doc.text(P(fDTs(p.ts)),x,c.y+hh+4);lastH=Math.max(lastH,hh);x+=ww+6}c.y+=(lastH||0)+10}
  c.foot();await saveFile(`rapport-mission-${m.num}.pdf`,c.doc.output('blob'))};
A.pdfLogs=async()=>{if(!window.jspdf)return;await ensureLogo();const c=pdfDoc('Main courante',`Édition du ${fDT(Date.now())}`);
  for(const l of S.logs){c.need(16);c.doc.setFont('helvetica','bold');c.doc.setFontSize(9.5);c.doc.text(P(`${fDT(l.ts)} · ${l.cat}${l.siteId?' · '+site(l.siteId).name:''} · ${pname(l.createdBy)}`),c.M,c.y+3.6);c.y+=5;c.doc.setFont('helvetica','normal');c.para(l.text)}
  c.foot();await saveFile(`main-courante-${ymd(new Date())}.pdf`,c.doc.output('blob'))};
A.pdfBill=async id=>{if(!window.jspdf)return;await ensureLogo();const mo=F.fm||ymd(new Date()).slice(0,7);const from=new Date(mo+'-01T00:00'),to=new Date(from.getFullYear(),from.getMonth()+1,1);
  const rows=billing(from,to).filter(r=>!id||r.id===id);if(!rows.length)return toast('Rien à facturer sur ce mois');
  const{jsPDF}=window.jspdf;let first=null;
  for(const r of rows){const p=partner(r.id);const c=first?null:pdfDoc(`Relevé de prestations - ${r.name}`,`Période : ${MONTHS[from.getMonth()]} ${from.getFullYear()}`);
    const ctx=c||first;if(!c){ctx.doc.addPage();ctx.y=16;ctx.doc.setFont('helvetica','bold');ctx.doc.setFontSize(14);ctx.doc.setTextColor(34,66,139);ctx.doc.text(P(`Relevé de prestations - ${r.name}`),ctx.M,ctx.y);ctx.y+=8}first=first||c;
    ctx.section('Client');ctx.kv([['Société',p.name||r.name],['Contact',[p.contact,p.phone,p.email].filter(Boolean).join(' · ')],['Adresse',p.address]]);
    ctx.section('Détail');ctx.kv(r.list.sort((a,b)=>Date.parse(mStart(a))-Date.parse(mStart(b))).map(m=>{const ht=m.category==='immediate'?+p.rateImm||0:m.category==='technique'?+p.rateTech||0:(m.durationMin||0)/60*(+p.rateHour||0);
      return[`${fDT(mStart(m))} n° ${m.num}`,`${CAT[m.category]} · ${m.motif||''} · ${site(m.siteId).name||''}${m.category==='programmee'?` · ${fMin(m.durationMin)}`:''} — ${eur(ht)}`]}),48);
    ctx.section('Total');ctx.kv([['Missions immédiates',`${r.imm} × ${eur(p.rateImm)}`],['Heures programmées',`${r.hours.toFixed(2)} h × ${eur(p.rateHour)}`],['Interventions techniques',`${r.tech} × ${eur(p.rateTech)}`],['Total HT',eur(r.ht)],['TVA 20 %',eur(r.ht*.2)],['Total TTC',eur(r.ht*1.2)]])}
  first.foot();await saveFile(`releve-${mo}${id?'-'+norm(partner(id).name).replace(/[^a-z0-9]+/g,'-'):''}.pdf`,first.doc.output('blob'))};

/* ================= application terrain (agents, techniciens) ================= */
function dispoHead(){const d=dispo(ME);const e=$('#adispo');if(e)e.innerHTML=`${esc(ME.fullName||ME.email)} · <span class="${d==='indisponible'?'red':'green'}">${DISPO[d][0]}</span>`}
const mCard=m=>{const s=site(m.siteId);const km=distM({lat:ME.lastLat,lng:ME.lastLng},s.lat!=null&&s.lat!==''?s:null);
  return `<a class="mcard ${isLate(m)?'late':''}" href="#/mission/${m.id}"><div class="row"><b>${esc(m.category==='technique'?'Intervention technique':m.category==='programmee'?m.motif:'Immédiate · '+(m.motif||''))}</b><span class="sp"></span>${stBadge(m)}</div>
   <div class="big">${esc(s.name||'Site')}</div><div class="muted">${esc(s.address||'')}</div>
   <div class="row small"><span>n° ${esc(m.num||'…')}</span>${m.plannedAt?`<span>· ${fLong(m.plannedAt)}</span>`:`<span>· créée à ${fT(m.createdAt)}</span>`}${km!=null?`<span>· à ${fDist(km)}</span>`:''}</div></a>`};
V.a=()=>{dispoHead();const mine=S.missions.filter(m=>m.agentId===uid);
  const cur=mine.filter(m=>['en_route','sur_place'].includes(m.status)),todo=mine.filter(m=>m.status==='affectee'&&(!m.plannedAt||Date.parse(m.plannedAt)<Date.now()+12*3600e3)).sort((a,b)=>Date.parse(mStart(a))-Date.parse(mStart(b)));
  const free=S.missions.filter(m=>m.status==='non_affectee'&&m.category==='immediate'&&!m.agentId);const done=mine.filter(m=>['cloturee','a_valider'].includes(m.status)).sort((a,b)=>Date.parse(b.doneAt||b.closedAt||0)-Date.parse(a.doneAt||a.closedAt||0)).slice(0,8);
  const d=ME.availability==='disponible';
  return `<div class="dispo ${d?'on':''}"><div><b>${d?'Je suis disponible':'Je suis indisponible'}</b><small>${d?'Vous recevez les missions et votre position est partagée toutes les 2 minutes.':'Vous ne recevez pas de nouvelles missions.'}</small></div><button class="btn ${d?'ghost':'orange'}" data-act="toggleDispo">${d?'Passer indisponible':'Passer disponible'}</button></div>
  ${cur.length?`<h2>En cours</h2>${cur.map(mCard).join('')}`:''}
  <h2>À faire</h2>${todo.map(mCard).join('')||'<p class="muted">Aucune mission à faire pour le moment.</p>'}
  ${free.length?`<h2>Missions disponibles <span class="badge st1">${free.length}</span></h2>${free.map(m=>mCard(m).replace('</a>',`</a><button class="btn orange full" data-act="accept" data-id="${m.id}">Accepter cette mission</button>`)).join('')}`:''}
  ${done.length?`<h2>Terminées récemment</h2>${done.map(mCard).join('')}`:''}`};
V['a-planning']=()=>{dispoHead();const list=S.missions.filter(m=>m.agentId===uid&&m.plannedAt&&!['annulee'].includes(m.status)&&Date.parse(m.plannedAt)>Date.now()-864e5).sort((a,b)=>Date.parse(a.plannedAt)-Date.parse(b.plannedAt));
  const days={};for(const m of list)(days[ymd(m.plannedAt)]=days[ymd(m.plannedAt)]||[]).push(m);
  return `<h2>Mon planning</h2>${Object.entries(days).map(([k,ms])=>`<h3 class="dayh">${fD(k+'T12:00')}</h3>${ms.map(mCard).join('')}`).join('')||'<p class="muted">Aucune mission programmée.</p>'}`};
V['a-mc']=()=>{dispoHead();const mine=S.logs.filter(l=>l.createdBy===uid);
  return `<div class="row"><h2>Main courante</h2><span class="sp"></span><button class="btn orange" data-act="aLog">${ic('plus',16)} Signaler</button></div>
  ${mine.map(l=>`<div class="mcard"><div class="row"><span class="badge st2">${esc(l.cat)}</span><span class="sp"></span><small>${fDT(l.ts)}</small></div>${l.siteId?`<b>${esc(site(l.siteId).name||'')}</b>`:''}<p>${nl2br(l.text)}</p></div>`).join('')||'<p class="muted">Vos signalements apparaîtront ici.</p>'}`};
A.aLog=()=>{const act=myActive();modal('Signaler à la main courante',`${fld('Catégorie',sel('cat',LCAT,'Information'))}${fld('Site',sel('siteId',S.sites.map(s=>[s.id,s.name]),act?act.siteId:'',{empty:'— Aucun —'}))}${fld('Texte *',txa('text','',{rows:5,req:true}))}`,
  {submitLabel:'Envoyer',submit:async o=>{await save('logs',{cat:o.cat,siteId:o.siteId||null,missionId:act?act.id:null,text:o.text,ts:new Date().toISOString()},null,{queue:true});toast('Envoyé au PC')}})};
V['a-profil']=()=>{dispoHead();return `<h2>Mon profil</h2><div class="card pad"><dl class="kv"><dt>Nom</dt><dd>${nr(ME.fullName)}</dd><dt>E-mail</dt><dd>${esc(ME.email)}</dd><dt>Téléphone</dt><dd>${nr(ME.phone)}</dd><dt>Rôle</dt><dd>${esc(ROLEL[ROLE])}</dd>${ME.cardNo?`<dt>Carte professionnelle</dt><dd>${esc(ME.cardNo)}${ME.cardExp?' · exp. '+new Date(ME.cardExp).toLocaleDateString('fr-FR'):''}</dd>`:''}<dt>Dernière position envoyée</dt><dd>${ME.lastSeen?fDT(ME.lastSeen):'–'}</dd></dl>
  <div class="col gap"><button class="btn" data-act="editMe">Modifier mes informations</button><button class="btn ghost" data-act="pwd">Changer mon mot de passe</button><button class="btn ghost" data-act="sendPos">Envoyer ma position maintenant</button>${S.settings.companyPhone?`<a class="btn ghost" href="tel:${esc(S.settings.companyPhone)}">Appeler le PC (${esc(S.settings.companyPhone)})</a>`:''}<button class="btn ghost red" data-act="logout">Déconnexion</button></div></div>
  <p class="muted small center">ManaSystems · ${esc(S.settings.companyName||'Cefia Sécurité')}</p>`};
A.sendPos=async()=>{toast('Localisation…');const p=await sendPosition(true);toast(p?'Position envoyée':'Position indisponible : autorisez la localisation');render()};
A.toggleDispo=async()=>{const v=ME.availability==='disponible'?'indisponible':'disponible';const r=await save('profiles',{availability:v},uid);if(r){ME.availability=v;if(v==='disponible')sendPosition(true)}render()};
A.accept=async id=>{const r=await save('missions',{agentId:uid},id);if(r){beep();toast('Mission acceptée');go('#/mission/'+id)}else{toast('Mission déjà prise par un collègue');loadAll()}};

/* fiche mission côté agent */
function agentMission(m){const s=site(m.siteId),am=S.access.filter(a=>a.siteId===s.id&&a.active!==false),cs=S.courses.filter(c=>c.siteId===s.id),sy=sys(m.systemId);
  const dest=s.lat!=null&&s.lat!==''?`${s.lat},${s.lng}`:encodeURIComponent(s.address||'');const mine=m.agentId===uid;const done=new Set((m.checkpoints||[]).map(c=>c.point));
  const step=m.status;
  let actions='';
  if(!m.agentId&&m.status==='non_affectee')actions=`<button class="btn orange big full" data-act="accept" data-id="${m.id}">Accepter cette mission</button>`;
  else if(mine&&step==='affectee')actions=`<button class="btn orange big full" data-act="goRoute" data-id="${m.id}">Je pars sur la mission</button><button class="btn big full" data-act="onSite" data-id="${m.id}">Je suis déjà sur place</button>`;
  else if(mine&&step==='en_route')actions=`<button class="btn orange big full" data-act="onSite" data-id="${m.id}">Je suis arrivé sur site</button>`;
  else if(mine&&step==='sur_place')actions=`<div class="grid2">${cs.length?`<button class="btn big" data-act="scan" data-id="${m.id}">Scanner un point de ronde</button>`:''}<label class="btn big">Prendre une photo<input type="file" accept="image/*" capture="environment" hidden data-upm="${m.id}"></label></div><button class="btn orange big full" data-act="finish" data-id="${m.id}">Terminer et faire le rapport</button>`;
  else if(['a_valider','cloturee'].includes(step))actions=`<div class="okbox">${ic('check',20)} Mission terminée${step==='a_valider'?' – rapport en attente de validation par le PC':''}.</div>`;
  else if(step==='annulee')actions=`<div class="warnbox pad">Mission annulée${m.cancelReason?' : '+esc(m.cancelReason):''}.</div>`;
  return `<div class="row"><button class="btn ghost sm" data-act="back">← Retour</button><span class="sp"></span>${stBadge(m)}</div>
  <h2>${esc(missionTitle(m))}</h2><p><span class="badge st2">${esc(m.motif||'')}</span> ${m.plannedAt?`<b>${fLong(m.plannedAt)}</b> · durée ${fMin(m.durationMin)}`:`créée à ${fT(m.createdAt)}`}</p>
  ${actions}
  <div class="card pad"><h3>${esc(s.name||'Site')}</h3><p>${esc(s.address||'')}${s.teletrans?`<br><small class="muted">N° télétransmetteur ${esc(s.teletrans)}</small>`:''}</p>
   <div class="row gap"><a class="btn" href="https://www.google.com/maps/dir/?api=1&destination=${dest}" target="_blank" rel="noopener">Itinéraire Google Maps</a>${s.lat!=null&&s.lat!==''?`<a class="btn ghost" href="https://waze.com/ul?ll=${s.lat},${s.lng}&navigate=yes" target="_blank" rel="noopener">Waze</a>`:''}</div></div>
  ${m.memoAgent?`<div class="card pad memo"><h3>Mémo du PC</h3><p>${nl2br(m.memoAgent)}</p></div>`:''}
  <div class="card pad"><h3>Consignes</h3><dl class="kv"><dt>Ronde extérieure</dt><dd>${badgeYN(s.rondeExt)}</dd><dt>Ronde intérieure</dt><dd>${badgeYN(s.rondeInt)}</dd><dt>Consignes</dt><dd>${nl2br(s.instructions)||nr('')}</dd><dt>Accès</dt><dd>${nl2br(s.accessInfo)||nr('')}</dd><dt>Issues</dt><dd>${nl2br(s.issuesInfo)||nr('')}</dd></dl></div>
  <div class="card pad"><h3>Moyens d’accès</h3>${am.map(a=>`<div class="actor"><b>${esc(a.kind)}${a.pouch?' · pochette '+esc(a.pouch):''}</b><small>${esc(a.location||'')}${a.code?' · code <b>'+esc(a.code)+'</b>':''}${a.ref?' · réf. '+esc(a.ref):''}${a.seal?' · plomb '+esc(a.seal):''}${a.notes?' · '+esc(a.notes):''}</small>${a.photo?`<a href="${esc(a.photo)}" target="_blank" rel="noopener"><img class="thumb" src="${esc(a.photo)}" alt=""></a>`:''}</div>`).join('')||'<p class="muted">Non renseigné</p>'}</div>
  ${sy.id?`<div class="card pad"><h3>Système concerné</h3><p><b>${esc(sy.kind)} · ${esc(sy.name||'')}</b><br>${esc([sy.brand,sy.model,sy.teletrans].filter(Boolean).join(' · '))}</p>${sy.techInfo?`<p>${nl2br(sy.techInfo)}</p>`:''}</div>`:''}
  ${cs.length?`<div class="card pad"><h3>Rondes contrôlées</h3>${cs.map(c=>`<h4>${esc(c.name)}</h4><ul class="checks">${(c.points||[]).map(p=>`<li class="${done.has(p.id)?'ok':'ko'}">${done.has(p.id)?'✔':'○'} ${esc(p.name)}${p.consigne?` <small class="muted">— ${esc(p.consigne)}</small>`:''}</li>`).join('')}</ul>`).join('')}</div>`:''}
  ${(m.photos||[]).length?`<div class="card pad"><h3>Photos (${m.photos.length})</h3><div class="photos">${m.photos.map(p=>`<a href="${esc(p.url)}" target="_blank" rel="noopener"><img src="${esc(p.url)}" alt="" loading="lazy"></a>`).join('')}</div></div>`:''}
  <div class="card pad"><h3>Contacts</h3>${actorsBlock(s,m)}</div>
  ${mine&&['en_route','sur_place'].includes(step)?`<button class="btn ghost full" data-act="aLog">Signaler un fait à la main courante</button>`:''}`}
A.goRoute=async id=>{const r=await save('missions',{status:'en_route'},id,{queue:true});sendPosition(true);toast('Bonne route. Le PC est prévenu.');render()};
A.onSite=async id=>{const m=mission(id),s=site(m.siteId);toast('Vérification de votre position…');const p=await getPos();
  const d=p&&s.lat!=null&&s.lat!==''?distM(p,s):null;const lim=s.perimeter||300;
  const doIt=async()=>{await save('missions',{status:'sur_place',onsiteLat:p?p.lat:null,onsiteLng:p?p.lng:null,onsiteDist:d},id,{queue:true});if(p)sb.from('positions').insert({lat:p.lat,lng:p.lng,acc:p.acc,mission_id:id}).then(()=>{},()=>{});toast('Arrivée sur site enregistrée');render()};
  if(!p)return confirmBox('Position GPS indisponible. Confirmer quand même l’arrivée sur site ? (le PC verra qu’elle n’a pas été vérifiée)',doIt,{danger:false,label:'Confirmer l’arrivée'});
  if(d!=null&&d>lim)return confirmBox(`Vous semblez être à <b>${fDist(d)}</b> du site (tolérance ${fDist(lim)}). Confirmer quand même l’arrivée ? La distance sera indiquée au PC.`,doIt,{danger:false,label:'Confirmer l’arrivée'});
  doIt()};
A.finish=id=>{const m=mission(id),s=site(m.siteId);const cs=S.courses.filter(c=>c.siteId===s.id);const done=new Set((m.checkpoints||[]).map(c=>c.point));const miss=cs.flatMap(c=>(c.points||[]).filter(p=>!done.has(p.id)));
  modal('Rapport de fin de mission',`${miss.length?`<div class="warnbox pad small">${miss.length} point(s) de ronde non scanné(s) : ${esc(miss.map(p=>p.name).join(', '))}. Expliquez pourquoi dans votre rapport.</div>`:''}${reportForm(m)}`,
   {wide:true,submitLabel:'Envoyer le rapport et terminer',submit:async o=>{const rep=collectReport(m,o);const r=await save('missions',{...rep,status:'terminee'},id,{queue:true});toast('Rapport envoyé. Mission terminée.');sendPosition(true);go('#/a')}})};

/* scan des points de ronde (QR code avec l'appareil photo, ou saisie du code) */
let scanStream=null,scanTimer=null;
A.scan=id=>{const m=mission(id);const hasBD='BarcodeDetector'in window;
  modal('Scanner un point de ronde',`${hasBD?'<video id="scanv" playsinline muted class="scanv"></video><p class="muted small">Visez le QR code du point de contrôle.</p>':'<p class="muted">Le scan automatique n’est pas disponible sur ce téléphone : saisissez le code inscrit sous le QR code.</p>'}
   ${fld('Ou saisir le code du point',inp('code','',{ph:'MS-XXXXXX',attrs:'autocapitalize="characters"'}))}`,
   {submitLabel:'Valider le point',onClose:stopScan,submit:async o=>{await checkpoint(id,o.code);},onOpen:async()=>{if(!hasBD)return;try{
      scanStream=await navigator.mediaDevices.getUserMedia({video:{facingMode:'environment'}});const v=$('#scanv');v.srcObject=scanStream;await v.play();const bd=new BarcodeDetector({formats:['qr_code']});
      scanTimer=setInterval(async()=>{try{const r=await bd.detect(v);if(r&&r[0]){const code=r[0].rawValue;stopScan();close();await checkpoint(id,code)}}catch(e){}},400)}catch(e){toast('Caméra indisponible : saisissez le code')}}})};
function stopScan(){clearInterval(scanTimer);scanTimer=null;if(scanStream){scanStream.getTracks().forEach(t=>t.stop());scanStream=null}}
async function checkpoint(id,code){code=String(code||'').trim().toUpperCase();if(!code)return;const m=mission(id);const pt=S.courses.filter(c=>c.siteId===m.siteId).flatMap(c=>c.points||[]).find(p=>String(p.code).toUpperCase()===code);
  if(!pt){beep();toast('Code inconnu pour ce site : '+code);return}
  const p=await getPos();const list=[...(m.checkpoints||[]),{point:pt.id,name:pt.name,code,ts:new Date().toISOString(),lat:p?p.lat:null,lng:p?p.lng:null}];
  await save('missions',{checkpoints:list},id,{queue:true});toast('Point validé : '+pt.name);render()}

/* alerte SOS / PTI */
A.sos=()=>modal('Alerte SOS',`<p class="big">Envoyer une <b>alerte de détresse</b> au PC avec votre position ?</p>${S.settings.companyPhone?`<p>Vous pouvez aussi appeler directement le PC : <a class="btn ghost" href="tel:${esc(S.settings.companyPhone)}">${esc(S.settings.companyPhone)}</a></p>`:''}`,
  {danger:true,submitLabel:'ENVOYER L’ALERTE',submit:async()=>{toast('Envoi de l’alerte…');const p=await getPos();const act=myActive();
    const{error}=await sb.from('alerts').insert({lat:p?p.lat:null,lng:p?p.lng:null,mission_id:act?act.id:null,kind:'sos'});
    if(error){toast('Échec de l’alerte : appelez le PC');if(S.settings.companyPhone)location.href='tel:'+S.settings.companyPhone;return}
    if(p)sb.from('positions').insert({lat:p.lat,lng:p.lng,acc:p.acc,mission_id:act?act.id:null}).then(()=>{},()=>{});
    toast('Alerte envoyée au PC')}});

/* ================= démarrage ================= */
if(isNative){const App=plug('App');if(App){App.addListener('backButton',()=>{if(!$('#ov').hidden)return close();const r=route();if(r.name&&r.name!=='a'&&location.hash!=='#/')history.back();else App.minimizeApp&&App.minimizeApp()});
  App.addListener('appStateChange',st=>{if(st.isActive&&uid){loadAll();sendPosition(false)}})}}
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&uid&&loaded){loadAll()}});
boot();
})();
