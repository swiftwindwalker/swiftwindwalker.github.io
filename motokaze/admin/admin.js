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
  proSales: "Pro Sales",
  passRedemption: "Apple Offer Redemption",
  adsEnabled: "Allow eligible ad placements",
};
const switchHelp = {
  restrictAll:"Temporarily pause entry to new group rides.",
  restrictFree:"Apply the temporary group ride restriction to Free riders.",
  restrictPass:"Apply the temporary group ride restriction to verified Apple promotional access.",
  proSales:"Allow new Pro purchases from inside MotoKaze.",
  passRedemption:"Show Apple’s offer redemption button in the app.",
  adsEnabled:"Show eligible ads in MotoKaze for Free and guest riders.",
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
  const help = document.createElement("small");
  help.textContent = switchHelp[name];
  caption.append(help);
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
  if (!response.ok) {
    const error = new Error(result?.message || result?.msg || "Request failed. Sign in again if your session expired.");
    error.status = response.status;
    throw error;
  }
  return result;
}
const endpoint = "/rest/v1/rpc/sb_v1_membership_admin";
function show(target) {
  for (const panel of [get("boot-panel"), login, mfa, consolePanel]) panel.hidden = panel !== target;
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
  if (get("deleted-detail").open) get("deleted-detail").close();
  get("deleted-list").replaceChildren();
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
  populate({proSales:true,...snapshot.settings});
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
        url.origin !== url.href.replace(/\/$/, "")) throw new Error("Enter the HTTPS service project URL.");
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
  populate({proSales:true,...current.defaults});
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
    const highImpact = ["proSales","passRedemption","restrictAll","restrictFree","restrictPass"];
    if (highImpact.some(name => name in data && data[name] !== current.settings[name]) &&
        !confirm("Publish these changes to purchases, offer visibility or group rides?")) return;
    const save = get("save");
    save.disabled = true;
    save.textContent = "Publishing…";
    try {
      render(await request(endpoint + "_save", {
        p_version: current.version, p_settings: data, p_billing_reset: reset ? new Date(reset).toISOString() : null,
      }));
      get("draft").textContent = "Policy published.";
    } catch (error) {
      get("draft").textContent = error.message || "Policy could not be published.";
    } finally {
      save.disabled = false;
      save.textContent = "Publish Changes";
    }
  });
});

