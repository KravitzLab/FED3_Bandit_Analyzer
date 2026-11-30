
const $=id=>document.getElementById(id), esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]),finite=Number.isFinite,mean=a=>a.length?a.reduce((s,x)=>s+x,0)/a.length:NaN,uniq=a=>[...new Set(a)],num=s=>s==null||String(s).trim()===''?NaN:Number(s),fmt=x=>typeof x==='number'?finite(x)?+x.toFixed(5):'—':x??'',median=a=>{a=a.filter(finite).sort((a,b)=>a-b);let n=a.length;return n?(a[(n-1)>>1]+a[n>>1])/2:NaN};
const pages=['Recordings','Metadata key','Quality Control','Group comparisons','Day and night','Reversals','Heatmap and PCA','RL fitting'];let files=[],key=[],logs=[],page=0,idx=0,gx='Group',gh='',metric='PeakAccuracy',phase='PeakAccuracy',day=7,night=19,fitWorker=null,progress='',demoMode=false,ref='',pair='',focusTask='',features=null;
let selectedProtocol='',protocolSignature='',analysisUnit='Recording',excludeCircadianGaps=false,fr1CommonDuration=false;const approvedMixed=new Set();
const cols=()=>uniq(['Session_type','Group','Exclude',...files.flatMap(f=>Object.keys(f.meta))]).filter(k=>!['filename','match_status'].includes(k)),field=(label,html)=>'<label class="field">'+esc(label)+html+'</label>',opts=(arr,val)=>arr.map(v=>'<option '+(v===val?'selected':'')+' value="'+esc(v)+'">'+esc(v||'All')+'</option>').join(''),sel=(id,arr,val)=>'<select id="'+id+'">'+opts(arr,val)+'</select>',table=(rows,highlightP=false)=>{if(!rows.length)return '<p>No results available.</p>';let keys=uniq(rows.flatMap(Object.keys));return '<div class="scroll"><table><thead><tr>'+keys.map(k=>'<th>'+esc(k)+'</th>').join('')+'</tr></thead><tbody>'+rows.map(r=>'<tr>'+keys.map(k=>'<td'+(highlightP&&['p','p_BH'].includes(k)&&Number.isFinite(r[k])&&r[k]<0.05?' class="significant-p"':'')+'>'+esc(highlightP&&['p','p_BH'].includes(k)&&Number.isFinite(r[k])&&r[k]>=0&&r[k]<0.0001?'p<0.0001':fmt(r[k]))+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>'};
function save(name,rows){if(!rows.length)return;let keys=uniq(rows.flatMap(Object.keys)),data=rows.map(r=>keys.map(k=>typeof r[k]==='number'&&!finite(r[k])?'':r[k]??''));let a=document.createElement('a');a.href=URL.createObjectURL(new Blob(['\uFEFF',Papa.unparse({fields:keys,data},{escapeFormulae:true})],{type:'text/csv'}));a.download=name+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000)}
function time(s){if(!s)return NaN;let m=String(s).trim().match(/^(\d{1,4})[/:.-](\d{1,2})[/:.-](\d{1,4})[ T](\d{1,2}):(\d{2})(?::(\d{2})(?:\.(\d+))?)?\s*(AM|PM)?$/i);if(!m)return NaN;let [y,mo,d]=m[1].length===4?[+m[1],+m[2],+m[3]]:[+m[3],+m[1],+m[2]];if(y<100)y+=2000;let h=+m[4];if(m[8])h=h%12+(m[8].toUpperCase()==='PM'?12:0);const t=Date.UTC(y,mo-1,d,h,+m[5],+m[6]||0,Number(('0.'+(m[7]||'0')))*1000),check=new Date(t);return check.getUTCFullYear()===y&&check.getUTCMonth()===mo-1&&check.getUTCDate()===d&&check.getUTCHours()===h&&+m[5]<60&&(+m[6]||0)<60? t:NaN}
const norm=s=>s.replace(/^\uFEFF/,'').trim().toLowerCase().replace(/[^a-z0-9]/g,''),stem=s=>s.split(/[\\/]/).pop().replace(/\.csv$/i,'').toLowerCase(),choice=r=>r.e==='Left'||r.e==='Right',skip=new Set(['Pellet','LeftinTimeOut','RightinTimeout','LeftDuringDispense','RightDuringDispense','LeftWithPellet','RightWithPellet','LeftShort','RightShort']);
function normalizeProbabilities(pl,pr){
 if(finite(pl)&&finite(pr)&&pl>=0&&pr>=0&&Math.abs(pl+pr-1)<1e-6){pl*=100;pr*=100}
 return [pl,pr];
}
function probabilitySide(pl,pr){
 if(finite(pl)&&finite(pr)&&pl!==pr&&pl>=0&&pr>=0&&Math.abs(pl+pr-100)<1e-6)return pl>pr?'Left':'Right';
 if(finite(pr)&&!finite(pl)&&pr>=0&&pr<=100&&pr!==50)return pr>50?'Right':'Left';
 if(finite(pl)&&!finite(pr)&&pl>=0&&pl<=100&&pl!==50)return pl>50?'Left':'Right';return '';
}
function parse(name,raw){let p=Papa.parse(raw.trim(),{header:true,skipEmptyLines:'greedy',transformHeader:norm}),headers=p.meta.fields;if(!headers?.includes('event')||!p.data.length)throw Error('Not a FED recording: missing Event column or data');const hasTime=headers.some(h=>['mmddyyyyhhmmss','datetime','timestamp','date'].includes(h)),hasFed=headers.some(h=>['pelletcount','leftpokecount','rightpokecount','leftcount','rightcount','blockpelletcount','highprobpoke','activepoke','probright','probleft','motorturns','retrievaltime','sessiontype','devicenumber'].includes(h));if(!hasTime||!hasFed)throw Error('Not a FED recording: expected timestamp and FED-specific columns');if(p.errors.some(e=>e.code!=='UndetectableDelimiter'))throw Error(p.errors[0].message);if(!headers.includes('probright')&&headers.includes('devicenumber')&&p.data.some(r=>finite(num(r.sessiontype)))){for(let r of p.data){r.probright=r.devicenumber;r.probleft=r.sessiontype}}let session='',rows=p.data.map(d=>{session||=d.sessiontype||d.session||'';let pr=num(d.probright),pl=num(d.probleft),rich=(d.highprobpoke||(/^(FR1|PR1)$/i.test(String(d.sessiontype||d.session||'').trim())?d.activepoke:'')||'').trim();[pl,pr]=normalizeProbabilities(pl,pr);const inferred=probabilitySide(pl,pr),probConflict=['Right','Left'].includes(rich)&&inferred&&rich!==inferred;return {probConflict:!!probConflict,concat:d.concat??d.concatnumber??null,e:d.event.trim(),t:time(d.mmddyyyyhhmmss||d.datetime||d.timestamp||d.date),pr,pl,rich:['Left','Right'].includes(rich)?rich:inferred,lc:num(d.leftpokecount??d.leftcount),rc:num(d.rightpokecount??d.rightcount),pc:num(d.pelletcount),bpc:num(d.blockpelletcount),rt:num(d.retrievaltime),pt:num(d.poketime),mt:num(d.motorturns)}});if(!rows.some(choice))logs.push(name+' · no Left or Right choices');let meta={Session_type:session||'Unknown',Group:'',Exclude:''};let f={name,rows,sessionType:session,secondsOK:rows.some(r=>finite(r.t)&&r.t%60000!==0)&&!rows.some(r=>!finite(r.t)),meta,baseMeta:{...meta},status:'No key'};if(!rows.some(r=>finite(r.t)))logs.push(name+' · no readable timestamps');if(!headers.includes('probright')&&rows.some(r=>r.rich))logs.push(name+' · reversals inferred from High_prob_poke');if(!rows.filter(choice).every(r=>finite(r.pc)&&finite(r.lc)&&finite(r.rc)))logs.push(name+' · missing counters; totals use event counts');calc(f);return f}
function trials(rows){const out=[];let current=null,previous=null,segment=0;for(const r of rows){
 if(previous&&(r.concat!==previous.concat||r.e==='Startup'||(finite(r.t)&&finite(previous.t)&&r.t<previous.t))){current=null;segment++}
 if(choice(r)){current={...r,concat:segment,reward:false};out.push(current)}
 else if(current&&r.e==='Pellet'&&finite(r.t)&&finite(current.t)&&r.t>=current.t&&r.t-current.t<=120000)current.reward=true;
 previous=r;
 }return out}
function rev(rows,w){const a=trials(rows),out=[];for(let j=w;j<=a.length-w;j++){if(!a[j]||!['Left','Right'].includes(a[j].rich)||!['Left','Right'].includes(a[j-1].rich)||a[j].rich===a[j-1].rich)continue;const v=a.slice(j-w,j+w);if(v.every((r,i)=>r.concat===a[j].concat&&r.rich===(i<w?a[j-1].rich:a[j].rich)))out.push(v.map(r=>+(r.e===r.rich)))}return out}
function behavior(rows){let wins=0,stays=0,loss=0,shifts=0;const a=trials(rows);for(let i=0;i<a.length-1;i++){const x=a[i],y=a[i+1],dt=y.t-x.t;if(x.concat!==y.concat||!(dt>=0&&dt<=120000))continue;if(x.reward){wins++;stays+=x.e===y.e}else{loss++;shifts+=x.e!==y.e}}return {'Win-stay':wins?stays/wins:NaN,'Lose-shift':loss?shifts/loss:NaN,PeakAccuracy:mean(rev(rows,11).map(v=>mean(v.slice(0,10))))}}
// Notebook PR1: completed BPC resets, counts at each BPC price, bounded least squares.
function prFit(P,Q,fixed){
 if(P.length<3)return null;
 const logP=P.map(Math.log),amin=Math.log(1e-6),amax=Math.log(Math.max(...P)*1e6),bmin=Math.log(.001),bmax=Math.log(50);
 function evaluate(a,b){
  a=Math.max(amin,Math.min(amax,a));b=Math.max(bmin,Math.min(bmax,b));
  const beta=Math.exp(b),v=logP.map(p=>1/(1+Math.exp(Math.max(-700,Math.min(700,beta*(p-a))))));
  const den=v.reduce((s,x)=>s+x*x,0),q0=fixed?100:Math.max(1e-6,v.reduce((s,x,i)=>s+x*Q[i],0)/den);
  return {a,b,q0,loss:v.reduce((s,x,i)=>s+(q0*x-Q[i])**2,0)};
 }
 let best=null;
 for(const a0 of [P[0],median(P),P[P.length-1]])for(const b0 of [.5,2,8]){
  let p=evaluate(Math.log(a0),Math.log(b0)),step=1;
  for(let i=0;i<180&&step>1e-7;i++){
   let next=p;
   for(const [da,db] of [[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]]){
    const q=evaluate(p.a+da*step,p.b+db*step);if(q.loss<next.loss)next=q;
   }
   if(next===p)step*=.5;else p=next;
  }
  if(!best||p.loss<best.loss)best=p;
 }
 if(!best||!finite(best.loss))return null;const ss=Q.reduce((sum,q)=>sum+(q-mean(Q))**2,0);return {q0:best.q0,alpha:Math.exp(best.a),beta:Math.exp(best.b),r2:ss>0?1-best.loss/ss:NaN,boundary:[Math.abs(best.a-amin),Math.abs(best.a-amax),Math.abs(best.b-bmin),Math.abs(best.b-bmax)].some(d=>d<.01)};
}
function completedPRRuns(rows){
 const runs=[];let pending=[],started=false,prev=null;
 for(const r of rows){
  if(!prev||r.concat!==prev.concat||r.e==='Startup'||(finite(r.t)&&finite(prev.t)&&r.t<prev.t)){pending=[];started=false;prev=null}
  if(finite(r.bpc)&&r.bpc===0){
   if(started&&prev&&finite(prev.bpc)&&prev.bpc>0)runs.push({rows:[...pending,r],breakpoint:prev.bpc});
   pending=[r];started=true;
  }else if(started)pending.push(r);
  prev=r;
 }
 return runs;
}
function prMetrics(rows){
 const completed=completedPRRuns(rows),ends=completed.map(o=>o.breakpoint),counts=new Map();rows=completed.flatMap(o=>o.rows.slice(0,-1));let max=NaN,runs=completed.length;
 for(let i=0;i<rows.length;i++){
  const r=rows[i],b=r.bpc;if(!finite(b))continue;
  max=finite(max)?Math.max(max,b):b;
  if(r.e==='Pellet'&&b>0)counts.set(b,(counts.get(b)||0)+1);
 }
 const P=[...counts.keys()].sort((a,b)=>a-b),Q=P.map(p=>counts.get(p)),raw=runs>=5?prFit(P,Q,false):null,norm=runs>=5&&Q[0]>0?prFit(P,Q.map(q=>100*q/Q[0]),true):null;
 return {MedianBreakPoint:ends.length?median(ends):NaN,MaxBreakPoint:max,Numberofblocks:runs,Demand_Q0_raw:raw?.q0??NaN,Demand_alpha_raw:raw?.alpha??NaN,Demand_beta_raw:raw?.beta??NaN,Demand_alpha_FR:norm?.alpha??NaN,Demand_beta_FR:norm?.beta??NaN,Demand_R2_raw:raw?.r2??NaN,Demand_R2_FR:norm?.r2??NaN,Demand_bound_raw:raw?Number(raw.boundary):NaN,Demand_bound_FR:norm?Number(norm.boundary):NaN,Left_Poke:rows.filter(r=>r.e==='Left').length};
}
// Timing outliers are omitted from timing metrics only; event rows remain intact.
function timingMetrics(rows){
 return {RetrievalTime:median(rows.map(r=>r.rt).filter(x=>finite(x)&&x>=0&&x<10)),PokeTime:median(rows.map(r=>r.pt).filter(x=>finite(x)&&x>0&&x<1))};
}
function additionalMetrics(f,pellets,pokes,observedDays){
 const rows=f.rows,minutes=observedDays*1440,all=rows.filter(r=>/left|right/i.test(r.e)).length,eligible=rows.filter(r=>choice(r)&&['Left','Right'].includes(r.rich)&&finite(r.bpc)&&r.bpc>0);
 const choices=trials(rows),high=choices.filter(r=>['Left','Right'].includes(r.rich)&&r.e===r.rich),low=choices.filter(r=>['Left','Right'].includes(r.rich)&&r.e!==r.rich);
 return {All_pokes:all,Pokes_per_minute:minutes>0?pokes/minutes:NaN,All_pokes_per_minute:minutes>0?all/minutes:NaN,Pellets_per_minute:minutes>0?pellets/minutes:NaN,Accuracy_excluding_BPC0:eligible.length?eligible.filter(r=>r.e===r.rich).length/eligible.length:NaN,Empirical_high_reward_probability:high.length?high.filter(r=>r.reward).length/high.length:NaN,Empirical_low_reward_probability:low.length?low.filter(r=>r.reward).length/low.length:NaN};
}
function calc(f){let a=f.rows,b=a.filter(r=>!skip.has(r.e)),p=a.filter(choice),count=e=>a.reduce((n,r)=>n+(r.e===e),0),diff=(k,fallback)=>b.length&&b.every(r=>finite(r[k]))?b.slice(1).reduce((s,r,i)=>{let d=r[k]-b[i][k];return s+(d<0||(k!=='pc'&&d>1)?1:d)},0):fallback;let pellets=count('Pellet'),pokes=p.length,times=a.map(r=>r.t).filter(finite),span=times.length?(times.reduce((x,y)=>Math.max(x,y))-times.reduce((x,y)=>Math.min(x,y)))/86400000:0;let observedDays=finite(f.observedStart)&&finite(f.alignedEnd)?(f.alignedEnd-f.observedStart)/86400000:span;let daily=observedDays>0?pellets/observedDays:NaN;let target=p.filter(r=>['Right','Left'].includes(r.rich));let active=target.filter(r=>r.e===r.rich).length;f.m={...behavior(a),...additionalMetrics(f,pellets,pokes,observedDays),Total_pellets:pellets,Total_pokes:pokes,PokesPerPellet:pellets?pokes/pellets:NaN,...timingMetrics(a),Daily_Pellets:daily,Recording_hours:times.length?span*24:NaN,Active_Pokes:target.length?active:NaN,Inactive_Pokes:target.length?target.length-active:NaN,Accuracy:active/target.length,LeftinTimeOut:count('LeftinTimeOut'),'Left Poke with Pellet':count('LeftWithPellet'),Right_Poke:count('Right')};for(let side of ['Day','Night']){let subset=a.filter(r=>{let h=new Date(r.t).getUTCHours(),light=day<night?h>=day&&h<night:h>=day||h<night;return finite(h)&&light===(side==='Day')});for(let [k,v] of Object.entries(behavior(subset)))f.m[k+'_'+side]=v}if(isPR1(f))Object.assign(f.m,prMetrics(a));if(isFR1(f)||isPR1(f)){for(const k of Object.keys(f.m))if(k.startsWith('PeakAccuracy'))delete f.m[k];f.windows=[]}else f.windows=rev(a,11)}
function normalizedKeyPath(v){return String(v||'').trim().replace(/\\/g,'/').replace(/^\.\//,'').replace(/\.csv$/i,'').toLowerCase()}
function keyMatches(f,entries,recordings){
 const path=normalizedKeyPath(f.name),base=stem(f.name);
 let hits=entries.filter(k=>k.filename&&normalizedKeyPath(k.filename)===path);
 if(hits.length){if(!path.includes('/')&&recordings.filter(other=>stem(other.name)===base).length>1)return null;return hits}
 hits=entries.filter(k=>k.filename&&stem(k.filename)===base);
 if(hits.length){
  if(recordings.filter(other=>stem(other.name)===base).length>1)return null;
  return hits;
 }
 const ids=entries.filter(k=>!k.filename&&(k.id||k.Mouse_ID));
 const token=k=>String(k.Mouse_ID||k.id||'').trim().toLowerCase();
 const known=[f.meta.Mouse_ID,f.meta.id].map(x=>String(x||'').trim().toLowerCase()).filter(Boolean);
 hits=ids.filter(k=>known.includes(token(k)));if(hits.length)return hits;
 const parts=base.split(/[^a-z0-9]+/).filter(Boolean);
 return ids.filter(k=>token(k)===base||parts.includes(token(k)));
}
function match(f,recordings=files){if(!key.length)return;const hits=keyMatches(f,key,recordings);f.status=hits===null||hits.length>1?'Ambiguous':hits.length===1?'Matched':'Unmatched';if(hits?.length===1){const {filename,...meta}=hits[0];Object.assign(f.meta,meta)}}

function keyRow(r){let out={},canonical={exclude:'Exclude',id:'id',group:'Group',filename:'filename',file:'filename',mouseid:'Mouse_ID',sessiontype:'Session_type',sex:'Sex',genotype:'Genotype',strain:'Strain',weight5friday:'Weight5_Friday',weightbaseline:'Weight_Baseline',weightfinal:'Weight_Final',weightgain:'Weight_gain',weightgainpct:'Weight_gain_pct'};for(let [k,v] of Object.entries(r)){let n=norm(k);if(n&&v!=null&&String(v).trim())out[canonical[n]||k.replace(/\$/g,'').trim()]=String(v).trim()}return out}
async function recordingFingerprint(raw){
 // Ignore BOM, newline style, and trailing blank lines, but retain every CSV field and its order.
 const text=raw.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n').replace(/\n+$/,'');
 try{
  const subtle=globalThis.crypto?.subtle;
  if(subtle){
   const digest=await subtle.digest('SHA-256',new TextEncoder().encode(text));
   return 'sha256:'+Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('');
  }
 }catch{}
 // Still compare exact content when Web Crypto is unavailable (for example, an offline copy).
 return 'text:'+text;
}
let loadedSources=[];
let uploadWarnings=[];
async function load(list){if(datasetBusy)return;if(demoMode){alert('Clear the synthetic sample before loading recordings.');return}let pending=[],sources=[];uploadWarnings=[];async function add(name,txt){try{if([...files,...pending].some(f=>f.name===name))throw Error('already loaded');let f=parse(name,txt);f.contentFingerprint=await recordingFingerprint(txt);if(files.some(other=>other.name===name))throw Error('already loaded');pending.push(f)}catch(e){logs.push(name+' · '+e.message);if(e.message!=='already loaded')uploadWarnings.push(name+' — '+e.message)}}for(let file of list){try{const before=pending.length;if(/\.zip$/i.test(file.name)){let z=await JSZip.loadAsync(file),csv=Object.values(z.files).filter(item=>!item.dir&&/\.csv$/i.test(item.name)&&!item.name.includes('__MACOSX'));if(!csv.length)throw Error('No CSV recordings found in ZIP');for(let item of csv)await add(item.name,await item.async('string'))}else if(/\.csv$/i.test(file.name))await add(file.name,await file.text());else throw Error('Unsupported recording file; choose a FED CSV or ZIP');if(pending.length>before)sources.push(file.webkitRelativePath||file.name)}catch(e){logs.push(file.name+' · '+e.message);uploadWarnings.push(file.name+' — '+e.message)}}files.push(...pending);if(key.length){for(const f of pending){match(f,files);calc(f)}for(const f of files){if(pending.includes(f)||f.status!=='Matched')continue;const hits=keyMatches(f,key,files);if(hits===null){f.meta={...f.baseMeta};f.status='Ambiguous';calc(f)}}}loadedSources.push(...sources);render();if(pending.length)await rememberDataset()}
const group=(f,col)=>col?col.split(' ⊕ ').map(c=>String(f.meta[c]||'Unassigned')).join(' | '):'All',palette=['#38ad86','#c693e1','#478d76','#8b6bab','#b78332','#587b85'],uniqueGroups=(fs,c)=>uniq(fs.map(f=>group(f,c))).sort((a,b)=>Number(/^(wt|ctrl|control)$/i.test(b))-Number(/^(wt|ctrl|control)$/i.test(a))||a.localeCompare(b)),section=(title,html)=>'<section><h2>'+esc(title)+'</h2>'+html+'</section>',btn=(label,id)=>'<button id="'+id+'">'+esc(label)+'</button>',plotDiv=id=>'<div class="plot" id="'+id+'"></div>',active=()=>selectedFiles().filter(f=>!excludedFile(f)),summary=f=>f.analysisValues||({filename:f.name,...f.meta,...f.m,...mealMetrics(f),Weight:num(f.meta.Weight5_Friday),...(f.rl||{}),...Object.fromEntries(metadataMetrics().map(k=>[k,metadataNumber(f.meta[k])]))});
function plot(id,data,x,y,extra={}){if(!data.some(t=>(t.x||t.y||[]).length)){ $(id).innerHTML='<p>No eligible observations for this view.</p>';return}Plotly.newPlot(id,data,{height:370,margin:{l:75,r:30,t:25,b:85},font:{family:'Inter, Arial',color:'#21364c'},colorway:palette,legend:{orientation:'h',y:-.24},xaxis:{title:x,showline:true,showgrid:false,zeroline:false,automargin:true},yaxis:{title:y,showline:true,showgrid:false,zeroline:false,automargin:true},...extra},{responsive:true,displayModeBar:data.some(t=>t.type==='bar'||t.type==='histogram')?false:'hover',displaylogo:false,toImageButtonOptions:{format:'png',scale:3,filename:'FED3_'+id},modeBarButtonsToAdd:[{name:'Download SVG',icon:Plotly.Icons.disk,click:gd=>Plotly.downloadImage(gd,{format:'svg',filename:'FED3_'+id})}]})}
function demo(){
 if(files.length)return;demoMode=true;
 const start=Date.UTC(2025,0,1,18),duration=48*3600000;
 for(let s=0;s<8;s++){
  let rows=['DateTime,Event,Prob_left,Prob_right,High_prob_poke,Pellet_Count,Left_Poke_Count,Right_Poke_Count,Session_Type,Poke_Time,Retrieval_Time'],l=0,r=0,p=0,seed=135+s,qL=.5,qR=.5,alpha=s<4?.30+.025*s:.12+.015*(s-4),beta=5.5,lapse=.05;
  let rand=()=>((seed=(1664525*seed+1013904223)>>>0)/4294967296);
  rand();const n=380+Math.floor(rand()*41),times=[];
  // Roughly half of trials occur in rapid bouts; remaining trials are dispersed.
  // Both types of activity preferentially occur during the dark phase.
  const burstTrials=Math.round(n/2);
  function boutStart(length){
   const day=Math.floor(rand()*2),dark=rand()<.75;
   return (day*24+(dark?0:12))*3600000+1000+Math.floor(rand()*(43200000-length-2000)/1000)*1000;
  }
  for(let i=0;i<burstTrials;){
   const count=Math.min(burstTrials-i,5+Math.floor(rand()*8)),offsets=[0];
   for(let j=1;j<count;j++)offsets.push(offsets[j-1]+(5+Math.floor(rand()*16))*1000);
   const t=boutStart(offsets[offsets.length-1]);
   offsets.forEach(dt=>times.push(t+dt));i+=count;
  }
  for(let i=burstTrials;i<n;i++)times.push(boutStart(0));
  times.sort((a,b)=>a-b);
  // Keep event timestamps strictly increasing and within the 48-hour session.
  for(let i=1;i<times.length;i++)times[i]=Math.max(times[i],times[i-1]+5000);
  const stamp=t=>new Date(start+t).toISOString().slice(0,19);
  const row=(t,ev,rich,pt='',rt='')=>rows.push([stamp(t),ev,rich==='Left'?80:20,rich==='Left'?20:80,rich,p,l,r,'Bandit80',pt,rt].join(','));
  row(0,'Startup','Left');
  for(const t of times){
   const rich=Math.floor(p/20)%2?'Right':'Left',probL=lapse/2+(1-lapse)/(1+Math.exp(-beta*(qL-qR))),e=rand()<probL?'Left':'Right';
   if(e==='Left')l++;else r++;
   row(t,e,rich,(.02+rand()*.55).toFixed(2));
   const reward=+(rand()<(e===rich?.8:.2));
   if(e==='Left')qL+=alpha*(reward-qL);else qR+=alpha*(reward-qR);
   if(reward){p++;row(t+1000,'Pellet',rich,'',(.1+rand()*3).toFixed(2))}
  }
  row(duration,'Status',Math.floor(p/20)%2?'Right':'Left');
  let f=parse('Demo'+(s+1)+'_'+(s%2?'m':'f')+'_Demo_'+(s<4?'WT':'Het')+'_session.csv',rows.join('\n'));
  f.meta={Session_type:'Bandit',Group:s<4?'Ctrl':'OW',Exclude:''};f.baseMeta={...f.meta};files.push(f);
 }
 applyProtocolPreferences();render();
}
function modelStats(rows,names){rows=rows.filter(r=>finite(r.y));let levels=names.map((_,i)=>uniq(rows.map(r=>r.f[i])));let terms=[];for(let m=1;m<(1<<names.length);m++){let factors=names.map((_,i)=>i).filter(i=>m>>i&1);if(factors.some(i=>levels[i].length<2))continue;let cols=[rows.map(()=>1)];for(let i of factors)cols=cols.flatMap(v=>levels[i].slice(1).map(g=>v.map((a,j)=>a*+(rows[j].f[i]===g))));terms.push({m,cols,label:factors.map(i=>names[i]).join(' × ')})}
function fit(ts){let Q=[],v=rows.map(r=>r.y);for(let col of [rows.map(()=>1),...ts.flatMap(t=>t.cols)]){let u=col.slice();for(let q of Q){let proj=numeric.dot(q,u);u=u.map((a,i)=>a-proj*q[i])}let len=numeric.norm2(u);if(len<1e-8)continue;u=u.map(a=>a/len);Q.push(u);let proj=numeric.dot(v,u);v=v.map((a,i)=>a-proj*u[i])}return {s:numeric.dot(v,v),rank:Q.length}}
if(rows.length<3||!terms.length)return [];let full=fit(terms),df=rows.length-full.rank;if(df<=0||1+terms.reduce((n,t)=>n+t.cols.length,0)!==full.rank)return [];return terms.map(t=>{let sub=terms.filter(a=>(a.m&t.m)!==t.m),lo=fit(sub),hi=fit([...sub,t]),ss=Math.max(0,lo.s-hi.s),d=hi.rank-lo.rank,F=ss/d/(full.s/df);return {Effect:t.label,df:d,df_error:df,F,p:finite(F)?1-jStat.centralF.cdf(F,d,df):F===Infinity?0:NaN,partial_eta2:ss/(ss+full.s)}})}
function metadataNumber(v){if(v==null)return NaN;const t=String(v).trim();if(!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(t))return NaN;const n=Number(t);return finite(n)?n:NaN}
const excluded=new Set(),colors={},defaultMetrics=['Total_pokes','Total_pellets','Accuracy','PeakAccuracy'],metadataMetrics=()=>{const rows=selectedFiles().map(f=>f.meta), reserved=new Set(['id','mouseid','filename','file','matchstatus','exclude','group','genotype','sex','sessiontype','strain','deviceid']), builtIn=new Set(selectedFiles().flatMap(f=>Object.keys({...f.m,Weight:0,...(f.rl||{})})));return uniq(rows.flatMap(Object.keys)).filter(k=>{if(reserved.has(norm(k))||builtIn.has(k))return false;const values=rows.map(r=>r[k]).filter(v=>v!=null&&String(v).trim()!==''&&!/^(na|n\/a|nan|null|none|missing|[-—])$/i.test(String(v).trim()));return values.length>0&&values.filter(v=>finite(metadataNumber(v))).length/values.length>=0.8})},allNames=()=>uniq([...selectedFiles().flatMap(f=>Object.keys({...f.m,Weight:0})),...metadataMetrics(),...mealKeys]).filter(m=>!/_Day$|_Night$/.test(m)&&(!nonSwitchingOnly()||!m.startsWith('PeakAccuracy')));let autoGroup=true,autoSex=false,picked=[...defaultMetrics],metricPrefs={},banditSwitchMin=1,view='Data Selection',keyMsg='',advancedX=[],advancedH=[],pairMode='Reference group',comparePairs=new Set(),statRows=[],revRows=[],busy=false;
function bind(id,fn){$(id).onclick=fn}
function labelOf(f){return f.meta.Mouse_ID||f.name}
function keyRowShade(f,row){const rs=excludedFile(f)?reasons(f):[];row.classList.toggle("qc-excluded-row",rs.length>0);row.style.removeProperty("--qc-bg");row.style.removeProperty("--qc-border");row.removeAttribute("title");if(!rs.length)return;const ps=rs.map(r=>qcColors[r]||["#cbd5e1","#f8fafc","#64748b"]);row.style.setProperty("--qc-bg",ps.length===1?ps[0][1]:"var(--qc-mixed-bg,#faf9fc)");row.style.setProperty("--qc-border",ps[0][0]);row.title="Excluded: "+rs.join(", ");}
function duplicateGroups(){
 const byContent=new Map();
 for(const f of files)if(f.contentFingerprint){
  if(!byContent.has(f.contentFingerprint))byContent.set(f.contentFingerprint,[]);
  byContent.get(f.contentFingerprint).push(f);
 }
 return [...byContent.values()].filter(group=>group.length>1);
}
let duplicateReviewCollapsed=false,duplicateReviewSignature="";
function duplicateReview(){
 const panel=$('duplicateReview'),groups=duplicateGroups();
 panel.hidden=!groups.length;
 if(!groups.length){panel.innerHTML='';duplicateReviewCollapsed=false;duplicateReviewSignature='';return}
 const signature=JSON.stringify(groups.map(g=>g.map(f=>f.name)));if(signature!==duplicateReviewSignature){duplicateReviewCollapsed=false;duplicateReviewSignature=signature}
 const included=f=>!(overrides.get(f.name)??keyExcludes(f));
 panel.innerHTML='<div class="duplicate-heading"><h3 id="duplicateTitle">Warning: Possible duplicate recordings.</h3><button type="button" id="toggleDuplicateReview" aria-controls="duplicateDetails" aria-expanded="'+(!duplicateReviewCollapsed)+'">'+(duplicateReviewCollapsed?'Expand':'Minimize')+'</button></div>'
  +'<div id="duplicateDetails" '+(duplicateReviewCollapsed?'hidden':'')+'><p>These files have identical CSV content. Check the original exports or recording log. If they are copies of the same recording, exclude the extra copies below. Matching files are not excluded automatically.</p>'
  +groups.map((group,i)=>'<fieldset><legend>Matching files '+(i+1)+'</legend>'+group.map(f=>{
    const id=files.indexOf(f);
    return '<label><input type="checkbox" data-duplicate-exclude="'+id+'" '+(included(f)?'':'checked')+'> Exclude this copy: <strong>'+esc(f.name)+'</strong></label>';
   }).join('')+'</fieldset>').join('')+'</div>';
 $('toggleDuplicateReview').onclick=()=>{duplicateReviewCollapsed=!duplicateReviewCollapsed;$('duplicateDetails').hidden=duplicateReviewCollapsed;$('toggleDuplicateReview').textContent=duplicateReviewCollapsed?'Expand':'Minimize';$('toggleDuplicateReview').setAttribute('aria-expanded',String(!duplicateReviewCollapsed))};
 panel.querySelectorAll('[data-duplicate-exclude]').forEach(el=>el.onchange=()=>{
   const id=+el.dataset.duplicateExclude,f=files[id];
   setExclude(f,el.checked,true);
   if(el.checked)duplicateReviewExclusions.add(f.name);
   rememberMetadata();uploadView();
   panel.querySelector('[data-duplicate-exclude="'+id+'"]')?.focus();
 });
}

let quickGroupSelection=new Set(),quickGroupAnchor=null;
function groupFolder(f){const parts=f.name.replace(/\\/g,'/').split('/');return parts.length>1?parts[parts.length-2]:''}
function quickGroupUI(){
 const panel=$('quickGroupBuilder');panel.hidden=!files.length||!!key.length;
 if(panel.hidden)return;
 const folders=new Set(files.map(groupFolder).filter(Boolean));
 $('groupByFolder').disabled=folders.size<2;
 $('groupByFolder').title=folders.size<2?'Requires at least two distinct parent folders':'Use the immediate parent folder of each CSV as its Group';
 const names=new Set(files.map(f=>f.name));for(const name of quickGroupSelection)if(!names.has(name))quickGroupSelection.delete(name);
 const filter=$('groupFilter').value.trim().toLowerCase(),visible=files.filter(f=>f.name.toLowerCase().includes(filter));
 const selected=visible.filter(f=>quickGroupSelection.has(f.name)).length;
 $('groupSelectAll').checked=visible.length>0&&selected===visible.length;$('groupSelectAll').indeterminate=selected>0&&selected<visible.length;$('groupSelectAll').disabled=!visible.length;
 $('groupSelectionCount').textContent=quickGroupSelection.size+' selected';
 $('assignGroup').disabled=!quickGroupSelection.size||!$('groupName').value.trim();
 $('keyTable').querySelectorAll('[data-group-select]').forEach(el=>{const f=files[Number(el.dataset.groupSelect)];const selected=quickGroupSelection.has(f.name);el.setAttribute('aria-pressed',String(selected));el.closest('tr').classList.toggle('group-selected-row',selected);el.closest('tr').hidden=!f.name.toLowerCase().includes(filter)});
 const counts=new Map();for(const f of files){const g=String(f.meta.Group||'').trim()||'Unassigned';counts.set(g,(counts.get(g)||0)+1)}
 $('groupCounts').textContent=[...counts].map(([g,n])=>g+': '+n).join(' · ');
 $('groupNames').innerHTML=[...counts.keys()].filter(g=>g!=='Unassigned').map(g=>'<option value="'+esc(g)+'"></option>').join('');
}

function bindQuickGroupSelection(){
 const table=$('keyTable');
 let drag=null;
 const visible=()=>[...table.querySelectorAll('[data-group-select]')].filter(el=>!el.closest('tr').hidden).map(el=>files[Number(el.dataset.groupSelect)].name);
 const nameOf=el=>files[Number(el.dataset.groupSelect)]?.name;
 const range=(a,b,base)=>{const names=visible(),i=names.indexOf(a),j=names.indexOf(b);quickGroupSelection=new Set(base);if(i>=0&&j>=0)for(const n of names.slice(Math.min(i,j),Math.max(i,j)+1))quickGroupSelection.add(n);quickGroupUI()};
 const select=(name,shift,add)=>{if(shift&&visible().includes(quickGroupAnchor)){range(quickGroupAnchor,name,add?quickGroupSelection:[]);return}if(add){if(quickGroupSelection.has(name))quickGroupSelection.delete(name);else quickGroupSelection.add(name)}else quickGroupSelection=new Set([name]);quickGroupAnchor=name;quickGroupUI()};
 table.onpointerdown=e=>{
  const el=e.target.closest('[data-group-select]');if(!el||e.button!==0||e.pointerType==='touch')return;
  const name=nameOf(el);if(!name)return;
  e.preventDefault();el.focus({preventScroll:true});
  const add=e.ctrlKey||e.metaKey,anchor=e.shiftKey&&visible().includes(quickGroupAnchor)?quickGroupAnchor:name,base=add?new Set(quickGroupSelection):new Set();
  select(name,e.shiftKey,add);drag={id:e.pointerId,anchor,base,startY:e.clientY,startX:e.clientX,moved:false};
  table.setPointerCapture(e.pointerId);
 };
 table.onpointermove=e=>{
  if(!drag||drag.id!==e.pointerId)return;
  if(Math.abs(e.clientY-drag.startY)+Math.abs(e.clientX-drag.startX)>4)drag.moved=true;
  if(!drag.moved)return;
  const target=document.elementFromPoint(e.clientX,e.clientY)?.closest('tr')?.querySelector('[data-group-select]');
  if(target&&table.contains(target))range(drag.anchor,nameOf(target),drag.base);
  const box=table.getBoundingClientRect();
  if(e.clientY>box.bottom-25)table.scrollTop+=18;else if(e.clientY<box.top+25)table.scrollTop-=18;
 };
 const end=e=>{if(drag?.id===e.pointerId){drag=null;if(table.hasPointerCapture(e.pointerId))table.releasePointerCapture(e.pointerId)}};
 table.onpointerup=end;table.onpointercancel=end;table.onlostpointercapture=()=>{drag=null};
 table.onclick=e=>{const el=e.target.closest('[data-group-select]');if(el&&e.detail===0)select(nameOf(el),e.shiftKey,e.ctrlKey||e.metaKey);};
 table.onkeydown=e=>{const el=e.target.closest('[data-group-select]');if(!el)return;if(e.key===' '||e.key==='Enter'){e.preventDefault();select(nameOf(el),e.shiftKey,e.ctrlKey||e.metaKey)}else if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();const items=[...table.querySelectorAll('[data-group-select]')].filter(b=>!b.closest('tr').hidden),next=items[items.indexOf(el)+(e.key==='ArrowDown'?1:-1)];if(next){next.focus();select(nameOf(next),e.shiftKey,e.ctrlKey||e.metaKey)}}};
}
function applyQuickGroup(targets,groupFor){
 if(!targets.length)return;
 const changed=targets.some(f=>String(f.meta.Group||'').trim()&&f.meta.Group!==groupFor(f));
 if(changed&&!confirm('Replace existing group assignments for these files?'))return;
 for(const f of targets)f.meta.Group=groupFor(f);
 gx='Group';autoGroup=false;quickGroupSelection.clear();quickGroupAnchor=null;$('groupFilter').value='';savePreferences();render();rememberMetadata();
}
const rtcCache=new WeakMap();
function rtcIssues(f){
 const cached=rtcCache.get(f);if(cached?.rows===f.rows)return cached.issues;
 const earliest=Date.UTC(2015,0,1),latest=Date.now()+7*86400000,issues=[];
 let invalid=0,backward=0,outside=0,previous=NaN;
 for(const r of f.rows){if(!finite(r.t)){invalid++;continue}if(r.t<earliest||r.t>latest)outside++;if(finite(previous)&&r.t<previous)backward++;previous=r.t}
 if(invalid)issues.push(invalid+' invalid timestamps');
 if(backward)issues.push(backward+' backward timestamp transitions');
 if(outside)issues.push(outside+' timestamps before 2015 or more than 7 days in the future');
 rtcCache.set(f,{rows:f.rows,issues});return issues;
}
function uploadView(){duplicateReview();const warning=$('uploadWarning');warning.hidden=!uploadWarnings.length;warning.textContent=uploadWarnings.length?(uploadWarnings.length===1?'Not a FED recording: ':'Invalid FED files: ')+uploadWarnings.slice(0,3).map(w=>w.split(' — ')[0]).join(', ')+(uploadWarnings.length>3?' + '+(uploadWarnings.length-3)+' more':''):'';warning.title=uploadWarnings.join('\n');
 $('clearBtn').disabled=!files.length;$('message').textContent=files.length?(demoMode?'Synthetic sample · ':'')+files.length+' recordings loaded':'';$('message').className='upload-success';$('keyMessage').hidden=!logs.length;$('keyMessage').textContent=logs.join(' • ');$('loadSampleData').disabled=!!files.length;
 uploadPelletPreview();
 const duplicates=new Set(duplicateGroups().flat());
 $('uploadList').innerHTML=files.length?'<table><thead><tr><th>Filename</th><th>Session type</th><th>Trials</th><th>Hours</th><th>Warnings</th></tr></thead><tbody>'+files.map(f=>{
  const p=profile(f),warnings=[],details=[];
  if(duplicates.has(f)){warnings.push('Duplicate file');details.push('Identical CSV content in another loaded recording.')}
  const rtcDetails=rtcIssues(f),rtc=rtcDetails.length>0;
  if(rtc){warnings.push('Possible RTC issue');details.push(...rtcDetails)}
  const cls=rtc&&duplicates.has(f)?'upload-warning-both':rtc?'upload-warning-rtc':duplicates.has(f)?'upload-warning-duplicate':'';
  return '<tr class="'+cls+'" title="'+esc(details.join(' · '))+'"><td>'+esc(f.name)+'</td><td>'+esc(f.meta.Session_type||f.sessionType||'Unknown')+'</td><td>'+p.trials+'</td><td>'+(finite(p.minutes)?(p.minutes/60).toFixed(1):'—')+'</td><td>'+esc(warnings.join(' · '))+'</td></tr>'
 }).join('')+'</tbody></table>':'<p>Load FED recordings or try the synthetic sample to begin.</p>';
 updateDatasetButtons();
}
// Preview unfiltered, unsynchronized device counters on their recorded clock.
function uploadPelletPreview(){
 const el=$('uploadPelletPreview'),elapsed=!$('uploadAbsoluteTime').checked;el.hidden=!files.length;$('uploadPreviewControls').hidden=!files.length;
 if(!files.length){if(el._fullLayout)Plotly.purge(el);el.innerHTML='';return}
 const traces=files.map((f,i)=>{
  let x=[],y=[],previous=null,prevSegment=null,prevTime=NaN;
  const valid=f.rows.filter(r=>finite(r.t)),hasCounter=valid.some(r=>finite(r.pc));
  let count=0,t0=valid.find(r=>!hasCounter||finite(r.pc))?.t;
  for(const r of valid){
   if(!hasCounter&&r.e==='Pellet')count++;
   const value=hasCounter?r.pc:count;
   if(!finite(value))continue;
   const split=previous!==null&&(r.concat!==prevSegment||r.t<prevTime);
   if(split){x.push(null);y.push(null)}
   const stamp=elapsed?(r.t-t0)/3600000:new Date(r.t).toISOString().slice(0,23).replace('T',' ');
   if(previous!==value||split||!x.length||r===valid[valid.length-1]){x.push(stamp);y.push(value)}
   previous=value;prevSegment=r.concat;prevTime=r.t;
  }
  return {type:'scatter',mode:'lines',name:esc(f.name)+(hasCounter?'':' (Pellet events)'),x,y,connectgaps:false,line:{width:1.2,shape:'hv',color:palette[i%palette.length]},opacity:.75,hovertemplate:elapsed?'%{fullData.name}<br>Elapsed hours: %{x:.2f}<br>Pellets: %{y}<extra></extra>':'%{fullData.name}<br>%{x|%Y-%m-%d %H:%M:%S}<br>Pellets: %{y}<extra></extra>'};
 }).filter(t=>t.x.length);
 if(!traces.length){if(el._fullLayout)Plotly.purge(el);el.innerHTML='<p>No readable timestamps for the pellet preview.</p>';return}
 Plotly.react(el,traces,{height:320,margin:{l:60,r:16,t:12,b:55},font:{family:'Inter, Arial',size:11,color:'#21364c'},showlegend:false,hovermode:'closest',xaxis:{type:elapsed?'linear':'date',title:elapsed?'Elapsed hours':'Date / time',showgrid:false,automargin:true,autorange:true},yaxis:{title:'Cumulative pellet count',rangemode:'tozero',showgrid:false,automargin:true}},{responsive:true,displaylogo:false,displayModeBar:false});
}
function keyView(){$('clearBtn').disabled=!files.length;let c=cols();$('keyTable').innerHTML=files.length?'<table><thead><tr><th>Filename</th>'+(key.length?'<th>Key match</th>':'')+c.map(k=>'<th>'+esc(k)+'</th>').join('')+'</tr></thead><tbody>'+files.map((f,i)=>'<tr><td>'+(!key.length?'<button type="button" class="group-file-select" data-group-select="'+i+'" aria-pressed="false" title="Click or drag to select files">'+esc(f.name)+'</button>':esc(f.name))+'</td>'+(key.length?'<td>'+esc(f.status)+'</td>':'')+c.map((k,j)=>k==='Exclude'?'<td style="text-align:center"><input type="checkbox" style="width:16px;height:16px;vertical-align:middle;cursor:pointer" data-field="Exclude" aria-label="'+esc('Exclude '+f.name)+'" data-i="'+i+'" data-j="'+j+'" '+(excludedFile(f)?'checked ':'')+(failures(f).length?'disabled title="'+esc('Excluded by QC: '+failures(f).join(', '))+'"':'')+'></td>':'<td><div class="key-fit"><span aria-hidden="true">'+esc(f.meta[k])+'</span><input type="text" data-field="'+esc(k)+'" aria-label="'+esc(k+' '+f.name)+'" data-i="'+i+'" data-j="'+j+'" value="'+esc(f.meta[k])+'"></div></td>').join('')+'</tr>').join('')+'</tbody></table>':'<p style="padding:15px">Choose FED3 recordings or load the synthetic sample to build your metadata key.</p>';$('keyTable').querySelectorAll('tbody tr').forEach((row,i)=>keyRowShade(files[i],row));$('keyQCReport').innerHTML=qcReport();$('keyTable').oninput=e=>{if(e.target.matches('.key-fit input'))e.target.previousElementSibling.textContent=e.target.value};$('keyTable').querySelectorAll('input[data-field]').forEach(el=>el.onchange=()=>{files[el.dataset.i].meta[c[el.dataset.j]]=el.type==='checkbox'?(el.checked?'1':'0'):el.value.trim();if(c[el.dataset.j]==='Exclude'){const f=files[el.dataset.i];overrides.delete(f.name);duplicateReviewExclusions.delete(f.name);keyRowShade(files[el.dataset.i],el.closest('tr'));$('keyQCReport').innerHTML=qcReport()}focusTask='';if(c[el.dataset.j]==='Session_type'){calc(files[el.dataset.i]);render();}if(c[el.dataset.j]==='Group')quickGroupUI();rememberMetadata()});$('keyUploadStatus').hidden=!keyMsg;$('keyUploadStatus').textContent=keyMsg;$('keyUploadStatus').title=keyMsg;$('message').textContent=files.length?(demoMode?'Synthetic sample · ':'')+files.length+' recordings loaded':'';$('message').className='upload-success';$('keyMessage').hidden=!logs.length;$('keyMessage').textContent=logs.join(' • ');$('loadSampleData').disabled=!!files.length;updateDatasetButtons();quickGroupUI();bindQuickGroupSelection()}
async function readKey(file){try{let rows;if(/\.csv$/i.test(file.name))rows=Papa.parse(await file.text(),{header:true,skipEmptyLines:'greedy'}).data;else{let w=XLSX.read(await file.arrayBuffer());rows=w.SheetNames.flatMap(n=>XLSX.utils.sheet_to_json(w.Sheets[n],{raw:false}))}let next=rows.map(keyRow).map(({match_status,...r})=>r).filter(k=>k.filename||k.id||k.Mouse_ID);if(!next.length)throw Error('A filename, File, id or Mouse_ID column is required.');key=next;overrides.clear();for(const name of duplicateReviewExclusions)overrides.set(name,true);files.forEach(f=>{f.meta={...f.baseMeta};match(f);calc(f)});focusTask='';keyMsg=file.name;render();rememberMetadata()}catch(e){keyMsg=e.message;render()}}
function switchTab(n){page=n;render()}
function defaultGroup(fs){const levels=k=>new Set(fs.map(f=>String(f.meta[k]??'').trim()).filter(Boolean));return levels('Group').size<=1&&levels('Genotype').size===2?'Genotype':'Group'}
function render(){$('saveSession').disabled=!files.length||datasetBusy;reconcileProtocols();if(autoGroup&&selectedFiles().length)gx=defaultGroup(selectedFiles());document.querySelector('.layout').classList.toggle('slicer-layout',page===1&&view==='Data Selection');document.querySelectorAll('.top-nav button[data-tab]').forEach(el=>{let selected=el.dataset.tab===(page===2?'Key':page===1?view:'Upload');el.classList.toggle('active',selected);if(selected)el.setAttribute('aria-current','page');else el.removeAttribute('aria-current')});$('upload').classList.toggle('active',page===0);$('keyPanel').classList.toggle('active',page===2);$('plots').classList.toggle('active',page===1);$('uploadSidebarOptions').style.display=page===0?'flex':'none';$('keySidebarOptions').style.display=page===2?'flex':'none';$('plotSidebarOptions').style.display=page===1?'block':'none';if(page===0){uploadView();return}if(page===2){keyView();if(key.length&&files.length)$('keyUploadStatus').textContent=files.filter(f=>f.status==='Matched').length+'/'+files.length+' matched';return}sidebar();dashboard()}
function mouseLevelRecords(fs){
 const byId=new Map(),conflicts=[];
 for(const f of fs){const id=String(f.meta.Mouse_ID||f.meta.id||'').trim(),k=id?'id:'+id.toLowerCase():'file:'+f.name;if(!byId.has(k))byId.set(k,{id:id||f.name,files:[]});byId.get(k).files.push(f)}
 const records=[];
 for(const {id,files:members} of byId.values()){
  if(new Set(members.map(f=>JSON.stringify([group(f,gx),group(f,gh)]))).size>1){conflicts.push(id);continue}
  const values=members.map(summary),keys=uniq(values.flatMap(Object.keys)),analysisValues={...values[0],filename:id};
  for(const k of keys){const v=values.map(o=>o[k]).filter(finite);if(v.length)analysisValues[k]=mean(v)}
  records.push({...members[0],name:id,analysisValues,memberCount:members.length});
 }
 return {records,conflicts};
}
function sidebar(){
 const analysis=view==='Analysis'||view==='Correlational analyses'||view==='PCA'||view==='Circadian'||view==='Meal analysis',qcTab=view==='Quality Control';
 document.querySelectorAll('#plotSidebarOptions > .field').forEach(el=>el.style.display=analysis?'':'none');
 if(!analysis){$('analysisFilters').innerHTML=qcTab?exclusionPanel():'';if(qcTab)bindExclusions();return}
 let c=cols();for(let [id,val,set] of [['plotQuickGroup',gx,v=>{gx=v;autoGroup=false}],['plotQuickGroupSecond',gh,v=>{gh=v;autoSex=false}]]){let el=$(id);el.innerHTML=opts(uniq(['',...c,...(val?[val]:[])]),val);el.options[0].textContent=id==='plotQuickGroup'?'All recordings':'None';el.onchange=()=>{set(el.value);render()}}
let groups=uniqueGroups(selectedFiles(),gx),names=view==='Circadian'?allNames().filter(circMetricSupported):allNames();names=[...defaultMetrics.filter(m=>names.includes(m)),...names.filter(m=>!defaultMetrics.includes(m))];$('analysisFilters').innerHTML=(view==='Meal analysis'?'':'<details open><summary>Metrics to plot <a href="#metricDefinitionsDialog" id="metricDefinitionsLink" class="metric-definitions-link">Definitions</a></summary><div class="metric-scroll">'+names.map((m,i)=>'<label><input type="checkbox" data-met="'+i+'" '+(picked.includes(m)?'checked':'')+'> '+esc(['PeakAccuracy','Recording_hours'].includes(m)?axisLabel(m):m)+'</label>').join('')+'</div></details>')+'<section class="permanent-colors" aria-label="Colors"><div class="permanent-colors-title">Colors</div>'+groups.map((g,i)=>'<label><input type="color" data-color="'+i+'" value="'+(colors[g]||palette[i%6])+'"> '+esc(g)+'</label>').join('')+'</section>'+(['Analysis','Correlational analyses'].includes(view)?field('Statistical unit',sel('analysisUnit',['Recording','Mouse'],analysisUnit)):'');if($('analysisUnit'))$('analysisUnit').onchange=e=>{analysisUnit=e.target.value;savePreferences();dashboard()};if($('metricDefinitionsLink'))$('metricDefinitionsLink').onclick=e=>{e.preventDefault();e.stopPropagation();showMetricDefinitions()};document.querySelectorAll('[data-met]').forEach(el=>el.onchange=()=>{let m=names[el.dataset.met];picked=el.checked?[...picked,m]:picked.filter(v=>v!==m);metricPrefs[protocolMode()]=[...picked];savePreferences();dashboard()});document.querySelectorAll('[data-color]').forEach(el=>el.onchange=()=>{colors[groups[el.dataset.color]]=el.value;dashboard()})}
function color(g){return colors[g]||palette[Math.max(0,uniqueGroups(selectedFiles(),gx).indexOf(g))%palette.length]}
function barTest(samples) {
  const groups = samples.filter(v => v.length);
  if (groups.length < 2) return '';
  const two = groups.length === 2;
  const name = two ? 'Welch t-test' : 'One-way ANOVA';
  const unavailable = reason => name + ' · ' + reason;
  if (groups.some(v => v.length < 2)) return unavailable('insufficient n');
  const means = groups.map(mean);
  const ss = groups.map((v,i) => v.reduce((sum,x) => sum+(x-means[i])**2,0));
  let p;
  if (two) {
    const [a,b] = ss.map((s,i) => s/(groups[i].length-1)/groups[i].length);
    if (a+b === 0) return unavailable('zero within-group variance');
    const df = (a+b)**2/(a*a/(groups[0].length-1)+b*b/(groups[1].length-1));
    const t2 = (means[0]-means[1])**2/(a+b);
    p = jStat.ibeta(df/(df+t2),df/2,0.5);
  } else {
    const n = groups.reduce((sum,v) => sum+v.length,0);
    const grand = means.reduce((sum,v,i) => sum+v*groups[i].length,0)/n;
    const within = ss.reduce((a,b) => a+b,0);
    if (within === 0) return unavailable('zero within-group variance');
    const between = means.reduce((sum,v,i) => sum+groups[i].length*(v-grand)**2,0);
    const d1 = groups.length-1, d2 = n-groups.length;
    const f = (between/d1)/(within/d2);
    p = jStat.ibeta(d2/(d2+d1*f),d2/2,d1/2);
  }
  if (!Number.isFinite(p)) return unavailable('undefined');
  return name + ' · ' + (p < 0.0001 ? 'p < 0.0001' : 'p = '+Number(p.toPrecision(3)));
}
const chanceLine={type:'line',xref:'paper',x0:0,x1:1,yref:'y',y0:0.5,y1:0.5,line:{color:'#bfc3c8',width:1,dash:'dash'}};
const metricDefinitions=[
 ['PR1 fit diagnostics', [['Demand_R2_raw','1 − SSE/SST','How well does the raw demand curve explain the observed consumption variation?'],['Demand_R2_FR','1 − SSE/SST','How well does the normalized demand curve fit?'],['Demand_bound_raw','1 if parameter near optimization bound, else 0','A value of 1 flags a raw fit near its allowed parameter limits.'],['Demand_bound_FR','1 if parameter near optimization bound, else 0','A value of 1 flags a normalized fit near its allowed parameter limits.']]],
 ['Additional behavior metrics',[
 ['All_pokes','N(events containing Left or Right)','How many poke events of all types occurred, including timeout and dispensing?'],
 ['Pokes_per_minute','Total_pokes / observed minutes','How many ordinary choices were made per minute?'],
 ['All_pokes_per_minute','All_pokes / observed minutes','How often did the subject poke, including specialized poke events?'],
 ['Pellets_per_minute','Total_pellets / observed minutes','How many recorded pellet deliveries occurred per minute?'],
 ['Accuracy_excluding_BPC0','Correct choices with BPC > 0 / known-side choices with BPC > 0','How often did the subject choose the better port after the block pellet counter became positive? Missing counters are omitted.'],
 ['Empirical_high_reward_probability','Rewarded high-side choices / high-side choices','How often did a high-probability choice lead to a Pellet event within two minutes, before another choice or restart?'],
 ['Empirical_low_reward_probability','Rewarded low-side choices / low-side choices','How often did a low-probability choice lead to a Pellet event under the same rules?']]],
 [
  "Recording & feeding",
  [
   [
    "Total_pokes",
    "N(Left) + N(Right)",
    "How many times did the mouse poke either port? We count ordinary Left and Right events, but not pokes during timeout or other specially labeled events."
   ],
   [
    "Total_pellets",
    "N(Pellet)",
    "How many pellets did the device record as delivered? We count Pellet events rather than reading the final pellet counter. This is not necessarily the number of pellets retrieved or eaten."
   ],
   [
    "PokesPerPellet",
    "Total_pokes / Total_pellets",
    "How many pokes did it take, on average, to earn one pellet? Higher values mean more pokes per pellet. If no pellets were recorded, this metric is undefined."
   ],
   [
    "Daily_Pellets",
    "Total_pellets × 24 / observed hours",
    "How many pellets would the mouse earn in 24 hours if it continued at its observed rate? This is an estimate, not necessarily an actual day's intake. It uses the selected observation window."
   ],
   [
    "Recording_hours",
    "(max(valid timestamp) − min(valid timestamp)) / 3,600,000",
    "How long is the retained recording? This is the time between its first and last valid event timestamps, in hours."
   ],
   [
    "RetrievalTime",
    "median(RTᵢ : 0 ≤ RTᵢ < 10)",
    "How long did the mouse typically take to retrieve a pellet? We use the median recorded retrieval time, keeping values from zero up to (but not including) 10 seconds."
   ],
   [
    "PokeTime",
    "median(PTᵢ : 0 < PTᵢ < 1)",
    "How long did the mouse typically hold its nose in the port? We use the median recorded poke duration, keeping only values greater than zero and shorter than one second."
   ],
   [
    "LeftinTimeOut",
    "N(LeftinTimeOut)",
    "How often did the mouse poke the left port during timeout? We count events labeled LeftinTimeOut."
   ],
   [
    "Left Poke with Pellet",
    "N(LeftWithPellet)",
    "How often did the mouse poke the left port while a pellet was present? We count events labeled LeftWithPellet."
   ],
   [
    "Right_Poke",
    "N(Right)",
    "How many ordinary right-port pokes were recorded?"
   ],
   [
    "Left_Poke",
    "N(Left) within retained completed-run PR1 rows",
    "How many ordinary left-port pokes were recorded? For PR1, this metric uses fully observed completed runs; for circadian plots, it counts left pokes in each hour."
   ]
  ]
 ],
 [
  "Choice behavior",
  [
   [
    "Accuracy",
    "N(choice = rich side) / N(choices with known rich side)",
    "How often did the mouse choose the better port? In a bandit task, this is the higher-reward-probability port; in FR1 or PR1, it is the active port. For example, 0.8 means 80% of choices with a known correct side were correct. It does not mean 80% of choices earned a pellet."
   ],
   [
    "Active_Pokes",
    "N(choice = rich side)",
    "How many times did the mouse choose the better or active port? Choices where the correct side is unknown are not counted."
   ],
   [
    "Inactive_Pokes",
    "N(classifiable choices) − Active_Pokes",
    "How many times did the mouse choose the other port? Choices where the correct side is unknown are not counted."
   ],
   [
    "PeakAccuracy",
    "mean over eligible reversals [ (1/10) Σ I(choice = rich side) for trials −11…−2 ]",
    "How well was the mouse performing just before the reward contingencies switched? We average accuracy across the ten choices before the final pre-switch choice, which is excluded. A reversal must have eleven choices on either side with a stable rewarded side within each block and no segment boundary. Despite its original name, this is not the highest accuracy observed."
   ],
   [
    "Win-stay",
    "N(rewarded choice followed by same port) / N(eligible rewarded choices)",
    "After earning a pellet, how often did the mouse choose the same port again? For example, 0.75 means it stayed on 75% of eligible rewarded choices. We compare consecutive choices in the same recording segment, no more than two minutes apart. A Pellet event within two minutes of the earlier choice and before the next choice marks it as rewarded. Restarts break the pairing."
   ],
   [
    "Lose-shift",
    "N(unrewarded choice followed by opposite port) / N(eligible unrewarded choices)",
    "After a choice that did not earn a pellet, how often did the mouse try the opposite port? We use the same consecutive-choice and two-minute rules as win-stay."
   ]
  ]
 ],
 [
  "PR1 demand & breakpoints",
  [
   [
    "MedianBreakPoint",
    "median(B₁,…,Bₖ)",
    "What was the mouse's typical breakpoint across completed PR1 runs? We take the median block pellet counter value just before it resets to zero within the same recording segment."
   ],
   [
    "MaxBreakPoint",
    "max(Block_Pellet_Count in retained PR1 rows)",
    "What was the highest block pellet counter reached in the retained PR1 data? We exclude the unfinished final run. This value is the highest observed counter, which may differ from the highest completed breakpoint."
   ],
   [
    "Numberofblocks",
    "Σ I(BPCᵢ > 0 and BPCᵢ₊₁ = 0 and same segment)",
    "How many PR1 blocks did the mouse complete? A block is counted when its positive pellet counter resets to zero within the same recording segment."
   ],
   [
    "Demand_Q0_raw",
    "Q₀ in Q(P) = Q₀ / [1 + (P/α)^β]",
    "How many pellets does the fitted demand curve predict at zero cost? This is an estimated value from the raw pellet counts, not a directly measured free-feeding total."
   ],
   [
    "Demand_alpha_raw",
    "α in Q(P) = Q₀ / [1 + (P/α)^β]",
    "At what price does the fitted raw consumption curve fall to half of its estimated zero-cost level? A larger alpha means this halfway point occurs at a higher price."
   ],
   [
    "Demand_beta_raw",
    "β in Q(P) = Q₀ / [1 + (P/α)^β]",
    "How abruptly does the fitted raw consumption curve fall as the price increases? Larger beta values give a steeper transition around alpha."
   ],
   [
    "Demand_alpha_FR",
    "α in Qnorm(P) = 100 / [1 + (P/α)^β]",
    "At what price does the normalized demand curve fall to 50% of its fixed upper level? A larger alpha means consumption is maintained to a higher price."
   ],
   [
    "Demand_beta_FR",
    "β in Qnorm(P) = 100 / [1 + (P/α)^β]",
    "How sharply does the normalized demand curve fall around its halfway point? Larger beta values mean a sharper drop."
   ]
  ]
 ],
 [
  "Meals & interpellet intervals",
  [
   [
    "Meal_count",
    "N(runs with size ≥ minimum pellets)",
    "How many meals did the mouse have? Pellets close together in time form a run, and a run counts as a meal only if it meets your minimum pellet setting."
   ],
   [
    "Meal_mean_size",
    "Σ meal sizes / Meal_count",
    "How many pellets were in a typical meal, on average? Only runs that qualify as meals contribute."
   ],
   [
    "Meal_mean_duration_s",
    "mean(last pellet time − first pellet time)",
    "How long did a meal last, on average? We measure the time from its first pellet to its last pellet, in seconds."
   ],
   [
    "Meal_pellets_within",
    "Σ sizes of qualifying meals",
    "How many pellets were part of a meal that met your minimum meal size?"
   ],
   [
    "Meal_pellets_outside",
    "N(meal-analysis pellet events) − Meal_pellets_within",
    "How many pellets were eaten or retrieved in small runs that did not qualify as meals? We refer to these as grazing pellets, based on your selected meal settings."
   ],
   [
    "Meal_pct_within",
    "100 × Meal_pellets_within / (Meal_pellets_within + Meal_pellets_outside)",
    "What percentage of the pellets used in meal analysis belonged to meals? For example, 80% means four out of every five analyzed pellets were part of a qualifying meal."
   ],
   [
    "Meal_pct_outside",
    "100 × Meal_pellets_outside / (Meal_pellets_within + Meal_pellets_outside)",
    "What percentage of the pellets used in meal analysis were outside meals? A higher value means feeding was more fragmented according to your chosen meal settings. This is the complement of the percentage within meals."
   ],
   [
    "Meal_mean_IPI_s",
    "mean(positive consecutive within-segment pellet intervals)",
    "How many seconds elapsed between consecutive pellet events, on average? This includes long gaps between meals, so unusually long pauses can increase the mean."
   ],
   [
    "Meal_median_IPI_s",
    "median(positive consecutive within-segment pellet intervals)",
    "What was the typical time between consecutive pellet events, in seconds? The median is less sensitive to long pauses than the mean and includes both within-meal and between-meal intervals."
   ]
  ]
 ],
 [
  "Metadata",
  [
   [
    "Weight",
    "numeric value of Weight5_Friday",
    "The value supplied in the Weight5_Friday column of your metadata key. FEDViz reads this value rather than estimating body weight from behavior."
   ],
   [
    "Weight_Baseline",
    "imported baseline weight",
    "The starting body weight entered in your metadata key, in the units you used when recording it."
   ],
   [
    "Weight_Final",
    "imported final weight",
    "The ending body weight entered in your metadata key, in the units you used when recording it."
   ],
   [
    "Weight_gain",
    "imported value; conventionally final − baseline",
    "How much body weight changed during the study, as supplied in your metadata key. Normally this is final weight minus baseline weight; FEDViz does not recalculate it."
   ],
   [
    "Weight_gain_pct",
    "imported value; conventionally 100 × (final − baseline) / baseline",
    "How much body weight changed relative to starting weight, as a percentage supplied in your metadata key. Normally a value of 10 means a 10% gain; FEDViz does not recalculate it."
   ]
  ]
 ]
];
function showMetricDefinitions(){
 const dialog=$('metricDefinitionsDialog'),out=$('metricDefinitionsBody');
 const known=new Set(metricDefinitions.flatMap(([,rows])=>rows.map(r=>r[0])));
 const recordings=analyzed(),values=recordings.map(f=>summary(f));
 const available=new Set(allNames().filter(m=>(view!=='Circadian'||circMetricSupported(m))&&values.some(v=>finite(v[m]))));
 const extra=[...available].filter(m=>!known.has(m));
 const sections=metricDefinitions.map(([heading,rows])=>[heading,rows.filter(r=>available.has(r[0]))]).filter(([,rows])=>rows.length);
 if(extra.length)sections.push(['Other imported numeric metrics',extra.map(m=>[m,'numeric value from metadata or recording metric','This value comes from your own data or metadata. FEDViz displays it as provided; check your source for its meaning and units.'])]);
 const notes={
 'Choice behavior':'The rich side is the port with the higher reward probability (or the active port in FR1/PR1). FEDViz identifies it from the recording. In the equations, I(condition) is 1 when the condition is true and 0 otherwise. If there are no eligible choices for a ratio, no value is reported.',
 'PR1 demand & breakpoints':'As the price of a pellet increases, we fit a curve describing how consumption changes. Here P is the positive Block_Pellet_Count and Q is the number of Pellet events at that price. For normalized fits, consumption at the lowest observed price is set to 100%. Fits minimize squared error and require at least five completed blocks and three distinct prices. PR1-specific metrics exclude incomplete runs at recording or selection boundaries.',
 'Meals & interpellet intervals':'You decide what counts as a meal using the meal interval and minimum pellet settings. Pellets separated by less than the interval are grouped together; a gap at or above the interval starts a new run. We use PelletTaken when present in a segment, otherwise Pellet. Events with equal timestamps are skipped unless the pellet counter establishes a distinct pellet, and a new recording segment starts a new run. Files without demonstrable seconds resolution cannot be used for meal analysis. Consequently, the meal pellet total may differ from Total_pellets.',
 'Metadata':'Additional numeric columns are imported directly, not computed by FEDViz.'
 };
 out.innerHTML='<p>These are the metrics available for your current data selection. Each definition explains what the number tells you and how FEDViz calculates it. N(event) means the number of recorded events of that type. Calculations generally use your selected recording window; missing or undefined values do not contribute to group averages.</p>'+sections.map(([heading,rows])=>'<section><h3>'+esc(heading)+'</h3>'+(notes[heading]?'<p>'+esc(notes[heading])+'</p>':'')+'<table><thead><tr><th>Metric</th><th>Mathematical definition</th><th>What does it mean?</th></tr></thead><tbody>'+rows.map(([m,formula,plain])=>'<tr><td><strong>'+esc(axisLabel(m))+'</strong>'+(axisLabel(m)!==m?'<small>'+esc(m)+'</small>':'')+'</td><td class="metric-formula">'+esc(formula)+'</td><td>'+esc(plain)+'</td></tr>').join('')+'</tbody></table></section>').join('')+'<section><h3>Circadian aggregation</h3><p>For hourly count plots, FEDViz divides the number of events by the amount of recording time available in each clock-hour bin. Day and night counts estimate a 12-hour total from the observed hourly rate. Accuracy, win-stay, lose-shift and meal percentages combine the underlying counts before calculating the ratio. Other metrics use their relevant weights or hourly averages. Group plots average the available values from individual recordings.</p></section>';
 if(!available.size)out.innerHTML='<p>No metrics have valid values in the current analysis selection. Load recordings or review data selection and exclusions.</p>';
 if(!dialog.open)dialog.showModal();
}
function axisLabel(m){return ({Demand_alpha_FR:'Alpha (FR)',MedianBreakPoint:'Median breakpoint',Meal_pct_within:'Pellets within meals (%)',Meal_pct_outside:'Grazing pellets (%)',Total_pokes:'Total pokes',Total_pellets:'Total pellets',Accuracy:'Total Accuracy',PeakAccuracy:'Pre-rev accuracy',Recording_hours:'Recording duration (hours)',Weight_Baseline:'Baseline weight',Weight_Final:'Final weight',Weight_gain:'Weight gain',Weight_gain_pct:'Weight gain (%)'})[m]||m}
function plotMetric(id,m,fs,extra={}){let groups=uniqueGroups(fs,gx),hues=uniqueGroups(fs,gh),samples=groups.map(g=>fs.filter(f=>group(f,gx)===g).map(f=>summary(f)[m]).filter(finite)),testLabel=barTest(samples),data=[{type:'bar',x:groups.map((_,i)=>i),y:samples.map(mean),marker:{color:groups.map(color)},opacity:.45,showlegend:false}];for(let [i,h] of hues.entries()){let sub=fs.filter(f=>group(f,gh)===h&&finite(summary(f)[m]));const grayKey=!!gh&&gh.toLowerCase()==='sex',symbol=['circle','x','diamond','square'][i%4];data.push({mode:'markers',x:sub.map((f,j)=>groups.indexOf(group(f,gx))+((j*0.61803399)%1-.5)*.25),y:sub.map(f=>summary(f)[m]),text:sub.map(f=>esc(f.name)),name:h,showlegend:!!gh&&!grayKey,legendgroup:h,marker:{size:9,opacity:0.5,color:sub.map(f=>color(group(f,gx))),symbol,line:{color:'#233448',width:1}}});if(grayKey&&sub.length)data.push({type:'scatter',mode:'markers',x:[null],y:[null],name:h,legendgroup:h,showlegend:true,hoverinfo:'skip',marker:{size:9,color:'#808080',symbol,line:{color:'#434343',width:1}}})}if(!fs.some(f=>finite(summary(f)[m]))){$(id).innerHTML='<p class="empty-state">No eligible values.</p>';return}plot(id,data,'',m,{height:testLabel?330:300,legend:{orientation:'h',x:.5,xanchor:'center',y:testLabel?1.15:1.02,yanchor:'bottom'},annotations:testLabel?[{xref:'paper',yref:'paper',x:0.5,y:1,xanchor:'center',yanchor:'bottom',yshift:7,text:(gh&&hues.length>1?'Primary group only · ':'')+testLabel,showarrow:false,font:{size:13,color:'#233448'}}]:[],margin:{l:55,r:12,t:testLabel?72:42,b:45},xaxis:{tickmode:'array',tickvals:groups.map((_,i)=>i),ticktext:groups.map((g,i)=>esc(g)+'<br><span style="font-size:10px">n='+samples[i].length+'</span>'),showgrid:false,zeroline:false},yaxis:{title:axisLabel(m),automargin:true,showline:true,showgrid:false,zeroline:false,...(m.includes('Accuracy')?{range:[0,1]}:m.startsWith('Meal_pct_')?{rangemode:'tozero'}:{})},shapes:m.includes('Accuracy')?[chanceLine]:[],bargap:.38,...extra})}
// Extend eligible reversals without requiring 30 uninterrupted trials on both sides.
function extendedReversals(rows){
 const a=trials(rows),out=[];
 for(let j=11;j<=a.length-11;j++){
  const before=a[j-1],after=a[j];
  if(!after||!['Left','Right'].includes(before.rich)||!['Left','Right'].includes(after.rich)||before.rich===after.rich)continue;
  const core=a.slice(j-11,j+11);
  if(!core.every((r,i)=>r.concat===after.concat&&r.rich===(i<11?before.rich:after.rich)))continue;
  const v=Array(60).fill(null);
  for(let k=1;k<=30;k++){const r=a[j-k];if(!r||r.concat!==after.concat||r.rich!==before.rich)break;v[30-k]=+(r.e===r.rich)}
  for(let k=0;k<30;k++){const r=a[j+k];if(!r||r.concat!==after.concat||r.rich!==after.rich)break;v[30+k]=+(r.e===r.rich)}
  out.push(v);
 }
 return out;
}
function reversalBand(sessions){
 if(sessions.length<2)return null;
 const draws=2000,samples=Array.from({length:60},()=>[]);
 let state=20261128;
 function pick(){state=(Math.imul(1664525,state)+1013904223)>>>0;return Math.floor(state/4294967296*sessions.length)}
 for(let rep=0;rep<draws;rep++){
  const totals=new Float64Array(60),counts=new Uint32Array(60);
  for(let k=0;k<sessions.length;k++){const session=sessions[pick()];for(let j=0;j<60;j++){if(session.count[j]){totals[j]+=session.sum[j]/session.count[j];counts[j]++}}}
  for(let j=0;j<60;j++)if(counts[j])samples[j].push(totals[j]/counts[j]);
 }
 function percentile(v,q){const pos=(v.length-1)*q,i=Math.floor(pos);return v[i]+(pos-i)*(v[Math.min(i+1,v.length-1)]-v[i])}
 return samples.map((v,j)=>{if(sessions.filter(s=>s.count[j]>0).length<2||!v.length)return [null,null];v.sort((a,b)=>a-b);return [percentile(v,.025),percentile(v,.975)]});
}
function revChart(fs){
 const bands=[],curves=[],indices=Array.from({length:60},(_,i)=>i).filter(i=>i!==29),x=indices.map(i=>i-30);
 for(const g of uniqueGroups(fs,gx)){
  const sessions=fs.filter(f=>group(f,gx)===g).map(f=>{
   const windows=extendedReversals(f.rows),sum=new Float64Array(60),count=new Uint32Array(60);
   for(const w of windows)for(let j=0;j<60;j++)if(w[j]!==null){sum[j]+=w[j];count[j]++}
   return {sum,count};
  }).filter(s=>s.count.some(n=>n>0));
  if(!sessions.length)continue;
  const interval=reversalBand(sessions),n=indices.map(j=>sessions.filter(r=>r.count[j]>0).length),y=indices.map((j,i)=>n[i]?mean(sessions.filter(r=>r.count[j]>0).map(r=>r.sum[j]/r.count[j])):null),c=color(g),rgba='rgba('+[1,3,5].map(i=>parseInt(c.slice(i,i+2),16)).join(',')+',0.18)';
  if(interval)bands.push({x,y:indices.map(j=>interval[j][0]),mode:'lines',line:{width:0},showlegend:false,hoverinfo:'skip',legendgroup:g},{x,y:indices.map(j=>interval[j][1]),mode:'lines',line:{width:0},fill:'tonexty',fillcolor:rgba,showlegend:false,hoverinfo:'skip',legendgroup:g});
  curves.push({x,y,customdata:n,mode:'lines',name:g,legendgroup:g,line:{color:c},hovertemplate:'Trial %{x}<br>Accuracy %{y:.3f}<br>Recordings %{customdata}<extra>%{fullData.name}</extra>'});
 }
 plot('reversal',[...bands,...curves],'Trial relative to switch','P(high-probability choice)',{xaxis:{title:'Trial relative to switch',range:[-10,10],autorange:false,showline:true,showgrid:false,zeroline:false,automargin:true},yaxis:{title:'P(high-probability choice)',range:[0,1],autorange:false,showline:true,showgrid:false,zeroline:false,automargin:true},shapes:[chanceLine,{type:'line',xref:'x',x0:0,x1:0,yref:'paper',y0:0,y1:1,line:{color:'#d62728',width:1.5,dash:'dash'}}],legend:{orientation:'h',x:0.5,xanchor:'center',y:1.03,yanchor:'bottom'},margin:{l:75,r:30,t:52,b:55}});
}
function bhAdjust(values){
 const valid=values.map((p,i)=>({p,i})).filter(o=>finite(o.p)&&o.p>=0&&o.p<=1).sort((a,b)=>a.p-b.p);
 const out=values.map(()=>NaN);let next=1;
 for(let j=valid.length-1;j>=0;j--){next=Math.min(next,valid[j].p*valid.length/(j+1));out[valid[j].i]=next}
 return out;
}
function statistics(fs){const ids=fs.map(f=>String(f.meta.Mouse_ID||f.meta.id||'').trim()).filter(Boolean),repeated=ids.length!==new Set(ids).size;let g=uniqueGroups(fs,gx),twoOnly=g.length===2&&(!gh||uniqueGroups(fs,gh).length<=1);if(!g.includes(ref))ref=g[0]||'';let pairs=g.flatMap((a,i)=>g.slice(i+1).map(b=>[a,b]));let html='<div class="actions">'+field('Comparisons',sel('mode',['Reference group','Select pairs'],pairMode))+field('Reference group',sel('ref',g,ref))+'</div>';if(twoOnly)html='';else if(pairMode==='Select pairs')html+=pairs.map((p,i)=>'<label><input type="checkbox" data-pair="'+i+'" '+(comparePairs.has(JSON.stringify(p))?'checked':'')+'> '+esc(p.join(' vs '))+'</label> ').join('');statRows=[];for(let m of picked){let pts=fs.map(f=>({y:summary(f)[m],f:[group(f,gx),group(f,gh)]})).filter(r=>finite(r.y));let comparisonLabel=(a,b)=>[a,b].map(g=>g+' ('+pts.filter(r=>r.f[0]===g).length+')').join(' vs ');let add=(lab,rs)=>rs.forEach(r=>statRows.push({Metric:m,Comparison:lab,...r}));if(!twoOnly)add('Omnibus',modelStats(pts,[gx||'Group',gh||'Hue']));for(let [a,b] of pairs){if(!twoOnly&&pairMode==='Select pairs'){if(comparePairs.has(JSON.stringify([a,b])))add(comparisonLabel(a,b),modelStats(pts.filter(r=>[a,b].includes(r.f[0])),[gx||'Group',gh||'Hue']));continue}if(!twoOnly&&a!==ref&&b!==ref)continue;let u=pts.filter(r=>r.f[0]===a).map(r=>r.y),v=pts.filter(r=>r.f[0]===b).map(r=>r.y);if(Math.min(u.length,v.length)<2)continue;let s=jStat.variance(u,true)/u.length,t=jStat.variance(v,true)/v.length,df=(s+t)**2/(s*s/(u.length-1)+t*t/(v.length-1)),score=(mean(u)-mean(v))/Math.sqrt(s+t);if(finite(score)){const diff=mean(u)-mean(v),se=Math.sqrt(s+t),crit=jStat.studentt.inv(.975,df),pooled=Math.sqrt(((u.length-1)*s*u.length+(v.length-1)*t*v.length)/(u.length+v.length-2)),g=pooled>0?(1-3/(4*(u.length+v.length)-9))*diff/pooled:NaN;add(comparisonLabel(a,b),[{Effect:'Welch t-test',t:score,df,p:2*jStat.studentt.cdf(-Math.abs(score),df),Mean_difference:diff,CI95_low:diff-crit*se,CI95_high:diff+crit*se,Hedges_g:g}])}}}const adjusted=bhAdjust(statRows.map(r=>r.p));statRows.forEach((r,i)=>{r.p_BH=adjusted[i];r.Statistical_unit=analysisUnit});$('statsBlock').innerHTML='<h2>Statistical comparisons</h2>'+(twoOnly?'<p>Two-sided Welch t-tests. '+(analysisUnit==='Mouse'?'One mean per mouse; conflicting group labels omitted.':'One observation per included file. Repeated mouse IDs may violate independence.')+'</p>':'<p>'+(analysisUnit==='Mouse'?'One mean per mouse; conflicting group labels omitted.':'One observation per included file.')+' Omnibus tests use type II ANOVA. Reference t-tests use two-sided Welch tests. Repeated mouse IDs may violate independence. Select pairs for subset ANOVAs.</p>')+'<p>p_BH: Benjamini–Hochberg adjusted p-values across all valid tests currently displayed.</p>'+(repeated?'<p class="circadian-duration-warning">Warning: repeated mouse IDs detected; file-level tests may violate independence.</p>':'')+'<div class="stats-controls-row"><div class="stats-comparison-controls">'+html+'</div>'+btn('Download statistics CSV','statOut')+'</div>'+table(statRows.map((r,i)=>({...r,Metric:i>0&&statRows[i-1].Metric===r.Metric?'':r.Metric})),true);if(!twoOnly){$('mode').onchange=e=>{pairMode=e.target.value;dashboard()};$('ref').onchange=e=>{ref=e.target.value;dashboard()};}document.querySelectorAll('[data-pair]').forEach(el=>el.onchange=()=>{let key=JSON.stringify(pairs[el.dataset.pair]);if(el.checked)comparePairs.add(key);else comparePairs.delete(key);dashboard()});bind('statOut',()=>save('Bandit_statistics',statRows))}
const qcDefaults=Object.freeze({trials:0,switches:1,hours:0,excludeRTC:true});
const qc={...qcDefaults};
const sliceDefaults=Object.freeze({mode:'All data',requireFull:true,trialEdge:null,trialN:300,timeEdge:null,timeN:36,syncMode:'ClockTime',syncMinute:1080,syncDay:null,syncManual:false});
const slice={...sliceDefaults};
const overrides=new Map(),duplicateReviewExclusions=new Set();
function subject(f){return f.meta.id||f.meta.Mouse_ID||f.name.split(/[\\/]/).pop()}
function profile(f){
 if(f.profile)return f.profile;
 let first=NaN,last=NaN,trials=0,stamped=0,switches=0,previous='',unknown=0,previousRow=null;
 for(const r of f.rows){
   if(finite(r.t)){first=finite(first)?Math.min(first,r.t):r.t;last=finite(last)?Math.max(last,r.t):r.t}
   if(previousRow&&(r.concat!==previousRow.concat||r.e==='Startup'||(finite(r.t)&&finite(previousRow.t)&&r.t<previousRow.t)))previous='';previousRow=r;
   if(!choice(r))continue;
   trials++;if(finite(r.t))stamped++;
   const side=r.rich;
   if(side!=='Left'&&side!=='Right'){unknown++;continue}
   if(previous&&side!==previous)switches++;
   previous=side;
 }
 return f.profile={first,last,trials,switches,coverage:trials?100*stamped/trials:0,minutes:(last-first)/60000,unknown};
}
function effectiveSession(f){return [f.meta?.Session_type,f.sessionType].map(v=>String(v||'').trim()).find(v=>v&&!/^(unknown|na|n\/a)$/i.test(v))||''}
function isBandit(f){return /bandit/i.test(effectiveSession(f))}
function isFR1(f){return /^FR1$/i.test(effectiveSession(f))}
function isPR1(f){return /^PR1$/i.test(effectiveSession(f))}
function pr1Only(fs=selectedFiles()){return fs.length>0&&fs.every(isPR1)}
function nonSwitchingOnly(fs=selectedFiles()){return fs.length>0&&fs.every(f=>isFR1(f)||isPR1(f))}
function fr1Only(fs=selectedFiles()){return fs.length>0&&fs.every(isFR1)}
function qcHours(f){const o=sliceFile(f),p=profile(o);return finite(o.observedStart)&&finite(o.alignedEnd)?Math.max(0,(o.alignedEnd-o.observedStart)/3600000):finite(p.minutes)?p.minutes/60:0}
function failures(f){const p=profile(qcSlice(f)),r=[];if(recordingProtocol(f).startsWith('Bandit mixed')&&!approvedMixed.has(recordingProtocol(f)))r.push('Mixed reward schedule requires confirmation');if(qc.excludeRTC&&rtcIssues(f).length)r.push('Possible RTC issue');if(key.length&&f.status==='Ambiguous')r.push('Ambiguous key match');if(qc.hours>0&&qcHours(f)<qc.hours-1e-9)r.push('Too little time');if(p.trials<qc.trials)r.push('Too few trials');if(!isFR1(f)&&!isPR1(f)&&p.switches<banditSwitchMin)r.push('Too few switches');return r}
function keyExcludes(f){return /^(1(?:\.0+)?|true|yes|y|x|exclude[d]?)$/i.test(String(f.meta.Exclude??'').trim())}
function excludedFile(f){return failures(f).length>0||(overrides.get(f.name)??keyExcludes(f))}
function reasons(f){let r=failures(f);if(keyExcludes(f)&&overrides.get(f.name)!==false)r.unshift('Key');if(overrides.get(f.name)===true)r.push('Manually excluded');return r}
function setExclude(f,value,fromDuplicateReview=false){if(!fromDuplicateReview&&failures(f).length)return;duplicateReviewExclusions.delete(f.name);const auto=keyExcludes(f);if(value===auto)overrides.delete(f.name);else overrides.set(f.name,value);rememberMetadata()}
function exclusionPanel(){
 return '<details open id="excludePanel"><summary id="excludeLink"></summary><div class="compact-excludes">'+selectedFiles().map(f=>{const i=files.indexOf(f);return '<label title="'+esc(f.name)+'"><input type="checkbox" data-review="'+i+'"> '+esc(subject(f))+'</label>'}).join('')+'</div></details>';
}
function bindExclusions(){
 updateExcludeLink();
 document.querySelectorAll('[data-review]').forEach(el=>el.onchange=()=>{setExclude(files[el.dataset.review],el.checked);updateExcludeLink();dashboard()});

}
function rangeControl(id,label,min,max,value,step=1){
 return '<label class="range-control" for="'+id+'"><span>'+esc(label)+' <output id="'+id+'Value">'+value+'</output></span><input type="range" id="'+id+'" min="'+min+'" max="'+max+'" value="'+value+'" step="'+step+'"></label>';
}
function maximum(values,min){return values.reduce((a,b)=>finite(b)?Math.max(a,b):a,min)}
const qcColors={'Ambiguous key match':['var(--qc-purple-border,#d8c8eb)','var(--qc-purple-bg,#f7f2fc)','var(--qc-purple-ink,#69508d)'],'Possible RTC issue':['var(--qc-red-border,#efb5b5)','var(--qc-red-bg,#fff0f0)','var(--qc-red-ink,#a12f2f)'],'Too little time':['var(--qc-teal-border,#afd7cb)','var(--qc-teal-bg,#eefaf6)','var(--qc-teal-ink,#397864)'],'Key':['var(--qc-purple-border,#d8c8eb)','var(--qc-purple-bg,#f7f2fc)','var(--qc-purple-ink,#69508d)'],'Too few switches':['var(--qc-amber-border,#e8cd9d)','var(--qc-amber-bg,#fff8eb)','var(--qc-amber-ink,#8a642c)'],'Too few trials':['var(--qc-blue-border,#b4d9e9)','var(--qc-blue-bg,#eff8fc)','var(--qc-blue-ink,#356780)'],'Manually excluded':['var(--qc-pink-border,#e7b9c5)','var(--qc-pink-bg,#fdf1f4)','var(--qc-pink-ink,#91536a)']};
function qcStyle(reason){const [border,bg,ink]=qcColors[reason]||({'Recording gaps':['var(--qc-amber-border,#e8cd9d)','var(--qc-amber-bg,#fff8eb)','var(--qc-amber-ink,#8a642c)'],'Invalid timestamps':['var(--qc-purple-border,#d8c8eb)','var(--qc-purple-bg,#f7f2fc)','var(--qc-purple-ink,#69508d)'],'Counter resets':['var(--qc-blue-border,#b4d9e9)','var(--qc-blue-bg,#eff8fc)','var(--qc-blue-ink,#356780)'],'Potential pellet jam':['var(--qc-red-border,#efb5b5)','var(--qc-red-bg,#fff0f0)','var(--qc-red-ink,#a12f2f)']})[reason.split(' · ')[0]]||['#cbd5e1','#f8fafc','#64748b'];return '--qc-border:'+border+';--qc-bg:'+bg+';--qc-ink:'+ink}
function qcChip(reason,n){return '<span class="qc-chip" style="'+qcStyle(reason)+'">'+esc(reason)+(n===undefined?'':' ('+n+')')+'</span>'}
function qcReport(){
 const scoped=page===1?selectedFiles():files;
 const heading=$('keyExclusionCount');if(heading)heading.textContent=scoped.filter(excludedFile).length+' of '+scoped.length+' recordings excluded';
 const counts=new Map();
 for(const f of scoped.filter(excludedFile)){
   for(const reason of new Set(reasons(f)))counts.set(reason,(counts.get(reason)||0)+1);
 }
 return Object.keys(qcColors).filter(reason=>counts.has(reason)).map(reason=>qcChip(reason,counts.get(reason))).join(' ');
}
function qcWarnings(f){const warnings=[],seen=new Set(),a=qcSlice(f).rows;let duplicates=0,backward=0,invalid=0,resets=0,gaps=0,unknown=0,conflicts=0;for(let i=0;i<a.length;i++){const r=a[i],p=a[i-1],k=JSON.stringify(r);if(seen.has(k))duplicates++;seen.add(k);if(!finite(r.t))invalid++;if(p&&finite(r.t)&&finite(p.t)){if(r.t<p.t)backward++;if(r.t-p.t>3600000)gaps++;}if(p&&['pc','lc','rc'].some(k=>finite(r[k])&&finite(p[k])&&r[k]<p[k]))resets++;if(choice(r)){if(!['Left','Right'].includes(r.rich))unknown++;if(finite(r.pr)&&r.pr!==50&&r.rich&&r.rich!==(r.pr>50?'Right':'Left'))conflicts++;}}for(const [n,label] of [[duplicates,'duplicate parsed rows'],[backward,'backward timestamps'],[invalid,'invalid timestamps'],[resets,'counter resets'],[gaps,'gaps >1 hour'],[unknown,'choices with unknown rich side'],[conflicts,'rich-side conflicts']])if(n)warnings.push(n+' '+label);if(!secondsOK(qcSlice(f)))warnings.push('Seconds resolution unavailable or invalid timestamps');for(const [k,e] of [['pc','Pellet'],['lc','Left'],['rc','Right']]){const v=a.filter(r=>finite(r[k]));if(v.length>1){let d=0;for(let i=1;i<v.length;i++)d+=Math.max(0,v[i][k]-v[i-1][k]);const n=a.filter(r=>r.e===e).length;if(Math.abs(d-n)>1)warnings.push(e+' counter/event discrepancy ('+d+' vs '+n+')');}}if(f.status==='Ambiguous'||f.status==='Unmatched')warnings.push('Metadata '+f.status.toLowerCase());const id=f.meta.Mouse_ID||f.meta.id;if(id&&files.some(g=>g!==f&&(g.meta.Mouse_ID||g.meta.id)===id))warnings.push('Repeated mouse ID: recordings may not be independent');return warnings}
function investigationWarnings(f){
 const rtc=rtcIssues(f);f=qcSlice(f);
 const out=[],last={},counts={lc:0,rc:0,pc:0};
 let prev=NaN,gaps=0,maxGap=0,jams=0,maxMotor=0,valid=0,subminute=0,backward=0;
 for(const r of f.rows){
  if(finite(r.t)){valid++;if(r.t%60000!==0)subminute++;if(finite(prev)&&r.t<prev)backward++;if(finite(prev)&&r.t-prev>28800000){gaps++;maxGap=Math.max(maxGap,r.t-prev)}prev=r.t}
  for(const k of ['lc','rc','pc'])if(finite(r[k])){if(finite(last[k])&&r[k]<last[k])counts[k]++;last[k]=r[k]}
  if(finite(r.mt)&&r.mt>50){jams++;maxMotor=Math.max(maxMotor,r.mt)}
 }
 if(rtc.length)out.push(['Possible RTC issue',rtc.join('; ')]);
 const inconsistent=f.rows.filter(r=>choice(r)&&r.probConflict).length;if(inconsistent)out.push(['Probability disagreement',inconsistent+' choice events disagree with recorded high-probability side']);
 if(gaps)out.push(['Recording gaps',gaps+' >8 h; longest '+(maxGap/3600000).toFixed(1)+' h']);
 
 if(valid<f.rows.length)out.push(['Invalid timestamps',(f.rows.length-valid)+' unreadable timestamps']);if(backward)out.push(['Invalid timestamps',backward+' backward timestamps']);
 const resets=[['lc','Left'],['rc','Right'],['pc','Pellet']].filter(([k])=>counts[k]).map(([k,n])=>n+' '+counts[k]);
 if(resets.length)out.push(['Counter resets',resets.join(', ')]);
 if(jams)out.push(['Potential pellet jam',jams+' events >50; max '+maxMotor]);
 return out;
}

function investigationPlot(f,reason,el){
 f=qcSlice(f);
 const rows=f.rows, valid=rows.filter(r=>finite(r.t)), byRow=!valid.length;
 const a=byRow?rows:valid, start=byRow?0:valid.reduce((m,r)=>Math.min(m,r.t),Infinity);
 const x=a.map((r,i)=>byRow?i+1:(r.t-start)/3600000);
 const traces=[],shapes=[], ink='#c43b3b';
 const add=(key,name,color,axis='y',mode='lines')=>{if(a.some(r=>finite(r[key])))traces.push({x,y:a.map(r=>finite(r[key])?r[key]:null),name,mode,yaxis:axis,line:{color,width:1.5,shape:'hv'},marker:{color,size:5},connectgaps:false})};
 add('pc','Pellet counter','#253b52');
 if(!traces.length){let n=0;traces.push({x,y:a.map(r=>n+=r.e==='Pellet'?1:0),name:'Recorded Pellet events (cumulative)',mode:'lines',line:{color:'#253b52',shape:'hv'}})}
 const mark=(v)=>shapes.push({type:'line',xref:'x',yref:'paper',x0:v,x1:v,y0:0,y1:1,line:{color:ink,width:1,dash:'dash'}});
 if(reason==='Potential pellet jam'){
  add('mt','Motor turns','#d27b36','y2','markers');
  const hits=a.map((r,i)=>({r,i})).filter(({r})=>finite(r.mt)&&r.mt>50);
  traces.push({x:hits.map(({i})=>x[i]),y:hits.map(({r})=>r.mt),name:'Motor turns >50',mode:'markers',yaxis:'y2',marker:{color:ink,size:9,symbol:'diamond'}});
  hits.forEach(({i})=>mark(x[i]));
 }else if(reason==='Counter resets'){
  add('lc','Left pokes','#388b83','y2');add('rc','Right pokes','#8b68ad','y2');
  const last={};let prev;
  rows.forEach(r=>{let reset=false;for(const k of ['pc','lc','rc'])if(finite(r[k])){if(finite(last[k])&&r[k]<last[k])reset=true;last[k]=r[k]}if(reset){if(byRow)mark(rows.indexOf(r)+1);else if(finite(r.t))mark((r.t-start)/3600000)}});
 }else if(reason==='Recording gaps'){
  for(let i=1;i<a.length;i++)if(a[i].t-a[i-1].t>28800000)shapes.push({type:'rect',xref:'x',yref:'paper',x0:x[i-1],x1:x[i],y0:0,y1:1,fillcolor:'rgba(220,150,55,.22)',line:{width:0},layer:'below'});
 }
 if(!byRow&&reason!=='Missing seconds'){
  for(const tr of traces.filter(t=>t.mode==='lines'&&t.x===x)){const xx=[],yy=[];for(let i=0;i<x.length;i++){if(i&&x[i]-x[i-1]>4){xx.push((x[i]+x[i-1])/2);yy.push(null)}xx.push(x[i]);yy.push(tr.y[i])}tr.x=xx;tr.y=yy}
 }
 const plot=document.createElement('div');el.appendChild(plot);
 Plotly.newPlot(plot,traces,{height:180,margin:{t:18,l:44,r:155,b:36},hovermode:'closest',showlegend:true,legend:{orientation:'v',x:1.25,xanchor:'left',y:1,yanchor:'top',font:{size:9}},xaxis:{title:byRow?'Recording row':'Elapsed hours',showgrid:false},yaxis:{title:'Pellets',showgrid:false,rangemode:'tozero'},yaxis2:{title:reason==='Potential pellet jam'?'Motor turns':'Poke counters',overlaying:'y',side:'right',showgrid:false,rangemode:'tozero',visible:traces.some(t=>t.yaxis==='y2')},shapes,font:{size:11}},{responsive:true,displayModeBar:false,displaylogo:false});
}
function bindInvestigationPlots(){
 document.querySelectorAll('[data-investigation]').forEach(button=>button.onclick=()=>{
  const panel=button.closest('tr').nextElementSibling.querySelector('.investigation-plot');
  const same=panel.dataset.active===button.dataset.reason&&!panel.hidden;
  panel.querySelectorAll('.js-plotly-plot').forEach(p=>Plotly.purge(p));
  panel.replaceChildren();panel.hidden=same;panel.closest('tr').hidden=same;panel.dataset.active=button.dataset.reason;
  button.closest('td').querySelectorAll('[data-investigation]').forEach(b=>b.setAttribute('aria-expanded',String(b===button&&!same)));
  if(!same)investigationPlot(files[Number(button.dataset.investigation)],button.dataset.reason,panel);
 });
}
function investigationList(retained){
 const included=selectedFiles().filter(f=>!excludedFile(f)||overrides.get(f.name)===true||retained.has(f)||failures(f).includes('Possible RTC issue'));
 const flagged=included.map(f=>[f,investigationWarnings(f)]).filter(([f,w])=>w.length);
 return '<section style="margin:8px 0 18px"><h3>Files to investigate ('+flagged.length+' of '+included.length+')'+(flagged.length?'':'. <span class="qc-no-warnings">No warnings detected.</span>')+'</h3>'+(flagged.length?'<div class="scroll"><table><thead><tr><th style="width:44px;text-align:center;padding:4px 6px">Exclude</th><th>Filename</th><th>Warnings (click to inspect graph)</th></tr></thead><tbody>'+flagged.map(([f,w])=>'<tr><td style="vertical-align:middle;text-align:center;padding:4px 6px"><input style="width:12px;height:12px;min-height:0;padding:0;margin:0;vertical-align:middle" type="checkbox" data-qc-exclude="'+files.indexOf(f)+'" aria-label="Exclude '+esc(f.name)+'" '+(excludedFile(f)?'checked ':'')+(failures(f).length?'disabled ':'')+'></td><td>'+esc(f.name)+'</td><td>'+w.map(([reason,detail])=>'<button type="button" class="qc-chip" style="'+qcStyle(reason)+';cursor:pointer" data-investigation="'+files.indexOf(f)+'" data-reason="'+esc(reason)+'" aria-expanded="false" title="Click to inspect recording">'+esc(reason+' · '+detail)+'</button>').join(' ')+'</td></tr><tr hidden><td colspan="3"><div class="investigation-plot" hidden style="width:min(660px,100%);margin:0"></div></td></tr>').join('')+'</tbody></table></div>':'')+'</section>';
}
function exportKeyRow(f){
 const excluded=excludedFile(f), rs=failures(f), notesKey=Object.keys(f.meta).find(k=>k.trim().toLowerCase()==='notes')||'Notes';
 const notes=String(f.meta[notesKey]??'').split(';').map(x=>x.trim()).filter(Boolean);
 const add=x=>{if(!notes.some(n=>n.toLowerCase()===x.toLowerCase()))notes.push(x)};
 if(excluded){
  if(overrides.get(f.name)===true)add('Manual exclusion');
  if(rs.includes('Too few switches'))add('Insufficient switches');
  if(rs.includes('Too few trials'))add('Insufficient trials');if(rs.includes('Too little time'))add('Insufficient duration');if(rs.includes('Possible RTC issue'))add('Possible RTC issue');if(rs.includes('Ambiguous key match'))add('Ambiguous key match');
  if(investigationWarnings(f).some(([reason])=>reason==='Recording gaps'))add('Recording gap >8 h');
 }else if(overrides.get(f.name)===false){
  for(let i=notes.length-1;i>=0;i--)if(['manual exclusion','insufficient switches','insufficient trials','insufficient duration','possible rtc issue','recording gap >8 h'].includes(notes[i].toLowerCase()))notes.splice(i,1);
 }
 const row={filename:f.name,Session_type:f.meta.Session_type??'',Group:f.meta.Group??'',Exclude:excluded?'Yes':'No',...f.meta};row.filename=f.name;row.Exclude=excluded?'Yes':'No';
 if(notesKey!=='Notes')delete row[notesKey];
 row.Notes=notes.join('; ');
 return row;
}
function inspect(){
 bind('exportUpdatedKey',()=>save('FEDViz_key',files.map(exportKeyRow)));
 const retained=new Set();
 const scoped=selectedFiles(),ps=scoped.map(f=>profile(qcSlice(f)));if(nonSwitchingOnly())qc.switches=0;
 $('body').innerHTML='<div id="qcReport" aria-live="polite"></div><div class="qc-grid">'+rangeControl('qTrials','Minimum trials',0,maximum(ps.map(p=>p.trials),qc.trials||1),qc.trials)+rangeControl('qSwitch','Minimum switches',0,maximum(ps.map(p=>p.switches),Math.max(3,qc.switches)),qc.switches)+rangeControl('qHours','Minimum time (hours)',0,Math.max(1,qc.hours,Math.ceil(maximum(scoped.map(qcHours),0))),qc.hours,1)+'</div><label style="display:block;margin:8px 0;font-size:12px"><input type="checkbox" id="qRTC" '+(qc.excludeRTC?'checked':'')+'> Exclude possible RTC issues</label><div id="investigationList"></div><div class="qc-group-legend" aria-label="Group colors">'+uniqueGroups(scoped,gx).map(g=>'<span><i style="background:'+esc(color(g))+'"></i>'+esc(g)+'</span>').join('')+'</div><div class="inspect-grid">'+scoped.map(f=>{const i=files.indexOf(f);return '<article class="trace-card" id="card'+i+'"><div class="trace-header"><h3>'+esc(subject(f))+' · '+esc(group(f,gx))+'</h3><div class="trace-note">'+profile(qcSlice(f)).trials+' trials · '+profile(qcSlice(f)).switches+' switches</div></div><div id="trace'+i+'"></div><div class="trace-status"></div></article>'}) .join('')+ '</div>';
 function update(refreshList=true){scoped.forEach(f=>{const i=files.indexOf(f);let c=$('card'+i);const excluded=excludedFile(f),rs=excluded?reasons(f):[];c.classList.toggle('excluded-card',excluded);c.style.removeProperty('--qc-border');c.style.removeProperty('--qc-bg');c.style.removeProperty('border-image');if(rs.length){const palettes=rs.map(r=>qcColors[r]||['#cbd5e1','#f8fafc','#64748b']);c.style.setProperty('--qc-border',palettes[0][0]);c.style.setProperty('--qc-bg',rs.length===1?palettes[0][1]:'var(--qc-mixed-bg,#faf9fc)');if(rs.length>1){const stops=palettes.flatMap((p,j)=>[p[0]+' '+100*j/palettes.length+'%',p[0]+' '+100*(j+1)/palettes.length+'%']).join(',');c.style.setProperty('--qc-border','transparent');c.style.background='linear-gradient(var(--qc-mixed-bg,#faf9fc),var(--qc-mixed-bg,#faf9fc)) padding-box,linear-gradient(90deg,'+stops+') border-box'}else c.style.removeProperty('background')}else c.style.removeProperty('background');c.querySelector('.trace-status').innerHTML=excluded?'Excluded · '+rs.map(r=>qcChip(r)).join(' '):''});$('qcReport').innerHTML=qcReport();updateSummary();updateExcludeLink();const list=$('investigationList');if(!refreshList)return;list.querySelectorAll('.js-plotly-plot').forEach(p=>Plotly.purge(p));list.innerHTML=investigationList(retained);bindInvestigationPlots();document.querySelectorAll('[data-qc-exclude]').forEach(el=>el.onchange=()=>{const f=files[el.dataset.qcExclude];retained.add(f);setExclude(f,el.checked);update(false)})}
 for(const [id,k] of [['qTrials','trials'],['qSwitch','switches'],['qHours','hours']])$(id).oninput=e=>{qc[k]=+e.target.value;if(k==='switches'&&!nonSwitchingOnly())banditSwitchMin=qc.switches;savePreferences();$(id+'Value').textContent=qc[k];update()};
 $('qRTC').onchange=e=>{qc.excludeRTC=e.target.checked;savePreferences();update()};
 if(nonSwitchingOnly())$('qSwitch').disabled=true;
 scoped.forEach(f=>{const i=files.indexOf(f);
 const a=qcSlice(f).rows.filter(choice),x=a.map((_,k)=>k+1),y=[];let left=0;
 a.forEach((r,k)=>{left+=r.e==='Left';if(k>=10)left-=a[k-10].e==='Left';y.push(k>=9?left/10:null)});
 const traces=[{x,y:a.map(r=>finite(r.pl)?r.pl/100:null),mode:'lines',name:'Programmed P(left reward)',line:{color:'#8795a4',width:1.2}},{x,y,mode:'lines',name:'P(left choice), 10 trials',line:{color:color(group(f,gx)),width:1.6}}];
 Plotly.newPlot('trace'+i,traces,{height:98,margin:{t:3,l:25,r:5,b:23},showlegend:false,xaxis:{title:{text:'Trial',font:{size:9}},showgrid:false},yaxis:{range:[-.05,1.05],tickvals:[0,.5,1],showgrid:false},font:{size:9}},{responsive:true,displayModeBar:false});
 });update();
}
const modeTrials=()=>['Trials','Both'].includes(slice.mode),modeTime=()=>['Time','Both'].includes(slice.mode);
// Use the first occurrence of the selected clock time at or after recording start.
const SYNC_DAY=86400000,SYNC_MIN=60000;
function defaultSynchronization(fs){
 const durations=fs.map(f=>profile(f).minutes).filter(v=>finite(v)&&v>=0);
 return durations.some(v=>v<24*60)?'None':'ClockTime';
}
function applyDefaultSynchronization(fs=selectedFiles()){
 if(!slice.syncManual&&fs.length){slice.syncMode=defaultSynchronization(fs);slice.syncDay=null;}
}
function syncActive(){return slice.syncMode!=='None'}
function clockLabel(minute){return String(Math.floor(minute/60)).padStart(2,'0')+':'+String(minute%60).padStart(2,'0')}
function dateLabel(day){return finite(day)?new Date(day*SYNC_DAY).toISOString().slice(0,10):'No timestamp data'}
function syncEnd(){return syncActive()&&(slice.timeEdge==='Last'||slice.trialEdge==='Last')}
function alignedBounds(f){
 const p=profile(f);let start=p.first,end=p.last;
 if(!syncActive())return {start,end};
 if(!finite(start)||!finite(end))return {start:NaN,end:NaN};
 const last=syncEnd(),anchor=last?end:start;
 let t;
 if(slice.syncMode==='DateTime')t=finite(slice.syncDay)?slice.syncDay*SYNC_DAY+slice.syncMinute*SYNC_MIN:NaN;
 else {t=Math.floor(anchor/SYNC_DAY)*SYNC_DAY+slice.syncMinute*SYNC_MIN;if(last&&t>anchor)t-=SYNC_DAY;if(!last&&t<anchor)t+=SYNC_DAY}
 if(last)end=t;else start=t;
 return {start,end};
}
function alignedStart(f){return alignedBounds(f).start}
function alignedRows(f){
 if(!syncActive())return f.rows;
 const {start,end}=alignedBounds(f);return f.rows.filter(r=>finite(r.t)&&r.t>=start&&r.t<=end);
}
function sliceRows(f){
 if(slice.mode==='All data'&&!syncActive())return f.rows;
 const rows=alignedRows(f),{start,end}=alignedBounds(f),trialCount=rows.filter(choice).length,trialN=slice.trialN??trialCount,minutes=(slice.timeN??Infinity)*60;
 let n=0;
 return rows.filter(r=>{
   if(choice(r))n++;
   if(modeTrials()&&trialN<trialCount&&(slice.trialEdge==='First'?n>trialN:n<=trialCount-trialN))return false;
   if(!modeTime())return true;
   const elapsed=(slice.timeEdge==='First'?r.t-start:end-r.t)/60000;
   return finite(elapsed)&&elapsed>=0&&elapsed<=minutes;
 });
}
const qcSliceCache=new WeakMap();
function qcSlice(f){
 if(slice.mode==='All data'&&!syncActive())return f;
 const key=JSON.stringify([slice.mode,slice.trialN,slice.trialEdge,slice.timeN,slice.timeEdge,slice.syncMode,slice.syncMinute,slice.syncDay]);
 const cached=qcSliceCache.get(f);if(cached&&cached.key===key&&cached.source===f.rows)return cached.value;
 const rows=sliceRows(f),value={...f,rows,profile:null,secondsOK:f.secondsOK&&rows.every(r=>finite(r.t))};
 qcSliceCache.set(f,{key,source:f.rows,value});return value;
}
function sliceFile(f){
 const rows=sliceRows(f),p=profile(f),{start,end}=alignedBounds(f);
 if(slice.mode==='All data'&&!syncActive())return f;
 let out={...f,rows,profile:null,secondsOK:f.secondsOK&&rows.every(r=>finite(r.t))};
 let first=Math.max(p.first,start),last=Math.min(p.last,end);
 if(modeTime()){if(slice.timeEdge==='First')last=Math.min(last,start+slice.timeN*3600000);else first=Math.max(first,end-slice.timeN*3600000)}
 if(modeTrials()){
  const choices=alignedRows(f).filter(choice);
  if(choices.length>slice.trialN){
   if(slice.trialEdge==='Last')first=Math.max(first,choices[choices.length-slice.trialN].t);
   else last=Math.min(last,choices[slice.trialN].t);
  }
 }
 out.alignedStart=first;out.observedStart=first;out.alignedEnd=last;
 calc(out);return out;
}
function meetsWindow(f,checkLength=false){
 const p=profile(f),{start,end}=alignedBounds(f);
 if(syncActive()&&(!finite(start)||!finite(end)||end<start||p.last<start||p.first>end))return false;
 if(!slice.requireFull&&!checkLength)return true;
 if(syncActive()&&(p.first>start||p.last<end))return false;
 if(slice.mode==='All data')return true;
 const trials=modeTrials()?profile(qcSlice(f)).trials:p.trials,minutes=(end-start)/60000;
 return (!modeTrials()||trials>=slice.trialN)&&(!modeTime()||(finite(minutes)&&minutes>=60*slice.timeN));
}
function analyzed(){return active().filter(f=>meetsWindow(f)).map(sliceFile).filter(f=>profile(f).trials>0||((isFR1(f)||isPR1(f)||view==='Meal analysis'||view==='Circadian')&&f.rows.length>0))}
function emptyAnalysisReasons(fs){
 const counts=new Map(),add=k=>counts.set(k,(counts.get(k)||0)+1);
 for(const f of fs){
  const p=profile(f);
  if(!p.trials){add('No Left/Right choice events in the original recording');continue}
  if(syncActive()){
   const {start,end}=alignedBounds(f);
   if(!finite(start)||!finite(end)||end<start||p.last<start||p.first>end||
      (slice.requireFull&&(p.first>start||p.last<end))||!alignedRows(f).some(choice)){
    add('Circadian synchronization: no usable trials at the selected alignment time');continue;
   }
  }
  if(!meetsWindow(f)||!sliceRows(f).some(choice)){add('Data selection: requested hours/trials window is too short or not covered');continue}
  const rs=failures(f);
  if(rs.length){for(const reason of rs)add('Quality Control: '+reason);continue}
  if(overrides.get(f.name)??keyExcludes(f)){add(overrides.get(f.name)===true?'Manually excluded':'Excluded in metadata key');continue}
  add('No eligible data after filtering');
 }
 return [...counts];
}
function showEmptyAnalysis(){
 const fs=selectedFiles(),reasons=emptyAnalysisReasons(fs);
 $('summary').textContent='0 of '+fs.length+' recordings retained';
 const alignment= reasons.some(([reason])=>reason.startsWith('Circadian synchronization'));
 const selection=alignment||reasons.some(([reason])=>reason.startsWith('Data selection'));
 const qcIssue=reasons.some(([reason])=>reason.startsWith('Quality Control')||reason.includes('excluded')||reason.includes('Excluded'));
 $('body').innerHTML='<h2>No eligible recordings</h2>'+(fs.length?'<p>Here is why recordings are not available in the current analysis:</p><ul>'+reasons.map(([reason,n])=>'<li><strong>'+n+' of '+fs.length+'</strong> — '+esc(reason)+'</li>').join('')+'</ul><p>QC reasons can overlap; alignment and selection are checked first.</p>':'<p>Select a task type on the Upload tab.</p>')+(alignment?'<p>For short behavioral sessions, turn off circadian synchronization to retain trials at their original recording times.</p>':'')+'<div class="actions">'+(alignment?btn('Turn off synchronization','emptyDisableSync'):'')+(selection?btn('Review data selection','emptySelection'):'')+(qcIssue?btn('Review quality control','emptyQC'):'')+(!fs.length?btn('Go to Upload','emptyUpload'):'')+'</div>';
 if($('emptyDisableSync'))bind('emptyDisableSync',()=>{slice.syncManual=true;slice.syncMode='None';savePreferences();render()});
 if($('emptySelection'))bind('emptySelection',()=>{view='Data Selection';render()});
 if($('emptyQC'))bind('emptyQC',()=>{view='Quality Control';render()});
 if($('emptyUpload'))bind('emptyUpload',()=>switchTab(0));
}
function hist(id,full,retained,units,range,max){
 const bins=Math.min(24,Math.max(4,Math.ceil(Math.sqrt(full.length)))),width=units==='Trials'?Math.max(1,Math.ceil(max/bins)):Math.max(.01,max/bins);
 const n=Math.floor(max/width)+1,centers=Array.from({length:n},(_,i)=>(i+.5)*width);
 const counts=values=>{let c=Array(n).fill(0);values.filter(finite).forEach(v=>c[Math.min(n-1,Math.max(0,Math.floor(v/width)))]++);return c};
 const data=[{x:centers,y:counts(full),width:width*.95,type:'bar',name:'Full recording',marker:{color:'#c8d2dc'}},{x:centers,y:counts(retained),width:width*.65,type:'bar',name:'Retained',marker:{color:'#3576af'}}];
 Plotly.react(id,data,{height:190,barmode:'overlay',margin:{l:42,r:10,t:27,b:35},legend:{orientation:'h',x:0,y:1.04,yanchor:'bottom',font:{size:10}},font:{size:10},xaxis:{title:units,range:[0,n*width],showgrid:false},yaxis:{title:'Recordings',rangemode:'tozero',showgrid:false},shapes:range?[{type:'rect',xref:'x',yref:'paper',x0:range[0],x1:range[1],y0:0,y1:1,layer:'below',line:{width:0},fillcolor:'rgba(240,173,56,.28)'}]:[]},{displayModeBar:false,responsive:true});
}
function slicer(){
 const candidates=selectedFiles().filter(f=>!qc.excludeRTC||!rtcIssues(f).length),fs=candidates.filter(f=>!(overrides.get(f.name)??keyExcludes(f))),ps=fs.map(profile),all=candidates.map(profile);
 const nt=maximum(all.map(p=>p.trials),1),hours=maximum(all.map(p=>p.minutes/60),0.01);
 const trialMax=Math.max(300,slice.trialN??300,25*Math.ceil(nt/25)),hourMax=Math.max(36,slice.timeN??36,12*Math.ceil(hours/12));
 const firsts=all.map(p=>p.first).filter(finite);
 function windowControl(key,label,max,step){
  const count=slice[key+'N']??max;
  return '<div><div class="edge-options">'+['First','Last'].map(edge=>'<label><input type="radio" name="'+key+'Edge" value="'+edge+'" '+(slice[key+'Edge']===edge?'checked':'')+'> '+edge+'</label>').join('')+'</div>'+rangeControl(key+'N',label,step,max,count,step)+'</div>';
 }
 $('summary').innerHTML='<span id="sliceCounts"></span><span id="shortCount"></span><label class="slice-include"><input type="checkbox" id="includeShort" '+(!slice.requireFull?'checked':'')+'> Include incomplete files in analysis</label>';
 $('body').innerHTML='<div class="compact-sync"><div class="compact-sync-labels"><label for="syncMinute" style="font-weight:600"><span id="syncDirection">'+(syncEnd()?'Align end at':'Align start at')+'</span> <output id="syncMinuteValue">'+clockLabel(slice.syncMinute)+'</output></label></div><div id="syncSliders"><div><label class="range-control"><input aria-label="Circadian alignment time" type="range" id="syncMinute" min="0" max="1380" step="60" value="'+slice.syncMinute+'"></label><div class="sync-clock-ticks" aria-hidden="true">'+[0,6,12,18,23].map(h=>'<span style="left:'+(100*h/23)+'%">'+clockLabel(h*60)+'</span>').join('')+'</div></div></div><label style="display:inline-flex;align-items:center;gap:6px"><input type="checkbox" id="noSync" '+(!syncActive()?'checked':'')+'> Don’t synchronize by circadian time</label></div><div class="slice-charts slice-controls">'+windowControl('trial','Trials to analyze',trialMax,25)+windowControl('time','Hours to analyze',hourMax,12)+'</div><div class="slice-charts compact-histograms"><div><div id="trialHist"></div></div><div><div id="timeHist"></div></div></div>';
 function refresh(){
  const aligned=syncActive();
  $('syncSliders').style.opacity=aligned?'1':'.45';
  $('noSync').checked=!aligned;
  $('syncMinute').disabled=!aligned||!firsts.length;
  $('syncMinuteValue').textContent=clockLabel(slice.syncMinute);$('syncDirection').textContent=syncEnd()?'Align end at':'Align start at';
  for(const k of ['trial','time']){
    const off=k==='trial'?!modeTrials():!modeTime();
    $(k+'N').disabled=off;
    document.querySelectorAll('[name='+k+'Edge]').forEach(el=>{el.checked=slice[k+'Edge']===el.value;el.disabled=false});
  }
  $('includeShort').disabled=slice.mode==='All data'&&!aligned;
  if(modeTrials()&&slice.trialN===null)slice.trialN=trialMax;if(modeTime()&&slice.timeN===null)slice.timeN=hourMax;
  const eligible=fs.filter(f=>meetsWindow(f));
  const retained=eligible.map(f=>{const o=sliceFile(f),p=profile(o);return {...p,minutes:finite(o.observedStart)&&finite(o.alignedEnd)?(o.alignedEnd-o.observedStart)/60000:p.minutes}});
  hist('trialHist',ps.map(p=>p.trials),retained.map(p=>p.trials),'Trials',modeTrials()?[0,Math.min(slice.trialN??trialMax,nt)]:null,nt);
  hist('timeHist',ps.map(p=>p.minutes/60),retained.map(p=>p.trials?p.minutes/60:0),'Hours',modeTime()?[0,Math.min(slice.timeN??hourMax,hours)]:null,hours);
  const usable=retained.filter(p=>p.trials>0),retainedCount=usable.length;
  const averageTrials=retainedCount?Math.round(usable.reduce((s,p)=>s+p.trials,0)/retainedCount):0;
  const durations=usable.map(p=>p.minutes/60).filter(finite);
  const averageHours=durations.length?mean(durations).toFixed(1):'N/A';
  $('sliceCounts').textContent=retainedCount?'Including an average of '+averageTrials+' trials'+(durations.length?' at '+averageHours+' hours':'')+' per file.':'No recordings retained.';
  const notes=[];if(qc.excludeRTC&&candidates.length<selectedFiles().length)notes.push((selectedFiles().length-candidates.length)+' files excluded for possible RTC issues');const limits=[...(modeTime()?[slice.timeN+' hours']:[]),...(modeTrials()?[slice.trialN+' trials']:[])];
  let shortCount=0,noStart=0;
  for(const f of fs){
   if(meetsWindow(f,true))continue;
   const p=profile(f),{start,end}=alignedBounds(f),valid=finite(start)&&finite(end);
   const minutes=valid?Math.max(0,(Math.min(end,p.last)-Math.max(start,p.first))/60000):NaN;
   const trials=modeTrials()?profile(qcSlice(f)).trials:p.trials;
   const tooShort=(modeTime()&&valid&&minutes<60*slice.timeN)||(modeTrials()&&trials<slice.trialN);
   if(tooShort)shortCount++;
   else noStart++;
  }
  if(limits.length&&shortCount)notes.push(shortCount+' '+(shortCount===1?'file does':'files do')+' not meet '+limits.join(' and ')+' within the selected window');
  if(noStart)notes.push(noStart+' '+(noStart===1?'file does':'files do')+' not cover the selected alignment time');
  $('shortCount').textContent=notes.length?notes.join(' · '):'';
 }
 function updateMode(){slice.mode=slice.trialEdge?(slice.timeEdge?'Both':'Trials'):(slice.timeEdge?'Time':'All data')}
 $('noSync').onchange=e=>{slice.syncManual=true;slice.syncMode=e.target.checked?'None':'ClockTime';if(syncActive()&&slice.trialEdge&&slice.timeEdge)slice.trialEdge=slice.timeEdge;updateMode();refresh()};
 $('syncMinute').oninput=e=>{slice.syncManual=true;slice.syncMinute=+e.target.value;$('syncMinuteValue').textContent=clockLabel(slice.syncMinute)};
 $('syncMinute').onchange=refresh;
 $('includeShort').onchange=e=>{slice.requireFull=!e.target.checked;refresh()};
 for(const k of ['trial','time']){
   $(k+'N').oninput=e=>{slice[k+'N']=+e.target.value;$(k+'NValue').textContent=e.target.value;refresh()};
   document.querySelectorAll('[name='+k+'Edge]').forEach(el=>el.onclick=()=>{slice[k+'Edge']=slice[k+'Edge']===el.value?null:el.value;if(syncActive()&&slice[k+'Edge']){const other=k==='trial'?'time':'trial';if(slice[other+'Edge'])slice[other+'Edge']=slice[k+'Edge']}updateMode();refresh()});
 }
 refresh();
}
function updateSummary(){const el=$('summary');if(view==='Quality Control'){const detail=qcReport(),scoped=selectedFiles(),excluded=scoped.filter(excludedFile).length,passed=scoped.length>0&&excluded===0&&scoped.every(f=>investigationWarnings(f).length===0);el.innerHTML='<h3 style="margin:0">'+excluded+' of '+scoped.length+' recordings excluded'+(passed?' <span class="qc-all-passed">- all files passed QC</span>':'')+'</h3>'+(detail?'<span class="qc-reasons">'+detail+'</span>':'')}else el.textContent=active().length+' of '+selectedFiles().length+' recordings included'}
function updateExcludeLink(){
 if(!$('excludeLink'))return;
 $('excludeLink').textContent='Excluded ('+selectedFiles().filter(excludedFile).length+')';
 document.querySelectorAll('[data-review]').forEach(el=>{const f=files[el.dataset.review],failed=failures(f);el.checked=excludedFile(f);el.disabled=failed.length>0;el.parentElement.title=failed.length?f.name+' · '+failed.join(', '):f.name});
}
function correlationFit(x,y){
 const n=x.length;if(n<3)return null;
 const mx=mean(x),my=mean(y);let xx=0,yy=0,xy=0;
 for(let i=0;i<n;i++){const a=x[i]-mx,b=y[i]-my;xx+=a*a;yy+=b*b;xy+=a*b}
 if(!(xx>0&&yy>0))return null;
 const r=Math.max(-1,Math.min(1,xy/Math.sqrt(xx*yy))),r2=r*r,slope=xy/xx;
 const p=r2>=1?0:jStat.beta.cdf(1-r2,(n-2)/2,.5);
 return {r2,p,slope,intercept:my-slope*mx};
}
function correlationMatrix(fs){
 const ms=picked.filter(m=>allNames().includes(m));
 $('summary').textContent=fs.length+' recordings retained';
 if(ms.length<2){$('body').innerHTML='<p>Select at least two metrics in the sidebar.</p>';return}
 const rows=fs.map(f=>({f,v:summary(f)})),groups=uniqueGroups(fs,gx),hues=uniqueGroups(fs,gh);
 let html='<p>One point per '+(analysisUnit==='Mouse'?'mouse (mean across its retained recordings)':'retained file')+'. Linear fits and two-sided Pearson p-values are pooled across groups; missing values are omitted pairwise. BH-adjusted p-values cover all displayed pairs. Repeated mouse IDs may violate independence.</p><div style="overflow:auto"><div class="correlation-grid" style="grid-template-columns:repeat('+ms.length+', minmax(245px,1fr));min-width:'+(ms.length*245)+'px">';
 for(let i=0;i<ms.length;i++)for(let j=0;j<ms.length;j++)html+=i<j?'<div></div>':i===j?'<div class="correlation-diagonal">'+esc(axisLabel(ms[i]))+'</div>':'<div class="correlation-cell" id="corr_'+i+'_'+j+'"></div>';
 $('body').innerHTML=html+'</div></div>';
 const pairs=[];for(let i=1;i<ms.length;i++)for(let j=0;j<i;j++){const valid=rows.filter(r=>finite(r.v[ms[j]])&&finite(r.v[ms[i]]));pairs.push(correlationFit(valid.map(r=>r.v[ms[j]]),valid.map(r=>r.v[ms[i]]))?.p??NaN)}const corrected=bhAdjust(pairs);let pairIndex=0;
 for(let i=1;i<ms.length;i++)for(let j=0;j<i;j++){
 const a=ms[j],b=ms[i],valid=rows.filter(r=>finite(r.v[a])&&finite(r.v[b])),x=valid.map(r=>r.v[a]),y=valid.map(r=>r.v[b]),fit=correlationFit(x,y),id='corr_'+i+'_'+j;
 const traces=[];
 for(const g of groups)for(const [k,h] of hues.entries()){
 const v=valid.filter(r=>group(r.f,gx)===g&&group(r.f,gh)===h);if(!v.length)continue;
 traces.push({type:'scatter',mode:'markers',x:v.map(r=>r.v[a]),y:v.map(r=>r.v[b]),text:v.map(r=>esc(r.f.name)),name:g+(gh?' | '+h:''),marker:{color:color(g),symbol:['circle','x','diamond','square'][k%4],size:7,opacity:.5},showlegend:false});}
 if(fit){const lo=Math.min(...x),hi=Math.max(...x);traces.push({type:'scatter',mode:'lines',x:[lo,hi],y:[lo,hi].map(v=>fit.intercept+fit.slope*v),line:{color:'#454545',width:1.5},hoverinfo:'skip',showlegend:false})}
 const pBH=corrected[pairIndex++];const label=fit?'R² = '+fit.r2.toFixed(3)+' · p '+(fit.p<.001?'< 0.001':'= '+fit.p.toFixed(3))+' · BH '+(pBH<.001?'< 0.001':'= '+pBH.toFixed(3))+' · n = '+valid.length:'Fit unavailable · n = '+valid.length;
 const ax=m=>({title:{text:axisLabel(m),font:{size:11}},showgrid:false,zeroline:false,showline:true,automargin:true,autorange:true});
 Plotly.newPlot(id,traces,{height:245,margin:{l:48,r:12,t:30,b:45},font:{size:10,color:'#233448'},xaxis:ax(a),yaxis:ax(b),title:{text:label,font:{size:11}},showlegend:false,paper_bgcolor:'#fff',plot_bgcolor:'#fff'},{responsive:true,displaylogo:false});
 }
}



function computePCA(matrix){
 const n=matrix.length,p=matrix[0].length;
 const centers=Array.from({length:p},(_,j)=>mean(matrix.map(r=>r[j])));
 const scales=centers.map((c,j)=>Math.sqrt(matrix.reduce((a,r)=>a+(r[j]-c)**2,0)/(n-1)));
 if(scales.some(v=>!finite(v)||v<=0))throw Error('PCA requires nonconstant metrics.');
 const z=matrix.map(r=>r.map((v,j)=>(v-centers[j])/scales[j]));
 const wide=n<p,svd=numeric.svd(wide?numeric.transpose(z):z),vectors=wide?svd.U:svd.V;
 const order=svd.S.map((v,i)=>i).sort((a,b)=>svd.S[b]-svd.S[a]);
 const total=svd.S.reduce((sum,v)=>sum+v*v,0);
 if(!(total>0)||svd.S[order[1]]<=svd.S[order[0]]*1e-10)throw Error('The selected data have fewer than two independent components.');
 const components=order.slice(0,2).map(k=>{
  const weights=vectors.map(row=>row[k]);
  const anchor=weights.reduce((best,v,i)=>Math.abs(v)>Math.abs(weights[best])?i:best,0);
  const sign=weights[anchor]<0?-1:1;
  return {weights:weights.map(v=>v*sign),variance:100*svd.S[k]**2/total};
 });
 const scores=z.map(row=>components.map(c=>numeric.dot(row,c.weights)));
 return {components,scores};
}
function pcaView(fs){
 const requested=uniq(picked.filter(m=>allNames().includes(m))),byMouse=new Map(),conflicts=[];
 for(const f of fs){
  const explicit=String(f.meta.Mouse_ID||f.meta.id||'').trim();
  const id=explicit||f.name,key=explicit?'id:'+explicit.toLowerCase():'file:'+f.name;
  if(!byMouse.has(key))byMouse.set(key,{id,files:[],groups:new Set(),hues:new Set(),values:[]});
  const o=byMouse.get(key);o.files.push(f);o.groups.add(group(f,gx));o.hues.add(group(f,gh));o.values.push(summary(f));
 }
 const mice=[...byMouse.values()].filter(o=>{if(o.groups.size>1||o.hues.size>1){conflicts.push(o.id);return false}return true}).map(o=>({...o,g:[...o.groups][0],h:[...o.hues][0],v:Object.fromEntries(requested.map(m=>[m,mean(o.values.map(v=>v[m]).filter(finite))]))}));
 const omitted=requested.filter(m=>{const v=mice.map(o=>o.v[m]).filter(finite);return v.length<2||v.every(x=>x===v[0])});
 let ms=requested.filter(m=>!omitted.includes(m)),valid=[];
 // Remove constants introduced by complete-case filtering, then recompute eligibility.
 while(ms.length>=2){
  valid=mice.filter(o=>ms.every(m=>finite(o.v[m])));
  if(valid.length<3)break;
  const constant=ms.filter(m=>valid.every(o=>o.v[m]===valid[0].v[m]));
  if(!constant.length)break;
  omitted.push(...constant);ms=ms.filter(m=>!constant.includes(m));
 }
 const notes=[];
 if(omitted.length)notes.push('Omitted unavailable or constant metrics: '+omitted.map(axisLabel).join(', '));
 if(conflicts.length)notes.push('Omitted mice with conflicting group labels: '+conflicts.join(', '));
 if(mice.length>valid.length&&ms.length>=2)notes.push((mice.length-valid.length)+' mice omitted for missing selected metrics');
 const repeat=mice.filter(o=>o.files.length>1).length,unidentified=fs.filter(f=>!String(f.meta.Mouse_ID||f.meta.id||'').trim()).length;
 $('summary').textContent='PCA · '+valid.length+' of '+byMouse.size+' mice · '+ms.length+' metrics';
 $('metricsCSV').style.display='none';
 const noteHtml=notes.length?'<p class="pca-warning">'+esc(notes.join(' · '))+'</p>':'';
 if(ms.length<2||valid.length<3){$('body').innerHTML='<p>PCA requires at least 3 mice with complete data and 2 nonconstant selected metrics.</p>'+noteHtml;return}
 let result;
 try{result=computePCA(valid.map(o=>ms.map(m=>o.v[m])))}catch(e){$('body').innerHTML='<p>'+esc(e.message)+'</p>'+noteHtml;return}
 $('body').innerHTML='<p class="pca-method">Z-scored metrics; complete-case PCA. '+(repeat?repeat+' repeated mouse IDs averaged across retained recordings. ':'')+(unidentified?unidentified+' recordings lack a mouse ID and are treated as separate mice. ':'')+'Loadings ranked by combined PC1/PC2 squared coefficient.</p>'+noteHtml+'<div class="pca-grid"><div>'+plotDiv('pcaScores')+'</div><div>'+plotDiv('pcaLoadings')+'</div></div><div class="actions"><button id="pcaScoresCSV">Download PCA scores CSV</button><button id="pcaLoadingsCSV">Download PCA loadings CSV</button></div>';
 const {components,scores}=result,labels=components.map((c,i)=>'PC'+(i+1)+' ('+c.variance.toFixed(1)+'%)'),groups=uniq(valid.map(o=>o.g)),hues=uniq(valid.map(o=>o.h)),traces=[];
 for(const g of groups)for(const h of hues){
  const ids=valid.map((o,i)=>o.g===g&&o.h===h?i:-1).filter(i=>i>=0);if(!ids.length)continue;
  traces.push({type:'scatter',mode:'markers',name:esc(g+(gh?' · '+h:'')),x:ids.map(i=>scores[i][0]),y:ids.map(i=>scores[i][1]),text:ids.map(i=>esc(valid[i].id)),marker:{color:color(g),symbol:['circle','x','diamond','square','triangle-up','cross'][hues.indexOf(h)%6],size:9,opacity:.75},hovertemplate:'%{text}<br>PC1: %{x:.3f}<br>PC2: %{y:.3f}<extra>%{fullData.name}</extra>'});
 }
 plot('pcaScores',traces,labels[0],labels[1],{height:400,margin:{l:65,r:15,t:38,b:55},legend:{orientation:'h',x:0,y:1.08,yanchor:'bottom'},xaxis:{title:labels[0],showgrid:false,zeroline:true,automargin:true},yaxis:{title:labels[1],showgrid:false,zeroline:true,automargin:true}});
 const loadings=ms.map((m,j)=>({Metric:m,PC1:components[0].weights[j],PC2:components[1].weights[j]})).sort((a,b)=>(b.PC1**2+b.PC2**2)-(a.PC1**2+a.PC2**2)),top=loadings.slice(0,8).reverse();
 plot('pcaLoadings',[{type:'bar',orientation:'h',name:'PC1',x:top.map(o=>o.PC1),y:top.map(o=>axisLabel(o.Metric)),marker:{color:'#80b9ed'}},{type:'bar',orientation:'h',name:'PC2',x:top.map(o=>o.PC2),y:top.map(o=>axisLabel(o.Metric)),marker:{color:'#3268b5'}}],'Loading coefficient','',{height:400,barmode:'group',margin:{l:115,r:15,t:38,b:55},legend:{orientation:'h',x:0,y:1.08,yanchor:'bottom'},xaxis:{title:'Loading coefficient',range:[-1,1],zeroline:true,showgrid:false},yaxis:{automargin:true,showgrid:false}});
 bind('pcaScoresCSV',()=>save('FEDViz_PCA_scores',valid.map((o,i)=>({Mouse_ID:o.id,Group:o.g,Secondary_group:o.h,Recordings:o.files.length,PC1:scores[i][0],PC2:scores[i][1]}))));
 bind('pcaLoadingsCSV',()=>save('FEDViz_PCA_loadings',loadings.map(o=>({...o,PC1_explained_pct:components[0].variance,PC2_explained_pct:components[1].variance}))));
}

let circLightsOff=18;

const circCountMetrics=new Set(['Total_pokes','Total_pellets','Active_Pokes','Inactive_Pokes','LeftinTimeOut','Left Poke with Pellet','Right_Poke','Left_Poke','Numberofblocks','Meal_count','Meal_pellets_within','Meal_pellets_outside']);
const circBehaviorMetrics=new Set(['Accuracy','PeakAccuracy','Win-stay','Lose-shift','PokesPerPellet','RetrievalTime','PokeTime']);
const circPRMetrics=new Set(['MedianBreakPoint','MaxBreakPoint','Numberofblocks','Demand_Q0_raw','Demand_alpha_raw','Demand_beta_raw','Demand_alpha_FR','Demand_beta_FR']);
function circMetricSupported(m){return circCountMetrics.has(m)||circBehaviorMetrics.has(m)||mealKeys.includes(m)}
function circMetricLabel(m,phase=false){return axisLabel(m)+(circCountMetrics.has(m)?phase?' / 12 h':' / hour':'')}
function circProfile(f,metrics){
 const H=3600000,rows=f.rows.filter(r=>finite(r.t));
 if(!rows.length)return null;
 let first=Infinity,last=-Infinity;
 for(const r of rows){first=Math.min(first,r.t);last=Math.max(last,r.t)}
 if(finite(f.observedStart))first=f.observedStart;if(finite(f.alignedEnd))last=f.alignedEnd;
 if(last<=first||last-first>366*24*H)return null;
 const gaps=[];if(excludeCircadianGaps){for(let i=1;i<rows.length;i++){const a=rows[i-1].t,b=rows[i].t;if(b-a>8*H)gaps.push([a,b])}}
 const bins=new Map();
 for(let h=Math.floor(first/H);h<=Math.floor(last/H);h++){
  const lo=Math.max(first,h*H),hi=Math.min(last,(h+1)*H);let exposure=(hi-lo)/H;for(const [a,b] of gaps)exposure-=Math.max(0,Math.min(hi,b)-Math.max(lo,a))/H;
  if(exposure>0)bins.set(h,{rows:[],exposure});
 }
 for(const r of rows){const h=Math.floor(r.t/H),b=bins.get(h)||(r.t===last?bins.get(h-1):null);if(b)b.rows.push(r)}
 const clock=Array.from({length:24},()=>({exposure:0,sums:{},weights:{}}));
 const mealHours=new Map(),behaviorHours=new Map();
 const needBehavior=metrics.some(m=>['PeakAccuracy','Win-stay','Lose-shift'].includes(m)),needPR=metrics.some(m=>circPRMetrics.has(m)),needMeal=metrics.some(m=>mealKeys.includes(m));
 const hour=t=>{const h=Math.floor(t/H);return bins.has(h)?h:t===last&&bins.has(h-1)?h-1:h};
 if(needMeal&&secondsOK(f)){
  const d=mealData(f),get=t=>{const h=hour(t);if(!mealHours.has(h))mealHours.set(h,{inside:0,outside:0,sizes:[],durations:[],ipi:[]});return mealHours.get(h)};
  for(const run of d.runs){const inside=run.length>=mealMinimum;for(const t of run)get(t)[inside?'inside':'outside']++;if(inside){const b=get(run[0]);b.sizes.push(run.length);b.durations.push((run.at(-1)-run[0])/1000)}}
  for(const o of d.intervals)get(o.t).ipi.push(o.dt);
 }
 if(needBehavior){
  const get=t=>{const h=hour(t);if(!behaviorHours.has(h))behaviorHours.set(h,{wins:0,stays:0,loss:0,shifts:0,peak:[]});return behaviorHours.get(h)};
  const a=trials(f.rows);
  for(let i=0;i<a.length-1;i++){const x=a[i],y=a[i+1],dt=y.t-x.t;if(x.concat!==y.concat||!(dt>=0&&dt<=120000))continue;const b=get(y.t);if(x.reward){b.wins++;b.stays+=x.e===y.e}else{b.loss++;b.shifts+=x.e!==y.e}}
  for(let j=11;j<=a.length-11;j++){if(!a[j]||!['Left','Right'].includes(a[j].rich)||!['Left','Right'].includes(a[j-1].rich)||a[j].rich===a[j-1].rich)continue;const w=a.slice(j-11,j+11);if(w.every((r,i)=>r.concat===a[j].concat&&r.rich===(i<11?a[j-1].rich:a[j].rich)))get(a[j].t).peak.push(mean(w.slice(0,10).map(r=>+(r.e===r.rich))))}
 }
 for(const [h,b] of bins){
  const a=b.rows,p=a.filter(choice),target=p.filter(r=>r.rich==='Left'||r.rich==='Right'),correct=target.filter(r=>r.e===r.rich).length;
  const count=e=>a.reduce((n,r)=>n+(r.e===e),0),pellets=count('Pellet'),v={Total_pokes:p.length,Total_pellets:pellets,Active_Pokes:target.length?correct:NaN,Inactive_Pokes:target.length?target.length-correct:NaN,Accuracy:target.length?correct/target.length:NaN,PokesPerPellet:pellets?p.length/pellets:NaN,...timingMetrics(a),LeftinTimeOut:count('LeftinTimeOut'),'Left Poke with Pellet':count('LeftWithPellet'),Right_Poke:count('Right'),Left_Poke:count('Left')};
  const z=behaviorHours.get(h);if(needBehavior&&z)Object.assign(v,{'Win-stay':z.wins?z.stays/z.wins:NaN,'Lose-shift':z.loss?z.shifts/z.loss:NaN,PeakAccuracy:mean(z.peak)});
  if(needPR&&isPR1(f))Object.assign(v,prMetrics(a));
  const meal=needMeal&&secondsOK(f)?(mealHours.get(h)||{inside:0,outside:0,sizes:[],durations:[],ipi:[]}):null;
  if(meal){const z=meal,n=z.inside+z.outside;Object.assign(v,{Meal_count:z.sizes.length,Meal_mean_size:mean(z.sizes),Meal_mean_duration_s:mean(z.durations),Meal_pellets_within:z.inside,Meal_pellets_outside:z.outside,Meal_pct_within:n?100*z.inside/n:NaN,Meal_pct_outside:n?100*z.outside/n:NaN,Meal_mean_IPI_s:mean(z.ipi),Meal_median_IPI_s:median(z.ipi)})}
  const out=clock[((h%24)+24)%24];out.exposure+=b.exposure;
  for(const m of metrics){
   if(m==='PokesPerPellet'){out.sums[m]=(out.sums[m]||0)+p.length;out.weights[m]=(out.weights[m]||0)+pellets;continue}
   if(!finite(v[m]))continue;
   const countMetric=circCountMetrics.has(m),den={Accuracy:target.length,'Win-stay':z?.wins,'Lose-shift':z?.loss,PeakAccuracy:z?.peak.length,Meal_pct_within:meal?meal.inside+meal.outside:0,Meal_pct_outside:meal?meal.inside+meal.outside:0,Meal_mean_size:meal?.sizes.length,Meal_mean_duration_s:meal?.durations.length,Meal_mean_IPI_s:meal?.ipi.length};
   const weight=countMetric?b.exposure:(den[m]??1);if(!(weight>0))continue;
   out.sums[m]=(out.sums[m]||0)+v[m]*(countMetric?1:weight);out.weights[m]=(out.weights[m]||0)+weight;
  }
 }
 return clock;
}
function circValue(b,m){return b&&b.weights[m]>0?b.sums[m]/b.weights[m]:NaN}
function circadian(fs){
 $('metricsCSV').style.display='none';
 const metrics=picked.filter(circMetricSupported);
 $('body').innerHTML='<div class="circadian-row"><div class="circ-slider"><label for="circOff">Lights off (ZT12): <output id="circOffValue">'+String(circLightsOff).padStart(2,'0')+':00</output></label><input id="circOff" type="range" min="6" max="30" step="1" value="'+(circLightsOff<6?circLightsOff+24:circLightsOff)+'"><div class="circ-ticks"><span>06:00</span><span>10:00</span><span>14:00</span><span>18:00</span><span>22:00</span><span>02:00</span><span>06:00</span></div></div></div>'+metrics.map((m,i)=>'<div class="circadian-row">'+plotDiv('circMetric'+i)+plotDiv('circMetric'+i+'Phase')+'</div>').join('')+(metrics.length?'':'<p>Select time-resolved metrics in Metrics to plot.</p>');
 const gapControl=document.createElement('label');gapControl.innerHTML='<input type="checkbox" id="excludeCircGaps" '+(excludeCircadianGaps?'checked':'')+'> Omit suspected recording gaps (>8 h) from exposure';$('body').prepend(gapControl);$('excludeCircGaps').onchange=e=>{excludeCircadianGaps=e.target.checked;savePreferences();circadian(fs)};
 const profiles=fs.map(f=>({f,clock:circProfile(f,metrics)})).filter(o=>o.clock),hours=Array.from({length:25},(_,i)=>i+6);
 let pending=0;
 $('circOff').oninput=()=>{circLightsOff=+$('circOff').value%24;$('circOffValue').textContent=String(circLightsOff).padStart(2,'0')+':00';if(!pending)pending=requestAnimationFrame(()=>{pending=0;if($('circOff'))drawCircadian()})};
 function drawCircadian(){
  const full=profiles.filter(({clock})=>clock.reduce((sum,b)=>sum+b.exposure,0)>=24-1e-9).length,short=profiles.length-full,invalid=fs.length-profiles.length;
  $('summary').innerHTML=(short?'<span class="circadian-duration-warning">Warning: '+short+' of '+fs.length+' files contain less than 24 hours of data.</span>':full+' of '+fs.length+' files contain at least 24 hours of data.')+(invalid?' <span class="circadian-duration-warning">'+invalid+' files omitted from circadian analysis: unusable timestamps or span exceeds 366 days.</span>':'');
  $('circCSV').onclick=()=>save('FED3_Circadian_hourly',profiles.flatMap(({f,clock})=>Array.from({length:24},(_,zt)=>{const h=(zt+circLightsOff+12)%24,b=clock[h];return {filename:f.name,...f.meta,ZT:zt,Clock_hour:h,Observed_hours:b.exposure,...Object.fromEntries(metrics.map(m=>[m==='Total_pokes'?'Pokes_per_hour':m==='Total_pellets'?'Pellets_per_hour':m+(circCountMetrics.has(m)?'_per_hour':''),circValue(b,m)]))}})));
  $('circCSV').disabled=!profiles.length||!metrics.length;
  metrics.forEach((metric,i)=>{
   const id='circMetric'+i,label=circMetricLabel(metric),traces=[];
   for(const g of uniqueGroups(profiles.map(o=>o.f),gx))for(const hue of uniqueGroups(profiles.filter(o=>group(o.f,gx)===g).map(o=>o.f),gh)){
    const ps=profiles.filter(o=>group(o.f,gx)===g&&group(o.f,gh)===hue),c=color(g),name=gh?g+' | '+hue:g;
    const stats=hours.map(h=>{const v=ps.map(o=>circValue(o.clock[h%24],metric)).filter(finite),m=mean(v),n=v.length,ci=n>1?jStat.studentt.inv(.975,n-1)*Math.sqrt(v.reduce((s,x)=>s+(x-m)**2,0)/(n-1)/n):NaN;return {m,n,ci}});
    const rgba='rgba('+[1,3,5].map(i=>parseInt(c.slice(i,i+2),16)).join(',')+',0.15)',dash=gh?['solid','dash','dot','dashdot'][uniqueGroups(profiles.map(o=>o.f),gh).indexOf(hue)%4]:'solid';
    traces.push({x:hours,y:stats.map(v=>finite(v.ci)?v.m-v.ci:null),mode:'lines',line:{width:0},showlegend:false,hoverinfo:'skip',legendgroup:name},{x:hours,y:stats.map(v=>finite(v.ci)?v.m+v.ci:null),mode:'lines',line:{width:0},fill:'tonexty',fillcolor:rgba,showlegend:false,hoverinfo:'skip',legendgroup:name},{x:hours,y:stats.map(v=>finite(v.m)?v.m:null),customdata:stats.map(v=>v.n),mode:'lines',name,legendgroup:name,line:{color:c,width:2,dash},text:hours.map(h=>String(h%24).padStart(2,'0')+':00'),hovertemplate:'Clock hour %{text}: %{y:.2f}<br>n=%{customdata}<extra>%{fullData.name}</extra>'});
   }
   circPhasePlot(id+'Phase',profiles,metric,circMetricLabel(metric,true));
   plot(id,traces,'Clock time (hours)',label,{legend:{orientation:'h',x:.5,xanchor:'center',y:1.04,yanchor:'bottom'},margin:{l:75,r:30,t:65,b:60},xaxis:{title:'Clock time (hours)',range:[6,30],tickmode:'array',tickvals:[6,10,14,18,22,26,30],ticktext:['06:00','10:00','14:00','18:00','22:00','02:00','06:00'],showgrid:false,showline:true,zeroline:false},yaxis:{title:label,rangemode:'tozero',showgrid:false,showline:true,zeroline:false},shapes:[circLightsOff-24,circLightsOff,circLightsOff+24].map(h=>[Math.max(6,h),Math.min(30,h+12)]).filter(([a,b])=>b>a).map(([x0,x1])=>({type:'rect',xref:'x',yref:'paper',x0,x1,y0:0,y1:1,fillcolor:'#999999',opacity:.15,line:{width:0},layer:'below'}))});
  });
 }
 drawCircadian();
}
function circPhasePlot(id,profiles,metric,label){
 const groups=uniqueGroups(profiles.map(o=>o.f),gx),hues=uniqueGroups(profiles.map(o=>o.f),gh),data=[],ticks=[],labels=[];
 const phase=(o,p)=>{let sum=0,weight=0;for(let i=0;i<12;i++){const b=o.clock[(circLightsOff+12+p*12+i)%24];sum+=b.sums[metric]||0;weight+=b.weights[metric]||0}return weight>0?sum/weight*(circCountMetrics.has(metric)?12:1):NaN};
 for(let gi=0;gi<groups.length;gi++)for(let p=0;p<2;p++){const g=groups[gi],x=gi*3+p,ps=profiles.filter(o=>group(o.f,gx)===g);ticks.push(x);const vals=ps.map(o=>phase(o,p)).filter(finite);labels.push((p?'Night':'Day')+'<br><span style="font-size:10px">n='+vals.length+'</span>');data.push({type:'bar',x:[x],y:[mean(vals)],marker:{color:color(g)},opacity:.45,showlegend:false,hovertemplate:(p?'Night':'Day')+' '+esc(g)+': %{y:.2f}<extra></extra>'});}
 for(let gi=0;gi<groups.length;gi++){const ps=profiles.filter(o=>group(o.f,gx)===groups[gi]);for(let j=0;j<ps.length;j++){const o=ps[j],a=phase(o,0),b=phase(o,1),dx=((j*.61803399)%1-.5)*.25;if(!finite(a)&&!finite(b))continue;const symbol=['circle','x','diamond','square'][Math.max(0,hues.indexOf(group(o.f,gh)))%4];data.push({type:'scatter',mode:'lines+markers',x:[gi*3+dx,gi*3+1+dx],y:[finite(a)?a:null,finite(b)?b:null],name:esc(o.f.name),showlegend:false,line:{color:color(groups[gi]),width:0.5},marker:{color:color(groups[gi]),size:8,opacity:.5,symbol,line:{color:'#233448',width:1}},opacity:.65});}}
 plot(id,data,'',label,{height:370,margin:{l:60,r:12,t:45,b:85},xaxis:{tickmode:'array',tickvals:ticks,ticktext:labels,showgrid:false,zeroline:false},yaxis:{title:label,rangemode:'tozero',showgrid:false,showline:true,zeroline:false},annotations:groups.map((g,i)=>({x:i*3+.5,y:1.05,xref:'x',yref:'paper',text:esc(g),showarrow:false})),bargap:.35});
}

let mealGap=60,mealMinimum=2,mealBin=10,mealMax=1000;
const mealKeys=['Meal_count','Meal_mean_size','Meal_mean_duration_s','Meal_pellets_within','Meal_pellets_outside','Meal_pct_within','Meal_pct_outside','Meal_mean_IPI_s','Meal_median_IPI_s'];
function secondsOK(f){return f.secondsOK===true}
function mealData(f){
 const metrics=Object.fromEntries(mealKeys.map(k=>[k,NaN]));
 if(!secondsOK(f))return {metrics,ipi:[],eligible:false};
 const rows=f.rows;const takenSegments=new Set(rows.filter(r=>r.e==='PelletTaken').map(r=>r.concat));
 let runs=[],run=[],ipi=[],intervals=[],prev=null,prevSegment=null,prevPelletCounter=NaN;
 const finish=()=>{if(run.length)runs.push(run);run=[]};
 for(const r of rows){if(r.e==='Startup'){finish();prev=null;prevPelletCounter=NaN}if(r.e!==(takenSegments.has(r.concat)?'PelletTaken':'Pellet'))continue;if(!finite(r.t)){finish();prev=null;continue}const dt=prev===null?NaN:(r.t-prev)/1000;const same=prevSegment===r.concat;
 if(!finite(dt)||dt<0||!same){finish()}else{if(dt===0&&!(finite(r.pc)&&finite(prevPelletCounter)&&r.pc>prevPelletCounter))continue;if(dt>0){ipi.push(dt);intervals.push({t:r.t,dt})}if(dt>=mealGap)finish()}
 run.push(r.t);prev=r.t;prevSegment=r.concat;prevPelletCounter=r.pc;}
 finish();const meals=runs.filter(r=>r.length>=mealMinimum),n=runs.reduce((s,r)=>s+r.length,0),inside=meals.reduce((s,r)=>s+r.length,0);
 Object.assign(metrics,{Meal_count:meals.length,Meal_mean_size:mean(meals.map(r=>r.length)),Meal_mean_duration_s:mean(meals.map(r=>(r.at(-1)-r[0])/1000)),Meal_pellets_within:inside,Meal_pellets_outside:n-inside,Meal_pct_within:n?100*inside/n:NaN,Meal_pct_outside:n?100*(n-inside)/n:NaN,Meal_mean_IPI_s:mean(ipi),Meal_median_IPI_s:median(ipi)});
 return {metrics,ipi,eligible:true,runs,meals,intervals};
}
const mealCache=new WeakMap();
function mealMetrics(f){let c=mealCache.get(f),key=mealGap+'|'+mealMinimum;if(!c||c.key!==key){c={key,data:mealData(f)};mealCache.set(f,c)}return c.data.metrics}
function mealAnalysis(fs){
 const good=fs.filter(secondsOK),bad=fs.filter(f=>!secondsOK(f)),excluded=bad;
 $('summary').innerHTML=bad.length?'<div class="meal-warning-block"><span class="meal-warning">Warning: '+bad.length+' of '+fs.length+' files lack seconds resolution<br>and cannot be used for meal analysis.</span><span class="meal-warning-help" tabindex="0" title="FED3 timestamp data should contain MM:DD:YYYY hh:mm:ss. These files are missing the seconds information. They were likely opened and resaved in Excel. If possible, please replace them with the raw FED3 files to fix this issue." aria-label="FED3 timestamp data should contain MM:DD:YYYY hh:mm:ss. These files are missing the seconds information. They were likely opened and resaved in Excel. If possible, please replace them with the raw FED3 files to fix this issue.">?</span>'+(bad.length?'<details><summary>Files excluded from meal analysis: '+bad.length+'</summary><p>'+bad.map(f=>esc(f.name)).join('<br>')+'</p></details>':'')+'</div>':good.length+' eligible recordings';
 $('metricsCSV').disabled=!good.length;
 $('body').innerHTML='<div class="grid2 meal-controls">'+rangeControl('mealGap','Maximum within-meal interval (minutes; exclusive)',0.5,10,mealGap/60,0.5)+rangeControl('mealMinimum','Minimum pellets per meal',1,10,mealMinimum,1)+'</div><div class="circadian-row meal-plots">'+plotDiv('mealIPI')+plotDiv('mealOutside')+'</div>';
 for(const [id,set] of [['mealGap',v=>mealGap=Math.round(v*60)],['mealMinimum',v=>mealMinimum=Math.round(v)]]){
  $(id).oninput=e=>{$(id+'Value').textContent=e.target.value};
  $(id).onchange=e=>{const v=Number(e.target.value);if(finite(v)&&v>0)set(v);mealAnalysis(fs)};
 }
 const perDecade=Math.min(50,Math.max(1,mealBin)),upper=Math.max(1/60+.000001,mealMax),low=0.1,logLow=Math.log10(low),logHigh=Math.log10(upper),n=Math.max(1,Math.ceil((logHigh-logLow)*perDecade)),edges=Array.from({length:n+1},(_,i)=>10**(logLow+(logHigh-logLow)*i/n)),x=edges.slice(0,-1).map((a,i)=>(a+edges[i+1])/2),width=edges.slice(0,-1).map((a,i)=>edges[i+1]-a);let traces=[];
 for(const g of uniqueGroups(good,gx))for(const h of uniqueGroups(good.filter(f=>group(f,gx)===g),gh)){
 const vs=good.filter(f=>group(f,gx)===g&&group(f,gh)===h).map(f=>mealData(f).ipi.filter(dt=>dt>0)).filter(a=>a.length);if(!vs.length)continue;
 const hist=vs.map(a=>{let b=Array(n).fill(0);for(const dt of a){let m=dt/60;if(m<low||m>upper)continue;let i=Math.min(n-1,Math.max(0,Math.floor((Math.log10(m)-logLow)/(logHigh-logLow)*n)));b[i]++}return b.map(v=>100*v/a.length)});
 const name=gh?g+' | '+h:g,groupIndex=gh?uniqueGroups(good,gh).indexOf(h)%4:0;
 traces.push({type:'bar',x,width,y:x.map((_,i)=>mean(hist.map(b=>b[i]))),name,legendgroup:name,marker:{color:color(g),pattern:{shape:['','/','x','.'][groupIndex]}},opacity:.45});
 // Gaussian KDE in log10(minutes), equally weighted by recording, scaled to percent per histogram bin.
 const weights=new Map(),bw=.12,binWidth=(logHigh-logLow)/n;
 for(const a of vs){const w=1/(vs.length*a.length);for(const dt of a)weights.set(dt,(weights.get(dt)||0)+w);}
 const kdeLog=Array.from({length:241},(_,i)=>logLow+(logHigh-logLow)*i/240),kdeY=Array(kdeLog.length).fill(0),scale=100*binWidth/(bw*Math.sqrt(2*Math.PI));
 for(const [dt,w] of weights){const z=Math.log10(dt/60);for(let i=0;i<kdeLog.length;i++){const u=(kdeLog[i]-z)/bw;if(Math.abs(u)<=5)kdeY[i]+=w*Math.exp(-.5*u*u)*scale;}}
 traces.push({type:'scatter',mode:'lines',x:kdeLog.map(z=>10**z),y:kdeY,name:name+' KDE',legendgroup:name,showlegend:false,line:{color:color(g),width:2.5,dash:['solid','dash','dot','dashdot'][groupIndex]},hovertemplate:'%{x:.3g} min<br>KDE: %{y:.2f}%<extra>'+esc(name)+'</extra>'});}
 plot('mealIPI',traces,'Interpellet interval (minutes)','Intervals (%)',{height:250,margin:{l:55,r:18,t:52,b:48},legend:{orientation:'h',x:.5,xanchor:'center',y:1.05,yanchor:'bottom'},barmode:'overlay',bargap:0,xaxis:{type:'log',range:[logLow,logHigh],title:'Interpellet interval (minutes)',showgrid:false,showline:true,dtick:1},yaxis:{title:'Intervals (%)',showgrid:false,showline:true,rangemode:'tozero'},annotations:[{xref:'x',yref:'paper',x:Math.log10(mealGap/60),y:0.98,xanchor:'right',yanchor:'top',xshift:-10,text:'Meals',showarrow:false,font:{size:12,color:'#233448'}},{xref:'x',yref:'paper',x:Math.log10(mealGap/60),y:0.98,xanchor:'left',yanchor:'top',xshift:10,text:'Grazing',showarrow:false,font:{size:12,color:'#233448'}}],shapes:[{type:'line',xref:'x',yref:'paper',x0:mealGap/60,x1:mealGap/60,y0:0,y1:1,line:{color:'#d62728',dash:'dash',width:2}}]});
 plotMetric('mealOutside','Meal_pct_outside',good,{height:250,margin:{l:55,r:12,t:65,b:42}});
}

function fr1PelletChart(fs){
 const H=3600000, data=[];const durations=fs.map(f=>finite(f.alignedEnd)&&finite(f.alignedStart)?(f.alignedEnd-f.alignedStart)/H:profile(f).minutes/60).filter(v=>finite(v)&&v>=0),common=durations.length?Math.min(...durations):0;
 for(const g of uniqueGroups(fs,gx)){
  const sessions=fs.filter(f=>group(f,gx)===g).map(f=>{
   const rows=f.rows.filter(r=>finite(r.t));if(!rows.length)return null;
   const start=finite(f.alignedStart)?f.alignedStart:rows.reduce((m,r)=>Math.min(m,r.t),Infinity),end=finite(f.alignedEnd)&&!modeTrials()?f.alignedEnd:rows.reduce((m,r)=>Math.max(m,r.t),-Infinity);
   return {duration:(end-start)/H,observedFrom:finite(f.observedStart)?Math.max(0,(f.observedStart-start)/H):0,pellets:rows.filter(r=>r.e==='Pellet').map(r=>(r.t-start)/H).sort((a,b)=>a-b),i:0};
  }).filter(Boolean);
  if(!sessions.length)continue;
  const max=fr1CommonDuration?common:sessions.reduce((m,r)=>Math.max(m,r.duration),0),step=Math.max(1/60,Math.ceil(max*60/600)/60),x=Array.from({length:Math.floor(max/step)+1},(_,i)=>i*step);
  if(x[x.length-1]<max)x.push(max);
  const y=[],ns=[],lo=[],hi=[];
  for(const h of x){const counts=[];for(const r of sessions){while(r.i<r.pellets.length&&r.pellets[r.i]<=h)r.i++;if(h>=r.observedFrom-1e-10&&h<=r.duration+1e-10)counts.push(r.i)}const n=counts.length,m=n?mean(counts):null,ci=n>1?jStat.studentt.inv(.975,n-1)*Math.sqrt(counts.reduce((sum,v)=>sum+(v-m)**2,0)/(n-1)/n):NaN;y.push(m);ns.push(n);lo.push(finite(ci)?Math.max(0,m-ci):null);hi.push(finite(ci)?m+ci:null)}
  const c=color(g),rgba='rgba('+[1,3,5].map(i=>parseInt(c.slice(i,i+2),16)).join(',')+',0.18)';
  data.push({x,y:lo,type:'scatter',mode:'lines',line:{width:0},showlegend:false,hoverinfo:'skip',legendgroup:g},{x,y:hi,type:'scatter',mode:'lines',line:{width:0},fill:'tonexty',fillcolor:rgba,showlegend:false,hoverinfo:'skip',legendgroup:g});
  data.push({x,y,customdata:ns,type:'scatter',mode:'lines',name:g,legendgroup:g,line:{color:c,width:2},hovertemplate:'%{x:.2f} h<br>%{y:.1f} pellets<br>n=%{customdata}<extra>%{fullData.name}</extra>'});
 }
 plot('fr1Pellets',data,'Elapsed time (hours)','Mean cumulative pellets',{legend:{orientation:'h',y:1.1},margin:{l:75,r:30,t:45,b:65}});
}
function prDemandChart(fs){
 const data=[],shapes=[],annotations=[],x=Array.from({length:120},(_,i)=>10**(2*i/119));
 for(const g of uniqueGroups(fs,gx)){
  const fits=fs.filter(f=>group(f,gx)===g).map(f=>f.m).filter(m=>finite(m.Demand_alpha_FR)&&finite(m.Demand_beta_FR));
  if(!fits.length)continue;
  const c=color(g),rgba='rgba('+[1,3,5].map(i=>parseInt(c.slice(i,i+2),16)).join(',')+',0.22)';
  const stats=x.map(p=>{const v=fits.map(m=>100/(1+(p/m.Demand_alpha_FR)**m.Demand_beta_FR)),m=mean(v),n=v.length,sem=n>1?Math.sqrt(v.reduce((s,q)=>s+(q-m)**2,0)/(n-1)/n):NaN;return {m,sem}});
  const alpha=mean(fits.map(m=>m.Demand_alpha_FR)),beta=mean(fits.map(m=>m.Demand_beta_FR));
  // The plotted curve is the mean of individual fits, so evaluate that curve at the mean alpha.
  if(alpha>=1&&alpha<=100){
   const yAlpha=mean(fits.map(m=>100/(1+(alpha/m.Demand_alpha_FR)**m.Demand_beta_FR)));
   shapes.push({type:'line',xref:'x',yref:'y',x0:alpha,x1:alpha,y0:0,y1:yAlpha,line:{color:c,width:1.5,dash:'dash'}});
   data.push({x:[alpha],y:[yAlpha],mode:'markers',showlegend:false,legendgroup:g,marker:{color:c,size:7},hovertemplate:esc(g)+'<br>Mean α_FR = '+alpha.toFixed(2)+'<br>Mean β_FR = '+beta.toFixed(2)+'<extra></extra>'});
  }
  annotations.push({xref:'paper',yref:'paper',x:0.025,y:0.035,text:esc(g)+': α<sub>FR</sub> = '+alpha.toFixed(2),showarrow:false,xanchor:'left',yanchor:'bottom',align:'left',font:{size:11,color:c}});
  data.push({x,y:stats.map(v=>finite(v.sem)?v.m-v.sem:null),mode:'lines',line:{width:0},showlegend:false,hoverinfo:'skip',legendgroup:g},{x,y:stats.map(v=>finite(v.sem)?v.m+v.sem:null),mode:'lines',line:{width:0},fill:'tonexty',fillcolor:rgba,showlegend:false,hoverinfo:'skip',legendgroup:g},{x,y:stats.map(v=>v.m),mode:'lines',name:g+' (n='+fits.length+')',legendgroup:g,line:{color:c,width:2.8},hovertemplate:'FR %{x:.2f}<br>Consumption %{y:.2f}%<br>Mean alpha '+alpha.toFixed(2)+'; beta '+beta.toFixed(3)+'<extra>%{fullData.name}</extra>'});
 }
 annotations.forEach((a,i)=>a.yshift=(annotations.length-1-i)*15);
 plot('prDemand',data,'Food Price (FR)','Normalized consumption (%)',{legend:{orientation:'h',y:1.1},margin:{l:75,r:30,t:45,b:65},xaxis:{title:'Food Price (FR)',type:'log',range:[0,2],tickvals:[1,2,3,5,10,15,20,30,40,50,75,100],showgrid:true,gridcolor:'rgba(128,128,128,0.13)',gridwidth:1},shapes,annotations,yaxis:{title:'Normalized consumption (%)',range:[0,105],showgrid:false}});
}
function dashboard(){
 const analysis=view==='Analysis'||view==='Correlational analyses'||view==='PCA'||view==='Circadian'||view==='Meal analysis';if(analysis)$('summary').textContent='';else updateSummary();
 for(const id of ['pngZip','pdf','metricsCSV'])$(id).style.display=analysis?'':'none';
 $('exportUpdatedKey').style.display=view==='Quality Control'&&files.length?'':'none';
 $('circCSV').style.display=view==='Circadian'?'':'none';$('circCSV').disabled=true;
 if(!files.length){$('body').innerHTML='<p>Upload recordings or load the synthetic sample to begin.</p>';for(const id of ['pngZip','pdf','metricsCSV'])$(id).disabled=true;return}
 if(view==='Quality Control'){inspect();return}
 if(view==='Data Selection'){slicer();return}
 const fs=analyzed();
 if(autoSex){
   const levels=new Set(fs.map(f=>String(f.meta.Sex||'').trim().toLowerCase()).filter(Boolean));
   gh=levels.size>1?'Sex':'';
   $('plotQuickGroupSecond').value=gh;
 }
 picked=[...defaultMetrics.filter(m=>picked.includes(m)),...picked.filter(m=>!defaultMetrics.includes(m)&&allNames().includes(m))].filter(m=>!nonSwitchingOnly()||!m.startsWith('PeakAccuracy'));
 for(const id of ['pngZip','pdf','metricsCSV'])$(id).disabled=!fs.length;
 if(!fs.length){showEmptyAnalysis();return}
 if(view==='Circadian'){circadian(fs);return}
 if(view==='Meal analysis'){mealAnalysis(fs);return}
 if(view==='Correlational analyses'){const unit=analysisUnit==='Mouse'?mouseLevelRecords(fs):{records:fs,conflicts:[]};correlationMatrix(unit.records);if(unit.conflicts.length)$('summary').textContent+=' · '+unit.conflicts.length+' conflicting mouse IDs omitted';return}
 if(view==='PCA'){pcaView(fs);return}
 const pr=pr1Only()&&pr1Only(fs),fr1=fr1Only()&&fr1Only(fs);$('body').innerHTML=(pr?'<h2>Normalized demand curve</h2>'+plotDiv('prDemand'):fr1?'<h2>Pellets over time</h2>'+plotDiv('fr1Pellets'):'<h2>Reversal histogram</h2>'+plotDiv('reversal'))+'<div class="dashboard-grid'+(pr?' pr-demand-metrics':'')+'">'+picked.map((m,i)=>'<div class="mini-card">'+plotDiv('m'+i)+'</div>').join('')+'</div><div id="statsBlock" class="analysis-heading"></div>';
 if(pr)prDemandChart(fs);else if(fr1){const label=document.createElement('label');label.innerHTML='<input type="checkbox" id="fr1Common" '+(fr1CommonDuration?'checked':'')+'> Common observation duration';$('fr1Pellets').before(label);$('fr1Common').onchange=e=>{fr1CommonDuration=e.target.checked;savePreferences();dashboard()};fr1PelletChart(fs)}else revChart(fs.filter(f=>!isFR1(f)&&!isPR1(f)));
 const unit=analysisUnit==='Mouse'?mouseLevelRecords(fs):{records:fs,conflicts:[]};picked.forEach((m,i)=>plotMetric('m'+i,m,unit.records));statistics(unit.records);if(analysisUnit==='Mouse')$('summary').textContent=unit.records.length+' mice in metric comparisons'+(unit.conflicts.length?' · '+unit.conflicts.length+' conflicting mouse IDs omitted':'')+' · time curves remain recording-level';
}
async function exportPlots(format,singleReversal=false){let plots=singleReversal?[$('reversal')]:[...$('body').querySelectorAll('.js-plotly-plot')];if(!plots.length)return;busy=true;let status=$('summary'),old=status.textContent;try{if(singleReversal&&format!=='pdf'){await Plotly.downloadImage(plots[0],{format,filename:'FED3_Reversal_Histogram',width:900,height:480,scale:format==='png'?2:1});return}let zip=singleReversal?null:new JSZip(),doc=null;for(let [i,p] of plots.entries()){status.textContent='Exporting plot '+(i+1)+' of '+plots.length;if(format==='pdf'&&Plotly.Fx?.unhover)Plotly.Fx.unhover(p);let url=await Plotly.toImage(p,{format:format==='pdf'?'svg':'png',width:900,height:480,scale:format==='pdf'?1:2}),blob=await (await fetch(url)).blob(),name=(p.id==='pcaScores'?'PCA Scores':p.id==='pcaLoadings'?'PCA Loadings':p.id.startsWith('corr_')?p.id.split('_').slice(1).map(k=>axisLabel(picked.filter(m=>allNames().includes(m))[+k])).join(' vs '):p.id==='mealIPI'?'Interpellet Interval Histogram':p.id==='mealWithin'?'Pellets Within Meals':p.id==='mealOutside'?'Pellets Outside Meals':p.id.startsWith('circMetric')?axisLabel(picked.filter(circMetricSupported)[Number(p.id.match(/^circMetric(\d+)/)[1])])+(p.id.endsWith('Phase')?' Day Night':' Circadian'):p.id==='circPokesPhase'?'Day Night Pokes':p.id==='circPelletsPhase'?'Day Night Pellets':p.id==='circPokes'?'Circadian Pokes':p.id==='circPellets'?'Circadian Pellets':p.id==='prDemand'?'PR1 Demand Curve':p.id==='fr1Pellets'?'FR1 Pellets Over Time':p.id==='reversal'?'Reversal Histogram':picked[+p.id.slice(1)]).replace(/[^\w -]/g,'_');if(format==='pdf'){doc=new jspdf.jsPDF({orientation:'landscape',unit:'pt',format:[900,480]});const svg=new DOMParser().parseFromString(await blob.text(),'image/svg+xml').documentElement;svg.querySelectorAll('title,desc,.hoverlayer,.infolayer .hovertext,.modebar,.hovertext').forEach(el=>el.remove());if(svg.localName!=='svg'||typeof doc.svg!=='function')throw Error('Vector PDF converter unavailable');await doc.svg(svg,{x:0,y:0,width:900,height:480});if(!singleReversal)zip.file(name+'.pdf',doc.output('arraybuffer'))}else zip.file(name+'.'+format,await blob.arrayBuffer())}if(singleReversal&&doc)doc.save('FED3_Reversal_Histogram.pdf');else{zip.file('Analysis_settings.json',JSON.stringify({version:document.querySelector('.app-version').textContent,view,protocol:selectedProtocol,metrics:picked,preferences:preferenceSnapshot(),included:analyzed().map(f=>f.name),excluded:selectedFiles().filter(f=>excludedFile(f)||!meetsWindow(f)).map(f=>({filename:f.name,reasons:reasons(f),selectionEligible:meetsWindow(f)})),correction:'Benjamini–Hochberg across displayed statistical tests'},null,2));let a=document.createElement('a');a.href=URL.createObjectURL(await zip.generateAsync({type:'blob'}));a.download='FEDViz_'+format+'.zip';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000)}status.textContent=old}catch(e){status.textContent='Export failed: '+e.message}finally{busy=false}}
document.querySelectorAll('.top-nav button[data-tab]').forEach(b=>b.onclick=()=>{if(b.dataset.tab==='Upload')switchTab(0);else if(b.dataset.tab==='Key')switchTab(2);else{view=b.dataset.tab;switchTab(1)}});$('fileInput').onchange=async e=>{let list=[...e.target.files];e.target.value='';await load(list)};$('keyInput').onchange=async e=>{let f=e.target.files[0];e.target.value='';if(f)await readKey(f)};bind('loadSampleData',demo);bind('clearBtn',()=>{if(!files.length||!confirm('Clear loaded recordings? The last dataset remains saved locally.'))return;currentDatasetId=null;selectedProtocol='';protocolSignature='';quickGroupSelection.clear();$('groupFilter').value='';$('groupName').value='';files=[];approvedMixed.clear();loadedSources=[];key=[];logs=[];uploadWarnings=[];overrides.clear();duplicateReviewExclusions.clear();demoMode=false;keyMsg='';focusTask='';idx=0;render()});bind('exportKey',()=>save('FEDViz_key',files.map(exportKeyRow)));bind('addColumn',()=>{let k=$('newColumn').value.trim();if(!k||!files.length||cols().includes(k)||['filename','match_status','__proto__','constructor'].includes(k))return;files.forEach(f=>f.meta[k]='');$('newColumn').value='';render();rememberMetadata()});bind('resetKey',()=>{if(!files.length||!confirm('Reset metadata edits and remove the imported key?'))return;key=[];keyMsg='';overrides.clear();duplicateReviewExclusions.clear();files.forEach(f=>{f.meta={...f.baseMeta};f.status='No key';calc(f)});focusTask='';render();rememberMetadata()});$('uploadSidebarOptions').ondragover=e=>e.preventDefault();$('uploadSidebarOptions').ondrop=e=>{e.preventDefault();load([...e.dataTransfer.files])};bind('metricsCSV',()=>saveMetricsExport());function saveMetricsExport(){const recordings=analyzed().filter(f=>view!=='Meal analysis'||secondsOK(f));const unit=analysisUnit==='Mouse'&&['Analysis','Correlational analyses'].includes(view)?mouseLevelRecords(recordings).records:recordings;save('FEDViz_metrics_'+(unit===recordings?'recordings':'mice'),unit.map(f=>({...summary(f),Meal_gap_s:secondsOK(f)?mealGap:'',Meal_minimum_pellets:secondsOK(f)?mealMinimum:'',Slice_mode:slice.mode,Synchronization_mode:slice.syncMode,Circadian_sync:syncActive(),Circadian_start_time:syncActive()?clockLabel(slice.syncMinute):'',Synchronization_date:slice.syncMode==='DateTime'?dateLabel(slice.syncDay):'',Aligned_start:finite(f.alignedStart)?new Date(f.alignedStart).toISOString().slice(0,19):'',Require_full_window:slice.requireFull&&slice.mode!=='All data',Trial_edge:modeTrials()?slice.trialEdge:'',Trial_limit:modeTrials()?(slice.trialN??'All'):'',Time_edge:modeTime()?slice.timeEdge:'',Hours_limit:modeTime()?(slice.timeN??'All'):'',Statistical_unit:unit===recordings?'Recording':'Mouse',Recording_count:f.memberCount||1})));}for(let [id,f] of [['pngZip','png'],['pdf','pdf']])bind(id,()=>{if(!busy)exportPlots(f)});

const PREF_KEY='fedviz-settings-v1';
const banditScheduleCache=new WeakMap();
function banditSchedule(f){
 const label=effectiveSession(f),cached=banditScheduleCache.get(f);if(cached?.label===label&&cached.rows===f.rows)return cached.value;
 const pairs=new Set();for(const r of f.rows){if(!choice(r)||!finite(r.pl)||!finite(r.pr))continue;let a=r.pl,b=r.pr;if(Math.abs(a+b-1)<1e-6){a*=100;b*=100}if(a<0||b<0||Math.abs(a+b-100)>1e-6)continue;pairs.add([Math.max(a,b),Math.min(a,b)].map(x=>+x.toFixed(4)).join('/'))}
 const value=pairs.size===1?'Bandit '+[...pairs][0]:pairs.size>1?'Bandit mixed ('+[...pairs].sort().join(', ')+')':/^(bandit)[ _-]*\d+/i.test(label)?'Bandit '+label.replace(/^bandit[ _-]*/i,''):'Bandit (schedule unknown)';
 banditScheduleCache.set(f,{label,rows:f.rows,value});return value;
}
function recordingProtocol(f){
 if(isBandit(f))return banditSchedule(f);if(isFR1(f))return 'FR1';if(isPR1(f))return 'PR1';
 const raw=String(f.sessionType||'').trim(),meta=String(f.meta.Session_type||'').trim(),label=[raw,meta].find(v=>v&&!/^(unknown|na|n\/a)$/i.test(v));
 if(label)return label.toUpperCase();
 const sides=new Set(f.rows.filter(choice).map(r=>r.rich).filter(v=>v==='Left'||v==='Right'));
 return sides.size>1?banditSchedule(f):'Unknown';
}
function protocolCounts(){const counts=new Map();for(const f of files){const p=recordingProtocol(f);counts.set(p,(counts.get(p)||0)+1)}return counts}
function selectedFiles(){return selectedProtocol?files.filter(f=>recordingProtocol(f)===selectedProtocol):[]}
function protocolMode(){return /^Bandit/i.test(selectedProtocol)?'Bandit':selectedProtocol||'Bandit'}
function reconcileProtocols(){
 const counts=protocolCounts(),signature=[...counts.keys()].sort().join('|'),previous=selectedProtocol;
 if(counts.size===1)selectedProtocol=counts.keys().next().value;
 else if(!counts.has(selectedProtocol)||signature!==protocolSignature)selectedProtocol='';
 protocolSignature=signature;
 if(previous!==selectedProtocol)applyProtocolPreferences();applyDefaultSynchronization();
 const panel=$('protocolPicker'),select=$('protocolSelect');
 const banditVariants=uniq(files.filter(isBandit).map(f=>String(f.sessionType||effectiveSession(f)).toLowerCase()).filter(v=>v!=='bandit'));panel.hidden=counts.size<2&&banditVariants.length<2&&!selectedProtocol.startsWith('Bandit mixed');
 select.innerHTML='<option value="">Choose task type…</option>'+[...counts].map(([p,n])=>'<option value="'+esc(p)+'" '+(p===selectedProtocol?'selected':'')+'>'+esc(p)+' ('+n+' files)</option>').join('');
 select.value=selectedProtocol;
 select.hidden=counts.size<2;
 $('protocolMessage').textContent=(banditVariants.length>1?'Warning: mixed Bandit schedules ('+banditVariants.join(', ')+'). Review before pooling. ':'')+(selectedProtocol?'Multiple task types loaded. Analyzing '+selectedProtocol+' only.':'Mixed task types detected. Choose a task type to analyze.');
 if(selectedProtocol.startsWith('Bandit mixed')){const message=$('protocolMessage');message.textContent='This recording type contains multiple reward schedules. '+(approvedMixed.has(selectedProtocol)?'Pooling explicitly approved.':'Pooling is disabled until confirmed.');const button=document.createElement('button');button.type='button';button.textContent=approvedMixed.has(selectedProtocol)?'Revoke pooling approval':'Allow pooling mixed schedules';button.onclick=()=>{if(approvedMixed.has(selectedProtocol))approvedMixed.delete(selectedProtocol);else if(confirm('Analyze recordings containing multiple reward schedules together?'))approvedMixed.add(selectedProtocol);render()};message.append(' ',button)}
 document.querySelector('[data-tab="Analysis"]').textContent=/^Bandit\s+\d+(?:\.\d+)?\/\d+(?:\.\d+)?$/.test(selectedProtocol)?'Bandit Analysis ('+selectedProtocol.replace(/^Bandit\s+/,'').replace('/',':')+')':selectedProtocol?selectedProtocol+' Analysis':'Analysis';
 for(const tab of document.querySelectorAll('.top-nav [data-panel="plots"]'))tab.disabled=counts.size>1&&!selectedProtocol;
 if(counts.size>1&&!selectedProtocol)page=0;
}

function protocolDefaults(mode){return mode==='PR1'?['Total_pokes','Total_pellets','Demand_alpha_FR','MedianBreakPoint']:defaultMetrics.filter(m=>mode!=='FR1'||m!=='PeakAccuracy')}
function applyProtocolPreferences(){const mode=protocolMode();picked=Array.isArray(metricPrefs[mode])?[...metricPrefs[mode]]:protocolDefaults(mode);qc.switches=nonSwitchingOnly()?0:banditSwitchMin}
function preferenceSnapshot(){return {analysisUnit,excludeCircadianGaps,fr1CommonDuration,uploadAbsoluteTime:$('uploadAbsoluteTime').checked,slice:{...slice},trials:qc.trials,hours:qc.hours,excludeRTC:qc.excludeRTC,banditSwitchMin,gx,gh,autoGroup,autoSex,metricPrefs,colors,mealGap,mealMinimum,mealBin,mealMax,circLightsOff,pairMode,ref,comparePairs:[...comparePairs]}}
function savePreferences(){try{localStorage.setItem(PREF_KEY,JSON.stringify(preferenceSnapshot()))}catch(e){}}
function restorePreferences(snapshot){
 try{
  const p=snapshot??JSON.parse(localStorage.getItem(PREF_KEY)||'null');if(!p||typeof p!=='object')return;
  analysisUnit=p.analysisUnit==='Mouse'?'Mouse':'Recording';excludeCircadianGaps=p.excludeCircadianGaps===true;fr1CommonDuration=p.fr1CommonDuration===true;$('uploadAbsoluteTime').checked=p.uploadAbsoluteTime===true;
  const v=p.slice||{},bounded=(x,min,max,def)=>Number.isFinite(x)?Math.min(max,Math.max(min,x)):def;
  slice.syncManual=v.syncManual===true;slice.syncMode=v.syncMode==='None'?'None':v.syncMode==='DateTime'&&finite(v.syncDay)?'DateTime':'ClockTime';slice.syncDay=finite(v.syncDay)?v.syncDay:null;slice.syncMinute=Math.round(bounded(v.syncMinute,0,1380,1080)/60)*60;
  slice.requireFull=v.requireFull!==false;
  for(const k of ['trial','time'])slice[k+'Edge']=['First','Last'].includes(v[k+'Edge'])?v[k+'Edge']:null;
  if(syncActive()&&slice.trialEdge&&slice.timeEdge)slice.trialEdge=slice.timeEdge;
  slice.mode=slice.trialEdge?(slice.timeEdge?'Both':'Trials'):(slice.timeEdge?'Time':'All data');
  slice.trialN=Math.round(bounded(v.trialN,25,100000000,300)/25)*25;slice.timeN=Math.round(bounded(v.timeN,12,1000000,36)/12)*12;
  qc.trials=Math.round(bounded(p.trials,0,100000000,0));qc.hours=Math.round(bounded(p.hours,0,1000000,0));qc.excludeRTC=p.excludeRTC!==false;banditSwitchMin=Math.round(bounded(p.banditSwitchMin,0,1000000,1));qc.switches=banditSwitchMin;
  if(typeof p.gx==='string')gx=p.gx;if(typeof p.gh==='string')gh=p.gh;autoGroup=p.autoGroup!==false;autoSex=p.autoSex===true;
  for(const mode of ['Bandit','FR1','PR1'])if(Array.isArray(p.metricPrefs?.[mode]))metricPrefs[mode]=p.metricPrefs[mode].filter(x=>typeof x==='string');
  for(const [k,v] of Object.entries(p.colors||{}))if(!['__proto__','constructor','prototype'].includes(k)&&/^#[0-9a-f]{6}$/i.test(v))colors[k]=v;
  mealGap=Math.round(bounded(p.mealGap,30,600,60)/30)*30;mealMinimum=Math.round(bounded(p.mealMinimum,1,10,2));mealBin=bounded(p.mealBin,1,50,10);mealMax=bounded(p.mealMax,.1,100000,1000);circLightsOff=Math.round(bounded(p.circLightsOff,0,23,18));
  pairMode=p.pairMode==='Select pairs'?'Select pairs':'Reference group';ref=typeof p.ref==='string'?p.ref:'';comparePairs=new Set(Array.isArray(p.comparePairs)?p.comparePairs.filter(x=>typeof x==='string'):[]);
 }catch(e){}
}
function resetPreferences(){
 if(!confirm('Reset analysis settings to defaults? Loaded recordings and exclusions will be retained.'))return;
 analysisUnit='Recording';excludeCircadianGaps=false;fr1CommonDuration=false;$('uploadAbsoluteTime').checked=false;Object.assign(slice,sliceDefaults);Object.assign(qc,qcDefaults);banditSwitchMin=1;gx='Group';gh='';autoGroup=true;autoSex=false;metricPrefs={};for(const k of Object.keys(colors))delete colors[k];
 mealGap=60;mealMinimum=2;mealBin=10;mealMax=1000;circLightsOff=18;pairMode='Reference group';comparePairs.clear();ref='';applyProtocolPreferences();applyDefaultSynchronization();
 try{localStorage.removeItem(PREF_KEY)}catch(e){}
 if(document.documentElement.dataset.theme==='light')$('themeToggle').click();
 render();
}

const DATASET_DB='fedviz-last-dataset-v1';
let currentDatasetId=null,datasetAvailable=false,datasetBusy=false,datasetQueue=Promise.resolve(),datasetDB=null;
function openDatasetDB(){
 if(!datasetDB)datasetDB=new Promise((resolve,reject)=>{
  if(!window.indexedDB){reject(Error('Browser storage unavailable'));return}
  const req=indexedDB.open(DATASET_DB,1);
  req.onupgradeneeded=()=>{req.result.createObjectStore('cache')};
  req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);req.onblocked=()=>reject(Error('Browser storage blocked'));
 }).catch(e=>{datasetDB=null;throw e});
 return datasetDB;
}
async function datasetTransaction(mode,action){
 const db=await openDatasetDB();
 return new Promise((resolve,reject)=>{
  const tx=db.transaction('cache',mode),store=tx.objectStore('cache');let result;
  tx.oncomplete=()=>resolve(result);tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error||Error('Storage transaction cancelled'));
  try{action(store,v=>{result=v})}catch(e){try{tx.abort()}catch{}reject(e)}
 });
}
function readDatasetState(){return datasetTransaction('readonly',(store,done)=>{const r=store.get('state');r.onsuccess=()=>done(r.result)})}
function updateDatasetButtons(){
 const load=$('loadLastDataset'),forget=$('forgetLastDataset');
 if(!load||!forget)return;
 load.disabled=datasetBusy||!!files.length||!datasetAvailable;
 load.hidden=false; $('loadSampleData').hidden=false;
 $('alternateLoaders').hidden=false;
 forget.hidden=!datasetAvailable;forget.disabled=datasetBusy;
 $('clearBtn').hidden=!files.length;
 $('uploadActionsDivider').hidden=!files.length&&!datasetAvailable;
}
function datasetNotice(message){const el=$('datasetCacheStatus');el.textContent=message;el.title=message;}
function describeLastDataset(state){const sources=state.sources?.length?state.sources:state.meta?.map(m=>m.name)||[];const names=sources.map(n=>String(n).split(/[\\/]/).pop());const name=names[0]||'Dataset';return 'Last used: '+name+(names.length>1?' + '+(names.length-1)+' more':'')+', '+state.count+' '+(state.count===1?'file':'files')+'.';}
function metadataSnapshot(id){
 return {id,selectedProtocol,key:key.map(k=>({...k})),keyMsg,meta:files.map(f=>({name:f.name,meta:{...f.meta},status:f.status})),overrides:[...overrides],duplicateExclusions:[...duplicateReviewExclusions],sources:[...loadedSources],count:files.length};
}
function enqueueDataset(action){
 const run=datasetQueue.then(action);datasetQueue=run.catch(()=>{});return run;
}
async function rememberDataset(){
 if(!files.length||demoMode)return;
 const id=Date.now().toString(36)+'-'+Math.random().toString(36).slice(2);
 const recordings=files.map(f=>({name:f.name,rows:f.rows,baseMeta:{...f.baseMeta},sessionType:f.sessionType,secondsOK:f.secondsOK,contentFingerprint:f.contentFingerprint}));
 currentDatasetId=id;
 const state=metadataSnapshot(id);
 try{
  await enqueueDataset(()=>datasetTransaction('readwrite',store=>{store.put({id,recordings},'recordings');store.put(state,'state')}));
  datasetAvailable=true;datasetNotice(describeLastDataset(state));
 }catch(e){if(currentDatasetId===id)currentDatasetId=null;datasetNotice('Could not save dataset locally (storage unavailable or full).');try{datasetAvailable=!!(await readDatasetState())}catch{}}
 updateDatasetButtons();
}
function rememberMetadata(){
 if(!currentDatasetId||!files.length||demoMode)return;
 const state=metadataSnapshot(currentDatasetId);
 enqueueDataset(()=>datasetTransaction('readwrite',store=>{const r=store.get('state');r.onsuccess=()=>{if(r.result?.id===state.id)store.put(state,'state')}})).catch(()=>datasetNotice('Could not save updated metadata locally.'));
}
async function loadLastDataset(){
 if(files.length||datasetBusy||!datasetAvailable)return;
 datasetBusy=true;updateDatasetButtons();$('fileInput').disabled=true;$('keyInput').disabled=true;$('loadSampleData').disabled=true;datasetNotice('Loading saved dataset…');
 try{
  await datasetQueue;
  const saved=await datasetTransaction('readonly',(store,done)=>{
   const a=store.get('recordings'),b=store.get('state');let n=0;
   const finish=()=>{if(++n===2)done({data:a.result,state:b.result})};a.onsuccess=finish;b.onsuccess=finish;
  });
  const {data,state}=saved||{};
  if(!data||!state||data.id!==state.id||!Array.isArray(data.recordings)||!data.recordings.length)throw Error('No saved dataset');
  const byName=new Map(state.meta.map(m=>[m.name,m]));
  const restored=data.recordings.map(r=>{
   const m=byName.get(r.name);
   const f={...r,meta:{...(m?.meta||r.baseMeta)},status:m?.status||'No key'};calc(f);return f;
  });
  files=restored;key=state.key||[];keyMsg=state.keyMsg||'';loadedSources=state.sources||[];logs=[];uploadWarnings=[];demoMode=false;focusTask='';idx=0;
  overrides.clear();for(const [name,value] of state.overrides||[])overrides.set(name,value);
  duplicateReviewExclusions.clear();for(const name of state.duplicateExclusions||[])duplicateReviewExclusions.add(name);
  currentDatasetId=state.id;selectedProtocol=state.selectedProtocol||'';protocolSignature=[...protocolCounts().keys()].sort().join('|');applyProtocolPreferences();applyDefaultSynchronization();page=0;render();datasetNotice(describeLastDataset(state));
 }catch(e){datasetNotice('Could not restore saved dataset. Please choose the original files.')}
 finally{datasetBusy=false;$('fileInput').disabled=false;$('keyInput').disabled=false;$('loadSampleData').disabled=!!files.length;updateDatasetButtons()}
}
async function forgetLastDataset(){
 if(datasetBusy||!confirm('Remove the saved dataset from this browser? Currently loaded recordings will remain open.'))return;
 datasetBusy=true;updateDatasetButtons();
 try{await enqueueDataset(()=>datasetTransaction('readwrite',store=>store.clear()));currentDatasetId=null;datasetAvailable=false;datasetNotice('Saved dataset removed.')}
 catch(e){datasetNotice('Could not remove saved dataset.')}
 finally{datasetBusy=false;updateDatasetButtons()}
}
$('protocolSelect').onchange=e=>{selectedProtocol=e.target.value;applyProtocolPreferences();applyDefaultSynchronization();render();rememberMetadata()};
$('groupFilter').oninput=quickGroupUI;$('groupName').oninput=quickGroupUI;
$('groupSelectAll').onchange=e=>{const query=$('groupFilter').value.trim().toLowerCase();for(const f of files.filter(f=>f.name.toLowerCase().includes(query))){if(e.target.checked)quickGroupSelection.add(f.name);else quickGroupSelection.delete(f.name)}quickGroupUI()};
bind('assignGroup',()=>{const name=$('groupName').value.trim();if(name)applyQuickGroup(files.filter(f=>quickGroupSelection.has(f.name)),()=>name)});
bind('groupByFolder',()=>applyQuickGroup(files.filter(f=>groupFolder(f)),groupFolder));
bind('clearGroupSelection',()=>{quickGroupSelection.clear();quickGroupAnchor=null;quickGroupUI()});
bind('loadLastDataset',loadLastDataset);bind('forgetLastDataset',forgetLastDataset);
readDatasetState().then(state=>{datasetAvailable=!!state;if(state)datasetNotice(describeLastDataset(state));updateDatasetButtons()}).catch(()=>{datasetNotice('Local dataset storage unavailable.');updateDatasetButtons()});


const VIZ_FORMAT='FEDViz-session',VIZ_SCHEMA=1;
function sessionSnapshot(){
 return {format:VIZ_FORMAT,schema:VIZ_SCHEMA,appVersion:document.querySelector('.app-version').textContent.trim().replace(/^v\.?/i,''),created:new Date().toISOString(),preferences:preferenceSnapshot(),theme:document.documentElement.dataset.theme,view,page,picked:[...picked],demoMode,logs:[...logs],uploadWarnings:[...uploadWarnings],state:metadataSnapshot(null),recordings:files.map(f=>({name:f.name,rows:f.rows,baseMeta:{...f.baseMeta},sessionType:f.sessionType,secondsOK:f.secondsOK,contentFingerprint:f.contentFingerprint}))};
}
async function saveVizSession(){
 if(!files.length)return;
 const now=new Date(),pad=n=>String(n).padStart(2,'0');
 const suggested='FEDViz_'+now.getFullYear()+'-'+pad(now.getMonth()+1)+'-'+pad(now.getDate())+'_'+pad(now.getHours())+'-'+pad(now.getMinutes())+'-'+pad(now.getSeconds())+'.viz';
 try{
  const blob=new Blob([JSON.stringify(sessionSnapshot())],{type:'application/json'});
  if(typeof window.showSaveFilePicker==='function'){
   let handle;
   try{handle=await window.showSaveFilePicker({suggestedName:suggested,types:[{description:'FEDViz session',accept:{'application/json':['.viz']}}]})}
   catch(e){if(e.name==='AbortError')return;if(e.name!=='SecurityError'&&e.name!=='NotAllowedError')throw e}
   if(handle){const writer=await handle.createWritable();await writer.write(blob);await writer.close();return}
  }
  const answer=window.prompt('Save session as:',suggested);if(answer===null||!answer.trim())return;
  const name=answer.trim().replace(/[<>:"/\\|?*]/g,'-').replace(/\.viz$/i,'')+'.viz';
  const url=URL.createObjectURL(blob),link=document.createElement('a');
  link.href=url;link.download=name;link.click();setTimeout(()=>URL.revokeObjectURL(url),3000);
 }catch(e){alert('Could not save session: '+e.message)}
}
function decodeVizSession(d){
 if(!d||d.format!==VIZ_FORMAT||d.schema!==VIZ_SCHEMA||!Array.isArray(d.recordings)||!d.recordings.length||!d.state||!Array.isArray(d.state.meta)||!d.preferences)throw Error('Not a supported FEDViz session file.');
 const names=new Set(),meta=new Map(d.state.meta.map(m=>[m.name,m]));
 const numericFields=['t','pr','pl','lc','rc','pc','bpc','rt','pt','mt'];
 const restored=d.recordings.map(r=>{
  if(!r||typeof r.name!=='string'||names.has(r.name)||!Array.isArray(r.rows)||!r.rows.length||!r.baseMeta||typeof r.baseMeta!=='object')throw Error('Invalid recording in session.');
  names.add(r.name);
  const m=meta.get(r.name),rows=r.rows.map(o=>{
   if(!o||typeof o.e!=='string')throw Error('Invalid event row.');
   const row={...o};for(const k of numericFields)row[k]=finite(o[k])?o[k]:NaN;return row;
  });
  const f={name:r.name,rows,baseMeta:{...r.baseMeta},meta:{...(m?.meta||r.baseMeta)},status:m?.status||'No key',sessionType:r.sessionType||'',secondsOK:r.secondsOK===true,contentFingerprint:r.contentFingerprint};calc(f);return f;
 });
 return restored;
}
async function loadVizSession(file){
 if(!file||datasetBusy)return;
 try{
  const d=JSON.parse(await file.text()),restored=decodeVizSession(d);
  if(files.length&&!confirm('Replace current recordings and settings with this saved session?'))return;
  const state=d.state;
  files=restored;key=Array.isArray(state.key)?state.key:[];keyMsg=typeof state.keyMsg==='string'?state.keyMsg:'';loadedSources=Array.isArray(state.sources)?state.sources.filter(x=>typeof x==='string'):[];logs=Array.isArray(d.logs)?d.logs.filter(x=>typeof x==='string'):[];uploadWarnings=Array.isArray(d.uploadWarnings)?d.uploadWarnings.filter(x=>typeof x==='string'):[];demoMode=d.demoMode===true;focusTask='';idx=0;currentDatasetId=null;
  overrides.clear();for(const pair of Array.isArray(state.overrides)?state.overrides:[])if(Array.isArray(pair)&&typeof pair[0]==='string'&&typeof pair[1]==='boolean')overrides.set(pair[0],pair[1]);
  duplicateReviewExclusions.clear();for(const name of Array.isArray(state.duplicateExclusions)?state.duplicateExclusions:[])if(typeof name==='string')duplicateReviewExclusions.add(name);
  quickGroupSelection.clear();quickGroupAnchor=null;$('groupFilter').value='';$('groupName').value='';
  metricPrefs={};for(const k of Object.keys(colors))delete colors[k];
  restorePreferences(d.preferences);
  selectedProtocol=typeof state.selectedProtocol==='string'?state.selectedProtocol:'';protocolSignature=[...protocolCounts().keys()].sort().join('|');applyProtocolPreferences();
  if(Array.isArray(d.picked))picked=d.picked.filter(m=>typeof m==='string'&&allNames().includes(m));
  view=['Data Slicer','Data Selection','Quality Control','Analysis','Circadian','Meal analysis','Correlational analyses','PCA'].includes(d.view)?(d.view==='Data Slicer'?'Data Selection':d.view):'Data Selection';page=d.page===2?2:d.page===1?1:0;
  if(['light','dark'].includes(d.theme)&&document.documentElement.dataset.theme!==d.theme)$('themeToggle').click();
  savePreferences();render();await rememberDataset();
 }catch(e){alert('Could not load session: '+e.message)}
}

function runScientificValidation(){
 const results=[],snapshot={slice:{...slice},qc:{...qc},gap:mealGap,minimum:mealMinimum,logs:[...logs]};
 const H=3600000,T=Date.UTC(2025,0,1,18),row=(h,e='Left',extra={})=>({t:T+h*H,e,rich:'Left',concat:null,pc:NaN,lc:NaN,rc:NaN,bpc:NaN,rt:NaN,pt:NaN,mt:NaN,pr:0,pl:100,...extra});
 const rec=(rows,name='validation.csv')=>({name,rows,meta:{Session_type:'Bandit'},baseMeta:{Session_type:'Bandit'},sessionType:'Bandit',secondsOK:true,profile:null});
 const test=(name,expected,fn,tol=1e-8)=>{
  try{const actual=fn(),pass=typeof expected==='number'?finite(actual)&&Math.abs(actual-expected)<=tol:JSON.stringify(actual)===JSON.stringify(expected);results.push({Test:name,Status:pass?'PASS':'FAIL',Expected:JSON.stringify(expected),Actual:JSON.stringify(actual)??String(actual)})}
  catch(e){results.push({Test:name,Status:'FAIL',Expected:JSON.stringify(expected),Actual:String(e.message||e)})}
 };
 try{
  Object.assign(slice,sliceDefaults,{syncMode:'None'});Object.assign(qc,qcDefaults);mealGap=60;mealMinimum=2;
  test('Timestamp parser',T,()=>time('01:01:2025 18:00:00'));
  test('Invalid calendar date rejected',true,()=>!finite(time('02:30:2025 18:00:00')));
  test('CSV parser and pellet/poke totals',[2,1],()=>{const f=parse('validation.csv','DateTime,Event,Pellet_Count,Left_Poke_Count,Right_Poke_Count,Session_Type,Prob_left,Prob_right\n01:01:2025 18:00:01,Left,0,1,0,Bandit,100,0\n01:01:2025 18:00:02,Pellet,1,1,0,Bandit,100,0\n01:01:2025 18:00:03,Right,1,1,1,Bandit,100,0');return [f.m.Total_pokes,f.m.Total_pellets]});
  test('Recording duration (actual retained timestamps)',2,()=>{const f=rec([row(0),row(2)]);calc(f);return f.m.Recording_hours});
  test('Daily pellet normalization',12,()=>{const f=rec([row(0,'Pellet'),row(2,'Status')]);calc(f);return f.m.Daily_Pellets});
  const f=rec([row(0,'Startup'),row(1),row(2),row(3),row(50),row(60),row(72,'Status')]);
  Object.assign(slice,{mode:'Trials',trialEdge:'First',trialN:2,timeEdge:null});
  test('First two trials',[1,2],()=>sliceRows(f).filter(choice).map(r=>(r.t-T)/H));
  slice.trialEdge='Last';test('Last two trials',[50,60],()=>sliceRows(f).filter(choice).map(r=>(r.t-T)/H));
  Object.assign(slice,{mode:'Both',trialEdge:'First',trialN:4,timeEdge:'First',timeN:48});
  test('Combined limits reject insufficient retained trials',false,()=>meetsWindow(f));
  slice.requireFull=false;test('Combined limits allow incomplete when requested',true,()=>meetsWindow(f));slice.requireFull=true;
  Object.assign(slice,{mode:'Time',trialEdge:null,timeEdge:'First',timeN:24,syncMode:'ClockTime',syncMinute:1080});
  const aligned=rec([row(1),row(25),row(49),row(70,'Status')]);
  test('Circadian start alignment',24,()=> (alignedBounds(aligned).start-T)/H);
  slice.timeEdge='Last';test('Circadian end alignment',48,()=> (alignedBounds(aligned).end-T)/H);
  test('End-aligned 24h interval',[25],()=>sliceRows(aligned).filter(choice).map(r=>(r.t-T)/H));
  Object.assign(slice,sliceDefaults,{syncMode:'None'});
  test('RTC detects backward timestamps',true,()=>rtcIssues(rec([row(2),row(1)])).length>0);
  test('RTC detects invalid timestamps',true,()=>rtcIssues(rec([row(0),row(1,'Left',{t:NaN})])).length>0);
  test('RTC QC enabled by default',true,()=>failures(rec([row(2),row(1)])).includes('Possible RTC issue'));
  test('RTC QC opt-out',false,()=>{qc.excludeRTC=false;try{return failures(rec([row(2),row(1)])).includes('Possible RTC issue')}finally{qc.excludeRTC=true}});
  test('Metadata exact path wins','A',()=>keyMatches(rec([],'a/m1.csv'),[{filename:'a/m1.csv',Group:'A'},{filename:'b/m1.csv',Group:'B'}],[])[0].Group);
  test('Metadata rejects substring ID',0,()=>keyMatches(rec([],'m10.csv'),[{id:'m1'}],[]).length);
  test('Metadata accepts delimited ID',1,()=>keyMatches(rec([],'FED_m1_run.csv'),[{id:'m1'}],[]).length);
  test('Metadata flags duplicate basename',null,()=>keyMatches(rec([],'a/m1.csv'),[{filename:'m1.csv'}],[rec([],'a/m1.csv'),rec([],'b/m1.csv')]));
  test('Pre-reversal accuracy',1,()=>behavior([...Array.from({length:11},(_,i)=>row(i/3600)),...Array.from({length:11},(_,i)=>row((11+i)/3600,'Right',{rich:'Right'}))]).PeakAccuracy);
  test('Win-stay and lose-shift',[1,1],()=>{const b=behavior([row(0),row(1/3600,'Pellet'),row(2/3600),row(3/3600,'Right')]);return [b['Win-stay'],b['Lose-shift']]});
  test('Meal detection and grazing',[1,2,1],()=>{const m=mealData(rec([row(0,'Pellet'),row(10/3600,'Pellet'),row(120/3600,'Pellet')])).metrics;return [m.Meal_count,m.Meal_pellets_within,m.Meal_pellets_outside]});
  test('Meal spanning hourly boundary',[1,1,1],()=>{const c=circProfile(rec([row(0,'Startup'),row(3590/3600,'Pellet'),row(3610/3600,'Pellet'),row(2,'Status')]),['Meal_count','Meal_pellets_within']);return [circValue(c[18],'Meal_count'),circValue(c[18],'Meal_pellets_within'),circValue(c[19],'Meal_pellets_within')]});
  test('Circadian accuracy pooled by trials',51/101,()=>{const rows=[row(0),...Array.from({length:100},(_,i)=>row(24+(i+1)/3600,i<50?'Left':'Right')),row(25,'Status')];return circValue(circProfile(rec(rows),['Accuracy'])[18],'Accuracy')});
  test('Circadian zero-event observed hour',0,()=>circValue(circProfile(rec([row(0,'Startup'),row(2,'Status')]),['Total_pellets'])[19],'Total_pellets'));
  test('Circadian excessive span guarded',null,()=>circProfile(rec([row(0),row(367*24)]),['Total_pellets']));
  test('PCA variance explained',100,()=>computePCA([[1,1],[1,-1],[-1,1],[-1,-1]]).components.reduce((sum,c)=>sum+c.variance,0));
  test('PCA orthogonal scores',0,()=>{const p=computePCA([[1,1],[1,-1],[-1,1],[-1,-1]]);return p.scores.reduce((sum,r)=>sum+r[0]*r[1],0)});
  test('PCA wide matrix supported',4,()=>computePCA([[1,2,3,4],[2,1,4,3],[4,3,1,2]]).components[0].weights.length);
  test('VIZ session recording round-trip',[2,1,true],()=>{const f=rec([row(0),row(1,'Pellet')]);const d=JSON.parse(JSON.stringify({format:VIZ_FORMAT,schema:VIZ_SCHEMA,preferences:{},state:{meta:[{name:f.name,meta:f.meta}]},recordings:[f]}));const o=decodeVizSession(d)[0];return [o.rows.length,o.m.Total_pellets,Number.isNaN(o.rows[0].pc)]});
  test('VIZ invalid format rejected',true,()=>{try{decodeVizSession({format:'other'});return false}catch{return true}});
  test('BH single test',0.04,()=>bhAdjust([.04])[0]);
  test('BH known reference values',true,()=>bhAdjust([.01,.04,.03,.002]).every((v,i)=>Math.abs(v-[.02,.04,.04,.008][i])<1e-10));
  test('BH preserves order and ties',true,()=>bhAdjust([.1,.01,.01]).every((v,i)=>Math.abs(v-[.1,.015,.015][i])<1e-10));
  test('BH ignores invalid p-values',true,()=>{const p=bhAdjust([.02,NaN,.04,-1,2]);return p[0]===.04&&p[2]===.04&&[1,3,4].every(i=>Number.isNaN(p[i]))});
  test('BH zero and one',[0,1],()=>bhAdjust([0,1]));
  test('BH empty input',[],()=>bhAdjust([]));
  const prRow=(i,b,e='Pellet',concat=null)=>row(i/3600,e,{bpc:b,concat});
  const prRows=[prRow(0,0,'Startup'),prRow(1,1),prRow(2,2),prRow(3,0,'Status'),prRow(4,1),prRow(5,9)];
  test('PR1 excludes unfinished final run',2,()=>prMetrics(prRows).MaxBreakPoint);
  test('PR1 completed breakpoint median',2,()=>prMetrics(prRows).MedianBreakPoint);
  test('PR1 completed run count',1,()=>prMetrics(prRows).Numberofblocks);
  test('PR1 no completed blocks',0,()=>prMetrics([prRow(0,1),prRow(1,2)]).Numberofblocks);
  test('PR1 no completed breakpoint',true,()=>Number.isNaN(prMetrics([prRow(0,1)]).MaxBreakPoint));
  test('PR1 multiple completed blocks',3,()=>prMetrics([...prRows.slice(0,4),prRow(4,1),prRow(5,4),prRow(6,0,'Status'),prRow(7,10)]).MedianBreakPoint);
  test('PR1 segment transition is not a completed block',0,()=>prMetrics([prRow(0,2,'Pellet','a'),prRow(1,0,'Startup','b')]).Numberofblocks);
  test('PR1 fit requires three prices',null,()=>prFit([1,2],[100,50],true));
  test('PR1 fit recovers synthetic midpoint',true,()=>{const p=[1,2,4,8,16],q=p.map(x=>100/(1+(x/4)**2)),fit=prFit(p,q,true);return !!fit&&Math.abs(fit.alpha-4)<.01&&Math.abs(fit.beta-2)<.01});
  test('Correlation perfect positive',1,()=>correlationFit([1,2,3],[2,4,6]).r2);
  test('Correlation perfect negative slope',-2,()=>correlationFit([1,2,3],[6,4,2]).slope);
  test('Correlation constant metric rejected',null,()=>correlationFit([1,1,1],[1,2,3]));
  test('Correlation insufficient observations',null,()=>correlationFit([1,2],[3,4]));
  test('Correlation reference p-value',0.2,()=>correlationFit([1,2,3,4],[1,3,2,4]).p,1e-7);
  test('Timing filters retrieval outliers',2,()=>timingMetrics([row(0,'Pellet',{rt:2}),row(1,'Pellet',{rt:12})]).RetrievalTime);
  test('Timing filters invalid poke durations',.2,()=>timingMetrics([row(0,'Left',{pt:.2}),row(1,'Left',{pt:0}),row(2,'Left',{pt:2})]).PokeTime);
  test('No rich-side accuracy undefined',true,()=>{const f=rec([row(0,'Left',{rich:''})]);calc(f);return Number.isNaN(f.m.Accuracy)});
  test('Metadata numeric exponent',100,()=>metadataNumber('1e2'));
  test('Metadata blank is missing',true,()=>Number.isNaN(metadataNumber(' ')));
  test('Metadata nonnumeric rejected',true,()=>Number.isNaN(metadataNumber('12 mg')));
  test('PCA constant metric rejected',true,()=>{try{computePCA([[1,2],[1,3],[1,4]]);return false}catch{return true}});
  test('PCA collinear components rejected',true,()=>{try{computePCA([[1,2],[2,4],[3,6]]);return false}catch{return true}});
  test('Meal no pellets undefined fraction',true,()=>Number.isNaN(mealData(rec([row(0)])).metrics.Meal_pct_outside));
  test('Meal cutoff separates events',[0,2],()=>{const m=mealData(rec([row(0,'Pellet'),row(60/3600,'Pellet')])).metrics;return [m.Meal_count,m.Meal_pellets_outside]});
  test('Meal segment boundary separates events',0,()=>mealData(rec([row(0,'Pellet',{concat:'a'}),row(1/3600,'Pellet',{concat:'b'})])).metrics.Meal_count);
  test('VIZ version matches displayed release',true,()=>sessionSnapshot().appVersion===document.querySelector('.app-version').textContent.trim().replace(/^v\.?/i,''));
  test('Vector PDF converter loaded',true,()=>typeof new jspdf.jsPDF().svg==='function');
  test('Fractional probability pair normalized',[20,80],()=>normalizeProbabilities(.2,.8));
  test('Probability side inferred correctly','Right',()=>probabilitySide(...normalizeProbabilities(.2,.8)));
  test('QC switch ignores segment boundary',0,()=>profile(rec([row(0,'Left',{concat:'a'}),row(1,'Right',{concat:'b',rich:'Right'})])).switches);
  test('QC switch ignores startup',0,()=>profile(rec([row(0),row(1,'Startup'),row(2,'Right',{rich:'Right'})])).switches);
  test('Poke rate includes distinct event types',true,()=>{const f=rec([row(0),row(1/60,'LeftWithPellet')]);calc(f);return f.m.All_pokes===2&&Math.abs(f.m.Pokes_per_minute-1)<1e-8&&Math.abs(f.m.All_pokes_per_minute-2)<1e-8});
  test('Same-second distinct pellets retained',2,()=>mealData(rec([row(0,'Pellet',{pc:1}),row(0,'Pellet',{pc:2})])).metrics.Meal_pellets_within);
  test('Explicit synchronization preserved',true,()=>{const saved={...slice};try{slice.syncManual=true;slice.syncMode='ClockTime';applyDefaultSynchronization([rec([row(0),row(.25)])]);return slice.syncMode==='ClockTime'}finally{Object.assign(slice,saved)}});
  test('Empirical reward rate known synthetic',.5,()=>{const f=rec([row(0),row(1/3600,'Pellet'),row(2/3600)]);calc(f);return f.m.Empirical_high_reward_probability});
  test('Mouse aggregation averages repeated sessions',2,()=>{const a=rec([row(0)]),b=rec([row(0),row(1),row(2)]);a.meta.Mouse_ID=b.meta.Mouse_ID='synthetic';calc(a);calc(b);return summary(mouseLevelRecords([a,b]).records[0]).Total_pokes});
  test('Short recordings default to no synchronization','None',()=>defaultSynchronization([rec([row(0),row(.25)])]));
  test('Multiday recordings default to clock synchronization','ClockTime',()=>defaultSynchronization([rec([row(0),row(48)])]));
  test('Mixed durations protect short recordings','None',()=>defaultSynchronization([rec([row(0),row(48)]),rec([row(0),row(.25)])]));
  test('Empty analysis identifies alignment problem',true,()=>{const saved={...slice};try{Object.assign(slice,sliceDefaults,{syncMode:'ClockTime',syncMinute:1080});return emptyAnalysisReasons([rec([row(1),row(1.25)])])[0][0].startsWith('Circadian synchronization')}finally{Object.assign(slice,saved)}});
  test('Empty analysis identifies trial window problem',true,()=>{const saved={...slice};try{Object.assign(slice,sliceDefaults,{syncMode:'None',mode:'Trials',trialEdge:'First',trialN:300});return emptyAnalysisReasons([rec([row(0),row(.25)])])[0][0].startsWith('Data selection')}finally{Object.assign(slice,saved)}});
  test('PR1 excludes partial initial run',0,()=>prMetrics([prRow(0,5),prRow(1,0,'Status'),prRow(2,1)]).Numberofblocks);
  test('PR1 excludes unfinished earlier segment',2,()=>prMetrics([prRow(0,0,'Startup','a'),prRow(1,9,'Pellet','a'),prRow(2,0,'Startup','b'),prRow(3,2,'Pellet','b'),prRow(4,0,'Status','b')]).MaxBreakPoint);
  test('Reward not carried across restart',false,()=>trials([row(0),row(1/3600,'Startup'),row(2/3600,'Pellet')])[0].reward);
  test('Delayed pellet not attributed to old choice',false,()=>trials([row(0),row(121/3600,'Pellet')])[0].reward);
  test('Bandit schedules distinguished','Bandit 80/20',()=>banditSchedule(rec([row(0,'Left',{pl:80,pr:20}),row(1,'Right',{pl:20,pr:80})])));
  test('Bandit mixed schedule flagged',true,()=>banditSchedule(rec([row(0,'Left',{pl:80,pr:20}),row(1,'Right',{pl:0,pr:100})])).startsWith('Bandit mixed'));
  test('Pre-reversal accuracy excludes final choice',0,()=>behavior([...Array.from({length:10},(_,i)=>row(i/3600,'Right')) ,row(10/3600),...Array.from({length:11},(_,i)=>row((11+i)/3600,'Right',{rich:'Right'}))]).PeakAccuracy);
  test('Welch reference equal sample variance','Welch t-test · p = 0.0705',()=>barTest([[1,2,3],[3,4,5]]));
  test('One-way ANOVA reference F',12,()=>modelStats([1,2,3,3,4,5,5,6,7].map((y,i)=>({y,f:[String(Math.floor(i/3))]})),['Group'])[0].F,1e-7);
 }finally{Object.assign(slice,snapshot.slice);Object.assign(qc,snapshot.qc);mealGap=snapshot.gap;mealMinimum=snapshot.minimum;logs.splice(0,logs.length,...snapshot.logs)}
 return results;
}
let validationRun=0;
async function showValidation(){
 const run=++validationRun,dialog=$('validationDialog'),summary=$('validationSummary'),output=$('validationResults'),download=$('validationDownload');
 const version=document.querySelector('.app-version').textContent;
 output.replaceChildren();summary.textContent='Running validation tests · '+version;download.disabled=true;download.onclick=null;
 if(!dialog.open)dialog.showModal();
 const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
 await delay(60);
 if(run!==validationRun||!dialog.open)return;
 const results=runScientificValidation();
 const categories=[{"name":"Parsing & recording metrics","tests":["Timestamp parser","Invalid calendar date rejected","CSV parser and pellet/poke totals","Recording duration (actual retained timestamps)","Daily pellet normalization","Timing filters retrieval outliers","Timing filters invalid poke durations"]},{"name":"Data selection & alignment","tests":["First two trials","Last two trials","Combined limits reject insufficient retained trials","Combined limits allow incomplete when requested","Circadian start alignment","Circadian end alignment","End-aligned 24h interval","Short recordings default to no synchronization","Multiday recordings default to clock synchronization","Mixed durations protect short recordings","Empty analysis identifies alignment problem","Empty analysis identifies trial window problem"]},{"name":"Quality control","tests":["RTC detects backward timestamps","RTC detects invalid timestamps","RTC QC enabled by default","RTC QC opt-out"]},{"name":"Metadata matching & numeric fields","tests":["Metadata exact path wins","Metadata rejects substring ID","Metadata accepts delimited ID","Metadata flags duplicate basename","Metadata numeric exponent","Metadata blank is missing","Metadata nonnumeric rejected"]},{"name":"Bandit behavior","tests":["Pre-reversal accuracy","Win-stay and lose-shift","No rich-side accuracy undefined"]},{"name":"PR1 demand & breakpoints","tests":["PR1 excludes unfinished final run","PR1 completed breakpoint median","PR1 completed run count","PR1 no completed blocks","PR1 no completed breakpoint","PR1 multiple completed blocks","PR1 segment transition is not a completed block","PR1 fit requires three prices","PR1 fit recovers synthetic midpoint"]},{"name":"Circadian analysis","tests":["Meal spanning hourly boundary","Circadian accuracy pooled by trials","Circadian zero-event observed hour","Circadian excessive span guarded"]},{"name":"Meal analysis & grazing","tests":["Meal detection and grazing","Meal no pellets undefined fraction","Meal cutoff separates events","Meal segment boundary separates events"]},{"name":"Statistics & multiple comparisons","tests":["BH single test","BH known reference values","BH preserves order and ties","BH ignores invalid p-values","BH zero and one","BH empty input","Correlation perfect positive","Correlation perfect negative slope","Correlation constant metric rejected","Correlation insufficient observations","Correlation reference p-value"]},{"name":"Principal component analysis","tests":["PCA variance explained","PCA orthogonal scores","PCA wide matrix supported","PCA constant metric rejected","PCA collinear components rejected"]},{"name":"Session files & PDF export","tests":["VIZ session recording round-trip","VIZ invalid format rejected","VIZ version matches displayed release","Vector PDF converter loaded"]}];
 const listed=new Set(categories.flatMap(c=>c.tests));const unlisted=results.filter(r=>!listed.has(r.Test));if(unlisted.length)categories.push({name:'Additional validation tests',tests:unlisted.map(r=>r.Test)});
 const lookup=new Map(results.map(r=>[r.Test,r])),ordered=[],entries=[];
 for(const category of categories){
  const matches=category.tests.map(name=>lookup.get(name)).filter(Boolean);
  if(!matches.length)continue;
  const section=document.createElement('section');section.className='validation-category';section.hidden=true;
  const heading=document.createElement('h3');heading.className='validation-category-heading';heading.textContent=category.name;
  const count=document.createElement('span');count.className='validation-category-count';count.textContent='0 / '+matches.length+' passed';heading.appendChild(count);section.appendChild(heading);
  const content=document.createElement('div');content.innerHTML=table(matches);section.appendChild(content);output.appendChild(section);
  const rows=Array.from(content.querySelectorAll('tbody tr'));rows.forEach(tr=>tr.hidden=true);
  const group={section,count,passed:0,failed:0,total:matches.length};
  matches.forEach((result,i)=>{ordered.push({Category:category.name,...result});entries.push({result,tr:rows[i],group})});
 }
 let passed=0,failed=0;
 for(let i=0;i<entries.length;i++){
  await delay(30);
  if(run!==validationRun||!dialog.open)return;
  const {result,tr,group}=entries[i],pass=result.Status==='PASS';
  group.section.hidden=false;
  if(pass){passed++;group.passed++}else{failed++;group.failed++}
  if(tr){tr.hidden=false;tr.classList.add(pass?'validation-pass':'validation-fail');
   if(!window.matchMedia('(prefers-reduced-motion: reduce)').matches&&tr.animate)tr.animate([{opacity:0,transform:'translateY(4px)'},{opacity:1,transform:'translateY(0)'}],{duration:100,easing:'ease-out'});
  }
  group.count.textContent=group.passed+' / '+group.total+' passed'+(group.failed?' · '+group.failed+' failed':'');
  group.count.classList.toggle('validation-category-fail',group.failed>0);
  group.count.classList.toggle('validation-category-pass',group.passed===group.total);
  summary.textContent=(i+1)+' of '+entries.length+' completed · '+passed+' passed · '+failed+' failed';
 }
 summary.textContent=passed+' of '+results.length+' tests passed · '+version;
 download.onclick=()=>save('FEDViz_validation',ordered.map(r=>({Version:version,...r})));
 download.disabled=false;
}
$('validationDialog').addEventListener('close',()=>{validationRun++});
// Dismiss on a backdrop click, but not when dragging from within the dialog.
{const dialog=$('validationDialog');let backdropDown=false;const outside=e=>{const r=dialog.getBoundingClientRect();return e.target===dialog&&(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)};dialog.addEventListener('pointerdown',e=>{backdropDown=outside(e)});dialog.addEventListener('click',e=>{if(backdropDown&&outside(e))dialog.close();backdropDown=false});}

bind('runValidation',showValidation);
bind('saveSession',saveVizSession);
bind('loadSession',()=>$('vizInput').click());
$('vizInput').onchange=async e=>{const f=e.target.files[0];e.target.value='';await loadVizSession(f)};

$('uploadAbsoluteTime').onchange=()=>{savePreferences();uploadPelletPreview()};
restorePreferences();
bind('resetSettings',resetPreferences);
// Save analysis preferences separately from the last-dataset cache.
for(const event of ['change','input','click'])document.addEventListener(event,e=>{
 if(e.target instanceof HTMLInputElement||e.target instanceof HTMLSelectElement){if(e.target.type!=='file')queueMicrotask(savePreferences)}
});
window.addEventListener('pagehide',savePreferences);
render();
