// FEDViz — analysis/meals.js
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
 finish();const meals=runs.filter(r=>r.length>=Math.max(2,mealMinimum)),n=runs.reduce((s,r)=>s+r.length,0),inside=meals.reduce((s,r)=>s+r.length,0);
 Object.assign(metrics,{Meal_count:meals.length,Meal_mean_size:mean(meals.map(r=>r.length)),Meal_mean_duration_s:mean(meals.map(r=>(r.at(-1)-r[0])/1000)),Meal_pellets_within:inside,Meal_pellets_outside:n-inside,Meal_pct_within:n?100*inside/n:NaN,Meal_pct_outside:n?100*(n-inside)/n:NaN,Meal_mean_IPI_s:mean(ipi),Meal_median_IPI_s:median(ipi)});
 return {metrics,ipi,eligible:true,runs,meals,intervals};
}
const mealCache=new WeakMap();
function cachedMealData(f){let c=mealCache.get(f.rows),key=mealGap+'|'+mealMinimum+'|'+secondsOK(f);if(!c||c.key!==key){c={key,data:mealData(f)};mealCache.set(f.rows,c)}return c.data}
function mealMetrics(f){return cachedMealData(f).metrics}
function mealAnalysis(fs,live=false){
 const good=fs.filter(secondsOK),bad=fs.filter(f=>!secondsOK(f)),metrics=picked.filter(m=>mealKeys.includes(m)),first=metrics[0];
 if(!live){$('summary').innerHTML=bad.length?'<div class="meal-warning-block"><span class="meal-warning">Warning: '+bad.length+' of '+fs.length+' files lack seconds resolution<br>and cannot be used for meal analysis.</span><span class="meal-warning-help" role="button" aria-haspopup="dialog" tabindex="0" title="FED3 timestamp data should contain MM:DD:YYYY hh:mm:ss. These files are missing the seconds information. They were likely opened and resaved in Excel. If possible, please replace them with the raw FED3 files to fix this issue." aria-label="FED3 timestamp data should contain MM:DD:YYYY hh:mm:ss. These files are missing the seconds information. They were likely opened and resaved in Excel. If possible, please replace them with the raw FED3 files to fix this issue.">?</span>'+(bad.length?'<details><summary>Files excluded from meal analysis: '+bad.length+'</summary><p>'+bad.map(f=>esc(f.name)).join('<br>')+'</p></details>':'')+'</div>':good.length+' eligible recordings';
 $('metricsCSV').disabled=!good.length;
 $('body').innerHTML='<div class="grid2 meal-controls">'+rangeControl('mealGap','Minutes between meals',0.5,10,mealGap/60,0.5)+rangeControl('mealMinimum','Minimum pellets per meal',2,10,Math.max(2,mealMinimum),1)+'</div><div class="circadian-row meal-plots">'+plotDiv('mealIPI')+(first?plotDiv('mealMetric0'):'')+'</div><div class="dashboard-grid">'+metrics.slice(1).map((m,i)=>'<div class="mini-card">'+plotDiv('mealMetric'+(i+1))+'</div>').join('')+'</div>';
 for(const [id,set] of [['mealGap',v=>mealGap=Math.round(v*60)],['mealMinimum',v=>mealMinimum=Math.round(v)]]){
  $(id).oninput=e=>{$(id+'Value').textContent=e.target.value};
  $(id).onchange=e=>{const v=Number(e.target.value);if(finite(v)&&v>0)set(v);mealAnalysis(fs)};
 }
 }
 if(!live){
 const perDecade=Math.min(50,Math.max(1,mealBin)),upper=Math.max(1/60+.000001,mealMax),low=0.1,logLow=Math.log10(low),logHigh=Math.log10(upper),n=Math.max(1,Math.ceil((logHigh-logLow)*perDecade)),edges=Array.from({length:n+1},(_,i)=>10**(logLow+(logHigh-logLow)*i/n)),x=edges.slice(0,-1).map((a,i)=>(a+edges[i+1])/2),width=edges.slice(0,-1).map((a,i)=>edges[i+1]-a);let traces=[];
 for(const g of uniqueGroups(good,gx))for(const h of uniqueGroups(good.filter(f=>group(f,gx)===g),gh)){
 const vs=good.filter(f=>group(f,gx)===g&&group(f,gh)===h).map(f=>cachedMealData(f).ipi.filter(dt=>dt>0)).filter(a=>a.length);if(!vs.length)continue;
 const hist=vs.map(a=>{let b=Array(n).fill(0);for(const dt of a){let m=dt/60;if(m<low||m>upper)continue;let i=Math.min(n-1,Math.max(0,Math.floor((Math.log10(m)-logLow)/(logHigh-logLow)*n)));b[i]++}return b.map(v=>100*v/a.length)});
 const name=(gh?g+' | '+h:g)+' (n='+vs.length+')',groupIndex=gh?uniqueGroups(good,gh).indexOf(h)%4:0;
 traces.push({type:'bar',x,width,y:x.map((_,i)=>mean(hist.map(b=>b[i]))),name,legendgroup:name,marker:{color:color(g),pattern:{shape:['','/','x','.'][groupIndex]}},opacity:.45});
 // Gaussian KDE in log10(minutes), equally weighted by recording, scaled to percent per histogram bin.
 const weights=new Map(),bw=.12,binWidth=(logHigh-logLow)/n;
 for(const a of vs){const w=1/(vs.length*a.length);for(const dt of a)weights.set(dt,(weights.get(dt)||0)+w);}
 const kdeLog=Array.from({length:241},(_,i)=>logLow+(logHigh-logLow)*i/240),kdeY=Array(kdeLog.length).fill(0),scale=100*binWidth/(bw*Math.sqrt(2*Math.PI));
 for(const [dt,w] of weights){const z=Math.log10(dt/60);for(let i=0;i<kdeLog.length;i++){const u=(kdeLog[i]-z)/bw;if(Math.abs(u)<=5)kdeY[i]+=w*Math.exp(-.5*u*u)*scale;}}
 traces.push({type:'scatter',mode:'lines',x:kdeLog.map(z=>10**z),y:kdeY,name:name+' KDE',legendgroup:name,showlegend:false,line:{color:color(g),width:2.5,dash:['solid','dash','dot','dashdot'][groupIndex]},hovertemplate:'%{x:.3g} min<br>KDE: %{y:.2f}%<extra>'+esc(name)+'</extra>'});}
 $('mealIPI').dataset.helpMetric='Meal_IPI_distribution';$('mealIPI').dataset.helpXMetric='Meal_IPI_distribution';
 plot('mealIPI',traces,'Interpellet interval (minutes)','Intervals (%)',{height:250,margin:{l:55,r:18,t:52,b:48},legend:{orientation:'h',x:.5,xanchor:'center',y:1.05,yanchor:'bottom'},barmode:'overlay',bargap:0,xaxis:{type:'log',range:[logLow,logHigh],title:'Interpellet interval (minutes)',showgrid:false,showline:true,dtick:1},yaxis:{title:'Intervals (%)',showgrid:false,showline:true,rangemode:'tozero'},annotations:[{xref:'x',yref:'paper',x:Math.log10(mealGap/60),y:0.98,xanchor:'right',yanchor:'top',xshift:-10,text:'Meals',showarrow:false,font:{size:12,color:'#233448'}},{xref:'x',yref:'paper',x:Math.log10(mealGap/60),y:0.98,xanchor:'left',yanchor:'top',xshift:10,text:'Grazing',showarrow:false,font:{size:12,color:'#233448'}}],shapes:[{type:'line',xref:'x',yref:'paper',x0:mealGap/60,x1:mealGap/60,y0:0,y1:1,line:{color:'#d62728',dash:'dash',width:2}}]});
 }else if($('mealIPI')?._fullLayout){Plotly.relayout($('mealIPI'),{'shapes[0].x0':mealGap/60,'shapes[0].x1':mealGap/60,'annotations[0].x':Math.log10(mealGap/60),'annotations[1].x':Math.log10(mealGap/60)})}
 metrics.forEach((m,i)=>{const id='mealMetric'+i;$(id).dataset.metric=m;plotMetric(id,m,good,{height:250,margin:{l:55,r:12,t:65,b:42}})});
}