const tierName = {free:"Free",pro:"Paid Pro",pass:"Apple Offer"};
const number = new Intl.NumberFormat();
const formatter = new Intl.DateTimeFormat(undefined, {month:"short",day:"numeric",timeZone:"UTC"});
const published = new Intl.DateTimeFormat(undefined,{dateStyle:"medium",timeStyle:"short"});
let topRiders = [];
const ops = "/rest/v1/rpc/sb_v1_admin_";
const campaign = get("campaign");
get("compose-message").onclick = () => {
  campaign.hidden = false;
  campaign.elements.title.focus();
  updateCampaignPreview();
};
document.querySelectorAll(".operations-nav a").forEach(link => {
  link.addEventListener("click", () => {
    const section = document.getElementById(link.hash.slice(1));
    if (section?.tagName === "DETAILS") section.open = true;
    document.querySelectorAll(".operations-nav a").forEach(item => item.removeAttribute("aria-current"));
    link.setAttribute("aria-current", "location");
  });
});
let campaignDraft;
function campaignPayload() {
  const data = new FormData(campaign);
  const schedule = data.get("sendAt");
  return {
    p_category: data.get("category"), p_audience: data.get("audience"),
    p_usernames: [...new Set(data.get("usernames").toLowerCase().split(/[\s,]+/).map(value => value.replace(/^@/, "")).filter(Boolean))],
    p_title: data.get("title").trim(), p_body: data.get("body").trim(),
    p_send_at: schedule ? new Date(schedule).toISOString() : null,
  };
}
function updateCampaignPreview() {
  const data = new FormData(campaign);
  get("campaign-usernames").hidden = data.get("audience") !== "specific";
  get("preview-title").textContent = data.get("title").trim() || "Your notification title";
  get("preview-body").textContent = data.get("body").trim() || "Your message will appear here.";
  get("message-length").textContent = `${data.get("body").length} / 240`;
}
campaign.addEventListener("input", () => {
  campaignDraft = undefined;
  get("campaign-status").textContent = "";
  updateCampaignPreview();
});
campaign.addEventListener("submit", event => {
  event.preventDefault();
  const send = event.submitter?.value === "send";
  run(async () => {
    const payload = campaignPayload();
    const status = get("campaign-status");
    if (!send) {
      const preview = await request(ops + "campaign", payload);
      status.textContent = `${preview.riders} matching riders · ${preview.devices} eligible devices.`;
      return;
    }
    const action = payload.p_send_at ? "Schedule" : "Send";
    const audience = campaign.elements.audience.selectedOptions[0].textContent.trim();
    const essential = ["maintenance", "service"].includes(payload.p_category);
    const consentNotice = essential
      ? " This essential category can reach riders who opted out of promotions. Confirm this message contains no promotional content."
      : " Riders who opted out are excluded.";
    if (!confirm(`${action} “${payload.p_title}” to ${audience.toLowerCase()}?${consentNotice}`)) return;
    campaignDraft ??= crypto.randomUUID();
    const sent = await request(ops + "campaign", {...payload, p_id:campaignDraft});
    status.textContent = `Queued for ${sent.riders} riders across ${sent.devices} devices.`;
    campaign.reset();
    campaignDraft = undefined;
    updateCampaignPreview();
  });
});
get("campaign-refresh").onclick = () => run(async () => {
  const rows = await request(ops + "campaign_history", {});
  const list = get("campaign-history");
  list.replaceChildren();
  for (const row of rows) {
    const item = document.createElement("li");
    item.textContent = `${row.title} · ${new Date(row.send_at).toLocaleString()} · APNs accepted ${row.accepted} · Pending ${row.pending} · Failed ${row.failed}`;
    list.append(item);
  }
  if (!rows.length) list.textContent = "No notifications have been queued.";
});
let deletedOffset = 0;
async function loadDeleted() {
  const result = await request(ops + "deleted_accounts", {p_offset:deletedOffset});
  get("deleted-count").textContent = `${result.total} recorded deletions in the past year.`;
  const rows = get("deleted-list");
  if (deletedOffset === 0) rows.replaceChildren();
  for (const row of result.rows) {
    const item = document.createElement("li");
    item.textContent = [new Date(row.deleted_at).toLocaleString(), row.username ? "@" + row.username : "",
      row.email || (row.username ? "" : "Identifiers unavailable")].filter(Boolean).join(" · ");
    rows.append(item);
  }
  deletedOffset += result.rows.length;
  get("deleted-next").hidden = deletedOffset >= result.total || result.rows.length < 50;
}
get("deleted-open").onclick = () => run(async () => {
  deletedOffset = 0;
  await loadDeleted();
  get("deleted-detail").showModal();
});
get("deleted-next").onclick = () => run(loadDeleted);
get("deleted-detail").addEventListener("close", () => get("deleted-list").replaceChildren());

