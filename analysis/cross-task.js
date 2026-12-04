// Cross-task beta: one observation per explicitly identified mouse.
let crossTaskMode='Correlations',crossTaskPicked=null,crossTaskPair=null,crossTaskData=null,crossTaskSelected=null;
function crossSelectedTasks(){const options=crossTaskProtocols();return crossTaskSelected===null?options:options.filter(p=>crossTaskSelected.has(p))}
function toggleCrossTask(task){if(!crossTaskProtocols().includes(task))return;if(crossTaskSelected===null)crossTaskSelected=new Set(crossTaskProtocols());if(crossTaskSelected.has(task))crossTaskSelected.delete(task);else crossTaskSelected.add(task);render()}
function crossTaskProtocols(){return [...protocolCounts().keys()].filter(p=>['BEAM','FR1','PR1','FREE_FEED'].includes(p)||(/^Bandit/i.test(p)&&(!p.startsWith('Bandit mixed')||approvedMixed.has(p)))).sort((a,b)=>a.localeCompare(b,undefined,{numeric:true}))}
function crossMouseID(f){const m=String(f.meta.Mouse_ID||'').trim(),id=String(f.meta.id||'').trim();return m&&m!==f.generatedMouseID?m:id||''}
function crossMerge(tasks){
 const mice=new Map(),coverage=[];
 for(const {task,records,total} of tasks){const by=new Map();let missing=0,duplicates=0;
  for(const r of records){if(!r.id){missing++;continue}if(!by.has(r.id))by.set(r.id,[]);by.get(r.id).push(r)}
  let retained=0;
  for(const [id,a] of by){if(a.length!==1){duplicates++;continue}const r=a[0];if(!mice.has(id))mice.set(id,{id,groups:new Set(),tasks:new Set(),v:{},sources:{}});const m=mice.get(id);if(r.group)m.groups.add(r.group);m.tasks.add(task);m.sources[task]=r.filename;for(const [k,v] of Object.entries(r.v))if(finite(v))m.v[task+' · '+k]=v;retained++}
  coverage.push({Task:task,Loaded:total,'After QC/filters':records.length,'Unique mice':retained,'Missing explicit ID':missing,'Duplicate IDs omitted':duplicates});
 }
 const rows=[...mice.values()].map(m=>({...m,group:m.groups.size===1?[...m.groups][0]:m.groups.size>1?'Conflicting groups':'Unassigned'})).sort((a,b)=>a.id.localeCompare(b.id,undefined,{numeric:true}));
 return {rows,coverage,metrics:uniq(rows.flatMap(r=>Object.keys(r.v)))};
}
function crossTaskCollect(){
 const original={protocol:selectedProtocol,settings:captureProtocolSettings(),qc:{...qc},gx,gh,autoGroup,autoSex,view,banditSwitchMin,alignmentDatasetRows,alignmentDatasetProtocol};
 const tasks=[];
 try{for(const task of crossSelectedTasks()){
  selectedProtocol=task;
  const p=task===original.protocol?original.settings:Object.hasOwn(protocolSettings,task)?protocolSettings[task]:null;
  Object.assign(slice,sliceDefaults,p?.slice||{});Object.assign(qc,qcDefaults,{trials:p?.trials??0,hours:p?.hours??0,excludeRTC:original.qc.excludeRTC});
  gx=p?.gx||'Group';gh=p?.gh||'';autoGroup=p?.autoGroup??true;autoSex=p?.autoSex??false;circLightsOff=p?.circLightsOff??18;
  const fs=selectedFiles();if(autoGroup)gx=defaultGroup(fs);if(autoSex)gh=new Set(fs.map(f=>String(f.meta.Sex||'').trim().toLowerCase()).filter(Boolean)).size>1?'Sex':'';
  applyDefaultSynchronization(fs);view='Stats';const retained=analyzed();
  const values=task==='BEAM'?retained.map(f=>({f,v:beamStatsValues(f)})):correlationMetricRows(retained);
  const keys=new Set([...corePlotMetrics,...Object.keys(correlationExtraLabels),'BEAM_activity_Light','BEAM_activity_Dark','BEAM_inactivity_Light','BEAM_inactivity_Dark','BEAM_cosinor_mesor','BEAM_cosinor_range','BEAM_cosinor_R2']);
  tasks.push({task,total:fs.length,records:values.map(({f,v})=>({id:crossMouseID(f),group:String(f.meta.Group||'').trim(),filename:f.name,v:Object.fromEntries(Object.entries(v).filter(([k,x])=>finite(x)&&(keys.has(k)||k.startsWith('BEAM_'))&&!/peak_ZT|lights_off/.test(k)))}))});
 }}finally{selectedProtocol=original.protocol;Object.assign(slice,original.settings.slice);Object.assign(qc,original.qc);gx=original.gx;gh=original.gh;autoGroup=original.autoGroup;autoSex=original.autoSex;circLightsOff=original.settings.circLightsOff;view=original.view;banditSwitchMin=original.banditSwitchMin;alignmentDatasetRows=original.alignmentDatasetRows;alignmentDatasetProtocol=original.alignmentDatasetProtocol;invalidateMetadataMetrics();resetColorLookup()}
 return crossMerge(tasks);
}
function crossLabel(m){const i=m.indexOf(' · ');return m.slice(0,i)+' · '+axisLabel(m.slice(i+3))}
function crossTaskExport(d){save('FEDViz_cross_task_mice',d.rows.map(r=>({Mouse_ID:r.id,Group:r.group,Task_count:r.tasks.size,...Object.fromEntries(Object.entries(r.sources).map(([k,v])=>[k+' · filename',v])),...r.v})))}
function crossTaskView(){
 const d=crossTaskData=crossTaskCollect();const shared=d.rows.filter(r=>r.tasks.size>=2).length;
 $('summary').textContent=d.rows.length+' unique mice · '+shared+' matched across tasks';
 const defaults=['Total_pellets','Accuracy','Learning_index_pp_per_100_trials','MedianBreakPoint','Meal_pct_outside','BEAM_activity_Dark'];
 if(crossTaskPicked===null)crossTaskPicked=new Set(d.metrics.filter(m=>defaults.includes(m.split(' · ')[1])).slice(0,12));
 const body=$('body');body.innerHTML='<h2>Cross-task analysis <small style="color:var(--mute)">Beta</small></h2><p class="stats-compact-note">Exact Mouse_ID matching; inferred IDs and repeated IDs within a task are omitted. Each task uses its own saved filters and QC settings. Group labels use the Key Group column.</p>'+table(d.coverage)+'<div class="actions" style="margin:12px 0"><button id="crossExport">Download merged metrics CSV</button><label><input type="radio" name="crossMode" value="Correlations" '+(crossTaskMode==='Correlations'?'checked':'')+'> Correlations</label><label><input type="radio" name="crossMode" value="Discovery" '+(crossTaskMode==='Discovery'?'checked':'')+'> Discovery</label><label><input type="radio" name="crossMode" value="PCA" '+(crossTaskMode==='PCA'?'checked':'')+'> PCA</label></div><div id="crossResult"></div>';
 $('crossExport').disabled=!d.rows.length;$('crossExport').onclick=()=>crossTaskExport(d);
 body.querySelectorAll('[name="crossMode"]').forEach(b=>b.onchange=()=>{crossTaskMode=b.value;crossTaskDraw(d)});
 const panel=$('analysisFilters');panel.innerHTML='<h3>Cross-task metrics</h3><div class="actions"><button type="button" id="crossSelectAll" class="metric-bulk-action" style="font-size:11px;padding:3px 8px;background:#687585;color:#fff;border:1px solid #687585">Select all</button><button type="button" id="crossClear" class="metric-bulk-action" style="font-size:11px;padding:3px 8px;background:#687585;color:#fff;border:1px solid #687585">Clear all</button></div>'+crossSelectedTasks().map(t=>'<details open><summary>'+esc(t)+'</summary><div class="metric-scroll">'+d.metrics.filter(m=>m.startsWith(t+' · ')).map(m=>'<label><input type="checkbox" data-cross="'+d.metrics.indexOf(m)+'" '+(crossTaskPicked.has(m)?'checked':'')+'> '+esc(axisLabel(m.slice(t.length+3)))+'</label>').join('')+'</div></details>').join('');
 panel.querySelectorAll('[data-cross]').forEach(b=>b.onchange=()=>{const m=d.metrics[+b.dataset.cross];if(b.checked)crossTaskPicked.add(m);else crossTaskPicked.delete(m);crossTaskDraw(d)});
 $('crossSelectAll').onclick=()=>{for(const m of d.metrics)crossTaskPicked.add(m);panel.querySelectorAll('[data-cross]').forEach(b=>b.checked=true);crossTaskDraw(d)};
 $('crossClear').onclick=()=>{for(const m of d.metrics)crossTaskPicked.delete(m);panel.querySelectorAll('[data-cross]').forEach(b=>b.checked=false);crossTaskDraw(d)};
 crossTaskDraw(d);
}
// Greedy complete-case recovery, with a two-metric fallback if greedy removal fails.
function crossPCASelection(allRows,requested){
 const eligible=(rows,m)=>{const a=rows.map(r=>r.v[m]).filter(finite);return a.length>=3&&a.some(v=>v!==a[0])};
 const base=requested.filter(m=>eligible(allRows,m)),complete=keys=>allRows.filter(r=>keys.every(m=>finite(r.v[m])));
 let keys=[...base],rows=[],result=null;
 const tryFit=(rs,ks)=>{if(rs.length<3||ks.length<2)return null;try{return computePCA(rs.map(r=>ks.map(m=>r.v[m])))}catch(e){return null}};
 while(keys.length>=2){
  rows=complete(keys);
  if(rows.length>=3){
   const varying=keys.filter(m=>eligible(rows,m));if(varying.length<keys.length){keys=varying;continue}
   result=tryFit(rows,keys);if(result)break;
   // A rank-one matrix cannot become rank two by merely deleting complete columns.
   break;
  }
  if(keys.length===2)break;
  const candidates=keys.map(m=>({m,n:complete(keys.filter(k=>k!==m)).length,coverage:allRows.filter(r=>finite(r.v[m])).length}));
  candidates.sort((a,b)=>b.n-a.n||a.coverage-b.coverage||a.m.localeCompare(b.m));
  keys=keys.filter(m=>m!==candidates[0].m);
 }
 if(!result){
  let best=null;
  for(let i=0;i<base.length;i++)for(let j=0;j<i;j++){
   const ks=[base[j],base[i]],rs=complete(ks);if(rs.length<3||best&&rs.length<=best.rows.length)continue;
   const fit=tryFit(rs,ks);if(fit)best={keys:ks,rows:rs,result:fit};
  }
  if(best){({keys,rows,result}=best);
   // Add back any compatible columns without sacrificing the recovered cohort.
   for(const m of base)if(!keys.includes(m)&&rows.every(r=>finite(r.v[m]))&&eligible(rows,m)){
    const ks=[...keys,m],fit=tryFit(rows,ks);if(fit){keys=ks;result=fit}
   }
  }
 }
 return {keys,rows,result,dropped:requested.filter(m=>!keys.includes(m))};
}

