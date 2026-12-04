// FEDViz — behavioral variability, learning dynamics and meal microstructure.
// All scalar summaries use one recording per point. Group traces average recordings.
const dynamicsGap=8*3600000;
function dynamicsSD(a){if(a.length<2)return NaN;const m=mean(a);return Math.sqrt(a.reduce((s,v)=>s+(v-m)**2,0)/(a.length-1))}
function dynamicsCV(a){const m=mean(a);return a.length>=5&&m>0?dynamicsSD(a)/m:NaN}
function dynamicsBurst(a){const cv=dynamicsCV(a);return finite(cv)?(cv-1)/(cv+1):NaN}
function dynamicsSegments(rows){
 const out=[];let run=[],prev=null;
 for(const r of rows){
  if(!finite(r.t)){if(run.length)out.push(run);run=[];prev=null;continue}
  if(prev&&(r.concat!==prev.concat||r.e==='Startup'||r.t<prev.t||r.t-prev.t>dynamicsGap)){if(run.length)out.push(run);run=[]}
  run.push(r);prev=r;
 }if(run.length)out.push(run);return out;
}
function dynamicsPellets(rows){const taken=new Set(rows.filter(r=>r.e==='PelletTaken').map(r=>r.concat));return r=>r.e===(taken.has(r.concat)?'PelletTaken':'Pellet')}
function dynamicsPoke(r){return choice(r)||r.e==='Poke'}
function dynamicsIntervals(segments,predicate){
 const out=[];for(const rows of segments){let prev=null;for(const r of rows){if(!predicate(r))continue;if(prev!==null&&r.t>prev)out.push((r.t-prev)/1000);prev=r.t}}return out;
}
function dynamicsFano(segments,predicate,minutes){
 const w=minutes*60000,counts=[];
 for(const rows of segments){const start=rows[0].t,n=Math.floor((rows.at(-1).t-start)/w);if(n<=0)continue;
  // Avoid unbounded allocation for malformed dates; segments split at gaps.
  if(n>527040)return NaN;
  const bins=Array(n).fill(0);for(const r of rows){const i=Math.floor((r.t-start)/w);if(i<n&&predicate(r))bins[i]++}for(const b of bins)counts.push(b);
 }
 const m=mean(counts);return counts.length>=10&&m>0?dynamicsSD(counts)**2/m:NaN;
}
function dynamicsEntropy(a){const n=a.length;if(n<10)return NaN;const p=a.filter(r=>r.e==='Right').length/n;return p===0||p===1?0:-p*Math.log2(p)-(1-p)*Math.log2(1-p)}
function variabilityRecord(f){
 const seg=dynamicsSegments(f.rows),pellet=dynamicsPellets(f.rows),poke=dynamicsPoke;
 const ipi=secondsOK(f)?dynamicsIntervals(seg,pellet):[],ipp=secondsOK(f)?dynamicsIntervals(seg,poke):[];
 return {IPI_CV:dynamicsCV(ipi),Poke_interval_CV:dynamicsCV(ipp),IPI_burstiness:dynamicsBurst(ipi),Poke_burstiness:dynamicsBurst(ipp),Choice_entropy_bits:dynamicsEntropy(f.rows.filter(choice)),Meal_size_CV:secondsOK(f)?dynamicsCV(seg.flatMap(rows=>mealData({...f,rows}).meals.map(a=>a.length))):NaN,IPI_n:ipi.length,Poke_interval_n:ipp.length,...Object.fromEntries([1,5,15,60].flatMap(m=>[['Pellet_Fano_'+m+'min',dynamicsFano(seg,pellet,m)],['Poke_Fano_'+m+'min',dynamicsFano(seg,poke,m)]]))};
}
function dynamicsGroups(records){
 const groups=[];for(const g of uniqueGroups(records.map(o=>o.f),gx))for(const h of uniqueGroups(records.filter(o=>group(o.f,gx)===g).map(o=>o.f),gh)){
  const a=records.filter(o=>group(o.f,gx)===g&&group(o.f,gh)===h);if(a.length)groups.push({name:gh?g+' | '+h:g,g,h,a});
 }return groups;
}
function dynamicsScalar(id,records,key,label,extra={}){
 const gs=dynamicsGroups(records),data=[],ticks=[],names=[];
 for(const [i,o] of gs.entries()){const a=o.a.filter(r=>finite(r.v[key]));if(!a.length)continue;ticks.push(i);names.push(esc(o.name)+'<br>n='+a.length);
  data.push({type:'bar',x:[i],y:[mean(a.map(r=>r.v[key]))],marker:{color:color(o.g)},opacity:.4,showlegend:false});
  data.push({type:'scatter',mode:'markers',x:a.map((_,j)=>i+((j*.61803399)%1-.5)*.25),y:a.map(r=>r.v[key]),text:a.map(r=>esc(r.f.name)),marker:{color:color(o.g),size:8,opacity:.75},showlegend:false,hovertemplate:'%{text}<br>%{y:.3g}<extra></extra>'});
 }
 const test=recordingGroupTest(records.map(r=>({y:r.v[key],f:[group(r.f,gx),group(r.f,gh)]})));plot(id,data,'',label,{height:300,margin:{l:65,r:15,t:test?(test.p<.05?62:48):20,b:65},xaxis:{tickmode:'array',tickvals:ticks,ticktext:names,showgrid:false,automargin:true},...extra,annotations:barTestAnnotations(test,false)});
}
function dynamicsCurve(id,records,x,get,labelX,labelY,extra={}){
 const {shadedCI=false,...layout}=extra,traces=[];
 for(const [i,o] of dynamicsGroups(records).entries()){
  const samples=x.map((v,j)=>o.a.map(r=>get(r,v,j)).filter(finite)),n=samples.map(a=>a.length);
  if(!n.some(Boolean))continue;
  if(shadedCI){const ci=samples.map(a=>a.length>1?jStat.studentt.inv(.975,a.length-1)*dynamicsSD(a)/Math.sqrt(a.length):NaN),rgb=color(o.g).match(/^#([0-9a-f]{6})$/i),fill=rgb?'rgba('+[0,2,4].map(i=>parseInt(rgb[1].slice(i,i+2),16)).join(',')+',0.18)':'rgba(128,128,128,.18)';for(const sign of [-1,1])traces.push({type:'scatter',mode:'lines',x,y:samples.map((a,i)=>finite(ci[i])?mean(a)+sign*ci[i]:null),line:{width:0},showlegend:false,hoverinfo:'skip',connectgaps:false,...(sign===1?{fill:'tonexty',fillcolor:fill}:{})})}
  traces.push({type:'scatter',mode:'lines+markers',x,y:samples.map(a=>a.length?mean(a):null),customdata:n,name:o.name+' (n≤'+Math.max(...n)+')',line:{color:color(o.g),dash:['solid','dash','dot','dashdot'][gh?uniqueGroups(records.map(r=>r.f),gh).indexOf(o.h)%4:0]},marker:{size:4},connectgaps:false,error_y:{type:'data',array:samples.map(a=>a.length>1?dynamicsSD(a)/Math.sqrt(a.length):null),visible:!shadedCI},hovertemplate:'%{x}<br>%{y:.3g}<br>n=%{customdata}<extra>%{fullData.name}</extra>'});
 }
 plot(id,traces,labelX,labelY,{height:330,margin:{l:65,r:20,t:40,b:65},legend:{orientation:'h',x:.5,xanchor:'center',y:1.04,yanchor:'bottom'},...layout});
}
const dynamicsGrid=(ids)=>'<div class="dashboard-grid">'+ids.map(id=>'<div class="mini-card">'+plotDiv(id)+'</div>').join('')+'</div>';
const variabilityScalars=[['IPI_CV','Interpellet interval CV'],['Poke_interval_CV','Interpoke interval CV'],['IPI_burstiness','Pellet burstiness'],['Poke_burstiness','Poke burstiness'],['Choice_entropy_bits','Left/right choice entropy (bits)'],['Meal_size_CV','Meal size CV']];
function variabilityView(fs){
 const records=fs.map(f=>({f,v:variabilityRecord(f)})),bad=fs.filter(f=>!secondsOK(f)).length;
 $('summary').textContent=fs.length+' recordings'+(bad?' · '+bad+' lack second-resolution timestamps':'');
 $('body').innerHTML='<h2>Timing and variability</h2>'+dynamicsGrid(variabilityScalars.filter(([k])=>records.some(r=>finite(r.v[k]))).map(([k])=>'var_'+k))+'<h2>Activity dispersion</h2>'+dynamicsGrid(['varPelletFano','varPokeFano'])+'<details><summary>Methods</summary><p>CV = sample SD / mean; burstiness = (CV − 1)/(CV + 1). Positive intervals only, at least five per recording. Choice entropy uses at least 10 left/right choices (0 = one side, 1 = equal use; not sequence entropy). Fano factor = sample variance / mean of counts in ≥10 complete bins, including zero-event bins. Bins and intervals do not cross startup, concatenation, backward timestamps or gaps >8 h. PelletTaken preferred where available. Curves show recording means ± SEM; n varies by bin size. Meal size CV uses current meal settings and ≥5 meals.</p></details>';
 for(const [k,label] of variabilityScalars)if($('var_'+k))dynamicsScalar('var_'+k,records,k,label);
 for(const [id,prefix,label] of [['varPelletFano','Pellet','Pellet count Fano factor'],['varPokeFano','Poke','Poke count Fano factor']])dynamicsCurve(id,records,[1,5,15,60],(r,m)=>r.v[prefix+'_Fano_'+m+'min'],'Bin duration (min)',label,{xaxis:{type:'log',tickvals:[1,5,15,60],title:'Bin duration (min)'},shapes:[{type:'line',xref:'paper',x0:0,x1:1,y0:1,y1:1,line:{dash:'dash',color:'#999'}}]});
}
function saveVariabilityMetrics(fs){save('FEDViz_variability',fs.map(f=>({...summary(f),...variabilityRecord(f),Meal_gap_s:mealGap,Meal_minimum_pellets:mealMinimum})))}
let dynamicsWindow=30,dynamicsCriterion=80,dynamicsPeakWindow=5;
// Same pre-reversal accuracy definition as PeakAccuracy: ten choices before the forced final choice.
function rollingPreReversalAccuracy(rows,window=dynamicsPeakWindow){
 const values=rev(rows,11).map(v=>mean(v.slice(0,10))),rolling=[];let sum=0;
 for(let i=0;i<values.length;i++){sum+=values[i];if(i>=window)sum-=values[i-window];rolling.push(i+1>=window?sum/window:null)}
 return {values,rolling};
}
let learningBinTrials=150;
function learningProgress(values,bin=learningBinTrials){
 const bins=Array.from({length:Math.floor(values.length/bin)},(_,i)=>mean(values.slice(i*bin,(i+1)*bin)));
 const n=bins.length,mid=(n-1)/2,den=n*(n*n-1)/12;
 return {values:bins,index:n>=2?100*bins.reduce((s,v,i)=>s+(i-mid)*v,0)/den:NaN};
}
function learningRecord(f,window=dynamicsWindow,criterion=dynamicsCriterion){
 const a=trials(f.rows),rolling=[],blocks=[],validChoices=[];let history=[],sum=0,previous=null,block=null,ordinal=0;
 for(const r of a){
  const valid=finite(r.t)&&['Left','Right'].includes(r.rich)&&['Left','Right'].includes(r.e)&&!r.probConflict;
  const boundary=previous&&(r.concat!==previous.concat||!finite(r.t)||!finite(previous.t)||r.t<previous.t||r.t-previous.t>dynamicsGap);
  if(boundary||!valid){history=[];sum=0;block=null}
  if(!valid){previous=r;continue}
  const correct=+(r.e===r.rich);validChoices.push(correct);ordinal++;history.push(correct);sum+=correct;if(history.length>window)sum-=history.shift();
  rolling[ordinal-1]=history.length===window?sum/window:null;
  if(block&&r.rich!==block.side){block={side:r.rich,values:[]};blocks.push(block)}
  if(!block)block={side:r.rich,values:[]};
  block.values.push(correct);previous=r;
 }
 const eligible=blocks.filter(b=>b.values.length>=window),hits=eligible.map(b=>{let s=0;for(let i=0;i<b.values.length;i++){s+=b.values[i];if(i>=window)s-=b.values[i-window];if(i>=window-1&&s/window>=criterion/100)return i+1}return NaN});
 const reached=hits.filter(finite),first=rolling.findIndex(v=>finite(v)&&v>=criterion/100);
 const peak=rollingPreReversalAccuracy(f.rows),progress=learningProgress(validChoices);
 return {rolling,blocks,eligible,hits,peak,progress,v:{Learning_index_pp_per_100_trials:progress.index*100/learningBinTrials,Learning_bin_trials:learningBinTrials,Learning_progress_bins:progress.values.length,Learning_progress_early_accuracy:progress.values[0]??NaN,Learning_progress_late_accuracy:progress.values.at(-1)??NaN,Learning_peak_window_reversals:dynamicsPeakWindow,Learning_peak_eligible_reversals:peak.values.length,Learning_last_rolling_peak_accuracy:peak.rolling.at(-1)??NaN,Learning_valid_trials:ordinal,Learning_first_criterion_trial:first>=0?first+1:NaN,Learning_reversals:blocks.length,Learning_eligible_reversals:eligible.length,Learning_criterion_reached:reached.length,Learning_criterion_pct:eligible.length?100*reached.length/eligible.length:NaN,Learning_trials_to_criterion:mean(reached),Learning_early_accuracy:ordinal>=window?mean(validChoices.slice(0,window)):NaN,Learning_late_accuracy:ordinal>=window?mean(validChoices.slice(-window)):NaN}};
}
function learningCohort(records){
 const groups=dynamicsGroups(records),max=Math.max(0,...records.map(r=>r.progress.values.length));let cutoff=0;
 for(let n=2;n<=max;n++){if(!groups.length||!groups.every(g=>g.a.filter(r=>r.progress.values.length>=n).length>=Math.max(2,Math.ceil(g.a.length*.5))))break;cutoff=n}
 for(const r of records){const a=r.progress.values,n=cutoff,eligible=n>=2&&a.length>=n,mid=(n-1)/2,den=n*(n*n-1)/12;r.v.Learning_index_pp_per_100_trials=eligible?10000/learningBinTrials*a.slice(0,n).reduce((s,v,i)=>s+(i-mid)*v,0)/den:NaN;r.v.Learning_progress_bins=eligible?n:0;r.v.Learning_progress_early_accuracy=eligible?a[0]:NaN;r.v.Learning_progress_late_accuracy=eligible?a[n-1]:NaN;r.v.Learning_common_trials=n*learningBinTrials;}
 return {cutoff,included:records.filter(r=>finite(r.v.Learning_index_pp_per_100_trials))};
}
function learningView(fs){
 fs=fs.filter(isBandit);
 const records=fs.map(f=>({f,...learningRecord(f)})),max=Math.max(0,...records.map(r=>r.rolling.length)),maxBlocks=Math.max(0,...records.map(r=>r.blocks.length));
 $('summary').textContent=fs.length+' bandit recordings';
 $('body').innerHTML='<h2>Learning across trials</h2><div class="meal-controls">'+rangeControl('learnBinTrials','Trials per bin',25,300,learningBinTrials,25)+'</div>'+dynamicsGrid(['learnRolling','learnIndex'])+'<div id="learnCoverage" class="stats-compact-note"></div><div class="grid2 meal-controls">'+rangeControl('learnWindow','Rolling window (trials)',10,100,dynamicsWindow,5)+rangeControl('learnCriterion','Accuracy criterion (%)',50,100,dynamicsCriterion,5)+'</div><h2>Performance across reversals</h2>'+dynamicsGrid(['learnBlockAccuracy','learnCriterionPct','learnCriterionTrials','learnFirstCriterion'])+'<details><summary>Methods</summary><p>Learning curve: consecutive complete bins of the selected number of choices; incomplete final bins are omitted. Learning Index = linear slope across the common window (percentage points per 100 choices), requiring at least two bins. The common window is the longest complete-bin window retaining at least half and at least two recordings in every group. Only recordings completing that window contribute to either graph; dotted lines show the mean individual linear fits. Sample size is constant across bins. Positive values indicate improvement. This measures improvement across the task, including reversals, not initial acquisition alone. Accuracy is choice of the higher-probability port, not reward receipt. Unknown or conflicting target labels are skipped. Rolling windows reset at recording boundaries, invalid labels and gaps >8 h. Reversal curves use the first 10 choices following each observed change of high-probability port (≥10 required). Criterion uses the selected rolling window within each reversal; blocks shorter than the window are ineligible. Trials-to-criterion includes successful blocks only; interpret with the criterion success percentage. Means ± 95% t confidence intervals across recordings, no extrapolation.</p></details>';
 for(const [id,set] of [['learnBinTrials',v=>learningBinTrials=v],['learnWindow',v=>dynamicsWindow=v],['learnCriterion',v=>dynamicsCriterion=v]]){$(id).oninput=e=>$(id+'Value').textContent=e.target.value;$(id).onchange=e=>{set(+e.target.value);savePreferences();dashboard()}}
 const chance={type:'line',xref:'paper',x0:0,x1:1,y0:.5,y1:.5,line:{color:'#999',dash:'dash'}},threshold={...chance,y0:dynamicsCriterion/100,y1:dynamicsCriterion/100,line:{color:'#999',dash:'dot'}};
 const {cutoff,included}=learningCohort(records),bin=learningBinTrials,labels=Array.from({length:cutoff},(_,i)=>(i+1)*bin);
 const bounds=[.5];for(const g of dynamicsGroups(included))for(let j=0;j<labels.length;j++){const a=g.a.map(r=>r.progress.values[j]).filter(finite);if(!a.length)continue;const m=mean(a),ci=a.length>1?jStat.studentt.inv(.975,a.length-1)*dynamicsSD(a)/Math.sqrt(a.length):0;bounds.push(m-ci,m+ci)}
 const fits=dynamicsGroups(included).map(g=>{const slope=mean(g.a.map(r=>r.v.Learning_index_pp_per_100_trials))/10000,center=(cutoff+1)*bin/2,y=mean(g.a.map(r=>mean(r.progress.values.slice(0,cutoff))));const y0=y+slope*(bin-center),y1=y+slope*(cutoff*bin-center);bounds.push(y0,y1);return {type:'line',xref:'x',yref:'y',x0:bin,x1:cutoff*bin,y0,y1,line:{color:color(g.g),dash:'dot',width:2},opacity:.8}});
 const learningRange=[Math.max(0,Math.floor((Math.min(...bounds)-.025)*10)/10),Math.min(1,Math.ceil((Math.max(...bounds)+.025)*10)/10)];
 dynamicsCurve('learnRolling',included,labels,(r,k,j)=>r.progress.values[j],'Valid choices (bin end)','Accuracy',{shadedCI:true,xaxis:{title:'Valid choices (bin end)',type:'linear',tickmode:'auto',nticks:6},yaxis:{title:'Accuracy',range:learningRange},shapes:[chance,...fits]});
 dynamicsScalar('learnIndex',included,'Learning_index_pp_per_100_trials','Learning Index',{shapes:[{...chance,y0:0,y1:0}]});
 $('learnCoverage').textContent=(cutoff?'Common window: '+cutoff*bin+' trials · ':'No common window with sufficient data · ')+included.length+' of '+records.length+' recordings. '+dynamicsGroups(records).map(g=>g.name+': '+g.a.filter(r=>finite(r.v.Learning_index_pp_per_100_trials)).length+'/'+g.a.length).join(' · ');
 const bstep=Math.max(1,Math.ceil(maxBlocks/200)),bx=[];for(let i=1;i<=maxBlocks;i+=bstep)bx.push(i);
 dynamicsCurve('learnBlockAccuracy',records,bx,(r,i)=>{const b=r.blocks[i-1];return b&&b.values.length>=10?mean(b.values.slice(0,10)):NaN},'Reversal number','First 10 choices: accuracy',{shadedCI:true,yaxis:{title:'Accuracy',range:[0,1]},shapes:[chance]});
 dynamicsScalar('learnCriterionPct',records,'Learning_criterion_pct','Reversals reaching criterion (%)',{yaxis:{title:'Reversals reaching criterion (%)',range:[0,100]}});
 dynamicsScalar('learnCriterionTrials',records,'Learning_trials_to_criterion','Trials to criterion (successful reversals)');
 dynamicsScalar('learnFirstCriterion',records,'Learning_first_criterion_trial','First criterion trial');
}
function saveLearningMetrics(fs){const records=fs.filter(isBandit).map(f=>({f,...learningRecord(f)}));learningCohort(records);save('FEDViz_learning',records.map(r=>({...summary(r.f),...r.v,Learning_window_trials:dynamicsWindow,Learning_criterion_pct_setting:dynamicsCriterion})))}
// Within-recording OLS: subsequent interval (min) versus meal size (pellets).
let satietyMode='absolute';
function mealSatietyFit(pairs,meals=[],mode=satietyMode){
 const m=Math.max(2,mealMinimum),valid=pairs.filter(p=>finite(p.gap)&&p.gap>0&&finite(p.size)),avg=mean(meals.map(a=>a.length)),typical=median(valid.map(p=>p.gap)),normalized=mode==='normalized';
 const bins=[[],[],[]];
 for(const p of valid){if(normalized){if(!(avg>0&&typical>0))continue;const ratio=p.size/avg;bins[ratio<.85?0:ratio<=1.15?1:2].push(100*p.gap/typical)}else bins[p.size===m?0:p.size===m+1?1:2].push(p.gap)}
 const counts=bins.map(a=>a.length),values=bins.map(a=>a.length>=3?median(a):NaN);
 // Equal spacing of ordered categories: OLS slope is (large-small)/2.
 // Require all three bins for normalized curves and index; never split tied sizes.
 const index=values.every(finite)?(values.at(-1)-values[0])/2:NaN;
 return {values,counts,index,avg,typical};
}
function microstructureRecord(f){
 const seg=dynamicsSegments(f.rows),meals=[],pairs=[],within=[];if(secondsOK(f))for(const rows of seg){
  const data=mealData({...f,rows}),runs=data.meals||[];meals.push(...runs);
  for(const a of runs)for(let j=1;j<a.length;j++){const dt=(a[j]-a[j-1])/1000;if(dt>0)within.push({position:j,dt})}
  // Interior meals are less vulnerable to observation-window censoring.
  for(let i=1;i<runs.length-1;i++){const a=runs[i],next=runs[i+1],gap=(next[0]-a.at(-1))/60000;if(gap>0)pairs.push({size:a.length,gap})}
 }
 const rates=meals.filter(a=>a.length>=2&&a.at(-1)>a[0]).map(a=>60*(a.length-1)/((a.at(-1)-a[0])/1000));
 const satiety=mealSatietyFit(pairs,meals),absolute=mealSatietyFit(pairs,meals,'absolute'),normalized=mealSatietyFit(pairs,meals,'normalized');
 return {f,meals,pairs,within,satiety,v:{Meal_satiety_index_min_per_bin:absolute.index,Meal_satiety_small_interval_min:absolute.values[0],Meal_satiety_medium_interval_min:absolute.values[1],Meal_satiety_large_interval_min:absolute.values[2],Meal_satiety_small_n:absolute.counts[0],Meal_satiety_medium_n:absolute.counts[1],Meal_satiety_large_n:absolute.counts[2],Meal_satiety_normalized_index_pct_per_bin:normalized.index,Meal_satiety_normalized_small_pct:normalized.values[0],Meal_satiety_normalized_medium_pct:normalized.values[1],Meal_satiety_normalized_large_pct:normalized.values[2],Meal_satiety_normalized_small_n:normalized.counts[0],Meal_satiety_normalized_medium_n:normalized.counts[1],Meal_satiety_normalized_large_n:normalized.counts[2],Meal_mean_size_microstructure:mean(meals.map(a=>a.length)),Meal_size_CV:dynamicsCV(meals.map(a=>a.length)),Meal_within_rate_per_min:mean(rates),Meal_intermeal_interval_min:mean(pairs.map(p=>p.gap)),Meal_satiety_ratio_min_per_pellet:mean(pairs.map(p=>p.gap/p.size)),Meal_microstructure_meals:meals.length,Meal_intermeal_pairs:pairs.length}};
}
function mealMicrostructure(fs){
 const records=fs.filter(secondsOK).map(microstructureRecord),container=document.createElement('section');container.id='mealMicrostructure';
 container.innerHTML='<h2>Meal microstructure</h2>'+dynamicsGrid(['mealSizeDist','mealWithinCurve'])+'<div class="actions" id="satietyControls"></div>'+dynamicsGrid(['mealSatietyScatter','mealSatietySlope'])+'<details><summary>Methods</summary><p>Uses the selected meal interval and minimum size. Microstructure excludes intervals across startup, concatenation, backward timestamps and gaps >8 h. Size distribution weights each recording equally and shows mean ± 95% t confidence intervals. Mean meal size is the average pellet count across qualifying meals within each recording. First and last meals in each segment are not index meals; the final meal may serve as the next onset. Absolute: minimum-sized, minimum + 1, and minimum + 2 or more pellets; index = slope of median subsequent intervals (min/bin). Normalized: meal size divided by the recording mean; small &lt;85%, medium 85–115%, large &gt;115%. Subsequent intervals are expressed as % of the recording median eligible interval. Index = slope across the three equally spaced ordered categories (percentage points/bin). All bins require ≥3 eligible pairs; tied sizes remain together. Both plots use the same eligible recordings. Curves show group means ± 95% t confidence intervals. Medians reduce the influence of unusually long gaps; no recordings are excluded based on the index value. This exploratory association is not a direct measure of physiological satiety and may reflect time of day, activity or grazing. </p></details>';
 $('body').append(container);
 const maxSize=Math.max(0,...records.map(r=>r.meals.reduce((m,a)=>Math.max(m,a.length),0))),cap=Math.min(maxSize,50),minimum=Math.max(2,mealMinimum),x=Array.from({length:Math.max(0,cap-minimum+1)},(_,i)=>i+minimum);
 const meanMarkers=dynamicsGroups(records).map((g,i)=>{const values=g.a.map(r=>r.v.Meal_mean_size_microstructure).filter(finite);return {g,i,m:mean(values)}}).filter(o=>finite(o.m));
 const meanShapes=meanMarkers.map(({g,m})=>({type:'line',xref:'x',yref:'paper',x0:Math.min(50,m),x1:Math.min(50,m),y0:0,y1:.88,line:{color:color(g.g),width:1.2,dash:'dot'},opacity:.55}));
 const meanNotes=meanMarkers.map(({g,i,m})=>({xref:'paper',yref:'paper',x:.98,y:.93-i*.055,xanchor:'right',yanchor:'top',showarrow:false,text:esc(g.name)+': mean '+m.toFixed(2)+' pellets',font:{size:11,color:color(g.g)},opacity:.8}));
 dynamicsCurve('mealSizeDist',records,x,(r,k)=>r.meals.length?100*r.meals.filter(a=>k===50?a.length>=50:a.length===k).length/r.meals.length:NaN,cap===50?'Meal size (pellets; 50 = ≥50)':'Meal size (pellets)','Meals (%)',{shadedCI:true,xaxis:{title:cap===50?'Meal size (pellets; 50 = ≥50)':'Meal size (pellets)',type:'log',range:[Math.log10(minimum-.15),Math.log10(Math.max(minimum+.5,cap+.5))],tickmode:'array',tickvals:[...new Set([minimum,3,4,5,6,8,10,15,20,30,40,50])].filter(k=>k>=minimum&&k<=Math.max(minimum,cap)).sort((a,b)=>a-b),showgrid:false},yaxis:{title:'Meals (%)',rangemode:'tozero',showgrid:false},shapes:meanShapes,annotations:meanNotes});
 dynamicsScalar('mealWithinCurve',records,'Meal_mean_size_microstructure','Mean meal size (pellets)',{yaxis:{title:'Mean meal size (pellets)',rangemode:'tozero',showgrid:false}});
 const normalized=satietyMode==='normalized',labels=normalized?['Small<br>(&lt;85%)','Medium<br>(85–115%)','Large<br>(&gt;115%)']:['Small<br>('+minimum+' pellets)','Medium<br>('+(minimum+1)+' pellets)','Large<br>(≥'+(minimum+2)+' pellets)'],satietyRecords=records.filter(r=>finite(r.satiety.index)),intervalLabel=normalized?'Median interval (%)':'Median subsequent interval (min)',indexLabel='Satiety Index';
 const controls=$('satietyControls');controls.innerHTML='<label>Satiety analysis <select id="satietyMode"><option value="absolute">Absolute</option><option value="normalized">Relative</option></select></label>';$('satietyMode').value=satietyMode;$('satietyMode').onchange=e=>{satietyMode=e.target.value;savePreferences();dashboard()};
 dynamicsCurve('mealSatietyScatter',satietyRecords,labels,(r,k,j)=>r.satiety.values[j],normalized?'Relative meal size (% of mean)':'Meal size (pellets)',intervalLabel,{shadedCI:true,xaxis:{title:normalized?'Relative meal size (% of mean)':'Meal size (pellets)',type:'category',categoryorder:'array',categoryarray:labels},yaxis:{title:intervalLabel,rangemode:'tozero'}});
 dynamicsScalar('mealSatietySlope',satietyRecords,normalized?'Meal_satiety_normalized_index_pct_per_bin':'Meal_satiety_index_min_per_bin',indexLabel,{shapes:[{type:'line',xref:'paper',x0:0,x1:1,yref:'y',y0:0,y1:0,line:{color:'#999',dash:'dash',width:1}}]});
 const coverage=document.createElement('p');coverage.style.cssText='font-size:11px;color:var(--mute);margin:4px 0';coverage.textContent=satietyRecords.length+' of '+records.length+' recordings eligible (≥3 meals per bin). '+dynamicsGroups(records).map(g=>g.name+': '+g.a.filter(r=>finite(r.satiety.index)).length+'/'+g.a.length).join(' · ');$('mealSatietySlope').after(coverage);

}
function mealAnalysisWithMicrostructure(fs){mealAnalysis(fs);mealMicrostructure(fs);for(const id of ['mealGap','mealMinimum']){const el=$(id);el.onchange=e=>{const v=+e.target.value;if(!finite(v)||v<=0)return;if(id==='mealGap')mealGap=Math.round(v*60);else mealMinimum=Math.round(v);dashboard()}}}

