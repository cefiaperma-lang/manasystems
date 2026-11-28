/* ManaSystems – Cefia Sécurité. Application web + Android (Capacitor), données Supabase. */
'use strict';
{
/* ---------- outils ---------- */
const $=s=>document.querySelector(s);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const uuid=()=>crypto.randomUUID?crypto.randomUUID():'10000000-1000-4000-8000-100000000000'.replace(/[018]/g,c=>(c^crypto.getRandomValues(new Uint8Array(1))[0]&15>>c/4).toString(16));
const pad=n=>String(n).padStart(2,'0');
const ymd=d=>`${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`;
const addD=(d,n)=>{const x=new Date(d);x.setDate(x.getDate()+n);return x};
const D=s=>new Date(s+'T00:00');
let today=ymd(new Date()),month=today.slice(0,7);
const fD=s=>D(s).toLocaleDateString('fr-FR',{weekday:'long',day:'numeric',month:'long'});
const fDs=s=>D(s).toLocaleDateString('fr-FR',{weekday:'short',day:'numeric'});
const fT=ts=>new Date(ts).toLocaleTimeString('fr-FR',{hour:'2-digit',minute:'2-digit'});
const fDT=ts=>ts?new Date(ts).toLocaleString('fr-FR',{day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit'}):'–';
const eur=n=>(+n||0).toLocaleString('fr-FR',{style:'currency',currency:'EUR'});
const toMin=t=>{const[h,m]=(t||'0:0').split(':').map(Number);return h*60+m};
const dur=m=>(((toMin(m.end)-toMin(m.start))+1440)%1440||1440)/60;
const local=ts=>{const d=new Date(ts);return `${ymd(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}`};
const nowLocal=()=>local(Date.now());
function monday(s){const d=D(s);return ymd(addD(d,-((d.getDay()+6)%7)))}
const isNative=!!(window.Capacitor&&window.Capacitor.isNativePlatform&&window.Capacitor.isNativePlatform());
const plug=n=>window.Capacitor&&window.Capacitor.Plugins&&window.Capacitor.Plugins[n];
new MutationObserver(()=>{for(const c of document.querySelectorAll('.stack td:not([data-l])')){let i=0,p=c;while(p=p.previousElementSibling)i+=p.colSpan;c.dataset.l=c.closest('table').rows[0].cells[i]?.textContent||''}}).observe(document,{childList:true,subtree:true});

/* ---------- état ---------- */
const CFG=window.CONFIG||{};
const configured=CFG.SUPABASE_URL&&!/VOTRE-PROJET/.test(CFG.SUPABASE_URL);
const sb=configured&&window.supabase?window.supabase.createClient(CFG.SUPABASE_URL,CFG.SUPABASE_ANON_KEY,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:false}}):null;
let S={interventions:[],partners:[],agents:[],clients:[],sites:[],missions:[],logs:[],reports:[],invoices:[],alerts:[],profiles:[],positions:[],done:{}};
let F={site:'',q:'',week:monday(today),month,rq:''};
let uid=null,ME=null,ROLE='en_attente',myAgent='',pending=false,channel=null;
const ROLEL={admin:'Administrateur',exploitant:'Exploitant',agent:'Agent',en_attente:'En attente'};
const isA=()=>ROLE==='admin'||ROLE==='exploitant',isBoss=()=>ROLE==='admin',canW=()=>['admin','exploitant','agent'].includes(ROLE);
const mine=x=>isA()||(x&&x.by&&x.by===uid);
const by=(arr,id)=>arr.find(x=>x.id===id)||{};
const site=id=>by(S.sites,id),agent=id=>by(S.agents,id),client=id=>by(S.clients,id);
const siteLbl=id=>{const s=site(id);if(!s.name)return 'Site';const c=client(s.clientId).name;return c?`${s.name} · ${c}`:s.name};
const pname=id=>by(S.profiles,id).fullName||by(S.profiles,id).email||'';

/* ---------- conversion base <-> application ---------- */
const SP={start:'start_t',end:'end_t',by:'created_by'},RS={start_t:'start',end_t:'end',created_by:'by'};
const TS={interventions:['alarmAt','plannedAt','assignedAt','enRouteAt','onSiteAt','doneAt','closedAt','createdAt'],logs:['ts','createdAt'],occ:['t'],invoices:['date'],alerts:['ts','handledAt'],positions:['ts'],reports:['createdAt']};
const LOC={reports:['alarm','arrival','depart']};
const snake=k=>SP[k]||k.replace(/[A-Z]/g,c=>'_'+c.toLowerCase());
const camel=k=>RS[k]||k.replace(/_([a-z])/g,(_,c)=>c.toUpperCase());
function toDB(t,o){const r={};for(const[k,v]of Object.entries(o)){if(v===undefined||k==='createdAt'||(k==='num'&&!v))continue;let x=v;
  if((TS[t]||[]).includes(k))x=v===''||v==null?null:new Date(v).toISOString();
  else if((LOC[t]||[]).includes(k))x=v?new Date(v).toISOString():null;
  else if(v==='')x=null;r[snake(k)]=x}return r}
function fromDB(t,r){const o={};for(const[k,v]of Object.entries(r)){const c=camel(k);let x=v;
  if((TS[t]||[]).includes(c))x=v?Date.parse(v):null;
  else if((LOC[t]||[]).includes(c))x=v?local(Date.parse(v)):'';
  else if(v===null)x='';o[c]=x}return o}

/* ---------- écriture, file hors-ligne ---------- */
const OBX='ms-outbox',CACHE='ms-cache';
let outbox=[];try{outbox=JSON.parse(localStorage.getItem(OBX))||[]}catch(e){}
const saveOb=()=>{try{localStorage.setItem(OBX,JSON.stringify(outbox))}catch(e){toast('Mémoire du téléphone pleine : reconnectez-vous vite')}};
const netErr=e=>!navigator.onLine||/fetch|network|Failed|timeout|Load failed/i.test((e&&(e.message||e.details))||String(e));
async function exec(j){const q=sb.from(j.t);let r;
  if(j.op==='ins')r=await q.insert(j.row);else if(j.op==='ups')r=await q.upsert(j.row);
  else if(j.op==='upd'){const{[j.pk]:_,...rest}=j.row;r=await q.update(rest).eq(j.pk,j.id)}
  else r=await q.delete().eq(j.pk,j.id);
  if(r.error)throw r.error}
async function run(j){if(!sb)return;if(outbox.length){outbox.push(j);saveOb();return updNet()}
  try{await exec(j)}catch(e){if(netErr(e)){outbox.push(j);saveOb();updNet()}else{toast('Refusé : '+(e.message||'droits insuffisants'));loadAll()}}}
let flushing=false;
async function flush(){if(!sb||flushing||!outbox.length)return updNet();flushing=true;
  while(outbox.length){try{await exec(outbox[0])}catch(e){if(netErr(e))break;toast('Une saisie hors-ligne a été refusée : '+(e.message||''))}outbox.shift();saveOb()}
  flushing=false;updNet();if(!outbox.length)loadAll()}
function updNet(){const e=$('#net');if(!e)return;const off=!navigator.onLine;e.classList.toggle('off',off||outbox.length>0);e.textContent=off?`Hors-ligne${outbox.length?` · ${outbox.length} en attente`:''}`:outbox.length?`Envoi… ${outbox.length} en attente`:'En ligne'}
const pk=t=>t==='occ'?'key':'id';
function upsert(t,o,id){let x;if(id){x=by(S[t],id);Object.assign(x,o);run({op:'upd',t,pk:'id',id,row:toDB(t,o)})}else{x={id:uuid(),...o};if(['logs','reports'].includes(t))x.by=uid;if(t==='alerts')x.userId=uid;S[t].push(x);run({op:'ins',t,row:toDB(t,x)})}return x}
function remove(t,id){S[t]=S[t].filter(x=>x.id!==id);run({op:'del',t,pk:'id',id})}
function putOcc(o){S.done[o.key]=o;run({op:'ups',t:'occ',row:toDB('occ',o)})}

/* ---------- chargement et temps réel ---------- */
function saveCache(){try{localStorage.setItem(CACHE,JSON.stringify({uid,ME,S}))}catch(e){}}
function loadCache(){try{const c=JSON.parse(localStorage.getItem(CACHE));if(c&&c.uid===uid){S={...S,...c.S};return c.ME}}catch(e){}return null}
async function loadAll(){if(!sb||!uid)return;
  const q={agents:sb.from('agents').select('*').order('name'),sites:sb.from('sites').select('*').order('name'),missions:sb.from('missions').select('*'),
    occ:sb.from('occ').select('*').gte('date',ymd(addD(new Date(),-62))),logs:sb.from('logs').select('*').order('ts',{ascending:false}).limit(2000),
    reports:sb.from('reports').select('*').order('alarm',{ascending:false}).limit(1000),alerts:sb.from('alerts').select('*').order('ts',{ascending:false}).limit(50)};
  if(isA()){q.clients=sb.from('clients').select('*').order('name');q.profiles=sb.from('profiles').select('*').order('created_at');q.positions=sb.from('positions').select('*').gte('ts',new Date(Date.now()-864e5).toISOString()).order('ts',{ascending:false}).limit(500)}
  q.interventions=sb.from('interventions').select('*').order('created_at',{ascending:false}).limit(500);
  if(isA())q.partners=sb.from('partners').select('*').order('name');
  if(isBoss())q.invoices=sb.from('invoices').select('*').order('num');
  let ok=true;
  await Promise.all(Object.entries(q).map(async([t,qq])=>{const{data,error}=await qq;if(error){ok=false;return}const rows=data.map(r=>fromDB(t,r));if(t==='occ')S.done=Object.fromEntries(rows.map(x=>[x.key,x]));else S[t]=rows}));
  if(ok)saveCache();soft();scheduleReminders()}
function subscribe(){if(!sb||channel)return;
  channel=sb.channel('ms-db').on('postgres_changes',{event:'*',schema:'public'},p=>{const t=p.table;if(!(t in S)&&t!=='occ')return;
    if(p.eventType==='DELETE'){const id=p.old&&(p.old.id??p.old.key);if(t==='occ')delete S.done[id];else S[t]=S[t].filter(x=>x.id!==id)}
    else{const o=fromDB(t,p.new);if(t==='interventions'){const prev=by(S.interventions,o.id);if(ROLE==='agent'&&o.agentId===myAgent&&o.status==='affectee'&&prev.status!=='affectee')notifyAssign(o);if(isA()&&p.eventType==='INSERT'&&o.status==='non_affectee')beep()}
      if(t==='occ')S.done[o.key]=o;else{const i=S[t].findIndex(x=>x.id===o.id);if(i>=0)S[t][i]=o;else S[t].push(o)}
      if(t==='alerts'&&p.eventType==='INSERT'&&isA()&&!o.handledAt)beep();
      if(t==='profiles'&&o.id===uid&&o.role!==ROLE){location.reload();return}}
    soft()}).subscribe()}

/* ---------- missions ---------- */
function occurrences(from,to){const out=[],end=D(to);
  for(const m of S.missions){if(!m.date)continue;const m0=D(m.date);
    for(let d=D(m.date>from?m.date:from);d<=end;d=addD(d,1)){const ds=ymd(d),wd=d.getDay();
      const ok=m.rec==='none'?ds===m.date:m.rec==='daily'?true:m.rec==='weekdays'?wd%6!==0:wd===m0.getDay();
      if(ok)out.push({m,date:ds,key:m.id+'~'+ds});if(m.rec==='none')break}}
  return out.sort((a,b)=>a.date.localeCompare(b.date)||toMin(a.m.start)-toMin(b.m.start))}
const status=o=>S.done[o.key]?.st||(o.date<today?'terminée':'planifiée');
function live(o){const st=status(o),n=new Date();if(st==='planifiée'&&o.date===today&&toMin(o.m.start)<n.getHours()*60+n.getMinutes())return 'en retard';return st}
const stClass={'planifiée':'','en cours':'cours','terminée':'done','en retard':'late'};
const chip=st=>`<span class="chip ${stClass[st]||''}">${esc(st)}</span>`;
const pts=s=>String(s?.points||'').split('\n').map(x=>x.trim()).filter(Boolean);
const soonD=()=>ymd(addD(new Date(),60));
const cardState=a=>!a.cardExp?'':a.cardExp<today?'expirée':a.cardExp<soonD()?'expire bientôt':'';
function conflicts(from,to){const occ=occurrences(from,to),g={},bad=new Set(),f0=D(from);
  for(const o of occ){if(!o.m.agentId)continue;const s=Math.round((D(o.date)-f0)/864e5)*1440+toMin(o.m.start);(g[o.m.agentId]=g[o.m.agentId]||[]).push({k:o.key,s,e:s+dur(o.m)*60})}
  for(const a in g){let cur=null;for(const it of g[a].sort((x,y)=>x.s-y.s)){if(cur&&it.s<cur.e){bad.add(it.k);bad.add(cur.k);if(it.e>cur.e)cur=it}else cur=it}}
  return bad}
function split(o,c){const s0=toMin(o.m.start),n=Math.round(dur(o.m)*4),r={b:0,n:0,d:0},base=D(o.date),mn=+c.majNuit||0,md=+c.majDim||0;
  for(let i=0;i<n;i++){const t=s0+i*15,clk=t%1440,wd=addD(base,Math.floor(t/1440)).getDay();r[md>0&&wd===0?'d':mn>0&&(clk>=1260||clk<360)?'n':'b']+=.25}return r}
function compute(cid,mo){const c=client(cid),[y,m]=mo.split('-').map(Number);
  const last=ymd(new Date(y,m,0)),lim=last<today?last:today,ids=S.sites.filter(s=>s.clientId===cid).map(s=>s.id);
  const g={},mn=+c.majNuit||0,md=+c.majDim||0;
  for(const o of occurrences(`${mo}-01`,lim))if(ids.includes(o.m.siteId)&&status(o)==='terminée'){const sp=split(o,c);for(const z of['b','n','d'])if(sp[z]){const k=o.m.siteId+'|'+o.m.type+'|'+z;g[k]=(g[k]||0)+sp[z]}}
  const lines=Object.entries(g).map(([k,q])=>{const[s,t,z]=k.split('|'),base=`${t} – ${site(s).name}`,r=+c.rate||0;
    return z==='n'?{label:`${base}, nuit (+${mn} %)`,qty:q,unit:'h',pu:r*(1+mn/100)}:z==='d'?{label:`${base}, dimanche (+${md} %)`,qty:q,unit:'h',pu:r*(1+md/100)}:{label:base,qty:q,unit:'h',pu:r}});
  const n=S.reports.filter(r=>ids.includes(r.siteId)&&(r.alarm||'').slice(0,7)===mo).length;
  if(n)lines.push({label:'Interventions sur alarme',qty:n,unit:'u',pu:+c.fee||0});
  const ht=lines.reduce((a,l)=>a+l.qty*l.pu,0);return{lines,ht,tva:ht*.2,ttc:ht*1.2}}
const delay=r=>r.alarm&&r.arrival?Math.round((new Date(r.arrival)-new Date(r.alarm))/6e4):null;
const repCls=s=>s==='envoyé'?'sent':s==='à valider'?'late':'';

/* ---------- GPS, alerte, rappels ---------- */
async function getPos(){try{const G=plug('Geolocation');
  if(G){const p=await G.getCurrentPosition({enableHighAccuracy:true,timeout:15000});return{lat:p.coords.latitude,lng:p.coords.longitude}}
  if(navigator.geolocation)return await new Promise(r=>navigator.geolocation.getCurrentPosition(p=>r({lat:p.coords.latitude,lng:p.coords.longitude}),()=>r(null),{enableHighAccuracy:true,timeout:15000,maximumAge:60000}))}catch(e){}return null}
const distM=(a,b)=>{const R=6371e3,r=x=>x*Math.PI/180,dl=r(b.lat-a.lat),dg=r(b.lng-a.lng),h=Math.sin(dl/2)**2+Math.cos(r(a.lat))*Math.cos(r(b.lat))*Math.sin(dg/2)**2;return 2*R*Math.asin(Math.sqrt(h))};
const mapUrl=(lat,lng)=>`https://www.google.com/maps?q=${encodeURIComponent(lat)},${encodeURIComponent(lng)}`;
let actx=null;function beep(){try{actx=actx||new (window.AudioContext||window.webkitAudioContext)();for(let i=0;i<3;i++){const o=actx.createOscillator(),g=actx.createGain();o.frequency.value=880;o.connect(g);g.connect(actx.destination);const t=actx.currentTime+i*.35;g.gain.setValueAtTime(.3,t);g.gain.exponentialRampToValueAtTime(.001,t+.3);o.start(t);o.stop(t+.3)}}catch(e){}}
async function scheduleReminders(){const LN=plug('LocalNotifications');if(!LN||ROLE!=='agent')return;
  try{const perm=await LN.requestPermissions();if(perm.display!=='granted')return;const p=await LN.getPending();if(p.notifications&&p.notifications.length)await LN.cancel({notifications:p.notifications.map(n=>({id:n.id}))});
    const now=Date.now(),list=[];for(const o of occurrences(today,ymd(addD(new Date(),2)))){if(o.m.agentId!==myAgent||status(o)!=='planifiée')continue;const at=Date.parse(o.date+'T'+o.m.start)-30*6e4;
      if(at>now)list.push({id:list.length+1,title:'Mission dans 30 minutes',body:`${o.m.start} · ${o.m.type} · ${site(o.m.siteId).name||''}`,schedule:{at:new Date(at),allowWhileIdle:true}})}
    if(list.length)await LN.schedule({notifications:list.slice(0,40)})}catch(e){}}
setInterval(async()=>{if(ROLE!=='agent'||!myAgent||!sb)return;const on=Object.values(S.done).some(d=>d.st==='en cours'&&by(S.missions,d.missionId).agentId===myAgent);if(!on)return;
  const p=await getPos();if(p)sb.from('positions').insert({agent_id:myAgent,lat:p.lat,lng:p.lng}).then(()=>{},()=>{})},120000);

/* ---------- PDF et exports ---------- */
const P=s=>String(s??'').replace(/[’‘]/g,"'").replace(/[“”«»]/g,'"').replace(/[  ]/g,' ').replace(/€/g,'EUR').replace(/[–—]/g,'-').replace(/→/g,'->').replace(/…/g,'...');
let logoData=null;async function logoURL(){if(logoData)return logoData;try{const b=await(await fetch('logo.jpg')).blob();logoData=await new Promise(r=>{const f=new FileReader();f.onload=()=>r(f.result);f.readAsDataURL(b)})}catch(e){}return logoData}
async function makePdf(title,meta,rows,table,photo){
  const{jsPDF}=window.jspdf,d=new jsPDF({unit:'mm',format:'a4'}),L=await logoURL();
  if(L)try{d.addImage(L,'JPEG',15,10,40,25)}catch(e){}
  d.setFont('helvetica','bold');d.setFontSize(16);d.setTextColor(34,66,139);d.text(P(title),195,19,{align:'right'});
  d.setFont('helvetica','normal');d.setFontSize(9);d.setTextColor(100);meta.forEach((m,i)=>d.text(P(m),195,26+i*5,{align:'right'}));
  let y=Math.max(42,30+meta.length*5);d.setDrawColor(240,109,39);d.setLineWidth(.8);d.line(15,y,195,y);y+=10;d.setFontSize(10);
  for(const[k,v]of rows){const lines=d.splitTextToSize(P(v)||'-',128);if(y+lines.length*5>275){d.addPage();y=20}d.setFont('helvetica','bold');d.setTextColor(34,66,139);d.text(P(k),15,y);d.setFont('helvetica','normal');d.setTextColor(30);d.text(lines,62,y);y+=lines.length*5+3}
  if(table){y+=4;const hdr=()=>{d.setFillColor(34,66,139);d.rect(15,y-5.5,180,8,'F');d.setTextColor(255);d.setFont('helvetica','bold');d.text('Désignation',17,y);d.text('Qté',128,y,{align:'right'});d.text('P.U. HT',160,y,{align:'right'});d.text('Total HT',193,y,{align:'right'});y+=9;d.setFont('helvetica','normal');d.setTextColor(30)};hdr();
    for(const r of table.rows){const lines=d.splitTextToSize(P(r[0]),100);if(y+lines.length*5>268){d.addPage();y=20;hdr()}d.text(lines,17,y);d.text(P(r[1]),128,y,{align:'right'});d.text(P(r[2]),160,y,{align:'right'});d.text(P(r[3]),193,y,{align:'right'});y+=lines.length*5+2;d.setDrawColor(220);d.setLineWidth(.2);d.line(15,y-3,195,y-3)}
    y+=4;for(const[k,v,b]of table.tot){d.setFont('helvetica',b?'bold':'normal');if(b)d.setTextColor(34,66,139);d.text(P(k),160,y,{align:'right'});d.text(P(v),193,y,{align:'right'});d.setTextColor(30);y+=6}}
  if(photo)try{const pr=d.getImageProperties(photo),w=80,hh=w*pr.height/pr.width;if(y+hh>275){d.addPage();y=20}d.addImage(photo,'JPEG',15,y+2,w,hh)}catch(e){}
  const n=d.getNumberOfPages();for(let i=1;i<=n;i++){d.setPage(i);d.setFontSize(8);d.setTextColor(140);d.text(P(`Cefia Sécurité · document généré par ManaSystems le ${new Date().toLocaleString('fr-FR')}`),15,288);d.text(`${i}/${n}`,195,288,{align:'right'})}
  return d.output('blob')}
function saveFile(name,data){if(isNative){toast('Les exports se font depuis la version web, sur ordinateur');return}
  const b=data instanceof Blob?data:new Blob([data],{type:'text/csv;charset=utf-8'}),a=document.createElement('a');a.href=URL.createObjectURL(b);a.download=name;document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},2000);toast('Fichier téléchargé')}
