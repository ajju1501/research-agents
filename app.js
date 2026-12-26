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
const VERDICT = {supported: ["good", "Supported"], weak: ["weak", "Weak"], rejected: ["bad", "Rejected"], thin: ["open", "Needs a second source"], candidate: ["open", "Waiting for the checker"], unchecked: ["open", "Could not be checked"]};
const verdict = s => VERDICT[s] || ["open", s];
let X = null, shown = 12, kind = "";

/* ---------- 3D map ---------- */
const map = (() => {
  const cv = $("map"), g = cv.getContext("2d"), tip = $("tip");
  let w = 0, h = 0, yaw = .5, pitch = -.18, zoom = 1, vy = 0, vp = 0, goal = null, nodes = [], dust = [], lines = [], flows = [], hover = null, chosen = null, seen = true, drag = null, frame = 0, before = 0;
  const sprites = {};
  function sprite(name){   // a shaded ball, drawn once and reused
    if (sprites[name]) return sprites[name];
    const c = document.createElement("canvas"), x = c.getContext("2d"), base = color(name); c.width = c.height = 128;
    x.fillStyle = base; x.beginPath(); x.arc(64, 64, 62, 0, 7); x.fill();
    const shade = x.createRadialGradient(44, 38, 4, 64, 64, 64); shade.addColorStop(0, "rgba(255,255,255,.55)"); shade.addColorStop(.35, "rgba(255,255,255,.05)"); shade.addColorStop(1, "rgba(5,10,9,.72)");
    x.fillStyle = shade; x.beginPath(); x.arc(64, 64, 63, 0, 7); x.fill();
    return sprites[name] = c;
  }
  const seeded = text => { let a = 2166136261; for (const ch of text) a = Math.imul(a ^ ch.charCodeAt(0), 16777619); return () => { a = Math.imul(a ^ a >>> 15, a | 1); a ^= a + Math.imul(a ^ a >>> 7, a | 61); return ((a ^ a >>> 14) >>> 0) / 4294967296; }; };
  const around = (r, dist) => { const u = r() * 2 - 1, t = r() * 6.283, s = Math.sqrt(1 - u * u); return [dist * s * Math.cos(t), dist * u, dist * s * Math.sin(t)]; };
  const plus = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];

  function build(){
    const claude = {p: [-34, -8, 0], r: 25, c: "claude", kind: "claude", name: "Claude"}, qwen = {p: [38, 14, 10], r: 19, c: "qwen", kind: "qwen", name: "Qwen"};
    const wait = X.requests.filter(r => r.status === "waiting"), total = X.domains.length + wait.length, byGap = {};
    nodes = [claude, qwen]; dust = []; lines = []; flows = [];
    const place = i => { const y = total > 1 ? 1 - 2 * (i + .5) / total : 0, s = Math.sqrt(1 - y * y), t = i * 2.39996; return [300 * s * Math.cos(t), 235 * y, 300 * s * Math.sin(t)]; };
    X.domains.forEach((d, i) => {
      const p = place(i), r = seeded(d.id), work = d.rounds + d.model_pages / 8, node = {p, r: 10 + Math.min(9, Math.sqrt(work) * 2.2), c: d.off ? "open" : "ink", kind: "domain", id: d.id, name: d.name, d};
      nodes.push(node); lines.push({a: claude, b: node, c: "line", w: 1});
      const mine = X.gaps.filter(x => x.d === d.id);
      mine.forEach((x, k) => {
        const u = 1 - 2 * (k + .5) / mine.length, s = Math.sqrt(1 - u * u), t = k * 2.39996 + r() * .5, at = {p: plus(p, [62 * s * Math.cos(t), 62 * u, 62 * s * Math.sin(t)]), r: 3.5 + (x.score || 6) * .24, c: verdict(x.status)[0], kind: "gap", id: x.id, name: x.title, x, home: d.id};
        nodes.push(at); byGap[x.id] = at; lines.push({a: node, b: at, c: "line", w: 1, home: d.id});
      });
      const kept = d.notes.kept || 0, all = Object.values(d.notes).reduce((a, b) => a + b, 0);
      for (let k = 0; k < Math.min(all, 160); k++) dust.push({p: plus(p, around(r, 26 + r() * 74)), kept: k < kept, home: d.id});
      if (d.model_now) flows.push({a: qwen, b: node, c: "qwen"});
      if (d.claude_now) flows.push({a: claude, b: node, c: "claude"});
    });
    wait.forEach((q, i) => nodes.push({p: place(X.domains.length + i), r: 12, c: "open", kind: "request", name: q.name, q}));
    for (const [a, b] of X.related) if (byGap[a] && byGap[b]) lines.push({a: byGap[a], b: byGap[b], c: "ink", w: 1, bend: true});
    if (chosen) chosen = nodes.find(n => n.kind === chosen.kind && n.id === chosen.id) || null;
  }
  const wide = () => innerWidth > 820;
  function project(p){
    const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch), x = p[0] * cy + p[2] * sy, z0 = p[2] * cy - p[0] * sy, y = p[1] * cp - z0 * sp, z = p[1] * sp + z0 * cp;
    const fit = Math.min(wide() ? w * .62 : w, h) / 760, s = 900 / (900 + z) * zoom * fit * (wide() ? 1.12 : 1);
    return {x: mid() + x * s, y: h * midY + y * s, s, near: Math.max(0, Math.min(1, .5 - z / 760))};
  }
  let midNow = null, midY = .49; const mid = () => midNow ?? w * .66;
  function draw(t){
    frame = 0; if (!X || !w) return;
    const step = Math.min(6, (t - before) / 16.7 || 1), ease = 1 - Math.pow(.93, step); before = t;   // the same speed on slow and fast screens
    if (!drag){
      if (goal){ const far = Math.atan2(Math.sin(goal.yaw - yaw), Math.cos(goal.yaw - yaw)); if (calm.matches){ yaw += far; pitch = goal.pitch; zoom = goal.zoom; goal = null; } else { yaw += far * ease; pitch += (goal.pitch - pitch) * ease; zoom += (goal.zoom - zoom) * ease; if (Math.abs(far) < .002 && Math.abs(goal.zoom - zoom) < .004) goal = null; } }
      else { yaw += vy; pitch += vp; vy *= .94; vp *= .94; if (!calm.matches && !chosen && !hover) yaw += .0009 * step; }
    }
    pitch = Math.max(-1.2, Math.min(1.2, pitch));
    const aim = !wide() ? w * .5 : $("panel").classList.contains("on") ? (w - 470) / 2 : w * .68; midNow = midNow === null || calm.matches ? aim : midNow + (aim - midNow) * ease;
    midY += ((!wide() && $("panel").classList.contains("on") ? .3 : .49) - midY) * (calm.matches ? 1 : ease);   // stay clear of the phone's details sheet
    const dpr = Math.min(devicePixelRatio || 1, 2); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, h);
    const home = chosen && (chosen.home || (chosen.kind === "domain" && chosen.id)), dim = o => home && o.home !== home && o.id !== home ? .3 : 1;
    for (const n of nodes) n.s = project(n.p);
    for (const l of lines){
      const a = l.a.s, b = l.b.s, near = (a.near + b.near) / 2, lit = l.bend && chosen && (l.a === chosen || l.b === chosen);
      g.globalAlpha = l.bend ? (lit ? .85 : .05 + near * .1) : (.25 + near * .7) * (home && l.b.id !== home && l.home !== home ? .35 : 1); g.strokeStyle = color(l.c); g.lineWidth = lit ? 1.6 : l.w;
      g.beginPath(); g.moveTo(a.x, a.y); if (l.bend) g.quadraticCurveTo((a.x + b.x) / 2 + (mid() - (a.x + b.x) / 2) * .35, (a.y + b.y) / 2 + (h / 2 - (a.y + b.y) / 2) * .35, b.x, b.y); else g.lineTo(b.x, b.y); g.stroke();
    }
    g.fillStyle = color("qwen");
    for (const d of dust){ const s = project(d.p), z = Math.max(.8, (d.kept ? 2.6 : 1.7) * s.s); g.globalAlpha = (.12 + s.near * .62) * dim(d); g.fillRect(s.x - z / 2, s.y - z / 2, z, z); }
    for (const f of flows){   // dots travel from the model to the domain it works on
      g.strokeStyle = g.fillStyle = color(f.c); g.globalAlpha = .8; g.lineWidth = 1.5; g.beginPath(); g.moveTo(f.a.s.x, f.a.s.y); g.lineTo(f.b.s.x, f.b.s.y); g.stroke(); g.globalAlpha = 1;
      for (let k = 0; k < 4; k++){ const q = calm.matches ? (k + .5) / 4 : (t / 2600 + k / 4) % 1; g.beginPath(); g.arc(f.a.s.x + (f.b.s.x - f.a.s.x) * q, f.a.s.y + (f.b.s.y - f.a.s.y) * q, 3, 0, 7); g.fill(); }
    }
    const order = [...nodes].sort((a, b) => a.s.near - b.s.near), boxes = [];
    for (const n of order){
      const s = n.s, r = Math.max(2, n.r * s.s); n.px = r;
      g.globalAlpha = (.35 + s.near * .65) * dim(n);
      if (n.kind === "request"){ g.strokeStyle = color("ink"); g.lineWidth = 1.5; g.setLineDash([4, 4]); g.beginPath(); g.arc(s.x, s.y, r, 0, 7); g.stroke(); g.setLineDash([]); }
      else g.drawImage(sprite(n.c), s.x - r, s.y - r, r * 2, r * 2);
      if (n === hover || n === chosen){ g.globalAlpha = 1; g.strokeStyle = color("ink"); g.lineWidth = 2; g.beginPath(); g.arc(s.x, s.y, r + 5, 0, 7); g.stroke(); }
    }
    g.textAlign = "center"; g.textBaseline = "top";
    const first = n => n === chosen || n === hover ? 2 : n.kind === "claude" || n.kind === "qwen" ? 1 : 0;
    for (const n of order.reverse().sort((a, b) => first(b) - first(a))) if (n.kind !== "gap"){
      const size = n.kind === "domain" || n.kind === "request" ? 13 : 15; g.font = `600 ${size}px "Avenir Next","Segoe UI",system-ui,sans-serif`;
      const wide_ = g.measureText(n.name).width, x = Math.max(wide_ / 2 + 6, Math.min(w - wide_ / 2 - 6, n.s.x)), y = n.kind === "claude" ? n.s.y - n.px - size - 8 : n.s.y + n.px + 5, b = [x - wide_ / 2 - 4, y - 2, x + wide_ / 2 + 4, y + size + 4];
      if (boxes.some(o => b[0] < o[2] && b[2] > o[0] && b[1] < o[3] && b[3] > o[1]) && n !== hover && n !== chosen) continue;
      boxes.push(b); g.globalAlpha = (.3 + n.s.near * .7) * dim(n); g.lineWidth = 4; g.strokeStyle = color("bg"); g.lineJoin = "round"; g.strokeText(n.name, x, y); g.fillStyle = color("ink"); g.fillText(n.name, x, y);
    }
    g.globalAlpha = 1; if (seen && !document.hidden) wake();
  }
  const wake = () => { if (!frame) frame = requestAnimationFrame(draw); };
  function at(e){
    const b = cv.getBoundingClientRect(), x = e.clientX - b.left, y = e.clientY - b.top; let best = null, score = 1e9;
    for (const n of nodes) if (n.s){ const d = Math.hypot(n.s.x - x, n.s.y - y) - n.px; if (d < (e.pointerType === "touch" ? 14 : 7) && d - n.s.near * 12 < score){ best = n; score = d - n.s.near * 12; } }
    return [best, x, y];
  }
  const fingers = new Map(); let pinch = 0;
  cv.onpointerdown = e => { fingers.set(e.pointerId, e); if (fingers.size === 1){ drag = {x: e.clientX, y: e.clientY, moved: 0}; goal = null; vy = vp = 0; if (e.pointerType === "mouse") cv.setPointerCapture(e.pointerId); } else { pinch = 0; drag = null; } };
  cv.onpointermove = e => {
    if (fingers.has(e.pointerId)) fingers.set(e.pointerId, e);
    if (fingers.size === 2){ const [a, b] = [...fingers.values()], d = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY); if (pinch) scale(d / pinch, true); pinch = d; return; }
    if (drag){ const dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag.moved += Math.abs(dx) + Math.abs(dy); vy = -dx * .005; vp = e.pointerType === "touch" ? 0 : dy * .004; yaw += vy; pitch += vp; drag.x = e.clientX; drag.y = e.clientY; tip.style.opacity = 0; return; }
    const [n, x, y] = at(e); hover = n; cv.classList.toggle("hit", !!n);
    if (n){ tip.textContent = n.name + (n.kind === "gap" ? ` (${verdict(n.x.status)[1].toLowerCase()}${n.x.score ? `, ${n.x.score} of 25` : ""})` : n.kind === "domain" ? `: ${plural(X.gaps.filter(g => g.d === n.id).length, "gap")}, ${plural(n.d.findings, "finding")}` : n.kind === "request" ? ": waiting for approval" : ""); tip.style.left = Math.min(x + 16, w - 290) + "px"; tip.style.top = y + 16 + "px"; }
    tip.style.opacity = n ? 1 : 0;
  };
  const up = e => { fingers.delete(e.pointerId); if (!drag) return; const still = drag.moved < 6; drag = null; if (still && e.type === "pointerup"){ vy = vp = 0; const [n] = at(e); if (n) open(n); else if (chosen) panel.close(); } };
  cv.onpointerup = up; cv.onpointercancel = up; cv.onpointerleave = () => { hover = null; tip.style.opacity = 0; };
  cv.addEventListener("wheel", e => { if (e.ctrlKey){ e.preventDefault(); scale(Math.exp(-e.deltaY * .01), true); } }, {passive: false});   // plain scrolling still scrolls the page
  cv.onkeydown = e => { const k = {ArrowLeft: [.12, 0], ArrowRight: [-.12, 0], ArrowUp: [0, -.1], ArrowDown: [0, .1]}[e.key]; if (k){ e.preventDefault(); goal = null; yaw += k[0]; pitch += k[1]; } else if (e.key === "+" || e.key === "=") scale(1.2); else if (e.key === "-") scale(1 / 1.2); };
  function scale(by, quick){ const z = Math.max(.6, Math.min(3.2, (goal ? goal.zoom : zoom) * by)); if (quick){ goal = null; zoom = z; } else goal = {yaw: goal ? goal.yaw : yaw, pitch: goal ? goal.pitch : pitch, zoom: z}; }
  $("in").onclick = () => scale(1.3); $("out").onclick = () => scale(1 / 1.3);
  function open(n){ if (!wide() && (n.kind === "domain" || n.kind === "gap")) cv.scrollIntoView(); if (n.kind === "domain") panel.domain(n.id); else if (n.kind === "gap") panel.gap(n.id); else if (n.kind === "request") scrollTo("create"); else scrollTo("now"); }
  function focus(kind, id){
    chosen = nodes.find(n => n.kind === kind && n.id === id) || null; if (!chosen){ return; }
    const [x, y, z] = chosen.p; goal = {yaw: Math.atan2(x, -z), pitch: Math.max(-1, Math.min(1, -Math.atan2(y, Math.hypot(x, z)))), zoom: kind === "gap" ? 1.7 : 1.45}; wake();
  }
  function clear(){ if (chosen) goal = {yaw, pitch: -.18, zoom: 1}; chosen = null; wake(); }
  new ResizeObserver(() => { const b = cv.getBoundingClientRect(), dpr = Math.min(devicePixelRatio || 1, 2); w = b.width; h = b.height; cv.width = w * dpr; cv.height = h * dpr; midNow = null; wake(); }).observe(cv);
  new IntersectionObserver(e => { seen = e[0].isIntersecting; if (seen) wake(); }).observe(cv);
  document.addEventListener("visibilitychange", wake);
  return {build, focus, clear, wake, get nodes(){ return nodes; }};
})();
const scrollTo = id => $(id).scrollIntoView();

