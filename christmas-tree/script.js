const cv = document.getElementById("c"),
  g = cv.getContext("2d"),
  advanceButton = document.getElementById("advance"),
  wishForm = document.getElementById("wish-form"),
  wishInput = document.getElementById("wish"),
  message = document.getElementById("message");
let W, H, D, FS, CW, CH, cols, rows, depth, chB, colB, alB;
function fit() {
  W = innerWidth;
  H = innerHeight;
  D = devicePixelRatio || 1;
  cv.width = W * D;
  cv.height = H * D;
  FS = Math.max(7, Math.round(W / 60));
  g.setTransform(D, 0, 0, D, 0, 0);
  g.font = FS + "px ui-monospace,Menlo,Consolas,monospace";
  g.textBaseline = "top";
  CW = g.measureText("@").width;
  CH = FS * 1.05;
  cols = Math.ceil(W / CW);
  rows = Math.ceil(H / CH);
  depth = new Float32Array(cols * rows);
  chB = new Array(cols * rows);
  colB = new Array(cols * rows);
  alB = new Float32Array(cols * rows);
}

let seed = 11;
const R = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const P = [];
const add = (x, y, z, col, ch, t, tw) => P.push({ x, y, z, col, ch, t, tw });
const GR = ["#2fa84f", "#3dc15f", "#1f8a3c", "#59d27a", "#2a9b4a"],
  CS = "@%#*+=",
  TH = 1.6,
  TR = 0.62;
const rad = (y) => TR * (1 - y / TH) * (1 + 0.12 * Math.sin(y * 22));
// floor ring
for (let i = 0; i < 260; i++) {
  const a = R() * 6.283,
    r = 0.3 + R() * 0.85;
  add(Math.cos(a) * r, 0, Math.sin(a) * r, "#3a3a40", ".", 0);
}
// tree body
for (let i = 0; i < 5000; i++) {
  const y = Math.pow(R(), 0.9) * TH,
    r = rad(y) * (0.35 + 0.65 * Math.sqrt(R())),
    a = R() * 6.283;
  add(
    Math.cos(a) * r,
    y + 0.18,
    Math.sin(a) * r,
    GR[(R() * 5) | 0],
    CS[(R() * 6) | 0],
    (y / TH) * 0.8,
    0,
  );
}
// ornaments
const OC = ["#ff4d4d", "#ffd34d", "#5b8cff", "#ff8fc4", "#ffffff"];
for (let i = 0; i < 90; i++) {
  const y = R() * TH * 0.92,
    r = rad(y) * 1.03,
    a = R() * 6.283;
  add(
    Math.cos(a) * r,
    y + 0.18,
    Math.sin(a) * r,
    OC[(R() * 5) | 0],
    R() < 0.2 ? "♥" : R() < 0.5 ? "@" : "o",
    (y / TH) * 0.8 + 0.08,
    R() * 6.28,
  );
}
// star
for (let i = 0; i < 50; i++) {
  const a = R() * 6.283,
    r = R() * 0.07;
  add(
    Math.cos(a) * r,
    TH + 0.18 + R() * 0.1,
    Math.sin(a) * r,
    "#ffd34d",
    R() < 0.5 ? "@" : "*",
    0.84 + R() * 0.04,
    R() * 6.28,
  );
}
// gifts
const GC = ["#e8553a", "#f2a93b", "#d93a6a", "#3b82f6", "#35b36b", "#9b5de5"];
for (let k = 0; k < 8; k++) {
  const a = (k / 8) * 6.283 + R() * 0.4,
    d = 0.5 + R() * 0.5,
    cx = Math.cos(a) * d,
    cz = Math.sin(a) * d;
  const w = 0.13 + R() * 0.1,
    h = 0.1 + R() * 0.1,
    col = GC[k % 6],
    t = 0.86 + k * 0.017;
  for (let i = 0; i < 110; i++) {
    let u = (R() * 2 - 1) * w,
      v = (R() * 2 - 1) * w,
      y = R() * h,
      f = (R() * 5) | 0,
      x = u,
      z = v;
    if (f == 0) {
      y = h;
    } else if (f == 1) {
      x = -w;
    } else if (f == 2) {
      x = w;
    } else if (f == 3) {
      z = -w;
    } else {
      z = w;
    }
    const rib = Math.abs(x) < 0.025 || Math.abs(z) < 0.025;
    add(cx + x, y, cz + z, rib ? "#ffe9a8" : col, rib ? "#" : "%", t, 0);
  }
}
// background stars
const BS = [];
for (let i = 0; i < 70; i++)
  BS.push({ x: R(), y: R() * 0.85, p: R() * 6.28, c: "+.·"[(R() * 3) | 0] });