let selectedMetric, selectedOffset;
const usageEndpoint = "/rest/v1/rpc/sb_v1_usage_riders";
function usageRequest(metric, offset = 0) {
  return request(usageEndpoint, {p_metric:metric,p_month:get("month").value+"-01",p_offset:offset});
}
function showRiders(metric, label) {
  selectedMetric = metric;
  selectedOffset = 0;
  get("rider-title").textContent = label;
  get("rider-detail").showModal();
  return renderRiders();
}
async function renderRiders() {
  const dialog = get("rider-detail");
  const metric = selectedMetric, offset = selectedOffset;
  get("rider-status").textContent = "Loading usernames…";
  get("rider-next").hidden = true;
  get("rider-rows").hidden = true;
  try {
    const result = await usageRequest(metric,offset);
    if (!dialog.open || selectedMetric !== metric) return;
    renderTable("rider-rows",["Username","Count"],result.rows.map(r=>[r.username ? "@"+r.username : "No username",r.events]));
    get("rider-rows").hidden = result.rows.length===0;
    get("rider-status").textContent = result.total===0 ? "No matching riders." :
      (offset+1)+"–"+(offset+result.rows.length)+" of "+result.total;
    get("rider-next").hidden = offset+result.rows.length>=result.total;
  } catch (error) {
    get("rider-status").textContent = error.message;
  }
}
get("rider-next").onclick = () => { selectedOffset+=50; renderRiders(); };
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
let activity = [];
const activityKeys = [["online","#a8ff65"],["group","#79cfff"],["created","#f8bf77"],["solo","#eea0d7"]];
function drawSeries(canvas, items, keys, opening = false) {
  const bounds = canvas.getBoundingClientRect(), dpi = window.devicePixelRatio || 1;
  const width = bounds.width, height = bounds.height;
  if (width < 100 || height < 80) return;
  canvas.width = width * dpi; canvas.height = height * dpi;
  const ctx = canvas.getContext("2d");
  ctx.scale(dpi,dpi);
  const peak = Math.max(4, ...items.flatMap(point => keys.map(([key])=>point[key] ?? 0)));
  const max = Math.ceil(peak/4)*4;
  const left=48, right=width-26, bottom=height-36, top=22;
  const x = (i) => left+(right-left)*i/Math.max(1,items.length-1);
  for (let n=0;n<=4;n++) {
    const y=bottom-(bottom-top)*n/4;
    ctx.strokeStyle="#334137"; ctx.beginPath(); ctx.moveTo(left,y); ctx.lineTo(right,y); ctx.stroke();
    ctx.fillStyle="#b8c8b9"; ctx.font="11px system-ui";
    ctx.fillText(number.format(max*n/4),4,y+3);
  }
  keys.forEach(([key,color]) => {
    ctx.strokeStyle=color; ctx.lineWidth=2.5; ctx.lineJoin="round"; ctx.beginPath();
    let connected=false;
    items.forEach((point,i) => {
      if (point[key] == null) { connected=false; return; }
      const y=bottom-(bottom-top)*point[key]/max;
      if (connected) ctx.lineTo(x(i),y); else ctx.moveTo(x(i),y);
      connected=true;
    });
    ctx.stroke();
    ctx.fillStyle=color;
    items.forEach((point,i)=>{
      if (point[key] == null) return;
      const y=bottom-(bottom-top)*point[key]/max;
      ctx.beginPath(); ctx.arc(x(i),y,2,0,Math.PI*2); ctx.fill();
    });
  });
  ctx.textAlign="center"; ctx.fillStyle="#aebfb0";
  const step=Math.max(1,Math.ceil(items.length/(width<500?4:7)));
  items.forEach((point,i)=>{
    const last=items.length-1;
    if (i!==last && (i%step!==0 || last-i<step/2)) return;
    const label=point.day ? formatter.format(new Date(point.day+"T00:00:00Z")) : opening ? "Opening" : "";
    ctx.fillText(label,x(i),height-12);
    ctx.fillRect(x(i),bottom+1,1,5);
  });
}
function membershipTotals() {
  const registered = tier => report.tiers.find(row => row.tier === tier)?.registered ?? 0;
  return {free:registered("free"), paid:registered("pro"), offer:registered("pass")};
}

function drawDistribution() {
  const {free, paid, offer} = membershipTotals();
  const total = free + paid + offer;
  const canvas = get("distribution-chart");
  const size = 160, dpi = window.devicePixelRatio || 1;
  canvas.width = size * dpi;
  canvas.height = size * dpi;
  const ctx = canvas.getContext("2d");
  ctx.scale(dpi, dpi);
  ctx.lineWidth = 14;
  let start = -Math.PI / 2;
  const segments = [[paid, "#a8ff65"], [offer, "#79cfff"], [free, "#596a5e"]];
  if (!total) segments.push([1, "#354035"]);
  for (const [count, color] of segments) {
    if (!count) continue;
    const end = start + Math.PI * 2 * count / (total || 1);
    ctx.beginPath();
    ctx.arc(80, 80, 59, start, end);
    ctx.strokeStyle = color;
    ctx.stroke();
    start = end;
  }
  ctx.fillStyle = "#f1f5ef";
  ctx.textAlign = "center";
  ctx.font = "700 25px system-ui";
  ctx.fillText(number.format(total), 80, 80);
  ctx.font = "13px system-ui";
  ctx.fillText("Riders", 80, 101);
  const rows = [["Active Pro", paid + offer], ["Free", free], ["Apple Offer", offer]];
  get("distribution-values").replaceChildren(...rows.flatMap(([label, count]) => {
    const term = document.createElement("dt"), value = document.createElement("dd");
    term.textContent = label;
    value.textContent = number.format(count) + (total ? " · " + Math.round(count * 100 / total) + "%" : "");
    return [term, value];
  }));
}

