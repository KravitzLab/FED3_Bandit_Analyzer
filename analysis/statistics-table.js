// FEDViz — analysis/statistics-table.js
function statistics(fs){const ids=fs.map(f=>String(f.meta.Mouse_ID||f.meta.id||'').trim()).filter(Boolean),repeated=ids.length!==new Set(ids).size;let g=uniqueGroups(fs,gx),twoOnly=g.length===2&&(!gh||uniqueGroups(fs,gh).length<=1);if(!g.includes(ref))ref=g[0]||'';let pairs=g.flatMap((a,i)=>g.slice(i+1).map(b=>[a,b]));let html='<div class="actions">'+field('Comparisons',sel('mode',['Reference group','Select pairs'],pairMode))+field('Reference group',sel('ref',g,ref))+'</div>';if(twoOnly)html='';else if(pairMode==='Select pairs')html+=pairs.map((p,i)=>'<label><input type="checkbox" data-pair="'+i+'" '+(comparePairs.has(JSON.stringify(p))?'checked':'')+'> '+esc(p.join(' vs '))+'</label> ').join('');statRows=[];const datasets=statsDatasets(fs);for(const {metric:m,source,pts} of datasets){let comparisonLabel=(a,b)=>[a,b].map(g=>g+' ('+pts.filter(r=>r.f[0]===g).length+')').join(' vs ');let add=(lab,rs)=>rs.forEach(r=>statRows.push({Analysis:source,Metric:m,Comparison:lab,...r}));if(!twoOnly)add('Omnibus',modelStats(pts,[gx||'Group',gh||'Hue']));for(let [a,b] of pairs){if(!twoOnly&&pairMode==='Select pairs'){if(comparePairs.has(JSON.stringify([a,b])))add(comparisonLabel(a,b),modelStats(pts.filter(r=>[a,b].includes(r.f[0])),[gx||'Group',gh||'Hue']));continue}if(!twoOnly&&a!==ref&&b!==ref)continue;let u=pts.filter(r=>r.f[0]===a).map(r=>r.y),v=pts.filter(r=>r.f[0]===b).map(r=>r.y);if(Math.min(u.length,v.length)<2)continue;let s=jStat.variance(u,true)/u.length,t=jStat.variance(v,true)/v.length,df=(s+t)**2/(s*s/(u.length-1)+t*t/(v.length-1)),score=(mean(u)-mean(v))/Math.sqrt(s+t);if(finite(score)){const diff=mean(u)-mean(v),se=Math.sqrt(s+t),crit=jStat.studentt.inv(.975,df),pooled=Math.sqrt(((u.length-1)*s*u.length+(v.length-1)*t*v.length)/(u.length+v.length-2)),g=pooled>0?(1-3/(4*(u.length+v.length)-9))*diff/pooled:NaN;add(comparisonLabel(a,b),[{Effect:'Welch t-test',t:score,df,p:2*jStat.studentt.cdf(-Math.abs(score),df),Mean_difference:diff,CI95_low:diff-crit*se,CI95_high:diff+crit*se,Hedges_g:g}])}}}statRows.push(...statsCorrelationRows(fs));statRows.forEach(r=>{r.Statistical_unit='Recording';r.P_adjustment='None'});$('statsBlock').innerHTML=statsMetadataReview(fs)+'<h2>Statistical comparisons</h2><p class="circadian-duration-warning" role="note"><strong>Exploratory analysis:</strong> All p-values are uncorrected for multiple comparisons. False positives are expected when testing many metrics. Confirm findings independently.</p><p><strong>Independence:</strong> All tests assume independent recordings. For paired or repeated-measures data, use an appropriate paired test or repeated-measures/mixed-effects model in another program.</p>'+(twoOnly?'<p>Two-sided Welch t-tests. One observation per included recording.</p>':'<p>One observation per included recording. Omnibus tests use type II ANOVA. Reference t-tests use two-sided Welch tests. Repeated mouse IDs may violate independence. Select pairs for subset ANOVAs.</p>')+(repeated?'<p class="circadian-duration-warning">Warning: repeated mouse IDs detected; file-level tests may violate independence.</p>':'')+'<div class="stats-controls-row"><div class="stats-comparison-controls">'+html+'</div>'+btn('Download statistics CSV','statOut')+btn('Download metrics CSV','statsMetricsOut')+'</div>'+statsSections(statRows);$('statOut').disabled=!statRows.length;if(!twoOnly){$('mode').onchange=e=>{pairMode=e.target.value;dashboard()};$('ref').onchange=e=>{ref=e.target.value;dashboard()};}document.querySelectorAll('[data-pair]').forEach(el=>el.onchange=()=>{let key=JSON.stringify(pairs[el.dataset.pair]);if(el.checked)comparePairs.add(key);else comparePairs.delete(key);dashboard()});bind('statOut',()=>save('FEDViz_statistics',statRows));bind('statsMetricsOut',()=>saveMetricsExport())}

