/* Author - ravzzy */
(() => {
  const canvas = document.getElementById('canvas');
  const overlay = document.querySelector('.loader-overlay');
  const progress = overlay.querySelector('.loader-percentage');
  clearTimeout(window.homeLoaderFallback);
  const ctx = canvas.getContext('2d');
  const frameCount = 300;
  const last = frameCount - 1;
  const images = new Array(frameCount);
  let settled = 0, watchdog, ready = false;
  function reveal() {
    if (ready) return;
    ready = true;
    clearTimeout(watchdog);
    if (ctx) update();
    document.body.classList.remove('loading');
    document.body.classList.add('loaded');
    setTimeout(() => overlay.remove(), 500);
  }
  if (!ctx) return reveal();

  // Queue every original frame immediately and keep the Image objects for scrubbing.
  function preload() {
    function completed() {
      settled++;
      progress.textContent = Math.floor(100 * settled / frameCount) + '%';
      if (ready) return schedule(); // Late response after a stalled connection.
      clearTimeout(watchdog);
      if (settled === frameCount) reveal();
      else watchdog = setTimeout(reveal, 30000);
    }
    watchdog = setTimeout(reveal, 30000);
    for (let i = 0; i < frameCount; i++) {
      const img = new Image();
      images[i] = img;
      img.onload = completed;
      img.onerror = () => {
        images[i] = null;
        completed();
      };
      img.src = 'imgs/male' + (i + 1) + '.png';
    }
  }
  const playhead = { frame: 0 };
  let drawn = -1, scheduled = false;

  function schedule() {
    if (scheduled) return;
    scheduled = true;
    requestAnimationFrame(update);
  }

  function update() {
    scheduled = false;
    if (!ready) return;
    const goal = Math.max(0, Math.min(last, Math.round(playhead.frame)));
    let best = goal;
    const available = i => images[i]?.complete && images[i].naturalWidth > 0;
    for (let offset = 1; !available(best); offset++) {
      if (offset > last) return;
      best = available(goal - offset) ? goal - offset : goal + offset;
    }
    if (best !== drawn) {
      const img = images[best];
      const mobile = innerWidth <= 768;
      const factor = mobile ? 2 : .8;
      const scale = img.width > canvas.width * factor
        ? canvas.width * factor / img.width
        : Math.min(1, canvas.height * factor / img.height);
      const w = img.width * scale, h = img.height * scale;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, (canvas.width - w) / 2, canvas.height - h, w, h);
      drawn = best;
    }
  }
  function resize() {
    canvas.width = innerWidth;
    canvas.height = innerHeight;
    drawn = -1;
    schedule();
  }
  resize();
  window.addEventListener('resize', resize);
  preload();
  if (window.gsap && window.ScrollTrigger) {
    gsap.registerPlugin(ScrollTrigger);
    gsap.to(playhead, {
      frame: last, snap: 'frame', ease: 'none', onUpdate: schedule,
      scrollTrigger: { scrub: 1, start: 'top top', end: 'bottom bottom' }
    });
  } else {
    const scroll = () => {
      playhead.frame = last * scrollY / Math.max(1, document.documentElement.scrollHeight - innerHeight);
      schedule();
    };
    window.addEventListener('scroll', scroll, {passive:true});
    scroll();
  }
})();
