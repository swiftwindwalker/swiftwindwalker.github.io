"use strict";

function publisherFromFragment(fragment) {
  const token = fragment.slice(1);
  if (!/^[A-Za-z0-9_-]{1,5462}$/.test(token)) return null;

  try {
    const base64 = token.replaceAll("-", "+").replaceAll("_", "/");
    const raw = Uint8Array.from(atob(base64), (character) => character.charCodeAt(0));
    const value = new TextDecoder("utf-8", { fatal: true }).decode(raw);
    if (raw.length > 4096 || !/^https:\/\//i.test(value) || /[\\\x00-\x20\x7f]/.test(value)) return null;
    const url = new URL(value);
    if (url.protocol !== "https:" || url.username || url.password || url.port || url.pathname === "/") return null;

    const labels = url.hostname.split(".");
    const suffix = labels.at(-1);
    const reserved = ["local", "localhost", "internal", "home", "lan", "test", "invalid", "onion", "example"];
    if (url.hostname.length > 253 || labels.length < 2 || reserved.includes(suffix) ||
        !/^(?:[a-z]{2,63}|xn--[a-z0-9-]+)$/.test(suffix) ||
        !labels.every((label) => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label))) return null;
    if (["ravzzy.com", "www.ravzzy.com"].includes(url.hostname) && url.pathname.startsWith("/soriketo/read")) return null;
    return url;
  } catch {
    return null;
  }
}

function showSharedArticle() {
  const article = publisherFromFragment(window.location.hash);
  const original = document.querySelector("#original");
  const publisher = document.querySelector("#publisher");

  original.hidden = !article;
  publisher.hidden = !article;
  document.querySelector("#link-error").hidden = Boolean(article);
  if (article) {
    original.href = article.href;
    publisher.textContent = "From " + article.hostname;
  } else {
    original.removeAttribute("href");
    publisher.textContent = "";
  }
}

showSharedArticle();
window.addEventListener("hashchange", showSharedArticle);