function drawChart() {
  if (!report) return;
  drawDistribution();
  drawSeries(get("chart"),[report.opening,...(report.daily ?? [])],
    [["free","#b9c9bf"],["pro","#a8ff65"],["pass","#79cfff"]], true);
  drawSeries(get("activity-chart"),activity,activityKeys);
}
const utc = new Date();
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
    get("stats-time").textContent = "Could not load statistics. If the function is missing, apply migrations 040 through 043 in the linked Supabase project, then refresh.";
    throw error;
  }
  const totals = (field) => report.tiers.reduce((sum,row)=>sum+row[field],0);
  get("stats-time").textContent = "Updated " + published.format(new Date(report.asOf)) +
    " · Live uses 150-second signed-in activity and 5-minute active group positions. Guests and background-only solo riders are unavailable.";
  const {free, paid, offer} = membershipTotals();
  const metrics = [
    ["registered","Registered Riders",totals("registered")], [null,"Active Pro",paid + offer],
    [null,"Free Riders",free], [null,"Apple Offer Members",offer],
    ["online","Online Now",totals("online")], ["solo","Solo Now",totals("solo")],
    ["group","Group Riders Now",totals("group")], ["stale","Expired Group Rides",report.staleGroupRides],
    ["created","Group Rides Created",totals("created")],
  ];
  get("stats").replaceChildren(...metrics.map(([metric,label,value]) => {
    const card=document.createElement(metric ? "button" : "div"), num=document.createElement("strong"), detail=document.createElement("span");
    card.className="card";
    detail.textContent=label; num.textContent=number.format(value); card.append(detail,num);
    if (metric) { card.type="button"; card.onclick=()=>showRiders(metric,label); }
    return card;
  }));
  renderTable("tiers",["Tier","Registered","Online","Solo","Group","Created","Avg. riders / group"],
    report.tiers.map(r=>[tierName[r.tier],r.registered,r.online,r.solo,r.group,r.created,r.average]));
  const redemptions = report.redemptions ?? [];
  get("offer-activity").textContent = !Number.isFinite(report.passRedeemed)
    ? "Apple offer reporting is unavailable." : number.format(report.passRedeemed) + " recorded Apple offer redemptions.";
  get("offer-history").hidden = !redemptions.length;
  renderTable("offer-history", ["Redeemed (UTC)", "Environment", "Apple offer", "Source"],
    redemptions.map(event => [event.redeemed ? new Date(event.redeemed).toISOString().slice(0, 16).replace("T"," ") : "—",
      event.environment, event.offer_reference, event.verified_via]));
  activity = [];
  get("activity-status").textContent = "Loading monthly activity…";
  drawChart();
  try {
    activity = await request("/rest/v1/rpc/sb_v1_usage_activity",{p_month:get("month").value+"-01"});
    get("activity-status").textContent = activity.some(day=>day.online !== null) ? "" :
      "No live activity samples yet. Group creation history is shown where available.";
  } catch (error) {
    get("activity-status").textContent = "Could not load monthly activity. Apply migration 043 and check the activity sampling job.";
  }
  drawChart();
  topRiders = [];
  renderTable("top-riders",["Rank","Username","Usage events"],[]);
  const ranking = await usageRequest("top");
  topRiders = ranking.rows;
  renderTable("top-riders",["Rank","Username","Usage events"],
    topRiders.map((r,index)=>[index+1,r.username ? "@"+r.username : "No username",r.events]));
}
get("chart").closest("details").addEventListener("toggle",drawChart);
get("activity-chart").closest("details").addEventListener("toggle",drawChart);
window.addEventListener("resize",drawChart);
get("csv").onclick=() => {
  if (!report) return;
  const lines=[
    ["Generated UTC",report.asOf],["Month UTC",report.month],["Expired group rides",report.staleGroupRides],
    [],["Tier","Registered","Online","Solo","Group","Created","Avg riders / group"],
    ...report.tiers.map(r=>[tierName[r.tier],r.registered,r.online,r.solo,r.group,r.created,r.average]),
    [],["UTC day","Free","Pro","Pro Pass"],["Opening",report.opening.free,report.opening.pro,report.opening.pass],
    ...(report.daily ?? []).map(r=>[r.day,r.free,r.pro,r.pass]),
    [],["UTC day","Online peak","Group rider peak","Group rides created","Solo rider peak"],
    ...activity.map(row=>[row.day,row.online,row.group,row.created,row.solo]),
    [],["Rank","Username","Usage events"],
    ...topRiders.map((r,index)=>[index+1,r.username,r.events]),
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
async function restoreAdminSession() {
  const retry = get("boot-retry");
  retry.hidden = true;
  get("boot-status").textContent = "Checking your session…";
  try {
    const saved=JSON.parse(sessionStorage.getItem(sessionKey));
    if (!saved) return show(login);
    if (!/^https:\/\/[a-z0-9]+\.supabase\.co$/.test(saved.base)) return clearSession();
    ({base,key,token,refreshToken,expiryAt}=saved);
    render(await request(endpoint,{}));
    await run(refreshStatistics);
  } catch (error) {
    if (error instanceof SyntaxError || [401,403].includes(error.status) || !sessionStorage.getItem(sessionKey)) {
      clearSession();
      get("notice").textContent=error.message;
    } else {
      get("boot-status").textContent="Could not check your session. Try again when Supabase is reachable.";
      retry.hidden = false;
    }
  }
}
get("boot-retry").onclick = restoreAdminSession;
restoreAdminSession();
