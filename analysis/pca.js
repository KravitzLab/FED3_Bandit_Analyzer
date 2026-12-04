// FEDViz — analysis/pca.js
function computePCA(matrix){
 const n=matrix.length,p=matrix[0].length;
 const centers=Array.from({length:p},(_,j)=>mean(matrix.map(r=>r[j])));
 const scales=centers.map((c,j)=>Math.sqrt(matrix.reduce((a,r)=>a+(r[j]-c)**2,0)/(n-1)));
 if(scales.some(v=>!finite(v)||v<=0))throw Error('PCA requires nonconstant metrics.');
 const z=matrix.map(r=>r.map((v,j)=>(v-centers[j])/scales[j]));
 const wide=n<p,svd=numeric.svd(wide?numeric.transpose(z):z),vectors=wide?svd.U:svd.V;
 const order=svd.S.map((v,i)=>i).sort((a,b)=>svd.S[b]-svd.S[a]);
 const total=svd.S.reduce((sum,v)=>sum+v*v,0);
 if(!(total>0)||svd.S[order[1]]<=svd.S[order[0]]*1e-10)throw Error('The selected data have fewer than two independent components.');
 const components=order.slice(0,2).map(k=>{
  const weights=vectors.map(row=>row[k]);
  const anchor=weights.reduce((best,v,i)=>Math.abs(v)>Math.abs(weights[best])?i:best,0);
  const sign=weights[anchor]<0?-1:1;
  return {weights:weights.map(v=>v*sign),variance:100*svd.S[k]**2/total};
 });
 const scores=z.map(row=>components.map(c=>numeric.dot(row,c.weights)));
 return {components,scores};
}
function pcaView(fs){
 const requested=uniq(picked.filter(m=>allNames().includes(m))),recordings=fs.map(f=>({id:f.name,mouseID:f.meta.Mouse_ID||f.meta.id||'',g:group(f,gx),h:group(f,gh),v:summary(f)}));
 const omitted=requested.filter(m=>{const v=recordings.map(o=>o.v[m]).filter(finite);return v.length<2||v.every(x=>x===v[0])});
 let ms=requested.filter(m=>!omitted.includes(m)),valid=[];
 // Remove constants introduced by complete-case filtering, then recompute eligibility.
 while(ms.length>=2){
  valid=recordings.filter(o=>ms.every(m=>finite(o.v[m])));
  if(valid.length<3)break;
  const constant=ms.filter(m=>valid.every(o=>o.v[m]===valid[0].v[m]));
  if(!constant.length)break;
  omitted.push(...constant);ms=ms.filter(m=>!constant.includes(m));
 }
 const notes=[];
 if(omitted.length)notes.push('Omitted unavailable or constant metrics: '+omitted.map(axisLabel).join(', '));
 const missing=ms.length>=2?recordings.map(o=>({id:o.id,metrics:ms.filter(m=>!finite(o.v[m]))})).filter(o=>o.metrics.length):[];
 $('summary').textContent='PCA · '+valid.length+' of '+recordings.length+' recordings · '+ms.length+' metrics';
 $('metricsCSV').style.display='none';
 const missingCounts=ms.map(m=>({m,n:missing.filter(o=>o.metrics.includes(m)).length})).filter(o=>o.n).sort((a,b)=>b.n-a.n);
 const missingHtml=missing.length?'<details class="pca-warning" style="margin:8px 0"><summary style="cursor:pointer">'+missing.length+' recordings omitted for missing selected metrics</summary><div style="margin:8px 0 8px 16px"><strong>Missing metrics</strong><ul>'+missingCounts.map(o=>'<li>'+esc(axisLabel(o.m))+' — '+o.n+' recording'+(o.n===1?'':'s')+'</li>').join('')+'</ul><details><summary>View affected recordings</summary><table><thead><tr><th>Recording</th><th>Missing metrics</th></tr></thead><tbody>'+missing.map(o=>'<tr><td>'+esc(o.id)+'</td><td>'+esc(o.metrics.map(axisLabel).join(', '))+'</td></tr>').join('')+'</tbody></table></details></div></details>':'';
 const noteHtml=(notes.length?'<p class="pca-warning">'+esc(notes.join(' · '))+'</p>':'')+missingHtml;
 if(ms.length<2||valid.length<3){$('body').innerHTML='<p>PCA requires at least 3 recordings with complete data and 2 nonconstant selected metrics.</p>'+noteHtml;return}
 let result;
 try{result=computePCA(valid.map(o=>ms.map(m=>o.v[m])))}catch(e){$('body').innerHTML='<p>'+esc(e.message)+'</p>'+noteHtml;return}
 $('body').innerHTML='<p class="pca-method">Z-scored metrics; complete-case PCA.  Loadings ranked by combined PC1/PC2 squared coefficient.</p>'+noteHtml+'<div class="pca-grid"><div>'+plotDiv('pcaScores')+'</div><div>'+plotDiv('pcaLoadings')+'</div></div><div class="actions"><button id="pcaScoresCSV">Download PCA scores CSV</button><button id="pcaLoadingsCSV">Download PCA loadings CSV</button></div>';
 const {components,scores}=result,labels=components.map((c,i)=>'PC'+(i+1)+' ('+c.variance.toFixed(1)+'%)'),groups=uniq(valid.map(o=>o.g)),hues=uniq(valid.map(o=>o.h)),traces=[];
 for(const g of groups)for(const h of hues){
  const ids=valid.map((o,i)=>o.g===g&&o.h===h?i:-1).filter(i=>i>=0);if(!ids.length)continue;
  traces.push({type:'scatter',mode:'markers',name:esc(g+(gh?' · '+h:''))+' (n='+ids.length+')',x:ids.map(i=>scores[i][0]),y:ids.map(i=>scores[i][1]),text:ids.map(i=>esc(valid[i].id)),marker:{color:color(g),symbol:['circle','x','diamond','square','triangle-up','cross'][hues.indexOf(h)%6],size:9,opacity:.75},hovertemplate:'%{text}<br>PC1: %{x:.3f}<br>PC2: %{y:.3f}<extra>%{fullData.name}</extra>'});
 }
 $('pcaScores').dataset.helpMetric='PCA_PC2';$('pcaScores').dataset.helpXMetric='PCA_PC1';
 plot('pcaScores',traces,labels[0],labels[1],{height:400,margin:{l:65,r:15,t:38,b:55},legend:{orientation:'h',x:0,y:1.08,yanchor:'bottom'},xaxis:{title:labels[0],showgrid:false,zeroline:true,automargin:true},yaxis:{title:labels[1],showgrid:false,zeroline:true,automargin:true}});
 const loadings=ms.map((m,j)=>({Metric:m,PC1:components[0].weights[j],PC2:components[1].weights[j]})).sort((a,b)=>(b.PC1**2+b.PC2**2)-(a.PC1**2+a.PC2**2)),top=loadings.slice(0,8).reverse();
 $('pcaLoadings').dataset.helpXMetric='PCA_loadings';
 plot('pcaLoadings',[{type:'bar',orientation:'h',name:'PC1',x:top.map(o=>o.PC1),y:top.map(o=>axisLabel(o.Metric)),marker:{color:'#80b9ed'}},{type:'bar',orientation:'h',name:'PC2',x:top.map(o=>o.PC2),y:top.map(o=>axisLabel(o.Metric)),marker:{color:'#3268b5'}}],'Loading coefficient','',{height:400,barmode:'group',margin:{l:115,r:15,t:38,b:55},legend:{orientation:'h',x:0,y:1.08,yanchor:'bottom'},xaxis:{title:'Loading coefficient',range:[-1,1],zeroline:true,showgrid:false},yaxis:{automargin:true,showgrid:false}});
 bind('pcaScoresCSV',()=>save('FEDViz_PCA_scores',valid.map((o,i)=>({filename:o.id,Mouse_ID:o.mouseID,Group:o.g,Secondary_group:o.h,PC1:scores[i][0],PC2:scores[i][1]}))));
 bind('pcaLoadingsCSV',()=>save('FEDViz_PCA_loadings',loadings.map(o=>({...o,PC1_explained_pct:components[0].variance,PC2_explained_pct:components[1].variance}))));
}

