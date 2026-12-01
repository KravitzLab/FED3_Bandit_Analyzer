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
let groups=uniqueGroups(selectedFiles(),gx),names=availableMetricNames();if(!Array.isArray(metricPrefs[protocolMode()]))metricPrefs[protocolMode()]=[...picked];picked=[...metricPrefs[protocolMode()]];names=[...defaultMetrics.filter(m=>names.includes(m)),...names.filter(m=>!defaultMetrics.includes(m))];$('analysisFilters').innerHTML=(view==='Meal analysis'?'':'<details open><summary>Metrics to plot <a href="#metricDefinitionsDialog" id="metricDefinitionsLink" class="metric-definitions-link">Definitions</a></summary><div class="metric-scroll">'+names.map((m,i)=>'<label><input type="checkbox" data-met="'+i+'" '+(picked.includes(m)?'checked':'')+'> '+esc(['PeakAccuracy','Recording_hours'].includes(m)?axisLabel(m):m)+'</label>').join('')+'</div></details>')+'<section class="permanent-colors" aria-label="Colors"><div class="permanent-colors-title">Colors</div>'+groups.map((g,i)=>'<div class="fed-color-row"><button type="button" class="fed-color-swatch" data-color="'+i+'" style="--swatch:'+esc(color(g))+'" aria-label="Change color for '+esc(g)+'" aria-expanded="false"></button><span>'+esc(g)+'</span></div>').join('')+'</section>'+(['Analysis','Correlational analyses'].includes(view)?field('Statistical unit',sel('analysisUnit',['Recording','Mouse'],analysisUnit)):'');if($('analysisUnit'))$('analysisUnit').onchange=e=>{analysisUnit=e.target.value;savePreferences();dashboard()};if($('metricDefinitionsLink'))$('metricDefinitionsLink').onclick=e=>{e.preventDefault();e.stopPropagation();showMetricDefinitions()};document.querySelectorAll('[data-met]').forEach(el=>el.onchange=()=>{let m=names[el.dataset.met];const previous=metricPrefs[protocolMode()]||picked;picked=el.checked?uniq([...previous,m]):previous.filter(v=>v!==m);metricPrefs[protocolMode()]=[...picked];savePreferences();dashboard()});document.querySelectorAll('[data-color]').forEach(el=>el.onclick=()=>openGroupColorPicker(el,groups[Number(el.dataset.color)]))}
function color(g){return colors[g]||palette[Math.max(0,uniqueGroups(selectedFiles(),gx).indexOf(g))%palette.length]}

let activeGroupColorPicker=null;
function openGroupColorPicker(anchor,g){
 if(activeGroupColorPicker){const same=activeGroupColorPicker.anchor===anchor;activeGroupColorPicker.close();if(same)return}
 const panel=document.createElement('div');panel.className='fed-color-picker';panel.setAttribute('role','dialog');panel.setAttribute('aria-label','Color for '+g);
 const shades=['#38ad86','#c693e1','#7897bd','#8b6bab','#b78332','#587b85','#78b9a4','#a9c2d8','#e2a3ac','#ddac70','#b0b5bd','#545f70','#d87878','#6eaece','#a49a68','#6379a6','#222222','#dddddd'];
 const current=color(g);
 panel.innerHTML='<div class="fed-color-palette">'+shades.map(c=>'<button type="button" data-swatch="'+c+'" style="--swatch:'+c+'" aria-label="'+c+'" title="'+c+'" '+(c.toLowerCase()===current.toLowerCase()?'class="selected"':'')+'></button>').join('')+'</div><form class="fed-color-custom"><label>Hex <input aria-label="Custom hex color" value="'+esc(current)+'" maxlength="7" pattern="#?[0-9a-fA-F]{6}" required></label><button type="submit">Apply</button></form>';
 document.body.append(panel);anchor.setAttribute('aria-expanded','true');
 const r=anchor.getBoundingClientRect(),w=panel.offsetWidth,height=panel.offsetHeight;
 panel.style.left=Math.max(6,Math.min(r.left,window.innerWidth-w-6))+'px';
 panel.style.top=Math.max(6,Math.min(r.bottom+5,window.innerHeight-height-6))+'px';
 function close(){panel.remove();anchor.setAttribute('aria-expanded','false');document.removeEventListener('pointerdown',outside,true);document.removeEventListener('keydown',escape);window.removeEventListener('resize',close);document.removeEventListener('scroll',close,true);activeGroupColorPicker=null}
 function outside(e){if(!panel.contains(e.target)&&!anchor.contains(e.target))close()}
 function escape(e){if(e.key==='Escape'){close();anchor.focus()}}
 function apply(c){if(!/^#[0-9a-f]{6}$/i.test(c))return;colors[g]=c;anchor.style.setProperty('--swatch',c);close();savePreferences();dashboard()}
 activeGroupColorPicker={anchor,close};document.addEventListener('pointerdown',outside,true);document.addEventListener('keydown',escape);window.addEventListener('resize',close);document.addEventListener('scroll',close,true);
 panel.querySelectorAll('[data-swatch]').forEach(b=>b.onclick=()=>apply(b.dataset.swatch));
 panel.querySelector('form').onsubmit=e=>{e.preventDefault();let c=panel.querySelector('input').value.trim();apply(c.startsWith('#')?c:'#'+c)};
}
