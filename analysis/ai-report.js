// Local exploratory discovery; no language model or network calls.
let aiReportRun=0;
function aiEffect(a,b){const ma=mean(a),mb=mean(b),df=a.length+b.length-2,ss=a.reduce((s,x)=>s+(x-ma)**2,0)+b.reduce((s,x)=>s+(x-mb)**2,0);return df>0&&ss>0?(1-3/(4*df-1))*(ma-mb)/Math.sqrt(ss/df):NaN}
function aiPaired(values){if(values.length<5)return null;const m=mean(values),sd=Math.sqrt(values.reduce((s,x)=>s+(x-m)**2,0)/(values.length-1));if(!(sd>0))return null;const t=m/(sd/Math.sqrt(values.length)),p=2*jStat.studentt.cdf(-Math.abs(t),values.length-1);return {p,effect:m/sd,delta:m,n:values.length}}
function aiRank(findings){const q=bhAdjust(findings.map(r=>r.p));return findings.map((r,i)=>({...r,q:q[i]})).filter(r=>finite(r.q)&&finite(r.effect)).sort((a,b)=>(a.q<.05?0:1)-(b.q<.05?0:1)||a.q-b.q||Math.abs(b.effect)-Math.abs(a.effect))}
function aiDiscoverRows(rows,metrics,groups){
 const out=[];
 for(const m of metrics){
  const sets=groups.map(g=>rows.filter(r=>r.g===g&&finite(r.v[m])).map(r=>r.v[m]));
  for(let i=0;i<groups.length;i++)for(let j=i+1;j<groups.length;j++){
   const a=sets[i],b=sets[j];if(Math.min(a.length,b.length)<5)continue;
   const p=barTest([a,b])?.p,effect=aiEffect(a,b);if(!finite(p)||!finite(effect))continue;
   out.push({kind:'Group comparison',metric:m,a:groups[i],b:groups[j],meanA:mean(a),meanB:mean(b),nA:a.length,nB:b.length,p,effect,measure:'Hedges g'});
  }
 }
 // Pooled correlations are exploratory, and are not adjusted for group membership.
 for(let i=0;i<metrics.length;i++)for(let j=i+1;j<metrics.length;j++){
  const a=metrics[i],b=metrics[j],valid=rows.filter(r=>finite(r.v[a])&&finite(r.v[b]));if(valid.length<8)continue;
  const fit=correlationFit(valid.map(r=>r.v[a]),valid.map(r=>r.v[b]));if(!fit||!finite(fit.p))continue;
  out.push({kind:'Correlation',metric:a,other:b,n:valid.length,p:fit.p,effect:Math.sign(fit.slope)*Math.sqrt(fit.r2),measure:'Pearson r'});
 }
 return out;
}
function aiTemporal(fs,metrics){
 const out=[],daily=dailyDataset(fs),byFile=new Map();
 for(const r of daily){if(r.dailyHours<24-1e-8)continue;if(!byFile.has(r.name))byFile.set(r.name,[]);byFile.get(r.name).push(r)}
 // Compare adjacent full days 1 and 2 relative to each recording's first complete day.
 const pairs=[...byFile.values()].map(a=>a.sort((x,y)=>x.dailyDay-y.dailyDay)).filter(a=>a.length>=2&&a[1].dailyDay===a[0].dailyDay+1).map(a=>[dailyValues(a[0]),dailyValues(a[1])]);
 for(const m of metrics){const valid=pairs.filter(([a,b])=>finite(a[m])&&finite(b[m])),fit=aiPaired(valid.map(([a,b])=>b[m]-a[m]));if(fit)out.push({kind:'Daily change',metric:m,meanA:mean(valid.map(a=>a[0][m])),meanB:mean(valid.map(a=>a[1][m])),...fit,measure:'Paired dz'})}
 const clockMetrics=metrics.filter(m=>['Total_pokes','Total_pellets','Accuracy'].includes(m));
 if(clockMetrics.length){
  const profiles=fs.map(f=>circProfile(f,clockMetrics)).filter(Boolean);
  for(const m of clockMetrics){
   const pairs=profiles.filter(c=>c.every(b=>b.exposure>0)).map(c=>[0,1].map(p=>{let sum=0,w=0;for(let i=0;i<12;i++){const b=c[(circLightsOff+12+p*12+i)%24];sum+=b.sums[m]||0;w+=b.weights[m]||0}return w>0?sum/w*(circCountMetrics.has(m)?12:1):NaN})).filter(a=>a.every(finite));
   const fit=aiPaired(pairs.map(([a,b])=>b-a));if(fit)out.push({kind:'Circadian change',metric:m,meanA:mean(pairs.map(a=>a[0])),meanB:mean(pairs.map(a=>a[1])),...fit,measure:'Paired dz'});
  }
 }
 return out;
}
const aiNumber=n=>finite(n)?Number(n.toPrecision(3)).toString():'NA';
function aiFindingText(r){
 const m=axisLabel(r.metric),f=aiNumber;
 if(r.kind==='Group comparison')return m+': '+r.a+' ('+f(r.meanA)+', n='+r.nA+') vs '+r.b+' ('+f(r.meanB)+', n='+r.nB+').';
 if(r.kind==='Correlation')return m+' and '+axisLabel(r.other)+' show a '+(r.effect<0?'negative':'positive')+' pooled association (n='+r.n+').';
 return m+': '+(r.kind==='Daily change'?'first to second adjacent complete day':'light to dark phase')+' changes from '+f(r.meanA)+' to '+f(r.meanB)+' (paired n='+r.n+').';
}
function aiReportView(fs){
 ++aiReportRun;
 $('summary').textContent=fs.length+' recordings retained';
 for(const id of ['pngZip','pdf','metricsCSV'])$(id).style.display='none';
 $('body').innerHTML='<section class="ai-hero"><div class="ai-kicker">✦ FEDViz discovery engine</div><h2>Find the story in your data</h2><p>Explore group differences, correlations and optional time-dependent changes using reproducible statistics.</p><p class="ai-small">Local statistical preview · No AI model or API account required · No data sent to an AI service</p><div class="ai-actions"><button id="aiGenerate" class="ai-generate">✦ Generate report</button><label><input type="checkbox" id="aiTime"> Include daily and circadian analyses (slower)</label></div><p id="aiStatus" role="status"></p></section><div id="aiResults"></div>';
 $('aiGenerate').onclick=async()=>{
  const run=++aiReportRun,button=$('aiGenerate'),status=$('aiStatus'),temporal=$('aiTime').checked;button.disabled=true;status.textContent='Scanning selected recordings…';$('aiResults').replaceChildren();
  await new Promise(r=>setTimeout(r,30));
  if(run!==aiReportRun||view!=='AI Report'||!button.isConnected)return;
  try{
   const rows=fs.map(f=>({g:group(f,gx),v:summary(f)})),groups=uniqueGroups(fs,gx);
   const available=new Set(allNames()),metrics=uniq(picked).filter(m=>available.has(m)&&rows.some(r=>finite(r.v[m])));
   // Cap pairwise search to 30 selected metrics, explicitly report the cap.
   const scan=metrics.slice(0,30),findings=aiDiscoverRows(rows,scan,groups);
   if(temporal){status.textContent='Scanning daily and circadian changes…';await new Promise(r=>setTimeout(r,30));if(run!==aiReportRun||view!=='AI Report'||!button.isConnected)return;findings.push(...aiTemporal(fs,scan))}
   const ranked=aiRank(findings),significant=ranked.filter(r=>r.q<.05),top=(significant.length?significant:ranked).slice(0,12);
   const ids=fs.map(f=>String(f.meta.Mouse_ID||f.meta.id||'').trim()).filter(Boolean),repeated=ids.length!==new Set(ids).size;
   const warnings=['Exploratory screening; confirm findings with prespecified analyses. Tests use one observation per recording; group comparisons ignore secondary grouping and other covariates. Pooled correlations may reflect group differences or shared mathematical components. BH correction covers all valid tests in this report.'];
   if(repeated)warnings.push('Repeated mouse IDs detected: independence assumptions may be violated; treat p-values with caution.');
   if(metrics.length>scan.length)warnings.push('Only the first 30 selected metrics were screened.');
   if(temporal)warnings.push('Daily comparisons use the first two adjacent full days per recording. Circadian comparisons require coverage of all 24 clock-hour bins; phase totals use exposure-adjusted rates. Temporal tests are pooled across groups.');
   const heading=significant.length?significant.length+' findings at BH-adjusted p < 0.05':'No findings passed BH-adjusted p < 0.05';
   const details=top.map(r=>aiFindingText(r)+' '+r.measure+' = '+aiNumber(r.effect)+'; p = '+aiNumber(r.p)+'; BH p = '+aiNumber(r.q)+'.');
   const follow='Review individual recordings, missingness and group stratification; verify notable effects in the relevant analysis tab. For repeated measures or multiple mice per recording, use a suitable hierarchical model.';
   const report=['FEDViz exploratory report',fs.length+' recordings; '+scan.length+' metrics; '+ranked.length+' valid tests',heading,...details,...warnings,follow].join('\n\n');
   $('aiResults').innerHTML='<section class="ai-results"><h2>'+esc(heading)+'</h2><p>'+fs.length+' recordings · '+scan.length+' metrics · '+ranked.length+' valid tests</p>'+(!significant.length&&top.length?'<p>Strongest unconfirmed patterns are shown below, not significant findings.</p>':'')+top.map((r,i)=>'<article class="ai-finding"><div class="ai-kicker">'+(i+1)+' · '+esc(r.kind)+'</div><strong>'+esc(aiFindingText(r))+'</strong><p>'+esc(r.measure)+' = '+esc(aiNumber(r.effect))+' · p = '+esc(aiNumber(r.p))+' · BH p = '+esc(aiNumber(r.q))+'</p></article>').join('')+'<h3>Interpretation and caveats</h3>'+warnings.map(w=>'<p>'+esc(w)+'</p>').join('')+'<h3>Suggested follow-up</h3><p>'+esc(follow)+'</p><div class="ai-actions"><button id="aiCopy">Copy report</button><button id="aiExport">Export all tests CSV</button></div></section>';
   $('aiCopy').onclick=async()=>{try{await navigator.clipboard.writeText(report);$('aiCopy').textContent='Copied'}catch{$('aiCopy').textContent='Copy unavailable'}};
   $('aiExport').disabled=!ranked.length;$('aiExport').onclick=()=>save('FEDViz_exploratory_report',ranked);
   status.textContent='Report complete.';
   if(typeof fedAnalytics!=='undefined')fedAnalytics.record('analysis',fs);
  }catch(e){status.textContent='Report could not be generated: '+e.message}
  finally{if(button.isConnected)button.disabled=false}
 };
}
