// FEDViz — core/plotting.js
const group=(f,col)=>col?col.split(' ⊕ ').map(c=>String(f.meta[c]||'Unassigned')).join(' | '):'All',palette=['#38ad86','#c693e1','#478d76','#8b6bab','#b78332','#587b85'],uniqueGroups=(fs,c)=>uniq(fs.map(f=>group(f,c))).sort((a,b)=>Number(/^(wt|ctrl|control)$/i.test(b))-Number(/^(wt|ctrl|control)$/i.test(a))||a.localeCompare(b)),section=(title,html)=>'<section><h2>'+esc(title)+'</h2>'+html+'</section>',btn=(label,id)=>'<button id="'+id+'">'+esc(label)+'</button>',plotDiv=id=>'<div class="plot" id="'+id+'"></div>',active=()=>selectedFiles().filter(f=>!excludedFile(f)),summary=f=>f.analysisValues||({filename:f.name,...f.meta,...f.m,...mealMetrics(f),Weight:num(f.meta.Weight5_Friday),...(f.rl||{}),...Object.fromEntries(metadataMetrics().map(k=>[k,metadataNumber(f.meta[k])]))});
function plot(id,data,x,y,extra={}){if(!data.some(t=>(t.x||t.y||[]).length)){ $(id).innerHTML='<p>No eligible observations for this view.</p>';return}plotWithCode(id,data,{height:370,margin:{l:75,r:30,t:25,b:85},font:{family:'Inter, Arial',color:'#21364c'},colorway:palette,legend:{orientation:'h',y:-.24},xaxis:{title:x,showline:true,showgrid:false,zeroline:false,automargin:true},yaxis:{title:y,showline:true,showgrid:false,zeroline:false,automargin:true},...extra},{responsive:true,displayModeBar:false,displaylogo:false,toImageButtonOptions:{format:'png',scale:3,filename:'FED3_'+id},modeBarButtonsToAdd:[{name:'Download SVG',icon:Plotly.Icons.disk,click:gd=>Plotly.downloadImage(gd,{format:'svg',filename:'FED3_'+id})}]})}

// Export the actual displayed trace values (including individual points, CIs and fits).
function pythonPlotCode(id,data,layout){
 const clean=JSON.stringify({data,layout},(k,v)=>ArrayBuffer.isView(v)?Array.from(v):v);
 const encoded=JSON.stringify(clean);
 return [
 '# FEDViz plot: '+id,
 '# Install dependencies: pip install pandas plotly',
 '# Edit df to change the plotted values, and edit fig.update_layout / update_traces to customize.',
 'import json',
 'import pandas as pd',
 'import plotly.graph_objects as go',
 '',
 'spec = json.loads('+encoded+')',
 'traces = spec["data"]',
 '',
 '# One row per plotted point. Trace IDs preserve separate groups, bands and paired lines.',
 'frames = []',
 'for i, trace in enumerate(traces):',
 '    x, y = trace.get("x"), trace.get("y")',
 '    n = max(len(x) if x is not None else 0, len(y) if y is not None else 0)',
 '    if n:',
 '        frame = pd.DataFrame({"trace": [i] * n, "group": [trace.get("name", "")] * n})',
 '        for key, values in (("x", x), ("y", y)):',
 '            if values is not None and len(values) == n:',
 '                frame[key] = pd.Series(values, dtype=object)',
 '        if isinstance(trace.get("text"), list) and len(trace["text"]) == n:',
 '            frame["text"] = pd.Series(trace["text"], dtype=object)',
 '        frames.append(frame)',
 'df = pd.concat(frames, ignore_index=True) if frames else pd.DataFrame()',
 '',
 '# Rebuild traces from the dataframe, retaining original styling and annotations.',
 'fig = go.Figure(layout=spec["layout"], skip_invalid=True)',
 'for i, trace in enumerate(traces):',
 '    trace = dict(trace)',
 '    if not df.empty:',
 '        points = df.loc[df["trace"] == i]',
 '        for key in ("x", "y", "text"):',
 '            if isinstance(trace.get(key), list) and key in points and len(trace[key]) == len(points):',
 '                trace[key] = points[key].where(points[key].notna(), None).tolist()',
 '    fig.add_trace(go.Figure(data=[trace], skip_invalid=True).data[0])',
 '',
 '# Customize here, for example:',
 '# fig.update_layout(template="simple_white", font_size=14)',
 '# fig.update_traces(marker_size=7, selector=dict(mode="markers"))',
 '# df.to_csv("plot_data.csv", index=False)',
 'fig.show()',
 ''
 ].join('\n');
}
const plotCodeRequests=new WeakMap();
function plotWithCode(id,data,layout,config={}){
 const el=typeof id==='string'?$(id):id;
 if(!el)return;
 const token={};plotCodeRequests.set(el,token);
 const existing=el.querySelector('.fed-plot-code');if(existing)existing.remove();
 const result=Plotly.newPlot(el,data,layout,{...config,displayModeBar:false});
 Promise.resolve(result).then(()=>{
  if(!el.isConnected||plotCodeRequests.get(el)!==token)return;
  const button=document.createElement('button');button.type='button';button.className='fed-plot-code';button.textContent='Plot code';button.title='Download Python script with the plotted dataframe and code';
  button.onclick=()=>{const script=pythonPlotCode(el.id,el.data||data,layout),blob=new Blob([script],{type:'text/x-python;charset=utf-8'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='FEDViz_'+String(el.id).replace(/[^a-z0-9_-]/gi,'_')+'.py';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000)};
  el.append(button);
 }).catch(err=>console.error('Plot rendering failed',err));
 return result;
}