const csv=rows=>'﻿'+rows.map(r=>r.map(v=>`"${String(v??'').replace(/"/g,'""')}"`).join(';')).join('\r\n');
const fname=s=>String(s).normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/[^A-Za-z0-9-]+/g,'-').replace(/^-|-$/g,'');
function filteredLogs(){const q=F.q.toLowerCase();return[...S.logs].filter(l=>(!F.site||l.siteId===F.site)&&(!q||(l.text+l.cat+(agent(l.agentId).name||'')).toLowerCase().includes(q))).sort((a,b)=>b.ts-a.ts)}
async function pdfRep(r){const s=site(r.siteId),c=client(s.clientId);
  saveFile(`Rapport-${fname(s.name||'site')}-${(r.alarm||'').slice(0,10)}.pdf`,await makePdf('Rapport d’intervention',[`${s.name||''}${c.name?' · '+c.name:''}`,`Alarme du ${fDT(r.alarm)}`,`Statut : ${r.status}`],[['Site',`${s.name||''}, ${s.address||''}`],['Client',c.name||''],['Type d’alarme',r.kind],['Déclenchement',fDT(r.alarm)],['Arrivée sur site',fDT(r.arrival)+(delay(r)!=null?` (délai ${delay(r)} min)`:'')],['Départ',fDT(r.depart)],['Agent',agent(r.agentId).name||''],['Constatations',r.find],['Actions menées',r.actions],['Conclusion',r.concl],['Forces de l’ordre',r.police?'Prévenues':'Non prévenues']],null,r.photo))}
async function pdfInv(i){const c=client(i.clientId);
  saveFile(`Facture-${i.num}.pdf`,await makePdf(`Facture ${i.num}`,[`Émise le ${new Date(i.date).toLocaleDateString('fr-FR')}`,`Période : ${i.month}`],[['Client',c.name||''],['Contact',c.contact||''],['E-mail',c.email||'']],{rows:(i.lines||[]).map(l=>[l.label,`${(+l.qty).toLocaleString('fr-FR')}${l.unit==='h'?' h':''}`,eur(l.pu),eur(l.qty*l.pu)]),tot:[['Total HT',eur(i.ht)],['TVA 20 %',eur(i.tva)],['Total TTC',eur(i.ttc),1]]}))}

/* ---------- alertes ---------- */
function alerts(){const a=[],occ=occurrences(today,today).filter(o=>ROLE!=='agent'||o.m.agentId===myAgent);
  for(const o of occ)if(live(o)==='en retard')a.push(['late','Mission non démarrée',`${o.m.start} · ${o.m.type} · ${site(o.m.siteId).name||''} · ${agent(o.m.agentId).name||'non affecté'}`,'#planning']);
  if(isA()){const un=S.interventions.filter(i=>i.status==='non_affectee').length;if(un)a.push(['late','Interventions non affectées',`${un} intervention(s) attendent un agent`,'#interventions']);
    const v=S.reports.filter(r=>r.status==='à valider').length,b=S.reports.filter(r=>r.status==='brouillon').length;
    if(v)a.push(['late','Rapports à valider',`${v} rapport(s) soumis par les agents`,'#rapports']);if(b)a.push(['','Rapports en brouillon',`${b} rapport(s) non envoyé(s)`,'#rapports']);
    for(const g of S.agents){const c=cardState(g);if(c)a.push(['late',`Carte CNAPS ${c}`,`${g.name} · ${D(g.cardExp).toLocaleDateString('fr-FR')}`,'#clients'])}
    const cf=conflicts(monday(today),ymd(addD(D(monday(today)),13))).size;if(cf)a.push(['late','Conflits de planning',`${cf} mission(s) qui se chevauchent sur 2 semaines`,'#planning']);
    const wait=S.profiles.filter(p=>p.role==='en_attente').length;if(wait&&isBoss())a.push(['late','Comptes à valider',`${wait} personne(s) attendent un accès`,'#utilisateurs']);
    if(isBoss()){const imp=S.invoices.filter(i=>i.status!=='payée'&&Date.now()-i.date>30*864e5).length;if(imp)a.push(['','Factures impayées',`${imp} facture(s) de plus de 30 jours`,'#facturation'])}}
  else{const mb=S.reports.filter(r=>r.by===uid&&r.status==='brouillon').length;if(mb)a.push(['','Vos brouillons',`${mb} rapport(s) à soumettre`,'#rapports'])}
  return a}