/* ---------- details drawer ---------- */
const panel = (() => {
  const box = $("panel"); let from = null, what = null, back = null;
  const show = (...kids) => { if (!box.classList.contains("on")) from = document.activeElement; put("body", ...kids); box.classList.add("on"); document.body.classList.add("details"); box.scrollTop = 0; box.focus({preventScroll: true}); map.wake(); };
  function close(){ if (!box.classList.contains("on")) return; what = back = null; box.classList.remove("on"); document.body.classList.remove("details"); map.clear(); if (from && from.isConnected) from.focus({preventScroll: true}); }
  const field = (label, value) => value && value.length !== 0 ? [el("dt", {}, label), el("dd", {class: "wrap"}, value)] : [];
  const quotes = l => l.map(q => el("blockquote", {class: "wrap"}, `\u201c${q.quote}\u201d`, el("p", {class: "small soft"}, link(q.url, host(q.url)), q.published && `, ${q.published}`)));
  const pick = g => el("button", {class: "pick", onclick: () => gap(g.id)}, g.title, el("span", {class: "v small soft", c: verdict(g.status)[0], style: "display:block"}, verdict(g.status)[1] + (g.score ? `, ${g.score} of 25` : "")));
  function domain(id){
    const d = X.domains.find(x => x.id === id); if (!d) return; what = ["domain", id];
    const mine = k => X[k].filter(x => x.d === id), gaps = mine("gaps"), rounds = mine("rounds"), notes = mine("notes"), next = X.claude.soon.find(q => q.domain === d.name);
    show(el("p", {class: "soft small"}, doing(d)), el("h2", {}, d.name), el("p", {class: "soft"}, d.scope),
      el("div", {class: "facts num"}, [[d.rounds, "research rounds"], [d.findings, "findings"], [d.model_pages, "pages by Qwen"], [d.claude_pages, "pages by Claude"], [d.notes.new, "notes to review"], [d.questions, "questions waiting"]].map(f => el("div", {}, el("b", {}, n0(f[0])), el("span", {}, f[1])))),
      next && [el("h3", {}, "Claude's next question"), el("p", {class: "soft"}, next.question)],
      gaps.length > 0 && [el("h3", {}, "Gaps"), gaps.map(pick)],
      rounds.length > 0 && [el("h3", {}, "Latest research"), rounds.slice(0, 3).map(r => el("div", {style: "margin-top:14px"}, el("p", {}, r.question), el("p", {class: "small soft wrap"}, r.summary || r.error || "Still running.")))],
      notes.length > 0 && [el("h3", {}, "Newest notes from Qwen"), notes.slice(0, 6).map(q => el("blockquote", {class: "wrap"}, q.claim, el("p", {class: "small soft"}, {new: "Waiting for Claude", offered: "Claude is reviewing it", kept: "Kept by Claude", dropped: "Dropped by Claude"}[q.status], ", ", link(q.url, host(q.url)))))]);
    map.focus("domain", id);
  }
  function gap(id){
    const g = X.gaps.find(x => x.id === id); if (!g) return; what = ["gap", id];
    const like = X.related.filter(r => r[0] === id || r[1] === id).map(r => X.gaps.find(x => x.id === (r[0] === id ? r[1] : r[0]))).filter(Boolean);
    show(el("button", {class: "pick small soft", onclick: () => domain(g.d)}, "Back to ", g.domain), el("h2", {}, g.title), el("p", {class: "v", c: verdict(g.status)[0]}, verdict(g.status)[1] + (g.score ? `, ${g.score} of 25` : "")),
      el("dl", {}, field("Who has the problem", g.who), field("Problem", g.problem), field("The case against it", g.against),
        Object.keys(g.scores).length > 0 && field("Points out of 5", el("div", {class: "pts num"}, Object.entries(g.scores).map(([k, v]) => el("span", {}, k + " ", el("b", {}, v))))),
        field("Market", g.market), field("Current solutions", g.solutions), field("Why it is still open", g.why_open), g.proof.length > 0 && field("Proof", quotes(g.proof)), g.proof_against.length > 0 && field("Proof against", quotes(g.proof_against))),
      like.length > 0 && [el("h3", {}, "Similar gaps in other domains"), like.map(pick)]);
    map.focus("gap", id);
  }
  const leave = () => { const y = back; close(); if (y !== null) scroll({top: y}); };   // return to the list it was opened from
  $("close").onclick = leave; addEventListener("keydown", e => { if (e.key === "Escape") leave(); });
  return {domain, gap, close, from: y => { back = y; }};
})();

