const heroStage = document.querySelector(".hero-stage");
const heroMotion = window.matchMedia("(prefers-reduced-motion: no-preference)");
let heroFrame = null;

function updateHeroMotion() {
  heroFrame = null;
  const distance = Math.max(window.innerHeight * .8, 360);
  const progress = Math.min(1, Math.max(0, window.scrollY / distance));
  heroStage.style.setProperty("--hero-progress", progress);
}

function scheduleHeroMotion() {
  if (heroMotion.matches && heroFrame === null) {
    heroFrame = requestAnimationFrame(updateHeroMotion);
  }
}

window.addEventListener("scroll", scheduleHeroMotion, { passive: true });
window.addEventListener("resize", scheduleHeroMotion);
heroMotion.addEventListener("change", scheduleHeroMotion);
scheduleHeroMotion();

const screenshots = {
  edition: ["Your Edition", "Soriketo’s edition with topic filters and an illustrated lead story"],
  saved: ["Saved Stories", "Soriketo’s Saved Stories with articles on space, nature and travel"],
  profile: ["Your Reading Room", "Soriketo’s reader profile with the optional Tip Jar, unlocked achievements and reading library"],
  settings: ["Make It Yours", "Soriketo settings for sources, appearance, Apple Intelligence, reading reminders and backups"]
};

const screenButtons = document.querySelectorAll("[data-screen]");
const appearanceButtons = document.querySelectorAll("[data-appearance]");
const screenDisplay = document.querySelector(".screen-display");
const screenshot = document.querySelector("#tour-image");
const caption = document.querySelector("#tour-caption");
let screen = "edition";
let appearance = "light";

function showScreenshot() {
  const [title, description] = screenshots[screen];
  const version = screen === "profile" || screen === "settings" ? "?v=2" : "";
  screenshot.src = `assets/screens/${screen}-${appearance}.webp${version}`;
  screenshot.alt = `${description}, in ${appearance} mode`;
  screenDisplay.dataset.mode = appearance;
  caption.textContent = `${title} · ${appearance === "light" ? "Light" : "Dark"} mode`;

  for (const button of screenButtons) {
    button.setAttribute("aria-pressed", String(button.dataset.screen === screen));
  }
  for (const button of appearanceButtons) {
    button.setAttribute("aria-pressed", String(button.dataset.appearance === appearance));
  }
}

for (const button of screenButtons) {
  button.addEventListener("click", () => {
    screen = button.dataset.screen;
    showScreenshot();
  });
}

for (const button of appearanceButtons) {
  button.addEventListener("click", () => {
    appearance = button.dataset.appearance;
    showScreenshot();
  });
}

function openPolicyLink() {
  if (location.hash === "#privacy-policy") {
    document.querySelector("#privacy-policy details").open = true;
  }
}

openPolicyLink();
window.addEventListener("hashchange", openPolicyLink);

const sampleStories = [
  ["Space","What the night sky looks like from the far side of the Moon"],
  ["Culture","The second life of a neighbourhood bookshop"],
  ["Nature","How migrating birds find their way home each spring"]
];
let sampleStory = 0;
document.querySelectorAll(".sample button").forEach((button,index) => {
  button.addEventListener("click", () => {
    const count = sampleStories.length;
    sampleStory = (sampleStory + (index ? 1 : -1) + count) % count;
    const [topic,headline] = sampleStories[sampleStory];
    document.querySelector(".sample small").textContent = topic.toUpperCase() + " · " + (sampleStory+1) + " / " + count;
    document.querySelector(".sample p").textContent = headline;
  });
});

const demo = document.querySelector('.laptop');
const movies = demo.querySelectorAll('video');
const [prevDemo,nextDemo,toggleDemo] = demo.querySelectorAll('button');
let currentDemo = 0, visible = false, paused = !heroMotion.matches;
function syncDemo(){
  const active = movies[currentDemo];
  movies.forEach(v=>{if(v!==active || paused || !visible || document.hidden) v.pause()});
  if(visible && !document.hidden && !paused) active.play().catch(updateControl);
  updateControl();
}
function updateControl(){
  const stopped = movies[currentDemo].paused;
  toggleDemo.textContent = stopped ? '▶' : 'Ⅱ';
  toggleDemo.setAttribute('aria-label',stopped?'Play demo':'Pause demo');
}
movies.forEach(v=>['play','pause','error'].forEach(name=>v.addEventListener(name,updateControl)));
function switchDemo(){
  movies[currentDemo].hidden=true;
  currentDemo=1-currentDemo;
  const active=movies[currentDemo];
  active.hidden=false;
  active.currentTime=0;
  demo.querySelector('figcaption span').textContent=currentDemo?'Read and highlight':'Browse your Edition';
  paused=false;
  syncDemo();
}
prevDemo.onclick=nextDemo.onclick=switchDemo;
toggleDemo.onclick=()=>{paused=!movies[currentDemo].paused;syncDemo()};
demo.addEventListener('keydown',e=>{if(['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();switchDemo()}});
let startPoint;
demo.addEventListener('touchstart',e=>{startPoint=e.touches.length===1?e.touches[0]:null},{passive:true});
demo.addEventListener('touchend',e=>{
  if(!startPoint)return;
  const end=e.changedTouches[0],dx=Math.abs(end.clientX-startPoint.clientX);
  if(dx>40 && dx>Math.abs(end.clientY-startPoint.clientY)*1.4)switchDemo();
  startPoint=null;
},{passive:true});
let accumulated=0,locked=false,resetGesture;
demo.addEventListener('wheel',e=>{
  const dx=e.shiftKey&&!e.deltaX?e.deltaY:e.deltaX;
  if(!dx||e.ctrlKey||(!e.shiftKey&&Math.abs(dx)<=Math.abs(e.deltaY)))return;
  e.preventDefault();
  clearTimeout(resetGesture);
  resetGesture=setTimeout(()=>{locked=false;accumulated=0},230);
  accumulated+=dx*(e.deltaMode?40:1);
  if(!locked&&Math.abs(accumulated)>38){locked=true;switchDemo()}
},{passive:false});
new IntersectionObserver(([entry])=>{
  visible=entry.isIntersecting&&entry.intersectionRatio>=.35;
  syncDemo();
},{threshold:[0,.35]}).observe(demo.querySelector('.lid'));
document.addEventListener('visibilitychange',syncDemo);
heroMotion.addEventListener('change',()=>{paused=!heroMotion.matches;syncDemo()});