function sosBar(){const el=$('#sos');if(!el)return;if(!isA()){el.innerHTML='';return}
  const open=S.alerts.filter(a=>!a.handledAt).sort((a,b)=>b.ts-a.ts);
  el.innerHTML=open.map(a=>`<div class="sos"><strong>ALERTE ${esc(a.kind||'PTI')}</strong><span>${esc(agent(a.agentId).name||pname(a.userId)||'Agent')} · ${esc(fT(a.ts))}</span>${a.lat!==''&&a.lat!=null?`<a href="${esc(mapUrl(a.lat,a.lng))}" target="_blank" rel="noopener">Voir la position</a>`:'<span>position inconnue</span>'}<span class="sp" style="flex:1"></span><button class="btn sm" data-act="handleAlert" data-id="${esc(a.id)}">Prendre en charge</button></div>`).join('')}

const V={};
/* ---------- interventions ---------- */
const IST={non_affectee:['1 · Non affectée','late'],affectee:['2 · Affectée',''],en_route:['3 · En route','cours'],sur_place:['4 · Sur place','cours'],terminee:['5 · Rapport rédigé','sent'],cloturee:['6 · Clôturée','done'],annulee:['Annulée','done']};
const OPEN=['non_affectee','affectee','en_route','sur_place','terminee'];
const MOTIFS=['Intrusion','Alarme technique','Incendie','Agression / appel d’urgence','Défaut secteur','Autoprotection','Absence de test cyclique','Levée de doute vidéo','Ouverture / fermeture de site','Ronde de sécurité','Autre'];
const MOTIFS_T=['Dépannage','Maintenance préventive','Installation','Remplacement de matériel','Contrôle','Autre'];
const tms=v=>typeof v==='number'?v:v?Date.parse(v):null;
const iStart=i=>tms(i.alarmAt)||tms(i.plannedAt)||tms(i.createdAt)||Date.now();
const iArr=i=>{const a=tms(i.onSiteAt);return Math.max(0,Math.round(((a||Date.now())-iStart(i))/6e4))};
const iLate=i=>{const mx=+site(i.siteId).maxArrival||0;return mx>0&&!i.onSiteAt&&OPEN.includes(i.status)&&iArr(i)>mx};
const iChip=i=>`<span class="chip ${IST[i.status]?.[1]||''}">${esc(IST[i.status]?.[0]||i.status)}</span>`;
const fmtMin=m=>m<60?`${m} min`:`${Math.floor(m/60)} h ${pad(m%60)}`;
const tele=s=>String(s.teletrans||'').split(/[,;\n]/).map(x=>x.trim()).filter(Boolean);
function contactsOf(s){return String(s.contacts||'').split('\n').map(l=>l.split('|').map(x=>x.trim())).filter(a=>a[0]).map(([name,tel,email,rep])=>({name,tel:tel||'',email:email||'',rep:/^(o|oui|y|yes|x|1)/i.test(rep||'')}))}
const ROLEN={inst:'Installateur',tls:'Télésurveilleur (TLS)',guard:'Gardiennage responsable',client:'Client final'};
function recipients(siteId){const s=site(siteId),out=new Set(),c=client(s.clientId);if(c.email)out.add(c.email);
  const r=s.roles||{};for(const k in ROLEN){const x=r[k];if(x&&x.id&&x.rep){const pa=by(S.partners,x.id);if(pa.email)out.add(pa.email)}}
  for(const ct of contactsOf(s))if(ct.rep&&ct.email)out.add(ct.email);return[...out]}
function notifyAssign(i){beep();toast(`Nouvelle intervention : ${site(i.siteId).name||''}`);const LN=plug('LocalNotifications');
  if(LN)LN.schedule({notifications:[{id:Math.floor(Math.random()*1e6)+1000,title:'Nouvelle intervention',body:`${i.motif||''} · ${site(i.siteId).name||''}`,schedule:{at:new Date(Date.now()+500)}}]}).catch(()=>{})}
function intRow(i){const s=site(i.siteId),late=iLate(i),own=isA()||i.agentId===myAgent;
  return `<tr class="click" data-act="viewInt" data-id="${esc(i.id)}" tabindex="0"><td>${iChip(i)}</td><td class="n" style="${late?'color:var(--sigt);font-weight:700':''}">${OPEN.includes(i.status)||i.onSiteAt?esc(fmtMin(iArr(i))):'–'}${late?' ⚠':''}</td><td>${esc(i.num||'…')}</td><td>${esc(tele(s).join(', ')||'–')}</td><td>${esc(s.name||'Site')}</td><td>${esc(client(s.clientId).name||'')}</td><td>${esc(i.motif||'')}</td><td>${esc(agent(i.agentId).name||'–')}</td></tr>`}
V.interventions=()=>{const k=F.ik||'alarme',st=F.ist||'open';
  let list=S.interventions.filter(i=>(i.kind||'alarme')===k);
  list=st==='open'?list.filter(i=>OPEN.includes(i.status)):st==='done'?list.filter(i=>!OPEN.includes(i.status)):list;
  list.sort((a,b)=>st==='open'?(OPEN.indexOf(a.status)-OPEN.indexOf(b.status))||iStart(a)-iStart(b):iStart(b)-iStart(a));
  const nOpen=S.interventions.filter(i=>OPEN.includes(i.status)).length,nLate=S.interventions.filter(iLate).length;
  return `<div class="head"><div><h1>${k==='alarme'?'Interventions sur alarme':'Interventions techniques'}</h1><p>${nOpen} en cours${nLate?` · <strong style="color:var(--sigt)">${nLate} hors délai d’arrivée</strong>`:''} · mise à jour en direct</p></div><span class="sp"></span>${isA()?`<button class="btn" data-act="newInt" data-id="${k}">${k==='alarme'?'Lancer une intervention':'Planifier une intervention technique'}</button>`:''}</div>
  <div class="bar"><select data-f="ik" aria-label="Type"><option value="alarme" ${k==='alarme'?'selected':''}>Sur alarme</option><option value="technique" ${k==='technique'?'selected':''}>Techniques</option></select><select data-f="ist" aria-label="Statut"><option value="open" ${st==='open'?'selected':''}>En cours</option><option value="done" ${st==='done'?'selected':''}>Clôturées et annulées</option><option value="all" ${st==='all'?'selected':''}>Toutes</option></select></div>
  <div class="card"><table class="stack"><thead><tr><th>Statut</th><th class="n">Temps</th><th>N°</th><th>Télétransmetteur</th><th>Site</th><th>Client</th><th>Motif</th><th>Agent</th></tr></thead><tbody>${list.map(intRow).join('')||'<tr><td colspan="8" class="empty">Aucune intervention.</td></tr>'}</tbody></table></div>
  <p class="meta">Le temps compte depuis la réception de l’alarme (ou l’heure planifiée) jusqu’à l’arrivée sur site. ⚠ = délai maximal d’arrivée du site dépassé.</p>`};
function viewInt(id){const i=by(S.interventions,id);if(!i.id)return;const s=site(i.siteId),c=client(s.clientId),own=isA()||i.agentId===myAgent,r=s.roles||{};
  const sh=t=>new Date(t).toLocaleString('fr-FR',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'}),step=(lbl,t)=>`<div class="ptl"><span>${lbl}</span><span class="sp"></span>${t?`<strong style="white-space:nowrap">${esc(sh(t))}</strong>`:'<span class="meta">—</span>'}</div>`;
  const docs=Array.isArray(s.docs)?s.docs:[];
  let btns='';
  if(isA()){if(OPEN.includes(i.status))btns+=`<button class="btn ghost" data-act="assignInt" data-id="${esc(i.id)}">${i.agentId?'Réaffecter':'Affecter un agent'}</button>`;
    if(i.status!=='cloturee'&&i.status!=='annulee')btns+=`<button class="btn ghost danger" data-act="cancelInt" data-id="${esc(i.id)}">Annuler</button>`;}
  if(canW()&&own&&(i.agentId===myAgent||isA())){if(i.status==='affectee')btns+=`<button class="btn big" data-act="goInt" data-id="${esc(i.id)}">Je pars</button>`;
    if(i.status==='en_route'||i.status==='affectee')btns+=`<button class="btn big" data-act="onsiteInt" data-id="${esc(i.id)}">Je suis sur place</button>`;
    if(i.status==='sur_place')btns+=`<button class="btn big sig" data-act="doneInt" data-id="${esc(i.id)}">Terminer : rédiger le rapport</button>`}
  if(isA()&&i.status==='terminee')btns+=`<button class="btn" data-act="closeInt" data-id="${esc(i.id)}">Clôturer</button>`;
  $('#dlg').innerHTML=`<div class="acts"><h2>N° ${esc(i.num||'…')} · ${esc(s.name||'Site')}</h2><span class="sp"></span>${iChip(i)}</div>
  <p class="meta">${esc(i.kind==='technique'?'Intervention technique':'Intervention sur alarme')} · ${esc(i.motif||'')}${i.orderRef?' · réf. '+esc(i.orderRef):''}</p>
  ${i.memos?`<p class="txt"><strong>Mémos :</strong> ${esc(i.memos)}</p>`:''}
  ${btns?`<div class="acts" style="margin:12px 0">${btns}</div>`:''}
  <h3 style="margin-top:12px">Déroulé</h3><div>${step(i.kind==='technique'?'Planifiée pour':'Alarme reçue du TLS',i.alarmAt||i.plannedAt)}${step('Créée',i.createdAt)}${step('Affectée à '+esc(agent(i.agentId).name||'—'),i.assignedAt)}${step('En route',i.enRouteAt)}${step('Sur place'+(i.onSiteAt?` (délai ${fmtMin(iArr(i))})`:''),i.onSiteAt)}${step('Rapport rédigé',i.doneAt)}${step('Clôturée',i.closedAt)}</div>
  ${+s.maxArrival?`<p class="meta">Délai maximal d’arrivée du site : ${esc(s.maxArrival)} min${iLate(i)?' – <strong style="color:var(--sigt)">dépassé</strong>':''}</p>`:''}
  <h3 style="margin-top:12px">Site</h3><dl><dt>Adresse</dt><dd>${esc(s.address||'–')}${s.lat!==''&&s.lat!=null?` · <a href="${esc(mapUrl(s.lat,s.lng))}" target="_blank" rel="noopener">itinéraire</a>`:''}</dd><dt>Télétransmetteur</dt><dd>${esc(tele(s).join(', ')||'–')}</dd>${c.name?`<dt>Client</dt><dd>${esc(c.name)}</dd>`:''}<dt>Moyens d’accès</dt><dd>${esc(s.access||'–')}</dd><dt>Issues</dt><dd>${esc(s.issues||'–')}</dd><dt>Rondes</dt><dd>${s.rondeExt?'Extérieure':''}${s.rondeExt&&s.rondeInt?' · ':''}${s.rondeInt?'Intérieure (moyen d’accès obligatoire)':''}${!s.rondeExt&&!s.rondeInt?'–':''}</dd><dt>Consignes</dt><dd>${esc(s.rules||'–')}</dd>
  ${contactsOf(s).length?`<dt>Contacts</dt><dd>${contactsOf(s).map(ct=>`${esc(ct.name)}${ct.tel?` · <a href="tel:${esc(ct.tel.replace(/\s/g,''))}">${esc(ct.tel)}</a>`:''}`).join('<br>')}</dd>`:''}
  ${isA()?Object.entries(ROLEN).filter(([k])=>r[k]&&r[k].id).map(([k,l])=>`<dt>${esc(l)}</dt><dd>${esc(by(S.partners,r[k].id).name||'')}${r[k].rep?' (reçoit les rapports)':''}</dd>`).join(''):''}</dl>
  ${docs.length?`<div style="display:flex;gap:8px;flex-wrap:wrap">${docs.map(d=>`<img class="ph" style="max-width:140px" src="${esc(d)}" alt="Photo de reconnaissance">`).join('')}</div>`:''}
  ${i.reportId?`<p><a href="#" data-act="viewRep" data-id="${esc(i.reportId)}">Voir le rapport d’intervention →</a></p>`:''}
  <div class="acts" style="margin-top:16px"><span class="sp"></span><button class="btn ghost" data-act="close">Fermer</button></div>`;open()}
function intLog(i,txt,p){upsert('logs',{siteId:i.siteId||'',agentId:i.agentId||myAgent||'',ts:Date.now(),cat:'Intervention',text:`Intervention n° ${i.num||''} (${i.motif||''}) – ${txt}`,lat:p?p.lat:'',lng:p?p.lng:''})}
const intF=k=>[{k:'siteId',l:'Site',t:'sel',o:()=>S.sites.map(s=>[s.id,`${s.name}${tele(s).length?' · '+tele(s).join(', '):''}${s.address?' · '+s.address:''}`])},{k:'motif',l:'Motif',t:'sel',o:list(k==='alarme'?MOTIFS:MOTIFS_T),pair:{k:'orderRef',l:'Réf. commande / intervention'}},
  {k:k==='alarme'?'alarmAt':'plannedAt',l:k==='alarme'?'Réception de l’alarme par le TLS':'Date et heure prévues',t:'datetime-local',req:1,pair:{k:'agentId',l:'Agent (facultatif)',t:'sel',o:()=>[['','Non affectée'],...agO()]}},{k:'memos',l:'Mémos',t:'area'}];
let mapObj=null,mapLayer=null,onMap=false;
V.carte=()=>`<div class="head"><div><h1>Carte en direct</h1><p><span class="chip">● Sites</span> <span class="chip late">● Interventions en cours</span> <span class="chip sent">● Agents (dernière position, 24 h)</span></p></div></div><div id="map" style="height:68vh;border-radius:14px;border:1px solid var(--line)"></div>${window.L?'':'<p class="empty">La carte nécessite une connexion internet.</p>'}`;
function drawMap(){if(!window.L||!$('#map'))return;if(!mapObj||!document.body.contains(mapObj.getContainer())){mapObj=L.map('map').setView([48.86,2.35],10);L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'© OpenStreetMap'}).addTo(mapObj);mapLayer=L.layerGroup().addTo(mapObj)}
  mapLayer.clearLayers();const pts2=[],num=v=>v!==''&&v!=null&&!isNaN(+v);
  for(const s of S.sites)if(num(s.lat)){pts2.push([+s.lat,+s.lng]);L.circleMarker([+s.lat,+s.lng],{radius:6,color:'#22428b',fillOpacity:.6}).bindPopup(esc(s.name)).addTo(mapLayer)}
  for(const i of S.interventions.filter(x=>OPEN.includes(x.status))){const s=site(i.siteId);if(num(s.lat))L.circleMarker([+s.lat,+s.lng],{radius:12,color:'#f06d27',weight:3,fillOpacity:.35}).bindPopup(`N° ${esc(i.num||'')} · ${esc(i.motif||'')}<br>${esc(s.name||'')}<br>${esc(IST[i.status]?.[0]||'')} · ${esc(agent(i.agentId).name||'non affectée')}`).addTo(mapLayer)}
  const seen=new Set();for(const p of [...S.positions].sort((a,b)=>b.ts-a.ts)){if(seen.has(p.agentId))continue;seen.add(p.agentId);pts2.push([+p.lat,+p.lng]);L.circleMarker([+p.lat,+p.lng],{radius:8,color:'#137a4f',fillOpacity:.8}).bindPopup(`${esc(agent(p.agentId).name||'Agent')} · ${esc(fT(p.ts))}`).addTo(mapLayer)}
  if(pts2.length&&!mapObj._fitted){mapObj.fitBounds(pts2,{padding:[30,30],maxZoom:14});mapObj._fitted=1}setTimeout(()=>mapObj.invalidateSize(),50)}
