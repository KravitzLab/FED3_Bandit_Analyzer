// FEDViz — analysis/statistics-table.js
function statistics(fs){const ids=fs.map(f=>String(f.meta.Mouse_ID||f.meta.id||'').trim()).filter(Boolean),repeated=ids.length!==new Set(ids).size;let g=uniqueGroups(fs,gx),twoOnly=g.length===2&&(!gh||uniqueGroups(fs,gh).length<=1);if(!g.includes(ref))ref=g[0]||'';let pairs=g.flatMap((a,i)=>g.slice(i+1).map(b=>[a,b]));let html='<div class="actions">'+field('Comparisons',sel('mode',['Reference group','Select pairs'],pairMode))+field('Reference group',sel('ref',g,ref))+'</div>';if(twoOnly)html='';else if(pairMode==='Select pairs')html+=pairs.map((p,i)=>'<label><input type="checkbox" data-pair="'+i+'" '+(comparePairs.has(JSON.stringify(p))?'checked':'')+'> '+esc(p.join(' vs '))+'</label> ').join('');statRows=[];const datasets=statsDatasets(fs);for(const {metric:m,source,pts} of datasets){let comparisonLabel=(a,b)=>[a,b].map(g=>g+' ('+pts.filter(r=>r.f[0]===g).length+')').join(' vs ');let add=(lab,rs)=>rs.forEach(r=>statRows.push({Analysis:source,Metric:m,Comparison:lab,...r}));if(!twoOnly)add('Omnibus',modelStats(pts,[gx||'Group',gh||'Hue']));for(let [a,b] of pairs){if(!twoOnly&&pairMode==='Select pairs'){if(comparePairs.has(JSON.stringify([a,b])))add(comparisonLabel(a,b),modelStats(pts.filter(r=>[a,b].includes(r.f[0])),[gx||'Group',gh||'Hue']));continue}if(!twoOnly&&a!==ref&&b!==ref)continue;let u=pts.filter(r=>r.f[0]===a).map(r=>r.y),v=pts.filter(r=>r.f[0]===b).map(r=>r.y);if(Math.min(u.length,v.length)<2)continue;let s=jStat.variance(u,true)/u.length,t=jStat.variance(v,true)/v.length,df=(s+t)**2/(s*s/(u.length-1)+t*t/(v.length-1)),score=(mean(u)-mean(v))/Math.sqrt(s+t);if(finite(score)){const diff=mean(u)-mean(v),se=Math.sqrt(s+t),crit=jStat.studentt.inv(.975,df),pooled=Math.sqrt(((u.length-1)*s*u.length+(v.length-1)*t*v.length)/(u.length+v.length-2)),g=pooled>0?(1-3/(4*(u.length+v.length)-9))*diff/pooled:NaN;add(comparisonLabel(a,b),[{Effect:'Welch t-test',t:score,df,p:2*jStat.studentt.cdf(-Math.abs(score),df),Mean_difference:diff,CI95_low:diff-crit*se,CI95_high:diff+crit*se,Hedges_g:g}])}}}statRows.forEach(r=>{r.Statistical_unit='Recording';r.P_adjustment='None'});$('statsBlock').innerHTML=statsMetadataReview(fs)+'<h2>Statistical tables</h2><p class="stats-compact-note"><span class="circadian-duration-warning">Warning: Uncorrected p-values; confirm findings independently.</span></p>'+'<div class="stats-controls-row"><div class="stats-comparison-controls">'+html+'</div>'+btn('Download statistics CSV','statOut')+btn('Download metrics CSV','statsMetricsOut')+'</div>'+statsSections(statRows);$('statOut').disabled=!statRows.length;if(!twoOnly){$('mode').onchange=e=>{pairMode=e.target.value;dashboard()};$('ref').onchange=e=>{ref=e.target.value;dashboard()};}document.querySelectorAll('[data-pair]').forEach(el=>el.onchange=()=>{let key=JSON.stringify(pairs[el.dataset.pair]);if(el.checked)comparePairs.add(key);else comparePairs.delete(key);dashboard()});bind('statOut',()=>save('FEDViz_statistics',statRows));bind('statsMetricsOut',()=>saveMetricsExport())}

// One observation per recording per test; time-resolved outcomes summarized within recording.
function statsDatasets(fs){
 const out=[],add=(source,records,keys)=>{for(const metric of keys){const pts=records.filter(o=>finite(o.v[metric])).map(o=>({y:o.v[metric],f:[group(o.f,gx),group(o.f,gh)]}));if(pts.length)out.push({source,metric,pts})}};
 const base=fs.map(f=>({f,v:summary(f)}));
 add('Analysis',base,['Total_pellets','Total_pokes','PokesPerPellet','Accuracy','PeakAccuracy','Win-stay','Lose-shift','RetrievalTime','PokeTime','MedianBreakPoint','Demand_alpha_FR']);
 add('Meals',base,['Meal_count','Meal_mean_size','Meal_mean_duration_s','Meal_pct_outside','Meal_median_IPI_s']);
 add('Meal microstructure',fs.filter(secondsOK).map(f=>({f,v:microstructureRecord(f).v})),['Meal_satiety_index_min_per_bin']);
 if(fs.some(isBandit)){const records=fs.filter(isBandit).map(f=>({f,...learningRecord(f)}));learningCohort(records);add('Learning',records,['Learning_index_pp_per_100_trials'])}
 return out;
}

