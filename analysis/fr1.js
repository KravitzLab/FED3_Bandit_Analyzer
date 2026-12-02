// FEDViz — analysis/fr1.js
function fr1PelletChart(fs){
 const H=3600000, data=[];const durations=fs.map(f=>finite(f.alignedEnd)&&finite(f.alignedStart)?(f.alignedEnd-f.alignedStart)/H:profile(f).minutes/60).filter(v=>finite(v)&&v>=0),common=durations.length?Math.min(...durations):0;
 for(const g of uniqueGroups(fs,gx)){
  const sessions=fs.filter(f=>group(f,gx)===g).map(f=>{
   const rows=f.rows.filter(r=>finite(r.t));if(!rows.length)return null;
   const start=finite(f.alignedStart)?f.alignedStart:rows.reduce((m,r)=>Math.min(m,r.t),Infinity),end=finite(f.alignedEnd)&&!modeTrials()?f.alignedEnd:rows.reduce((m,r)=>Math.max(m,r.t),-Infinity);
   return {duration:(end-start)/H,observedFrom:finite(f.observedStart)?Math.max(0,(f.observedStart-start)/H):0,pellets:rows.filter(r=>r.e==='Pellet').map(r=>(r.t-start)/H).sort((a,b)=>a-b),i:0};
  }).filter(Boolean);
  if(!sessions.length)continue;
  const max=fr1CommonDuration?common:sessions.reduce((m,r)=>Math.max(m,r.duration),0),step=Math.max(1/60,Math.ceil(max*60/600)/60),x=Array.from({length:Math.floor(max/step)+1},(_,i)=>i*step);
  if(x[x.length-1]<max)x.push(max);
  const y=[],ns=[],lo=[],hi=[];
  for(const h of x){const counts=[];for(const r of sessions){while(r.i<r.pellets.length&&r.pellets[r.i]<=h)r.i++;if(h>=r.observedFrom-1e-10&&h<=r.duration+1e-10)counts.push(r.i)}const n=counts.length,m=n?mean(counts):null,ci=n>1?jStat.studentt.inv(.975,n-1)*Math.sqrt(counts.reduce((sum,v)=>sum+(v-m)**2,0)/(n-1)/n):NaN;y.push(m);ns.push(n);lo.push(finite(ci)?Math.max(0,m-ci):null);hi.push(finite(ci)?m+ci:null)}
  const c=color(g),rgba='rgba('+[1,3,5].map(i=>parseInt(c.slice(i,i+2),16)).join(',')+',0.18)';
  data.push({x,y:lo,type:'scatter',mode:'lines',line:{width:0},showlegend:false,hoverinfo:'skip',legendgroup:g},{x,y:hi,type:'scatter',mode:'lines',line:{width:0},fill:'tonexty',fillcolor:rgba,showlegend:false,hoverinfo:'skip',legendgroup:g});
  data.push({x,y,customdata:ns,type:'scatter',mode:'lines',name:g+' (n='+Math.min(...ns)+'–'+Math.max(...ns)+')',legendgroup:g,line:{color:c,width:2},hovertemplate:'%{x:.2f} h<br>%{y:.1f} pellets<br>n=%{customdata}<extra>%{fullData.name}</extra>'});
 }
 plot('fr1Pellets',data,'Elapsed time (hours)','Mean cumulative pellets',{legend:{orientation:'h',y:1.1},margin:{l:75,r:30,t:45,b:65}});
}