/* ---------- vues ---------- */
V.tableau=()=>{
  const all=occurrences(today,today),occ=ROLE==='agent'?all.filter(o=>o.m.agentId===myAgent):all,late=occ.filter(o=>live(o)==='en retard').length;
  const drafts=S.reports.filter(r=>r.status!=='envoyé').length,al=alerts();
  const ca=isBoss()?S.clients.reduce((a,c)=>a+compute(c.id,month).ht,0):0;
  const logs=[...S.logs].sort((a,b)=>b.ts-a.ts).slice(0,6);
  const onDuty=isA()?occ.filter(o=>status(o)==='en cours'):[];
  const lastPos=id=>S.positions.filter(p=>p.agentId===id).sort((a,b)=>b.ts-a.ts)[0];
  return `<div class="head"><div><h1>${esc(fD(today))}</h1><p>${ROLE==='agent'?`${esc(agent(myAgent).name||ME?.fullName||'')} · `:''}${occ.length} mission(s) prévue(s) aujourd’hui.</p></div><span class="sp"></span>${canW()?'<button class="btn" data-act="newLog">Nouvelle entrée de main courante</button>':''}</div>
  ${ROLE==='agent'&&!myAgent?'<section class="card alerts"><h2>Compte pas encore relié</h2><p>Votre compte n’est pas encore relié à une fiche agent. Demandez à l’administrateur de le faire dans « Utilisateurs ».</p></section>':''}
  ${ROLE==='agent'?`<section class="card alerts"><div class="acts"><div><h2>Alerte travailleur isolé</h2><p class="meta">En cas de danger, déclenchez l’alerte : le PC reçoit votre position.</p></div><span class="sp"></span><button class="btn sosbtn big" data-act="sos">DÉCLENCHER L’ALERTE</button></div></section>`:''}
  <div class="kpis">
    <div class="card kpi ${late?'alert':''}"><span>Missions du jour</span><b>${occ.length}</b><span>${occ.filter(o=>status(o)==='en cours').length} en cours${late?` · <strong style="color:var(--sigt)">${late} non démarrée(s)</strong>`:''}</span></div>
    <div class="card kpi ${S.interventions.some(iLate)?'alert':''}"><span>Interventions en cours</span><b>${S.interventions.filter(i=>OPEN.includes(i.status)&&(ROLE!=='agent'||i.agentId===myAgent)).length}</b><span>${S.interventions.filter(iLate).length} hors délai</span></div>
    <div class="card kpi"><span>Main courante, 24 h</span><b>${S.logs.filter(l=>Date.now()-l.ts<864e5).length}</b><span>entrées horodatées</span></div>
    <div class="card kpi ${drafts?'alert':''}"><span>Interventions ce mois</span><b>${S.reports.filter(r=>(r.alarm||'').slice(0,7)===month).length}</b><span>${drafts} rapport(s) à envoyer</span></div>
    ${isBoss()?`<div class="card kpi"><span>Réalisé ce mois</span><b>${eur(ca)}</b><span>HT, à facturer</span></div>`:''}
  </div>
  ${(()=>{const oi=S.interventions.filter(i=>OPEN.includes(i.status)&&(ROLE!=='agent'||i.agentId===myAgent));return oi.length?`<section class="card alerts"><div class="acts"><h2>Interventions en cours</h2><span class="sp"></span><a href="#interventions">Tout voir →</a></div><table class="stack"><thead><tr><th>Statut</th><th class="n">Temps</th><th>N°</th><th>Télétransmetteur</th><th>Site</th><th>Client</th><th>Motif</th><th>Agent</th></tr></thead><tbody>${oi.sort((a,b)=>iStart(a)-iStart(b)).map(intRow).join('')}</tbody></table></section>`:''})()}
  ${al.length?`<section class="card alerts"><h2>À traiter</h2>${al.map(([c,t,d,href])=>`<a class="alrow" href="${href}"><span class="chip ${c}">${esc(t)}</span><span>${esc(d)}</span></a>`).join('')}</section>`:''}
  ${onDuty.length?`<section class="card alerts"><h2>Agents en service</h2>${onDuty.map(o=>{const p=lastPos(o.m.agentId);return `<div class="alrow"><strong>${esc(agent(o.m.agentId).name||'')}</strong><span>${esc(o.m.type)} · ${esc(site(o.m.siteId).name||'')} · depuis ${esc(fT(S.done[o.key].t))}</span>${p?`<a href="${esc(mapUrl(p.lat,p.lng))}" target="_blank" rel="noopener">position à ${esc(fT(p.ts))}</a>`:'<span class="meta">pas de position</span>'}</div>`}).join('')}</section>`:''}
  <div class="cols"><section class="card"><h2>Missions du jour</h2>${occ.length?occ.map(missionRow).join(''):'<p class="empty">Aucune mission aujourd’hui.</p>'}</section>
  <section class="card"><h2>Dernières entrées</h2>${logs.map(logRow).join('')||'<p class="empty">Rien à signaler.</p>'}<p><a href="#main-courante">Toute la main courante →</a></p></section></div>`};
function missionRow(o){const st=live(o),m=o.m,own=isA()||m.agentId===myAgent,pl=m.type==='Ronde'?pts(site(m.siteId)):[];
  const btn=!canW()||!own?'':st==='en cours'?`<button class="btn sm" data-act="occ" data-id="${esc(o.key)}">Ouvrir</button>`:(st==='planifiée'||st==='en retard')?`<button class="btn sm ${st==='en retard'?'sig':''}" data-act="start" data-id="${esc(o.key)}">Démarrer</button>`:'';
  return `<div class="row"><div class="tm">${esc(m.start)}<small>→ ${esc(m.end)}</small></div><div><strong><a href="#" data-act="occ" data-id="${esc(o.key)}" style="color:inherit">${esc(m.type)} · ${esc(site(m.siteId).name||'')}</a></strong><div class="meta">${esc(agent(m.agentId).name||'Non affecté')}${client(site(m.siteId).clientId).name?' · '+esc(client(site(m.siteId).clientId).name):''}</div><div style="margin-top:4px">${chip(st)}${pl.length?` <span class="meta">${Object.keys(S.done[o.key]?.pts||{}).length}/${pl.length} points</span>`:''}</div></div><div class="acts">${btn}</div></div>`}
function logRow(l){const hist=Array.isArray(l.hist)?l.hist:[];
  return `<div class="row"><div class="tm">${esc(fT(l.ts))}</div><div><span class="chip ${esc(l.cat)}">${esc(l.cat)}</span> <span class="meta">${esc(siteLbl(l.siteId))} · ${esc(agent(l.agentId).name||'')}${l.by&&pname(l.by)?` · saisi par ${esc(pname(l.by))}`:''}${l.lat!==''&&l.lat!=null?` · <a href="${esc(mapUrl(l.lat,l.lng))}" target="_blank" rel="noopener">GPS</a>`:''}</span><p class="txt">${esc(l.text)}</p>${l.photo?`<img class="ph" src="${esc(l.photo)}" alt="Photo jointe">`:''}${hist.length?`<details class="hist"><summary>Corrigée ${hist.length} fois · voir les versions précédentes</summary>${hist.map(x=>`<p class="meta">${esc(fDT(Date.parse(x.ts)||x.ts))}${x.by&&pname(x.by)?` par ${esc(pname(x.by))}`:''} – avant : ${esc(x.text)}</p>`).join('')}</details>`:''}</div><div class="acts">${canW()&&mine(l)&&(isA()||Date.now()-l.ts<864e5)?`<button class="btn ghost sm" data-act="editLog" data-id="${esc(l.id)}">Corriger</button>`:''}</div></div>`}
V['main-courante']=()=>{const list=filteredLogs();let html='',cur='';
  for(const l of list){const d=ymd(new Date(l.ts));if(d!==cur){html+=`${cur?'</div>':''}<div class="day">${esc(fD(d))}</div><div class="card">`;cur=d}html+=logRow(l)}if(cur)html+='</div>';
  return `<div class="head"><div><h1>Main courante électronique</h1><p>Chaque événement horodaté et géolocalisé. Une saisie n’est jamais supprimée ; les corrections restent visibles.</p></div><span class="sp"></span><div class="acts">${isA()&&!isNative?'<button class="btn ghost" data-act="csvLogs">Exporter (CSV)</button>':''}${canW()?'<button class="btn" data-act="newLog">Nouvelle entrée</button>':''}</div></div>
  <div class="bar"><select data-f="site" aria-label="Filtrer par site"><option value="">Tous les sites</option>${S.sites.map(s=>`<option value="${esc(s.id)}" ${F.site===s.id?'selected':''}>${esc(siteLbl(s.id))}</option>`).join('')}</select><input type="search" data-f="q" placeholder="Rechercher (texte, agent, catégorie)" value="${esc(F.q)}" aria-label="Rechercher"></div>
  ${html||'<p class="empty">Aucune entrée pour ce filtre.</p>'}`};
V.rapports=()=>{const q=F.rq.toLowerCase();
  const list=[...S.reports].filter(r=>!q||((r.kind||'')+(r.find||'')+siteLbl(r.siteId)).toLowerCase().includes(q)).sort((a,b)=>(b.alarm||'').localeCompare(a.alarm||''));
  return `<div class="head"><div><h1>Rapports d’intervention</h1><p>L’agent rédige sur place, l’exploitation valide et envoie au client.</p></div><span class="sp"></span>${canW()?'<button class="btn" data-act="newRep">Nouveau rapport</button>':''}</div>
  <div class="bar"><input type="search" data-f="rq" placeholder="Rechercher un rapport" value="${esc(F.rq)}" aria-label="Rechercher un rapport"></div>
  <div class="card"><table class="stack"><thead><tr><th>Alarme</th><th>Site</th><th>Type</th><th>Agent</th><th class="n">Délai</th><th>Statut</th></tr></thead><tbody>
  ${list.map(r=>`<tr class="click" data-act="viewRep" data-id="${esc(r.id)}" tabindex="0"><td>${esc(fDT(r.alarm))}</td><td>${esc(siteLbl(r.siteId))}</td><td><span class="chip ${esc(r.kind)}">${esc(r.kind)}</span></td><td>${esc(agent(r.agentId).name||'')}</td><td class="n">${delay(r)!=null?delay(r)+' min':'–'}</td><td><span class="chip ${repCls(r.status)}">${esc(r.status)}</span></td></tr>`).join('')||'<tr><td colspan="6" class="empty">Aucun rapport.</td></tr>'}
  </tbody></table></div>`};
