"use strict";
const get = (id) => document.getElementById(id);
const login = get("login"), mfa = get("mfa"), consolePanel = get("console"), form = get("settings");
let base, key, token, factor, current;
const switchLabels = {
  restrictFree: "Restrict new Free rides",
  restrictPass: "Restrict new Pro Pass rides",
  passRedemption: "Show Pro Pass redemption",
  adsEnabled: "Allow eligible ad placements",
};
const rows = [
  ["Group rides per month", "Rides", 1, 1000],
  ["Location interval (seconds)", "Seconds", 30, 240],
  ["Places per route", "Stops", 2, 15],
  ["Garage vehicles", "Vehicles", 1, 1000],
  ["Saved routes", "Routes", 1, 1000],
  ["Saved destinations", "Destinations", 1, 1000],
  ["GPX imports per month on this iPhone", "GPX", 1, 1000],
];
function label(text, control) {
  const item = document.createElement("label");
  item.textContent = text;
  item.append(control);
  return item;
}
function field(name, type) {
  const input = document.createElement("input");
  input.name = name;
  input.type = type;
  return input;
}
for (const [name, title] of Object.entries(switchLabels)) {
  const input = field(name, "checkbox");
  input.setAttribute("role", "switch");
  get("switches").append(label(title, input));
}
for (const title of ["Allowance", "Free", "Pro / Pass"]) {
  const heading = document.createElement("strong");
  heading.textContent = title;
  get("allowances").append(heading);
}
for (const [title, suffix, min, max] of rows) {
  const heading = document.createElement("span");
  heading.textContent = title;
  get("allowances").append(heading);
  for (const [prefix, tier] of [["free", "Free"], ["pro", "Pro or Pass"]]) {
    const input = field(prefix + suffix, "number");
    input.min = min;
    input.max = max;
    input.required = true;
    input.setAttribute("aria-label", tier + " " + title.toLowerCase());
    get("allowances").append(input);
  }
}
const expiry = field("rideHoursBeforeExpiry", "number");
expiry.min = 1; expiry.max = 12; expiry.required = true; expiry.className = "wide";
const expiryLabel = document.createElement("label");
expiry.id = "ride-expiry";
expiryLabel.htmlFor = expiry.id;
expiryLabel.textContent = "Live ride expiry (hours)";
get("allowances").append(expiryLabel, expiry);