/* ---------- sections ---------- */
const doing = d => d.off ? "Stopped" : d.claude_now ? "Claude is working here now" : d.model_now ? "Qwen is working here now" : d.paused ? "Paused" : !d.claude ? "Qwen only" : d.due && !(X.claude.ends && d.due >= X.claude.ends) ? (d.due <= now() ? "Claude is next" : "Claude returns " + clock(d.due)) : "No Claude round planned in this run";

function drawNow(){
  const c = X.claude, m = X.model, s = c.status;
  const title = {working: `${plural(c.active.length, "agent")} working`, waiting: c.next ? ["Starts in ", until(c.next.at)] : "Resting", finished: "This run is finished", stopped: "Stopped", off: "Switched off"}[s] || "Not started";
  const busy = {reading: "Reading a page", searching: "Searching the web", planning: "Thinking of questions", waiting: "Waiting", off: "Not running"}[m.what] || m.what;
  const top = Math.max(1, ...m.hours.map(x => x.n)), fact = (v, l) => el("div", {}, el("b", {}, v), el("span", {}, l));
  put("live",
    el("div", {class: "who", c: "claude"}, el("h3", {}, "Claude, the judge"), el("p", {class: "big"}, title), s === "waiting" && c.next && el("p", {class: "soft"}, `${clock(c.next.at)}: ${c.next.why}`),
      c.active.map(a => el("p", {style: "margin-top:10px"}, el("b", {}, `${a.domain} ${a.who}`.trim()), ` ${a.what}`, a.about && el("span", {class: "soft wrap"}, ` ${a.about}`))),
      el("div", {class: "facts num"}, fact(`${c.calls} of ${c.limit}`, "agent calls today"), s !== "finished" && c.ends > now() && fact(until(c.ends), "left in this run")),
      c.note && el("div", {class: "said"}, el("p", {class: "small soft"}, "The main agent's latest review"), el("p", {class: "wrap"}, c.note))),
    el("div", {class: "who", c: "qwen"}, el("h3", {}, "Qwen 4B, the collector"), el("p", {class: "big"}, busy), m.domain && m.what !== "off" && el("p", {class: "soft"}, m.what === "waiting" ? m.about : m.domain),
      m.page && el("p", {class: "small", style: "margin-top:10px"}, link(m.page)), m.question && el("p", {class: "small soft", style: "margin-top:6px"}, m.question),
      el("div", {class: "facts num"}, fact(n0(m.today), "pages read today"), fact(n0(m.pages), "pages in total"), m.last && fact(m.last.read.toFixed(1), "tokens per second, reading"), m.last && fact(m.last.write.toFixed(1), "tokens per second, writing"), fact(n0(m.notes.new), "notes waiting for Claude"), fact(n0(m.notes.kept), "notes Claude kept"))),
    el("div", {class: "hours"}, el("h3", {}, "Pages Qwen read each hour, last 24 hours"),
      el("div", {class: "bars num"}, m.hours.map(x => { const i = el("i"); i.style.height = 78 * x.n / top + "%"; return el("div", {title: `${x.hour}: ${plural(x.n, "page")}`}, x.n ? String(x.n) : "", i); })),
      el("div", {class: "ticks", "aria-hidden": "true"}, m.hours.map((x, i) => el("span", {}, i % 3 === 2 ? x.hour : "")))));
}
function drawFlow(){
  const sum = f => X.domains.reduce((a, d) => a + (f(d) || 0), 0), good = X.gaps.filter(g => g.status === "supported").length;
  put("flow", [["qwen", X.model.pages + sum(d => d.claude_pages), "pages read", "Both models open public web pages about a question."], ["qwen", sum(d => Object.values(d.notes).reduce((a, b) => a + b, 0)), "notes by Qwen", "A claim with its exact quote. Code deletes quotes that are not on the page."],
    ["claude", sum(d => d.findings), "findings by Claude", "Facts Claude accepted, each with a checked quote."], ["claude", X.gaps.length, "gaps proposed", "Problems that people have and current products miss."], ["good", good, "gaps supported", good ? "They survived a checker that tried to disprove them." : "None has survived the checker yet. It looks for reasons each gap is not real."]]
    .map(([c, v, t, p]) => el("li", {c}, el("b", {}, n0(v)), t, el("p", {}, p))));
}
function drawDomains(){
  put("domains", X.domains.map(d => el("button", {onclick: () => { panel.from(scrollY); $(innerWidth > 820 ? "top" : "map").scrollIntoView(); panel.domain(d.id); }}, el("h3", {}, d.name),
    el("span", {class: "cells", role: "img", "aria-label": plural(X.gaps.filter(g => g.d === d.id).length, "gap")}, X.gaps.filter(g => g.d === d.id).map(g => el("i", {c: verdict(g.status)[0]}))),
    el("span", {class: "small soft num"}, `${plural(d.rounds, "round")}, ${plural(d.model_pages + d.claude_pages, "page")}, ${plural(d.findings, "finding")}`), el("span", {class: "small soft", style: "text-align:right"}, doing(d)))));
  if ($("where").length !== X.domains.length + 1){ const v = $("where").value; $("where").replaceChildren(el("option", {value: ""}, "All domains"), ...X.domains.map(d => el("option", {value: d.id}, d.name))); $("where").value = v; }
}
function drawGaps(){
  const kinds = [["", "All"], ["supported", "Supported"], ["weak", "Weak"], ["rejected", "Rejected"], ["open", "Unfinished"]], word = $("find").value.trim().toLowerCase(), where = $("where").value;
  const has = (g, k) => !k || (k === "open" ? verdict(g.status)[0] === "open" : g.status === k);
  const some = X.gaps.filter(g => (!where || g.d === where) && (!word || `${g.title} ${g.problem} ${g.who} ${g.domain}`.toLowerCase().includes(word))), list = some.filter(g => has(g, kind)).sort((a, b) => (b.score || 0) - (a.score || 0));
  const inside = $("chips").contains(document.activeElement);
  put("chips", kinds.map(([k, t]) => el("button", {class: "chip num", "aria-pressed": String(k === kind), onclick: () => { kind = k; shown = 12; drawGaps(); }}, `${t} ${some.filter(g => has(g, k)).length}`)));
  if (inside) $("chips").querySelector("[aria-pressed=true]").focus();
  put("gaps", list.length ? list.slice(0, shown).map(g => el("button", {onclick: () => panel.gap(g.id)}, el("h3", {}, g.title), el("p", {class: "small soft"}, g.problem.length > 170 ? g.problem.slice(0, 165).replace(/\s\S*$/, "") + "..." : g.problem), el("span", {class: "v", c: verdict(g.status)[0]}, `${verdict(g.status)[1]}${g.score ? `, ${g.score} of 25` : ""}. ${g.domain}`)))
    : el("p", {class: "soft"}, kind === "supported" && !word && !where ? "No gap has survived the checker yet." : "No gaps match. Try another word or verdict."));
  $("more").hidden = list.length <= shown;
}
$("find").oninput = $("where").onchange = () => { shown = 12; if (X) drawGaps(); };
$("more").onclick = () => { shown += 24; drawGaps(); };