V.planning=()=>{const ws=F.week,days=[...Array(7)].map((_,i)=>ymd(addD(D(ws),i)));
  const occ=occurrences(days[0],days[6]),cf=isA()?conflicts(days[0],days[6]):new Set();
  const ags=ROLE==='agent'?S.agents.filter(a=>a.id===myAgent):S.agents;
  const rows=[...ags,{id:'',name:'Non affecté'}].filter(a=>a.id||occ.some(o=>!agent(o.m.agentId).name));
  const cell=(a,d)=>occ.filter(o=>o.date===d&&(a.id?o.m.agentId===a.id:!agent(o.m.agentId).name)).map(o=>{const st=live(o);return `<button class="mi ${esc(o.m.type)} ${stClass[st]} ${cf.has(o.key)?'conf':''}" data-act="occ" data-id="${esc(o.key)}" ${cf.has(o.key)?'title="Chevauchement d’horaires pour cet agent"':''}><b>${esc(o.m.start)}–${esc(o.m.end)}</b>${esc(o.m.type)} · ${esc(site(o.m.siteId).name||'')}</button>`}).join('');
  const hrs=a=>occ.filter(o=>o.m.agentId===a.id).reduce((s,o)=>s+dur(o.m),0);
  return `<div class="head"><div><h1>Planning des missions</h1><p>Semaine du ${esc(D(ws).toLocaleDateString('fr-FR',{day:'numeric',month:'long',year:'numeric'}))} · ${occ.length} missions${cf.size?` · <strong style="color:var(--sigt)">${cf.size} en conflit d’horaires</strong>`:''}</p></div><span class="sp"></span>
  <div class="acts"><button class="btn ghost" data-act="wk" data-id="-7" aria-label="Semaine précédente">‹</button><button class="btn ghost" data-act="wk" data-id="0">Cette semaine</button><button class="btn ghost" data-act="wk" data-id="7" aria-label="Semaine suivante">›</button>${isA()?'<button class="btn" data-act="newMis">Nouvelle mission</button>':''}</div></div>
  ${rows.length?`<div class="scroll"><div class="plan"><div class="ph2">Agent</div>${days.map(d=>`<div class="ph2 ${d===today?'today':''}">${esc(fDs(d))}</div>`).join('')}
  ${rows.map(a=>`<div class="ag">${esc(a.name)}${a.id?`<div class="meta">${hrs(a).toLocaleString('fr-FR')} h</div>`:''}</div>${days.map(d=>`<div>${cell(a,d)}</div>`).join('')}`).join('')}</div></div>`:'<p class="empty">Aucun agent. Créez d’abord les fiches agents dans « Clients, sites et agents ».</p>'}
  <p class="meta">Cliquez sur une mission pour voir l’adresse, les accès, les consignes et les points de ronde.</p>`};
V.clients=()=>`<div class="head"><div><h1>Clients, sites et agents</h1><p>Fiches clients et tarifs, sites (accès, consignes, points de ronde, position GPS), fiches agents.</p></div><span class="sp"></span><div class="acts"><button class="btn ghost" data-act="newAg">Nouvel agent</button><button class="btn ghost" data-act="newSite">Nouveau site</button><button class="btn" data-act="newCli">Nouveau client</button></div></div>
  <div class="grid2">${S.clients.length?'':'<p class="empty">Aucun client pour l’instant. Commencez par « Nouveau client ».</p>'}${S.clients.map(c=>`<section class="card"><div class="acts"><h2>${esc(c.name)}</h2><span class="sp"></span><button class="btn ghost sm" data-act="editCli" data-id="${esc(c.id)}">Modifier</button></div>
  <p class="meta">${esc(c.contact)}<br>${esc(c.email)}<br>Tarif ${esc(eur(c.rate))}/h · intervention ${esc(eur(c.fee))}${+c.majNuit||+c.majDim?`<br>Majorations : nuit +${esc(+c.majNuit||0)} %, dimanche +${esc(+c.majDim||0)} %`:''}</p>
  ${S.sites.filter(s=>s.clientId===c.id).map(s=>`<div class="site"><div class="acts"><h3>${esc(s.name)}</h3><span class="sp"></span><button class="btn ghost sm" data-act="sitePos" data-id="${esc(s.id)}">Enregistrer ma position</button><button class="btn ghost sm" data-act="editSite" data-id="${esc(s.id)}">Modifier</button></div><div class="meta">${esc(s.address)}${s.lat!==''&&s.lat!=null?` · <a href="${esc(mapUrl(s.lat,s.lng))}" target="_blank" rel="noopener">position GPS</a>`:' · position GPS non renseignée'}</div><dl><dt>Moyens d’accès</dt><dd>${esc(s.access||'–')}</dd><dt>Consignes</dt><dd>${esc(s.rules||'–')}</dd><dt>Points de ronde</dt><dd>${pts(s).length?esc(pts(s).join(' · ')):'–'}</dd>${tele(s).length?`<dt>Télétransmetteur</dt><dd>${esc(tele(s).join(', '))}</dd>`:''}${+s.maxArrival?`<dt>Délai max d’arrivée</dt><dd>${esc(s.maxArrival)} min</dd>`:''}<dt>Rapports envoyés à</dt><dd>${esc(recipients(s.id).join(', ')||'–')}</dd></dl></div>`).join('')||'<p class="empty">Aucun site.</p>'}</section>`).join('')}</div>
  <section class="card" style="margin-top:16px"><div class="acts"><h2>Sociétés partenaires</h2><span class="sp"></span><button class="btn ghost sm" data-act="newPar">Nouvelle société</button></div>
  <table class="stack"><thead><tr><th>Société</th><th>Rôle</th><th>E-mail</th><th>Téléphone</th><th></th></tr></thead><tbody>${S.partners.map(p=>`<tr><td>${esc(p.name)}</td><td>${esc(p.kind||'–')}</td><td>${esc(p.email||'–')}</td><td>${esc(p.phone||'–')}</td><td class="n"><button class="btn ghost sm" data-act="editPar" data-id="${esc(p.id)}">Modifier</button></td></tr>`).join('')||'<tr><td colspan="5" class="empty">Aucune société partenaire.</td></tr>'}</tbody></table></section>
  <section class="card" style="margin-top:16px"><h2>Agents</h2>
  <table class="stack"><thead><tr><th>Nom</th><th>Téléphone</th><th>Carte CNAPS</th><th>Expiration</th><th>Qualifications</th><th></th></tr></thead><tbody>${S.agents.map(a=>`<tr><td>${esc(a.name)}</td><td>${esc(a.phone)}</td><td>${esc(a.card||'–')}</td><td>${a.cardExp?esc(D(a.cardExp).toLocaleDateString('fr-FR')):'–'} ${cardState(a)?`<span class="chip late">${esc(cardState(a))}</span>`:''}</td><td>${esc(a.quals||'–')}</td><td class="n"><button class="btn ghost sm" data-act="editAg" data-id="${esc(a.id)}">Modifier</button></td></tr>`).join('')||'<tr><td colspan="6" class="empty">Aucun agent.</td></tr>'}</tbody></table></section>`;
V.facturation=()=>{const pre=S.clients.map(c=>({c,...compute(c.id,F.month)})),inv=[...S.invoices].sort((a,b)=>b.num.localeCompare(a.num));
  return `<div class="head"><div><h1>Facturation</h1><p>Calculée automatiquement : heures réalisées (majorations de nuit et de dimanche comprises) et interventions.</p></div><span class="sp"></span><div class="acts"><input type="month" data-f="month" value="${esc(F.month)}" aria-label="Mois" style="width:auto">${!isNative?'<button class="btn ghost" data-act="csvInv">Exporter (CSV)</button>':''}<button class="btn" data-act="genInv">Générer les factures du mois</button></div></div>
  <section class="card"><h2>À facturer – ${esc(D(F.month+'-01').toLocaleDateString('fr-FR',{month:'long',year:'numeric'}))}</h2>
  <table class="stack"><thead><tr><th>Client</th><th class="n">Heures</th><th class="n">Interventions</th><th class="n">Total HT</th><th class="n">TTC</th></tr></thead><tbody>
  ${pre.map(p=>`<tr><td>${esc(p.c.name)}</td><td class="n">${p.lines.filter(l=>l.unit==='h').reduce((a,l)=>a+l.qty,0).toLocaleString('fr-FR')} h</td><td class="n">${p.lines.find(l=>l.unit==='u')?.qty||0}</td><td class="n">${eur(p.ht)}</td><td class="n">${eur(p.ttc)}</td></tr>`).join('')}
  <tr class="tot"><td>Total</td><td></td><td></td><td class="n">${eur(pre.reduce((a,p)=>a+p.ht,0))}</td><td class="n">${eur(pre.reduce((a,p)=>a+p.ttc,0))}</td></tr></tbody></table></section>
  <section class="card" style="margin-top:16px"><h2>Factures émises</h2>
  ${inv.length?`<table class="stack"><thead><tr><th>N°</th><th>Client</th><th>Période</th><th class="n">TTC</th><th>Statut</th></tr></thead><tbody>${inv.map(i=>`<tr class="click" data-act="viewInv" data-id="${esc(i.id)}" tabindex="0"><td>${esc(i.num)}</td><td>${esc(client(i.clientId).name||'')}</td><td>${esc(i.month)}</td><td class="n">${eur(i.ttc)}</td><td><span class="chip ${i.status==='payée'?'sent':''}">${esc(i.status)}</span></td></tr>`).join('')}</tbody></table>`:'<p class="empty">Aucune facture. Choisissez un mois puis « Générer les factures du mois ».</p>'}</section>`};
V.utilisateurs=()=>{const opts=(arr,v)=>arr.map(([a,b])=>`<option value="${esc(a)}" ${a===v?'selected':''}>${esc(b)}</option>`).join('');
  const roles=[['en_attente','En attente (aucun accès)'],['agent','Agent'],['exploitant','Exploitant'],['admin','Administrateur']];
  return `<div class="head"><div><h1>Utilisateurs</h1><p>Chaque personne crée son compte dans l’application ; vous lui donnez ici son rôle et, pour un agent, sa fiche.</p></div></div>
  <div class="card"><table class="stack"><thead><tr><th>Nom</th><th>E-mail</th><th>Rôle</th><th>Fiche agent</th></tr></thead><tbody>
  ${S.profiles.map(p=>`<tr><td>${esc(p.fullName||'–')}${p.id===uid?' (vous)':''}</td><td>${esc(p.email)}</td><td><select data-prof="role" data-id="${esc(p.id)}" aria-label="Rôle" ${p.id===uid?'disabled':''}>${opts(roles,p.role)}</select></td><td><select data-prof="agentId" data-id="${esc(p.id)}" aria-label="Fiche agent"><option value="">—</option>${opts(S.agents.map(a=>[a.id,a.name]),p.agentId)}</select></td></tr>`).join('')}
  </tbody></table></div><p class="meta">Rôles : l’agent voit ses missions et saisit la main courante et les rapports ; l’exploitant gère clients, sites, planning et valide les rapports ; l’administrateur a en plus la facturation et les utilisateurs.</p>`};

/* ---------- formulaires ---------- */
const opt=(arr,lbl)=>()=>arr().map(x=>[x.id,lbl(x)]);
const siteO=opt(()=>S.sites,s=>siteLbl(s.id)),agO=opt(()=>S.agents,a=>a.name),cliO=opt(()=>S.clients,c=>c.name);
const list=a=>()=>a.map(x=>[x,x]);
function field(f,v){const id='f_'+f.k,rq=f.req?'required':'',L=esc(f.l);
  if(f.t==='sel')return `<label for="${id}">${L}<select id="${id}" name="${f.k}" ${rq}>${f.o().map(([a,b])=>`<option value="${esc(a)}" ${a===v?'selected':''}>${esc(b)}</option>`).join('')}</select></label>`;
  if(f.t==='area')return `<label for="${id}">${L}<textarea id="${id}" name="${f.k}" ${rq}>${esc(v)}</textarea></label>`;
  if(f.t==='check')return `<label class="ck"><input type="checkbox" id="${id}" name="${f.k}" ${v?'checked':''}>${L}</label>`;
  if(f.t==='photos')return `<label for="${id}">${L}<input type="file" accept="image/*" multiple id="${id}" name="${f.k}"><span class="meta">6 photos au maximum par site.</span></label>`;
  if(f.t==='photo')return `<label for="${id}">${L}<input type="file" accept="image/*" capture="environment" id="${id}" name="${f.k}">${v?'<span class="meta">Une photo est déjà jointe ; en choisir une autre la remplace.</span>':''}</label>`;
  return `<label for="${id}">${L}<input id="${id}" name="${f.k}" type="${f.t==='num'?'number" step="any':f.t||'text'}" value="${esc(v??'')}" ${rq}></label>`}
