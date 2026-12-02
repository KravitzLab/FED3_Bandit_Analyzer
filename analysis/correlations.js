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
let correlationMode='pooled';
function correlationMatrix(fs){
 const available=new Set(allNames()),ms=picked.filter(m=>available.has(m)),rows=fs.map(f=>({f,v:summary(f),g:group(f,gx),h:group(f,gh)})),groups=uniqueGroups(fs,gx),hues=uniqueGroups(fs,gh);
 $('summary').textContent=fs.length+' recordings retained';
 const body=$('body');body.innerHTML='<div class="actions"><label><input type="radio" name="corrMode" value="pooled" '+(correlationMode==='pooled'?'checked':'')+'> Pooled</label> <label><input type="radio" name="corrMode" value="separate" '+(correlationMode==='separate'?'checked':'')+'> Separate groups</label></div><p>One point per recording. Pearson correlations; missing values omitted pairwise. BH adjustment across all displayed group/pair tests. Repeated mouse IDs may violate independence.</p><div id="corrContent"></div>';
 body.querySelectorAll('[name="corrMode"]').forEach(el=>el.onchange=()=>{correlationMode=el.value;body.querySelectorAll('.js-plotly-plot').forEach(el=>Plotly.purge(el));correlationMatrix(fs)});
 const content=$('corrContent');if(ms.length<2){content.textContent='Select at least two metrics.';return}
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
  plotWithCode(id,traces,{height:(large?400:245)+Math.max(0,fits.length-1)*15,margin:{l:55,r:15,t:40+Math.max(0,fits.length-1)*15,b:55},font:{size:10},xaxis:ax(a),yaxis:ax(b),title:{text:label,font:{size:11}},showlegend:large},{responsive:true,displaylogo:false});
 }
 if(ms.length<=5){content.innerHTML='<div style="overflow:auto"><div class="correlation-grid" style="grid-template-columns:repeat('+ms.length+', minmax(245px,1fr));min-width:'+(ms.length*245)+'px">'+ms.map((m,i)=>ms.map((_,j)=>i<j?'<div></div>':i===j?'<div class="correlation-diagonal">'+esc(axisLabel(m))+'</div>':'<div id="corr_'+i+'_'+j+'"></div>').join('')).join('')+'</div></div>';for(const [key,p] of pairs)preview('corr_'+key.replace(',','_'),p);return}
 content.innerHTML='<p>Click a heatmap cell to inspect its scatterplot. Colors show signed Pearson r; gray cells have insufficient data.</p><div id="corrPreview" hidden></div>'+sets.map((s,i)=>'<h3>'+esc(s.name)+'</h3><div id="corrHeat'+i+'"></div>').join('');
 const labels=ms.map(axisLabel);
 sets.forEach((s,k)=>{const z=ms.map((_,i)=>ms.map((_,j)=>i===j?null:signed(pairs.get(Math.max(i,j)+','+Math.min(i,j)).fits[k]))),customdata=ms.map((_,i)=>ms.map((_,j)=>{if(i===j)return '';const o=pairs.get(Math.max(i,j)+','+Math.min(i,j)).fits[k];return 'n='+o.n+' · p '+fmt(o.fit?.p)+' · BH '+fmt(o.q)})),el=$('corrHeat'+k);
  Plotly.newPlot(el,[{type:'heatmap',z,x:labels,y:labels,customdata,zmin:-1,zmax:1,colorscale:[[0,'#356bb0'],[.5,'#f5f5f5'],[1,'#b64b4b']],hoverongaps:false,hovertemplate:'%{x} / %{y}<br>r=%{z:.3f}<br>%{customdata}<extra></extra>',colorbar:{title:'r'}}],{height:Math.min(950,Math.max(350,ms.length*23+150)),margin:{l:135,r:30,t:15,b:130},xaxis:{tickangle:-60,automargin:true},yaxis:{autorange:'reversed',automargin:true},plot_bgcolor:'#ddd'},{responsive:true,displaylogo:false}).then(()=>{if(!el.isConnected)return;el.on('plotly_click',e=>{const pt=e.points[0],ij=pt.pointNumber;if(!Array.isArray(ij))return;const [i,j]=ij;if(i===j)return;const p=pairs.get(Math.max(i,j)+','+Math.min(i,j));if(!p)return;const box=$('corrPreview');if(!box)return;const old=$('corrDetail');if(old?._fullLayout)Plotly.purge(old);box.hidden=false;box.innerHTML='<button id="corrClose" type="button">Close preview</button><div id="corrDetail"></div>';preview('corrDetail',p,true);$('corrClose').onclick=()=>{Plotly.purge($('corrDetail'));box.hidden=true;box.replaceChildren()};box.scrollIntoView({block:'nearest'})})});
 });
}