// snow
const SN = [];
for (let i = 0; i < 80; i++)
  SN.push({
    x: R(),
    y: R(),
    v: 0.04 + R() * 0.08,
    c: "*.·"[(R() * 3) | 0],
    p: R() * 6.28,
  });

// 每個畫面都使用同一批 ASCII 字元重新排列。
const messages = [
  { text: "Merry Christmas", narrow: ["Merry", "Christmas"] },
  { text: "Make a wish for the new year", narrow: ["Make a wish", "for the", "new year"], wide: ["Make a wish", "for the new year"] },
  { text: "Happy New Year", narrow: ["Happy", "New Year"] },
];
const FONT = (n) => n + "px ui-monospace,Menlo,Consolas,monospace";
for (const p of P) {
  p.d = R() * 0.4; // 出發延遲
  p.sw = (R() * 2 - 1) * 0.4; // 弧線彎曲
  p.ox = (R() * 2 - 1) * 0.2; // 散開幅度
  p.oy = (R() * 2 - 1) * 0.2;
  p.sh = R() * 6.28; // 閃爍相位
  p.fl = p.col === "#3a3a40"; // 地面灰點
}
function buildTargets({ text, narrow, wide }, stage) {
  const oc = document.createElement("canvas"),
    o = oc.getContext("2d"),
    w = Math.max(1, Math.round(W)),
    h = Math.max(1, Math.round(H));
  oc.width = w;
  oc.height = h;
  // 直式螢幕分成兩行
  const lines = W / H < 1.2 ? narrow : (wide ?? [text]),
    fam = '"Arial Black","Helvetica Neue",Arial,sans-serif';
  let fs = 100;
  o.font = `900 ${fs}px ${fam}`;
  const wid = Math.max(...lines.map((l) => o.measureText(l).width));
  fs = Math.min((fs * W * 0.86) / wid, (H * 0.6) / (lines.length * 1.15));
  o.font = `900 ${fs}px ${fam}`;
  o.textAlign = "center";
  o.textBaseline = "middle";
  o.fillStyle = "#fff";
  lines.forEach((l, i) =>
    o.fillText(l, W / 2, H * (stage === 2 ? 0.37 : 0.48) + (i - (lines.length - 1) / 2) * fs * 1.15),
  );
  const data = o.getImageData(0, 0, w, h).data,
    pts = [],
    step = 2;
  for (let y = 0; y < h; y += step)
    for (let x = 0; x < w; x += step)
      if (data[(y * w + x) * 4 + 3] > 128) pts.push(x, y);
  const n = pts.length / 2;
  const size = Math.max(5, Math.min(FS, fs * 0.075));
  // 部分洗牌：每個文字點最多分配給一個符號
  const idx = Array.from({ length: n }, (_, i) => i);
  const points = P.map((_, i) => {
    let k;
    if (i < n) {
      const j = i + ((R() * (n - i)) | 0);
      [idx[i], idx[j]] = [idx[j], idx[i]];
      k = idx[i];
    } else k = (R() * n) | 0;
    return {
      x: (pts[k * 2] ?? W / 2) + (R() - 0.5) * step - size * 0.3,
      y: (pts[k * 2 + 1] ?? H / 2) + (R() - 0.5) * step - size * 0.5,
    };
  });
  return { points, size };
}
let targets = [];
function resize() {
  fit();
  targets = messages.map((entry, index) => buildTargets(entry, index + 1));
}
resize();
addEventListener("resize", resize);

const t0 = performance.now();
const BUILD = 3;
const MORPH = matchMedia("(prefers-reduced-motion: reduce)").matches ? 0.01 : 2.4;
let stage = 0;
let morphStart = t0;
let morphing = false;

function advance() {
  if (morphing || stage === messages.length) return;
  stage++;
  morphStart = performance.now();
  morphing = true;
  advanceButton.hidden = true;
  wishForm.hidden = true;
  message.textContent = messages[stage - 1].text;
}