let onDel=null;
function openForm(title,fields,data,onSave,delFn){
  const rows=fields.map(f=>f.pair?`<div class="f2">${field(f,data[f.k])}${field(f.pair,data[f.pair.k])}</div>`:field(f,data[f.k]));
  $('#dlg').innerHTML=`<h2>${esc(title)}</h2><form id="frm">${rows.join('')}<div class="acts">${delFn?'<button type="button" class="btn ghost danger" data-act="fdel">Supprimer</button>':''}<span class="sp"></span><button type="button" class="btn ghost" data-act="close">Annuler</button><button class="btn">Enregistrer</button></div></form>`;
  onDel=delFn||null;open();const all=fields.flatMap(f=>f.pair?[f,f.pair]:[f]);
  $('#frm').onsubmit=async e=>{e.preventDefault();const fd=new FormData(e.target),o={};
    for(const f of all){if(f.t==='photos'){o[f.k]=[];for(const file of fd.getAll(f.k))if(file&&file.size)o[f.k].push(await readPhoto(file))}else if(f.t==='photo'){const file=fd.get(f.k);o[f.k]=file&&file.size?await readPhoto(file):data[f.k]||''}else if(f.t==='check')o[f.k]=fd.has(f.k);else if(f.t==='num')o[f.k]=fd.get(f.k)===''?'':Number(fd.get(f.k));else o[f.k]=String(fd.get(f.k)||'').trim()}
    const msg=await onSave(o);close();render();toast(typeof msg==='string'&&msg?msg:'Enregistré')};
  setTimeout(()=>$('#dlg input,#dlg select,#dlg textarea')?.focus(),30)}
function readPhoto(file){return new Promise(r=>{const img=new Image();img.onload=()=>{const k=Math.min(1,640/Math.max(img.width,img.height)),c=document.createElement('canvas');c.width=Math.round(img.width*k);c.height=Math.round(img.height*k);c.getContext('2d').drawImage(img,0,0,c.width,c.height);URL.revokeObjectURL(img.src);r(c.toDataURL('image/jpeg',.6))};img.onerror=()=>r('');img.src=URL.createObjectURL(file)})}
const logF=[{k:'siteId',l:'Site',t:'sel',o:siteO,pair:{k:'agentId',l:'Agent',t:'sel',o:agO}},{k:'cat',l:'Catégorie',t:'sel',o:list(['Ronde','Prise de service','Fin de service','Intervention','Anomalie','Visiteur','Consigne','Autre']),pair:{k:'when',l:'Date et heure',t:'datetime-local',req:1}},{k:'text',l:'Description',t:'area',req:1},{k:'photo',l:'Photo (facultatif)',t:'photo'}];
function logForm(l){openForm(l?'Corriger l’entrée':'Nouvelle entrée de main courante',logF,l?{...l,when:local(l.ts)}:{siteId:F.site||S.sites[0]?.id,agentId:myAgent||S.agents[0]?.id,cat:'Ronde',when:nowLocal()},async o=>{o.ts=new Date(o.when).getTime();delete o.when;
  if(l){upsert('logs',o,l.id);return}const p=await getPos();if(p){o.lat=p.lat;o.lng=p.lng}upsert('logs',o)},null)}
const repF=[{k:'siteId',l:'Site',t:'sel',o:siteO,pair:{k:'agentId',l:'Agent',t:'sel',o:agO}},{k:'kind',l:'Type d’alarme',t:'sel',o:list(['Intrusion','Incendie','Technique','Agression','Fausse alarme']),pair:{k:'alarm',l:'Déclenchement',t:'datetime-local',req:1}},{k:'arrival',l:'Arrivée sur site',t:'datetime-local',pair:{k:'depart',l:'Départ du site',t:'datetime-local'}},{k:'find',l:'Constatations',t:'area',req:1},{k:'actions',l:'Actions menées',t:'area'},{k:'concl',l:'Conclusion',t:'area'},{k:'police',l:'Forces de l’ordre prévenues',t:'check'},{k:'photo',l:'Photo (facultatif)',t:'photo'}];
function repForm(r){openForm(r?'Modifier le rapport':'Nouveau rapport d’intervention',repF,r||{siteId:S.sites[0]?.id,agentId:myAgent||S.agents[0]?.id,kind:'Intrusion',alarm:nowLocal(),arrival:nowLocal()},o=>{if(!r)o.status=isA()?'brouillon':'à valider';upsert('reports',o,r?.id);return !r&&!isA()?'Rapport soumis pour validation':''},r&&isBoss()&&(()=>remove('reports',r.id)))}
const misF=[{k:'type',l:'Type de mission',t:'sel',o:list(['Ronde','Gardiennage','Intervention']),pair:{k:'siteId',l:'Site',t:'sel',o:siteO}},{k:'agentId',l:'Agent',t:'sel',o:()=>[['','Non affecté'],...agO()],pair:{k:'date',l:'Date (ou début de récurrence)',t:'date',req:1}},{k:'start',l:'Début',t:'time',req:1,pair:{k:'end',l:'Fin',t:'time',req:1}},{k:'rec',l:'Récurrence',t:'sel',o:()=>[['none','Aucune'],['daily','Tous les jours'],['weekdays','Jours ouvrés (lun–ven)'],['weekly','Chaque semaine']]}];
function misForm(m){openForm(m?'Modifier la mission':'Nouvelle mission',misF,m||{type:'Ronde',siteId:S.sites[0]?.id,date:today,start:'20:00',end:'22:00',rec:'none'},o=>{const x=upsert('missions',o,m?.id),bad=[...conflicts(today,ymd(addD(new Date(),28)))].some(k=>k.startsWith(x.id+'~')),g=agent(x.agentId);
  return bad?'Enregistré – attention : chevauchement d’horaires pour cet agent':g.name&&cardState(g)==='expirée'?'Enregistré – attention : carte CNAPS de l’agent expirée':''},m&&(()=>remove('missions',m.id)))}
const cliF=[{k:'name',l:'Raison sociale',req:1},{k:'contact',l:'Contact'},{k:'email',l:'E-mail pour l’envoi des rapports',t:'email'},{k:'rate',l:'Tarif horaire HT (€)',t:'num',pair:{k:'fee',l:'Forfait intervention HT (€)',t:'num'}},{k:'majNuit',l:'Majoration nuit 21 h–6 h (%)',t:'num',pair:{k:'majDim',l:'Majoration dimanche (%)',t:'num'}}];
const parO=()=>[['','—'],...S.partners.map(p=>[p.id,`${p.name}${p.kind?' ('+p.kind+')':''}`])];
const siteF=[{k:'clientId',l:'Client',t:'sel',o:cliO,pair:{k:'name',l:'Nom du site',req:1}},{k:'teletrans',l:'N° télétransmetteur (plusieurs : séparés par des virgules)',pair:{k:'stype',l:'Type de site',t:'sel',o:list(['','Entrepôt / logistique','Bureaux','Commerce','Industrie','Santé','Résidence / copropriété','Chantier','Établissement scolaire','Parking','Autre'])}},{k:'address',l:'Adresse'},{k:'lat',l:'Latitude',t:'num',pair:{k:'lng',l:'Longitude',t:'num'}},
  {k:'access',l:'Moyens d’accès (clés, badges, codes)',t:'area'},{k:'issues',l:'Informations d’issues',t:'area'},{k:'rondeExt',l:'Ronde extérieure',t:'check',pair:{k:'rondeInt',l:'Ronde intérieure (moyen d’accès obligatoire)',t:'check'}},{k:'rules',l:'Consignes d’intervention',t:'area'},{k:'points',l:'Points de contrôle de ronde (un par ligne)',t:'area'},
  {k:'maxArrival',l:'Délai maximal d’arrivée (min)',t:'num',pair:{k:'perimeter',l:'Périmètre de détection (m)',t:'sel',o:()=>[['500','500 m'],['750','750 m'],['1000','1 000 m']]}},
  {k:'contacts',l:'Contacts du site : un par ligne « Nom | Téléphone | E-mail | oui » (oui = reçoit les rapports)',t:'area'},
  {k:'r_inst',l:'Installateur',t:'sel',o:parO,pair:{k:'r_inst_rep',l:'reçoit les rapports',t:'check'}},{k:'r_tls',l:'Télésurveilleur (TLS)',t:'sel',o:parO,pair:{k:'r_tls_rep',l:'reçoit les rapports',t:'check'}},{k:'r_guard',l:'Gardiennage responsable',t:'sel',o:parO,pair:{k:'r_guard_rep',l:'reçoit les rapports',t:'check'}},{k:'r_client',l:'Client final',t:'sel',o:parO,pair:{k:'r_client_rep',l:'reçoit les rapports',t:'check'}},
  {k:'clientCode',l:'Code client',pair:{k:'orderRef',l:'Réf. commande site'}},{k:'tags',l:'Étiquettes (séparées par des virgules)',pair:{k:'groupName',l:'Groupe de sites'}},{k:'notes',l:'Notes',t:'area'},{k:'newDocs',l:'Ajouter des photos de reconnaissance',t:'photos'}];
function siteData(s){const r=s.roles||{},o={...s,perimeter:String(s.perimeter||500)};for(const k in ROLEN){o['r_'+k]=r[k]?.id||'';o['r_'+k+'_rep']=!!r[k]?.rep}return o}
async function siteSave(o,prev){const roles={};for(const k in ROLEN){if(o['r_'+k])roles[k]={id:o['r_'+k],rep:!!o['r_'+k+'_rep']};delete o['r_'+k];delete o['r_'+k+'_rep']}o.roles=roles;
  const docs=[...(Array.isArray(prev?.docs)?prev.docs:[]),...(o.newDocs||[])].slice(-6);delete o.newDocs;o.docs=docs;o.perimeter=+o.perimeter||500;if(o.maxArrival==='')o.maxArrival='';return o}
const parF=[{k:'name',l:'Société',req:1,pair:{k:'kind',l:'Rôle habituel',t:'sel',o:list(['Installateur','Télésurveilleur (TLS)','Gardiennage','Client final','Autre'])}},{k:'email',l:'E-mail (rapports)',t:'email',pair:{k:'phone',l:'Téléphone',t:'tel'}}];
const agF=[{k:'name',l:'Nom',req:1,pair:{k:'phone',l:'Téléphone',t:'tel'}},{k:'card',l:'N° de carte professionnelle CNAPS',pair:{k:'cardExp',l:'Expiration de la carte',t:'date'}},{k:'quals',l:'Qualifications (SSIAP, cynophile…)'}];

/* ---------- détails ---------- */
function mailText(r){const s=site(r.siteId),c=client(s.clientId);return `À : ${recipients(r.siteId).join(', ')}\nObjet : Rapport d’intervention – ${s.name||''} – ${fDT(r.alarm)}\n\nBonjour,\n\nVeuillez trouver ci-dessous le rapport d’intervention sur alarme.\n\nSite : ${s.name||''}, ${s.address||''}\nType d’alarme : ${r.kind}\nDéclenchement : ${fDT(r.alarm)}\nArrivée sur site : ${fDT(r.arrival)}${delay(r)!=null?` (délai ${delay(r)} min)`:''}\nDépart : ${fDT(r.depart)}\nAgent : ${agent(r.agentId).name||''}\n\nConstatations :\n${r.find||''}\n\nActions menées :\n${r.actions||''}\n\nConclusion :\n${r.concl||''}\n\nForces de l’ordre prévenues : ${r.police?'oui':'non'}\n\nCordialement,\nCefia Sécurité – PC sécurité`}
function mailtoRep(r){const t=mailText(r).split('\n'),subj=t[1].replace(/^Objet : /,''),body=t.slice(3).join('\n');return `mailto:${recipients(r.siteId).join(',')}?subject=${encodeURIComponent(subj)}&body=${encodeURIComponent(body)}`}
function viewRep(r){if(!r.id)return;
  $('#dlg').innerHTML=`<div class="acts"><h2>${esc(r.kind)} · ${esc(site(r.siteId).name||'')}</h2><span class="sp"></span><span class="chip ${repCls(r.status)}">${esc(r.status)}</span></div>
  <dl><dt>Client</dt><dd>${esc(client(site(r.siteId).clientId).name||'–')}</dd><dt>Déclenchement</dt><dd>${esc(fDT(r.alarm))}</dd><dt>Arrivée</dt><dd>${esc(fDT(r.arrival))}${delay(r)!=null?` · délai ${delay(r)} min`:''}</dd><dt>Départ</dt><dd>${esc(fDT(r.depart))}</dd><dt>Agent</dt><dd>${esc(agent(r.agentId).name||'')}</dd><dt>Constatations</dt><dd>${esc(r.find)}</dd><dt>Actions</dt><dd>${esc(r.actions||'–')}</dd><dt>Conclusion</dt><dd>${esc(r.concl||'–')}</dd><dt>Forces de l’ordre</dt><dd>${r.police?'Prévenues':'Non'}</dd></dl>
  ${r.photo?`<img class="ph" src="${esc(r.photo)}" alt="Photo jointe">`:''}
  ${isA()?`<h3 style="margin-top:16px">Envoi au client</h3><pre class="mail">${esc(mailText(r))}</pre>`:''}
  <div class="acts">${canW()&&mine(r)&&(isA()||r.status!=='envoyé')?`<button class="btn ghost" data-act="editRep" data-id="${esc(r.id)}">Modifier</button>`:''}${isA()&&!isNative?`<button class="btn ghost" data-act="pdfRep" data-id="${esc(r.id)}">PDF</button>`:''}${!isA()&&mine(r)&&r.status==='brouillon'?`<button class="btn ghost" data-act="submitRep" data-id="${esc(r.id)}">Soumettre pour validation</button>`:''}<span class="sp"></span><button class="btn ghost" data-act="close">Fermer</button>${isA()&&!isNative?`<a class="btn ghost" style="display:inline-flex;align-items:center;text-decoration:none" href="${esc(mailtoRep(r))}">Ouvrir dans la messagerie</a>`:''}${isA()&&r.status!=='envoyé'?`<button class="btn" data-act="sendRep" data-id="${esc(r.id)}">Valider : copier le mail et marquer envoyé</button>`:''}</div>${!isA()&&r.status!=='envoyé'?'<p class="meta">Le rapport sera vérifié puis envoyé au client par l’exploitation.</p>':''}`;
  open()}