// One observation per recording per test; time-resolved outcomes summarized within recording.
function statsDatasets(fs){
 const out=[],add=(source,records)=>{const keys=uniq(records.flatMap(o=>Object.keys(o.v))).filter(k=>records.some(o=>finite(o.v[k])));for(const metric of keys){const pts=records.filter(o=>finite(o.v[metric])).map(o=>({y:o.v[metric],f:[group(o.f,gx),group(o.f,gh)]}));if(pts.length)out.push({source,metric,pts})}};
 const base=fs.map(f=>({f,v:Object.fromEntries(Object.entries(summary(f)).filter(([k,v])=>typeof v==='number'&&finite(v)&&!['Exclude','Mouse_ID','id','Device_Number'].includes(k)))}));
 const meta=new Set(metadataMetrics());
 add('Analysis',base.map(o=>({f:o.f,v:Object.fromEntries(Object.entries(o.v).filter(([k])=>!mealKeys.includes(k)&&!meta.has(k)))})));
 add('Metadata',base.map(o=>({f:o.f,v:Object.fromEntries(Object.entries(o.v).filter(([k])=>meta.has(k)))})));
 add('Meals',base.map(o=>({f:o.f,v:Object.fromEntries(Object.entries(o.v).filter(([k])=>mealKeys.includes(k)))})));
 if(fs.some(isBandit))add('Analysis',fs.filter(isBandit).map(f=>{const fit=choiceHistory(f.rows);return {f,v:fit?Object.fromEntries(Array.from({length:5},(_,i)=>[['Rewarded_lag_'+(i+1),fit.b[i+1]],['Unrewarded_lag_'+(i+1),fit.b[i+6]]]).flat()):{}}}));
 add('Variability',fs.map(f=>({f,v:variabilityRecord(f)})));
 add('Meal microstructure',fs.filter(secondsOK).map(f=>({f,v:microstructureRecord(f).v})));
 add('Learning',fs.filter(isBandit).map(f=>({f,v:Object.fromEntries(Object.entries(learningRecord(f).v).filter(([k])=>k!=='Learning_peak_window_reversals'))})));
 const daily=fs.map(f=>{const a=dailyRecords(f).map(dailyValues),keys=['Recording_hours',...dailyPlotMetrics];return {f,v:Object.fromEntries(keys.map(k=>[k,mean(a.map(v=>v[k]).filter(finite))]))}});
 add('Daily (mean across days)',daily);
 const metrics=uniq(base.flatMap(o=>Object.keys(o.v))).filter(circMetricSupported);
 const profiles=fs.map(f=>({f,clock:circProfile(f,metrics)})).filter(o=>o.clock);
 for(const [phase,label] of ['Light','Dark'].entries())add('Circadian '+label,profiles.map(o=>({f:o.f,v:Object.fromEntries(metrics.map(m=>{let sum=0,w=0;for(let i=0;i<12;i++){const b=o.clock[(circLightsOff+12+phase*12+i)%24];sum+=b.sums[m]||0;w+=b.weights[m]||0}return [m,w>0?sum/w*(circCountMetrics.has(m)?12:1):NaN]}))})));
 // PCA uses the same metric preferences and complete-case rules as its own tab.
 const requested=uniq((metricPrefs[protocolMode()]||picked).filter(m=>allNames().includes(m)));let ms=requested.filter(m=>{const v=base.map(o=>o.v[m]).filter(finite);return v.length>=2&&v.some(x=>x!==v[0])}),valid=[];
 while(ms.length>=2){valid=base.filter(o=>ms.every(m=>finite(o.v[m])));if(valid.length<3)break;const constant=ms.filter(m=>valid.every(o=>o.v[m]===valid[0].v[m]));if(!constant.length)break;ms=ms.filter(m=>!constant.includes(m))}
 if(ms.length>=2&&valid.length>=3)try{const p=computePCA(valid.map(o=>ms.map(m=>o.v[m])));add('PCA',valid.map((o,i)=>({f:o.f,v:{PC1:p.scores[i][0],PC2:p.scores[i][1]}})))}catch(e){/* unavailable PCA */}
 return out;
}