function crossTaskDraw(d){
 const el=$('crossResult');el.querySelectorAll('.js-plotly-plot').forEach(p=>Plotly.purge(p));el.replaceChildren();
 if(crossSelectedTasks().length<2){el.textContent='Select at least two tasks to compare.';return}const ms=d.metrics.filter(m=>crossTaskPicked.has(m));if(ms.length<2){el.textContent='Select at least two metrics.';return}
 if(crossTaskMode==='Discovery'){crossDiscovery(d,ms,el);return}
 if(crossTaskMode==='PCA'){
  const {keys,rows,result:p,dropped}=crossPCASelection(d.rows,ms);
  if(!p){el.textContent='PCA unavailable: no two selected nonconstant, independent metrics share at least three complete mice.';return}
  const warning=dropped.length?'<p class="circadian-duration-warning" role="status" title="'+esc(dropped.map(crossLabel).join(' · '))+'">Warning: '+dropped.length+' of '+ms.length+' selected metrics dropped to enable PCA. <button type="button" id="crossPCADropped" style="font-size:11px">View dropped metrics</button></p>':'';
  el.innerHTML=warning+'<p class="stats-compact-note">Z-scored complete-case PCA · '+rows.length+' of '+d.rows.length+' mice · '+keys.length+' metrics.</p><div class="pca-grid">'+plotDiv('crossScores')+plotDiv('crossLoadings')+'</div><div class="actions"><button id="crossPCAScores">Download scores CSV</button><button id="crossPCALoadings">Download loadings CSV</button></div>';
  if(dropped.length)$('crossPCADropped').onclick=()=>alert('Metrics omitted from PCA:\\n\\n'+dropped.map(crossLabel).join('\\n'));
  const scores=rows.map((r,i)=>({Mouse_ID:r.id,Group:r.group,PC1:p.scores[i][0],PC2:p.scores[i][1]})),loads=keys.map((m,i)=>({Metric:m,PC1:p.components[0].weights[i],PC2:p.components[1].weights[i]})).sort((a,b)=>b.PC1**2+b.PC2**2-a.PC1**2-a.PC2**2);
  plot('crossScores',uniq(scores.map(r=>r.Group)).map(g=>{const a=scores.filter(r=>r.Group===g);return {type:'scatter',mode:'markers',name:esc(g),x:a.map(r=>r.PC1),y:a.map(r=>r.PC2),text:a.map(r=>esc(r.Mouse_ID)),marker:{color:color(g),size:8},hovertemplate:'%{text}<br>PC1 %{x:.3g} · PC2 %{y:.3g}<extra></extra>'}}),'PC1 ('+p.components[0].variance.toFixed(1)+'%)','PC2 ('+p.components[1].variance.toFixed(1)+'%)',{height:400});
  const top=loads.slice(0,8).reverse();plot('crossLoadings',['PC1','PC2'].map(k=>({type:'bar',orientation:'h',name:k,x:top.map(r=>r[k]),y:top.map(r=>esc(crossLabel(r.Metric)))})),'Loading coefficient','',{height:400,barmode:'group',margin:{l:165,r:10,t:35,b:50},yaxis:{automargin:true}});
  $('crossPCAScores').onclick=()=>save('FEDViz_cross_task_PCA_scores',scores);$('crossPCALoadings').onclick=()=>save('FEDViz_cross_task_PCA_loadings',loads);return;
 }
 const pairs=[];for(let i=1;i<ms.length;i++)for(let j=0;j<i;j++){const a=ms[j],b=ms[i],rows=d.rows.filter(r=>finite(r.v[a])&&finite(r.v[b])),fit=correlationFit(rows.map(r=>r.v[a]),rows.map(r=>r.v[b]));pairs.push({i,j,a,b,rows,fit,r:fit?Math.sign(fit.slope)*Math.sqrt(fit.r2):NaN})}
 el.innerHTML='<p class="stats-compact-note">Pearson correlations · pairwise available mice · uncorrected p-values. Select a cell to inspect.</p><div class="corr-heat-layout"><div class="corr-heat-main"><div id="crossHeat" class="corr-heat-scroll"></div><button id="crossPairsCSV">Download correlations CSV</button></div><aside class="corr-preview-side">'+plotDiv('crossScatter')+'</aside></div>';
 const t=document.createElement('table');t.className='corr-heat-table';t.style.tableLayout='fixed';const foot=t.createTFoot().insertRow();foot.append(document.createElement('th'));for(const m of ms){const th=document.createElement('th');th.textContent=crossLabel(m);th.title=m;th.style.cssText='writing-mode:vertical-rl;transform:rotate(180deg);height:130px;white-space:nowrap';foot.append(th)}
 const show=p=>{crossTaskPair=[p.a,p.b];const traces=uniq(p.rows.map(r=>r.group)).map(g=>{const a=p.rows.filter(r=>r.group===g);return {type:'scatter',mode:'markers',name:esc(g),x:a.map(r=>r.v[p.a]),y:a.map(r=>r.v[p.b]),text:a.map(r=>esc(r.id)),marker:{color:color(g),size:8},hovertemplate:'%{text}<br>%{x:.3g} · %{y:.3g}<extra></extra>'}});if(p.fit){const x=p.rows.map(r=>r.v[p.a]),lo=Math.min(...x),hi=Math.max(...x);traces.push({type:'scatter',mode:'lines',x:[lo,hi],y:[lo,hi].map(x=>p.fit.intercept+p.fit.slope*x),showlegend:false,line:{color:'#8993a1'}})}plot('crossScatter',traces,crossLabel(p.a),crossLabel(p.b),{height:400,title:{text:'n='+p.rows.length+(p.fit?' · r='+p.r.toFixed(2)+' · p '+(p.fit.p<.001?'<0.001':p.fit.p.toFixed(3)):' · insufficient variation'),font:{size:12}}})};
 for(let i=0;i<ms.length;i++){const tr=t.createTBody().insertRow(),th=document.createElement('th');th.textContent=crossLabel(ms[i]);th.title=ms[i];tr.append(th);for(let j=0;j<ms.length;j++){const td=tr.insertCell();if(j>i){td.style.visibility='hidden';continue}if(i===j){td.textContent='—';continue}const p=pairs.find(p=>p.i===i&&p.j===j),b=document.createElement('button');b.className='corr-heat-cell';b.textContent=finite(p.r)?p.r.toFixed(2):'NA';b.title='n='+p.rows.length;b.onclick=()=>show(p);if(finite(p.r)){const end=p.r<0?[53,107,176]:[182,75,75];b.style.background='rgb('+end.map(x=>Math.round(245+(x-245)*Math.abs(p.r))).join(',')+')';b.style.color=Math.abs(p.r)>.68?'white':'#182333'}td.append(b)}}
 $('crossHeat').append(t);$('crossPairsCSV').onclick=()=>save('FEDViz_cross_task_correlations',pairs.map(p=>({Metric_X:p.a,Metric_Y:p.b,n:p.rows.length,r:p.r,p:p.fit?.p??NaN,P_adjustment:'None'})));const chosen=pairs.find(p=>crossTaskPair?.[0]===p.a&&crossTaskPair?.[1]===p.b)||pairs.filter(p=>finite(p.r)).sort((a,b)=>Math.abs(b.r)-Math.abs(a.r))[0]||pairs[0];if(chosen)show(chosen);
}
