// FEDViz — analysis/correlations.js
function correlationFit(x,y){
 const n=x.length;if(n<3)return null;
 const mx=mean(x),my=mean(y);let xx=0,yy=0,xy=0;
 for(let i=0;i<n;i++){const a=x[i]-mx,b=y[i]-my;xx+=a*a;yy+=b*b;xy+=a*b}
 if(!(xx>0&&yy>0))return null;
 const r=Math.max(-1,Math.min(1,xy/Math.sqrt(xx*yy))),r2=r*r,slope=xy/xx;
 const p=r2>=1?0:jStat.beta.cdf(1-r2,(n-2)/2,.5);
 return {r2,p,slope,intercept:my-slope*mx};
}
let correlationMode='pooled',correlationSelectedPair=null;
function correlationMatrix(fs){
 const available=new Set(allNames()),ms=picked.filter(m=>available.has(m)),rows=fs.map(f=>({f,v:summary(f),g:group(f,gx),h:group(f,gh)})),groups=uniqueGroups(fs,gx),hues=uniqueGroups(fs,gh);
 $('summary').textContent=fs.length+' recordings retained';
 const body=$('body'),retainedPreview=body.querySelector('#corrPreview');if(retainedPreview)retainedPreview.remove();body.innerHTML='<div class="actions"><label><input type="radio" name="corrMode" value="pooled" '+(correlationMode==='pooled'?'checked':'')+'> Pooled</label> <label><input type="radio" name="corrMode" value="separate" '+(correlationMode==='separate'?'checked':'')+'> Separate groups</label></div><p>One point per recording. Pearson correlations; missing values omitted pairwise. BH adjustment across all displayed group/pair tests. Repeated mouse IDs may violate independence.</p><div id="corrContent"></div>';
 body.querySelectorAll('[name="corrMode"]').forEach(el=>el.onchange=()=>{correlationMode=el.value;body.querySelectorAll('.js-plotly-plot').forEach(el=>{if(el.id!=='corrDetail')Plotly.purge(el)});correlationMatrix(fs)});
 const content=$('corrContent');if(ms.length<2){if(retainedPreview?.querySelector('#corrDetail')?._fullLayout)Plotly.purge(retainedPreview.querySelector('#corrDetail'));content.textContent='Select at least two metrics.';return}
 const separate=correlationMode==='separate',sets=separate?groups.map(g=>({name:g,rows:rows.filter(r=>r.g===g)})):[{name:'Pooled',rows}],pairs=new Map(),tests=[];
 for(let i=1;i<ms.length;i++)for(let j=0;j<i;j++){
  const a=ms[j],b=ms[i],valid=rows.filter(r=>finite(r.v[a])&&finite(r.v[b])),fits=sets.map(s=>{const v=separate?valid.filter(r=>r.g===s.name):valid,x=v.map(r=>r.v[a]),y=v.map(r=>r.v[b]),fit=correlationFit(x,y),o={name:s.name,fit,n:v.length,x,y};tests.push(o);return o});pairs.set(i+','+j,{a,b,valid,fits});
 }
 const adj=bhAdjust(tests.map(o=>o.fit?.p??NaN));tests.forEach((o,i)=>o.q=adj[i]);
 const fmt=p=>!finite(p)?'NA':p<.001?'<0.001':p.toFixed(3);
 const signed=o=>o.fit?Math.sign(o.fit.slope)*Math.sqrt(o.fit.r2):null;
 function preview(id,p,large=false){
  const {a,b,valid,fits}=p,traces=[];
  for(const g of groups)for(const [k,h] of hues.entries()){const v=valid.filter(r=>r.g===g&&r.h===h);if(v.length)traces.push({type:'scatter',mode:'markers',x:v.map(r=>r.v[a]),y:v.map(r=>r.v[b]),text:v.map(r=>esc(r.f.name)),name:esc(g+(gh?' | '+h:'')),marker:{color:color(g),symbol:['circle','x','diamond','square'][k%4],size:7,opacity:.6},showlegend:large})}
  for(const o of fits){if(!o.fit)continue;const lo=o.x.reduce((a,b)=>Math.min(a,b),Infinity),hi=o.x.reduce((a,b)=>Math.max(a,b),-Infinity);traces.push({type:'scatter',mode:'lines',x:[lo,hi],y:[lo,hi].map(x=>o.fit.intercept+o.fit.slope*x),line:{color:separate?color(o.name):'#454545',width:2},name:esc(o.name)+' fit',showlegend:false})}
  const label=fits.map(o=>esc(o.name)+': '+(o.fit?'r='+signed(o).toFixed(2)+' · p '+fmt(o.fit.p)+' · BH '+fmt(o.q):'fit unavailable')+' · n='+o.n).join('<br>');
  const ax=m=>({title:{text:axisLabel(m),font:{size:11}},showgrid:false,zeroline:false,showline:true,automargin:true});
  plotWithCode(id,traces,{height:(large?300:245)+Math.max(0,fits.length-1)*15,margin:{l:55,r:15,t:40+Math.max(0,fits.length-1)*15,b:large?85:55},font:{size:10},xaxis:ax(a),yaxis:ax(b),title:{text:label,font:{size:11}},showlegend:large,legend:{orientation:'h',y:-.25}},{responsive:true,displaylogo:false});
 }
 if(ms.length<=5){if(retainedPreview?.querySelector('#corrDetail')?._fullLayout)Plotly.purge(retainedPreview.querySelector('#corrDetail'));content.innerHTML='<div style="overflow:auto"><div class="correlation-grid" style="grid-template-columns:repeat('+ms.length+', minmax(245px,1fr));min-width:'+(ms.length*245)+'px">'+ms.map((m,i)=>ms.map((_,j)=>i<j?'<div></div>':i===j?'<div class="correlation-diagonal">'+esc(axisLabel(m))+'</div>':'<div id="corr_'+i+'_'+j+'"></div>').join('')).join('')+'</div></div>';for(const [key,p] of pairs)preview('corr_'+key.replace(',','_'),p);return}
 content.innerHTML='<p>Click a heatmap cell to inspect its scatterplot. Colors show signed Pearson r; gray cells have insufficient data.</p><div class="corr-heat-layout"><div class="corr-heat-main">'+sets.map((s,i)=>'<h3>'+esc(s.name)+'</h3><div id="corrHeat'+i+'"></div>').join('')+'</div><aside id="corrPreview" class="corr-preview-side"><p>Click a heatmap cell to preview its scatterplot.</p><div id="corrDetail"></div></aside></div>';
 if(retainedPreview)$('corrPreview').replaceWith(retainedPreview);
 const labels=ms.map(axisLabel);
 function openCell(i,j){if(i===j)return;const p=pairs.get(Math.max(i,j)+','+Math.min(i,j)),box=$('corrPreview');if(!p||!box)return;correlationSelectedPair=[p.a,p.b];const key=Math.max(i,j)+','+Math.min(i,j);content.querySelectorAll('.corr-heat-cell').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.pair===key)));const hint=box.querySelector('p');if(hint)hint.remove();preview('corrDetail',p,true)}
 function cellColor(v){if(v===null)return null;const a=Math.abs(v),end=v<0?[53,107,176]:[182,75,75];return 'rgb('+end.map(x=>Math.round(245+(x-245)*a)).join(',')+')'}
 sets.forEach((s,k)=>{
  const el=$('corrHeat'+k),wrap=document.createElement('div');wrap.className='corr-heat-scroll';
  const table=document.createElement('table');table.className='corr-heat-table';table.setAttribute('aria-label',s.name+' Pearson correlation matrix');
  const head=table.createTHead().insertRow();head.append(document.createElement('th'));labels.forEach(label=>{const th=document.createElement('th');th.scope='col';th.textContent=label;head.append(th)});
  const tbody=table.createTBody();
  labels.forEach((label,i)=>{const tr=tbody.insertRow(),th=document.createElement('th');th.scope='row';th.textContent=label;tr.append(th);labels.forEach((_,j)=>{
   const td=tr.insertCell();if(i===j){td.className='corr-heat-diagonal';td.textContent='—';return}
   const o=pairs.get(Math.max(i,j)+','+Math.min(i,j)).fits[k],v=signed(o),b=document.createElement('button');b.type='button';b.className='corr-heat-cell'+(v===null?' corr-heat-missing':'');b.textContent=v===null?'NA':v.toFixed(2);if(v!==null){b.style.background=cellColor(v);b.style.color=Math.abs(v)>.68?'#fff':'#182333'}
   const detail=labels[i]+' / '+labels[j]+' · '+s.name+' · r='+(v===null?'NA':v.toFixed(3))+' · n='+o.n+' · p '+fmt(o.fit?.p)+' · BH '+fmt(o.q);b.title=detail;b.setAttribute('aria-label',detail);b.setAttribute('aria-pressed','false');b.dataset.pair=Math.max(i,j)+','+Math.min(i,j);b.onclick=()=>openCell(i,j);td.append(b);
  })});
  wrap.append(table);el.append(wrap);const legend=document.createElement('div');legend.className='corr-heat-legend';legend.innerHTML='<span>−1</span><span class="corr-heat-gradient"></span><span>+1</span><span> Pearson r</span>';el.append(legend);
 });
 if(correlationSelectedPair){const [a,b]=correlationSelectedPair.map(m=>ms.indexOf(m));if(a>=0&&b>=0&&a!==b)openCell(a,b);else{correlationSelectedPair=null;const box=$('corrPreview'),old=$('corrDetail');if(old?._fullLayout)Plotly.purge(old);box.innerHTML='<p>Click a heatmap cell to preview its scatterplot.</p><div id="corrDetail"></div>'}}
}
