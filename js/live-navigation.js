// Both showcases use the same silent, inline recording.
const movie = document.querySelector('video[data-navigation]');
movie.muted = true;
let visible = false;
const pauseMotion = document.querySelector('.motion');
function sync() {
  const enabled = visible && !document.hidden && pauseMotion?.dataset.paused !== 'true';
  if (!enabled) {
    movie.pause();
    return;
  }
  movie.play().catch(error => {
    if (error.name !== 'AbortError') movie.controls = true;
  });
}
new IntersectionObserver(([entry]) => {
  visible = entry.isIntersecting;
  sync();
}).observe(movie);
document.addEventListener('visibilitychange', sync);
if (pauseMotion) {
  new MutationObserver(sync).observe(pauseMotion, {attributes:true, attributeFilter:['data-paused']});
}
