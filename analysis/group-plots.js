// FEDViz — analysis/group-plots.js
function plotMetric(id,m,fs,extra={}){let groups=uniqueGroups(fs,gx),hues=uniqueGroups(fs,gh),samples=groups.map(g=>fs.filter(f=>group(f,gx)===g).map(f=>summary(f)[m]).filter(finite)),test=metricPlotTest(m,fs,samples),data=[{type:'bar',x:groups.map((_,i)=>i),y:samples.map(mean),marker:{color:groups.map(color)},opacity:.45,showlegend:false}];for(let [i,h] of hues.entries()){let sub=fs.filter(f=>group(f,gh)===h&&finite(summary(f)[m]));const grayKey=!!gh&&gh.toLowerCase()==='sex',symbol=['circle','x','diamond','square'][i%4];data.push({mode:'markers',x:sub.map((f,j)=>groups.indexOf(group(f,gx))+((j*0.61803399)%1-.5)*.25),y:sub.map(f=>summary(f)[m]),text:sub.map(f=>esc(f.name)),name:h,showlegend:!!gh&&!grayKey,legendgroup:h,marker:{size:9,opacity:0.5,color:sub.map(f=>color(group(f,gx))),symbol,line:{color:'#233448',width:1}}});if(grayKey&&sub.length)data.push({type:'scatter',mode:'markers',x:[null],y:[null],name:h,legendgroup:h,showlegend:true,hoverinfo:'skip',marker:{size:9,color:'#808080',symbol,line:{color:'#434343',width:1}}})}if(!fs.some(f=>finite(summary(f)[m]))){$(id).innerHTML='<p class="empty-state">No eligible values.</p>';return}$(id).dataset.helpMetric=m;plot(id,data,'',m,{height:test?330:300,legend:{orientation:'h',x:.5,xanchor:'center',y:test?1.15:1.02,yanchor:'bottom'},annotations:barTestAnnotations(test, false),margin:{l:55,r:12,t:test?72:42,b:45},xaxis:{tickmode:'array',tickvals:groups.map((_,i)=>i),ticktext:groups.map((g,i)=>esc(g)+'<br><span style="font-size:10px">n='+samples[i].length+'</span>'),showgrid:false,zeroline:false},yaxis:{title:axisLabel(m),automargin:true,showline:true,showgrid:false,zeroline:false,...(m.includes('Accuracy')?{range:[0,1]}:m.startsWith('Meal_pct_')?{rangemode:'tozero'}:{})},shapes:m.includes('Accuracy')?[chanceLine]:[],bargap:.38,...extra},{groups,colors:groups.map(color),label:axisLabel(m),rows:fs.filter(f=>finite(summary(f)[m])).map(f=>({filename:f.name,group:group(f,gx),value:summary(f)[m],...(gh?{secondary_group:group(f,gh)}:{})})),secondary:gh?'secondary_group':null})}
function barTestAnnotations(test, primaryGroupOnly) {
  if (!test) return [];
  const prefix = primaryGroupOnly ? 'Primary group only · ' : '';
  const base = {
    xref: 'paper', yref: 'paper', x: 0.5, y: 1,
    yanchor: 'bottom', yshift: 7, showarrow: false,
    font: {size: 13, color: '#233448'}
  };
  if (!(test.p < 0.05)) return [{...base, xanchor: 'center', text: prefix + test.label}];
  return [
    {...base, xanchor: 'right', xshift: -3, text: prefix + test.name + ' ·'},
    {
      ...base, xanchor: 'left', text: test.pLabel,
      font: {...base.font, color: '#a5414b'}
    }
  ];
}

function metricPlotTest(m,fs,samples){if(view!=='Analysis')return null;const rows=statRows.filter(r=>r.Metric===m),r=rows.find(r=>r.Comparison==='Omnibus'&&r.Effect===(gx||'Group'))|| (uniqueGroups(fs,gx).length===2&&(!gh||uniqueGroups(fs,gh).length<=1)?rows.find(r=>r.Effect==='Welch t-test'):null);if(!r)return null;const name=r.Comparison==='Omnibus'?'Type II ANOVA: '+r.Effect:r.Effect,p=r.p_BH,pLabel=finite(p)?'BH p '+(p<.0001?'< 0.0001':'= '+Number(p.toPrecision(3))):'BH p unavailable';return {name,p,pLabel,label:name+' · '+pLabel};}