function viewOcc(key){const date=key.split('~')[1],o=occurrences(date,date).find(x=>x.key===key);if(!o)return;const st=live(o),s=site(o.m.siteId),own=isA()||o.m.agentId===myAgent,pl=o.m.type==='Ronde'?pts(s):[],d=S.done[key]||{};
  $('#dlg').innerHTML=`<div class="acts"><h2>${esc(o.m.type)} · ${esc(s.name||'')}</h2><span class="sp"></span>${chip(st)}</div>
  <dl><dt>Date</dt><dd>${esc(fD(o.date))}, ${esc(o.m.start)} → ${esc(o.m.end)} (${dur(o.m).toLocaleString('fr-FR')} h)</dd><dt>Agent</dt><dd>${esc(agent(o.m.agentId).name||'Non affecté')}</dd><dt>Adresse</dt><dd>${esc(s.address||'')}${s.lat!==''&&s.lat!=null?` · <a href="${esc(mapUrl(s.lat,s.lng))}" target="_blank" rel="noopener">itinéraire</a>`:''}</dd><dt>Moyens d’accès</dt><dd>${esc(s.access||'–')}</dd><dt>Consignes</dt><dd>${esc(s.rules||'–')}</dd></dl>
  ${pl.length?`<h3>Points de contrôle · ${Object.keys(d.pts||{}).length}/${pl.length}</h3><div style="margin:8px 0 16px">${pl.map((p,i)=>{const t=d.pts?.[i];return `<div class="ptl"><span>${esc(p)}</span><span class="sp"></span>${t?`<span class="chip sent">pointé à ${esc(fT(t))}</span>`:st==='en cours'&&canW()&&own?`<button class="btn sm" data-act="pt" data-id="${esc(key+'#'+i)}">Pointer</button>`:'<span class="meta">non pointé</span>'}</div>`}).join('')}</div>`:''}
  <div class="acts">${isA()?`<button class="btn ghost" data-act="editMis" data-id="${esc(o.m.id)}">Modifier la mission</button>`:''}<span class="sp"></span>${!canW()||!own?'':st==='en cours'?`<button class="btn" data-act="end" data-id="${esc(key)}">Terminer</button>`:st==='terminée'?(isA()?`<button class="btn ghost" data-act="reopen" data-id="${esc(key)}">Rouvrir</button>`:''):`<button class="btn" data-act="start" data-id="${esc(key)}">Démarrer</button>`}</div>`;
  open()}
function viewInv(i){if(!i.id)return;const c=client(i.clientId);
  $('#dlg').innerHTML=`<div class="inv"><div class="acts"><h2>Facture ${esc(i.num)}</h2><span class="sp"></span><span class="chip ${i.status==='payée'?'sent':''}">${esc(i.status)}</span></div>
  <p class="meta">Émise le ${esc(new Date(i.date).toLocaleDateString('fr-FR'))} · période ${esc(i.month)}</p><h3>${esc(c.name||'')}</h3><p class="meta">${esc(c.contact||'')}<br>${esc(c.email||'')}</p>
  <table><thead><tr><th>Désignation</th><th class="n">Qté</th><th class="n">P.U. HT</th><th class="n">Total HT</th></tr></thead><tbody>${(i.lines||[]).map(l=>`<tr><td>${esc(l.label)}</td><td class="n">${(+l.qty).toLocaleString('fr-FR')} ${l.unit==='h'?'h':''}</td><td class="n">${eur(l.pu)}</td><td class="n">${eur(l.qty*l.pu)}</td></tr>`).join('')}
  <tr><td colspan="3" class="n">Total HT</td><td class="n">${eur(i.ht)}</td></tr><tr><td colspan="3" class="n">TVA 20 %</td><td class="n">${eur(i.tva)}</td></tr><tr class="tot"><td colspan="3" class="n">Total TTC</td><td class="n">${eur(i.ttc)}</td></tr></tbody></table></div>
  <div class="acts" style="margin-top:16px"><button class="btn ghost danger" data-act="delInv" data-id="${esc(i.id)}">Supprimer</button><span class="sp"></span>${!isNative?`<button class="btn ghost" data-act="pdfInv" data-id="${esc(i.id)}">PDF</button>`:''}${i.status!=='payée'?`<button class="btn" data-act="payInv" data-id="${esc(i.id)}">Marquer payée</button>`:''}</div>`;
  open()}

/* ---------- moteur ---------- */
let lastFocus=null;
function open(){lastFocus=document.activeElement;$('#ov').hidden=false}
function close(){$('#ov').hidden=true;$('#dlg').innerHTML='';lastFocus?.focus?.()}
let tt;function toast(t){const e=$('#toast');e.textContent=t;e.hidden=false;clearTimeout(tt);tt=setTimeout(()=>e.hidden=true,2600)}
async function copy(t){try{await navigator.clipboard.writeText(t);toast('Copié dans le presse-papiers')}catch(e){toast('Copie impossible : sélectionnez le texte')}}
async function setOcc(key,st){const[id,date]=key.split('~'),m=by(S.missions,id),prev=S.done[key]||{},s=site(m.siteId);
  close();toast(st==='en cours'?'Localisation…':'Enregistrement…');
  const p=st==='planifiée'?null:await getPos();
  putOcc({...prev,key,missionId:id,date,st,t:Date.now(),pts:st==='planifiée'?{}:prev.pts||{},lat:p?p.lat:prev.lat??'',lng:p?p.lng:prev.lng??''});
  if(st!=='planifiée'){const lbl=st==='en cours'?'Prise de service':'Fin de service';
    upsert('logs',{siteId:m.siteId,agentId:m.agentId,ts:Date.now(),cat:lbl,text:`${lbl} – ${m.type} prévue le ${date} ${m.start}–${m.end}.${p?'':' Position GPS indisponible.'}`,lat:p?p.lat:'',lng:p?p.lng:''});
    if(p&&s.lat!==''&&s.lat!=null){const dm=Math.round(distM(p,{lat:+s.lat,lng:+s.lng}));if(dm>300)upsert('logs',{siteId:m.siteId,agentId:m.agentId,ts:Date.now()+1,cat:'Anomalie',text:`${lbl} enregistrée à ${dm} m du site.`,lat:p.lat,lng:p.lng})}}
  const pl=m.type==='Ronde'?pts(s):[];if(st==='terminée'&&pl.length){const miss=pl.filter((_,i)=>!S.done[key].pts[i]);if(miss.length)upsert('logs',{siteId:m.siteId,agentId:m.agentId,ts:Date.now()+2,cat:'Anomalie',text:`Ronde incomplète : ${pl.length-miss.length}/${pl.length} points pointés. Non pointés : ${miss.join(', ')}.`})}
  render();toast(st==='en cours'?'Mission démarrée':st==='terminée'?'Mission terminée':'Mission rouverte');scheduleReminders()}
const routes=Object.keys(V);
function render(){if($('#app').hidden)return;today=ymd(new Date());month=today.slice(0,7);
  const STAFF=['clients','carte'],BOSS=['facturation','utilisateurs'];let r=routes.includes(location.hash.slice(1))?location.hash.slice(1):'tableau';
  if((!isA()&&STAFF.includes(r))||(!isBoss()&&BOSS.includes(r)))r='tableau';
  for(const a of document.querySelectorAll('nav a')){const h=a.getAttribute('href').slice(1);a.toggleAttribute('aria-current',h===r);a.hidden=(!isA()&&STAFF.includes(h))||(!isBoss()&&BOSS.includes(h))}
  $('#sosBtn').hidden=ROLE!=='agent';sosBar();updNet();
  if(r==='carte'&&onMap&&$('#map')){drawMap();return}onMap=r==='carte';$('#view').innerHTML=V[r]();if(onMap)drawMap()}