// Experimental conditional meal-initiation probability, one curve per recording.
let mealInitiationBin=10,mealInitiationHorizon=240;
function mealInitiationIntervals(f){
 if(!secondsOK(f))return [];
 const out=[],gap=mealGap*1000;
 for(const rows of dynamicsSegments(f.rows)){
  if(!rows.length)continue;
  const meals=mealData({...f,rows}).meals||[],start=rows[0].t,end=rows.at(-1).t-gap;
  for(let i=0;i<meals.length;i++){
   const a=meals[i],last=a.at(-1),next=meals[i+1]?.[0],riskStart=last+gap;
   if(a[0]-start<gap||riskStart>=end)continue;
   const event=finite(next)&&next<=end&&next>=riskStart,stop=event?next:end;
   if(stop<riskStart)continue;
   const hour=new Date(last).getUTCHours(),dark=(hour-circLightsOff+24)%24<12;
   out.push({size:a.length,phase:dark?'Dark':'Light',duration:(stop-last)/60000,event});
  }
 }
 return out;
}
// Conditional Kaplan-Meier event probability in each interval; ties process events before censoring.
function mealInitiationHazard(intervals,edges,minRisk=5){
 return edges.slice(0,-1).map((lo,i)=>{
  const hi=edges[i+1],atRisk=intervals.filter(o=>o.duration>=lo);
  const endpoints=atRisk.filter(o=>o.duration<hi).sort((a,b)=>a.duration-b.duration);
  let risk=atRisk.length,survival=1,events=0,censored=0;
  for(let j=0;j<endpoints.length;){
   const time=endpoints[j].duration;let d=0,c=0;
   while(j<endpoints.length&&endpoints[j].duration===time){if(endpoints[j++].event)d++;else c++}
   if(risk>0)survival*=1-d/risk;
   risk-=d+c;events+=d;censored+=c;
  }
  // A bin with only early censoring and no observed event is not evidence of zero probability.
  const estimable=risk>0||events>0&&survival===0;
  return {lo,hi,risk:atRisk.length,events,censored,probability:atRisk.length>=minRisk&&estimable?100*(1-survival):NaN};
 });
}
// Fixed 10-minute bins make scalar comparisons independent of the displayed window size.
// Fixed 10-minute bins, with identical fitting windows across the entire cohort.
function mealInitiationMetricBins(intervals){
 return mealInitiationHazard(intervals,Array.from({length:12},(_,i)=>10*(i+1)));
}
function mealInitiationSlope(bins,lo,hi){
 const a=bins.filter(b=>b.lo>=lo&&b.hi<=hi);
 if(a.length<3||a.length!==(hi-lo)/10||!a.every(b=>finite(b.probability)))return NaN;
 const x=a.map(b=>(b.lo+b.hi)/20),y=a.map(b=>b.probability),mx=mean(x),my=mean(y);
 const den=x.reduce((s,v)=>s+(v-mx)**2,0);
 return den>0?x.reduce((s,v,i)=>s+(v-mx)*(y[i]-my),0)/den:NaN;
}
function mealInitiationMetrics(intervals,commonLimit=120){
 const bins=mealInitiationMetricBins(intervals),end=Math.min(120,10*Math.floor(commonLimit/10));
 const window=(lo,hi)=>{const a=bins.filter(b=>b.lo>=lo&&b.hi<=hi);return a.length===(hi-lo)/10&&a.every(b=>finite(b.probability))?mean(a.map(b=>b.probability)):NaN};
 const early=window(10,30),middle=window(40,80),suppEnd=Math.min(60,end);
 return {Meal_init_early_pct:early,Meal_init_trough_pct:middle,Meal_init_suppression_slope_pp_per_10min:mealInitiationSlope(bins,10,suppEnd),Meal_init_recovery_slope_pp_per_10min:mealInitiationSlope(bins,60,end),Meal_init_suppression_fit_start_min:10,Meal_init_suppression_fit_end_min:suppEnd>=40?suppEnd:NaN,Meal_init_recovery_fit_start_min:60,Meal_init_recovery_fit_end_min:end>=90?end:NaN,Meal_init_intervals:intervals.length};
}
// Retain only the contiguous prefix for which every seconds-eligible recording contributes.
function mealInitiationFullCoverage(records){
 if(!records.length)return 0;
 const n=records[0].bins.length;
 let i=0;while(i<n&&records.every(o=>finite(o.bins[i]?.probability)))i++;
 return i;
}
function mealInitiationView(fs){
 const good=fs.filter(secondsOK);
 $('summary').textContent=good.length+' of '+fs.length+' recordings have seconds-resolution timestamps';
 $('body').innerHTML='<h2>Meal initiation probability · Beta</h2><p>After a meal, how likely is a mouse to start another meal during the next time window?</p><div class="dashboard-grid">'+rangeControl('initGap','Minutes between meals',.5,10,mealGap/60,.5)+rangeControl('initMinimum','Minimum pellets per meal',2,10,mealMinimum,1)+rangeControl('initBin','Probability window (minutes)',10,60,mealInitiationBin,10)+rangeControl('initHorizon','Maximum minutes since meal',60,480,mealInitiationHorizon,60)+'</div><div id="initCoverage" class="stats-compact-note" role="status"></div><div class="actions"><button id="initCSV">Download curve CSV</button><button id="initMetricsCSV">Download summary metrics CSV</button></div><div class="mini-card">'+plotDiv('initOverall')+plotDiv('initRetention')+'</div><h2>Meal initiation metrics</h2><p class="stats-compact-note">Fixed 10-minute probability bins. Slope fitting uses the same fully supported time window for every recording; each point is one recording. Comparisons are exploratory and p-values are uncorrected.</p>'+dynamicsGrid(['initEarly','initTrough','initSuppression','initRecovery'])+'<details><summary>Methods and interpretation</summary><p>Uses the Meals settings and PelletTaken where available. Only meals with observed starts are used. Risk begins after the minimum intermeal gap; the next qualifying meal is the event, and the segment ending is right-censoring (minus the meal gap). Histories do not cross restarts, concatenation boundaries, backwards timestamps or gaps over eight hours. Isolated pellets are not meals.</p><p>Conditional Kaplan–Meier probabilities require at least five meals at risk per recording and bin and estimable follow-up. Group curves average recordings equally; shading is pointwise 95% t confidence intervals clipped to 0–100%. The lower graph shows the number of recordings contributing to each probability estimate. Both curves and the curve CSV stop before the first bin missing any seconds-eligible recording. Slopes also stop at this limit, or earlier if any fixed 10-minute fitting bin lacks full coverage. Early and trough probabilities retain their fixed windows and individual eligibility rules.</p><p>Early initiation is mean probability from 10–30 minutes; the mid-interval probability is mean from 40–80 minutes. Suppression slope fits 10–60 minutes and recovery slope fits 60–120 minutes by ordinary least squares on fixed 10-minute bin midpoints. Both are shortened to the common coverage limit if necessary and require at least three consecutive fully supported bins. Slopes are percentage points per 10 minutes; negative values indicate decreasing initiation probability. Every component bin must be estimable; otherwise the metric is missing. These fixed windows are exploratory, motivated by the observed U-shaped curve, and do not establish physiological satiety. Unobserved downtime shorter than the gap threshold may bias estimates.</p></details>';
 function draw(){
  const step=mealInitiationBin,first=mealGap/60,edges=[first];while(edges.at(-1)<mealInitiationHorizon)edges.push(Math.min(mealInitiationHorizon,edges.at(-1)+step));
  const records=good.map(f=>{const intervals=mealInitiationIntervals(f);return {f,intervals,bins:mealInitiationHazard(intervals,edges)}});
  const fullCount=mealInitiationFullCoverage(records),limit=edges[fullCount],x=edges.slice(0,fullCount).map((lo,i)=>(lo+edges[i+1])/2),shown=records.map(o=>({...o,bins:o.bins.slice(0,fullCount)}));
  const fixed=records.map(o=>({bins:mealInitiationMetricBins(o.intervals)})),fixedCount=mealInitiationFullCoverage(fixed),metricLimit=Math.min(limit,10+10*fixedCount);for(const o of records)o.v=mealInitiationMetrics(o.intervals,metricLimit);
  const eligible=records.filter(o=>o.bins.some(b=>finite(b.probability))).length,exported=[],traces=[],retention=[];
  for(const o of shown)for(const b of o.bins)exported.push({filename:o.f.name,...o.f.meta,Window_start_min:b.lo,Window_end_min:b.hi,Meals_at_risk:b.risk,Meal_initiations:b.events,Censored:b.censored,Initiation_probability_pct:b.probability,Meal_gap_min:mealGap/60,Minimum_meal_pellets:mealMinimum});
  for(const [idx,g] of dynamicsGroups(shown).entries()){
   const samples=x.map((_,i)=>g.a.map(o=>o.bins[i].probability).filter(finite)),n=samples.map(a=>a.length);
   const c=color(g.g),dash=['solid','dash','dot','dashdot'][gh?uniqueGroups(records.map(o=>o.f),gh).indexOf(g.h)%4:0];
   retention.push({type:'scatter',mode:'lines+markers',x,y:n,name:g.name,line:{color:c,dash},marker:{size:4}});
   if(!n.some(Boolean))continue;
   const y=samples.map(a=>a.length?mean(a):null),ci=samples.map(a=>a.length>1?jStat.studentt.inv(.975,a.length-1)*dynamicsSD(a)/Math.sqrt(a.length):null),rgb=c.match(/^#([0-9a-f]{6})$/i),fill=rgb?'rgba('+[0,2,4].map(i=>parseInt(rgb[1].slice(i,i+2),16)).join(',')+',0.18)':'rgba(128,128,128,.18)';
   for(const sign of [-1,1])traces.push({type:'scatter',mode:'lines',x,y:y.map((v,i)=>ci[i]===null?null:Math.max(0,Math.min(100,v+sign*ci[i]))),line:{width:0},showlegend:false,hoverinfo:'skip',connectgaps:false,...(sign===1?{fill:'tonexty',fillcolor:fill}:{})});
   traces.push({type:'scatter',mode:'lines+markers',x,y,customdata:n,name:g.name+' (n≤'+Math.max(...n)+')',line:{color:c,dash},marker:{size:5},connectgaps:false});
  }
  if(fullCount&&traces.length)plot('initOverall',traces,'Minutes since meal ended','Initiation probability (%)',{height:360,margin:{l:65,r:15,t:40,b:55},legend:{orientation:'h',y:1.05},yaxis:{title:'Initiation probability (%)',range:[0,100]},xaxis:{title:'Minutes since meal ended',range:[0,Math.max(limit,first+step)]}});
  else $('initOverall').textContent='No time window has 100% recording coverage. Try a different meal definition or a wider probability window.';
  if(fullCount)plot('initRetention',retention,'Minutes since meal ended','Recordings contributing',{height:190,margin:{l:65,r:15,t:12,b:50},showlegend:false,yaxis:{title:'Recordings contributing',rangemode:'tozero',dtick:good.length<=10?1:undefined},xaxis:{title:'Minutes since meal ended',range:[0,Math.max(limit,first+step)]}});
  const metrics=[['initEarly','Meal_init_early_pct','Early initiation (10–30 min, %)'],['initTrough','Meal_init_trough_pct','Mid-interval probability (40–80 min, %)'],['initSuppression','Meal_init_suppression_slope_pp_per_10min','Suppression slope (pp / 10 min)'],['initRecovery','Meal_init_recovery_slope_pp_per_10min','Recovery slope (pp / 10 min)']];
  for(const [id,key,label] of metrics){if(records.some(o=>finite(o.v[key])))dynamicsScalar(id,records,key,label,id==='initSuppression'||id==='initRecovery'?{shapes:[{type:'line',xref:'paper',x0:0,x1:1,y0:0,y1:0,line:{color:'#999',dash:'dash'}}]}:{});else $(id).textContent=label+' — insufficient data';}
  $('initCoverage').textContent=eligible+' of '+good.length+' recordings contribute to the curve · '+records.reduce((n,o)=>n+o.intervals.length,0)+' post-meal intervals · '+(fullCount?'100% coverage through '+limit.toFixed(1).replace(/\\.0$/,'')+' min':'No fully supported time window');
  if(records.length){const v=records[0].v;$('initCoverage').textContent+=' · Slope windows: '+(finite(v.Meal_init_suppression_fit_end_min)?'10–'+v.Meal_init_suppression_fit_end_min+' min suppression':'suppression unavailable')+'; '+(finite(v.Meal_init_recovery_fit_end_min)?'60–'+v.Meal_init_recovery_fit_end_min+' min recovery':'recovery unavailable');}
  $('initCSV').disabled=!fullCount;$('initCSV').onclick=()=>save('FEDViz_meal_initiation',exported);
  $('initMetricsCSV').disabled=!records.length;$('initMetricsCSV').onclick=()=>save('FEDViz_meal_initiation_metrics',records.map(o=>({filename:o.f.name,...o.f.meta,...o.v,Meal_gap_min:mealGap/60,Minimum_meal_pellets:mealMinimum})));
 }
 for(const [id,set] of [['initGap',v=>mealGap=Math.round(v*60)],['initMinimum',v=>mealMinimum=v],['initBin',v=>mealInitiationBin=v],['initHorizon',v=>mealInitiationHorizon=v]]){
  $(id).oninput=e=>{$(id+'Value').textContent=e.target.value};
  $(id).onchange=e=>{set(+e.target.value);$('body').querySelectorAll('.js-plotly-plot').forEach(el=>Plotly.purge(el));mealInitiationView(fs)};
 }
 draw();
}
