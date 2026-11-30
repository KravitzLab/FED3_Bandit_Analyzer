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
function correlationMatrix(fs){
 const ms=picked.filter(m=>allNames().includes(m));
 $('summary').textContent=fs.length+' recordings retained';
 if(ms.length<2){$('body').innerHTML='<p>Select at least two metrics in the sidebar.</p>';return}
 const rows=fs.map(f=>({f,v:summary(f)})),groups=uniqueGroups(fs,gx),hues=uniqueGroups(fs,gh);
 let html='<p>One point per '+(analysisUnit==='Mouse'?'mouse (mean across its retained recordings)':'retained file')+'. Linear fits and two-sided Pearson p-values are pooled across groups; missing values are omitted pairwise. BH-adjusted p-values cover all displayed pairs. Repeated mouse IDs may violate independence.</p><div style="overflow:auto"><div class="correlation-grid" style="grid-template-columns:repeat('+ms.length+', minmax(245px,1fr));min-width:'+(ms.length*245)+'px">';
 for(let i=0;i<ms.length;i++)for(let j=0;j<ms.length;j++)html+=i<j?'<div></div>':i===j?'<div class="correlation-diagonal">'+esc(axisLabel(ms[i]))+'</div>':'<div class="correlation-cell" id="corr_'+i+'_'+j+'"></div>';
 $('body').innerHTML=html+'</div></div>';
 const pairs=[];for(let i=1;i<ms.length;i++)for(let j=0;j<i;j++){const valid=rows.filter(r=>finite(r.v[ms[j]])&&finite(r.v[ms[i]]));pairs.push(correlationFit(valid.map(r=>r.v[ms[j]]),valid.map(r=>r.v[ms[i]]))?.p??NaN)}const corrected=bhAdjust(pairs);let pairIndex=0;
 for(let i=1;i<ms.length;i++)for(let j=0;j<i;j++){
 const a=ms[j],b=ms[i],valid=rows.filter(r=>finite(r.v[a])&&finite(r.v[b])),x=valid.map(r=>r.v[a]),y=valid.map(r=>r.v[b]),fit=correlationFit(x,y),id='corr_'+i+'_'+j;
 const traces=[];
 for(const g of groups)for(const [k,h] of hues.entries()){
 const v=valid.filter(r=>group(r.f,gx)===g&&group(r.f,gh)===h);if(!v.length)continue;
 traces.push({type:'scatter',mode:'markers',x:v.map(r=>r.v[a]),y:v.map(r=>r.v[b]),text:v.map(r=>esc(r.f.name)),name:g+(gh?' | '+h:''),marker:{color:color(g),symbol:['circle','x','diamond','square'][k%4],size:7,opacity:.5},showlegend:false});}
 if(fit){const lo=Math.min(...x),hi=Math.max(...x);traces.push({type:'scatter',mode:'lines',x:[lo,hi],y:[lo,hi].map(v=>fit.intercept+fit.slope*v),line:{color:'#454545',width:1.5},hoverinfo:'skip',showlegend:false})}
 const pBH=corrected[pairIndex++];const label=fit?'R² = '+fit.r2.toFixed(3)+' · p '+(fit.p<.001?'< 0.001':'= '+fit.p.toFixed(3))+' · BH '+(pBH<.001?'< 0.001':'= '+pBH.toFixed(3))+' · n = '+valid.length:'Fit unavailable · n = '+valid.length;
 const ax=m=>({title:{text:axisLabel(m),font:{size:11}},showgrid:false,zeroline:false,showline:true,automargin:true,autorange:true});
 Plotly.newPlot(id,traces,{height:245,margin:{l:48,r:12,t:30,b:45},font:{size:10,color:'#233448'},xaxis:ax(a),yaxis:ax(b),title:{text:label,font:{size:11}},showlegend:false,paper_bgcolor:'#fff',plot_bgcolor:'#fff'},{responsive:true,displaylogo:false});
 }
}



