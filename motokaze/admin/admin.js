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

let reviewGeneration = 0;
function clearCommunity() {
  reviewGeneration++;
  get("community-rows").replaceChildren();
  get("community-status").textContent = "Choose a queue.";
}
async function loadCommunity(queue, offset = 0) {
  clearCommunity();
  const generation = reviewGeneration, status = get("community-status"), list = get("community-rows");
  status.textContent = "Loading…";
  let rows;
  try { rows = await request("/rest/v1/rpc/sb_v1_admin_community", {p_queue:queue,p_offset:offset}); }
  catch (error) {
    if (generation === reviewGeneration) status.textContent = "Queue unavailable. Check your session and retry.";
    throw error;
  }
  if (generation !== reviewGeneration || !token || consolePanel.hidden) return;
  status.textContent = rows.length ? "Showing " + rows.length + " " + queue + ". Reload for the latest cases." : "No " + queue + " to show.";
  for (const row of rows) {
    const card = document.createElement("article");
    const add = (tag, text) => {
      const element = document.createElement(tag);
      element.textContent = text;
      card.append(element);
      return element;
    };
    add("h3", [row.scope || row.action || row.status, row.username ? "@"+row.username : row.subject || "Deleted rider"].filter(Boolean).join(" · "));
    add("p", new Date(row.received).toLocaleString() + " · " + row.reason);
    if (row.details) add("p",row.details).className = "case-description";
    add("p","Reference · "+row.ticket);
    if (row.staff) add("p","Administrator · "+row.staff);
    if (row.report) add("p","Case · "+row.report);
    if (row.restriction_id) add("p","Restriction · "+row.restriction_id);
    if (row.expires || row.scope) add("p",row.expires ? "Expires "+new Date(row.expires).toLocaleString() : "Until revoked");
    if (row.resolved_at) add("p","Closed "+new Date(row.resolved_at).toLocaleString());
    if (row.scope === "apple") add("p","MotoKaze access only. Review ongoing necessity at least every 90 days.");
    if (queue === "reports" || queue === "resolved") {
      const detail = add("details","");
      const summary = document.createElement("summary");
      summary.textContent = "Review Report · View Rider";
      detail.append(summary);
      const line = value => {
        const el = document.createElement("p");
        el.textContent = value;
        detail.append(el);
      };
      line("Current profile, which may have changed since submission");
      line([row.name,row.subject,row.motto,row.invitation].filter(Boolean).join(" · "));
      if (row.jpeg && /^[A-Za-z0-9+/]{1,16384}={0,2}$/.test(row.jpeg)) {
        const image = document.createElement("img");
        image.alt = "Current profile photo";
        image.src = "data:image/jpeg;base64,"+row.jpeg;
        detail.append(image);
      }
      for (const prior of row.previous || []) line([new Date(prior.decided).toLocaleString(),prior.action,prior.reason].join(" · "));
    }
    const options = row.scope ? [["revoke","Revoke "+row.scope+" restriction"]] :
      queue === "reports" ? [["resolve","Resolve report"],["dismiss","Dismiss report"],
        row.jpeg && ["remove_photo","Remove profile picture"],row.motto && ["remove_motto","Remove motto"],
        row.name && ["reset_name","Reset name to Rider"],row.username && ["release_username","Release username"],
        row.invitation && ["rename_ride","Rename ride"],["group","Restrict group rides"],
        ["account","Ban rider account"],["apple","Ban Apple identity in MotoKaze"]].filter(Boolean) : [];
    if (options.length) {
      const label = add("label","Decision ");
      const select = document.createElement("select");
      select.append(new Option("Choose an action",""));
      for (const [value,title] of options) select.append(new Option(title,value));
      label.append(select);
      const reason = document.createElement("input");
      reason.maxLength = 300;
      add("label","Reason · avoid personal details ").append(reason);
      const until = document.createElement("input");
      until.type = "datetime-local";
      const expires = add("label","Optional expiry in local time · blank until revoked ");
      expires.append(until);
      expires.hidden = true;
      select.onchange = () => { expires.hidden = !["group","account","apple"].includes(select.value); };
      const apply = add("button","Confirm decision");
      apply.type = "button";
      apply.onclick = () => {
        const action = select.value;
        if (!action || generation !== reviewGeneration) return;
        const why = reason.value.trim();
        if (why.length < 4) { status.textContent = "Enter a moderation reason."; return; }
        const end = !expires.hidden && until.value ? new Date(until.value) : null;
        if (end && !(end > new Date())) { status.textContent = "Choose a future expiry."; return; }
        const caution = !expires.hidden ? " This stops participation and cancels this rider’s active and planned groups. "+(end ? end.toLocaleString() : "Until revoked.") : "";
        if (!confirm(select.selectedOptions[0].text+" for "+(row.username || row.subject || row.ticket)+"? "+why+caution+" Content removal cannot be undone.")) return;
        apply.disabled = true;
        run(async () => {
          try {
            await request("/rest/v1/rpc/sb_v1_admin_community_decide", {p_ticket:row.ticket,p_action:action,p_stamp:row.stamp || null,p_reason:why,p_until:end?.toISOString() || null});
          } catch (error) {
            if (generation === reviewGeneration) { clearCommunity(); status.textContent = "Decision unconfirmed. Reload before trying again."; }
            throw error;
          }
          if (generation === reviewGeneration) await loadCommunity(queue,offset);
        });
      };
    }
    list.append(card);
  }
  for (const [title,start] of [["Previous",offset-20],["Next",offset+20]]) {
    if (start < 0 || (start > offset && rows.length < 20)) continue;
    const button = document.createElement("button");
    button.textContent = title;
    button.onclick = () => run(() => loadCommunity(queue,start));
    list.append(button);
  }
}
for (const button of document.querySelectorAll("#community [data-queue]"))
  button.onclick = () => run(() => loadCommunity(button.dataset.queue));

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
  clearCommunity();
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
  document.dispatchEvent(new Event("motokaze-admin-session-ended"));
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
  const opening = consolePanel.hidden;
  show(consolePanel);
  if (opening) navigate(location.hash.slice(1));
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
const navLinks = [...document.querySelectorAll(".operations-nav a")];
const roadTabs = {"road-hazards":"camera", reports:"police", moderation:"association"};
const menu = get("menu");
menu.onclick = () => menu.setAttribute("aria-expanded",String(menu.getAttribute("aria-expanded") !== "true"));
function navigate(name, push=false, preset="", focus=true) {
  if (consolePanel.hidden) return;
  const aliases = {"account-controls":"settings","deleted-accounts":"history"};
  const item = navLinks.find(a=>a.hash.slice(1)===(aliases[name] || name)) || navLinks[0];
  const page = item.hash.slice(1);
  if (page !== "community") clearCommunity();
  if (push && location.hash !== item.hash) history.pushState(null,"",item.hash);
  for (const link of navLinks) {
    if (link === item) link.setAttribute("aria-current","page");
    else link.removeAttribute("aria-current");
  }
  menu.setAttribute("aria-expanded","false");
  document.dispatchEvent(new Event("contact-clear"));
  get("view-title").textContent = item.textContent;
  get("page-guide").textContent=({
    "usage-dashboard":"Select a metric to see the riders behind it.",
    "rider-report":"Find accounts, manage access and review contributions.",
    "membership-report":"Compare current tiers and monthly activity.",
    "road-hazards":"Check camera location, direction and verification history.",
    reports:"Review police reports and regional coverage.",
    "ride-activity":"Review group usage and active rider trends.",
    moderation:"Match new submissions to existing cameras.",
    community:"Review reports or change access directly without a report.",
    history:"Check past decisions, activity and account deletions.",
    "notification-panel":"Preview your audience and message before sending.",
    settings:"Review allowances and operational limits before publishing."
  })[page]||"";
  for (const section of consolePanel.querySelectorAll("[data-views]"))
    section.hidden = !section.dataset.views.split(" ").includes(page);
  const summary = ["usage-dashboard","membership-report","rider-report","ride-activity","history"].includes(page);
  get("period-controls").hidden = get("stats-time").hidden = !summary;
  if (name==="deleted-accounts" || page==="notification-panel") get(name).open = true;
  if (roadTabs[page]) document.dispatchEvent(new CustomEvent("motokaze-road-open",{detail:{tab:roadTabs[page],preset}}));
  if (focus) {
    get("view-title").focus({preventScroll:true});
    window.scrollTo(0,0);
  }
  requestAnimationFrame(drawChart);
}
for (const link of consolePanel.querySelectorAll('a[href^="#"]')) link.addEventListener("click",event=>{
  if(event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  navigate(link.hash.slice(1),true);
});
window.addEventListener("popstate",()=>navigate(location.hash.slice(1)));
for(const button of document.querySelectorAll("[data-open]")) button.onclick=()=>
  navigate(button.dataset.open==="association"?"moderation":button.dataset.open==="police"?"reports":"road-hazards",true,button.dataset.open);
let queueGeneration=0;
get("fetch-counts").onclick=async ()=>{
  const generation=++queueGeneration;
  const status=get("queue-status");
  status.textContent="Loading camera and association totals…";
  const badges=document.querySelectorAll("[data-open] b");
  badges.forEach(b=>b.textContent="↗");
  try {
    const cameras=await request("/rest/v1/rpc/sb_v2_admin_road_hazards",{p_filter:{kind:"fixed_camera"},p_offset:0});
    if (!token || generation!==queueGeneration) return;
    const review=await request("/rest/v1/rpc/sb_v2_admin_camera_reviews",{p_state:"pending",p_offset:0});
    if (!token || generation!==queueGeneration) return;
    const police=await request("/rest/v1/rpc/sb_v2_admin_road_hazards",{p_filter:{kind:"police"},p_offset:0});
    if (!token || generation!==queueGeneration) return;
    const values=[cameras.counts.total,cameras.counts.pending,cameras.counts.unresolved,review.pending,police.counts.pending];
    if (!values.every(Number.isFinite)) throw Error("Counts unavailable.");
    badges.forEach((b,i)=>b.textContent=number.format(values[i])+" ↗");
    status.textContent="Snapshot at "+new Date().toLocaleTimeString()+" · Categories can overlap. Opening a queue refreshes its results.";
  } catch(error) { if(generation===queueGeneration) status.textContent=error.message; }
};
document.addEventListener("motokaze-admin-session-ended",()=>{
  queueGeneration++;
  document.querySelectorAll("[data-open] b").forEach(b=>b.textContent="↗");
  get("queue-status").textContent="Load a snapshot or open a queue directly.";
  get("rider-detail").close();
  get("rider-rows").replaceChildren();
  get("rider-find").value="";
  get("campaign-history").replaceChildren();
  get("stats").replaceChildren();
  get("browse-riders").replaceChildren();
  get("system-info").textContent="";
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
let riderGeneration=0, riderFilter="", privacyTimer;
const directory=get("rider-detail"), decision=get("access-dialog");
function clearDirectory(){
  ++riderGeneration;
  clearTimeout(privacyTimer);
  if(decision.open) decision.close();
  get("access-form").reset();
  get("access-form").onsubmit=null;
  get("access-person").textContent="";
  get("access-result").textContent="";
  get("rider-rows").replaceChildren();
  get("rider-find").value=riderFilter="";
  get("rider-status").textContent="";
}
function hideDirectory(){
  if(directory.open) directory.close();
  clearDirectory();
}
directory.addEventListener("close",()=>{if(!directory.open) clearDirectory();});
document.addEventListener("motokaze-admin-session-ended",hideDirectory);
document.addEventListener("contact-clear",hideDirectory);
window.addEventListener("pagehide",hideDirectory);
document.addEventListener("visibilitychange",()=>{if(document.hidden) hideDirectory();});
function resetPrivacyTimer(){
  clearTimeout(privacyTimer);
  if(directory.open) privacyTimer=setTimeout(hideDirectory,30000);
}
for(const el of [directory,decision]) for(const event of ["keydown","pointerdown","wheel","input"]) el.addEventListener(event,resetPrivacyTimer);
function showRiders(metric,label){
  clearDirectory();
  selectedMetric=metric;
  selectedOffset=0;
  get("rider-title").textContent=label;
  directory.showModal();
  resetPrivacyTimer();
  return renderRiders();
}
get("directory-search").onsubmit=e=>{
  e.preventDefault();
  riderFilter=get("rider-find").value.trim();
  selectedOffset=0;
  renderRiders();
};
get("directory-reset").onclick=()=>showRiders(selectedMetric,get("rider-title").textContent);
get("access-list").onclick=()=>showRiders("restricted","Active restrictions");
get("access-all").onclick=()=>showRiders("registered","Registered riders");
get("access-cancel").onclick=()=>decision.close();
function manageAccess(row,scope){
  const form=get("access-form"), result=get("access-result"), submit=get("access-confirm");
  const release=row[scope], group=scope==="group", generation=riderGeneration;
  const title=(release?"Restore ":"Restrict ")+(group?"group rides":"outgoing friend requests");
  form.reset();
  get("access-title").textContent=title;
  get("access-person").textContent=[row.username?"@"+row.username:"No username",row.name,row.id].filter(Boolean).join(" · ");
  get("access-info").textContent=release?"This lifts only the selected restriction. Other restrictions still apply. Location sharing must be restarted if stopped.":
    group?"Blocks group ride access, including creating, joining and replay. Stops this rider’s live sharing. Existing rides remain, and an organiser cannot manage them while restricted.":"Stops new outgoing requests. Existing friendships, pending requests and incoming requests remain.";
  result.textContent="";
  submit.disabled=false;
  submit.textContent=title;
  form.onsubmit=async e=>{
    e.preventDefault();
    if(submit.disabled || !token || generation!==riderGeneration) return;
    const reason=get("access-reason").value.trim();
    if(reason.length<4){result.textContent="Enter at least four characters.";return;}
    submit.disabled=true;
    result.textContent="Saving…";
    try{
      const ok=await request(ops+"access_change",{p_target:row.id,p_scope:scope,p_release:release||null,p_reason:reason});
      if(!ok) throw Error("Change unconfirmed.");
      if(generation!==riderGeneration || !token) return;
      decision.close();
      await renderRiders("Access updated. ");
    }catch(error){
      if(generation===riderGeneration) result.textContent=error.message+" Close and refresh before retrying.";
    }
  };
  decision.showModal();
}
decision.addEventListener("close",()=>{
  get("access-form").reset();
  get("access-form").onsubmit=null;
  get("access-person").textContent="";
});
function accessButtons(row){
  if(row.protected) return "Protected account";
  const box=document.createElement("div");
  box.className="access-buttons";
  for(const scope of ["group","requests"]){
    const button=document.createElement("button");
    button.type="button"; button.className="quiet";
    button.textContent=(row[scope]?"Restore ":"Restrict ")+(scope==="group"?"group rides":"friend requests");
    button.classList.toggle("restore",!!row[scope]);
    button.onclick=()=>manageAccess(row,scope);
    box.append(button);
  }
  return box;
}
async function renderRiders(message=""){
  const generation=++riderGeneration,metric=selectedMetric,offset=selectedOffset;
  const status=get("rider-status"), next=get("rider-next"),prev=get("rider-prev"),table=get("rider-rows");
  status.textContent=message+"Loading riders…";
  next.hidden=prev.hidden=table.hidden=true;
  table.replaceChildren();
  try{
    const result=await request(ops+"directory",{p_metric:metric,p_month:get("month").value+"-01",p_offset:offset,p_find:riderFilter});
    if(!directory.open || generation!==riderGeneration || !token) return;
    if(offset && !result.rows.length){selectedOffset=0;return renderRiders(message);}
    prev.hidden=offset===0;
    next.hidden=offset+result.rows.length>=result.total;
    const count=metric==="stale"?"Expired rides":metric==="created"?"Creations":"";
    renderTable("rider-rows",["Rider","Account UUID","Email",...(count?[count]:[]),"Access"],
      result.rows.map(r=>[[(r.username?"@"+r.username:"No username"),r.name].filter(Boolean).join("\n"),r.id||"Account removed",
        r.email||"Unavailable",...(count?[r.events]:[]),r.id?accessButtons(r):"—"]));
    table.hidden=!result.rows.length;
    status.textContent=message+(result.total?(offset+1)+"–"+(offset+result.rows.length)+" of "+result.total:"No matching riders.");
  }catch(error){
    if(generation===riderGeneration) status.textContent=message+error.message;
  }
}
get("rider-next").onclick=()=>{selectedOffset+=50;renderRiders();};
get("rider-prev").onclick=()=>{selectedOffset=Math.max(0,selectedOffset-50);renderRiders();};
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
  const rows = [["Paid Pro", paid], ["Free", free], ["Apple Offer", offer]];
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
  try { await loadStatistics(); }
  finally { get("month").disabled=false; }
}
async function loadStatistics() {
  get("stats-time").textContent = "Loading dashboard…";
  get("month").disabled=true;
  try {
    report = await request("/rest/v1/rpc/sb_v2_membership_statistics", {p_month:get("month").value + "-01"});
  } catch (error) {
    get("stats-time").textContent = "Statistics unavailable. Check your session and refresh.";
    get("month").disabled=false;
    if(report?.month) get("month").value=report.month.slice(0,7);
    throw error;
  }
  const totals = (field) => report.tiers.reduce((sum,row)=>sum+row[field],0);
  get("stats-time").textContent = "Updated " + published.format(new Date(report.asOf)) +
    " · Live uses 150-second signed-in activity and 5-minute active group positions. Guests and background-only solo riders are unavailable.";
  const {free, paid, offer} = membershipTotals();
  const metrics = [
    ["registered","Registered Riders",totals("registered")], ["pro","Paid Pro",paid],
    ["free","Free Riders",free], ["pass","Apple Offer Members",offer],
    ["online","Online Now",totals("online")], ["solo","Solo Now",totals("solo")],
    ["group","Group Riders Now",totals("group")], ["stale","Expired sessions",report.staleGroupRides],
    ["created","Group Rides Created",totals("created")],
  ];
  get("system-info").textContent=Number.isFinite(report.databaseBytes) ?
    "Database size · "+number.format(Math.round(report.databaseBytes/1048576))+" MiB · "+published.format(new Date(report.asOf)) : "";
  get("browse-riders").replaceChildren(...metrics.filter(([key])=>key).map(([key,label])=>{
    const button=document.createElement("button");
    button.className="quiet"; button.type="button"; button.textContent=label;
    button.onclick=()=>showRiders(key,label);
    return button;
  }));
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
    get("activity-status").textContent = "Monthly activity unavailable. Try refreshing.";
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

// Road Hazard reviews share the authenticated admin client's explicit request flow.
{
  const filters = get("road-filters");
  const status = get("road-status");
  const svg = get("road-plot");
  const select = new Set();
  const tabs = ["association","camera","police"];
  const kinds = {camera:"fixed_camera",police:"police"};
  const fresh = () => ({draft:{},page:0,seq:0});
  let states = {camera:fresh(),police:fresh()};
  let active = "association", opened = false;
  let filter = {};
  let page = 0;
  let total = 0;
  let reports = [];
  let zoom = 1;
  let pendingReview;
  let previousSave;
  let mergeRows = [];
  let mergeRequest;
  const comparePlot = get("road-compare-plot");
  const globe = roadMap(get("road-geography"),svg,get("road-geography-note"),row => {
    if (filter.history || row.history) return;
    select.add(row.id);
    displaySelection();
    const checkbox = [...get("road-rows").querySelectorAll("input[type=checkbox]")].find(item => item.value === row.id);
    checkbox?.focus();
  },editButton);
  const compareGlobe = roadMap(get("road-compare-geography"),comparePlot,get("road-compare-geography-note"));


  const typeName = code => code === "fixed_camera" ? "Fixed Speed Camera" : "Police";
  const location = position => position ? `${Number(position.lat).toFixed(6)}, ${Number(position.lon).toFixed(6)}` : "—";
  function direction(row) {
    if (row.kind === "police") return "—";
    const prefix = row.conflict ? "Conflict · " : "";
    if (!row.coverage) return prefix+(row.mode==="unknown"?"Unknown · Admin override":"Direction unknown");
    const origin = row.mode ? " · Admin" : "mode" in row ? " · Community" : "";
    const label = row.coverage.bidirectional ? "Bidirectional" : "One-way · "+Number(row.coverage.direction).toFixed(0)+"°";
    return prefix+label+origin;
  }

  function utcTime(value, zone) {
    if (!value) return undefined;
    const stamp = Date.parse(value + "Z");
    if (zone === "utc") return new Date(stamp).toISOString();
    const minute = 60000;
    const offsets = new Set([-36,0,36].map(hour => new Date(stamp + hour*60*minute).getTimezoneOffset()));
    const matches = [...offsets].map(offset => new Date(stamp + offset*minute)).filter(date =>
      new Date(date.getTime()-date.getTimezoneOffset()*minute).toISOString().slice(0,16) === value);
    if (matches.length !== 1) throw new Error("This local time is ambiguous or does not exist. Enter the intended time in UTC.");
    return matches[0].toISOString();
  }

  function typedFilters() {
    const fields = filters.elements;
    const out = {kind:kinds[active]};
    for (const key of ["query","rider","riderRole","direction","review","minScore","minContributors"]) {
      const value = fields[key].value.trim();
      if (value && !fields[key].disabled && (key !== "riderRole" || fields.rider.value.trim())) {
        out[key] = ["minScore","minContributors"].includes(key) ? Number(value) : value;
      }
    }
    const bounds = ["south","north","west","east"].filter(k => fields[k].value !== "");
    if (bounds.length) {
      if (bounds.length !== 4) throw new Error("Enter all four boundaries.");
      for (const k of bounds) out[k] = Number(fields[k].value);
      if (out.south >= out.north || out.east === out.west) throw new Error("Check the latitude and longitude limits.");
    }
    for (const k of ["observation","existence","adminMode","history","country","region","locality"]) {
      if (!fields[k].disabled && fields[k].value.trim()) out[k] = fields[k].value.trim();
    }
    const {period,zone,after,before,lat,lon,radius,radiusUnit} = fields;
    if (period.value === "custom") {
      out.after = utcTime(after.value,zone.value);
      out.before = utcTime(before.value,zone.value);
      if (out.after && out.before && out.after >= out.before) throw new Error("The end time must follow the start time.");
    } else if (period.value === "today") {
      const now = new Date();
      if (zone.value === "utc") now.setUTCHours(0,0,0,0);
      else now.setHours(0,0,0,0);
      out.after = now.toISOString();
    } else if (period.value) out.after = new Date(Date.now()-Number(period.value)*3600000).toISOString();
    if ((lat.value === "") !== (lon.value === "")) throw new Error("Provide both latitude and longitude.");
    if (lat.value !== "") {
      out.center = {lat:Number(lat.value),lon:Number(lon.value)};
      out.radius = Math.round(Number(radius.value)*(radiusUnit.value === "km" ? 1000 : 1));
      if (out.radius < 50 || out.radius > 50000) throw new Error("Enter a radius from 50 m to 50 km.");
      if (states[active].anchorArea) out.anchorArea = true;
    }
    return out;
  }

  function showFilters(value) {
    const parts = [
      value.south != null && `Area S ${value.south} N ${value.north} W ${value.west} E ${value.east}`,
      value.country, value.region, value.locality, value.observation, value.existence && "Verified "+value.existence, value.adminMode,
      value.history && "Expired · read only",
      value.query && "Search: "+value.query, value.rider && "Rider: "+(/^[0-9a-f-]{36}$/i.test(value.rider)?"selected ID":value.rider)+" ("+value.riderRole+")",
      value.after && "Reported from "+value.after, value.before && "Reported before "+value.before,
      value.center && (value.anchorArea ? "Original anchors near " : "Locations near ")+location(value.center)+" within "+value.radius+" m",
      value.minScore != null && "Confidence ≥ "+value.minScore, value.minContributors != null && "Contributors ≥ "+value.minContributors,
      value.direction && ({verified:"Coverage available",one_way:"One way",both:"Both directions",unresolved:"Direction unresolved"})[value.direction],
      value.review && (value.review === "reviewed" ? "Administrator reviewed" :
        value.kind === "police" ? "Unreviewed by administrator" : "Unreviewed or direction conflict")
    ];
    get("road-applied").textContent = parts.filter(Boolean).join(" · ") || "No additional filters";
  }
  function syncDates() {
    for (const key of ["after","before"]) filters.elements[key].disabled = filters.elements.period.value !== "custom";
  }
  function activate(next, fetchMissing = true) {
    if (next === active) return;
    if (active !== "association") {
      const saved = states[active];
      saved.draft = Object.fromEntries([...filters.elements].filter(input => input.name).map(input => [input.name,input.value]));
      saved.expanded = get("road-advanced").open;
      globe.clear();
      svg.replaceChildren();
      select.clear();
    }
    active = next;
    for (const name of tabs) {
      const button = get("hazard-tab-"+name);
      get("hazard-"+name).hidden = name !== next;
      button.setAttribute("aria-selected",name === next);
      button.tabIndex = name === next ? 0 : -1;
    }
    if (next === "association") return;
    const state = states[next];
    const camera = next === "camera";
    get("hazard-"+next).append(get("hazard-records"));
    filters.reset();
    for (const [key,value] of Object.entries(state.draft)) filters.elements[key].value = value;
    get("road-advanced").open = Boolean(state.expanded);
    filters.querySelector("[data-camera-filter]").hidden = !camera;
    for (const key of ["direction","adminMode","history"]) {
      const field = filters.elements[key];
      field.disabled = key === "history" ? camera : !camera;
      field.closest("label").hidden = field.disabled;
    }
    get("road-review-pending-option").textContent = camera ? "Unreviewed or direction conflict" : "Unreviewed by administrator";
    get("police-scope").hidden = camera;
    get("road-compare").hidden = !camera;
    const action = get("road-review").elements.action;
    action.value = "review";
    for (const option of action.options) {
      if (["direction","clear"].includes(option.value)) option.hidden = option.disabled = !camera;
    }
    syncDates();
    filter = state.filter || {kind:kinds[next]};
    page = state.page;
    status.textContent = "";
    if (state.data) render(state.data);
    else {
      reports = []; total = 0;
      get("road-results").hidden = true;
      get("road-counts").replaceChildren();
      showFilters(filter);
      if (state.loading) status.textContent = "Loading reports…";
      else if (fetchMissing) load(page);
    }
  }
  for (const [index,tab] of tabs.entries()) {
    const button = get("hazard-tab-"+tab);
    button.onclick = () => navigate(Object.keys(roadTabs).find(key=>roadTabs[key]===tab),true,"",false);
    button.onkeydown = event => {
      const target = {ArrowRight:(index+1)%tabs.length,ArrowLeft:(index+tabs.length-1)%tabs.length,Home:0,End:tabs.length-1}[event.key];
      if (target === undefined) return;
      event.preventDefault();
      navigate(Object.keys(roadTabs).find(key=>roadTabs[key]===tabs[target]),true,"",false);
      get("hazard-tab-"+tabs[target]).focus();
    };
  }
  function reporterHistory(tab,rider) {
    if(!rider) return;
    navigate(tab==="association"?"moderation":tab==="camera"?"road-hazards":"reports",true,{rider});
  }
  get("report-search").onsubmit=event=>{
    event.preventDefault();
    const fields=event.currentTarget.elements;
    const rider=fields.identity.value.trim().replace(/^@/,"").toLowerCase();
    if (!rider) { fields.identity.focus(); return; }
    reporterHistory(fields.scope.value,rider);
  };
  function quickFilter(value) {
    if(active==="association") return;
    filters.reset();
    cam("refine").value="";
    states[active].anchorArea=false;
    const args={kind:kinds[active]};
    if(value.rider) {args.rider=value.rider;args.riderRole="reporter";}
    if(value==="police") args.review="pending";
    if(value==="unresolved") args.direction="unresolved";
    if(value==="pending") args.review="pending";
    if(value==="unverified") args.existence="false";
    if(value==="unset") args.adminMode="unset";
    for(const [key,v] of Object.entries(args)) if(key!=="kind") filters.elements[key].value=v;
    syncDates();
    load(0,args,"utc");
  }
  for(const button of get("shortcuts").querySelectorAll("button")) button.onclick=()=>quickFilter(button.dataset.preset);
  document.addEventListener("motokaze-road-open", event => {
    if (!token) return;
    const {tab,preset}=event.detail;
    get("shortcuts").hidden=tab!=="camera";
    get("road-hazards-title").textContent=tab==="camera" ?
      "Rider heading records travel. Effective coverage comes from an override or community evidence. Existence is verified separately." :
      tab==="police"?"Current and retained Police reports. Expired entries are read-only.":"Resolve ambiguous camera observations. Review the evidence before deciding.";
    activate(tab,!preset);
    if(tab==="association") {
      if (preset) {reviewFilter.reset();syncAssociationSearch();reviewApplied=defaultReviews();}
      if(preset?.rider) {
        reviewFilter.elements.rider.value=preset.rider;
        reviewFilter.elements.state.value="";
        reviewApplied.p_rider=preset.rider;
        reviewApplied.p_state="";
      }
      if (!opened || preset) loadReviews();
      opened=true;
    } else if(preset) quickFilter(preset);
    else if(get("map-section").open && reports.length) globe.fit();
  });
  get("map-section").ontoggle=()=>{
    if(get("map-section").open && active!=="association") {globe.render(reports);globe.select(select);}
  };

  // One-camera editor. Only the moderation RPC may change a report.
  const cam = name => get("cam-"+name);
  const editor = cam("editor"), decision = cam("action"), degrees = cam("bearing");
  const points = ["N","NE","E","SE","S","SW","W","NW"];
  let editing, previewMap, previewArrow;
  cam("refine").onchange = () => { if (active === "camera") load(0); };
  async function historyPage(session,offset) {
    const seq = session.pageSeq = (session.pageSeq || 0)+1;
    cam("prev").disabled = cam("next").disabled = true;
    cam("page").textContent = "Loading…";
    try {
      const data = await request(ops+"camera_history",{p_hazard:session.row.id,p_offset:offset});
      if (session !== editing || !token || seq !== session.pageSeq) return;
      cam("log").replaceChildren();
      for (const event of data.items) {
        const card = document.createElement("details"), title = document.createElement("summary"), body = document.createElement("pre");
        title.textContent = event.created+" · "+event.action+" · "+(event.username || event.staff || "Former administrator")+" · "+(event.provenance?.source || "Legacy record");
        body.textContent = JSON.stringify(event,null,2);
        card.append(title,body); cam("log").append(card);
      }
      cam("page").textContent = data.total ? (offset+1)+"–"+(offset+data.items.length)+" of "+data.total : "No decisions";
      cam("prev").disabled = offset===0;
      cam("next").disabled = offset+25>=data.total;
      cam("prev").onclick = () => historyPage(session,Math.max(0,offset-25));
      cam("next").onclick = () => historyPage(session,offset+25);
    } catch {
      if (session === editing) cam("page").textContent = "History unavailable. Reopen this camera to retry.";
    }
  }
  function editButton(row) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "cam-edit";
    button.textContent = "Edit & Verify Camera";
    button.setAttribute("aria-label",button.textContent+" "+row.id);
    button.onclick = () => openEditor(row);
    return button;
  }
  function removePreview() {
    previewMap?.remove();
    previewMap = previewArrow = undefined;
    cam("map").replaceChildren();
  }
  function showPreviewMap(point) {
    cam("tiles").textContent = "Map unavailable. Use the north-up compass.";
    if (!window.L || !point) return;
    try {
      const center = [Number(point.lat),Number(point.lon)];
      const map = previewMap = L.map(cam("map"),{scrollWheelZoom:false,dragging:false,
        doubleClickZoom:false,keyboard:false,boxZoom:false,touchZoom:false}).setView(center,17);
      map.attributionControl.setPrefix(false);
      cam("tiles").textContent = "North up · proposed traffic flow at representative position";
      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png",{maxZoom:19,
        referrerPolicy:"strict-origin-when-cross-origin",
        attribution:'&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>'})
        .on("tileerror",()=>{ if (previewMap === map) cam("tiles").textContent = "Map incomplete. Verify coordinates before saving."; }).addTo(map);
      previewArrow = document.createElement("span");
      previewArrow.className = "cam-arrow";
      L.marker(center,{keyboard:false,interactive:false,icon:L.divIcon({className:"cam-pin",html:previewArrow,iconSize:[66,66]})}).addTo(map);
    } catch {
      removePreview();
      cam("tiles").textContent = "Map unavailable. Use the north-up compass.";
    }
  }
  function bearingValue(value) {
    const n = Number(value);
    return value.trim() && Number.isInteger(n) && n >= 0 && n <= 359 ? n : null;
  }
  function syncCamera() {
    const mode = decision.value, one = mode === "one_way";
    cam("one").hidden = !one;
    cam("position").hidden = mode !== "correct";
    for (const key of ["lat","lon"]) {
      cam(key).disabled = mode !== "correct";
      cam(key).required = mode === "correct";
    }
    degrees.required = one;
    degrees.disabled = !one;
    if (one && !previewMap) showPreviewMap(editing.row.representative);
    if (!one && previewMap) removePreview();
    const n = one ? bearingValue(degrees.value) : null;
    for (const arrow of [cam("needle"),previewArrow]) {
      if (!arrow) continue;
      arrow.hidden = n === null;
      arrow.textContent = "↑";
      arrow.style.transform = n === null ? "" : "rotate("+n+"deg)";
    }
    for (const [i,button] of [...cam("compass").querySelectorAll("button")].entries())
      button.setAttribute("aria-pressed",String(n === i*45));
    const warn = ["one_way","both","unknown","clear"].includes(mode) && (editing.row.conflict || editing.evidence.length > 0);
    const confirm = ["existence","hide","restore","correct","locate","unlocate","reset_position","revoke"].includes(mode);
    cam("permanent").hidden = !confirm;
    cam("confirm").required = confirm;
    cam("confirm").checked = false;
    cam("warning").hidden = !warn;
    cam("ack").required = warn;
    cam("ack").checked = false;
    cam("preview").textContent = one ? n === null ? "Enter a whole number from 0 to 359." :
      "Proposed traffic flow · "+n+"° "+points[Math.round(n/45)%8] :
      ({existence:"Verify physical existence only.",hide:"Remove from rider results after refresh. Evidence is retained.",
        restore:"Restore this camera to rider results.",revoke:"Withdraw existence verification.",
        correct:"Replace the displayed position and clear its verification.",locate:"Verify and pin the displayed position.",
        unlocate:"Withdraw location verification. The position stays pinned.",reset_position:"Remove the position override.",
        both:"Proposed coverage · both directions",unknown:"Proposed coverage · unknown, even with community evidence",
        clear:"Remove the override and recalculate from community evidence."})[mode] || "";
  }
  points.forEach((label,i) => {
    const button = document.createElement("button");
    button.type = "button"; button.className = "quiet"; button.textContent = label;
    button.style.left = 50+39*Math.sin(i*Math.PI/4)+"%";
    button.style.top = 50-39*Math.cos(i*Math.PI/4)+"%";
    button.onclick = () => { degrees.value = String(i*45); syncCamera(); };
    cam("compass").append(button);
  });
  const dial = cam("compass");
  function aim(event) {
    const box = dial.getBoundingClientRect();
    const x = event.clientX-box.left-box.width/2, y = event.clientY-box.top-box.height/2;
    if (Math.hypot(x,y)<10) return;
    degrees.value = String((Math.round(Math.atan2(x,-y)*180/Math.PI)+360)%360);
    syncCamera();
  }
  dial.onpointerdown = e => {
    if (e.target.closest("button") || decision.value!=="one_way" || editing?.saving) return;
    dial.setPointerCapture(e.pointerId); aim(e);
  };
  dial.onpointermove = e => { if (dial.hasPointerCapture(e.pointerId) && !editing?.saving) aim(e); };
  cam("reverse").onclick = () => {
    const value = bearingValue(degrees.value);
    if (value !== null) { degrees.value=String((value+180)%360); syncCamera(); }
  };
  degrees.oninput = syncCamera;
  decision.onchange = syncCamera;

  function cameraChange(row,mode,input,source,notes) {
    const reason = source+" · "+notes.trim();
    if (!notes.trim() || !source || reason.length > 300) throw Error("Choose a source and enter concise notes.");
    const change = {id:row.id,revision:row.revision,reason,source};
    if (mode==="correct") {
      const lat=cam("lat").valueAsNumber,lon=cam("lon").valueAsNumber;
      if (!Number.isFinite(lat)||!Number.isFinite(lon)||Math.abs(lat)>90||Math.abs(lon)>180) throw Error("Check coordinates.");
      return {...change,action:mode,position:{lat,lon}};
    }
    if (mode==="locate") return {...change,action:mode,position:row.representative};
    if (["revoke","hide","restore","reset_position","unlocate"].includes(mode)) return {...change,action:mode};
    if ((mode === "existence" && !row.existenceVerified) || (mode === "clear" && (row.mode || row.conflict)))
      return {...change,action:mode};
    if (!["one_way","both","unknown"].includes(mode)) throw Error("Choose a valid decision.");
    if (mode !== "one_way") return {...change,action:"direction",mode};
    const bearing = bearingValue(input);
    if (bearing === null) throw Error("Use a whole bearing from 0 to 359.");
    return {...change,action:"direction",mode,bearing};
  }
  function resetCamera() {
    editing = undefined;
    removePreview();
    cam("form").reset();
    cam("history").open = false;
    cam("body").hidden = true;
    for (const id of ["facts","evidence","id","message","preview","log","page"]) cam(id).replaceChildren();
  }
  function closeCamera() {
    editor.close();
    resetCamera();
  }
  cam("close").onclick = () => { if (!editing?.saving) closeCamera(); };
  editor.oncancel = event => { event.preventDefault(); if (!editing?.saving) closeCamera(); };
  function cameraMessage(message) {
    cam("message").textContent = message;
    editor.scrollTop = 0;
  }
  async function openEditor(candidate, saved = false, preset = "", note = "") {
    if (!token || editing?.saving) return;
    if (get("road-merge").open) get("road-merge").close();
    if (get("road-detail").open) get("road-detail").close();
    resetCamera();
    const session = editing = {candidate};
    if (!editor.open) editor.showModal();
    cameraMessage(saved ? "Saved. Checking current coverage…" : "Loading camera and audit…");
    try {
      const list = await request("/rest/v1/rpc/sb_v3_admin_road_hazards",
        {p_filter:{kind:"fixed_camera",query:candidate.id,refine:candidate.hidden?"hidden":""},p_offset:0});
      if (session !== editing || !token) return;
      const row = list.reports.find(v => v.id === candidate.id && v.kind === "fixed_camera" && !v.history);
      if (!row || !Number.isInteger(row.revision)) throw Error("Camera unavailable or consolidated. Refresh the registry.");
      const data = row.hidden ? {audit:[],direction:[],location:[],contributors:[]} : await request(ops+"road_hazard_detail",{p_hazard:row.id});
      if (session !== editing || !token) return;
      const heading = row.heading;
      if (session !== editing || !token) return;
      session.row = row;
      session.evidence = data.direction;
      const state = data.audit.find(a => a.after_state?.hazard === row.id && a.after_state.revision === row.revision)?.after_state;
      const bearing = row.adminBearing ?? state?.bearing ?? (row.mode === "one_way" ? row.coverage?.direction : null);
      const admin = ({both:"Bidirectional",one_way:"One-way · "+(bearing == null ? "bearing unavailable" : bearing+"°"),unknown:"Unknown"})[row.mode] || "No override";
      cam("id").textContent = row.id+" · Revision "+row.revision+" · "+row.status;
      const facts = [
        ["Visibility",row.hidden ? "Hidden" : "Listed"],
        ["Location",row.locationVerified ? "Administrator verified" : "Unverified"],
        ["Existence",row.existenceVerified ? "Administrator verified" : "No administrator verification"],
        ["Reported travel heading",heading === undefined ? "Unavailable" : heading === null ? "Missing" : heading+"° · travel only"],
        ["Original position",location(row.original)],["Representative position",location(row.representative)],
        ["Community direction evidence",data.direction.length+" observations shown · see evidence below"],
        ["Administrator direction",admin],
        ["Effective coverage",row.coverage ? row.coverage.bidirectional ? "Bidirectional" : "One-way · "+row.coverage.direction+"°" : "Unknown"+(row.conflict ? " · conflict" : row.status === "disputed" ? " · disputed" : "")],
        ["Direction conflict",row.conflict ? "Yes · review evidence before changing direction" : "None flagged"]
      ];
      for (const [name,value] of facts) {
        const item = document.createElement("div"), label = document.createElement("dt"), detailValue = document.createElement("dd");
        label.textContent = name; detailValue.textContent = value;
        item.append(label,detailValue); cam("facts").append(item);
      }
      if (!row.hidden) appendEvidence(cam("evidence"),data);
      void historyPage(session,0);
      for (const key of ["lat","lon"]) cam(key).value=String(row.representative[key]);
      for (const option of decision.querySelectorAll("option")) {
        option.disabled = !!option.value && (row.hidden ? option.value !== "restore" : option.value === "restore");
      }
      decision.querySelector('[value="revoke"]').disabled = row.hidden || !row.existenceVerified;
      decision.querySelector('[value="unlocate"]').disabled = row.hidden || !row.locationVerified;
      cam("history").open = !!row.conflict;
      cam("fields").disabled = false;
      decision.querySelector('[value="existence"]').disabled = row.hidden || row.existenceVerified;
      decision.querySelector('[value="clear"]').disabled = row.hidden || (!row.mode && !row.conflict);
      cam("body").hidden = false;
      decision.value = ["existence","clear"].includes(preset) && !decision.querySelector('[value="'+preset+'"]').disabled ? preset : "";
      cam("notes").value = note;
      cam("notes").maxLength = Math.max(250,note.length);
      syncCamera();
      cameraMessage(saved ? "Saved · latest server state below. Check effective coverage before riding." : "Review the current record before saving.");
    } catch (e) {
      if (session === editing) {
        cam("body").hidden = true;
        cameraMessage((saved ? "Saved, but refresh failed. Reopen before further changes. " : "")+e.message);
      }
    }
  }
  cam("form").onsubmit = async event => {
    event.preventDefault();
    const session = editing;
    if (!token || !session?.row || session.saving || cam("body").hidden || !cam("form").reportValidity()) return;
    try {
      const change = cameraChange(session.row,decision.value,degrees.value,cam("source").value,cam("notes").value);
      const key = JSON.stringify(change);
      if (session.key !== key) { session.request = crypto.randomUUID(); session.key = key; }
      session.saving = true;
      cam("fields").disabled = true;
      cameraMessage("Saving one camera…");
      const result = await request("/rest/v1/rpc/sb_v2_admin_review_road_hazards",{p_request:session.request,p_changes:[change]});
      if (session !== editing || !token) return;
      if (result?.updated !== 1) throw Error("Unexpected response.");
      session.saving = false;
      states.camera.data = undefined;
      if (reviewDialog.open) reviewDialog.close();
      if (active === "camera") void load(page);
      await openEditor({...session.candidate,hidden:change.action==="hide"},true);
    } catch (e) {
      if (session !== editing) return;
      session.saving = false;
      cam("fields").disabled = e.status === 401 || e.status === 403 || e.status === 409 || /review changed/i.test(e.message);
      cameraMessage("Save unconfirmed. "+e.message+" Reopen to check current status before changing the decision.");
    }
  };

  function displaySelection() {
    get("road-review").hidden=!select.size || !!filter.history || filter.refine==="hidden";
    get("road-compare").hidden=filter.refine==="hidden" || active!=="camera" || select.size!==2;
    get("road-clear-selection").hidden=!select.size;
    get("road-select-page").hidden=!!filter.history || !reports.length;
    const single = active === "camera" && select.size === 1 && reports.find(row => select.has(row.id));
    cam("selected").hidden = !single;
    cam("selected").onclick = single ? () => openEditor(single) : null;
    get("road-selection").textContent = `${select.size} of ${reports.length} selected on this page`;
    for (const checkbox of get("road-rows").querySelectorAll("input[type=checkbox]")) checkbox.checked = select.has(checkbox.value);
    globe.select(select);
  }

  function plot(rows = reports, surface = svg, scale = zoom) {
    surface.replaceChildren();
    const ns = "http://www.w3.org/2000/svg";
    const moved = rows.filter(row => row.original && row.representative);
    if (!moved.length) return;
    const ref = Number(moved[0].representative.lon);
    const lon = value => ((Number(value) - ref + 540) % 360) - 180;
    const points = moved.flatMap(row => [row.original, row.representative]);
    const aa = points.map(p => Number(p.lat)), bb = points.map(p => lon(p.lon));
    const lat0 = (Math.min(...aa) + Math.max(...aa)) / 2;
    const lon0 = (Math.min(...bb) + Math.max(...bb)) / 2;
    const units = Math.max(0.00008, Math.max(...aa) - Math.min(...aa),
      (Math.max(...bb) - Math.min(...bb)) * Math.cos(lat0 * Math.PI / 180) * 0.42);
    const xy = p => [320 + (lon(p.lon) - lon0) * Math.cos(lat0 * Math.PI / 180) * 206 * scale / units,
      130 - (Number(p.lat) - lat0) * 206 * scale / units];
    const item = (tag, attributes) => {
      const node = document.createElementNS(ns, tag);
      for (const [key,value] of Object.entries(attributes)) node.setAttribute(key,value);
      surface.append(node);
      return node;
    };
    for (const row of moved) {
      const [x1,y1] = xy(row.original), [x,y] = xy(row.representative);
      item("line",{x1,y1,x2:x,y2:y,class:"road-link"});
      item("circle",{cx:x1,cy:y1,r:9,class:"road-original"});
      const marker = item("circle",{cx:x,cy:y,r:6,class:`road-marker ${row.incoming ? "incoming" : row.kind === "police" ? "police" : ""}`,
        role:"button",tabindex:"0","aria-label":`${typeName(row.kind)}, ${row.id}`});
      const inspect = () => surface === svg && row.kind === "fixed_camera" ? openEditor(row) : detail(row);
      marker.addEventListener("click", inspect);
      marker.addEventListener("keydown", e => {
        if (e.key === "Enter" || e.key === " ") { e.preventDefault(); inspect(); }
      });
    }
  }

  const utcReportDate = new Intl.DateTimeFormat(undefined,{dateStyle:"medium",timeStyle:"short",timeZone:"UTC"});
  function render(data, headingsChecked = false) {

    const utc = states[active].zone !== "local";
    const reportDate = utc ? utcReportDate : published;
    const cameras = active === "camera";
    cam("tools").hidden = !cameras;
    reports = data.reports;
    const g = data.global;
    cam("visible").textContent = cameras && g ? "Across search results · Missing heading "+g.missing+" · Unknown coverage "+g.unknown+" · Conflicts "+g.conflict+" · Disputed "+g.disputed+" · Existence unverified "+g.unverified+" · Location unverified "+g.location+" · Hidden "+g.hidden : "";
    total = data.counts.total;
    select.clear();
    showFilters(filter);
    const names = active === "camera" ?
      {total:"Matching cameras",existence:"Existence verified",verified:"Coverage available",unresolved:"Direction unresolved",pending:"Unreviewed or conflict"} :
      {total:filter.history ? "Expired Police reports" : "Current Police reports"};
    const counts = get("road-counts");
    counts.replaceChildren();
    for (const [key,label] of Object.entries(names)) {
      const item = document.createElement("span");
      item.textContent = label + " · " + number.format(data.counts[key]);
      counts.append(item);
    }
    const tbody = get("road-rows");
    tbody.replaceChildren();
    for (const row of reports) {
      const tr = tbody.insertRow();
      const checkbox = document.createElement("input");
      checkbox.type = "checkbox";
      checkbox.value = row.id; checkbox.disabled = !!row.history;
      checkbox.setAttribute("aria-label", `Select ${typeName(row.kind)} ${row.id}`);
      checkbox.addEventListener("change", () => {
        if (checkbox.checked) select.add(row.id); else select.delete(row.id);
        displaySelection();
      });
      tr.insertCell().append(checkbox);
      const policeStatus = row.kind === "police" ? " · "+row.status+(row.expires ? (row.history ? " · Expired " : " · Expires ")+new Date(row.expires).toISOString() : "") : "";
      for (const label of [typeName(row.kind) + " · " + reportDate.format(new Date(row.created)) + (utc ? " UTC" : " local") + policeStatus,
        row.username || row.reporter || "Unattributed", `${row.score}/100`, String(row.contributors), direction(row),
        [row.reviewed ? "Reviewed" : "Unreviewed",row.existenceVerified ? "Administrator verified" : "No administrator verification"].join(" · "),
        [location(row.representative), ...(row.areas?.length ? row.areas.map(area =>
          area.level+" "+area.label+" ("+area.code+") · "+area.source+" "+area.version+" · "+area.credit) : ["No boundary match"])].join(" · ")]) {
        tr.insertCell().textContent = label;
      }
      const button = document.createElement("button");
      button.type = "button"; button.className = "quiet"; button.textContent = "Inspect";
      button.hidden = !!row.history; button.addEventListener("click", () => detail(row));
      tr.insertCell().append(button);
      const headers=tr.closest("table").tHead.rows[0].cells;
      Array.from(tr.cells).forEach((cell,index)=>cell.dataset.column=headers[index].textContent);
      if (cameras && !row.history) {
        tr.cells[1].append(document.createTextNode(" · "+row.status),editButton(row));
      }
    }
    get("road-results").hidden = false;
    get("road-rows").closest(".table-scroll").hidden=!reports.length;
    get("road-page").textContent = total ? `${page + 1}–${page + data.reports.length} of ${total}` : "No matching reports";
    get("road-prev").hidden = page === 0;
    get("road-next").hidden = page >= 100000 || page + data.reports.length >= total;
    displaySelection();
    zoom = 1;
    plot();
    if(get("map-section").open) { globe.render(reports); globe.select(select); }
    else globe.clear();
  }

  const reviewFilter = get("camera-review-filter"), reviewDialog = get("camera-review-dialog");
  const reviewForm = get("camera-review-decision"), reviewPlot = get("camera-review-plot");
  const reviewGlobe = roadMap(get("camera-review-map"),reviewPlot,get("camera-review-fallback"),row => chooseCamera(row.id));
  let reviewOffset = 0, currentReview, selectedCamera, decisionRetry, reviewGeneration = 0;
  const defaultReviews = () => ({p_rider:"",p_state:"pending",p_reason:"",p_from:null});
  let reviewApplied = defaultReviews();
  const shown = value => value == null ? "Unknown" : String(value);
  const reviewDate = value => value ? published.format(new Date(value)) : "Unknown";

  async function loadReviews(offset = 0) {
    const generation = ++reviewGeneration;
    const status = get("camera-review-status");
    const applied = reviewApplied;
    status.textContent = "Loading observations…";
    try {
      const data = await request("/rest/v1/rpc/sb_v2_admin_camera_reviews",{...applied,p_offset:offset});
      if (generation !== reviewGeneration || !token) return;
      if (offset && !data.rows.length) return loadReviews(0);
      reviewOffset = offset;
      get("camera-review-count").textContent = " ("+number.format(data.pending)+")";
      get("camera-review-prev").hidden = offset === 0;
      get("camera-review-next").hidden = data.rows.length <= 25 || offset >= 10000;
      const list = get("camera-review-rows");
      list.replaceChildren();
      for (const row of data.rows.slice(0,25)) {
        const tr = list.insertRow();
        for (const value of [row.id,row.username || row.rider,reviewDate(row.observed),reviewDate(row.submitted),
          row.reason.replaceAll("_"," "),reviewState(row.state)+(row.decided ? " · "+reviewDate(row.decided) : "")]) tr.insertCell().textContent = value;
        const actions = tr.insertCell();
        const inspect = document.createElement("button"), copy = document.createElement("button");
        for (const button of [inspect,copy]) { button.type = "button"; button.className = "quiet"; }
        inspect.textContent = "Inspect";
        inspect.onclick = () => run(() => openCameraReview(row.id));
        copy.textContent = "Copy ID";
        copy.onclick = async () => {
          try { await navigator.clipboard.writeText(row.id); copy.textContent = "Copied"; }
          catch { status.textContent = "Copy unavailable. Select the observation ID in the first column."; }
        };
        actions.append(inspect,copy);
      }
      get("camera-review-table").hidden = !list.rows.length;
      get("camera-review-applied").textContent = [reviewState(applied.p_state),...Object.entries(applied.p_ranges || {}).map(([key,v])=>key+" "+v),applied.p_rider && "Rider: "+applied.p_rider,
        applied.p_reason && applied.p_reason.replaceAll("_"," "),applied.p_from && "Submitted from "+applied.p_from+" UTC"
      ].filter(Boolean).join(" · ");
      status.textContent = list.rows.length ?
        "Matching observations "+(offset+1)+"–"+(offset+list.rows.length)+(data.rows.length>25 ? " · More results available" : "") :
        "No matching observations.";
    } catch (error) {
      if (generation === reviewGeneration && token) status.textContent = error.message;
    }
  }

  function reviewState(value) {
    return {pending:"Pending",associated:"Associated",published:"Published",rejected:"Rejected","":"All statuses"}[value] || value;
  }
  function syncAssociationSearch() {
    const exact = reviewFilter.elements.searchBy.value === "observation";
    get("association-search-label").firstChild.textContent = exact ? "Exact observation UUID" : "Rider username or UUID";
    for (const key of ["from","state","reason"]) reviewFilter.elements[key].disabled = exact;
  }
  reviewFilter.elements.searchBy.onchange = syncAssociationSearch;

  function chooseCamera(id) {
    selectedCamera = id;
    reviewGlobe.select(new Set([id]));
    const control = [...get("camera-review-candidates").querySelectorAll("input")].find(radio => radio.value === id);
    if (control) control.checked = true;
    updateDecision();
  }
  function updateDecision() {
    const action = reviewForm.elements.action.value;
    reviewForm.elements.confirm.closest("label").hidden = action !== "publish";
    reviewForm.elements.confirmReject.closest("label").hidden = action !== "reject";
    const chosen = currentReview?.candidates.find(row => row.id === selectedCamera);
    const preview = action !== "associate" ? "" : chosen
      ? `Associate with ${chosen.id}. ${chosen.positionEligible ? "Eligible for weighted position improvement with the current evidence." : "Evidence only. This sample does not qualify for position weighting."}`
      : "Select a candidate from the list or map.";
    get("camera-review-preview").textContent = preview;
  }
  function cameraCard(row,index,radio) {
    const card = document.createElement("article");
    card.className = "match-card";
    function add(parent,tag,text,cls) {
      const node = document.createElement(tag);
      if (cls) node.className = cls;
      node.textContent = text;
      parent.append(node);
      return node;
    }
    const header = add(card,radio ? "label" : "h4","","match-title");
    if (radio) header.append(radio);
    add(header,"strong","Camera "+(index+1)+(radio ? " · "+row.representativeDistance.toFixed(1)+" m from report" : ""));
    const badges = add(card,"div","","match-badges");
    for (const [title,ok] of [["Existence",row.existenceVerified ?? row.verified],["Location",row.locationVerified]])
      add(badges,"span",title+(ok ? " verified" : " unverified"),ok ? "verified" : "");
    if (row.correctedPin) add(badges,"span","Admin pin","verified");
    add(card,"div","Current pin · "+location(row.representative));
    add(card,"div","Coverage · "+direction({...row,kind:"fixed_camera"}));
    const historical = add(card,"div","","match-bearing");
    if (Number.isFinite(row.heading)) {
      const arrow = add(historical,"span","↑","match-needle");
      arrow.style.transform = "rotate("+row.heading+"deg)";
      arrow.setAttribute("aria-hidden","true");
    }
    add(historical,"small","Historical travel · "+(Number.isFinite(row.heading) ? row.heading+"° from north" : "Unknown")+" · Confidence "+row.score+"/100");
    card.append(editButton(row));
    const details = add(card,"details","");
    add(details,"summary","Original report and evidence");
    add(details,"p",row.id+" · "+location(row.original)+" · "+(row.username || row.reporter || "Unknown rider"));
    if (radio) {
      add(details,"p","Anchor "+row.distance.toFixed(1)+" m · Accuracy "+shown(row.accuracy)+" m · Reported "+reviewDate(row.created));
      add(details,"p","Recent observations · "+(row.history?.map(reviewDate).join(", ") || "Unknown"));
    } else add(details,"p",row.contributors+" contributors");
    return {card,details};
  }
  async function openCameraReview(id) {
    const generation = reviewGeneration;
    const detail = await request(ops+"camera_review",{p_id:id});
    if (generation !== reviewGeneration || !token) return;
    currentReview = detail;
    selectedCamera = undefined;
    decisionRetry = undefined;
    reviewForm.reset();
    reviewForm.hidden = detail.state !== "pending";
    get("camera-review-decision-status").textContent = "";
    const evidence = detail.evidence ? ` · Explicit direction evidence: ${shown(detail.evidence.choice)} ${detail.evidence.bearing ?? ""}` : "";
    get("camera-review-summary").textContent = `${detail.username || detail.rider} · Observed ${reviewDate(detail.observed)} · Submitted ${reviewDate(detail.submitted)} · ${location(detail.point)} · GPS accuracy ${shown(detail.accuracy)} m · Travel heading ${shown(detail.heading)}° · ${detail.reason.replaceAll("_"," ")}${evidence}`;
    const rows = get("camera-review-candidates");
    rows.replaceChildren();
    for (const [i,candidate] of detail.candidates.entries()) {
      const input = document.createElement("input");
      input.type = "radio"; input.name = "association-candidate"; input.value = candidate.id;
      input.onchange = () => chooseCamera(candidate.id);
      rows.append(cameraCard(candidate,i,input).card);
    }
    updateDecision();
    reviewDialog.showModal();
    const points = [{id:detail.id,original:detail.point,representative:detail.point,incoming:true},...detail.candidates];
    plot(points,reviewPlot,1);
    reviewGlobe.render(points,true);
  }
  reviewFilter.onsubmit = event => {
    event.preventDefault();
    const fields = reviewFilter.elements, value = fields.rider.value.trim();
    const ranges = {};
    for (const key of ["observed","submitted","decided"]) {
      const lo = fields[key+"From"].value, hi = fields[key+"Until"].value;
      if (lo && hi && Date.parse(lo+"Z") >= Date.parse(hi+"Z")) {
        get("camera-review-status").textContent = "Check the "+key+" range.";
        return;
      }
      if (lo) ranges[key+"From"] = new Date(lo+"Z").toISOString();
      if (hi) ranges[key+"Until"] = new Date(hi+"Z").toISOString();
    }
    if (fields.searchBy.value === "observation") {
      const status = get("camera-review-status");
      if (!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value)) {
        status.textContent = "Enter a complete observation UUID.";
        return;
      }
      reviewApplied = {p_rider:"",p_state:"",p_reason:"",p_from:null,p_ranges:{...ranges,id:value}};
    } else {
      reviewApplied = {p_rider:value,p_state:fields.state.value,p_reason:fields.reason.value,p_from:fields.from.value || null,p_ranges:ranges};
    }
    loadReviews();
  };
  get("camera-review-clear").onclick = () => {
    reviewFilter.reset();
    syncAssociationSearch();
    reviewApplied = defaultReviews();
    loadReviews();
  };
  get("camera-review-prev").onclick = () => loadReviews(Math.max(0,reviewOffset-25));
  get("camera-review-next").onclick = () => loadReviews(reviewOffset+25);
  get("camera-review-fit").onclick = () => reviewGlobe.fit();
  reviewForm.elements.action.onchange = updateDecision;
  reviewDialog.addEventListener("close", () => { reviewGlobe.clear(); reviewPlot.replaceChildren(); currentReview = undefined; });
  function nearbyCameras(point) {
    cam("refine").value = "";
    activate("camera",false);
    filters.reset();
    get("road-advanced").open = true;
    filters.elements.lat.value = point.lat;
    filters.elements.lon.value = point.lon;
    filters.elements.radius.value = 300;
    states.camera.anchorArea = true;
    syncDates();
    const applied = typedFilters();
    get("road-hazards-title").scrollIntoView();
    return load(0,applied,"utc");
  }
  get("camera-review-consolidate").onclick = () => {
    const point = currentReview.point;
    reviewDialog.close();
    run(() => nearbyCameras(point));
  };
  reviewForm.onsubmit = event => {
    event.preventDefault();
    if (!currentReview) return;
    const command = new FormData(reviewForm), action = command.get("action"), reason = command.get("reason").trim();
    const status = get("camera-review-decision-status");
    if ((action === "associate" && !selectedCamera) || (action === "publish" && (!command.has("confirm") || !reason))) {
      status.textContent = "Select the existing camera, or confirm the distinct camera and record your reason.";
      return;
    }
    if (action === "reject" && !command.has("confirmReject")) {
      status.textContent = "Confirm the rejection before committing.";
      return;
    }
    const payload = {p_id:currentReview.id,p_revision:currentReview.revision,p_snapshot:currentReview.snapshot,
      p_action:action,p_camera:action === "associate" ? selectedCamera : null,p_reason:reason};
    const fingerprint = JSON.stringify(payload);
    if (decisionRetry?.fingerprint !== fingerprint) decisionRetry = {fingerprint,id:crypto.randomUUID()};
    run(async () => {
      try {
        await request(ops+"camera_decide",{...payload,p_request:decisionRetry.id});
        reviewDialog.close();
        await loadReviews(reviewOffset);
        if (["associate","publish"].includes(action)) states.camera.data = null;
      } catch (error) { status.textContent = error.message; }
    });
  };
  document.addEventListener("motokaze-admin-session-ended", () => {
    reviewGeneration++;
    reviewDialog.close();
    reviewGlobe.clear();
    get("camera-review-rows").replaceChildren();
    get("camera-review-summary").textContent = "";
    get("camera-review-candidates").replaceChildren();
    get("camera-review-count").textContent = "";
    get("camera-review-status").textContent = "";
    reviewFilter.reset();
    syncAssociationSearch();
    reviewApplied = defaultReviews();
    get("camera-review-table").hidden = true;
    get("camera-review-applied").textContent = "";
    get("camera-review-prev").hidden = get("camera-review-next").hidden = true;
    reviewForm.reset();
    decisionRetry = undefined; currentReview = undefined; selectedCamera = undefined;
  });

  async function load(offset, applied = filter, zone = states[active]?.zone || "utc") {
    const tab = active, state = states[tab], sequence = ++state.seq;
    state.loading = true;
    // Keep applied criteria and cached data synchronized even when a request fails.
    status.textContent = "Loading reports…";
    try {
      if (tab==="camera") applied={...applied,refine:cam("refine").value};
      const data = await request("/rest/v1/rpc/"+(tab==="camera"?"sb_v3":"sb_v2")+"_admin_road_hazards",{p_filter:applied,p_offset:offset});
      if (!token || state !== states[tab] || state.seq !== sequence) return;
      if (offset && !data.reports.length && active === tab) return load(0,applied,zone);
      state.page = offset;
      state.filter = applied;
      state.zone = zone;
      state.data = data;
      if (tab !== active) return;
      filter = applied;
      page = offset;
      render(data);
      status.textContent = data.counts.total ? "" : "No matching reports.";
    } catch (error) {
      if (tab === active && state === states[tab] && sequence === state.seq) {
        filter = state.filter || {kind:kinds[tab]};
        status.textContent = error.message;
      }
    } finally {
      if (sequence === state.seq) state.loading = false;
    }
  }

  function detailTable(parent, caption, headers, values) {
    const title = document.createElement("h4");
    title.textContent = caption;
    parent.append(title);
    if (!values.length) { parent.append(document.createTextNode("None recorded.")); return; }
    const wrap = document.createElement("div"), table = document.createElement("table");
    wrap.className = "table-scroll";
    const head = table.createTHead().insertRow();
    for (const value of headers) {
      const th = document.createElement("th"); th.scope = "col"; th.textContent = value; head.append(th);
    }
    const body = table.createTBody();
    for (const row of values) {
      const tr = body.insertRow();
      for (const value of row) tr.insertCell().textContent = String(value ?? "—");
    }
    wrap.append(table);
    parent.append(wrap);
  }

  function appendEvidence(content,data) {
      const name = value => value.username || value.rider || value.staff || "Unavailable";
      detailTable(content,"Original records",["Report ID","Rider","Original","Representative","Score","Reported"],
        (data.origins || []).map(v => [v.id,v.username || v.reporter,location(v.original),location(v.representative),
          `${v.score}/100`,published.format(new Date(v.created))]));
      detailTable(content,"Reporting history · latest 50",["Report ID","Observation ID","Rider","Submitted"],
        (data.history || []).map(v => [v.hazard,v.id,name(v),published.format(new Date(v.created))]));
      detailTable(content,"Directional evidence",["Report ID","Rider","Observation","Captured"],data.direction.map(v => [v.hazard,name(v),v.bidirectional?"Both directions":`${v.bearing}°`,published.format(new Date(v.observed))]));
      detailTable(content,"Representative observations",["Rider","Offset east (m)","Offset north (m)","Samples","Captured"],data.location.map(v => [name(v),Number(v.east).toFixed(1),Number(v.north).toFixed(1),v.samples,published.format(new Date(v.observed))]));
      detailTable(content,"Independent contributions · first 50",["Rider","Existence vote"],data.contributors.map(v => [name(v),v.vote]));
      detailTable(content,"Review audit · latest 30",["Administrator","Report","Action","Before / after","Position","Reason","Date"],
        data.audit.map(v => [name(v),v.after_state?.hazard,v.action,`${JSON.stringify(v.before_coverage)} → ${JSON.stringify(v.after_coverage)}`,
          `${location(v.before_point)} → ${location(v.after_point)}`,v.reason,published.format(new Date(v.created))]));
  }

  function detail(row) {
    if (row.hidden) return openEditor(row);
    if (row.history) return;
    run(async () => {
      const data = await request(ops+"road_hazard_detail",{p_hazard:row.id});
      const content = get("road-detail-content");
      content.replaceChildren();
      get("road-detail-title").textContent = typeName(row.kind);
      const summary = document.createElement("p");
      summary.textContent = `${row.id} · Original ${location(row.original)} · Representative ${location(row.representative)}`;
      content.append(summary);
      if (row.kind === "fixed_camera") content.append(editButton(row));
      if (row.reporter) {
        const related=document.createElement("button");
        related.type="button"; related.className="quiet";
        related.textContent="Other reports by this rider · same category";
        related.onclick=()=>{
          get("road-detail").close();
          reporterHistory(row.kind==="fixed_camera"?"camera":"police",row.reporter);
        };
        content.append(related);
      }
      const evidence=document.createElement("details"), heading=document.createElement("summary");
      heading.textContent="Observations, verification and audit";
      evidence.append(heading);
      appendEvidence(evidence,data);
      content.append(evidence);
      const nearby = get("road-nearby");
      nearby.hidden = row.kind !== "fixed_camera";
      nearby.onclick = () => run(async () => {
        get("road-detail").close();
        await nearbyCameras(row.original);
      });
      get("road-detail").showModal();
    });
  }

  get("road-compare").onclick = () => run(async () => {
    const rows = reports.filter(row => select.has(row.id));
    if (rows.length !== 2 || rows.some(row => row.kind !== "fixed_camera")) {
      status.textContent = "Select exactly two fixed cameras on this page.";
      return;
    }
    const data = await Promise.all(rows.map(row => request(ops+"road_hazard_detail",{p_hazard:row.id})));
    const content = get("road-compare-details"), chooser = get("road-canonical");
    get("road-merge-form").reset();
    get("road-merge-status").textContent = "";
    content.replaceChildren();
    chooser.replaceChildren(new Option("Choose a camera", ""));
    for (const [i,row] of rows.entries()) {
      const {card,details} = cameraCard(row,i);
      appendEvidence(details,data[i]);
      content.append(card);
      chooser.add(new Option("Camera "+(i+1)+" · "+location(row.representative)+(row.correctedPin ? " · Admin pin" : ""),row.id));
    }
    mergeRows = rows;
    mergeRequest = undefined;
    get("road-merge").showModal();
    plot(rows,comparePlot,1);
    const [a,b] = rows.map(row => row.original);
    const rad = Math.PI / 180;
    const d = Math.sin((b.lat-a.lat)*rad/2)**2 + Math.cos(a.lat*rad)*Math.cos(b.lat*rad)*Math.sin((b.lon-a.lon)*rad/2)**2;
    get("road-compare-distance").textContent = `${Math.round(12742000*Math.asin(Math.sqrt(Math.min(1,d))))} m between original anchors · 300 m association radius around each anchor`;
    compareGlobe.render(rows,true);
  });
  get("road-merge").addEventListener("close", () => {
    compareGlobe.clear();
    comparePlot.replaceChildren();
  });
  get("road-compare-fit").onclick = () => compareGlobe.fit();
  get("road-merge-cancel").onclick = () => get("road-merge").close();
  get("road-merge-form").onsubmit = event => {
    event.preventDefault();
    const keep = mergeRows.find(row => row.id === get("road-canonical").value);
    const prior = mergeRows.find(row => row.id !== keep?.id);
    const reason = get("road-merge-reason").value.trim();
    if (!keep || !prior || !reason || !get("road-merge-confirmed").checked) return;
    const payload = {p_keep:keep.id,p_prior:prior.id,p_keep_revision:keep.revision,
      p_prior_revision:prior.revision,p_reason:reason};
    const fingerprint = JSON.stringify(payload);
    if (mergeRequest?.fingerprint !== fingerprint) mergeRequest = {fingerprint,id:crypto.randomUUID()};
    run(async () => {
      const feedback = get("road-merge-status");
      feedback.textContent = "Consolidating…";
      try { await request(ops+"consolidate_cameras",{...payload,p_request:mergeRequest.id}); }
      catch (error) { feedback.textContent = error.message; return; }
      get("road-merge").close();
      mergeRows = [];
      mergeRequest = undefined;
      await load(page);
      status.textContent = "Camera records consolidated.";
    });
  };

  filters.elements.period.onchange = syncDates;
  filters.addEventListener("input", event => {
    if (["lat","lon","radius","radiusUnit"].includes(event.target.name) && states[active]) states[active].anchorArea = false;
  });
  filters.addEventListener("submit", event => {
    event.preventDefault();
    try {
      load(0,typedFilters(),filters.elements.zone.value);
    } catch (error) { status.textContent = error.message; }
  });
  get("road-clear-filters").onclick = () => {
    if (active === "camera") cam("refine").value = "";
    filters.reset();
    syncDates();
    states[active].anchorArea = false;
    load(0,{kind:kinds[active]},"utc");
  };
  get("road-prev").onclick = () => run(() => load(Math.max(0,page - 25)));
  get("road-next").onclick = () => run(() => load(page + 25));
  get("road-select-page").onclick = () => { reports.filter(row => !row.history).forEach(row => select.add(row.id)); displaySelection(); };
  get("road-clear-selection").onclick = () => { select.clear(); displaySelection(); };
  get("road-zoom-in").onclick = () => { if (!globe.zoom(1)) { zoom = Math.min(8,zoom * 1.25); plot(); } };
  get("road-zoom-out").onclick = () => { if (!globe.zoom(-1)) { zoom = Math.max(0.5,zoom / 1.25); plot(); } };
  get("road-zoom-reset").onclick = () => { zoom = 1; globe.fit(); plot(); };
  get("road-confirm-cancel").onclick = () => get("road-confirm").close();
  get("road-review").addEventListener("submit", e => {
    e.preventDefault();
    const input = new FormData(e.currentTarget);
    const action = input.get("action");
    const rows = reports.filter(row => select.has(row.id));
    if (!rows.length || (["direction","clear"].includes(action) && rows.some(row => row.kind !== "fixed_camera"))) {
      status.textContent = rows.length ? "Select only fixed cameras for a direction change." : "Select one or more reports on this page.";
      return;
    }
    if (active === "camera" && action !== "review") {
      if (rows.length !== 1) { status.textContent = "Select exactly one camera to verify or set direction."; return; }
      openEditor(rows[0],false,action,input.get("reason"));
      return;
    }
    pendingReview = { rows, action, reason:input.get("reason"), editors:[] };
    get("road-confirm-copy").textContent = `Apply ${e.currentTarget.elements.action.selectedOptions[0].textContent} to ${rows.length} selected report(s)?`;
    get("road-directions").replaceChildren();
    if (action === "direction") {
      for (const row of rows) {
        const field = document.createElement("fieldset"), legend = document.createElement("legend");
        legend.textContent = `${location(row.representative)} · ${row.id}`;
        const mode = document.createElement("select"), bearing = document.createElement("input");
        mode.setAttribute("aria-label","Direction for " + row.id);
        bearing.setAttribute("aria-label","Compass bearing for " + row.id);
        bearing.type = "number"; bearing.min = 0; bearing.max = 359.9; bearing.step = 0.1;
        for (const [value,label] of [["","Choose direction"],["one_way","One way"],["both","Both directions"],["unknown","Unknown"]]) {
          const opt = document.createElement("option"); opt.value = value; opt.textContent = label; mode.append(opt);
        }
        mode.required = true; bearing.hidden = true;
        mode.onchange = () => { bearing.required = mode.value === "one_way"; bearing.hidden = !bearing.required; };
        field.append(legend,mode,bearing);
        get("road-directions").append(field);
        pendingReview.editors.push({mode,bearing});
      }
    }
    get("road-confirm").showModal();
  });
  get("road-confirm-form").addEventListener("submit", e => {
    e.preventDefault();
    const {rows,action,reason,editors} = pendingReview;
    const changes = rows.map((row,i) => {
      const value = {id:row.id,revision:row.revision,action,reason};
      if (action === "direction") {
        value.mode = editors[i].mode.value;
        if (value.mode === "one_way") value.bearing = Number(editors[i].bearing.value);
      }
      return value;
    });
    const fingerprint = JSON.stringify(changes);
    if (previousSave?.fingerprint !== fingerprint) previousSave = {fingerprint,id:crypto.randomUUID()};
    run(async () => {
      await request(ops+"review_road_hazards",{p_request:previousSave.id,p_changes:changes});
      get("road-confirm").close();
      previousSave = undefined;
      await load(page);
    });
  });
  document.addEventListener("motokaze-admin-session-ended", () => {
    get("report-search").reset();
    closeCamera();
    cam("refine").value = "";
    cam("selected").onclick = null;
    activate("association");
    states = {camera:fresh(),police:fresh()};
    opened = false;
    reports = []; filter = {}; page = 0; total = 0; pendingReview = undefined; previousSave = undefined;
    get("road-detail").close(); get("road-confirm").close(); get("road-merge").close();
    get("road-compare-details").replaceChildren(); get("road-canonical").replaceChildren();
    get("road-merge-form").reset(); mergeRows = []; mergeRequest = undefined;
    get("road-detail-content").replaceChildren(); get("road-rows").replaceChildren(); get("road-counts").replaceChildren();
    globe.clear(); compareGlobe.clear();
    svg.replaceChildren(); select.clear(); filters.reset(); get("road-results").hidden = true;
    status.textContent = "Search to load live data.";
  });
}

;(() => {
  const form = get("private-contact"), output = get("contact-result");
  if (!form || !output) return;
  let version = 0, timer;
  function clear() {
    ++version;
    clearTimeout(timer);
    output.textContent = "";
  }
  form.onreset = form.oninput = clear;
  document.addEventListener("contact-clear", clear);
  document.addEventListener("motokaze-admin-session-ended", () => form.reset());
  document.addEventListener("visibilitychange", clear);
  window.addEventListener("pagehide", clear);
  form.onsubmit = async event => {
    event.preventDefault();
    clear();
    const query = form.elements.rider.value.trim();
    if (!query || !token) return;
    const revision = version;
    output.textContent = "Looking up account…";
    timer = setTimeout(clear, 30000);
    try {
      const data = await request(ops+"rider_email", {p_identity:query});
      if (revision !== version || !token || document.hidden) return;
      output.textContent = data?.found ? (data.email || "Not available") : "No matching account.";
    } catch {
      if (revision === version) output.textContent = "Lookup unavailable. Check your administrator session.";
    }
  };
})();
