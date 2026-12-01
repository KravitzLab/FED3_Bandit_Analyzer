// Optional decorative header mice. No data or analysis dependencies.
(()=>{
 const button=document.getElementById('mouseModeToggle'),template=document.getElementById('mousePatrol'),header=template.parentElement,logo=header.querySelector('.fedviz-logo');
 const reduced=matchMedia('(prefers-reduced-motion: reduce)');
 let enabled=false,raf=0,last=0,mice=[];
 const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
 const limits=()=>({max:Math.max(0,header.clientWidth-66),y:Math.max(0,header.clientHeight-38)});
 function next(m){
  const {max}=limits(),rect=logo.getBoundingClientRect(),base=header.getBoundingClientRect();
  if(Math.random()<.4){const center=rect.left-base.left+rect.width/2;m.target=clamp(center+(m.x<center?-60:8),0,max)}
  else m.target=Math.random()*max;
 }
 function draw(m){const {max,y}=limits();m.x=clamp(m.x,0,max);m.el.style.transform='translate('+m.x.toFixed(1)+'px,'+Math.max(0,y-m.lane)+'px)';m.svg.style.transform='scaleX('+m.dir+')'}
 function tick(now){
  if(!enabled||document.hidden||reduced.matches)return;
  const dt=last?Math.min(.05,(now-last)/1000):0;last=now;
  for(const m of mice){
   if(m.wait>0){m.wait-=dt;m.el.classList.remove('walking');m.el.classList.add('sniffing');if(m.wait<=0){m.el.classList.remove('sniffing');next(m)}}
   else{const distance=m.target-m.x;if(Math.abs(distance)<2){m.wait=.8+Math.random()*2;m.el.classList.remove('walking');m.el.classList.add('sniffing')}
    else{m.dir=distance>0?1:-1;m.x+=m.dir*Math.min(Math.abs(distance),m.speed*dt);m.el.classList.add('walking')}}
   draw(m);
  }
  raf=requestAnimationFrame(tick);
 }
 function stop(){cancelAnimationFrame(raf);raf=0;last=0;for(const m of mice)m.el.classList.remove('walking','sniffing')}
 function resume(){stop();if(enabled&&!document.hidden&&!reduced.matches)raf=requestAnimationFrame(tick)}
 function set(on){
  stop();for(const m of mice)m.el.remove();mice=[];enabled=on;
  button.setAttribute('aria-pressed',String(on));button.title=on?'Turn off mouse mode':'Turn on mouse mode';button.setAttribute('aria-label',button.title);
  if(on){
   const count=1+Math.floor(Math.random()*4),{max}=limits();
   for(let i=0;i<count;i++){
    const el=template.cloneNode(true);el.removeAttribute('id');el.hidden=false;header.append(el);
    const m={el,svg:el.querySelector('svg'),x:max*(i+.5)/count,target:0,wait:Math.random()*1.5,dir:1,speed:28+Math.random()*24,lane:i%2*9};
    m.svg.style.filter=['none','brightness(1.18)','brightness(.83)','sepia(.18)'][i];mice.push(m);next(m);draw(m);
   }
   resume();
  }
 }
 button.addEventListener('click',()=>set(!enabled));
 document.addEventListener('visibilitychange',resume);
 reduced.addEventListener('change',resume);
 window.addEventListener('resize',()=>{if(enabled)for(const m of mice){m.target=clamp(m.target,0,limits().max);draw(m)}});
})();