async function request(path, body) {
  const headers = { apikey: key, "Content-Type": "application/json" };
  if (token) headers.Authorization = "Bearer " + token;
  const response = await fetch(base + path, {
    method: body === undefined ? "GET" : "POST", headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const result = await response.json().catch(() => null);
  if (!response.ok) throw new Error(result?.message || result?.msg || "Request failed. Sign in again if your session expired.");
  return result;
}
const endpoint = "/rest/v1/rpc/sb_v1_membership_admin";
function show(target) {
  for (const panel of [login, mfa, consolePanel]) panel.hidden = panel !== target;
}
async function run(action) {
  get("notice").textContent = "";
  const buttons = Array.from(document.querySelectorAll("button"));
  buttons.forEach((button) => { button.disabled = true; });
  try { await action(); }
  catch (error) { get("notice").textContent = error.message || "Something went wrong."; }
  finally { buttons.forEach((button) => { button.disabled = false; }); }
}
function clearSession() {
  token = undefined;
  factor = undefined;
  current = undefined;
  get("setup-key").value = "";
  get("enrollment").hidden = true;
  show(login);
}
function populate(settings) {
  for (const [name, value] of Object.entries(settings)) {
    const input = form.elements.namedItem(name);
    if (!input) continue;
    if (input.type === "checkbox") input.checked = value;
    else input.value = value;
  }
}
function render(snapshot) {
  current = snapshot;
  populate(snapshot.settings);
  const reset = snapshot.billingReset && new Date(snapshot.billingReset);
  form.elements.billingReset.value = reset ?
    new Date(reset.getTime() - reset.getTimezoneOffset() * 60_000).toISOString().slice(0, 16) : "";
  const active = reset && reset > new Date() && (snapshot.settings.restrictFree || snapshot.settings.restrictPass);
  get("restriction").textContent = active ? "Published restrictions clear automatically on " + reset.toLocaleString() + "." :
    "No temporary billing-cycle restrictions are active.";
  if (!active) {
    form.elements.restrictFree.checked = false;
    form.elements.restrictPass.checked = false;
  }
  get("version").textContent = "Policy " + snapshot.version + " · Updated " + new Date(snapshot.updated).toLocaleString();
  const formatter = new Intl.NumberFormat();
  const stats = [["Paid Pro", snapshot.paid], ["Pro Passes", snapshot.passes],
    ["Live Rides", snapshot.activeRides], ["Participations This Month", snapshot.participations],
    ["Database Size", (snapshot.databaseBytes / 1_000_000).toFixed(1) + " MB"]];
  get("stats").replaceChildren(...stats.map(([title, amount]) => {
    const card = document.createElement("div"), value = document.createElement("strong"), detail = document.createElement("span");
    card.className = "card";
    value.textContent = typeof amount === "number" ? formatter.format(amount) : amount;
    detail.textContent = title;
    card.append(value, detail);
    return card;
  }));
  show(consolePanel);
}

login.addEventListener("submit", (event) => {
  event.preventDefault();
  run(async () => {
    const data = new FormData(login);
    const url = new URL(data.get("url"));
    if (url.protocol !== "https:" || !/^[a-z0-9]+\.supabase\.co$/.test(url.hostname) ||
        url.origin !== url.href.replace(/\/$/, "")) throw new Error("Enter the HTTPS Supabase project URL.");
    base = url.origin;
    key = String(data.get("key")).trim();
    const jwtRole = key.split(".").length === 3 ? (() => {
      try { return JSON.parse(atob(key.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))).role; }
      catch { return null; }
    })() : null;
    if (!key.startsWith("sb_publishable_") && jwtRole !== "anon") throw new Error("Enter the public publishable or anon key.");
    token = undefined;
    login.elements.password.value = "";
    const session = await request("/auth/v1/token?grant_type=password", {
      email: data.get("email"), password: data.get("password"),
    });
    token = session.access_token;
    if (!await request(endpoint + "_bootstrap", {})) {
      clearSession();
      throw new Error("This account is not approved for MotoKaze administration.");
    }
    const factors = session.user?.factors ?? [];
    factor = factors.find((entry) => entry.factor_type === "totp" && entry.status === "verified");
    if (!factor) {
      const pending = factors.find((entry) => entry.factor_type === "totp" && entry.status === "unverified");
      if (pending) {
        const response = await fetch(base + "/auth/v1/factors/" + encodeURIComponent(pending.id), {
          method:"DELETE",headers:{apikey:key,Authorization:"Bearer " + token},
        });
        if (!response.ok) throw new Error("The previous authenticator setup could not be cleared.");
      }
      factor = await request("/auth/v1/factors", { factor_type:"totp",friendly_name:"MotoKaze Admin" });
      if (!factor.totp?.secret) throw new Error("Authenticator enrollment failed.");
      get("setup-key").value = factor.totp.secret;
      get("enrollment").hidden = false;
    }
    show(mfa);
    mfa.elements.code.focus();
  });
});
mfa.addEventListener("submit", (event) => {
  event.preventDefault();
  run(async () => {
    if (!factor) return clearSession();
    const path = "/auth/v1/factors/" + encodeURIComponent(factor.id);
    const challenge = await request(path + "/challenge", {});
    const session = await request(path + "/verify", { challenge_id: challenge.id, code: mfa.elements.code.value });
    mfa.reset();
    get("setup-key").value = "";
    get("enrollment").hidden = true;
    token = session.access_token;
    render(await request(endpoint, {}));
  });
});
get("back").onclick = clearSession;
get("logout").onclick = () => run(async () => {
  try { await request("/auth/v1/logout?scope=local", {}); } finally { clearSession(); }
});
get("reload").onclick = () => run(async () => render(await request(endpoint, {})));
get("reset").onclick = () => {
  if (!current) return;
  populate(current.defaults);
  form.elements.billingReset.value = "";
  get("notice").textContent = "Defaults are loaded. Publish Changes to apply them.";
};
form.addEventListener("submit", (event) => {
  event.preventDefault();
  run(async () => {
    if (!current) return;
    const data = {};
    for (const name of Object.keys(current.defaults)) {
      const input = form.elements.namedItem(name);
      data[name] = input.type === "checkbox" ? input.checked : input.valueAsNumber;
    }
    const reset = form.elements.billingReset.value;
    render(await request(endpoint + "_save", {
      p_version: current.version, p_settings: data, p_billing_reset: reset ? new Date(reset).toISOString() : null,
    }));
    get("notice").textContent = "Policy published.";
  });
});
