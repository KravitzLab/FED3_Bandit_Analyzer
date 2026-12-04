let betaTestingEnabled=false;
try{betaTestingEnabled=localStorage.getItem('fedviz-beta-features')==='true'}catch(e){}
// FEDViz — core/protocols.js
const PREF_KEY='fedviz-settings-v1';
const banditScheduleCache=new WeakMap();
function banditSchedule(f){
 const label=effectiveSession(f),cached=banditScheduleCache.get(f);if(cached?.label===label&&cached.rows===f.rows)return cached.value;
 const pairs=new Set();for(const r of f.rows){if(!choice(r)||!finite(r.pl)||!finite(r.pr))continue;let a=r.pl,b=r.pr;if(Math.abs(a+b-1)<1e-6){a*=100;b*=100}if(a<0||b<0||Math.abs(a+b-100)>1e-6)continue;pairs.add([Math.max(a,b),Math.min(a,b)].map(x=>+x.toFixed(4)).join('/'))}
 const value=pairs.size===1?'Bandit '+[...pairs][0]:pairs.size>1?'Bandit mixed ('+[...pairs].sort().join(', ')+')':/^(bandit)[ _-]*\d+/i.test(label)?'Bandit '+label.replace(/^bandit[ _-]*/i,''):'Bandit (schedule unknown)';
 banditScheduleCache.set(f,{label,rows:f.rows,value});return value;
}
function recordingProtocol(f){
 if(isBeam(f))return 'BEAM';if(isFreeFeed(f))return 'FREE_FEED';if(isBandit(f))return banditSchedule(f);if(isFR1(f))return 'FR1';if(isPR1(f))return 'PR1';
 const raw=String(f.sessionType||'').trim(),meta=String(f.meta.Session_type||'').trim(),label=[raw,meta].find(v=>v&&!/^(unknown|na|n\/a)$/i.test(v));
 if(label)return label.toUpperCase();
 const sides=new Set(f.rows.filter(choice).map(r=>r.rich).filter(v=>v==='Left'||v==='Right'));
 return 'Unknown';
}
function protocolCounts(){const counts=new Map();for(const f of files){const p=recordingProtocol(f);counts.set(p,(counts.get(p)||0)+1)}return counts}
function selectedFiles(){return selectedProtocol?files.filter(f=>recordingProtocol(f)===selectedProtocol):[]}
function protocolMode(){return /^Bandit/i.test(selectedProtocol)?'Bandit':selectedProtocol||'Bandit'}
function reconcileProtocols(){
 const counts=protocolCounts(),signature=[...counts.keys()].sort().join('|'),previous=selectedProtocol;
 if(!counts.has(selectedProtocol))selectedProtocol=[...counts.keys()].sort((a,b)=>a.localeCompare(b,undefined,{numeric:true}))[0]||'';
 protocolSignature=signature;
 const logo=document.querySelector('.fedviz-logo');if(logo){const beam=selectedProtocol==='BEAM';logo.alt=beam?'BEAMViz':'FEDViz';if(beam){beamTransparentLogo().then(src=>{if(selectedProtocol==='BEAM')logo.src=src}).catch(console.error)}else logo.src='fedviz-logo.svg';}
 if(previous!==selectedProtocol)applyProtocolPreferences();applyDefaultSynchronization();
 const panel=$('protocolPicker'),select=$('protocolSelect');
 panel.hidden=counts.size<2&&!selectedProtocol.startsWith('Bandit mixed')&&selectedProtocol!=='Unknown';
 const options=[...counts.keys()].sort((a,b)=>a.localeCompare(b,undefined,{numeric:true}));
 select.min=0;select.max=Math.max(0,options.length-1);select.step=1;select.value=Math.max(0,options.indexOf(selectedProtocol));
 select.dataset.protocols=JSON.stringify(options);
 select.setAttribute('aria-valuetext',selectedProtocol||'Choose session type');
 $('protocolSlider').hidden=counts.size<2;
 $('protocolSlider').style.width=Math.max(130,Math.max(1,options.length-1)*96+34)+'px';
 $('protocolTicks').innerHTML=options.map((p,i)=>'<button type="button" class="protocol-tick'+(p===selectedProtocol?' selected':'')+'" data-protocol-index="'+i+'" aria-pressed="'+(p===selectedProtocol)+'">'+(esc(p)+' <small>('+counts.get(p)+')</small>')+'</button>').join('');
 $('protocolTicks').querySelectorAll('button').forEach(b=>b.onclick=()=>{select.value=b.dataset.protocolIndex;select.dispatchEvent(new Event('change'))});
 const message=$('protocolMessage');message.classList.toggle('protocol-warning',selectedProtocol.startsWith('Bandit mixed')||selectedProtocol==='Unknown');
 const mixedNotice=counts.size>1?'Multiple Session_types detected.\nSelect which dataset to analyze. ':'';
 message.textContent=(selectedProtocol==='Unknown'?'Warning: session type is unknown. Assign Session_type in the metadata key before interpreting behavioral results. ':'')+mixedNotice;
 if(selectedProtocol.startsWith('Bandit mixed')){const message=$('protocolMessage');message.textContent=mixedNotice+'This recording type contains multiple reward schedules. '+(approvedMixed.has(selectedProtocol)?'Pooling explicitly approved.':'Pooling is disabled until confirmed.');const button=document.createElement('button');button.type='button';button.textContent=approvedMixed.has(selectedProtocol)?'Revoke pooling approval':'Allow pooling mixed schedules';button.onclick=()=>{if(approvedMixed.has(selectedProtocol))approvedMixed.delete(selectedProtocol);else if(confirm('Analyze recordings containing multiple reward schedules together?'))approvedMixed.add(selectedProtocol);render()};message.append(' ',button)}
 const analysisTab=document.querySelector('[data-tab="Analysis"]'),mode=protocolMode();analysisTab.textContent=selectedProtocol?(mode+' Analysis'):'Analysis';analysisTab.title=selectedProtocol?selectedProtocol+' Analysis':'Analysis';analysisTab.setAttribute('aria-label',analysisTab.title);
 const free=freeFeedOnly();for(const tab of document.querySelectorAll('.top-nav [data-panel="plots"]')){tab.disabled=counts.size>1&&!selectedProtocol;if(tab.dataset.tab==='Analysis')tab.hidden=free;if(tab.dataset.tab==='Meal analysis')tab.hidden=beamOnly();if(tab.dataset.tab==='Circadian')tab.hidden=beamOnly();if(tab.dataset.tab==='Daily Analysis'&&beamOnly())tab.hidden=true;if(tab.dataset.tab==='Learning')tab.hidden=protocolMode()!=='Bandit';if(tab.dataset.tab==='Daily Analysis')tab.hidden=beamOnly()||!betaTestingEnabled;if(tab.dataset.tab==='Reinforcement Learning')tab.hidden=!betaTestingEnabled||protocolMode()!=='Bandit'}if(view==='Reinforcement Learning'&&(!betaTestingEnabled||protocolMode()!=='Bandit'))view='Circadian';if(view==='Behavioral Variability')view='Circadian';if(!betaTestingEnabled&&['Daily Analysis'].includes(view))view='Circadian';if(beamOnly()&&['Meal analysis','Circadian','Daily Analysis'].includes(view))view='Analysis';if(free&&view==='Analysis')view='Circadian';if(view==='Learning'&&protocolMode()!=='Bandit')view='Circadian';
 if(counts.size>1&&!selectedProtocol)page=0;
}

