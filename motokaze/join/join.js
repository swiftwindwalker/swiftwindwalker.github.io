"use strict";

const openApp = document.getElementById("open");
const field = document.getElementById("code");
const copy = document.getElementById("copy");
const label = document.getElementById("label");
const invalid = document.getElementById("invalid");
const status = document.getElementById("status");

function loadInvite() {
  const code = window.location.hash.slice(1);
  // The accessibility skip link can be used after an invite is loaded.
  if (code === "main") return;
  const valid = /^[A-Za-z0-9_-]{16,64}$/.test(code);
  openApp.hidden = field.hidden = copy.hidden = label.hidden = !valid;
  invalid.hidden = valid;
  status.hidden = true;
  field.value = valid ? code : "";
  if (valid) {
    openApp.href = "motokaze://join#" + code;
  } else {
    openApp.removeAttribute("href");
  }
}

copy.addEventListener("click", async () => {
  if (field.hidden) return;
  status.hidden = false;
  try {
    await navigator.clipboard.writeText(field.value);
    status.textContent = "Copied. Paste the code in MotoKaze → Join a Ride.";
  } catch {
    field.focus();
    field.select();
    status.textContent = "Select and copy the join code above.";
  }
});
window.addEventListener("hashchange", loadInvite);
loadInvite();
