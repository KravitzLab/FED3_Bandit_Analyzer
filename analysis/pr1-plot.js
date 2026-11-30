// FEDViz — analysis/pr1-plot.js
function prDemandChart(fs){
 const data=[],shapes=[],annotations=[],x=Array.from({length:120},(_,i)=>10**(2*i/119));
 for(const g of uniqueGroups(fs,gx)){
  const fits=fs.filter(f=>group(f,gx)===g).map(f=>f.m).filter(m=>finite(m.Demand_alpha_FR)&&finite(m.Demand_beta_FR));
  if(!fits.length)continue;
  const c=color(g),rgba='rgba('+[1,3,5].map(i=>parseInt(c.slice(i,i+2),16)).join(',')+',0.22)';
  const stats=x.map(p=>{const v=fits.map(m=>100/(1+(p/m.Demand_alpha_FR)**m.Demand_beta_FR)),m=mean(v),n=v.length,sem=n>1?Math.sqrt(v.reduce((s,q)=>s+(q-m)**2,0)/(n-1)/n):NaN;return {m,sem}});
  const alpha=mean(fits.map(m=>m.Demand_alpha_FR)),beta=mean(fits.map(m=>m.Demand_beta_FR));
  // The plotted curve is the mean of individual fits, so evaluate that curve at the mean alpha.
  if(alpha>=1&&alpha<=100){
   const yAlpha=mean(fits.map(m=>100/(1+(alpha/m.Demand_alpha_FR)**m.Demand_beta_FR)));
   shapes.push({type:'line',xref:'x',yref:'y',x0:alpha,x1:alpha,y0:0,y1:yAlpha,line:{color:c,width:1.5,dash:'dash'}});
   data.push({x:[alpha],y:[yAlpha],mode:'markers',showlegend:false,legendgroup:g,marker:{color:c,size:7},hovertemplate:esc(g)+'<br>Mean α_FR = '+alpha.toFixed(2)+'<br>Mean β_FR = '+beta.toFixed(2)+'<extra></extra>'});
  }
  annotations.push({xref:'paper',yref:'paper',x:0.025,y:0.035,text:esc(g)+': α<sub>FR</sub> = '+alpha.toFixed(2),showarrow:false,xanchor:'left',yanchor:'bottom',align:'left',font:{size:11,color:c}});
  data.push({x,y:stats.map(v=>finite(v.sem)?v.m-v.sem:null),mode:'lines',line:{width:0},showlegend:false,hoverinfo:'skip',legendgroup:g},{x,y:stats.map(v=>finite(v.sem)?v.m+v.sem:null),mode:'lines',line:{width:0},fill:'tonexty',fillcolor:rgba,showlegend:false,hoverinfo:'skip',legendgroup:g},{x,y:stats.map(v=>v.m),mode:'lines',name:g+' (n='+fits.length+')',legendgroup:g,line:{color:c,width:2.8},hovertemplate:'FR %{x:.2f}<br>Consumption %{y:.2f}%<br>Mean alpha '+alpha.toFixed(2)+'; beta '+beta.toFixed(3)+'<extra>%{fullData.name}</extra>'});
 }
 annotations.forEach((a,i)=>a.yshift=(annotations.length-1-i)*15);
 plot('prDemand',data,'Food Price (FR)','Normalized consumption (%)',{legend:{orientation:'h',y:1.1},margin:{l:75,r:30,t:45,b:65},xaxis:{title:'Food Price (FR)',type:'log',range:[0,2],tickvals:[1,2,3,5,10,15,20,30,40,50,75,100],showgrid:true,gridcolor:'rgba(128,128,128,0.13)',gridwidth:1},shapes,annotations,yaxis:{title:'Normalized consumption (%)',range:[0,105],showgrid:false}});
}
