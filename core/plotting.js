// FEDViz — core/plotting.js
const group=(f,col)=>col?col.split(' ⊕ ').map(c=>String(f.meta[c]||'Unassigned')).join(' | '):'All',palette=['#38ad86','#819ffc','#c693e1','#8b6bab','#b78332','#587b85'],uniqueGroups=(fs,c)=>orderedGroups(defaultGroupOrder(fs,c),c),section=(title,html)=>'<section><h2>'+esc(title)+'</h2>'+html+'</section>',btn=(label,id)=>'<button id="'+id+'">'+esc(label)+'</button>',plotDiv=id=>'<div class="plot" id="'+id+'"></div>',active=()=>selectedFiles().filter(f=>!excludedFile(f)),summary=f=>f.analysisValues||({filename:f.name,...f.meta,...f.m,...mealMetrics(f),...(isBandit(f)?{ChoiceHistory_AUC:choiceHistory(f.rows)?.auc??NaN}:{}),Weight:num(f.meta.Weight5_Friday),...(f.rl||{}),...Object.fromEntries(metadataMetrics().map(k=>[k,metadataNumber(f.meta[k])]))});
const groupOrders=new Map();
function defaultGroupOrder(fs,c){return uniq(fs.map(f=>group(f,c))).sort((a,b)=>Number(/^(wt|ctrl|control|naive|naïve|niave)$/i.test(b))-Number(/^(wt|ctrl|control|naive|naïve|niave)$/i.test(a))||a.localeCompare(b))}
function orderedGroups(groups,column){const saved=groupOrders.get(column)||[];return [...saved.filter(g=>groups.includes(g)),...groups.filter(g=>!saved.includes(g))]}
function movedGroupOrder(groups,from,to){const out=[...groups];if(from===to||from<0||to<0||from>=out.length||to>=out.length)return out;out.splice(to,0,out.splice(from,1)[0]);return out}
function reorderPlotGroups(shown,from,to,column){
 if(from===to||column!==gx)return;
 const all=uniqueGroups(selectedFiles(),column),next=movedGroupOrder(shown,from,to);
 // Preserve default colors before the category positions change.
 for(const g of all)if(!Object.prototype.hasOwnProperty.call(colors,g))colors[g]=color(g);
 const present=new Set(shown);let i=0;
 groupOrders.set(column,all.map(g=>present.has(g)?next[i++]:g));
 savePreferences();refreshGroupPlots(true);
}
// Keep the viewport and sidebar state stable during cosmetic group changes.
function refreshGroupPlots(reorder=false){
 resetColorLookup();
 const scroller=document.querySelector('.app-scroll'),body=$('body');
 const top=scroller?.scrollTop??0,left=scroller?.scrollLeft??0;
 const metricScroll=document.querySelector('#analysisFilters .metric-scroll');
 const metricTop=metricScroll?.scrollTop??0;
 const expanded=document.querySelector('#analysisFilters details')?.open;
 const oldMin=body.style.minHeight,oldAnchor=scroller?.style.overflowAnchor??'';
 if(scroller)scroller.style.overflowAnchor='none';
 body.style.minHeight=body.getBoundingClientRect().height+'px';
 const pending=[];
 const previous=groupPlotRefreshPending;groupPlotRefreshPending=pending;
 try{
  if(reorder){sidebar();const details=document.querySelector('#analysisFilters details');if(details&&expanded!==undefined)details.open=expanded;const list=document.querySelector('#analysisFilters .metric-scroll');if(list)list.scrollTop=metricTop;}
  dashboard();
 }finally{
  groupPlotRefreshPending=previous;
  if(scroller){scroller.scrollTop=top;scroller.scrollLeft=left}
  const settle=()=>{body.style.minHeight=oldMin;if(scroller){scroller.scrollTop=top;scroller.scrollLeft=left;scroller.style.overflowAnchor=oldAnchor}};
  Promise.allSettled(pending).then(settle);
 }
}
let groupPlotRefreshPending=null;
function plot(id,data,x,y,extra={},exportData=null){if(!data.some(t=>(t.x||t.y||[]).length)){ $(id).innerHTML='<p>No eligible observations for this view.</p>';return}plotWithCode(id,data,{height:370,margin:{l:75,r:30,t:25,b:85},font:{family:'Inter, Arial',color:'#21364c'},colorway:palette,legend:{orientation:'h',y:-.24},xaxis:{title:x,showline:true,showgrid:false,zeroline:false,automargin:true},yaxis:{title:y,showline:true,showgrid:false,zeroline:false,automargin:true},...extra},{responsive:true,displayModeBar:false,displaylogo:false,toImageButtonOptions:{format:'png',scale:3,filename:'FED3_'+id},modeBarButtonsToAdd:[{name:'Download SVG',icon:Plotly.Icons.disk,click:gd=>Plotly.downloadImage(gd,{format:'svg',filename:'FED3_'+id+'_'+plotDownloadStamp()})}]},exportData)}

