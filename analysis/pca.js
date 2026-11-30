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
 const requested=uniq(picked.filter(m=>allNames().includes(m))),byMouse=new Map(),conflicts=[];
 for(const f of fs){
  const explicit=String(f.meta.Mouse_ID||f.meta.id||'').trim();
  const id=explicit||f.name,key=explicit?'id:'+explicit.toLowerCase():'file:'+f.name;
  if(!byMouse.has(key))byMouse.set(key,{id,files:[],groups:new Set(),hues:new Set(),values:[]});
  const o=byMouse.get(key);o.files.push(f);o.groups.add(group(f,gx));o.hues.add(group(f,gh));o.values.push(summary(f));
 }
 const mice=[...byMouse.values()].filter(o=>{if(o.groups.size>1||o.hues.size>1){conflicts.push(o.id);return false}return true}).map(o=>({...o,g:[...o.groups][0],h:[...o.hues][0],v:Object.fromEntries(requested.map(m=>[m,mean(o.values.map(v=>v[m]).filter(finite))]))}));
 const omitted=requested.filter(m=>{const v=mice.map(o=>o.v[m]).filter(finite);return v.length<2||v.every(x=>x===v[0])});
 let ms=requested.filter(m=>!omitted.includes(m)),valid=[];
 // Remove constants introduced by complete-case filtering, then recompute eligibility.
 while(ms.length>=2){
  valid=mice.filter(o=>ms.every(m=>finite(o.v[m])));
  if(valid.length<3)break;
  const constant=ms.filter(m=>valid.every(o=>o.v[m]===valid[0].v[m]));
  if(!constant.length)break;
  omitted.push(...constant);ms=ms.filter(m=>!constant.includes(m));
 }
 const notes=[];
 if(omitted.length)notes.push('Omitted unavailable or constant metrics: '+omitted.map(axisLabel).join(', '));
 if(conflicts.length)notes.push('Omitted mice with conflicting group labels: '+conflicts.join(', '));
 if(mice.length>valid.length&&ms.length>=2)notes.push((mice.length-valid.length)+' mice omitted for missing selected metrics');
 const repeat=mice.filter(o=>o.files.length>1).length,unidentified=fs.filter(f=>!String(f.meta.Mouse_ID||f.meta.id||'').trim()).length;
 $('summary').textContent='PCA · '+valid.length+' of '+byMouse.size+' mice · '+ms.length+' metrics';
 $('metricsCSV').style.display='none';
 const noteHtml=notes.length?'<p class="pca-warning">'+esc(notes.join(' · '))+'</p>':'';
 if(ms.length<2||valid.length<3){$('body').innerHTML='<p>PCA requires at least 3 mice with complete data and 2 nonconstant selected metrics.</p>'+noteHtml;return}
 let result;
 try{result=computePCA(valid.map(o=>ms.map(m=>o.v[m])))}catch(e){$('body').innerHTML='<p>'+esc(e.message)+'</p>'+noteHtml;return}
 $('body').innerHTML='<p class="pca-method">Z-scored metrics; complete-case PCA. '+(repeat?repeat+' repeated mouse IDs averaged across retained recordings. ':'')+(unidentified?unidentified+' recordings lack a mouse ID and are treated as separate mice. ':'')+'Loadings ranked by combined PC1/PC2 squared coefficient.</p>'+noteHtml+'<div class="pca-grid"><div>'+plotDiv('pcaScores')+'</div><div>'+plotDiv('pcaLoadings')+'</div></div><div class="actions"><button id="pcaScoresCSV">Download PCA scores CSV</button><button id="pcaLoadingsCSV">Download PCA loadings CSV</button></div>';
 const {components,scores}=result,labels=components.map((c,i)=>'PC'+(i+1)+' ('+c.variance.toFixed(1)+'%)'),groups=uniq(valid.map(o=>o.g)),hues=uniq(valid.map(o=>o.h)),traces=[];
 for(const g of groups)for(const h of hues){
  const ids=valid.map((o,i)=>o.g===g&&o.h===h?i:-1).filter(i=>i>=0);if(!ids.length)continue;
  traces.push({type:'scatter',mode:'markers',name:esc(g+(gh?' · '+h:'')),x:ids.map(i=>scores[i][0]),y:ids.map(i=>scores[i][1]),text:ids.map(i=>esc(valid[i].id)),marker:{color:color(g),symbol:['circle','x','diamond','square','triangle-up','cross'][hues.indexOf(h)%6],size:9,opacity:.75},hovertemplate:'%{text}<br>PC1: %{x:.3f}<br>PC2: %{y:.3f}<extra>%{fullData.name}</extra>'});
 }
 plot('pcaScores',traces,labels[0],labels[1],{height:400,margin:{l:65,r:15,t:38,b:55},legend:{orientation:'h',x:0,y:1.08,yanchor:'bottom'},xaxis:{title:labels[0],showgrid:false,zeroline:true,automargin:true},yaxis:{title:labels[1],showgrid:false,zeroline:true,automargin:true}});
 const loadings=ms.map((m,j)=>({Metric:m,PC1:components[0].weights[j],PC2:components[1].weights[j]})).sort((a,b)=>(b.PC1**2+b.PC2**2)-(a.PC1**2+a.PC2**2)),top=loadings.slice(0,8).reverse();
 plot('pcaLoadings',[{type:'bar',orientation:'h',name:'PC1',x:top.map(o=>o.PC1),y:top.map(o=>axisLabel(o.Metric)),marker:{color:'#80b9ed'}},{type:'bar',orientation:'h',name:'PC2',x:top.map(o=>o.PC2),y:top.map(o=>axisLabel(o.Metric)),marker:{color:'#3268b5'}}],'Loading coefficient','',{height:400,barmode:'group',margin:{l:115,r:15,t:38,b:55},legend:{orientation:'h',x:0,y:1.08,yanchor:'bottom'},xaxis:{title:'Loading coefficient',range:[-1,1],zeroline:true,showgrid:false},yaxis:{automargin:true,showgrid:false}});
 bind('pcaScoresCSV',()=>save('FEDViz_PCA_scores',valid.map((o,i)=>({Mouse_ID:o.id,Group:o.g,Secondary_group:o.h,Recordings:o.files.length,PC1:scores[i][0],PC2:scores[i][1]}))));
 bind('pcaLoadingsCSV',()=>save('FEDViz_PCA_loadings',loadings.map(o=>({...o,PC1_explained_pct:components[0].variance,PC2_explained_pct:components[1].variance}))));
}

