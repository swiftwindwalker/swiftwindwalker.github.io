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
