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

function updateGalleryButtons() {
  previous.disabled = gallery.scrollLeft <= 2;
  next.disabled = gallery.scrollLeft + gallery.clientWidth >= gallery.scrollWidth - 2;
}

for (const filter of filters) {
  filter.addEventListener("click", () => {
    const group = filter.dataset.filter;
    for (const button of filters) button.setAttribute("aria-pressed", String(button === filter));
    for (const shot of shots) shot.hidden = group !== "all" && shot.dataset.group !== group;
    gallery.scrollLeft = 0;
    if (!reduceMotion.matches) {
      gallery.classList.remove("gallery-entry");
      requestAnimationFrame(() => requestAnimationFrame(() => gallery.classList.add("gallery-entry")));
    }
    const count = shots.filter((shot) => !shot.hidden).length;
    status.textContent = `${count} screenshots shown`;
    updateGalleryButtons();
  });
}

for (const button of [previous, next]) {
  button.addEventListener("click", () => {
    gallery.scrollBy({
      left: Number(button.dataset.galleryMove) * gallery.clientWidth * 0.8,
      behavior: reduceMotion.matches ? "instant" : "smooth",
    });
  });
}
gallery.addEventListener("scroll", updateGalleryButtons, { passive: true });
new ResizeObserver(updateGalleryButtons).observe(gallery);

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
updateGalleryButtons();
scheduleProgress();
