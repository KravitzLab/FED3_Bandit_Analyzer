// FEDViz — analysis/bandit.js
const banditTrialCache=new WeakMap();
function trials(rows){const cached=banditTrialCache.get(rows);if(cached)return cached;const out=[];let current=null,previous=null,segment=0;for(const r of rows){
 if(previous&&(r.concat!==previous.concat||r.e==='Startup'||(finite(r.t)&&finite(previous.t)&&r.t<previous.t))){current=null;segment++}
 if(choice(r)){current={...r,concat:segment,reward:false};out.push(current)}
 else if(current&&r.e==='Pellet'&&finite(r.t)&&finite(current.t)&&r.t>=current.t&&r.t-current.t<=120000)current.reward=true;
 previous=r;
 }banditTrialCache.set(rows,out);return out}
function rev(rows,w){const a=trials(rows),out=[];for(let j=w;j<=a.length-w;j++){if(!a[j]||!['Left','Right'].includes(a[j].rich)||!['Left','Right'].includes(a[j-1].rich)||a[j].rich===a[j-1].rich)continue;const v=a.slice(j-w,j+w);if(v.every((r,i)=>r.concat===a[j].concat&&r.rich===(i<w?a[j-1].rich:a[j].rich)))out.push(v.map(r=>+(r.e===r.rich)))}return out}
const WIN_STAY_MAX_MS=600000,LOSE_SHIFT_MAX_MS=120000;
function eligibleChoicePair(x,y){const dt=y.t-x.t;return x.concat===y.concat&&dt>=0&&dt<=(x.reward?WIN_STAY_MAX_MS:LOSE_SHIFT_MAX_MS)}
function behavior(rows){let wins=0,stays=0,loss=0,shifts=0;const a=trials(rows);for(let i=0;i<a.length-1;i++){const x=a[i],y=a[i+1],dt=y.t-x.t;if(!eligibleChoicePair(x,y))continue;if(x.reward){wins++;stays+=x.e===y.e}else{loss++;shifts+=x.e!==y.e}}return {'Win-stay':wins?stays/wins:NaN,'Lose-shift':loss?shifts/loss:NaN,PeakAccuracy:mean(rev(rows,11).map(v=>mean(v.slice(0,10))))}}

function reversalMetrics(rows){
 const a=trials(rows),post=[],cost=[],perseveration=[],criterion=[],pre=[],total={n:0},eligible={n:0};
 for(let j=1;j<a.length;j++){
  const l=a[j-1],r=a[j];if(l.concat!==r.concat||!['Left','Right'].includes(l.rich)||!['Left','Right'].includes(r.rich)||l.rich===r.rich)continue;total.n++;
  const before=[],after=[];for(let k=j-2;k>=0&&before.length<10;k--){if(a[k].concat!==r.concat||a[k].rich!==l.rich)break;before.push(+(a[k].e===l.rich))}
  for(let k=j;k<a.length;k++){if(a[k].concat!==r.concat||a[k].rich!==r.rich)break;after.push(+(a[k].e===r.rich))}
  if(after.length>=5)post.push(mean(after.slice(0,5)));
  if(before.length===10&&after.length>=10){eligible.n++;pre.push(mean(before));cost.push(mean(before)-mean(after.slice(0,10)))}
  const firstCorrect=after.indexOf(1);if(firstCorrect>=0)perseveration.push(firstCorrect);
  for(let k=4;k<after.length;k++)if(after.slice(k-4,k+1).reduce((s,v)=>s+v,0)>=4){criterion.push(k+1);break}
 }
 return {Bandit_reversals:total.n,Bandit_reversals_eligible:eligible.n,PostReversalAccuracy5:mean(post),Reversal_cost:mean(cost),Perseveration_choices:mean(perseveration),Perseveration_observed:perseveration.length,Trials_to_criterion:mean(criterion),Criterion_reversals:criterion.length,PostReversal_n:post.length};
}
