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
