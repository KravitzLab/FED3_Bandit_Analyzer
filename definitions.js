// FEDViz — definitions.js
const metricDefinitions=[
 ['PR1 fit diagnostics', [['Demand_R2_raw','1 − SSE/SST','How well does the raw demand curve explain the observed consumption variation?'],['Demand_R2_FR','1 − SSE/SST','How well does the normalized demand curve fit?'],['Demand_bound_raw','1 if parameter near optimization bound, else 0','A value of 1 flags a raw fit near its allowed parameter limits.'],['Demand_bound_FR','1 if parameter near optimization bound, else 0','A value of 1 flags a normalized fit near its allowed parameter limits.']]],
 ['Additional behavior metrics',[
 ['All_pokes','N(events containing Left or Right)','How many poke events of all types occurred, including timeout and dispensing?'],
 ['Pokes_per_minute','Total_pokes / observed minutes','How many ordinary choices were made per minute?'],
 ['All_pokes_per_minute','All_pokes / observed minutes','How often did the subject poke, including specialized poke events?'],
 ['Pellets_per_minute','Total_pellets / observed minutes','How many recorded pellet deliveries occurred per minute?'],
 ['Accuracy_excluding_BPC0','Correct choices with BPC > 0 / known-side choices with BPC > 0','How often did the subject choose the better port after the block pellet counter became positive? Missing counters are omitted.'],
 ['Empirical_high_reward_probability','Rewarded high-side choices / high-side choices','How often did a high-probability choice lead to a Pellet event within two minutes, before another choice or restart?'],
 ['Empirical_low_reward_probability','Rewarded low-side choices / low-side choices','How often did a low-probability choice lead to a Pellet event under the same rules?']]],
 [
  "Recording & feeding",
  [
   [
    "Pokes_per_hour","Total pokes / observed hours","Daily poke rate per recording, using the observed duration of each daily window."
   ],
   ["Pellets_per_hour","Total pellets / observed hours","Daily pellet rate per recording."],
   ["Meals_per_hour","Meal count / observed hours","Daily meal rate per recording; uses the selected meal definition."],
   [
    "Total_pokes",
    "N(Left) + N(Right)",
    "How many times did the mouse poke either port? We count ordinary Left and Right events, but not pokes during timeout or other specially labeled events."
   ],
   [
    "Total_pellets",
    "N(Pellet)",
    "How many pellets did the device record as delivered? We count Pellet events rather than reading the final pellet counter. This is not necessarily the number of pellets retrieved or eaten."
   ],
   [
    "PokesPerPellet",
    "Total_pokes / Total_pellets",
    "How many pokes did it take, on average, to earn one pellet? Higher values mean more pokes per pellet. If no pellets were recorded, this metric is undefined."
   ],
   [
    "Daily_Pellets",
    "Total_pellets × 24 / observed hours",
    "How many pellets would the mouse earn in 24 hours if it continued at its observed rate? This is an estimate, not necessarily an actual day's intake. It uses the selected observation window."
   ],
   [
    "Recording_hours",
    "(max(valid timestamp) − min(valid timestamp)) / 3,600,000",
    "How long is the retained recording? This is the time between its first and last valid event timestamps, in hours."
   ],
   [
    "RetrievalTime",
    "median(RTᵢ : 0 ≤ RTᵢ < 10)",
    "How long did the mouse typically take to retrieve a pellet? We use the median recorded retrieval time, keeping values from zero up to (but not including) 10 seconds."
   ],
   [
    "PokeTime",
    "median(PTᵢ : 0 < PTᵢ < 1)",
    "How long did the mouse typically hold its nose in the port? We use the median recorded poke duration, keeping only values greater than zero and shorter than one second."
   ],
   [
    "LeftinTimeOut",
    "N(LeftinTimeOut)",
    "How often did the mouse poke the left port during timeout? We count events labeled LeftinTimeOut."
   ],
   [
    "Left Poke with Pellet",
    "N(LeftWithPellet)",
    "How often did the mouse poke the left port while a pellet was present? We count events labeled LeftWithPellet."
   ],
   [
    "Right_Poke",
    "N(Right)",
    "How many ordinary right-port pokes were recorded?"
   ],
   [
    "Left_Poke",
    "N(Left) within retained completed-run PR1 rows",
    "How many ordinary left-port pokes were recorded? For PR1, this metric uses fully observed completed runs; for circadian plots, it counts left pokes in each hour."
   ]
  ]
 ],
 [
  "Choice behavior",
  [
   [
    "Accuracy",
    "N(choice = rich side) / N(choices with known rich side)",
    "How often did the mouse choose the better port? In a bandit task, this is the higher-reward-probability port; in FR1 or PR1, it is the active port. For example, 0.8 means 80% of choices with a known correct side were correct. It does not mean 80% of choices earned a pellet."
   ],
   [
    "Active_Pokes",
    "N(choice = rich side)",
    "How many times did the mouse choose the better or active port? Choices where the correct side is unknown are not counted."
   ],
   [
    "Inactive_Pokes",
    "N(classifiable choices) − Active_Pokes",
    "How many times did the mouse choose the other port? Choices where the correct side is unknown are not counted."
   ],
   [
    "PeakAccuracy",
    "mean over eligible reversals [ (1/10) Σ I(choice = rich side) for trials −11…−2 ]",
    "How well was the mouse performing just before the reward contingencies switched? We average accuracy across the ten choices before the final pre-switch choice, which is excluded. A reversal must have eleven choices on either side with a stable rewarded side within each block and no segment boundary. Despite its original name, this is not the highest accuracy observed."
   ],
   [
    "PostReversalAccuracy5",
    "Mean accuracy over first 5 choices after each switch",
    "Only reversals with five observed post-switch choices contribute."
   ],
   ["Reversal_cost","Mean pre-switch accuracy minus post-switch accuracy","Matched ten-choice windows; final pre-switch choice excluded."],
   ["Perseveration_choices","Mean number of old-side choices before first new-side choice","Only switches where a new-side choice is observed; censored switches excluded."],
   ["Trials_to_criterion","Mean choices to first 4 correct in 5","Only switches reaching criterion contribute; report Criterion_reversals alongside."],
   ["Bandit_reversals","Count of observed rich-side switches","Within recording segments."],
   ["Bandit_reversals_eligible","Count of matched ten-choice windows","Final pre-switch choice excluded."],
   ["PostReversal_n","Count of switches with five post-switch choices","Denominator for post-reversal accuracy."],
   ["Perseveration_observed","Count of switches with a new-side choice","Denominator for perseveration."],
   ["Criterion_reversals","Count of switches reaching criterion","Denominator for trials to criterion."],
   [
    "ChoiceHistory_AUC","ROC area under the curve on chronologically held-out choices","Five-lag ridge logistic model trained on the first 70% of eligible choices, with a five-trial purge before testing. AUC quantifies prediction of left versus right choice, not task accuracy. Undefined when eligibility criteria are not met."
   ],
   [
    "Win-stay",
    "N(rewarded choice followed by same port) / N(eligible rewarded choices)",
    "After earning a pellet, how often did the mouse choose the same port again? For example, 0.75 means it stayed on 75% of eligible rewarded choices. We compare consecutive choices in the same recording segment, no more than ten minutes apart for rewarded choices. A Pellet event within two minutes of the earlier choice and before the next choice marks it as rewarded. Restarts break the pairing."
   ],
   [
    "Lose-shift",
    "N(unrewarded choice followed by opposite port) / N(eligible unrewarded choices)",
    "After a choice that did not earn a pellet, how often did the mouse try the opposite port? We compare consecutive choices within two minutes in the same recording segment. Unlike win-stay, the interval for lose-shift remains two minutes."
   ]
  ]
 ],
 [
  "PR1 demand & breakpoints",
  [
   [
    "MedianBreakPoint",
    "median(B₁,…,Bₖ)",
    "What was the mouse's typical breakpoint across completed PR1 runs? We take the median block pellet counter value just before it resets to zero within the same recording segment."
   ],
   [
    "MaxBreakPoint",
    "max(Block_Pellet_Count in retained PR1 rows)",
    "What was the highest block pellet counter reached in the retained PR1 data? We exclude the unfinished final run. This value is the highest observed counter, which may differ from the highest completed breakpoint."
   ],
   [
    "Numberofblocks",
    "Σ I(BPCᵢ > 0 and BPCᵢ₊₁ = 0 and same segment)",
    "How many PR1 blocks did the mouse complete? A block is counted when its positive pellet counter resets to zero within the same recording segment."
   ],
   [
    "Demand_Q0_raw",
    "Q₀ in Q(P) = Q₀ / [1 + (P/α)^β]",
    "How many pellets does the fitted demand curve predict at zero cost? This is an estimated value from the raw pellet counts, not a directly measured free-feeding total."
   ],
   [
    "Demand_alpha_raw",
    "α in Q(P) = Q₀ / [1 + (P/α)^β]",
    "At what price does the fitted raw consumption curve fall to half of its estimated zero-cost level? A larger alpha means this halfway point occurs at a higher price."
   ],
   [
    "Demand_beta_raw",
    "β in Q(P) = Q₀ / [1 + (P/α)^β]",
    "How abruptly does the fitted raw consumption curve fall as the price increases? Larger beta values give a steeper transition around alpha."
   ],
   [
    "Demand_alpha_FR",
    "α in Qnorm(P) = 100 / [1 + (P/α)^β]",
    "At what price does the normalized demand curve fall to 50% of its fixed upper level? A larger alpha means consumption is maintained to a higher price."
   ],
   [
    "Demand_beta_FR",
    "β in Qnorm(P) = 100 / [1 + (P/α)^β]",
    "How sharply does the normalized demand curve fall around its halfway point? Larger beta values mean a sharper drop."
   ]
  ]
 ],
 [
  "Meals & interpellet intervals",
  [
   [
    "Meal_count",
    "N(runs with size ≥ minimum pellets)",
    "How many meals did the mouse have? Pellets close together in time form a run, and a run counts as a meal only if it meets your minimum pellet setting."
   ],
   [
    "Meal_mean_size",
    "Σ meal sizes / Meal_count",
    "How many pellets were in a typical meal, on average? Only runs that qualify as meals contribute."
   ],
   [
    "Meal_mean_duration_s",
    "mean(last pellet time − first pellet time)",
    "How long did a meal last, on average? We measure the time from its first pellet to its last pellet, in seconds."
   ],
   [
    "Meal_pellets_within",
    "Σ sizes of qualifying meals",
    "How many pellets were part of a meal that met your minimum meal size?"
   ],
   [
    "Meal_pellets_outside",
    "N(meal-analysis pellet events) − Meal_pellets_within",
    "How many pellets were eaten or retrieved in small runs that did not qualify as meals? We refer to these as grazing pellets, based on your selected meal settings."
   ],
   [
    "Meal_pct_within",
    "100 × Meal_pellets_within / (Meal_pellets_within + Meal_pellets_outside)",
    "What percentage of the pellets used in meal analysis belonged to meals? For example, 80% means four out of every five analyzed pellets were part of a qualifying meal."
   ],
   [
    "Meal_pct_outside",
    "100 × Meal_pellets_outside / (Meal_pellets_within + Meal_pellets_outside)",
    "What percentage of the pellets used in meal analysis were outside meals? A higher value means feeding was more fragmented according to your chosen meal settings. This is the complement of the percentage within meals."
   ],
   [
    "Meal_mean_IPI_s",
    "mean(positive consecutive within-segment pellet intervals)",
    "How many seconds elapsed between consecutive pellet events, on average? This includes long gaps between meals, so unusually long pauses can increase the mean."
   ],
   [
    "Meal_median_IPI_s",
    "median(positive consecutive within-segment pellet intervals)",
    "What was the typical time between consecutive pellet events, in seconds? The median is less sensitive to long pauses than the mean and includes both within-meal and between-meal intervals."
   ]
  ]
 ],
 [
  "Metadata",
  [
   [
    "Weight",
    "numeric value of Weight5_Friday",
    "The value supplied in the Weight5_Friday column of your metadata key. FEDViz reads this value rather than estimating body weight from behavior."
   ],
   [
    "Weight_Baseline",
    "imported baseline weight",
    "The starting body weight entered in your metadata key, in the units you used when recording it."
   ],
   [
    "Weight_Final",
    "imported final weight",
    "The ending body weight entered in your metadata key, in the units you used when recording it."
   ],
   [
    "Weight_gain",
    "imported value; conventionally final − baseline",
    "How much body weight changed during the study, as supplied in your metadata key. Normally this is final weight minus baseline weight; FEDViz does not recalculate it."
   ],
   [
    "Weight_gain_pct",
    "imported value; conventionally 100 × (final − baseline) / baseline",
    "How much body weight changed relative to starting weight, as a percentage supplied in your metadata key. Normally a value of 10 means a 10% gain; FEDViz does not recalculate it."
   ]
  ]
 ]
];
function isBanditAnalysis(){return selectedFiles().length>0&&selectedFiles().every(isBandit)}
function availableMetricNames(recordings=analyzed()){if(view==='Daily Analysis')return dailyMetricNames(dailyDataset(recordings));const values=recordings.map(f=>summary(f));if(view==='Meal analysis')return mealKeys.filter(m=>values.some(v=>finite(v[m])));return allNames().filter(m=>(view!=='Analysis'||!isBanditAnalysis()||!mealKeys.includes(m))&&(!freeFeedOnly()||! /poke|accuracy|win.stay|lose.shift|breakpoint|demand|numberofblocks/i.test(m))&&(view!=='Circadian'||circMetricSupported(m))&&(view!=='Daily Analysis'||!metadataMetrics().includes(m))&&values.some(v=>finite(v[m])))}
function showMetricDefinitions(){
 const dialog=$('metricDefinitionsDialog'),out=$('metricDefinitionsBody');
 const known=new Set(metricDefinitions.flatMap(([,rows])=>rows.map(r=>r[0])));
 const available=new Set(availableMetricNames());
 const extra=[...available].filter(m=>!known.has(m));
 const sections=metricDefinitions.map(([heading,rows])=>[heading,rows.filter(r=>available.has(r[0]))]).filter(([,rows])=>rows.length);
 if(extra.length)sections.push(['Other imported numeric metrics',extra.map(m=>[m,'numeric value from metadata or recording metric','This value comes from your own data or metadata. FEDViz displays it as provided; check your source for its meaning and units.'])]);
 const notes={
 'Choice behavior':'The rich side is the port with the higher reward probability (or the active port in FR1/PR1). FEDViz identifies it from the recording. In the equations, I(condition) is 1 when the condition is true and 0 otherwise. If there are no eligible choices for a ratio, no value is reported.',
 'PR1 demand & breakpoints':'As the price of a pellet increases, we fit a curve describing how consumption changes. Here P is the positive Block_Pellet_Count and Q is the number of Pellet events at that price. For normalized fits, consumption at the lowest observed price is set to 100%. Fits minimize squared error and require at least five completed blocks and three distinct prices. PR1-specific metrics exclude incomplete runs at recording or selection boundaries.',
 'Meals & interpellet intervals':'You decide what counts as a meal using the meal interval and minimum pellet settings. Pellets separated by less than the interval are grouped together; a gap at or above the interval starts a new run. We use PelletTaken when present in a segment, otherwise Pellet. Events with equal timestamps are skipped unless the pellet counter establishes a distinct pellet, and a new recording segment starts a new run. Files without demonstrable seconds resolution cannot be used for meal analysis. Consequently, the meal pellet total may differ from Total_pellets.',
 'Metadata':'Additional numeric columns are imported directly, not computed by FEDViz.'
 };
 out.innerHTML='<p>These are the metrics available for your current data selection. Each definition explains what the number tells you and how FEDViz calculates it. N(event) means the number of recorded events of that type. Calculations generally use your selected recording window; missing or undefined values do not contribute to group averages.</p>'+sections.map(([heading,rows])=>'<section><h3>'+esc(heading)+'</h3>'+(notes[heading]?'<p>'+esc(notes[heading])+'</p>':'')+'<table><thead><tr><th>Metric</th><th>Mathematical definition</th><th>What does it mean?</th></tr></thead><tbody>'+rows.map(([m,formula,plain])=>'<tr><td><strong>'+esc(axisLabel(m))+'</strong>'+(axisLabel(m)!==m?'<small>'+esc(m)+'</small>':'')+'</td><td class="metric-formula">'+esc(formula)+'</td><td>'+esc(plain)+'</td></tr>').join('')+'</tbody></table></section>').join('')+'<section><h3>Circadian aggregation</h3><p>For hourly count plots, FEDViz divides the number of events by the amount of recording time available in each clock-hour bin. Day and night counts estimate a 12-hour total from the observed hourly rate. Accuracy, win-stay, lose-shift and meal percentages combine the underlying counts before calculating the ratio. Other metrics use their relevant weights or hourly averages. Group plots average the available values from individual recordings.</p></section>';
 if(!available.size)out.innerHTML='<p>No metrics have valid values in the current analysis selection. Load recordings or review data selection and exclusions.</p>';
 if(!dialog.open)dialog.showModal();
}
function axisLabel(m){return ({ChoiceHistory_AUC:'Held-out ROC AUC',Meal_count:'Meal count',Meal_mean_size:'Mean meal size (pellets)',Meal_mean_duration_s:'Mean meal duration (s)',Meal_pellets_within:'Pellets within meals',Meal_pellets_outside:'Pellets outside meals',Meal_mean_IPI_s:'Mean interpellet interval (s)',Meal_median_IPI_s:'Median interpellet interval (s)',Pokes_per_hour:'Pokes/hour',Pellets_per_hour:'Pellets/hour',Meals_per_hour:'Meals/hour',Demand_alpha_FR:'Alpha (FR)',MedianBreakPoint:'Median breakpoint',Meal_pct_within:'Pellets within meals (%)',Meal_pct_outside:'Grazing pellets (%)',Total_pokes:'Total pokes',Total_pellets:'Total pellets',Accuracy:'Total Accuracy',PeakAccuracy:'Pre-rev accuracy',Recording_hours:'Recording duration (hours)',Weight_Baseline:'Baseline weight',Weight_Final:'Final weight',Weight_gain:'Weight gain',Weight_gain_pct:'Weight gain (%)'})[m]||m}