function drawRequests(){
  const state = {waiting: "Waiting for approval", approved: "Approved and running", stopped: "Stopped", rejected: "Not approved", closed: "Withdrawn", unclear: "Needs a fix"};
  put("who", X.approvers.length > 1 ? `${X.approvers.slice(0, -1).join(", ")} or ${X.approvers.at(-1)} replies on your request.` : `${X.approvers[0]} replies on your request.`);
  put("asks", el("h3", {}, "Requests so far"), X.requests.length ? X.requests.slice(0, 8).map(r => el("a", {href: `https://github.com/${REPO}/issues/${r.number}`, target: "_blank", rel: "noopener"}, el("b", {}, r.name || "Unnamed"), el("p", {class: "small soft"}, `${state[r.status] || r.status}, by ${r.author}${r.status === "unclear" ? `. ${r.problem}` : ""}`))) : el("p", {class: "soft"}, "None yet. Yours can be the first."));
}

/* ---------- create an agent ---------- */
$("form").onsubmit = e => {
  e.preventDefault();
  const tidy = s => s.replace(/\s+/g, " ").trim(), name = tidy($("f-name").value), scope = tidy($("f-scope").value), qs = $("f-questions").value.split("\n").map(q => tidy(q.replace(/^\s*(\d+[.)]|[-*])\s*/, ""))).filter(Boolean);
  const bad = {name: !/^[\p{L}\p{N}_ &/,'()+-]{3,40}$/u.test(name) ? "Use 3 to 40 letters or numbers." : X && X.domains.some(d => d.name.toLowerCase() === name.toLowerCase()) ? "An agent with this name already exists." : "",
    scope: scope.length < 20 ? "Write at least 20 characters." : "", questions: qs.length < 1 || qs.length > 3 ? "Write one to three questions." : qs.some(q => q.length < 15 || q.length > 300) ? "Each question needs 15 to 300 characters." : ""};
  let first = null;
  for (const [k, t] of Object.entries(bad)){ $("e-" + k).textContent = t; $("f-" + k).setAttribute("aria-invalid", String(!!t)); if (t && !first) first = $("f-" + k); }
  if (first) return first.focus();
  const body = `### Agent name\n\n${name}\n\n### What it researches\n\n${scope}\n\n### First questions\n\n${qs.map((q, i) => `${i + 1}. ${q}`).join("\n")}\n\n### Who works on it\n\n${$("f-who").value}\n`;
  const url = `https://github.com/${REPO}/issues/new?${new URLSearchParams({title: "New agent: " + name, body})}`;
  $("sent").replaceChildren("GitHub is open in a new tab. Press the green button there to send your request. ", el("a", {href: url, target: "_blank", rel: "noopener"}, "Open it again"));
  open(url, "_blank", "noopener");
};