function soft(){const a=document.activeElement;if(a&&a.closest&&a.closest('#view')&&a.matches('input,select,textarea')){pending=true;return}render()}
const acts={
  close,logout:async()=>{try{await sb.auth.signOut()}catch(e){}localStorage.removeItem(CACHE);location.reload()},
  newLog:()=>logForm(),editLog:id=>logForm(by(S.logs,id)),newRep:()=>repForm(),editRep:id=>repForm(by(S.reports,id)),viewRep:id=>viewRep(by(S.reports,id)),
  pdfRep:id=>pdfRep(by(S.reports,id)).catch(()=>toast('PDF impossible')),pdfInv:id=>pdfInv(by(S.invoices,id)).catch(()=>toast('PDF impossible')),
  submitRep:id=>{upsert('reports',{status:'à valider'},id);close();render();toast('Rapport soumis pour validation')},
  sendRep:id=>{const r=by(S.reports,id);copy(mailText(r));upsert('reports',{status:'envoyé'},id);close();render()},
  newMis:()=>misForm(),editMis:id=>misForm(by(S.missions,id)),occ:viewOcc,start:k=>setOcc(k,'en cours'),end:k=>setOcc(k,'terminée'),reopen:k=>setOcc(k,'planifiée'),
  pt:v=>{const[k,i]=v.split('#'),d={...(S.done[k]||{key:k,missionId:k.split('~')[0],date:k.split('~')[1],st:'en cours'})};d.pts={...(d.pts||{}),[i]:Date.now()};putOcc(d);viewOcc(k);soft();toast('Point de contrôle enregistré')},
  wk:n=>{F.week=+n?ymd(addD(D(F.week),+n)):monday(today);render()},
  newCli:()=>openForm('Nouveau client',cliF,{rate:25,fee:90,majNuit:10,majDim:25},o=>{upsert('clients',o)}),editCli:id=>openForm('Modifier le client',cliF,by(S.clients,id),o=>{upsert('clients',o,id)},()=>{remove('clients',id);S.sites=S.sites.filter(s=>s.clientId!==id)}),
  newSite:()=>{if(!S.clients.length)return toast('Créez d’abord un client');openForm('Nouveau site',siteF,siteData({clientId:S.clients[0].id,perimeter:500}),async o=>{upsert('sites',await siteSave(o,null))})},editSite:id=>{const s=by(S.sites,id);openForm('Modifier le site',siteF,siteData(s),async o=>{upsert('sites',await siteSave(o,s),id)},()=>remove('sites',id))},
  sitePos:async id=>{toast('Localisation…');const p=await getPos();if(!p)return toast('Position indisponible : autorisez la localisation');upsert('sites',{lat:p.lat,lng:p.lng},id);render();toast('Position du site enregistrée')},
  newAg:()=>openForm('Nouvel agent',agF,{},o=>{upsert('agents',o)}),editAg:id=>openForm('Modifier l’agent',agF,by(S.agents,id),o=>{upsert('agents',o,id)},()=>remove('agents',id)),
  fdel:()=>{if(!onDel)return;const b=$('[data-act=fdel]');if(b.dataset.sure){onDel();close();render();toast('Supprimé')}else{b.dataset.sure=1;b.textContent='Confirmer la suppression'}},
  genInv:()=>{let n=0;for(const c of S.clients){const p=compute(c.id,F.month);if(!p.ht)continue;const ex=S.invoices.find(i=>i.clientId===c.id&&i.month===F.month);if(ex?.status==='payée')continue;
    const num=ex?.num||`F-${F.month.replace('-','')}-${pad(S.invoices.filter(i=>i.month===F.month).length+1)}`,inv={...p,id:ex?.id||uuid(),num,clientId:c.id,month:F.month,date:Date.now(),status:'émise'};
    S.invoices=S.invoices.filter(i=>i.id!==inv.id);S.invoices.push(inv);run({op:'ups',t:'invoices',row:toDB('invoices',inv)});n++}render();toast(n?`${n} facture(s) générée(s) ou mise(s) à jour`:'Rien à facturer sur ce mois')},
  viewInv:id=>viewInv(by(S.invoices,id)),payInv:id=>{upsert('invoices',{status:'payée'},id);close();render();toast('Facture marquée payée')},
  delInv:id=>{const b=$('[data-act=delInv]');if(b.dataset.sure){remove('invoices',id);close();render()}else{b.dataset.sure=1;b.textContent='Confirmer la suppression'}},
  csvLogs:()=>saveFile(`Main-courante-${today}.csv`,csv([['Date','Heure','Site','Client','Agent','Catégorie','Description','Saisi par','Latitude','Longitude','Corrections'],...filteredLogs().map(l=>[ymd(new Date(l.ts)),fT(l.ts),site(l.siteId).name||'',client(site(l.siteId).clientId).name||'',agent(l.agentId).name||'',l.cat,l.text,pname(l.by),l.lat,l.lng,(l.hist||[]).length])])),
  csvInv:()=>saveFile(`Factures-${today}.csv`,csv([['Numéro','Client','Période','Émise le','HT','TVA','TTC','Statut'],...[...S.invoices].sort((a,b)=>a.num.localeCompare(b.num)).map(i=>[i.num,client(i.clientId).name||'',i.month,new Date(i.date).toLocaleDateString('fr-FR'),(+i.ht).toFixed(2).replace('.',','),(+i.tva).toFixed(2).replace('.',','),(+i.ttc).toFixed(2).replace('.',','),i.status])])),
  sos:()=>{$('#dlg').innerHTML=`<h2>Déclencher l’alerte ?</h2><p>Le PC sécurité reçoit immédiatement une alerte avec votre position.</p>${CFG.PC_TEL?`<p>Si vous n’avez pas de réseau, appelez le PC : <strong>${esc(CFG.PC_TEL)}</strong></p>`:''}<div class="acts"><button class="btn ghost" data-act="close">Annuler</button><span class="sp"></span><button class="btn sosbtn big" data-act="sosGo">OUI, ALERTER</button></div>`;open()},
  sosGo:async()=>{close();toast('Alerte en cours d’envoi…');const p=await getPos();upsert('alerts',{agentId:myAgent||'',ts:Date.now(),lat:p?p.lat:'',lng:p?p.lng:'',kind:'PTI'});
    if(myAgent)upsert('logs',{siteId:'',agentId:myAgent,ts:Date.now(),cat:'Anomalie',text:'Alerte PTI déclenchée par l’agent.',lat:p?p.lat:'',lng:p?p.lng:''});
    toast(navigator.onLine?'Alerte envoyée au PC sécurité':`Pas de réseau : l’alerte partira dès le retour du réseau.${CFG.PC_TEL?' Appelez le PC : '+CFG.PC_TEL:''}`)},
  viewInt,newInt:k=>{if(!S.sites.length)return toast('Créez d’abord un site');openForm(k==='alarme'?'Lancer une intervention sur alarme':'Planifier une intervention technique',intF(k),{kind:k,siteId:S.sites[0].id,motif:(k==='alarme'?MOTIFS:MOTIFS_T)[0],[k==='alarme'?'alarmAt':'plannedAt']:nowLocal(),agentId:''},o=>{o.kind=k;o.status=o.agentId?'affectee':'non_affectee';if(o.agentId)o.assignedAt=Date.now();const x=upsert('interventions',o);return o.agentId?'Intervention lancée et affectée':'Intervention lancée – à affecter'})},
  assignInt:id=>{const i=by(S.interventions,id);openForm('Affecter l’intervention',[{k:'agentId',l:'Agent',t:'sel',o:agO}],{agentId:i.agentId||S.agents[0]?.id},o=>{upsert('interventions',{agentId:o.agentId,status:['non_affectee','affectee'].includes(i.status)?'affectee':i.status,assignedAt:Date.now()},id);intLog({...i,agentId:o.agentId},`affectée à ${agent(o.agentId).name||''}`);return 'Agent prévenu'})},
  goInt:async id=>{const i=by(S.interventions,id);close();const p=await getPos();upsert('interventions',{status:'en_route',enRouteAt:Date.now()},id);intLog(i,'agent en route',p);render();toast('En route')},
  onsiteInt:async id=>{const i=by(S.interventions,id),s=site(i.siteId);close();toast('Localisation…');const p=await getPos();const o={status:'sur_place',onSiteAt:Date.now(),lat:p?p.lat:'',lng:p?p.lng:''};if(!i.enRouteAt)o.enRouteAt=Date.now();upsert('interventions',o,id);
    let extra='';if(p&&s.lat!==''&&s.lat!=null){const dm=Math.round(distM(p,{lat:+s.lat,lng:+s.lng}));if(dm>(+s.perimeter||500))extra=` – ATTENTION : position à ${dm} m du site`}intLog(i,`agent sur place (délai ${fmtMin(iArr({...i,...o}))})${extra}`,p);render();toast(extra?'Sur place – position éloignée du site signalée':'Arrivée sur place enregistrée')},
  doneInt:id=>{const i=by(S.interventions,id);close();openForm('Rapport d’intervention',repF,{siteId:i.siteId,agentId:i.agentId||myAgent,kind:/Incendie/.test(i.motif)?'Incendie':/Agression/.test(i.motif)?'Agression':/Intrusion/.test(i.motif)?'Intrusion':'Technique',alarm:local(iStart(i)),arrival:i.onSiteAt?local(tms(i.onSiteAt)):nowLocal(),depart:nowLocal()},o=>{o.status=isA()?'brouillon':'à valider';o.interventionId=id;const r=upsert('reports',o);upsert('interventions',{status:'terminee',doneAt:Date.now(),reportId:r.id},id);intLog(i,'rapport rédigé, agent reparti');return 'Rapport enregistré'})},
  closeInt:id=>{const i=by(S.interventions,id);upsert('interventions',{status:'cloturee',closedAt:Date.now()},id);intLog(i,'clôturée');close();render();toast('Intervention clôturée')},
  cancelInt:id=>{const i=by(S.interventions,id);$('#dlg').innerHTML=`<h2>Annuler l’intervention n° ${esc(i.num||'')} ?</h2><p>Elle restera dans l’historique avec le statut « Annulée ».</p><div class="acts"><button class="btn ghost" data-act="close">Retour</button><span class="sp"></span><button class="btn sig" data-act="cancelIntGo" data-id="${esc(id)}">Annuler l’intervention</button></div>`;open()},
  cancelIntGo:id=>{const i=by(S.interventions,id);upsert('interventions',{status:'annulee',closedAt:Date.now()},id);intLog(i,'annulée');close();render()},
  newPar:()=>openForm('Nouvelle société partenaire',parF,{},o=>{upsert('partners',o)}),editPar:id=>openForm('Modifier la société',parF,by(S.partners,id),o=>{upsert('partners',o,id)},()=>remove('partners',id)),
  handleAlert:id=>{upsert('alerts',{handledBy:uid,handledAt:Date.now()},id);render();toast('Alerte prise en charge')}
};
document.addEventListener('click',e=>{const t=e.target.closest('[data-act]');if(t&&acts[t.dataset.act]){e.preventDefault();acts[t.dataset.act](t.dataset.id)}else if(e.target.id==='ov')close()});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!$('#ov').hidden)close();if(e.key==='Enter'&&e.target.matches&&e.target.matches('tr[data-act]'))e.target.click()});
document.addEventListener('input',e=>{const k=e.target.dataset&&e.target.dataset.f;if(!k)return;F[k]=e.target.value;if(k==='q'||k==='rq'){const pos=e.target.selectionStart;render();const el=$(`[data-f=${k}]`);el.focus();el.setSelectionRange(pos,pos)}else render()});
document.addEventListener('change',async e=>{const k=e.target.dataset&&e.target.dataset.prof;if(!k)return;const id=e.target.dataset.id,v=e.target.value,p=by(S.profiles,id);p[k]=v;
  const{error}=await sb.from('profiles').update({[snake(k)]:v||null}).eq('id',id);toast(error?'Refusé : '+error.message:'Utilisateur mis à jour');if(error)loadAll()});
document.addEventListener('focusout',()=>{if(pending){pending=false;setTimeout(soft,0)}});
window.addEventListener('hashchange',render);
window.addEventListener('online',flush);window.addEventListener('offline',updNet);
setInterval(flush,20000);setInterval(()=>{if($('#ov').hidden)soft()},30000);
document.addEventListener('visibilitychange',()=>{if(!document.hidden){flush();loadAll()}});

/* ---------- connexion ---------- */
function authView(mode,msg){$('#app').hidden=true;const a=$('#auth');a.hidden=false;
  const head='<img src="logo.jpg" alt="Cefia Sécurité"><h1>ManaSystems</h1>';
  if(!configured){a.innerHTML=`<div class="authcard">${head}<p class="c">Application non configurée.</p><p>Renseignez l’adresse et la clé Supabase dans le fichier <strong>www/config.js</strong>, comme indiqué dans le guide d’installation.</p></div>`;return}
  if(mode==='pending'){a.innerHTML=`<div class="authcard">${head}<p class="c">Compte créé : ${esc(ME?.email||'')}</p><p>Votre accès doit être validé par un administrateur de Cefia Sécurité. Revenez ici une fois prévenu.</p><div class="acts" style="margin-top:16px"><button class="btn ghost" data-act="logout">Se déconnecter</button><span class="sp"></span><button class="btn" id="recheck">Vérifier à nouveau</button></div></div>`;$('#recheck').onclick=()=>location.reload();return}
  const su=mode==='signup';
  a.innerHTML=`<div class="authcard">${head}<p class="c">${su?'Créer votre compte':'Plateforme d’exploitation Cefia Sécurité'}</p><form id="af">${su?'<label>Nom et prénom<input name="n" required autocomplete="name"></label>':''}<label>E-mail<input name="e" type="email" required autocomplete="email"></label><label>Mot de passe<input name="p" type="password" required minlength="8" autocomplete="${su?'new-password':'current-password'}"></label><p class="msg" id="amsg">${esc(msg||'')}</p><button class="btn big">${su?'Créer mon compte':'Se connecter'}</button></form><div style="text-align:center;margin-top:8px"><button class="link" id="sw">${su?'J’ai déjà un compte':'Créer un compte'}</button></div></div>`;
  $('#sw').onclick=()=>authView(su?'login':'signup');
  $('#af').onsubmit=async e=>{e.preventDefault();const f=new FormData(e.target),em=String(f.get('e')).trim(),pw=String(f.get('p'));$('#amsg').textContent='…';
    if(su){const{data,error}=await sb.auth.signUp({email:em,password:pw,options:{data:{full_name:String(f.get('n')).trim()}}});if(error)return $('#amsg').textContent=frErr(error);
      if(data.session)return start(data.session);return authView('login','Compte créé. Confirmez votre e-mail si demandé, puis connectez-vous.')}
    const{data,error}=await sb.auth.signInWithPassword({email:em,password:pw});if(error)return $('#amsg').textContent=frErr(error);start(data.session)}}
const frErr=e=>/Invalid login/i.test(e.message)?'E-mail ou mot de passe incorrect.':/already registered/i.test(e.message)?'Un compte existe déjà avec cet e-mail.':/Password/i.test(e.message)?'Mot de passe trop court (8 caractères minimum).':netErr(e)?'Pas de connexion internet.':e.message;
async function start(sess){uid=sess.user.id;let prof=null;const cached=loadCache();
  try{const{data,error}=await sb.from('profiles').select('*').eq('id',uid).maybeSingle();if(error)throw error;prof=data?fromDB('profiles',data):null}catch(e){if(!netErr(e))return authView('login','Erreur : '+(e.message||''));prof=cached}
  ME=prof;ROLE=prof?prof.role:'en_attente';myAgent=prof&&prof.agentId||'';
  if(ROLE==='en_attente'){ME=ME||{email:sess.user.email};return authView('pending')}
  $('#auth').hidden=true;$('#app').hidden=false;$('#who').textContent=`${ME.fullName||ME.email} · ${ROLEL[ROLE]}`;
  render();await loadAll();subscribe();flush()}
async function boot(){if(!sb)return authView('login');
  sb.auth.onAuthStateChange((ev)=>{if(ev==='SIGNED_OUT'){channel=null;authView('login')}});
  let sess=null;try{sess=(await sb.auth.getSession()).data.session}catch(e){}
  if(sess)start(sess);else authView('login')}
boot();
if(isNative){const App=plug('App');if(App)App.addListener('backButton',()=>{if(!$('#ov').hidden)close();else if(location.hash&&location.hash!=='#tableau')location.hash='#tableau'})}
}
