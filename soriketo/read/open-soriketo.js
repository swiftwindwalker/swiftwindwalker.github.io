"use strict";

// Shared handoff for both the legacy fragment URL and the rich preview route.
// The Safari companion intercepts the marked button when it has site access.
(() => {
  const button = document.querySelector("[data-open-soriketo]");
  const fallback = document.querySelector("[data-soriketo-fallback]");
  if (!button) return;
  let article = null;
  let app = null;
  const reserved = new Set(["local", "localhost", "internal", "home", "lan", "test", "invalid", "onion", "example"]);

  function refresh() {
    article = null;
    app = null;
    button.hidden = true;
    if (fallback) {
      fallback.hidden = true;
      fallback.querySelector("[data-soriketo-original]")?.removeAttribute("href");
    }
    try {
      const link = new URL(location.href);
      const isPreview = link.pathname === "/soriketo/read/preview";
      const tokens = link.searchParams.getAll("p");
      const token = isPreview ? (tokens.length === 1 ? tokens[0] : "") : link.hash.slice(1);
      const limit = isPreview ? 6400 : 5462;
      if (!token || token.length > limit || !/^[A-Za-z0-9_-]+$/.test(token)) return;
      const raw = Uint8Array.from(atob(token.replace(/-/g, "+").replace(/_/g, "/")), c => c.charCodeAt(0));
      const decoded = new TextDecoder("utf-8", {fatal:true}).decode(raw);
      const value = isPreview ? JSON.parse(decoded)?.url : decoded;
      if (typeof value !== "string" || !/^https:\/\//i.test(value) || /[\\\x00-\x20\x7f]/.test(value)) return;
      const bytes = new TextEncoder().encode(value);
      if (bytes.length > 4096) return;
      const target = new URL(value);
      const labels = target.hostname.split(".");
      const suffix = labels.at(-1);
      if (target.protocol !== "https:" || target.port || target.username || target.password ||
          target.pathname === "/" || target.hostname.length > 253 || labels.length < 2 ||
          reserved.has(suffix) || !/^(?:[a-z]{2,63}|xn--[a-z0-9-]+)$/.test(suffix) ||
          !labels.every(label => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label)) ||
          (["ravzzy.com", "www.ravzzy.com"].includes(target.hostname) &&
           target.pathname.startsWith("/soriketo/read"))) return;
      article = target;
      // Preserve the original URL bytes for matching saved articles on iOS.
      app = "soriketo-reader://article#" + btoa(String.fromCharCode(...bytes))
        .replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
      button.hidden = false;
    } catch { /* Invalid links retain the independent publisher/error UI. */ }
  }

  button.addEventListener("click", event => {
    if (event.defaultPrevented || !article || !app) return;
    event.preventDefault();
    const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) ||
      (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    if (ios) {
      location.href = app;
      return;
    }
    if (fallback) {
      const original = fallback.querySelector("[data-soriketo-original]");
      if (original) original.href = article.href;
      fallback.hidden = false;
    }
  });

  refresh();
  window.addEventListener("hashchange", refresh);
})();