const metricHelpExamples={
 Total_pokes:['Every ordinary port choice adds one to the count.','L R L L R','5 choices = 5 pokes','More pokes may reflect greater activity, longer recording time or inefficient choices.'],
 Total_pellets:['Count each recorded pellet delivery.','● ● ● ● ●','5 deliveries = 5 pellets','Delivery does not necessarily mean the pellet was eaten.'],
 PokesPerPellet:['Compare effort with rewards earned.','10 pokes → 5 pellets','10 ÷ 5 = 2 pokes/pellet','Lower values mean fewer pokes per delivered pellet; reward probability also affects this measure.'],
 Accuracy:['Suppose the left port is the higher-probability port.','L L R L L','4 of 5 correct = 0.8','This measures choosing the better port, not whether a pellet was delivered.'],
 PeakAccuracy:['Look at the ten choices before the final choice that precedes the switch.','8 correct / 10 choices → switch','Pre-reversal accuracy = 0.8','A high value means good performance near the end of eligible blocks, not necessarily rapid adaptation after switching.'],
 'Win-stay':['After a pellet, does the mouse repeat the same port?','Left + pellet → Left','Stay on 3 of 4 rewarded choices = 0.75','A high score indicates reward-associated repetition, which is not always optimal.'],
 'Lose-shift':['After no pellet, does the mouse try the other port?','Left + no pellet → Right','Shift on 3 of 4 unrewarded choices = 0.75','In probabilistic tasks, a correct choice can still be unrewarded.'],
 Daily_Pellets:['Convert the observed rate to a 24-hour estimate.','60 pellets in 12 hours','60 × 24 ÷ 12 = 120','This assumes the observed rate continues; it is not a measured 24-hour total.'],
 Recording_hours:['Compare the first and last valid timestamps.','06:00 → 18:00','12 hours','Elapsed recording time does not guarantee continuous observation.'],
 RetrievalTime:['Measure the delay to retrieve a pellet.','Pellet delivered → 2 s → retrieved','Example median = 2 seconds','The median excludes retrieval times of 10 seconds or longer.'],
 PokeTime:['Measure how long the nose remains in the port.','Nose enters → 0.2 s → exits','Example median = 0.2 seconds','Only durations above zero and below one second contribute.'],
 Weight_Baseline:['Starting weight from your metadata.','Start: 25 g','Baseline = 25 g','The app does not calculate weight from behavior.'],
 Weight_Final:['Ending weight from your metadata.','End: 30 g','Final = 30 g','Units are those supplied in your key.'],
 Weight_gain:['Compare beginning and ending weight.','25 g → 30 g','Gain = 5 g','This example illustrates the convention; FEDViz reads the imported value.'],
 Weight_gain_pct:['Express weight change relative to baseline.','25 g → 30 g','5 ÷ 25 × 100 = 20%','FEDViz reads the imported percentage rather than recalculating it.']
};
function openPlotMetricDialog(d){
 if(!d.dataset.dismissBound){
  d.dataset.dismissBound='1';
  let outsideDown=false;
  const outside=e=>{const r=d.getBoundingClientRect();return e.target===d&&(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)};
  d.addEventListener('pointerdown',e=>{outsideDown=outside(e)});
  d.addEventListener('click',e=>{if(outsideDown&&outside(e)&&d.open)d.close();outsideDown=false});
  d.addEventListener('cancel',e=>{e.preventDefault();if(d.open)d.close()});
 }
 if(!d.open)d.showModal();
}
function showPlotMetricHelp(m){
 if(m==='ChoiceHistory_AUC'){const d=$('aucHelpDialog');openPlotMetricDialog(d);return}
 const entry=metricDefinitions.flatMap(([,rows])=>rows).find(r=>r[0]===m),example=metricHelpExamples[m];
 const d=$('plotMetricHelpDialog');$('plotMetricHelpTitle').textContent=axisLabel(m);
 const body=$('plotMetricHelpBody');body.replaceChildren();
 const add=(tag,value,parent=body)=>{const e=document.createElement(tag);e.textContent=value;parent.append(e);return e};
 add('p',entry?.[2]||'This numeric metric is supplied by your metadata key. Refer to your original measurements for its units and interpretation.');
 if(example){add('h3','Example');add('p',example[0]);const fig=document.createElement('div');fig.className='metric-help-example';add('div',example[1],fig);add('strong',example[2],fig);body.append(fig);add('h3','How to interpret it');add('p',example[3])}
 if(entry){const details=document.createElement('details');add('summary','Exact calculation',details);add('p',entry[1],details);body.append(details)}
 add('p','Each dot represents one eligible recording; bars summarize the group mean. Missing or undefined values are omitted.');
 openPlotMetricDialog(d);
}
function bindPlotMetricHelp(el,m){
 const attach=()=>{const label=el.querySelector('.g-ytitle .ytitle, .ytitle');if(!label)return;label.classList.add('metric-help-axis');label.setAttribute('tabindex','0');label.setAttribute('role','button');label.setAttribute('aria-label','Explain '+axisLabel(m));label.setAttribute('aria-haspopup','dialog');label.style.pointerEvents='all';let t=label.querySelector('title');if(!t){t=document.createElementNS('http://www.w3.org/2000/svg','title');label.append(t)}t.textContent='Click for metric definition';label.onclick=e=>{e.stopPropagation();showPlotMetricHelp(m)};label.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();showPlotMetricHelp(m)}}};
 attach();if(typeof el.on==='function'){if(el._metricHelpHandler&&typeof el.removeListener==='function')el.removeListener('plotly_afterplot',el._metricHelpHandler);el._metricHelpHandler=attach;el.on('plotly_afterplot',attach)}
}