function protocolDefaults(mode){return mode==='BEAM'?['BEAM_activity_mean','BEAM_inactivity_mean','BEAM_temperature_C','BEAM_humidity_pct','BEAM_lux','BEAM_battery_V']:mode==='FREE_FEED'?['Total_pellets','Meal_count','Meal_mean_size','Meal_pct_outside']:mode==='PR1'?['Total_pokes','Total_pellets','Demand_alpha_FR','MedianBreakPoint']:defaultMetrics.filter(m=>mode!=='FR1'||m!=='PeakAccuracy')}
function applyProtocolPreferences(){const mode=protocolMode();picked=Array.isArray(metricPrefs[mode])?[...metricPrefs[mode]]:protocolDefaults(mode);qc.switches=selectedSwitchMinimum()}

// Remove the light exterior background without touching the enclosed white underline.
let beamTransparentLogoPromise;
function beamTransparentLogo(){
 if(!beamTransparentLogoPromise)beamTransparentLogoPromise=new Promise((resolve,reject)=>{
  const image=new Image();image.onload=()=>{try{const canvas=document.createElement('canvas');canvas.width=image.naturalWidth;canvas.height=image.naturalHeight;const ctx=canvas.getContext('2d');ctx.drawImage(image,0,0);const w=canvas.width,h=canvas.height,pixels=ctx.getImageData(0,0,w,h),d=pixels.data,seen=new Uint8Array(w*h),queue=[];
  const visit=(x,y)=>{if(x<0||y<0||x>=w||y>=h)return;const i=y*w+x,j=4*i;if(seen[i])return;seen[i]=1;const lo=Math.min(d[j],d[j+1],d[j+2]),hi=Math.max(d[j],d[j+1],d[j+2]);if(lo>=155&&hi-lo<=45){queue.push(i);d[j+3]=0}};
  for(let x=0;x<w;x++){visit(x,0);visit(x,h-1)}for(let y=0;y<h;y++){visit(0,y);visit(w-1,y)}for(let q=0;q<queue.length;q++){const i=queue[q],x=i%w,y=Math.floor(i/w);visit(x-1,y);visit(x+1,y);visit(x,y-1);visit(x,y+1)}ctx.putImageData(pixels,0,0);resolve(canvas.toDataURL('image/png'))}catch(e){reject(e)}};image.onerror=reject;image.src='data:image/webp;base64,UklGRmIGAABXRUJQVlA4IFYGAABwHwCdASp4AEsAPsFSoEunpKMhrBZtwPAYCWwA1XAkUMtH/ze4K0d5Agw3mAc4bzAfrz6r/+W/YD3Q+gB+u3WQ+gn+1Xp0eyz/bv+3hKX937X+gFCvnWPquGeVOwI+xHK5eD7QA/RHoqaKX7BOTZ2hhvv4g22gx3lupubU5BmkUEqJT61snnLQbtxosg5ocOS40Z41DG77ydbEIxJds+vn9eBXZuSQTS6QcxwZyP6H+D2xmy+fHKH6yPAhxBr/F6ZmHSRdxlwbucP/kD3bFI7IXjAvu0iZMFhuQkDHuBcGzyZqp+zhoq9K/wDvhHtdSQOHayHcDNHlmMRq4LJraAovnHT9AAD++Zuk7zv/Sr5L5mFX0mbDsZXBDWrhJ2UMZoo7keACP1TXTWT0Ydu97twvzRfgrFoN1bie74irs4uAW7PjmrdV/vjQW9MfXf+XiZ+mH3XKQfGh5aRf0zg7/k+YrquzYimu9nspXB8a6vBsTdGSJqzkpnwP7JqbdsvHEovqJC95bpQBKh4mhhVpsJ4c88l6OidThXvTDbetf/P0Ce37w9UNjoL661Fv67QwCzOqcAE+iyzhF5hDLugIZfnunbcrp0K5JzIHYuzrXw5iU8C1g2nm0SMfh/JKeM5uEZiegPvPlXgafkl42aB9QIFYOGGCszvXt+6qHq0R/rCXZCsSypEA73V5ZOsndWUo6jk9arNd/wjuLf2UnvULMpfqyezoWeN6a+quhJqnQEtrbTccleTnTrO88+wSeb+a1mEVifNuNtfO4Umf8NHi4I+LLDkKnEC5aNjfr88hw5iRSDxGXIboYY7VnocGzMUUtHuzo0FSXcTuPqwgEoGnFZ05QgbLehrZauD6jVTbh7MG/8pwH5FEkPqdAoq5t22py5phjO5nv57//4RaryWvhdxJUHEovjfQLfw6wfFCBVtTlDPziQ8L8QHoOvsLAoMWHC+A9VPRkyY51uHm7v93koJ5Fv36PvyXFuN+7yO33uqmixne/l1jkaaxm2rQFSg/WsVCygrTvWktC33JrT1KEp4Pzltcs4QLqT3p/x72aXBzKCklRCbYqKvbW8kjPNYmiy8MJ5Q95JwQET4u2X8Ga9EXQE8OOnQTqfLwlQjsnzfpc0J/Bfz0x2zxIbxiiYCBxpGP8EIhWe5bvZ/9uFmesjTtQfYkYvbIiItioVBXKazZqq3xEVqTTjRbNd21QBlGy94zhcZaL/SER9Zk0O+0LAZS7/2/4PJmodj4ITrKDHPJz0sC+4yw94LrqSOn/aknGnkoAp5Tnp0WPr4dhVbG+u+XeKPidVE1LGn7MVBLSN5ubG5MTidWw+saOUf23zRyeFtV8oN+A+1aW3SlwVbq1A71qs23GytwkxXq5/+wmagMNU4dxFJbVcuwfHa+QAZGfJzIrbCpqqhXKdyyZezV3je6hEby6vxVyvL1ATPofgx9++N36lR3HHivkOi1swlvyCY+jMy0y6kN+pfXFfwh6H4DlTyDdTt5pSi+ZxVeDO/g2wxFkn18BitvqnK5zlsH6tqjDteT/GZrz3z412kC6NocEVPrO+6nQiDQcMKKG91jG3eDr6PRix3/SY5h4CqPzCG9Pp/7+FYSjb3oEnfVK1vQOEhdtEtWjl2nkGvAH+ImMohiTeuR9JzZOyi4eIOEqqwPTHxxmGyffLa761rSaiMzDL33WjGgY/vUOyUVdu0qjO3BE0qAMn7aGbAbuY+PbDRmf+OlTrTclcfwrW/ff4mfX8RDBm8H34cpMNl+K8XEhmEQkdH57SO1hBjnomWd/Dc5dGt440/3ew1bCimgLatrUa/VqD2n8c7IXNbJUyz9k49KpECwNEKLWIECDcK3IbOxR0LYi0vsrV/ItZ/Tb+f9M69KmnsXHQ/2S1EF+Q4fX9IqaAy6hrisdy1qKG+6Qhrmwe8s8fezwlzv3Q1XyDC/P+vjSBgEMXenJfYZdj25cynWsBnOSGRDkLuYOb6jBBw3I7/8IJIt04qxfUFsviRQDvrrjbLvzZQHYbX5a88rr42/nCfMzTrPoBUXXpyCrMqiMU93szHJ6s7QwAVue/8bG6+RC8iB2yfqLtBcstobaKmX871ZZCMhwE6HUEdSG0aUlnA3iTCvABfsThvEI1Fh3Uvdn1I3re9BK3iX7VBs3J6gAAAAAA==';
 });return beamTransparentLogoPromise;
}
