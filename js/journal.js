(() => {
  const $ = selector => document.querySelector(selector);
  // Journal pages already include the navbar, so the shared fetch callback never runs.
  document.querySelectorAll('.nav-menu .shuffle-text > a').forEach(link => {
    const label = link.textContent;
    link.setAttribute('aria-label', label);
    let timer, end;
    function reset() {
      clearInterval(timer);
      clearTimeout(end);
      link.textContent = label;
    }
    function shuffle() {
      reset();
      if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      timer = setInterval(() => {
        link.textContent = label.replace(/\b(\w)(\w+)/g, (_, first, rest) => {
          const chars = [...rest];
          for (let i = chars.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [chars[i], chars[j]] = [chars[j], chars[i]];
          }
          return first + chars.join('');
        });
      }, 50);
      end = setTimeout(reset, 300);
    }
    link.addEventListener('mouseenter', shuffle);
    link.addEventListener('mouseleave', reset);
    link.addEventListener('focus', shuffle);
    link.addEventListener('blur', reset);
  });
  const theme = $('.theme');
  const root = document.documentElement;
  function setTheme(mode){
    root.dataset.theme=mode;
    theme.setAttribute('aria-checked',String(mode==='dark'));
    theme.title=mode==='dark'?'Switch to light mode':'Switch to dark mode';
    theme.hidden=false;
  }
  setTheme(root.dataset.theme || 'light');
  theme.onclick=()=>{
    setTheme(root.dataset.theme==='dark'?'light':'dark');
    try{localStorage.setItem('journalTheme',root.dataset.theme)}catch{}
  };
  const menu=$('.menu-btn');
  function toggle(open){
    menu.setAttribute('aria-expanded',String(open));
    $('#sidebar-container').toggleAttribute('inert',!open);
    $('.sidebar').classList.toggle('open',open);
    $('.sidebar').classList.toggle('show-menu',open);
    menu.textContent=open?'×':'☰';
  }
  menu.onclick=()=>toggle(menu.getAttribute('aria-expanded')!=='true');
  document.addEventListener('keydown',e=>{if(e.key==='Escape')toggle(false)});
  if($('article')){
    const form=$('.discussion form');
    form.hidden=false;
    form.onsubmit=e=>{
      e.preventDefault();
      const name=form.querySelector('input').value.trim();
      const message=form.querySelector('textarea').value.trim();
      if(!name || !message)return;
      const params=new URLSearchParams({title:'[Journal] '+form.dataset.slug,
        body:'Display name: '+name+'\n\n'+message});
      location.assign('https://github.com/swiftwindwalker/swiftwindwalker.github.io/issues/new?'+params);
    };
    function progress(){
      const end=$('.story').getBoundingClientRect().bottom+scrollY-innerHeight;
      $('.progress').style.transform='scaleX('+Math.min(1,scrollY/Math.max(1,end))+')';
    }
    window.addEventListener('scroll',progress,{passive:true});
    window.addEventListener('resize',progress);
    progress();
    return;
  }
  const host = $('.host');
  const play = $('.act');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let running = !!play && !reduced.matches, inView = true;
  let frame=6, direction=1, timer, drag;
  function paint(value) {
    frame = Math.max(0, Math.min(59, value));
    host.style.backgroundPosition = (frame%10)*100/9+'% '+Math.floor(frame/10)*20+'%';
  }
  function motion(){
    clearInterval(timer);
    if(play) play.textContent=running?'Pause':'Play';
    if(running && inView && !document.hidden && !drag){
      timer=setInterval(()=>{
        if(frame===59 || frame===0) direction=frame? -1:1;
        paint(frame+direction);
      },145);
    }
  }
  paint(frame);
  if(play){
    play.hidden=false;
    play.onclick=()=>{running=!running;motion()};
  }
  host.onpointerdown=e=>{
    drag={x:e.clientX,frame};
    host.setPointerCapture(e.pointerId);
    motion();
  };
  host.onpointermove=e=>{if(drag) paint(drag.frame+Math.round((e.clientX-drag.x)*60/host.clientWidth))};
  host.onlostpointercapture=()=>{drag=null;motion()};
  host.onclick=e=>{if(!e.detail){running=!running;motion()}};
  host.onkeydown=e=>{
    if(!['ArrowLeft','ArrowRight'].includes(e.key))return;
    e.preventDefault();running=false;motion();paint(frame+(e.key==='ArrowRight'?1:-1));
  };
  reduced.onchange=()=>{running=false;motion()};
  document.addEventListener('visibilitychange',motion);
  new IntersectionObserver(([entry])=>{inView=entry.isIntersecting;motion()}).observe(host);
  const entries=[...document.querySelectorAll('.entry')];
  const buttons=[...document.querySelectorAll('.filters button')];
  const slots=entries.map(entry=>entry.className);
  const input=$('.tools input');
  let filter=buttons[0];
  function render(){
    const query=input.value.toLowerCase().trim();
    let count=0;
    for(const entry of entries){
      entry.hidden=(filter!==buttons[0] && entry.dataset.topic!==filter.textContent) ||
        !entry.textContent.toLowerCase().includes(query);
      if(entry.hidden)continue;
      entry.className=slots[count++];
    }
    $('.spread').classList.toggle('single',count===1);
    $('#count').textContent=count+(count===1?' story':' stories');
    $('#empty').hidden=count>0;
  }
  $('.tools').hidden=false;
  input.oninput=render;
  buttons.forEach(b=>b.onclick=()=>{
    filter.setAttribute('aria-pressed','false');
    filter=b;
    b.setAttribute('aria-pressed','true');
    render();
  });
  render();
})();

document.querySelectorAll('.endnote a').forEach(link=>{
  link.addEventListener('click',()=>{
    if(typeof window.gtag!=='function')return;
    const url=new URL(link.href);
    window.gtag('event','journal_store_click',{
      article_path:location.pathname,
      store_product:url.pathname.split('/').pop(),
      store_campaign:url.searchParams.get('ct')
    });
  });
});