function statsCorrelationRows(fs){
 const rows=fs.map(f=>({f,v:summary(f)})),ms=allNames().filter(m=>rows.some(o=>finite(o.v[m]))),sets=correlationMode==='separate'?uniqueGroups(fs,gx).map(g=>({name:g,rows:rows.filter(o=>group(o.f,gx)===g)})):[{name:'Pooled',rows}],out=[];
 for(const s of sets)for(let i=1;i<ms.length;i++)for(let j=0;j<i;j++){const a=ms[j],b=ms[i],v=s.rows.filter(o=>finite(o.v[a])&&finite(o.v[b])),fit=correlationFit(v.map(o=>o.v[a]),v.map(o=>o.v[b]));if(fit)out.push({Analysis:'Correlations',Metric:a+' / '+b,Comparison:s.name,Effect:'Pearson correlation',n:v.length,r:Math.sign(fit.slope)*Math.sqrt(fit.r2),p:fit.p})}
 return out;
}
function statsSections(rows){
 const categories=[['Analysis',['Analysis']],['Circadian',['Circadian Light','Circadian Dark']],['Daily',['Daily (mean across days)']],['Meals',['Meals','Meal microstructure']],['Variability',['Variability']],['Learning',['Learning']],['Correlations',['Correlations']],['PCA',['PCA']],['Metadata',['Metadata']]];
 const notes={Circadian:'Separate group comparisons for light and dark phases.',Daily:'One mean per recording across eligible days.',Correlations:'All available metric pairs; '+(correlationMode==='separate'?'separate groups.':'pooled recordings.'),PCA:'Group comparisons of PC1 and PC2 scores using the PCA metric selection.'};
 return categories.filter(([name])=>name!=='Learning'||protocolMode()==='Bandit').map(([name,sources])=>{const v=rows.filter(r=>sources.includes(r.Analysis));return '<details class="stats-category" '+(name==='Analysis'?'open':'')+'><summary><strong>'+esc(name)+'</strong> · '+v.length+' tests</summary>'+(notes[name]?'<p>'+esc(notes[name])+'</p>':'')+(v.length?table(v.map(({Statistical_unit,P_adjustment,Analysis,...r})=>sources.length>1?{Analysis,...r}:r),true):'<p>No eligible comparisons.</p>')+'</details>'}).join('');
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
 return '<section class="stats-metadata"><h2>Metadata review</h2>'+warnings.map(w=>'<p class="circadian-duration-warning" role="note">'+esc(w)+'</p>').join('')+(warnings.length?'<p>These differences are not necessarily problems, but may affect interpretation.</p>':'<p>No major between-group differences flagged by these checks.</p>')+table(rows)+'<details><summary>Warning criteria</summary><p>Group-size ratio ≥1.5 with a difference of ≥3 recordings; median retained duration difference >1 h and >10% of the larger median; nonidentical known original recording start-date sets. Grouping includes the secondary factor when selected. Missing dates or durations cannot be assessed. These are descriptive checks, not statistical tests.</p></details></section>';
}
