"use strict";
const GB = b => (b / 1073741824).toFixed(1), size = b => b === null ? "-" : b >= 1073741824 ? GB(b) + " GB" : Math.round(b / 1048576) + " MB";
const speed = b => b === null ? "-" : b >= 125000 ? (b / 125000).toFixed(1) + " Mbit/s" : Math.round(b / 125) + " kbit/s";
const pct = v => v === null ? "-" : v > 0 && v < 1 ? "<1%" : Math.round(v) + "%";
const svg = (tag, attrs, ...kids) => { const e = document.createElementNS("http://www.w3.org/2000/svg", tag); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v); e.append(...kids); return e; };
const time = t => new Date(t * 1000).toLocaleTimeString([], {hour: "2-digit", minute: "2-digit"});

function dial(name, value, detail, warn){   // memory and disk change colour when they run low; a busy processor is fine
  const c = warn && value >= 95 ? "bad" : warn && value >= 85 ? "weak" : "ink", ring = extra => ({cx: 60, cy: 60, r: 52, fill: "none", "stroke-width": 9, pathLength: 100, ...extra});
  const arc = svg("circle", ring({stroke: color(c), "stroke-dasharray": `${Math.max(0, Math.min(100, value || 0))} 100`, transform: "rotate(-90 60 60)"}));
  return el("div", {class: "dial"}, el("div", {class: "ring"}, svg("svg", {viewBox: "0 0 120 120", "aria-hidden": "true"}, svg("circle", ring({stroke: color("line")})), arc), el("b", {}, pct(value))),
    el("div", {}, el("h2", {}, name), el("p", {class: "soft"}, detail)));
}

function chart(name, history, at){   // one measure per chart, always from 0 to 100%
  const W = 600, H = 170, end = X.server.at, start = end - 86400, x = t => (t - start) / 86400 * W, y = v => H - v / 100 * H, col = color("ink"), dim = color("line");
  const runs = [[]]; history.forEach((h, i) => { if (i && h[0] - history[i - 1][0] > 1200) runs.push([]); runs.at(-1).push(h); });   // a long gap stays a gap
  const s = svg("svg", {viewBox: `0 0 ${W} ${H}`, preserveAspectRatio: "none", "aria-hidden": "true"});
  for (const v of [0, 50, 100]) s.append(svg("line", {x1: 0, x2: W, y1: y(v), y2: y(v), stroke: dim, "vector-effect": "non-scaling-stroke"}));
  for (const r of runs) if (r.length){
    const line = r.map(h => `${x(h[0]).toFixed(1)},${y(h[at]).toFixed(1)}`).join(" L");
    s.append(svg("path", {d: `M${x(r[0][0]).toFixed(1)},${H} L${line} L${x(r.at(-1)[0]).toFixed(1)},${H} Z`, fill: col, opacity: .1}), svg("path", {d: `M${line}${r.length < 2 ? " h2" : ""}`, fill: "none", stroke: col, "stroke-width": 2, "stroke-linejoin": "round", "vector-effect": "non-scaling-stroke"}));
  }
  const vals = history.map(h => h[at]), mark = el("i", {class: "mark"}), dot = el("i", {class: "dot"}), tip = el("span", {class: "tip"}), plot = el("div", {class: "plot"}, s, mark, dot, tip, [100, 50, 0].map(v => el("span", {class: "y", style: `top:${100 - v}%`}, v + "%")));
  const note = vals.length ? `Average ${pct(vals.reduce((a, b) => a + b, 0) / vals.length)}, highest ${pct(Math.max(...vals))}` : "The first points arrive in a few minutes.";
  plot.onpointermove = plot.onpointerdown = e => {
    if (!history.length) return; const b = plot.getBoundingClientRect(), t = start + (e.clientX - b.left) / b.width * 86400, h = history.reduce((a, c) => Math.abs(c[0] - t) < Math.abs(a[0] - t) ? c : a), left = x(h[0]) / W * 100;
    plot.classList.add("on"); tip.textContent = `${time(h[0])}: ${pct(h[at])}`; mark.style.left = dot.style.left = left + "%"; dot.style.top = 100 - h[at] + "%"; tip.style.left = Math.max(12, Math.min(88, left)) + "%";
  };
  plot.onpointerleave = () => plot.classList.remove("on");
  return el("figure", {role: "group", "aria-label": `${name}, last 24 hours. ${note}`}, el("figcaption", {}, el("h3", {}, name), el("span", {class: "small soft num"}, note)), plot,
    el("div", {class: "times small soft num"}, [0, 6, 12, 18, 24].map(k => el("span", {}, k === 24 ? "Now" : time(start + k * 3600)))));
}

live(() => {
  const s = X.server;
  if (!s){ put("title", "How the server is running"); put("lead", "No measurements have arrived yet. This page looks again every minute."); put("dials"); return; }
  const mem = 100 * s.memory.used / s.memory.total, disk = 100 * s.disk.used / s.disk.total, off = s.programs.filter(p => !p.on), late = now() - s.at > 1800;
  put("title", late ? "The server has not reported lately" : off.length ? `${off.length === 1 ? off[0].name + " is" : off.length + " programs are"} not running` : mem >= 95 ? "Memory is almost full" : disk >= 95 ? "The disk is almost full" : "The server is running well");
  put("lead", `One Oracle Cloud machine with ${s.cores} ARM cores and ${Math.round(s.memory.total / 1073741824)} GB of memory runs every agent, day and night.`);
  put("dials", dial("CPU", s.cpu, `${s.cores} cores, ${s.load.toFixed(1)} tasks at a time`), dial("Memory", mem, `${GB(s.memory.used)} of ${GB(s.memory.total)} GB in use`, true), dial("Disk", disk, `${GB(s.disk.total - s.disk.used)} GB free`, true));
  const fact = (v, l) => el("div", {}, el("b", {}, v), el("span", {}, l));
  put("facts", fact(span(now() - s.started), "since the last restart"), fact(speed(s.net.down), "download"), fact(speed(s.net.up), "upload"), fact(`${s.programs.length - off.length} of ${s.programs.length}`, "programs running"));
  put("charts", chart("CPU", s.history, 1), chart("Memory", s.history, 2));
  put("programs", s.programs.map(p => el("div", {class: "program"}, el("div", {}, el("h3", {}, p.name), el("p", {class: "small soft"}, p.about)),
    p.on ? [["CPU", pct(p.cpu)], ["Memory", size(p.memory)], ["Running for", span(now() - p.since).replace(/ \d+s$/, "")]].map(([k, v]) => el("div", {}, el("b", {}, v), el("span", {class: "small soft"}, k))) : el("p", {class: "v", c: "bad"}, "Not running"))));
});