cv.addEventListener("click", () => {
  if (stage < 2) advance();
});
advanceButton.addEventListener("click", advance);
wishForm.addEventListener("submit", (event) => {
  event.preventDefault();
  if (stage !== 2 || morphing || !wishInput.value.trim()) return;
  wishInput.value = "";
  advance();
});
const ease = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
function frame(now) {
  const T = (now - t0) / 1000,
    prog = stage ? 1 : Math.min(1, T / BUILD),
    M = stage ? Math.min(1, Math.max(0, (now - morphStart) / (MORPH * 1000))) : 0,
    em = ease(M);
  if (morphing && M === 1) {
    morphing = false;
    if (stage === 1) {
      advanceButton.hidden = false;
    } else if (stage === 2) {
      wishForm.hidden = false;
      wishInput.focus();
    } else if (stage === messages.length) {
      const homeLink = document.getElementById("home-link");
      homeLink.hidden = false;
      homeLink.focus();
    }
  }
  const ang = T * 0.55;
  const target = targets[stage - 1];
  const previous = targets[stage - 2];
  g.setTransform(D, 0, 0, D, 0, 0);
  g.globalAlpha = 1;
  g.fillStyle = "#0a0a0c";
  g.fillRect(0, 0, W, H);
  // soft glow blobs
  [
    [0.1, 0.08, "91,140,255"],
    [0.92, 0.14, "160,170,255"],
  ].forEach(([x, y, c]) => {
    const gr = g.createRadialGradient(W * x, H * y, 0, W * x, H * y, W * 0.35);
    gr.addColorStop(0, `rgba(${c},.16)`);
    gr.addColorStop(1, `rgba(${c},0)`);
    g.fillStyle = gr;
    g.fillRect(0, 0, W, H);
  });
  g.font = FONT(FS);
  g.fillStyle = "#9aa";
  BS.forEach((s) => {
    g.globalAlpha = 0.25 + 0.25 * Math.sin(T * 2 + s.p);
    g.fillText(s.c, s.x * W, s.y * H);
  });
  // 3D points
  depth.fill(1e9);
  chB.fill(undefined);
  const fly = [];
  const c = Math.cos(ang),
    s = Math.sin(ang),
    unit = Math.min(H * 0.3, W * 0.42),
    bx = W / 2,
    by = H * 0.78;
  for (const [i, p] of P.entries()) {
    if (p.t > prog) continue;
    const x = p.x * c + p.z * s,
      z = -p.x * s + p.z * c,
      k = 3.2 / (3.2 + z);
    const sx = bx + x * unit * k,
      sy = by - p.y * unit * k + z * unit * 0.16;
    let a = 0.5 + 0.5 * (1 - (z + 1) / 2);
    if (p.tw) a *= 0.65 + 0.35 * Math.sin(T * 3 + p.tw);
    if (p.t > prog - 0.03) a *= 0.5;
    // 已經出發的符號：離開樹，飛向文字位置
    const lm = M > 0 ? Math.min(1, Math.max(0, (M - p.d) / 0.6)) : 0;
    if (previous || lm > 0) {
      const origin = previous?.points[i];
      fly.push(p, origin?.x ?? sx, origin?.y ?? sy, previous ? 0.95 : a, ease(lm), target.points[i]);
      continue;
    }
    const ci = (sx / CW) | 0,
      ri = (sy / CH) | 0;
    if (ci < 0 || ri < 0 || ci >= cols || ri >= rows) continue;
    const idx = ri * cols + ci;
    if (z < depth[idx]) {
      depth[idx] = z;
      chB[idx] = p.ch;
      colB[idx] = p.col;
      alB[idx] = a;
    }
  }
  for (let i = 0; i < chB.length; i++) {
    const ch = chB[i];
    if (!ch) continue;
    g.globalAlpha = Math.min(1, alB[i]);
    g.fillStyle = colB[i];
    g.fillText(ch, (i % cols) * CW, ((i / cols) | 0) * CH);
  }
  // 飛行中 / 已排成文字的符號
  if (fly.length) {
    const startSize = previous?.size ?? FS;
    g.font = FONT((startSize + (target.size - startSize) * em).toFixed(1));
    for (let i = 0; i < fly.length; i += 6) {
      const p = fly[i],
        sx = fly[i + 1],
        sy = fly[i + 2],
        a = fly[i + 3],
        e = fly[i + 4],
        point = fly[i + 5],
        dx = point.x - sx,
        dy = point.y - sy,
        b = Math.sin(Math.PI * e);
      const x = sx + dx * e - dy * p.sw * b + p.ox * W * b,
        y = sy + dy * e + dx * p.sw * b + p.oy * H * b;
      const shimmer = 1 - 0.15 * e * (0.5 + 0.5 * Math.sin(T * 2.5 + p.sh));
      g.globalAlpha = Math.min(1, (a * (1 - e) + 0.95 * e) * shimmer);
      g.fillStyle = p.fl && e > 0.3 ? "#e6e6ea" : p.col;
      g.fillText(p.ch, x, y);
    }
    g.font = FONT(FS);
  }
  // snow
  g.fillStyle = "#fff";
  SN.forEach((f) => {
    const y = (f.y + T * f.v) % 1,
      x = f.x + Math.sin(T * 0.8 + f.p) * 0.015;
    g.globalAlpha = 0.55;
    g.fillText(f.c, x * W, y * H);
  });
  g.globalAlpha = 1;
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
