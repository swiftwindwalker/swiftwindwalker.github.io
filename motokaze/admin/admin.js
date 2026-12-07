"use strict";
const get = (id) => document.getElementById(id);
const login = get("login"), mfa = get("mfa"), consolePanel = get("console"), form = get("settings");
let base, key, token, refreshToken, expiryAt, factor, current, report;
const sessionKey = "motokaze.admin.session";
function saveSession(session) {
  token = session.access_token;
  refreshToken = session.refresh_token;
  expiryAt = Date.now() + (session.expires_in ?? 3600) * 1000;
  sessionStorage.setItem(sessionKey, JSON.stringify({ base, key, token, refreshToken, expiryAt }));
}
async function renewIfNeeded() {
  if (!refreshToken || Date.now() < expiryAt - 45_000) return;
  const response = await fetch(base + "/auth/v1/token?grant_type=refresh_token", {
    method:"POST", headers:{apikey:key,"Content-Type":"application/json"}, body:JSON.stringify({refresh_token:refreshToken}),
  });
  if (response.status === 400 || response.status === 401 || response.status === 403) {
    clearSession();
    throw new Error("Session expired. Sign in again.");
  }
  if (!response.ok) throw new Error("Could not renew your session. Try refreshing again.");
  saveSession(await response.json());
}
const switchLabels = {
  restrictAll: "Pause new group rides for everyone",
  restrictFree: "Restrict new Free rides",
  restrictPass: "Restrict new Pro Pass rides",
  passRedemption: "Show Pro Pass redemption",
  adsEnabled: "Allow eligible ad placements",
};
const rows = [
  ["Group rides per cycle", "Rides", 1, 1000],
  ["Location interval (seconds)", "Seconds", 30, 240],
  ["Places per route", "Stops", 2, 15],
  ["Garage vehicles", "Vehicles", 1, 1000],
  ["Saved routes", "Routes", 1, 1000],
  ["Saved destinations", "Destinations", 1, 1000],
  ["GPX imports per cycle on this iPhone", "GPX", 1, 1000],
];
function field(name, type) {
  const input = document.createElement("input");
  input.name = name;
  input.type = type;
  return input;
}
for (const [name, title] of Object.entries(switchLabels)) {
  const input = field(name, "checkbox");
  input.setAttribute("role", "switch");
  input.setAttribute("aria-label",title);
  const row = document.createElement("div"), caption = document.createElement("span");
  row.className = "switch-row";
  caption.textContent = title;
  row.append(caption,input);
  get("switches").append(row);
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
  await renewIfNeeded();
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
  sessionStorage.removeItem(sessionKey);
  token = undefined;
  refreshToken = undefined;
  expiryAt = undefined;
  report = undefined;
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
  const active = reset && reset > new Date() && (snapshot.settings.restrictAll || snapshot.settings.restrictFree || snapshot.settings.restrictPass);
  get("restriction").textContent = active ? "Published restrictions clear automatically on " + reset.toLocaleString() + "." :
    "No temporary billing-cycle restrictions are active.";
  if (!active) {
    form.elements.restrictAll.checked = false;
    form.elements.restrictFree.checked = false;
    form.elements.restrictPass.checked = false;
  }
  get("version").textContent = "Policy " + snapshot.version + " · Updated " + new Date(snapshot.updated).toLocaleString();
  get("draft").textContent = "";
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
    saveSession(session);
    await refreshStatistics();
  });
});
get("back").onclick = clearSession;
get("logout").onclick = () => run(async () => {
  try { await request("/auth/v1/logout?scope=local", {}); } finally { clearSession(); }
});
get("reload-policy").onclick = () => run(async () => {
  if (!confirm("Replace any unsaved policy edits with the published settings?")) return;
  render(await request(endpoint, {}));
});
get("reload").onclick = () => run(refreshStatistics);
get("month").onchange = () => run(refreshStatistics);
form.addEventListener("input", () => {
  get("draft").textContent = "Unpublished changes. Select Publish Changes to apply them.";
});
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

