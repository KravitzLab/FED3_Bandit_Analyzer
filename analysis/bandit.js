// FEDViz — analysis/bandit.js
function trials(rows){const out=[];let current=null,previous=null,segment=0;for(const r of rows){
 if(previous&&(r.concat!==previous.concat||r.e==='Startup'||(finite(r.t)&&finite(previous.t)&&r.t<previous.t))){current=null;segment++}
 if(choice(r)){current={...r,concat:segment,reward:false};out.push(current)}
 else if(current&&r.e==='Pellet'&&finite(r.t)&&finite(current.t)&&r.t>=current.t&&r.t-current.t<=120000)current.reward=true;
 previous=r;
 }return out}
function rev(rows,w){const a=trials(rows),out=[];for(let j=w;j<=a.length-w;j++){if(!a[j]||!['Left','Right'].includes(a[j].rich)||!['Left','Right'].includes(a[j-1].rich)||a[j].rich===a[j-1].rich)continue;const v=a.slice(j-w,j+w);if(v.every((r,i)=>r.concat===a[j].concat&&r.rich===(i<w?a[j-1].rich:a[j].rich)))out.push(v.map(r=>+(r.e===r.rich)))}return out}
const WIN_STAY_MAX_MS=600000,LOSE_SHIFT_MAX_MS=120000;
function eligibleChoicePair(x,y){const dt=y.t-x.t;return x.concat===y.concat&&dt>=0&&dt<=(x.reward?WIN_STAY_MAX_MS:LOSE_SHIFT_MAX_MS)}
function behavior(rows){let wins=0,stays=0,loss=0,shifts=0;const a=trials(rows);for(let i=0;i<a.length-1;i++){const x=a[i],y=a[i+1],dt=y.t-x.t;if(!eligibleChoicePair(x,y))continue;if(x.reward){wins++;stays+=x.e===y.e}else{loss++;shifts+=x.e!==y.e}}return {'Win-stay':wins?stays/wins:NaN,'Lose-shift':loss?shifts/loss:NaN,PeakAccuracy:mean(rev(rows,11).map(v=>mean(v.slice(0,10))))}}
