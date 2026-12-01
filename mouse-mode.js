// Optional decorative header mouse. No data or analysis dependencies.
(()=>{
 const button=document.getElementById('mouseModeToggle'),mouse=document.getElementById('mousePatrol'),header=mouse.parentElement,logo=header.querySelector('.fedviz-logo'),svg=mouse.querySelector('svg');
 const reduced=matchMedia('(prefers-reduced-motion: reduce)');
 let enabled=false,raf=0,last=0,x=0,target=0,wait=0,dir=1;
 const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
 const limits=()=>({max:Math.max(0,header.clientWidth-66),y:Math.max(0,header.clientHeight-38)});
 function next(){
  const {max}=limits();
  const rect=logo.getBoundingClientRect(),base=header.getBoundingClientRect();
  if(Math.random()<.4){const center=rect.left-base.left+rect.width/2;target=clamp(center+(x<center?-60:8),0,max)}
  else target=Math.random()*max;
 }
 function draw(){const {max,y}=limits();x=clamp(x,0,max);mouse.style.transform='translate('+x.toFixed(1)+'px,'+y+'px)';svg.style.transform='scaleX('+dir+')'}
 function tick(now){
  if(!enabled||document.hidden||reduced.matches)return;
  const dt=last?Math.min(.05,(now-last)/1000):0;last=now;
  if(wait>0){wait-=dt;mouse.classList.remove('walking');mouse.classList.add('sniffing');if(wait<=0){mouse.classList.remove('sniffing');next()}}
  else {const distance=target-x;if(Math.abs(distance)<2){wait=.8+Math.random()*2;mouse.classList.remove('walking');mouse.classList.add('sniffing')}
   else{dir=distance>0?1:-1;x+=dir*Math.min(Math.abs(distance),38*dt);mouse.classList.add('walking')}}
  draw();raf=requestAnimationFrame(tick);
 }
 function stop(){cancelAnimationFrame(raf);raf=0;last=0;mouse.classList.remove('walking','sniffing')}
 function resume(){stop();if(enabled&&!document.hidden&&!reduced.matches)raf=requestAnimationFrame(tick)}
 function set(on){enabled=on;button.setAttribute('aria-pressed',String(on));button.title=on?'Turn off mouse mode':'Turn on mouse mode';button.setAttribute('aria-label',button.title);mouse.hidden=!on;stop();if(on){x=limits().max;next();draw();resume()}}
 button.addEventListener('click',()=>set(!enabled));
 document.addEventListener('visibilitychange',resume);
 reduced.addEventListener('change',resume);
 window.addEventListener('resize',()=>{if(enabled){target=clamp(target,0,limits().max);draw()}});
})();