const tierName = {free:"Free",pro:"Pro",pass:"Pro Pass"};
const number = new Intl.NumberFormat();
const gauges = [
  ["Database size","MB",500],["File storage","GB",1],["Egress","GB",5],["Cached egress","GB",5],
  ["Auth monthly active users","users",50000],["Edge invocations","calls",500000],
  ["Realtime messages","messages",2000000],["Realtime peak connections","connections",200],
  ["Log ingestion","GB",1],["Log query","GB",100],
];
const formatter = new Intl.DateTimeFormat(undefined, {month:"short",day:"numeric",timeZone:"UTC"});
const published = new Intl.DateTimeFormat(undefined,{dateStyle:"medium",timeStyle:"short"});
function inputKey(label) { return "motokaze.ops:" + base + ":" + (label === "pass-created" ? report?.month : currentMonth) + ":" + label; }
function entered(label) {
  const v = sessionStorage.getItem(inputKey(label));
  return v === null || v === "" ? null : Number(v);
}
function writeInput(label, value) {
  if (value === "") sessionStorage.removeItem(inputKey(label));
  else sessionStorage.setItem(inputKey(label),value);
}
function renderTable(id, labels, rows) {
  const table = get(id);
  const head = table.createTHead();
  head.replaceChildren();
  const row = head.insertRow();
  labels.forEach(label => {
    const th = document.createElement("th"); th.scope = "col"; th.textContent = label; row.append(th);
  });
  table.tBodies[0]?.remove();
  const body = table.createTBody();
  rows.forEach(values => {
    const row = body.insertRow();
    values.forEach(value => {
      const cell = row.insertCell();
      if (value instanceof HTMLElement) cell.append(value);
      else cell.textContent = value ?? "—";
    });
  });
}
function status(used, limit, element) {
  const ratio = used === null ? null : used / limit * 100;
  element.className = "chip " + (ratio === null ? "" : ratio > 80 ? "red" : ratio >= 60 ? "amber" : "green");
  element.textContent = ratio === null ? "Enter usage" : (ratio > 80 ? "Red" : ratio >= 60 ? "Amber" : "Green") + " · " + ratio.toFixed(1) + "%";
}
function renderCapacity() {
  renderTable("capacity",["Metric","Usage","Free limit","Status"],gauges.map(([label, unit, limit], i) => {
    const chip = document.createElement("span");
    const used = i === 0 ? report.databaseBytes / 1e6 : entered(label);
    let value = used === null ? "—" : used.toFixed(2);
    if (i !== 0) {
      const control = document.createElement("input");
      control.type = "number"; control.min = "0"; control.step = "any";
      control.setAttribute("aria-label",label + " in " + unit);
      control.value = used ?? "";
      control.addEventListener("change",() => {
        if (!control.validity.valid) return;
        writeInput(label,control.value);
        status(entered(label),limit,chip);
      });
      value = control;
    }
    status(used,limit,chip);
    return [label,value,number.format(limit)+" "+unit,chip];
  }));
}
function drawChart() {
  if (!report) return;
  const canvas = get("chart");
  const ctx = canvas.getContext("2d");
  const bounds = canvas.getBoundingClientRect(), dpi = window.devicePixelRatio || 1;
  canvas.width = bounds.width * dpi; canvas.height = bounds.height * dpi;
  ctx.scale(dpi,dpi);
  const width = bounds.width, height = bounds.height;
  const items = [report.opening,...(report.daily ?? [])];
  const peak = Math.max(1, ...items.flatMap(d => [d.free,d.pro,d.pass]));
  const left=48, right=width-26, bottom=height-36, top=22;
  for (let n=0;n<=4;n++) {
    const y=bottom-(bottom-top)*n/4;
    ctx.strokeStyle="#334137"; ctx.beginPath(); ctx.moveTo(left,y); ctx.lineTo(right,y); ctx.stroke();
    ctx.fillStyle="#b8c8b9"; ctx.font="11px system-ui";
    ctx.fillText(number.format(Math.round(peak*n/4)),4,y+3);
  }
  const keys = [["free","#b9c9bf"],["pro","#a8ff65"],["pass","#79cfff"]];
  keys.forEach(([key,color]) => {
    ctx.strokeStyle=color; ctx.lineWidth=2; ctx.beginPath();
    items.forEach((point,i) => {
      const x=left+(right-left)*i/Math.max(1,items.length-1);
      const y=bottom-(bottom-top)*point[key]/peak;
      if (i===0) ctx.moveTo(x,y); else ctx.lineTo(x,y);
    });
    ctx.stroke();
  });
  ctx.textAlign="left"; ctx.fillText("Opening",left,height-12);
  const last = report.daily?.at(-1);
  if(last) { ctx.textAlign="right"; ctx.fillText(formatter.format(new Date(last.day+"T00:00:00Z")),right,height-12); }
}
const utc = new Date();
const currentMonth = new Date(Date.UTC(utc.getUTCFullYear(),utc.getUTCMonth(),1)).toISOString().slice(0,7);
for (let previous=0; previous<=3; previous++) {
  const start = new Date(Date.UTC(utc.getUTCFullYear(),utc.getUTCMonth()-previous,1));
  const option = document.createElement("option");
  option.value = start.toISOString().slice(0,7);
  option.textContent = start.toLocaleDateString(undefined,{month:"long",year:"numeric",timeZone:"UTC"}) +
    (previous === 0 ? " · current month" : "");
  get("month").append(option);
}
async function refreshStatistics() {
  get("stats-time").textContent = "Loading dashboard…";
  try {
    report = await request("/rest/v1/rpc/sb_v2_membership_statistics", {p_month:get("month").value + "-01"});
  } catch (error) {
    get("stats-time").textContent = "Could not load statistics. If the function is missing, apply migrations 040 and 041 in the linked Supabase project, then refresh.";
    throw error;
  }
  const totals = (field) => report.tiers.reduce((sum,row)=>sum+row[field],0);
  get("stats-time").textContent = "Updated " + published.format(new Date(report.asOf)) +
    " · Live uses 150-second signed-in activity and 5-minute active group positions. Guests and background-only solo riders are unavailable.";
  const metrics = [
    ["Registered Accounts",totals("registered")],["Online Now",totals("online")],["Solo Now",totals("solo")],
    ["Group Riders Now",totals("group")],["Expired Groups Pending Cleanup",report.staleGroupRides],
    ["Group Rides Created",totals("created")],["Verified Pass Redemptions",report.passRedeemed],
  ];
  get("stats").replaceChildren(...metrics.map(([label,value]) => {
    const card=document.createElement("div"), num=document.createElement("strong"), text=document.createElement("span");
    card.className="card"; num.textContent=number.format(value); text.textContent=label; card.append(num,text); return card;
  }));
  renderTable("tiers",["Tier","Registered","Online","Solo","Group","Created","Avg. riders / group"],
    report.tiers.map(r=>[tierName[r.tier],r.registered,r.online,r.solo,r.group,r.created,r.average]));
  const totalsByEnvironment = report.redemptionCounts;
  get("pass-breakdown").textContent = totalsByEnvironment
    ? "Sandbox " + number.format(totalsByEnvironment.sandbox) +
      " · Production " + number.format(totalsByEnvironment.production) +
      " · Unlabelled " + number.format(totalsByEnvironment.unknown) : "";
  renderTable("redemptions",["Redeemed","Apple environment","Offer reference","Verified via"],
    (report.redemptions ?? []).map(r=>[published.format(new Date(r.redeemed)),
      r.environment ?? "Unknown (earlier build)",r.offer_reference,
      ({app:"App sync",notification:"Apple notification"})[r.verified_via] ?? "Unknown"]));
  get("pass-created").value=entered("pass-created") ?? "";
  renderCapacity();
  drawChart();
}
get("pass-created").addEventListener("change", (event) => {
  if (event.target.validity.valid) writeInput("pass-created",event.target.value);
});
window.addEventListener("resize",drawChart);
get("csv").onclick=() => {
  if (!report) return;
  const lines=[
    ["Generated UTC",report.asOf],["Month UTC",report.month],["Expired group rides",report.staleGroupRides],
    ["Verified pass redemptions",report.passRedeemed],["Production codes created (manual)",entered("pass-created")],
    [],["Tier","Registered","Online","Solo","Group","Created","Avg riders / group"],
    ...report.tiers.map(r=>[tierName[r.tier],r.registered,r.online,r.solo,r.group,r.created,r.average]),
    ...Object.entries(report.redemptionCounts ?? {}).map(([environment,count])=>["Verified passes ("+environment+")",count]),
    [],["Pass redeemed","Apple environment","Offer reference","Verified via"],
    ...(report.redemptions ?? []).map(r=>[r.redeemed,r.environment,r.offer_reference,r.verified_via]),
    [],["UTC day","Free","Pro","Pro Pass"],["Opening",report.opening.free,report.opening.pro,report.opening.pass],
    ...(report.daily ?? []).map(r=>[r.day,r.free,r.pro,r.pass]),
    [],["Capacity metric","Usage","Limit","Unit","Source"],
    ...gauges.map(([label,unit,max],i)=>[label,i===0?report.databaseBytes/1e6:entered(label),max,unit,i===0?"Database":"Manual"]),
  ];
  const csv=lines.map(line=>line.map(value=>{
    const raw=String(value??"");
    const safe=typeof value==="string" && /^[=+@\-\t\r]/.test(raw) ? "'" + raw : raw;
    return '"' + safe.replaceAll('"','""') + '"';
  }).join(",")).join("\r\n");
  const url=URL.createObjectURL(new Blob([csv],{type:"text/csv;charset=utf-8"}));
  const download=document.createElement("a"); download.href=url; download.download="motokaze-operations.csv"; download.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
};
(async () => {
  try {
    const saved=JSON.parse(sessionStorage.getItem(sessionKey));
    if (!saved) return;
    if (!/^https:\/\/[a-z0-9]+\.supabase\.co$/.test(saved.base)) return clearSession();
    ({base,key,token,refreshToken,expiryAt}=saved);
    render(await request(endpoint,{}));
    await run(refreshStatistics);
  } catch (error) {
    get("notice").textContent=error.message;
  }
})();
