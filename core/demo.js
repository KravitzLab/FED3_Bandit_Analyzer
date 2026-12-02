// FEDViz — core/demo.js
function demo(){
 if(files.length)return;demoMode=true;
 const start=Date.UTC(2025,0,1,18),duration=48*3600000;
 for(let s=0;s<40;s++){
  let rows=['DateTime,Event,Prob_left,Prob_right,High_prob_poke,Pellet_Count,Left_Poke_Count,Right_Poke_Count,Session_Type,Poke_Time,Retrieval_Time'],l=0,r=0,p=0,seed=135+s,qL=.5,qR=.5,alpha=s<20?.30+.075*s/19:.12+.045*(s-20)/19,beta=5.5,lapse=.05;
  let rand=()=>((seed=(1664525*seed+1013904223)>>>0)/4294967296);
  rand();const n=380+Math.floor(rand()*41),times=[];
  // Roughly half of trials occur in rapid bouts; remaining trials are dispersed.
  // Both types of activity preferentially occur during the dark phase.
  const burstTrials=Math.round(n/2);
  function boutStart(length){
   const day=Math.floor(rand()*2),dark=rand()<.75;
   return (day*24+(dark?0:12))*3600000+1000+Math.floor(rand()*(43200000-length-2000)/1000)*1000;
  }
  for(let i=0;i<burstTrials;){
   const count=Math.min(burstTrials-i,5+Math.floor(rand()*8)),offsets=[0];
   for(let j=1;j<count;j++)offsets.push(offsets[j-1]+(5+Math.floor(rand()*16))*1000);
   const t=boutStart(offsets[offsets.length-1]);
   offsets.forEach(dt=>times.push(t+dt));i+=count;
  }
  for(let i=burstTrials;i<n;i++)times.push(boutStart(0));
  times.sort((a,b)=>a-b);
  // Keep event timestamps strictly increasing and within the 48-hour session.
  for(let i=1;i<times.length;i++)times[i]=Math.max(times[i],times[i-1]+5000);
  const stamp=t=>new Date(start+t).toISOString().slice(0,19);
  const row=(t,ev,rich,pt='',rt='')=>rows.push([stamp(t),ev,rich==='Left'?80:20,rich==='Left'?20:80,rich,p,l,r,'Bandit80',pt,rt].join(','));
  row(0,'Startup','Left');
  for(const t of times){
   const rich=Math.floor(p/20)%2?'Right':'Left',probL=lapse/2+(1-lapse)/(1+Math.exp(-beta*(qL-qR))),e=rand()<probL?'Left':'Right';
   if(e==='Left')l++;else r++;
   row(t,e,rich,(.02+rand()*.55).toFixed(2));
   const reward=+(rand()<(e===rich?.8:.2));
   if(e==='Left')qL+=alpha*(reward-qL);else qR+=alpha*(reward-qR);
   if(reward){p++;row(t+1000,'Pellet',rich,'',(.1+rand()*3).toFixed(2))}
  }
  row(duration,'Status',Math.floor(p/20)%2?'Right':'Left');
  let f=parse('Synthetic'+String(s+1).padStart(2,'0')+'_'+(s%2?'m':'f')+'_Synthetic_'+(s<20?'Control':'Drug')+'_session.csv',rows.join('\n'));
  f.meta={Session_type:'Bandit',Group:s<20?'Control':'Drug',Exclude:''};f.baseMeta={...f.meta};files.push(f);
 }
 applyProtocolPreferences();render();
}
