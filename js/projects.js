(() => {
  const main = document.querySelector('main');
  const projects = [...main.querySelectorAll('article')];
  const links = [...document.querySelectorAll('.rail a')];
  const mode = document.querySelector('.mode');
  const steps = document.querySelector('.steps');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let current = -1;
  let index = false;

  function mark(i) {
    if (i === current) return;
    current = i;
    projects.forEach((project, j) => {
      project.classList.toggle('active', i === j);
      if (i === j) links[j].setAttribute('aria-current','true');
      else links[j].removeAttribute('aria-current');
    });
    document.querySelector('.progress').style.setProperty('--x', i*100+'%');
  }
  function position(i, instant = false) {
    const target = projects[i];
    main.scrollTo({top:target.offsetTop, behavior:instant || reduced.matches ? 'auto' : 'smooth'});
    if (instant || reduced.matches) mark(i);
  }
  function layout(showIndex, i) {
    index = showIndex;
    document.body.classList.toggle('index',index);
    mode.textContent = index ? 'View chapters' : 'View index';
    position(i,true);
  }
  function fromHash() {
    const i = projects.findIndex(project => '#'+project.id === location.hash);
    layout(false,Math.max(0,i));
  }
  window.addEventListener('hashchange',fromHash);
  mode.hidden = steps.hidden = false;
  mode.onclick = () => layout(!index,current);
  links.forEach((link,i) => link.onclick = event => {
    if (event.metaKey || event.ctrlKey || event.shiftKey) return;
    event.preventDefault();
    if (index) layout(false,i);
    else position(i);
    if (location.protocol !== 'file:') history.replaceState(null,'',link.hash);
  });
  const move = delta => position((current + delta + projects.length) % projects.length);
  steps.firstElementChild.onclick = () => move(-1);
  steps.querySelectorAll('button')[1].onclick = () => move(1);
  document.addEventListener('keydown', event => {
    if (index || event.altKey || event.ctrlKey || event.metaKey || document.querySelector('.sidebar.open')) return;
    if (!['ArrowLeft','ArrowRight'].includes(event.key)) return;
    event.preventDefault();
    main.focus({preventScroll:true});
    move(event.key === 'ArrowLeft' ? -1 : 1);
  });
  let frame;
  main.addEventListener('scroll', () => {
    if (frame || index) return;
    frame = requestAnimationFrame(() => {
      frame = null;
      if (index) return;
      const middle = main.scrollTop + main.clientHeight/2;
      const i = projects.findIndex(p => p.offsetTop + p.offsetHeight > middle);
      if (i >= 0) mark(i);
    });
  }, {passive:true});
  fromHash();
})();
