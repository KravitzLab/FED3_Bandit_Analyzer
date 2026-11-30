// FEDViz — core/sidebar.js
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
let groups=uniqueGroups(selectedFiles(),gx),names=availableMetricNames();if(!Array.isArray(metricPrefs[protocolMode()]))metricPrefs[protocolMode()]=[...picked];picked=[...metricPrefs[protocolMode()]];names=[...defaultMetrics.filter(m=>names.includes(m)),...names.filter(m=>!defaultMetrics.includes(m))];$('analysisFilters').innerHTML=(view==='Meal analysis'?'':'<details open><summary>Metrics to plot <a href="#metricDefinitionsDialog" id="metricDefinitionsLink" class="metric-definitions-link">Definitions</a></summary><div class="metric-scroll">'+names.map((m,i)=>'<label><input type="checkbox" data-met="'+i+'" '+(picked.includes(m)?'checked':'')+'> '+esc(['PeakAccuracy','Recording_hours'].includes(m)?axisLabel(m):m)+'</label>').join('')+'</div></details>')+'<section class="permanent-colors" aria-label="Colors"><div class="permanent-colors-title">Colors</div>'+groups.map((g,i)=>'<label><input type="color" data-color="'+i+'" value="'+(colors[g]||palette[i%6])+'"> '+esc(g)+'</label>').join('')+'</section>'+(['Analysis','Correlational analyses'].includes(view)?field('Statistical unit',sel('analysisUnit',['Recording','Mouse'],analysisUnit)):'');if($('analysisUnit'))$('analysisUnit').onchange=e=>{analysisUnit=e.target.value;savePreferences();dashboard()};if($('metricDefinitionsLink'))$('metricDefinitionsLink').onclick=e=>{e.preventDefault();e.stopPropagation();showMetricDefinitions()};document.querySelectorAll('[data-met]').forEach(el=>el.onchange=()=>{let m=names[el.dataset.met];const previous=metricPrefs[protocolMode()]||picked;picked=el.checked?uniq([...previous,m]):previous.filter(v=>v!==m);metricPrefs[protocolMode()]=[...picked];savePreferences();dashboard()});document.querySelectorAll('[data-color]').forEach(el=>el.onchange=()=>{colors[groups[el.dataset.color]]=el.value;dashboard()})}
function color(g){return colors[g]||palette[Math.max(0,uniqueGroups(selectedFiles(),gx).indexOf(g))%palette.length]}
