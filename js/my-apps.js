const main = document.querySelector('main');
const apps = [...main.querySelectorAll('article')];
const links = [...main.querySelectorAll('.dock a')];
const cube = main.querySelector('.cube');
const next = main.querySelector('.next');
let current = 0;
function select(index) {
  current = (index + apps.length) % apps.length;
  apps.forEach((app,i)=>{
    app.hidden = i !== current;
    if (i===current) links[i].setAttribute('aria-current','true');
    else links[i].removeAttribute('aria-current');
  });
  const [x,y] = [[-24,-27],[-20,-72],[-65,-28]][current%3];
  cube.style.transform = 'rotateX('+x+'deg) rotateY('+y+'deg)';
}
function fromHash() {
  select(Math.max(0,apps.findIndex(app=>'#'+app.id===location.hash)));
}
function change(index) {
  select(index);
  history.replaceState(null,'','#'+apps[current].id);
}
window.addEventListener('hashchange',fromHash);
fromHash();
next.hidden=false;
next.onclick=()=>change(current+1);
links.forEach((link,i)=>link.onclick=event=>{
  if(event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  change(i);
});
for (const app of apps) {
  const views=app.querySelector('.views');
  const buttons=[...views.children];
  const screens=[...app.querySelectorAll('.screen')];
  views.hidden=false;
  buttons.forEach((button,i)=>button.onclick=()=>{
    screens.forEach((screen,j)=>{
      screen.dataset.place=(j-i+screens.length)%screens.length;
      buttons[j].setAttribute('aria-pressed',String(j===i));
    });
  });
}
main.addEventListener('keydown',event=>{
  if(event.altKey || event.metaKey || event.ctrlKey || !['ArrowLeft','ArrowRight'].includes(event.key)) return;
  event.preventDefault();
  change(current+(event.key==='ArrowRight'?1:-1));
  links[current].focus({preventScroll:true});
});
// Only one selection per trackpad gesture, including the momentum tail.
let distance=0, locked=false, reset;
main.addEventListener('wheel',event=>{
  if(event.ctrlKey || event.metaKey || Math.abs(event.deltaX)<=Math.abs(event.deltaY)) return;
  event.preventDefault();
  clearTimeout(reset);
  reset=setTimeout(()=>{ locked=false; distance=0; },180);
  if(locked) return;
  distance+=event.deltaX*(event.deltaMode===1?16:event.deltaMode===2?320:1);
  if(Math.abs(distance)>=55) {
    change(current+Math.sign(distance));
    locked=true;
  }
},{passive:false});
let start;
main.addEventListener('pointerdown',event=>{
  if(!event.isPrimary || event.button!==0 || !event.target.closest('.art')) return;
  start={x:event.clientX,y:event.clientY,id:event.pointerId};
  main.setPointerCapture(event.pointerId);
});
main.addEventListener('pointercancel',()=>start=null);
main.addEventListener('pointerup',event=>{
  if(!start || event.pointerId!==start.id) return;
  const dx=start.x-event.clientX;
  if(Math.abs(dx)>45 && Math.abs(dx)>Math.abs(start.y-event.clientY)) change(current+Math.sign(dx));
  start=null;
});

// A continuous surface of fine contours. Each app has its own wave profile.
const tide = main.querySelector('.tide');
const pen = tide.getContext('2d');
const motion = main.querySelector('.motion');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const dark = matchMedia('(hover: none) and (pointer: coarse) and (prefers-color-scheme: dark)');
const compact = matchMedia('(max-width:760px),(orientation:portrait)');
let paused = reduced.matches, visible = true, frame, lastTime=0, clock=0;
let width, height, centre, pointer=-1, pulse=-10, origin=.7;
const weights=apps.map((_,i)=>Number(i===current));
function fit(){
  const art=apps[current].querySelector('.art').getBoundingClientRect();
  const bounds=main.getBoundingClientRect();
  const top=apps[current].querySelector('.show').getBoundingClientRect().top;
  height=art.height*(compact.matches?1.18:1.07);
  tide.style.height=height+'px';
  tide.style.top=(top-bounds.top+art.height*(compact.matches?-.09:.04))+'px';
  const area=tide.getBoundingClientRect();
  width=area.width;
  centre=(art.left+art.width/2-area.left)/width;
  const ratio=Math.min(window.devicePixelRatio || 1,2);
  tide.width=Math.round(width*ratio);
  tide.height=Math.round(height*ratio);
  pen.setTransform(ratio,0,0,ratio,0,0);
  render();
}
function render(){
  pen.save();
  pen.lineCap='round';
  pen.setLineDash([.01,compact.matches?3.5:4.7]);
  pen.clearRect(0,0,width,height);
  const rows=compact.matches?34:52;
  const step=Math.max(3,width/280);
  const age=clock-pulse;
  const samples=[];
  for(let px=0;px<width+step;px+=step){
    const u=px/width;
    const d=(u-centre)*(compact.matches?1:1.75);
    const influence=Math.exp(-d*d*(compact.matches?1.25:3));
    const ripple=age<2 ? Math.exp(-((Math.abs(u-origin)-age*.52)**2)*150)*(1-age/2):0;
    const lift=pointer<0?0:Math.exp(-((u-pointer)**2)*90);
    samples.push({px,u,d,influence,ripple,lift});
  }
  // Draw from the horizon towards the viewer so each ridge hides the one behind it.
  for(let row=0;row<rows;row++){
    const v=row/(rows-1);
    pen.beginPath();
    for(const {px,u,d,influence,ripple,lift} of samples){
      const phase=d*8-clock+v*3;
      const reading=Math.sin(phase)*.12+Math.sin(d*15+clock*.6-v*5)*.045;
      const ride=Math.sin(phase*1.6)*.09+Math.cos(d*18-clock*1.8+v*6)*.08;
      const money=Math.cos(Math.hypot(d,v*.36)*19-clock*1.4)*.145;
      const profile=reading*weights[0]+ride*weights[1]+money*weights[2];
      const y=.84+.14*v+.028*Math.sin(10*u+clock+v*2)
        -influence*(1-v)*(.48+profile)-(.1*ripple+.055*lift)*(1-v);
      pen.lineTo(px,y*height);
    }
    pen.lineWidth=2.05;
    pen.strokeStyle=dark.matches?'#fff':'#000';
    pen.globalAlpha=.36+.38*Math.sin(v*Math.PI);
    pen.stroke();
    pen.lineTo(width,height); pen.lineTo(0,height);
    // Erase occluded dots without painting a background into the canvas.
    pen.globalAlpha=1;
    pen.globalCompositeOperation='destination-out';
    pen.fill();
    pen.globalCompositeOperation='source-over';
  }
  pen.restore();
}
function tick(now){
  if(now-lastTime>=32){
    clock+=Math.min(now-lastTime,65)/1000;
    lastTime=now;
    weights.forEach((value,i)=>weights[i]+=(Number(i===current)-value)*.095);
    render();
  }
  frame=requestAnimationFrame(tick);
}
function resume(){
  cancelAnimationFrame(frame);
  const run=!paused && visible && !document.hidden;
  main.classList.toggle('still',!run);
  motion.dataset.paused=String(paused);
  motion.textContent=paused?'Play motion':'Pause motion';
  if(run) frame=requestAnimationFrame(tick);
}
function sendPulse(x){ origin=x; pulse=clock; }
main.addEventListener('pointermove',e=>{ if(e.pointerType==='mouse') pointer=e.clientX/width; });
main.addEventListener('pointerleave',()=>pointer=-1);
main.addEventListener('pointerdown',e=>{ if(!paused && !e.target.closest('.topline')) sendPulse(e.clientX/width); });
motion.hidden=false;
motion.onclick=()=>{paused=!paused;resume()};
dark.addEventListener('change',render);
compact.addEventListener('change',fit);
reduced.onchange=()=>{paused=reduced.matches;resume()};
document.addEventListener('visibilitychange',resume);
new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;resume()}).observe(tide);
const sizing=new ResizeObserver(fit);
sizing.observe(main);
apps.forEach(app=>sizing.observe(app.querySelector('.art')));
new MutationObserver(()=>{
  if(paused) weights.forEach((_,i)=>weights[i]=Number(i===current));
  else sendPulse(centre);
  fit();
}).observe(main.querySelector('.exhibit'),{subtree:true,attributes:true,attributeFilter:['hidden']});
fit();
resume();
