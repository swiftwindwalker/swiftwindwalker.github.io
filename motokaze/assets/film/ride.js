(() => {
  const get = selector => document.querySelector(selector);
  const menu = get('#menuToggle'), header = get('header');
  const setMenu = open => {
    menu.setAttribute('aria-expanded', String(open));
    menu.textContent = open ? 'Close' : 'Menu';
    header.classList.toggle('solid', open || scrollY > 24);
  };
  menu.addEventListener('click', () => setMenu(menu.getAttribute('aria-expanded') !== 'true'));
  document.addEventListener('click', event => {
    if (!menu.contains(event.target)) setMenu(false);
  });
  document.addEventListener('keydown', event => {
    if(event.key === 'Escape' && menu.getAttribute('aria-expanded') === 'true'){
      setMenu(false); menu.focus();
    }
  });
  const updateHeader = () => header.classList.toggle('solid', scrollY > 24 || menu.getAttribute('aria-expanded') === 'true');
  updateHeader();
  addEventListener('scroll', updateHeader, { passive:true });
  const route=get('#trail'),length=route.getTotalLength(),dots=document.querySelectorAll('.pin');
  const input=get('.playback input'),clock=get('.playback output'),toggle=get('#toggle');
  let position=.18,tick=0,previous=0;
  function paint(){
    dots.forEach((g,i)=>{
      const q=route.getPointAtLength(length*(.24+.76*position-.12*i));
      g.style.left=q.x/4+'%';g.style.top=q.y/5.6+'%';
    });
    input.value=Math.round(position*1000);
    const sec=Math.round(position*180);
    clock.textContent='0:0'+Math.floor(sec/60)+':'+String(sec%60).padStart(2,'0');
    get('#km').textContent=(position*2.1).toFixed(2)+' km';
    get('#speed').textContent=position===1?'0 km/h':Math.round(42+9*Math.sin(position*31))+' km/h';
    input.setAttribute('aria-valuetext',clock.textContent);
  }
  get('#back').onclick=()=>{position=Math.max(0,position-1/30);paint()};
  get('#advance').onclick=()=>{position=Math.min(1,position+1/30);paint()};
  function stop(){
    cancelAnimationFrame(tick); tick=0;
    toggle.textContent='▶'; toggle.setAttribute('aria-label','Play replay');
  }
  function run(now){
    position=Math.min(1,position+(now-previous)/30000);
    previous=now; paint();
    if(position===1) stop(); else tick=requestAnimationFrame(run);
  }
  function start(){
    if(position===1) position=0;
    toggle.textContent='Ⅱ'; toggle.setAttribute('aria-label','Pause replay');
    previous=performance.now(); tick=requestAnimationFrame(run);
  }
  toggle.onclick=()=>tick?stop():start();
  input.oninput=()=>{stop();position=input.value/1000;paint()};
  document.addEventListener('visibilitychange',()=>{if(document.hidden)stop()});
  paint();
  const chapter=()=>{for(const a of document.querySelectorAll('.reference-nav a'))a.classList.toggle('here',a.hash===location.hash)};
  addEventListener('hashchange',chapter); chapter();
  if ('IntersectionObserver' in window) {
    let first=true;
    new IntersectionObserver(([entry])=>{
      if(!entry.isIntersecting)stop();
      else if(first){
        first=false;
        if(!matchMedia('(prefers-reduced-motion: reduce)').matches && !tick){start()}
      }
    },{threshold:.35}).observe(get('.demo'));
  }
})();

(() => {
  const film=document.querySelector('#film'), video=film.querySelector('video');
  document.querySelector('.watch').addEventListener('click',event=>{
    if(!film.showModal || event.metaKey || event.ctrlKey) return;
    event.preventDefault();
    film.showModal();
    video.currentTime=0;
    video.play().catch(()=>{});
  });
  film.addEventListener('close',()=>video.pause());
  film.addEventListener('click',event=>{if(event.target===film)film.close()});
})();
(() => {
 const fit=()=>document.querySelector('#crew .shell').style.setProperty('--fit',String(Math.max(.58,Math.min(.86,(window.innerHeight-155)/672))));
 fit();window.addEventListener('resize',fit,{passive:true});
 for(const node of document.querySelectorAll('#primary a, .nav-cta, .reference-nav a, footer nav a, #menuToggle, #features [data-filter]')){
   const text=Array.from(node.childNodes).find(n=>n.nodeType===3&&n.data.trim());
   if(!text)continue;
   let timer,timeout,original;
   const stop=()=>{clearInterval(timer);clearTimeout(timeout);if(original!==undefined){text.data=original;original=undefined}};
   const start=()=>{
     if(matchMedia('(prefers-reduced-motion: reduce)').matches||node.id==='menuToggle')return;
     stop(); original=text.data;
     if(!node.hasAttribute('aria-label'))node.setAttribute('aria-label',node.textContent.trim());
     timer=setInterval(()=>{text.data=original.replace(/[a-z]+/gi,w=>{
       const a=w.split('');
       for(let i=a.length-1;i>1;i--){const j=1+Math.floor(Math.random()*i);[a[i],a[j]]=[a[j],a[i]]}
       return a.join('');
     })},50);
     timeout=setTimeout(stop,300);
   };
   node.addEventListener('mouseenter',start);
   node.addEventListener('mouseleave',stop);
   node.addEventListener('blur',stop);
   node.addEventListener('focus',()=>{if(node.matches(':focus-visible'))start()});
 }
})();
