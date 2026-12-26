"use strict";
const REPO = "ajju1501/research-agents";
const DATA = ["localhost", "127.0.0.1"].includes(location.hostname) ? "data.json" : `https://raw.githubusercontent.com/${REPO}/data/data.json`;
const $ = id => document.getElementById(id);
const css = getComputedStyle(document.documentElement), colors = {}, color = n => colors[n] ??= css.getPropertyValue("--" + n).trim();
const calm = matchMedia("(prefers-reduced-motion: reduce)");

// The data holds text from strangers' web pages, so it is only ever added as text, never as HTML.
function el(tag, attrs, ...kids){
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) if (k === "onclick") e.onclick = v; else if (k === "c") e.style.setProperty("--c", `var(--${v})`); else if (k === "style") e.style.cssText += v; else if (v !== null && v !== false) e.setAttribute(k, v);
  for (const k of kids.flat(3)) if (k !== null && k !== undefined && k !== false && k !== "") e.append(k);
  return e;
}
const put = (id, ...kids) => $(id).replaceChildren(...kids.flat(3).filter(k => k || k === 0));
const link = (url, text) => /^https?:\/\//.test(url) ? el("a", {href: url, target: "_blank", rel: "noopener noreferrer", class: "wrap"}, text || url) : String(url);
const host = u => { try { return new URL(u).hostname.replace(/^www\./, ""); } catch { return u; } };
const n0 = n => (n || 0).toLocaleString("en"), plural = (n, w) => `${n0(n)} ${w}${n === 1 ? "" : "s"}`;
const clock = t => new Date(t * 1000).toLocaleString([], {weekday: "short", hour: "2-digit", minute: "2-digit"});
const now = () => Date.now() / 1000;
function span(s){
  s = Math.max(0, Math.floor(s));
  const d = Math.floor(s / 86400), h = Math.floor(s / 3600) % 24, m = Math.floor(s / 60) % 60;
  return d ? `${d}d ${h}h` : h ? `${h}h ${String(m).padStart(2, "0")}m` : m ? `${m}m ${String(s % 60).padStart(2, "0")}s` : `${s}s`;
}
const until = t => el("span", {class: "num", "data-until": t}, span(t - now()));
let X = null;   // the latest data

/** Load the data now and every minute, and draw it each time it is newer. */
function live(draw){
  async function load(){
    try {
      const r = await fetch(`${DATA}?t=${Math.floor(Date.now() / 60000)}`, {cache: "no-store", signal: AbortSignal.timeout(25000)}); if (!r.ok) throw Error(r.status);
      const next = await r.json();
      if (!X || next.now > X.now){ X = next; draw(); }
      $("problem").hidden = true;
    } catch (e) { console.error(e); if (!X){ $("problem").hidden = false; $("problem").textContent = "The latest data could not be loaded. The page tries again every minute."; } }
  }
  setInterval(() => {
    for (const e of document.querySelectorAll("[data-until]")) e.textContent = span(e.dataset.until - now());
    if (X){ const old = now() - X.now; $("age").textContent = old < 60 ? "Updated just now" : `Updated ${span(old).replace(/ \d+s$/, "")} ago`; $("age").classList.toggle("old", old > 1800); }
  }, 1000);
  load(); setInterval(() => document.hidden || load(), 60000);
}
