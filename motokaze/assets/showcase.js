"use strict";

const gallery = document.getElementById("screens");
const controls = document.getElementById("screen-controls");
const shots = Array.from(gallery.querySelectorAll("[data-group]"));
const filters = Array.from(controls.querySelectorAll("[data-filter]"));
const previous = controls.querySelector('[data-gallery-move="-1"]');
const next = controls.querySelector('[data-gallery-move="1"]');
const status = document.getElementById("screen-status");
const progress = document.querySelector(".reading-progress");
const heroStage = document.querySelector(".opener");
const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)");

if ("IntersectionObserver" in window && !reduceMotion.matches) {
  const observer = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      entry.target.classList.add("motion-enter");
      observer.unobserve(entry.target);
    }
  }, { threshold: 0.12 });
  for (const chapter of document.querySelectorAll(".chapter-heading, .availability-inner, .faq-heading")) {
    observer.observe(chapter);
  }
}

const labels = {
  explore: "Start in Explore to plan a route, start a solo ride or meet up with your crew.",
  planner: "Add an origin and destination, then compare directions and save the route.",
  routes: "Reopen a saved route or expand the map to search for a place.",
  live: "See turns and route progress. While stopped, open destination search to change your route.",
  session: "Minimize to Explore for speed, elapsed time and recording controls.",
  record: "Start your own recording from the group ride details.",
  create: "Set a departure, choose a vehicle and decide whether to include a route.",
  join: "Open an invitation or paste the join code, then request to join.",
  details: "Review stops and the route before heading out.",
  organize: "Manage the ride and invite riders from the organizer controls.",
  rides: "Find active and completed rides in one place.",
  garage: "Add vehicles and see milestones in Profile.",
  analytics: "Open a vehicle’s statistics to see distance trends and the ride calendar.",
  "ride-card": "Preview a route card before sharing it with your crew."
};

const stepList = document.getElementById("walkthrough-steps");
let chapter = "plan";
let index = 0;

function showStep() {
  const steps = shots.filter(shot => shot.dataset.group === chapter);
  const current = steps[index];
  const title = current.querySelector("figcaption").textContent;
  const image = current.querySelector("img, video");
  const key = image.hasAttribute("data-navigation") ? "live" : image.getAttribute("src").split("/").pop().replace(".webp", "");
  shots.forEach(shot => { shot.hidden = shot !== current; });
  if (image.tagName === "IMG") image.loading = "eager";
  for (const button of filters) button.setAttribute("aria-pressed", String(button.dataset.filter === chapter));
  document.getElementById("walkthrough-title").textContent = title;
  document.getElementById("walkthrough-note").textContent = labels[key];
  document.getElementById("walkthrough-count").textContent = `Step ${index + 1} of ${steps.length}`;
  status.textContent = `${title}, step ${index + 1} of ${steps.length}`;
  previous.disabled = index === 0;
  next.disabled = index === steps.length - 1;
  for (const [position, button] of Array.from(stepList.children).entries()) {
    button.setAttribute("aria-current", position === index ? "step" : "false");
  }
  if (!reduceMotion.matches && typeof image.animate === "function") {
    image.getAnimations().forEach(animation => animation.cancel());
    image.animate([{opacity: .55}, {opacity: 1}], {duration: 240});
  }
}

function openChapter(group) {
  chapter = group;
  index = 0;
  const steps = shots.filter(shot => shot.dataset.group === chapter);
  stepList.replaceChildren(...steps.map((shot, position) => {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = shot.querySelector("figcaption").textContent;
    button.addEventListener("click", () => { index = position; showStep(); });
    return button;
  }));
  showStep();
}

for (const button of filters) button.addEventListener("click", () => openChapter(button.dataset.filter));
previous.addEventListener("click", () => { index -= 1; showStep(); });
next.addEventListener("click", () => { index += 1; showStep(); });
gallery.closest(".feature-chapter").classList.add("walkthrough");
openChapter(chapter);

let frame = 0;
function scheduleProgress() {
  if (frame) return;
  frame = requestAnimationFrame(() => {
    const root = document.documentElement;
    progress.value = scrollY / Math.max(1, root.scrollHeight - innerHeight);
    const distance = reduceMotion.matches ? 0 : Math.min(scrollY, heroStage.offsetHeight);
    heroStage.style.setProperty("--stage-rise", `${distance * -0.085}px`);
    heroStage.style.setProperty("--light-shift", `${distance * 0.07}px`);
    frame = 0;
  });
}
window.addEventListener("scroll", scheduleProgress, { passive: true });
window.addEventListener("resize", scheduleProgress);
reduceMotion.addEventListener("change", scheduleProgress);
controls.hidden = false;
scheduleProgress();
