// FEDViz — core/dashboard.js
function reportAnalyzedRecordings(fs){if(typeof fedAnalytics!=='undefined'&&$('body').querySelector('.js-plotly-plot'))fedAnalytics.record('analysis',fs)}
function metricPreferenceKey(){const mode=protocolMode();return view==='Correlational analyses'?'Correlations:'+mode:view==='Daily Analysis'?'Daily:'+mode:view==='Meal analysis'?'Meal:'+mode:view==='Analysis'&&isBanditAnalysis()?'BanditAnalysis:'+mode:view==='Analysis'&&mode==='FR1'?'FR1Analysis':mode}
function dashboard(){resetColorLookup();invalidateMetadataMetrics();stopQCPlots();$('body').querySelectorAll('.js-plotly-plot').forEach(el=>Plotly.purge(el));
 const analysis=view==='Analysis'||view==='Correlational analyses'||view==='PCA'||view==='Circadian'||view==='Daily Analysis'||view==='Meal analysis'||view==='Learning'||view==='Reinforcement Learning'||view==='Stats';if(analysis)$('summary').textContent='';else updateSummary();
 const unitControl=$('plotStatisticalUnit');unitControl.hidden=!files.length||!['Analysis','Meal analysis','Learning','Stats'].includes(view);$('plotStatisticalUnitSelect').value=statsUnit;$('plotStatisticalUnitSelect').onchange=e=>{statsUnit=e.target.value;dashboard()};$('plotStatisticalUnitNote').textContent=statsUnit==='Mouse'?'Scalar group plots and Stats: mouse means; other plots and general metrics CSV: recordings.':'';
 for(const id of ['pngZip','pdf','metricsCSV'])$(id).style.display=analysis&&view!=='Stats'?'':'none';
 $('undoQC').hidden=view!=='Quality Control';updateUndoButtons();
 $('exportUpdatedKey').style.display=view==='Quality Control'&&files.length?'':'none';
 $('circCSV').style.display=view==='Circadian'?'':'none';$('circCSV').disabled=true;
 if(!files.length){$('body').innerHTML='<p>Upload recordings or load the synthetic sample to begin.</p>';for(const id of ['pngZip','pdf','metricsCSV'])$(id).disabled=true;return}
 if(view==='Cross-task'){crossTaskView();return}if(view==='Quality Control'){inspect();return}
 if(view==='Data Selection'){slicer();return}
 const fs=analyzed();
 if(autoSex){
   const levels=new Set(fs.map(f=>String(f.meta.Sex||'').trim().toLowerCase()).filter(Boolean));
   gh=levels.size>1?'Sex':'';
   $('plotQuickGroupSecond').value=gh;
 }
 const available=new Set(availableMetricNames(fs));const prefKey=metricPreferenceKey();if(Array.isArray(metricPrefs[prefKey]))picked=[...metricPrefs[prefKey]];picked=[...defaultMetrics.filter(m=>picked.includes(m)),...picked.filter(m=>!defaultMetrics.includes(m))].filter(m=>available.has(m));
 for(const id of ['pngZip','pdf','metricsCSV'])$(id).disabled=!fs.length;
 if(!fs.length){showEmptyAnalysis();return}
 if(view==='Daily Analysis'){dailyAnalysis(fs);reportAnalyzedRecordings(fs.filter(f=>dailyRecords(f).length));return}
 if(view==='Circadian'){circadian(fs);reportAnalyzedRecordings(fs);return}
 if(view==='Meal analysis'){mealAnalysisWithMicrostructure(fs);reportAnalyzedRecordings(fs.filter(secondsOK));return}
 if(view==='Reinforcement Learning'){rlBetaView(fs);reportAnalyzedRecordings(fs);return}
 if(view==='Learning'){learningView(fs);reportAnalyzedRecordings(taskLearningRecords(fs).included.map(r=>r.f));return}
 if(view==='Correlational analyses'){correlationMatrix(fs);reportAnalyzedRecordings(fs);return}
 if(view==='PCA'){pcaView(fs);reportAnalyzedRecordings(fs);return}
 if(view==='Stats'){$('body').innerHTML='<div id="statsBlock" class="analysis-heading"></div>';statistics(fs);return}
 if(beamOnly(fs)){beamDashboard(fs);reportAnalyzedRecordings(fs);return}
 const pr=pr1Only()&&pr1Only(fs),fr1=fr1Only()&&fr1Only(fs),bandit=fs.every(isBandit),metrics=pr?picked.filter(m=>m!=='Demand_alpha_FR'):bandit?picked.filter(m=>m!=='PeakAccuracy'&&m!=='ChoiceHistory_AUC'):fr1?['Left_Poke','Right_Poke','Accuracy',...picked.filter(m=>!['Left_Poke','Right_Poke','Accuracy','Total_pellets'].includes(m))].filter(m=>picked.includes(m)):picked;$('body').innerHTML=(pr?'<h2>Normalized demand curve</h2><div class="pr-overview">'+plotDiv('prDemand')+plotDiv('prAlpha')+'</div>':fr1?'<h2>Pellets over time</h2><div id="fr1Options"></div><div class="pr-overview">'+plotDiv('fr1Pellets')+plotDiv('fr1TotalPellets')+'</div>':bandit?'<h2>Reversal histogram</h2><div class="bandit-overview">'+plotDiv('reversal')+plotDiv('preRevAccuracy')+'</div><h2>Choice/reward history</h2><div class="actions"><small id="historyCoverage"></small>'+btn('Download coefficients CSV','historyCSV')+'</div><p id="historyWarning" class="circadian-duration-warning" role="status" hidden></p><details><summary>Model details</summary><p>Per recording: ridge logistic regression predicting right choice from five signed rewarded and unrewarded previous choices. Histories cannot cross recording segments or gaps over 10 minutes. Coefficients fitted on first 70% of eligible trials; ROC AUC on remaining trials after a five-trial purge. Minimum 70 training and 30 test trials, at least five of each choice per split. Positive coefficients favor repeating that side; group means ± SEM. AUC measures choice predictability, not accuracy or learning ability.</p></details><div class="bandit-overview">'+plotDiv('choiceHistory')+plotDiv('choiceHistoryAUC')+'</div>':'<h2>Reversal histogram</h2>'+plotDiv('reversal'))+'<div class="dashboard-grid'+(pr||fr1?' pr-demand-metrics':bandit?' bandit-metrics':'')+'">'+metrics.map(m=>'<div class="mini-card">'+plotDiv('m'+picked.indexOf(m))+'</div>').join('')+'</div>';
 if(pr){prDemandChart(fs);plotMetric('prAlpha','Demand_alpha_FR',fs,{height:370});}else if(fr1){const label=document.createElement('label');label.innerHTML='<input type="checkbox" id="fr1Common" '+(fr1CommonDuration?'checked':'')+'> Common observation duration';$('fr1Options').append(label);$('fr1Common').onchange=e=>{fr1CommonDuration=e.target.checked;savePreferences();dashboard()};fr1PelletChart(fs);plotMetric('fr1TotalPellets','Total_pellets',fr1TotalRecords(fs),{height:370})}else revChart(fs.filter(f=>!isFR1(f)&&!isPR1(f)));
 if(bandit)plotMetric('preRevAccuracy','PeakAccuracy',fs,{height:370,margin:{l:55,r:12,t:52,b:55},yaxis:{title:'Pre-reversal Accuracy',range:[0,1],autorange:false,showline:true,showgrid:false,zeroline:false,automargin:true},legend:{orientation:'h',x:.5,xanchor:'center',y:1.08,yanchor:'bottom'}});if(bandit)choiceHistoryPlots(fs);metrics.forEach(m=>plotMetric('m'+picked.indexOf(m),m,fs));reportAnalyzedRecordings(fs);
}