// Export the actual displayed trace values (including individual points, CIs and fits).
function pythonPlotCode(id,data,layout){
 const py=v=>v===null||v===undefined||(typeof v==='number'&&!Number.isFinite(v))?'None':typeof v==='boolean'?(v?'True':'False'):typeof v==='number'?String(v):typeof v==='string'?JSON.stringify(v):Array.isArray(v)||ArrayBuffer.isView(v)?'['+Array.from(v,py).join(', ')+']':'{'+Object.entries(v).map(([k,x])=>py(k)+': '+py(x)).join(', ')+'}';
 const plain=v=>String(v?.text??v??'').replace(/<br\s*\/?>/gi,'\n').replace(/<[^>]*>/g,'').replace(/&amp;/g,'&').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&quot;/g,'"').replace(/&#39;/g,"'");
 const arr=v=>Array.isArray(v)||ArrayBuffer.isView(v),at=(v,i)=>arr(v)?v[i]:v;
 const css=v=>{if(typeof v!=='string')return null;const m=v.match(/^rgba?\(([^)]+)\)$/);if(!m)return v;const a=m[1].split(',').map(Number);return '#'+a.slice(0,3).map(n=>Math.max(0,Math.min(255,Math.round(n))).toString(16).padStart(2,'0')).join('')};
 const lines=['# FEDViz: '+id,'# pip install pandas matplotlib seaborn','import pandas as pd','import matplotlib.pyplot as plt','import seaborn as sns','','# Data used in the figure (one row per plotted point).','df = ['];
 const specs=[];
 data.forEach((t,i)=>{
  const x=t.x||[],y=t.y||[],n=Math.max(x.length||0,y.length||0);
  const mode=t.mode||'lines',kind=t.type==='bar'?'bar':t.type==='histogram'?'histogram':t.fill==='tonexty'?'band':mode.includes('lines')&&mode.includes('markers')?'line+points':mode.includes('markers')?'points':'line';
  const name=plain(t.name||t.legendgroup||''),color=css(at(t.marker?.color,0)||t.line?.color)||palette[i%palette.length];
  const invisible=kind==='line'&&t.line?.width===0;
  specs.push({kind,name,color,label:t.showlegend!==false&&!!name,alpha:t.opacity??(kind==='bar'?.45:1),width:t.line?.width??1.8,dash:({'dash':'--','dot':':','dashdot':'-.'})[t.line?.dash]||'-',marker:({'circle':'o','x':'x','diamond':'D','square':'s','triangle-up':'^'})[at(t.marker?.symbol,0)]||'o',size:t.marker?.size??8,pointAlpha:t.marker?.opacity??.7,horizontal:t.orientation==='h',invisible,fillAlpha:Number(String(t.fillcolor||'').match(/rgba\([^,]+,[^,]+,[^,]+,\s*([\d.]+)\)/)?.[1]||.2),pattern:({'/':'/','x':'x','.':'.'})[t.marker?.pattern?.shape]||''});
  for(let j=0;j<n;j++){
   const row={trace:i,group:name,x:x[j]??null,y:y[j]??null};
   if(arr(t.text))row.subject=plain(t.text[j]);
   if(arr(t.customdata))row.n=t.customdata[j];
   if(arr(t.marker?.color))row.color=css(t.marker.color[j]);
   if(t.width!==undefined)row.width=at(t.width,j);
   const formatData=v=>typeof v==='number'&&Number.isFinite(v)?v.toFixed(2):Array.isArray(v)||ArrayBuffer.isView(v)?'['+Array.from(v,formatData).join(', ')+']':v&&typeof v==='object'?'{'+Object.entries(v).map(([k,x])=>py(k)+': '+formatData(x)).join(', ')+'}':py(v);
   lines.push('    {'+Object.entries(row).map(([k,v])=>py(k)+': '+(k==='trace'?py(v):formatData(v))).join(', ')+'},');
  }
 });
 lines.push(']','df = pd.DataFrame(df)','','# Plot settings — change these to customize the figure.','sns.set_theme(style="ticks", context="notebook")','fig, ax = plt.subplots(figsize=(6, 4))','');
 const sub=i=>'df[df["trace"] == '+i+']';
 specs.forEach((s,i)=>{
  if(s.invisible)return;
  lines.push('# '+(s.name||s.kind)+' (trace '+i+')','d = '+sub(i));
  const label=s.label?', label='+py(s.name):'',col='color='+py(s.color),pointColor=arr(data[i].marker?.color)?'d["color"].fillna('+py(s.color)+')':py(s.color);
  if(s.kind==='bar'){
   const width=data[i].width!==undefined?'d["width"]':String(Math.max(.1,1-(layout.bargap??.35)));
   let shift=0;if(layout.barmode==='group'&&s.horizontal){const bars=specs.filter(z=>z.kind==='bar'&&z.horizontal);shift=(bars.indexOf(s)-(bars.length-1)/2)*.35}
   if(s.horizontal&&shift){lines.push('positions = list(range(len(d)))','ax.barh([v + '+shift+' for v in positions], d["x"], height=0.35, '+col+', alpha='+s.alpha+label+')','ax.set_yticks(positions, d["y"])')}
   else lines.push(s.horizontal?'ax.barh(d["y"], d["x"], color='+pointColor+', alpha='+s.alpha+label+')':'ax.bar(d["x"], d["y"], width='+width+', color='+pointColor+', alpha='+s.alpha+', hatch='+py(s.pattern)+label+')');
  }else if(s.kind==='band'&&i>0){
   lines.push('lower = '+sub(i-1),'ax.fill_between(d["x"].to_numpy(dtype=float), lower["y"].to_numpy(dtype=float), d["y"].to_numpy(dtype=float), color='+py(css(data[i].fillcolor)||s.color)+', alpha='+s.fillAlpha+', linewidth=0)');
  }else if(s.kind==='histogram'){
   lines.push('ax.hist(d["x"].dropna(), '+col+', alpha='+s.alpha+label+')');
  }else{
   if(s.kind!=='points')lines.push('ax.plot(d["x"], d["y"], '+col+', linewidth='+s.width+', linestyle='+py(s.dash)+', alpha='+s.alpha+label+')');
   if(s.kind!=='line')lines.push('ax.scatter(d["x"], d["y"], color='+pointColor+', marker='+py(s.marker)+', s='+Number(at(s.size,0)||8)**2+', alpha='+Number(at(s.pointAlpha,0)||.7)+(s.kind==='points'?label:'')+', zorder=3)');
  }
  lines.push('');
 });
 for(const shape of layout.shapes||[]){
  const color=py(css(shape.line?.color||shape.fillcolor)||'#999999'),style=py(({dash:'--',dot:':',dashdot:'-.'})[shape.line?.dash]||'-');
  if(shape.type==='rect'&&shape.yref==='paper'&&Number.isFinite(shape.x0)&&Number.isFinite(shape.x1))lines.push('ax.axvspan('+shape.x0+', '+shape.x1+', color='+color+', alpha='+(shape.opacity??.15)+', zorder=0)');
  if(shape.type==='line'&&shape.x0===shape.x1&&Number.isFinite(shape.x0))lines.push('ax.axvline('+shape.x0+', color='+color+', linestyle='+style+', linewidth='+(shape.line?.width??1)+')');
  else if(shape.type==='line'&&shape.y0===shape.y1&&Number.isFinite(shape.y0))lines.push('ax.axhline('+shape.y0+', color='+color+', linestyle='+style+', linewidth='+(shape.line?.width??1)+')');
 }
 for(const [axis,l] of [['x',layout.xaxis||{}],['y',layout.yaxis||{}]]){
  if(l.type==='log')lines.push('ax.set_'+axis+'scale("log")');
  if(l.title)lines.push('ax.set_'+axis+'label('+py(plain(l.title))+')');
  if(l.range?.length===2&&l.range.every(Number.isFinite))lines.push('ax.set_'+axis+'lim('+l.range.map(v=>l.type==='log'?10**v:v).join(', ')+')');
  if(l.tickvals?.length&&l.ticktext?.length===l.tickvals.length)lines.push('ax.set_'+axis+'ticks('+py(l.tickvals)+', '+py(l.ticktext.map(plain))+')');
 }
 if(layout.title)lines.push('ax.set_title('+py(plain(layout.title))+')');
 const anns=(layout.annotations||[]).filter(a=>a.text&&!a.showarrow);
 const paper=anns.filter(a=>a.xref==='paper'&&a.yref==='paper');if(paper.length)lines.push('ax.text(0.5, 1.02, '+py(paper.map(a=>plain(a.text)).join(' '))+', transform=ax.transAxes, ha="center", va="bottom", fontsize=9)');
 for(const a of anns.filter(a=>a.xref!=='paper'&&a.yref==='paper'&&Number.isFinite(a.x)&&Number.isFinite(a.y)))lines.push('ax.text('+a.x+', '+a.y+', '+py(plain(a.text))+', transform=ax.get_xaxis_transform(), ha="center", fontsize=9)');
 if(specs.some(s=>s.label))lines.push('ax.legend(frameon=False)');
 lines.push('sns.despine(ax=ax)','fig.tight_layout()','# fig.savefig("'+id.replace(/[^a-z0-9_-]/gi,'_')+'.pdf", bbox_inches="tight")','plt.show()','');
 return lines.join('\n');
}
// Export observation-level tables for categorical and paired plots, not rendering traces.
function observationPlotCode(id,info,layout){
 const py=v=>v===null||v===undefined||(typeof v==='number'&&!Number.isFinite(v))?'None':typeof v==='number'?String(v):typeof v==='boolean'?(v?'True':'False'):JSON.stringify(String(v));
 const list=values=>'['+values.map(py).join(', ')+']';
 const plain=v=>String(v?.text??v??'').replace(/<br\s*\/?>/gi,'\n').replace(/<[^>]*>/g,'').replace(/&amp;/g,'&').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&quot;/g,'"').replace(/&#39;/g,"'");
 const ungrouped=info.rows.every(r=>!r.group||r.group==='Unassigned'||r.group==='All');
 const columns=['filename',...(!ungrouped?['group']:[]),...(info.paired?['phase']:[]),...(info.daily?['day','hours']:[]),'value'];
 if(info.secondary&&info.rows.some(r=>r[info.secondary]&&r[info.secondary]!=='Unassigned'&&r[info.secondary]!=='All'))columns.push(info.secondary);
 const metric=plain(info.label||layout.yaxis?.title)||'value';
 const metricColumn=columns.filter(k=>k!=='value').includes(metric)?metric+' (value)':metric;
 const headers=columns.map(k=>k==='value'?metricColumn:k);
 const lines=['# FEDViz: '+id,'import pandas as pd','import matplotlib.pyplot as plt','import seaborn as sns','','df = [','    # '+headers.join(', ').replace(/[\r\n]+/g,' ')];
 for(const row of info.rows)lines.push('    ('+columns.map(k=>k==='value'&&Number.isFinite(row[k])&&!info.daily?row[k].toFixed(2):py(row[k])).join(', ')+'),');
 lines.push(']','df = pd.DataFrame(df, columns='+list(headers)+')','','sns.set_theme(style="ticks")','fig, ax = plt.subplots(figsize=(6, 4))');
 if(info.daily){
  if(ungrouped){lines.push('sns.barplot(data=df, x="day", y='+py(metricColumn)+', color='+py(info.colors[0]||'#38ad86')+', errorbar="se", capsize=0.08, alpha=0.75, ax=ax)');if(info.showRaw)lines.push('sns.stripplot(data=df, x="day", y='+py(metricColumn)+', color="gray", alpha=0.5, ax=ax)')}
  else {lines.push('order = '+list(info.groups),'colors = '+list(info.colors),'sns.barplot(data=df, x="day", y='+py(metricColumn)+', hue="group", hue_order=order, palette=colors, errorbar="se", capsize=0.08, alpha=0.75, ax=ax)');if(info.showRaw)lines.push('sns.stripplot(data=df, x="day", y='+py(metricColumn)+', hue="group", hue_order=order, palette=colors, dodge=True, legend=False, alpha=0.5, ax=ax)')}
 }else if(ungrouped&&info.paired){
  lines.push('order = ["Day", "Night"]','sns.barplot(data=df, x="phase", y='+py(metricColumn)+', order=order, color='+py(info.colors[0]||'#38ad86')+', errorbar=None, alpha=0.45, ax=ax)','sns.lineplot(data=df, x="phase", y='+py(metricColumn)+', units="filename", estimator=None, color="gray", marker="o", linewidth=0.6, alpha=0.5, sort=False, ax=ax)');
 }else if(ungrouped){
  lines.push('sns.barplot(data=df, y='+py(metricColumn)+', color='+py(info.colors[0]||'#38ad86')+', errorbar=None, alpha=0.45, ax=ax)','sns.stripplot(data=df, y='+py(metricColumn)+', color="gray", alpha=0.5, jitter=0.15, ax=ax)','ax.set_xticks([])');
 }else if(info.paired){
  const order=info.groups.flatMap(g=>['Day','Night'].map(p=>g+' | '+p));
  const colors=info.groups.flatMap((g,i)=>[info.colors[i],info.colors[i]]);
  lines.push('df["condition"] = df["group"] + " | " + df["phase"]','order = '+list(order),'colors = '+list(colors),'sns.barplot(data=df, x="condition", y='+py(metricColumn)+', order=order, hue="condition", palette=colors, legend=False, errorbar=None, alpha=0.45, ax=ax)','sns.lineplot(data=df, x="condition", y='+py(metricColumn)+', units="filename", estimator=None, hue="group", palette='+list(info.colors)+', marker="o", linewidth=0.6, alpha=0.5, legend=False, sort=False, ax=ax)');
 }else{
  lines.push('order = '+list(info.groups),'colors = '+list(info.colors),'sns.barplot(data=df, x="group", y='+py(metricColumn)+', order=order, hue="group", palette=colors, legend=False, errorbar=None, alpha=0.45, ax=ax)');
  lines.push('sns.stripplot(data=df, x="group", y='+py(metricColumn)+', order=order, color="gray", alpha=0.5, jitter=0.15, ax=ax)');
 }
 lines.push('ax.set_xlabel("")','ax.set_ylabel('+py(plain(info.label||layout.yaxis?.title))+')');
 if(layout.yaxis?.range?.length===2&&layout.yaxis.range.every(Number.isFinite))lines.push('ax.set_ylim('+layout.yaxis.range.join(', ')+')');
 for(const sh of layout.shapes||[])if(sh.type==='line'&&sh.y0===sh.y1&&Number.isFinite(sh.y0))lines.push('ax.axhline('+sh.y0+', color="gray", linestyle="--", linewidth=1)');
 const notes=(layout.annotations||[]).filter(a=>a.xref==='paper'&&a.yref==='paper'&&a.text).map(a=>plain(a.text));if(notes.length)lines.push('ax.set_title('+py(notes.join(' '))+', fontsize=10)');
 lines.push('sns.despine()','fig.tight_layout()','plt.show()','');return lines.join('\n');
}
const plotCodeRequests=new WeakMap();
function plotWithCode(id,data,layout,config={},exportData=null){
 const el=typeof id==='string'?$(id):id;
 if(!el)return;
 const token={};plotCodeRequests.set(el,token);
 const existing=el.querySelector('.fed-plot-code');if(existing)existing.remove();
 const result=(el._fullLayout?Plotly.react:Plotly.newPlot)(el,data,layout,{...config,displayModeBar:false});
 if(groupPlotRefreshPending)groupPlotRefreshPending.push(Promise.resolve(result));
 Promise.resolve(result).then(()=>{
  if(!el.isConnected||plotCodeRequests.get(el)!==token)return;
  
  const button=document.createElement('button');button.type='button';button.className='fed-plot-code';button.textContent='Export plot code';button.title='Download Python script with the plotted dataframe and code';
  button.onclick=()=>{const script=exportData?observationPlotCode(el.id,exportData,layout):pythonPlotCode(el.id,data,layout),blob=new Blob([script],{type:'text/x-python;charset=utf-8'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='FEDViz_'+String(el.id).replace(/[^a-z0-9_-]/gi,'_')+'_'+plotDownloadStamp()+'.py';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000)};
  el.append(button);
  if(el._fedInspectHandler&&el.removeListener)el.removeListener('plotly_click',el._fedInspectHandler);
  el._fedInspectHandler=ev=>{const point=ev.points?.[0],name=point?.customdata?.fedRecording;if(typeof name==='string')inspectRecordingPoint(name,el.dataset.helpMetric,el.dataset.helpContext)};
  if(data.some(t=>Array.isArray(t.customdata)&&t.customdata.some(v=>v&&typeof v.fedRecording==='string')))el.on?.('plotly_click',el._fedInspectHandler);
 }).catch(err=>console.error('Plot rendering failed',err));
 return result;
}

 // Label synthetic figures in the plot itself, including direct QC and upload
 // previews and image exports. The demo flag is also restored from .viz files.
 function syntheticPlotLayout(layout={}){
  const annotations=(layout.annotations||[]).filter(a=>a.name!=='fedviz-synthetic-label');
  if(!demoMode)return {...layout,annotations};
  return {...layout,annotations:[...annotations,{name:'fedviz-synthetic-label',text:'Synthetic data',xref:'paper',yref:'paper',x:1,y:1,xanchor:'right',yanchor:'top',xshift:-4,yshift:-3,showarrow:false,font:{size:10,color:'#888888'},opacity:.85}]};
 }
 // Place hover information outside the plotting area, never over observations.
 function bindQuietHover(node){
  if(!node?.on)return;
  if(node._fedQuietHover&&node.removeListener){node.removeListener('plotly_hover',node._fedQuietHover);node.removeListener('plotly_unhover',node._fedQuietUnhover)}
  let note=node.parentElement?.querySelector(':scope > .fed-hover-note');
  if(!note){note=document.createElement('div');note.className='fed-hover-note';note.setAttribute('aria-live','off');node.insertAdjacentElement('afterend',note)}
  node._fedQuietHover=ev=>{
   const p=ev.points?.[0];if(!p)return;
   const name=p.customdata?.fedRecording;
   const f=typeof name==='string'?files.find(r=>r.name===name):null;
   const id=f?String(f.meta.Mouse_ID||f.meta.id||f.name.split(/[\\/]/).pop().replace(/\.csv$/i,'')):'';
   const val=typeof p.y==='number'&&finite(p.y)?Number(p.y.toPrecision(4)).toString():'';
   note.textContent=id?(id+(val?' · '+val:'')):'';
  };
  node._fedQuietUnhover=()=>{note.textContent=''};
  note.textContent='';
  node.on('plotly_hover',node._fedQuietHover);node.on('plotly_unhover',node._fedQuietUnhover);
 }
 for(const method of ['newPlot','react']){
  const original=Plotly[method];
  Plotly[method]=function(el,data,layout,config){
   const locked=syntheticPlotLayout(layout);locked.dragmode=false;for(const k of Object.keys(locked))if(/^[xy]axis\d*$/.test(k))locked[k]={...locked[k],fixedrange:true};for(const k of ['xaxis','yaxis'])locked[k]={...locked[k],fixedrange:true};const quietData=data.map(t=>({...t,hoverinfo:t.hoverinfo==='skip'?'skip':'none',hovertemplate:null}));const result=original.call(this,el,quietData,locked,{...config,scrollZoom:false,doubleClick:false});Promise.resolve(result).then(gd=>{const node=gd&&gd.nodeType===1?gd:typeof el==='string'?document.getElementById(el):el;if(node?.isConnected){bindPlotMetricHelp(node,node.dataset.helpMetric,node.dataset.helpXMetric,node.dataset.helpContext);bindQuietHover(node)}}).catch(()=>{});return result;
  };
 }

// Clock-time dark phases, clipped to the observed time window.
function previewNightShapes(start,end,unit=3600000){
 const H=3600000,shapes=[];if(!finite(start)||!finite(end)||end<=start)return shapes;
 const day=Math.floor(start/(24*H))*24*H;
 for(let t=day+(circLightsOff-24)*H;t<end&&shapes.length<3660;t+=24*H){
  const lo=Math.max(start,t),hi=Math.min(end,t+12*H);
  if(hi>lo)shapes.push({type:'rect',xref:'x',yref:'paper',x0:(lo-start)/unit,x1:(hi-start)/unit,y0:0,y1:1,fillcolor:'#888888',opacity:.16,line:{width:0},layer:'below'});
 }return shapes;
}
// Within-recording reference: constant average pellet rate or sample mean activity.
function previewMeanTrace(end,value,name){
 return {type:'scatter',mode:'lines',x:[0,end],y:name==='Mean pellet rate'?[0,value]:[value,value],name,line:{color:'#9299a5',dash:'dash',width:1.3},hovertemplate:name+'<extra></extra>',showlegend:false};
}
// Choose a diagnostic matching the clicked metric when a meaningful series exists.
function recordingMetricPreview(f,metric,context){
 const H=3600000,rows=f.rows,valid=rows.filter(r=>finite(r.t));if(!valid.length)return null;
 const start=valid.reduce((m,r)=>Math.min(m,r.t),Infinity),end=valid.reduce((m,r)=>Math.max(m,r.t),start),unit=end-start>48*H?24*H:H;
 const elapsed=t=>(t-start)/unit,clockLabel=unit===24*H?'Days':'Hours';
 let x=[],y=[],label='',xlabel=clockLabel,fit=null,refLabel='',range,shapes=previewNightShapes(start,end,unit),mode='lines+markers';
 if(isBeam(f)){
  const fields={BEAM_activity_mean:'activity',BEAM_inactivity_mean:'inactivity',BEAM_temperature_C:'temperature',BEAM_humidity_pct:'humidity',BEAM_pressure_hPa:'pressure',BEAM_lux:'lux',BEAM_battery_V:'battery'};
  const key=fields[metric]||(/^BEAM_inactivity/.test(metric)?'inactivity':/^BEAM_activity|^BEAM_cosinor/.test(metric)?'activity':'');
  if(!key||key==='activity'&&context!=='circPhase')return null;
  const scale=['activity','inactivity'].includes(key)?100:1;
  let prev;for(const r of valid){if(finite(prev)&&(r.t<prev||r.t-prev>H)){x.push(null);y.push(null)}x.push(elapsed(r.t));y.push(finite(r[key])?r[key]*scale:null);prev=r.t}
  label=key==='activity'?'Activity (%)':key==='inactivity'?'Inactivity (%)':axisLabel(metric);mode='lines';
 }else if(context==='circPhase'||context==='circadian'){
  if(!metric||!circMetricSupported(metric))return null;
  const p=circProfile(f,[metric]);if(!p)return null;
  x=Array.from({length:24},(_,i)=>i);y=x.map(h=>{const b=p.clock[h];return b.weights[metric]>0?b.sums[metric]/b.weights[metric]:null});
  xlabel='Clock hour';label=axisLabel(metric);shapes=previewNightShapes(0,24*H,H);
 }else if(/^Learning_/.test(metric)){
  const cohort=taskLearningRecords(analyzed()),r=cohort.records.find(r=>r.f.name===f.name);
  if(!r||!r.v.Learning_included||cohort.cutoff<2)return null;
  const bandit=isBandit(f),bin=learningBinTrials;y=r.progress.values.slice(0,cohort.cutoff).map(v=>bandit?100*v:v);x=y.map((_,i)=>(i+1)*bin);
  const slope=(bandit?r.v.Learning_index_pp_per_100_trials:r.v.Learning_index_pp_per_100_pokes)/100,center=mean(x),m=mean(y);
  fit={x:[x[0],x.at(-1)],y:[m+slope*(x[0]-center),m+slope*(x.at(-1)-center)]};refLabel='Solid: individual linear fit';xlabel=bandit?'Trials':'Pokes';label='Accuracy (%)';range=[0,100];shapes=[];
 }else if(/accuracy/i.test(metric)&&!/^PeakAccuracy|^PostReversal/.test(metric)){
  const a=rows.filter(r=>finite(r.t)&&choice(r)&&['Left','Right'].includes(r.rich)&&!r.probConflict),bin=learningBinTrials;
  for(let i=0;i<a.length;i+=bin){const b=a.slice(i,i+bin);x.push(i+b.length);y.push(100*mean(b.map(r=>+(r.e===r.rich))))}label='Accuracy (%)';xlabel=isBandit(f)?'Trials':'Pokes';range=[0,100];shapes=[];
 }else if(metric==='Win-stay'||metric==='Lose-shift'){
  const a=trials(rows),bin=learningBinTrials;
  for(let i=0;i<a.length-1;i+=bin){const pairs=a.slice(i,Math.min(i+bin,a.length-1)).map((r,j)=>[r,a[i+j+1]]).filter(([r,q])=>eligibleChoicePair(r,q)&&!!r.reward===(metric==='Win-stay'));x.push(Math.min(i+bin,a.length-1));y.push(pairs.length?100*mean(pairs.map(([r,q])=>+(metric==='Win-stay'?r.e===q.e:r.e!==q.e))):null)}
  label=metric+' (%)';xlabel='Trials';range=[0,100];shapes=[];
 }else if(isPR1(f)&&/breakpoint|numberofblocks/i.test(metric)){
  const runs=completedPRRuns(rows);x=runs.map((_,i)=>i+1);y=runs.map(r=>r.breakpoint);label='Breakpoint';xlabel='Completed run';shapes=[];
 }else if(/^Meal_/.test(metric)){
  const m=cachedMealData(f);if(!m.eligible)return null;
  if(/IPI|intermeal_interval/i.test(metric)){x=m.intervals.map(r=>elapsed(r.t));y=m.intervals.map(r=>r.dt);label='Interpellet interval (s)'}
  else {const runs=m.runs;x=runs.map(r=>elapsed(r[0]));y=runs.map(r=>/duration/i.test(metric)?(r.at(-1)-r[0])/1000:r.length);label=/duration/i.test(metric)?'Feeding bout duration (s)':'Pellets per feeding bout'}
 }else if(/^(Total_pokes|Left_Poke|Right_Poke)$/.test(metric)){
  let count=0;x=[0];y=[0];for(const r of valid){if(metric==='Left_Poke'?r.e==='Left':metric==='Right_Poke'?r.e==='Right':choice(r)||r.e==='Poke'){x.push(elapsed(r.t));y.push(++count)}}x.push(elapsed(end));y.push(count);label='Cumulative '+(metric==='Left_Poke'?'left pokes':metric==='Right_Poke'?'right pokes':'pokes');mode='lines';
 }else return null;
 if(!y.some(finite))return null;
 const traces=[{type:'scatter',mode,x,y,line:{color:'#7796bb',width:2,dash:fit?'dash':'solid'},marker:{size:5},connectgaps:false,showlegend:false}];
 if(fit)traces.push({type:'scatter',mode:'lines',...fit,line:{color:'#7796bb',width:3.5},showlegend:false});
 else if(!/^Cumulative/.test(label)){const avg=mean(y.filter(finite)),xx=x.filter(finite);if(finite(avg)&&xx.length){traces.unshift({type:'scatter',mode:'lines',x:[Math.min(...xx),Math.max(...xx)],y:[avg,avg],line:{color:'#9299a5',width:1.3,dash:'dash'},showlegend:false});refLabel='Dashed: mean of displayed values'}}
 return {traces,shapes,label,xlabel,range,refLabel};
}
function inspectorReference(panel,text){if(!text)return;const note=document.createElement('div');note.className='inspector-reference';note.textContent=text;panel.append(note)}
function inspectRecordingPoint(name,metric='',context=''){
 const f=files.find(r=>r.name===name);if(!f)return;
 const dialog=$('recordingInspector'),panel=$('recordingInspectorPlot');
 $('recordingInspectorTitle').textContent=f.meta.Mouse_ID||f.meta.id||f.name.split(/[\\/]/).pop();
 for(const p of panel.querySelectorAll('.js-plotly-plot'))Plotly.purge(p);panel.replaceChildren();
 if(!dialog.open)dialog.showModal();
 const scoped=sliceFile(f),diagnostic=recordingMetricPreview(scoped,metric,context);
 if(diagnostic){
  const node=document.createElement('div');panel.append(node);
  Plotly.newPlot(node,diagnostic.traces,{height:260,margin:{l:55,r:12,t:12,b:45},showlegend:false,xaxis:{title:diagnostic.xlabel,showgrid:false},yaxis:{title:diagnostic.label,showgrid:false,...(diagnostic.range?{range:diagnostic.range}:{})},shapes:diagnostic.shapes,font:{size:11}},{responsive:true,displayModeBar:false,displaylogo:false});
  inspectorReference(panel,diagnostic.refLabel);return;
 }
 const a=qcSlice(f).rows.filter(r=>finite(r.t)),beam=isBeam(f);
 if(!a.length){panel.textContent='No valid timestamps.';return}
 const start=a.reduce((m,r)=>Math.min(m,r.t),Infinity),span=a.reduce((m,r)=>Math.max(m,r.t),start)-start,unit=span>48*3600000?86400000:3600000;
 const x=[],y=[],jams=[],jamY=[],shapes=[];let count=0,prev=null;
 for(const r of a){
  const t=(r.t-start)/unit;
  if(prev!==null&&r.t-prev>28800000){shapes.push({type:'rect',xref:'x',yref:'paper',x0:(prev-start)/unit,x1:t,y0:0,y1:1,fillcolor:'rgba(220,150,55,.23)',line:{width:0},layer:'below'});x.push(t);y.push(null)}
  if(r.e==='Pellet')count++;
  const v=beam?(finite(r.activity)?r.activity*100:null):count;
  x.push(t);y.push(v);
  if(!beam&&finite(r.mt)&&r.mt>50){jams.push(t);jamY.push(v)}
  prev=r.t;
 }
 const traces=[{type:'scatter',mode:'lines',x,y,line:{color:'#7796bb',width:2,shape:beam?'linear':'hv'},name:beam?'Activity':'Pellets',showlegend:false,connectgaps:false}];
 if(jams.length)traces.push({type:'scatter',mode:'markers',x:jams,y:jamY,name:'Potential jam',marker:{color:'#d66b6b',size:8,symbol:'diamond'},hovertemplate:'Potential pellet jam<extra></extra>'});
 if(shapes.length)traces.push({type:'scatter',mode:'markers',x:[null],y:[null],name:'Gap >8 h',marker:{color:'#dca037',symbol:'square',size:9}});
 const gapCount=shapes.length;shapes.unshift(...previewNightShapes(start,start+span,unit));
 const reference=beam?mean(a.map(r=>r.activity).filter(finite))*100:count;
 if(span>0&&finite(reference))traces.unshift(previewMeanTrace(span/unit,reference,beam?'Mean activity':'Mean pellet rate'));
 const node=document.createElement('div');panel.append(node);
 Plotly.newPlot(node,traces,{height:260,margin:{l:55,r:12,t:12,b:45},showlegend:!!(jams.length||gapCount),legend:{orientation:'h',x:0,y:1.06,font:{size:10}},xaxis:{title:unit===86400000?'Days':'Hours',showgrid:false},yaxis:{title:beam?'Activity (%)':'Pellets',rangemode:'tozero',showgrid:false},shapes,font:{size:11}},{responsive:true,displayModeBar:false,displaylogo:false});
 inspectorReference(panel,span>0&&finite(reference)?(beam?'Dashed: mean activity':'Dashed: average pellet rate'):'');
}
