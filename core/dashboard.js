// FEDViz — core/dashboard.js
function dashboard(){
 const analysis=view==='Analysis'||view==='Correlational analyses'||view==='PCA'||view==='Circadian'||view==='Meal analysis';if(analysis)$('summary').textContent='';else updateSummary();
 for(const id of ['pngZip','pdf','metricsCSV'])$(id).style.display=analysis?'':'none';
 $('exportUpdatedKey').style.display=view==='Quality Control'&&files.length?'':'none';
 $('circCSV').style.display=view==='Circadian'?'':'none';$('circCSV').disabled=true;
 if(!files.length){$('body').innerHTML='<p>Upload recordings or load the synthetic sample to begin.</p>';for(const id of ['pngZip','pdf','metricsCSV'])$(id).disabled=true;return}
 if(view==='Quality Control'){inspect();return}
 if(view==='Data Selection'){slicer();return}
 const fs=analyzed();
 if(autoSex){
   const levels=new Set(fs.map(f=>String(f.meta.Sex||'').trim().toLowerCase()).filter(Boolean));
   gh=levels.size>1?'Sex':'';
   $('plotQuickGroupSecond').value=gh;
 }
 const available=new Set(availableMetricNames(fs));if(Array.isArray(metricPrefs[protocolMode()]))picked=[...metricPrefs[protocolMode()]];picked=[...defaultMetrics.filter(m=>picked.includes(m)),...picked.filter(m=>!defaultMetrics.includes(m))].filter(m=>available.has(m));
 for(const id of ['pngZip','pdf','metricsCSV'])$(id).disabled=!fs.length;
 if(!fs.length){showEmptyAnalysis();return}
 if(view==='Circadian'){circadian(fs);return}
 if(view==='Meal analysis'){mealAnalysis(fs);return}
 if(view==='Correlational analyses'){const unit=analysisUnit==='Mouse'?mouseLevelRecords(fs):{records:fs,conflicts:[]};correlationMatrix(unit.records);if(unit.conflicts.length)$('summary').textContent+=' · '+unit.conflicts.length+' conflicting mouse IDs omitted';return}
 if(view==='PCA'){pcaView(fs);return}
 const pr=pr1Only()&&pr1Only(fs),fr1=fr1Only()&&fr1Only(fs);$('body').innerHTML=(pr?'<h2>Normalized demand curve</h2>'+plotDiv('prDemand'):fr1?'<h2>Pellets over time</h2>'+plotDiv('fr1Pellets'):'<h2>Reversal histogram</h2>'+plotDiv('reversal'))+'<div class="dashboard-grid'+(pr?' pr-demand-metrics':'')+'">'+picked.map((m,i)=>'<div class="mini-card">'+plotDiv('m'+i)+'</div>').join('')+'</div><div id="statsBlock" class="analysis-heading"></div>';
 if(pr)prDemandChart(fs);else if(fr1){const label=document.createElement('label');label.innerHTML='<input type="checkbox" id="fr1Common" '+(fr1CommonDuration?'checked':'')+'> Common observation duration';$('fr1Pellets').before(label);$('fr1Common').onchange=e=>{fr1CommonDuration=e.target.checked;savePreferences();dashboard()};fr1PelletChart(fs)}else revChart(fs.filter(f=>!isFR1(f)&&!isPR1(f)));
 const unit=analysisUnit==='Mouse'?mouseLevelRecords(fs):{records:fs,conflicts:[]};picked.forEach((m,i)=>plotMetric('m'+i,m,unit.records));statistics(unit.records);if(analysisUnit==='Mouse')$('summary').textContent=unit.records.length+' mice in metric comparisons'+(unit.conflicts.length?' · '+unit.conflicts.length+' conflicting mouse IDs omitted':'')+' · time curves remain recording-level';
}
