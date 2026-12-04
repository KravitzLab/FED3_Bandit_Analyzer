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

 // Five-lag signed rewarded/unrewarded choice model. Ridge penalty prevents separation.
 const historyCache=new WeakMap(),historyEligibilityCache=new WeakMap(),HISTORY_LAGS=5,HISTORY_RIDGE=1;
 function historyDesign(rows){
  const a=trials(rows),out=[];
  for(let i=HISTORY_LAGS;i<a.length;i++){const x=[1,...Array(2*HISTORY_LAGS).fill(0)];let ok=true;
   for(let k=1;k<=HISTORY_LAGS;k++){const p=a[i-k],q=a[i-k+1],dt=q.t-p.t;if(p.concat!==q.concat||!finite(dt)||dt<0||dt>600000||!['Left','Right'].includes(p.e)){ok=false;break}x[1+(p.reward?0:HISTORY_LAGS)+k-1]=p.e==='Right'?1:-1}
   if(ok&&['Left','Right'].includes(a[i].e))out.push({x,y:+(a[i].e==='Right'),index:i});
  }return out;
 }
 function historySigmoid(z){return 1/(1+Math.exp(-Math.max(-35,Math.min(35,z))))}
 function historyDot(a,b){return a.reduce((s,v,i)=>s+v*b[i],0)}
 function historySolve(a,b){const n=b.length,m=a.map((r,i)=>[...r,b[i]]);for(let j=0;j<n;j++){let k=j;for(let i=j+1;i<n;i++)if(Math.abs(m[i][j])>Math.abs(m[k][j]))k=i;[m[j],m[k]]=[m[k],m[j]];const d=m[j][j];if(Math.abs(d)<1e-12)return null;for(let h=j;h<=n;h++)m[j][h]/=d;for(let i=0;i<n;i++){if(i===j)continue;const v=m[i][j];for(let h=j;h<=n;h++)m[i][h]-=v*m[j][h]}}return m.map(r=>r[n])}
 function historyFit(data){
  const d=1+2*HISTORY_LAGS,b=Array(d).fill(0),patterns=new Map();
  for(const r of data){const key=r.x.join(','),v=patterns.get(key)||{x:r.x,n:0,y:0};v.n++;v.y+=r.y;patterns.set(key,v)}
  const loss=b=>{let s=0;for(const r of patterns.values()){const z=historyDot(r.x,b);s+=r.n*(Math.max(0,z)+Math.log1p(Math.exp(-Math.abs(z))))-r.y*z}return s+HISTORY_RIDGE*b.slice(1).reduce((s,v)=>s+v*v/2,0)};
  for(let it=0;it<40;it++){const g=Array(d).fill(0),h=Array.from({length:d},()=>Array(d).fill(0));for(const r of patterns.values()){const p=historySigmoid(historyDot(r.x,b)),w=r.n*p*(1-p);for(let j=0;j<d;j++){g[j]+=r.x[j]*(r.y-r.n*p);for(let k=0;k<d;k++)h[j][k]+=w*r.x[j]*r.x[k]}}for(let j=1;j<d;j++){g[j]-=HISTORY_RIDGE*b[j];h[j][j]+=HISTORY_RIDGE}h[0][0]+=1e-8;const step=historySolve(h,g);if(!step||!step.every(finite))return null;if(Math.max(...step.map(Math.abs))<1e-7)return b;let scale=1,old=loss(b),next;while(scale>=1/1024){next=b.map((v,j)=>v+scale*step[j]);if(loss(next)<=old+1e-9)break;scale/=2}if(scale<1/1024)return null;for(let j=0;j<d;j++)b[j]=next[j]}return null;
 }
 function historyAUC(y,s){const a=y.map((v,i)=>({y:v,s:s[i]})).sort((a,b)=>a.s-b.s),pos=y.reduce((a,b)=>a+b,0),neg=y.length-pos;if(!pos||!neg)return NaN;let rank=0;for(let i=0;i<a.length;){let j=i+1;while(j<a.length&&a[j].s===a[i].s)j++;for(let k=i;k<j;k++)if(a[k].y)rank+=(i+j+1)/2;i=j}return (rank-pos*(pos+1)/2)/(pos*neg)}
 function choiceHistory(rows){
  if(historyCache.has(rows))return historyCache.get(rows);
  const data=historyDesign(rows),cut=Math.floor(data.length*.7),train=data.slice(0,cut),test=data.slice(cut).filter(r=>r.index>=(data[cut-1]?.index??0)+HISTORY_LAGS+1),both=a=>a.filter(r=>r.y).length>=5&&a.filter(r=>!r.y).length>=5;
  const tooShort=train.length<70||test.length<30;
  historyEligibilityCache.set(rows,tooShort?'short':!both(train)||!both(test)?'choice balance':'fit');
  let result=null;if(!tooShort&&both(train)&&both(test)){const b=historyFit(train);if(b){const auc=historyAUC(test.map(r=>r.y),test.map(r=>historyDot(r.x,b)));if(finite(auc))result={b,auc,train:train.length,test:test.length}}}
  historyCache.set(rows,result);return result;
 }
 function choiceHistoryPlots(fs){
  const fits=fs.map(f=>({f,m:choiceHistory(f.rows)})).filter(o=>o.m),x=[-1,-2,-3,-4,-5],traces=[];
  for(const g of uniqueGroups(fs,gx)){const v=fits.filter(o=>group(o.f,gx)===g);if(!v.length)continue;for(const [k,label] of ['Rewarded','Unrewarded'].entries()){const samples=x.map((_,i)=>v.map(o=>o.m.b[1+k*HISTORY_LAGS+i])),y=samples.map(mean),se=samples.map(a=>a.length>1?Math.sqrt(a.reduce((s,q)=>s+(q-mean(a))**2,0)/(a.length-1)/a.length):null);traces.push({x,y,mode:'lines+markers',name:g+' (n='+v.length+')',legendgroup:g,showlegend:k===0,hovertemplate:esc(g)+' · '+label+'<br>Lag %{x}<br>Coefficient %{y:.3f}<extra></extra>',hoverlabel:{font:{size:10,color:document.documentElement.dataset.theme==='dark'?'#dbe4ef':'#334155'},bgcolor:document.documentElement.dataset.theme==='dark'?'rgba(27,37,53,0.75)':'rgba(255,255,255,0.75)',bordercolor:'rgba(0,0,0,0)'},line:{color:color(g),dash:k?'dash':'solid'},error_y:{type:'data',array:se,visible:true}})}}
  for(const [k,label] of ['Rewarded','Unrewarded'].entries())traces.push({x:[null],y:[null],mode:'lines',name:label,line:{color:'#9299a5',dash:k?'dash':'solid'},hoverinfo:'skip',showlegend:true});
  $('choiceHistory').dataset.helpMetric='ChoiceHistory_coefficient';
  plot('choiceHistory',traces,'Previous choice (lag)','Logistic coefficient',{height:370,margin:{l:65,r:15,t:65,b:55},legend:{orientation:'h',x:.5,xanchor:'center',y:1.05,yanchor:'bottom',groupclick:'togglegroup'},xaxis:{title:'Previous choice (lag)',tickvals:x,range:[-5.3,-.7],showgrid:false},yaxis:{title:'Logistic coefficient',zeroline:true,showgrid:false}});
  plotMetric('choiceHistoryAUC','ChoiceHistory_AUC',fs,{height:370,yaxis:{title:'Held-out ROC AUC',range:[0,1],showgrid:false},shapes:[chanceLine]});
  $('historyCoverage').textContent=fits.length+' of '+fs.length+' recordings eligible';
  const omitted=fs.length-fits.length,short=fs.filter(f=>historyEligibilityCache.get(f.rows)==='short').length,other=omitted-short;
  const minGroup=Math.min(...uniqueGroups(fs,gx).map(g=>fits.filter(o=>group(o.f,gx)===g).length));
  const warning=$('historyWarning'),notes=[];
  if(omitted)notes.push(omitted+' of '+fs.length+' recordings excluded from logistic regression analysis.');
  if(short)notes.push(short+' had too few eligible trials (minimum 70 training, 30 test after buffer).');
  if(other)notes.push(other+' had insufficient choice balance or fitting failure.');
  if(omitted||minGroup<10)notes.push('Small samples and exclusions may bias comparisons.');
  warning.textContent=notes.join(' ');warning.hidden=!notes.length;
  bind('historyCSV',()=>save('FEDViz_choice_history',fs.map(f=>{const m=choiceHistory(f.rows);return {filename:f.name,...f.meta,ChoiceHistory_AUC:m?.auc??NaN,Training_trials:m?.train??0,Test_trials:m?.test??0,Intercept:m?.b[0]??NaN,...Object.fromEntries(x.flatMap((_,i)=>[['Rewarded_lag_'+(i+1),m?.b[i+1]??NaN],['Unrewarded_lag_'+(i+1),m?.b[i+1+HISTORY_LAGS]??NaN]]))}})));
 }
