"use strict";

const openRoute = document.getElementById("motokaze");
const message = document.getElementById("message");

function renderRoute() {
  const fragment = location.hash.slice(1);
  if (location.search || !/^v1\.[A-Za-z0-9_-]{1,24000}$/.test(fragment)) {
    openRoute.hidden = true;
    openRoute.removeAttribute("href");
    message.textContent = "This route link is incomplete or uses an unsupported format.";
    return;
  }
  openRoute.href = `motokaze://route#${fragment}`;
  openRoute.hidden = false;
  message.textContent = "Open this route in MotoKaze to preview it, save it to My Routes, or start navigation.";
}

renderRoute();
window.addEventListener("hashchange", renderRoute);