/* ---------- data ---------- */
async function load(){
  try {
    const r = await fetch(`${DATA}?t=${Math.floor(Date.now() / 60000)}`, {cache: "no-store", signal: AbortSignal.timeout(25000)}); if (!r.ok) throw Error(r.status);
    const next = await r.json();
    if (!X || next.now > X.now){
      X = next; $("title").textContent = `${X.domains.length} AI researchers looking for market gaps`;
      map.build(); drawNow(); drawFlow(); drawDomains(); drawGaps(); drawRequests(); map.wake();
      put("foot", "Open model: Qwen3.5-4B. Judge: Claude.");
    }
    $("problem").hidden = true;
  } catch (e) { console.error(e); if (!X){ $("problem").hidden = false; $("problem").textContent = "The latest data could not be loaded. The page tries again every minute."; } }
}
setInterval(() => {
  for (const e of document.querySelectorAll("[data-until]")) e.textContent = span(e.dataset.until - now());
  if (X){ const old = now() - X.now; $("age").textContent = old < 60 ? "Updated just now" : `Updated ${span(old).replace(/ \d+s$/, "")} ago`; $("age").classList.toggle("old", old > 1800); }
}, 1000);
const reveal = new IntersectionObserver(l => l.forEach(e => { if (e.isIntersecting){ e.target.classList.add("in"); reveal.unobserve(e.target); } }), {threshold: .12});
document.querySelectorAll(".show").forEach(e => reveal.observe(e));
const tabs = [...document.querySelectorAll(".tabs a")], here = new IntersectionObserver(l => l.forEach(e => { if (e.isIntersecting) for (const a of tabs) a.toggleAttribute("aria-current", a.hash === "#" + e.target.id); }), {rootMargin: "-45% 0px -54% 0px"});
tabs.forEach(a => here.observe($(a.hash.slice(1))));
load(); setInterval(() => document.hidden || load(), 60000);