function statsSections(rows){
 const categories=[['Analysis',['Analysis']],['Meals',['Meals','Meal microstructure']],['Learning',['Learning']]];
 const notes={Circadian:'Separate group comparisons for light and dark phases.',Daily:'One mean per recording across eligible days.',Correlations:'All available metric pairs; '+(correlationMode==='separate'?'separate groups.':'pooled recordings.'),PCA:'Group comparisons of PC1 and PC2 scores using the PCA metric selection.'};
 return categories.filter(([,sources])=>rows.some(r=>sources.includes(r.Analysis))).map(([name,sources])=>{const v=rows.filter(r=>sources.includes(r.Analysis));return '<details class="stats-category" '+(name==='Analysis'?'open':'')+'><summary><strong>'+esc(name==='Analysis'?protocolMode()+' Analyses':name)+'</strong> · '+v.length+' tests</summary>'+(notes[name]?'<p>'+esc(notes[name])+'</p>':'')+(v.length?table(v.map(({Statistical_unit,P_adjustment,Analysis,...r},i)=>{const display={...r,Metric:i>0&&v[i-1].Metric===r.Metric&&v[i-1].Analysis===Analysis?'':r.Metric.startsWith('PeakAccuracy')?axisLabel(r.Metric):r.Metric};return display}),true):'<p>No eligible comparisons.</p>')+'</details>'}).join('');
}

function statsMetadataReview(fs){
 const columns=gh?[gx,gh].filter(Boolean):[gx], groups=new Map();
 for(const f of fs){const name=columns.filter(Boolean).map(k=>group(f,k)).join(' | ')||'All';if(!groups.has(name))groups.set(name,[]);groups.get(name).push(f)}
 const day=t=>finite(t)?new Date(t).toISOString().slice(0,10):'';
 const rawByName=new Map(files.map(f=>[f.name,f]));
 const details=[...groups].map(([name,recordings])=>{
  const durations=recordings.map(f=>{const p=profile(f);return finite(f.observedStart)&&finite(f.alignedEnd)?(f.alignedEnd-f.observedStart)/3600000:p.minutes/60}).filter(v=>finite(v)&&v>=0);
  const dates=uniq(recordings.map(f=>day(profile(rawByName.get(f.name)||f).first)).filter(Boolean)).sort();
  return {name,n:recordings.length,hours:median(durations),min:durations.length?Math.min(...durations):NaN,max:durations.length?Math.max(...durations):NaN,dates};
 });
 const ns=details.map(d=>d.n),hs=details.map(d=>d.hours).filter(finite),warnings=[];
 if(details.length>1){
  const lo=Math.min(...ns),hi=Math.max(...ns);
  if(hi-lo>=3&&hi>=1.5*lo)warnings.push('Large group-size imbalance: '+details.map(d=>d.name+' n='+d.n).join('; ')+'.');
  if(hs.length>=2){const a=Math.min(...hs),b=Math.max(...hs);if(b-a>Math.max(1,.1*b))warnings.push('Recording durations differ between groups (median '+a.toFixed(1)+'–'+b.toFixed(1)+' h).')}
  const dated=details.filter(d=>d.dates.length);if(dated.length>=2&&dated.some(d=>d.dates.join('|')!==dated[0].dates.join('|')))warnings.push('Recording start dates differ between groups; consider possible batch effects.');
 }
 const rows=details.map(d=>({Group:d.name,Recordings:d.n,'Median duration (h)':finite(d.hours)?+d.hours.toFixed(2):'—','Duration range (h)':finite(d.min)?d.min.toFixed(1)+'–'+d.max.toFixed(1):'—','Original start dates':d.dates.length?d.dates[0]+(d.dates.length>1?' to '+d.dates.at(-1)+' ('+d.dates.length+' dates)':''):'Unknown'}));
 return '<section class="stats-metadata"><h2>Metadata review</h2>'+'<p class="stats-compact-note">'+(warnings.length?'<span class="circadian-duration-warning" role="note">'+warnings.map(esc).join(' · ')+'</span> Review potential confounds.':'No major group differences flagged.')+'</p>'+table(rows)+'<details><summary>Warning criteria</summary><p>Group-size ratio ≥1.5 with a difference of ≥3 recordings; median retained duration difference >1 h and >10% of the larger median; nonidentical known original recording start-date sets. Grouping includes the secondary factor when selected. Missing dates or durations cannot be assessed. These are descriptive checks, not statistical tests.</p></details></section>';
}
