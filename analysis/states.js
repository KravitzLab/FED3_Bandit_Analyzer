// Operational behavioral states, not validated latent psychological states.
let stateMinutes=1,statePellets=1,statePokes=1;
const stateNames=['Inactive','Engaged','Exploratory','Other active'],stateColors=['#9299a5','#38ad86','#819ffc','#c693e1'],stateCache=new WeakMap();
function stateBins(f){
 const p=profile(f),start=finite(f.observedStart)?f.observedStart:p.first,end=finite(f.alignedEnd)?f.alignedEnd:p.last,step=stateMinutes*60000;
 const key=[start,end,step,statePellets,statePokes].join('|'),old=stateCache.get(f.rows);if(old?.key===key)return old.data;
 const bins=[];if(!finite(start)||!finite(end)||end<=start||Math.ceil((end-start)/step)>200000)return bins;
 for(let t=start;t<end;t+=step)bins.push({start:t,end:Math.min(t+step,end),pokes:0,pellets:0,state:-1});
 const source=sliceSourceRows.get(f)??f.rows,gaps=dailyGaps(source);for(const r of f.rows){if(!finite(r.t)||r.t<start||r.t>=end)continue;const b=bins[Math.floor((r.t-start)/step)];if(!b)continue;if(choice(r)||r.e==='Poke'||/^(LeftinTimeOut|LeftWithPellet|RightinTimeOut|RightWithPellet)$/i.test(r.e))b.pokes++;if(r.e==='Pellet')b.pellets++}
 let gi=0;const sorted=gaps.slice().sort((a,b)=>a[0]-b[0]);
 for(const b of bins){while(gi<sorted.length&&sorted[gi][1]<=b.start&&sorted[gi][0]<b.start)gi++;let missing=false;for(let j=gi;j<sorted.length&&sorted[j][0]<b.end;j++){const [a,z]=sorted[j];if(z>b.start||a===z&&a>=b.start){missing=true;break}}if(missing)continue;const scale=(b.end-b.start)/step;b.state=b.pellets>=statePellets*scale?1:b.pokes>=statePokes*scale&&b.pellets===0?2:b.pokes===0&&b.pellets===0?0:3}
 stateCache.set(f.rows,{key,data:bins});return bins;
}
function stateSummary(f){const bins=stateBins(f),times=[0,0,0,0],bouts=[0,0,0,0];let prev=-1,unknown=0;for(const b of bins){const d=(b.end-b.start)/60000;if(b.state<0)unknown+=d;else{times[b.state]+=d;if(prev!==b.state)bouts[b.state]++}prev=b.state}const total=times.reduce((a,b)=>a+b,0);return {bins,total,unknown,times,bouts,pct:times.map(t=>total?100*t/total:NaN)}}
function stateExport(fs=analyzed()){save('FEDViz_state_metrics',fs.map(f=>{const s=stateSummary(f);return {filename:f.name,...f.meta,Window_minutes:stateMinutes,Engaged_min_pellets:statePellets,Exploratory_min_pokes:statePokes,Observed_minutes:s.total,Unknown_minutes:s.unknown,...Object.fromEntries(stateNames.flatMap((n,i)=>[[n+'_pct',s.pct[i]],[n+'_minutes',s.times[i]],[n+'_bouts',s.bouts[i]],[n+'_bouts_per_hour',s.total?s.bouts[i]*60/s.total:NaN],[n+'_mean_bout_minutes',s.bouts[i]?s.times[i]/s.bouts[i]:NaN]]))}}))}
function stateAnalysis(fs){
 const all=fs.map(f=>({f,s:stateSummary(f)})),good=all.filter(o=>o.s.total>0),groups=uniqueGroups(fs,gx);
 $('summary').textContent=good.length+' of '+fs.length+' recordings eligible';
 $('body').innerHTML='<div class="grid2">'+rangeControl('stateWindow','Window (minutes)',1,10,stateMinutes)+rangeControl('stateReward','Engaged: minimum pellets/window',1,10,statePellets)+rangeControl('stateChoice','Exploratory: minimum pokes/window',1,20,statePokes)+'</div><details><summary>State definitions</summary><p>Inactive: no pokes or pellets. Engaged: pellet delivery reaches threshold. Exploratory: poke threshold reached without pellet delivery. Other active: activity below these thresholds. These are operational event-based categories, not evidence of motivation, sleep or exploration. Pellet delivery is not necessarily consumption. Windows crossing restarts or gaps over 8 hours are unknown and excluded from percentages; shorter silent gaps are assumed observed. Thresholds are prorated for partial windows. Percentages are time-weighted per recording.</p></details><div class="dashboard-grid">'+plotDiv('stateOccupancy')+plotDiv('stateBouts')+'</div><h2>State comparisons</h2><div class="dashboard-grid">'+stateNames.map((n,i)=>plotDiv('statePct'+i)+plotDiv('stateDuration'+i)).join('')+'</div>';
 for(const [id,set] of [['stateWindow',v=>stateMinutes=v],['stateReward',v=>statePellets=v],['stateChoice',v=>statePokes=v]]){$(id).oninput=e=>{$(id+'Value').textContent=e.target.value};$(id).onchange=e=>{set(+e.target.value);$('body').querySelectorAll('.js-plotly-plot').forEach(el=>Plotly.purge(el));stateAnalysis(fs)}}
 const traces=stateNames.map((name,i)=>({type:'bar',name,x:groups,y:groups.map(g=>mean(good.filter(o=>group(o.f,gx)===g).map(o=>o.s.pct[i]))),marker:{color:stateColors[i]}})),ticks=groups.map(g=>esc(g)+'<br>n='+good.filter(o=>group(o.f,gx)===g).length);
 plot('stateOccupancy',traces,'','Observed time (%)',{barmode:'stack',yaxis:{title:'Observed time (%)',range:[0,100]},xaxis:{tickvals:groups,ticktext:ticks},legend:{orientation:'h',y:1.08,yanchor:'bottom'},margin:{l:60,r:15,t:65,b:55}});
 const boutTraces=stateNames.map((name,i)=>({type:'bar',name,x:groups,y:groups.map(g=>mean(good.filter(o=>group(o.f,gx)===g).map(o=>o.s.bouts[i]/(o.s.total/60)))),marker:{color:stateColors[i]}}));
 plot('stateBouts',boutTraces,'','Bouts/hour',{barmode:'group',xaxis:{tickvals:groups,ticktext:ticks},legend:{orientation:'h',y:1.08,yanchor:'bottom'},margin:{l:60,r:15,t:65,b:55}});
 for(const [i,name] of stateNames.entries()){
  const mapped=good.map(({f,s})=>({...f,analysisValues:{State_pct:s.pct[i],State_duration:s.bouts[i]?s.times[i]/s.bouts[i]:NaN}}));
  plotMetric('statePct'+i,'State_pct',mapped,{yaxis:{title:name+' time (%)',range:[0,100],showgrid:false},height:280});
  plotMetric('stateDuration'+i,'State_duration',mapped,{yaxis:{title:name+' mean bout duration (min)',rangemode:'tozero',showgrid:false},height:280});
 }
}
