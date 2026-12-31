(() => {
  const $ = selector => document.querySelector(selector);
  const reel = $('.reel'), strip = $('.strip'), player = $('dialog');
  const films = [...reel.children], filters = [...document.querySelectorAll('.filters button')];
  let list = films, current = 0, grid = false;
  const title = film => film.querySelector('span').textContent;
  const pad = n => String(n).padStart(2, '0');

  // Keep the source image available even if a platform blocks direct previews.
  const covers = new Map(films.map(film => [film, film.querySelector('img')]));
  function loadCover(film, image, miniature) {
    function fallback() {
      if (!image.isConnected && !miniature) return;
      image.onerror = null;
      if (film.dataset.source === 'YouTube' && image.src.endsWith('/maxresdefault.jpg')) {
        image.onerror = fallback;
        image.src = image.src.replace('maxresdefault.jpg','hqdefault.jpg');
        return;
      }
      const box = document.createElement('div');
      if (miniature) {
        box.className = 'number';
        box.textContent = film.dataset.number;
      } else {
        box.className = 'post-preview';
        box.dataset.number = film.dataset.number;
        const preview = document.createElement('iframe');
        preview.inert = true;
        preview.tabIndex = -1;
        preview.loading = 'lazy';
        preview.title = title(film) + ' preview';
        preview.src = film.dataset.embed;
        box.append(preview);
      }
      image.replaceWith(box);
    }
    image.onerror = fallback;
    if (image.complete && !image.naturalWidth) fallback();
  }
  films.forEach(film => loadCover(film, covers.get(film), false));

  function select(index) {
    current = (index + list.length) % list.length;
    const active = list[current];
    list.forEach((film, i) => {
      let d = i - current;
      if (Math.abs(d) > list.length / 2) d -= Math.sign(d) * list.length;
      film.style.setProperty('--d', d);
      film.style.setProperty('--depth', Math.abs(d));
      film.tabIndex = grid || !d ? 0 : -1;
      film.setAttribute('aria-hidden', String(!grid && Math.abs(d) > 2));
      film.setAttribute('aria-label', (grid || !d ? 'Play ' : 'Select ') + title(film));
      strip.children[i].setAttribute('aria-pressed', String(!d));
    });
    $('.controls small').textContent = active.dataset.source + '  /  ' + pad(current+1) + ' — ' + pad(list.length);
    $('h2').textContent = title(active);
  }

  function filter(button) {
    filters.forEach(b => b.setAttribute('aria-pressed', String(b === button)));
    list = films.filter(film => {
      film.hidden = button !== filters[0] && film.dataset.source !== button.textContent;
      return !film.hidden;
    });
    strip.replaceChildren(...list.map((film, i) => {
      const jump = document.createElement('button');
      jump.setAttribute('aria-label', title(film));
      jump.title = title(film);
      const image = covers.get(film).cloneNode();
      jump.append(image);
      loadCover(film, image, true);
      jump.onclick = () => select(i);
      return jump;
    }));
    select(0);
  }

  const likes = new Set();
  function play(film) {
    const like = $('.like');
    function updateLike() {
      like.setAttribute('aria-pressed', String(likes.has(film)));
      like.textContent = likes.has(film) ? '♥ 1' : '♡ 0';
    }
    like.onclick = () => {
      if (likes.has(film)) likes.delete(film);
      else likes.add(film);
      updateLike();
    };
    updateLike();
    const frame = document.createElement('iframe');
    const youtube = film.dataset.source === 'YouTube';
    frame.title = title(film);
    frame.allow = 'autoplay; fullscreen; picture-in-picture; encrypted-media';
    frame.src = film.dataset.embed + (youtube ? (film.dataset.embed.includes('?') ? '&' : '?') + 'autoplay=1' : '');
    player.classList.toggle('vertical', !youtube);
    $('dialog a').href = film.href;
    $('dialog a').textContent = 'Open on ' + film.dataset.source + ' ↗';
    player.append(frame);
    player.showModal();
  }
  $('.close').onclick = () => player.close();
  player.onclose = () => player.querySelector('iframe')?.remove();
  player.onclick = event => { if (event.target === player) player.close(); };

  $('.prev').onclick = () => select(current-1);
  $('.next').onclick = () => select(current+1);
  $('.index').onclick = event => {
    grid = !grid;
    document.body.classList.toggle('grid',grid);
    event.currentTarget.setAttribute('aria-pressed',String(grid));
    event.currentTarget.textContent = grid ? 'View reel' : 'View index';
    select(current);
    window.scrollTo(0,0);
  };
  filters.forEach(button => button.onclick = () => filter(button));
  document.addEventListener('keydown', event => {
    if (grid || player.open || event.altKey || event.metaKey || $('.sidebar.open')) return;
    if (!['ArrowRight','ArrowLeft'].includes(event.key)) return;
    event.preventDefault();
    select(current + (event.key === 'ArrowRight' ? 1 : -1));
    if (reel.contains(document.activeElement)) list[current].focus({preventScroll:true});
  });

  let start, moved = false, total = 0, locked = false, reset;
  reel.onpointerdown = e => {
    moved = false;
    if (grid || e.button !== 0) return;
    start = e.clientX;
    e.target.setPointerCapture(e.pointerId);
  };
  reel.onpointermove = e => {
    if (start == null) return;
    const offset = e.clientX - start;
    if (Math.abs(offset) > 8) moved = true;
    if (moved) reel.style.transform = 'translateX(' + offset * .32 + 'px)';
  };
  reel.onpointerup = e => {
    if (start != null && Math.abs(start-e.clientX)>32) select(current + Math.sign(start-e.clientX));
    reel.onpointercancel();
  };
  reel.onpointercancel = () => { start = null; reel.style.transform = ''; };
  reel.ondragstart = () => false;
  reel.addEventListener('wheel', e => {
    if (grid || e.ctrlKey || Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return;
    e.preventDefault();
    clearTimeout(reset);
    reset = setTimeout(() => { locked = false; total = 0; }, 160);
    total += e.deltaX;
    if (!locked && Math.abs(total)>36) {
      select(current + Math.sign(total));
      locked = true;
    }
  }, {passive:false});
  films.forEach(film => film.onclick = e => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || !player.showModal) return;
    e.preventDefault();
    if (e.detail && moved) return;
    if (!grid && film !== list[current]) select(list.indexOf(film));
    else play(film);
  });
  filter(filters[0]);
  document.body.classList.add('ready');
})();
