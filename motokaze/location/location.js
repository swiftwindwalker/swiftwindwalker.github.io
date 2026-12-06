"use strict";

const actions = document.getElementById("actions");
const message = document.getElementById("message");
const coordinates = document.getElementById("coordinates");

function renderPin() {
  const fragment = new URLSearchParams(location.hash.slice(1));
  const query = new URLSearchParams(location.search);
  const values = [...fragment.getAll("ll"), ...query.getAll("ll")];
  const parts = values.length === 1 ? values[0].split(",") : [];
  const decimal = /^-?\d+(?:\.\d+)?(?:e[-+]?\d+)?$/i;
  const [latitude, longitude] = parts.map(Number);

  if (parts.length !== 2 || !parts.every(part => decimal.test(part))
      || !Number.isFinite(latitude) || !Number.isFinite(longitude)
      || Math.abs(latitude) > 90 || Math.abs(longitude) > 180) {
    actions.hidden = true;
    coordinates.textContent = "";
    message.textContent = "This link doesn’t contain a valid map pin.";
  } else {
    const pin = `${latitude},${longitude}`;
    const apple = new URL("https://maps.apple.com/");
    apple.search = new URLSearchParams({ ll: pin, q: "Shared Location" });
    const google = new URL("https://www.google.com/maps/search/");
    google.search = new URLSearchParams({ api: "1", query: pin });
    message.textContent = "Open this pin in MotoKaze or choose a map to view it.";
    coordinates.textContent = `${latitude.toFixed(6)}, ${longitude.toFixed(6)}`;
    document.getElementById("motokaze").href = `motokaze://location?${new URLSearchParams({ ll: pin })}`;
    document.getElementById("apple").href = apple.href;
    document.getElementById("google").href = google.href;
    actions.hidden = false;
  }
}

renderPin();
window.addEventListener("hashchange", renderPin);
