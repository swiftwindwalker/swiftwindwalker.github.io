/* Author - ravzzy */
(() => {
  const canvas = document.getElementById('canvas');
  const overlay = document.querySelector('.loader-overlay');
  const progress = overlay.querySelector('.loader-percentage');
  const retry = overlay.querySelector('#retry-frames');
  const message = overlay.querySelector('.loader-text');
  const initialText = message.textContent;
  const ctx = canvas.getContext('2d');
  const frameCount = 300;
  const last = frameCount - 1;
  const images = new Array(frameCount);
  const decoded = new Set();
  const failures = new Set();
  let watchdog, ready = false;
  function reveal() {
    if (ready || decoded.size !== frameCount) return;
    clearTimeout(watchdog);
    ready = true;
    update();
    document.documentElement.style.overflow = '';
    document.body.classList.remove('loading');
    document.body.classList.add('loaded');
    setTimeout(() => overlay.remove(), 500);
  }
  function offerRetry() {
    if (ready) return;
    message.textContent = 'Waiting for ' + (frameCount - decoded.size) + ' animation frames.';
    retry.hidden = false;
  }
  function requestFrame(i, attempt = 0) {
    const img = new Image();
    images[i] = img;
    function failed() {
      if (images[i] !== img || decoded.has(i)) return;
      if (!attempt) return requestFrame(i, 1);
      failures.add(i);
      if (failures.size + decoded.size === frameCount) offerRetry();
    }
    img.onerror = failed;
    img.onload = async () => {
      try {
        if (img.decode) await img.decode();
      } catch {
        return failed();
      }
      if (images[i] !== img || decoded.has(i)) return;
      if (!img.complete || !img.naturalWidth) return failed();
      decoded.add(i);
      progress.textContent = Math.floor(100 * decoded.size / frameCount) + '%';
      clearTimeout(watchdog);
      if (decoded.size === frameCount) return reveal();
      if (!retry.hidden || failures.size + decoded.size === frameCount) offerRetry();
      else watchdog = setTimeout(offerRetry, 30000);
    };
    img.src = 'imgs/male' + (i + 1) + '.png';
  }
  function preload() {
    clearTimeout(watchdog);
    failures.clear();
    retry.hidden = true;
    message.textContent = initialText;
    watchdog = setTimeout(offerRetry, 30000);
    for (let i = 0; i < frameCount; i++) {
      if (!decoded.has(i)) requestFrame(i);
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
    if (goal !== drawn) {
      const img = images[goal];
      const mobile = innerWidth <= 768;
      const factor = mobile ? 2 : .8;
      const scale = img.width > canvas.width * factor
        ? canvas.width * factor / img.width
        : Math.min(1, canvas.height * factor / img.height);
      const w = img.width * scale, h = img.height * scale;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, (canvas.width - w) / 2, canvas.height - h, w, h);
      drawn = goal;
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
  if (!ctx) {
    message.textContent = 'Unable to display the animation. Try reloading this page.';
    return;
  }
  clearTimeout(window.homeLoaderFallback);
  retry.textContent = 'Retry missing frames';
  retry.onclick = preload;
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
