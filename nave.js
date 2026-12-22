"use strict";
/* The background: a Gothic nave in one-point perspective, drawn to fit the window. Each bay is a wall with a pointed arch cut
   through it; the nearest is darkest and the far end is lightest. Colours come from --stone and --shade in style.css. */
(() => {
  const host = document.getElementById("nave"); if (!host) return;
  const f = n => n.toFixed(1);
  // pointed arch: foot at (x ± hw, y1), springing at ys, rising h
  const arch = (x, hw, y1, ys, h) => { const R = f((hw * hw + h * h) / (2 * hw)); return `M${f(x - hw)} ${f(y1)}V${f(ys)}A${R} ${R} 0 0 1 ${f(x)} ${f(ys - h)}A${R} ${R} 0 0 1 ${f(x + hw)} ${f(ys)}V${f(y1)}Z`; };
  function draw() {
    const W = innerWidth, H = host.clientHeight, cx = W / 2, vy = H * .66, N = 7, q = .745;
    const A = W / 2 - Math.max(12, W * .035), rise = 1.22, B = Math.max(.62 * A, vy - rise * A + H * .05), C = H * 1.03 - vy;
    const bay = k => { const s = Math.pow(q, k); return { s, hw: A * s, spring: vy - B * s, floor: vy + C * s, h: A * rise * s }; };
    const tone = k => `--t:${Math.round(100 * Math.pow(1 - k / N, 1.25))}%`;
    let o = "";
    // far end: a small rose over three lancets
    const e = bay(N - 1), r = e.hw * .46, ry = e.spring - e.h * .12;
    const glass = ["#f3b62f", "#e42c40", "#4b9cf7", "#9560e6", "#2fa862"];
    let end = `<circle cx="${f(cx)}" cy="${f(ry)}" r="${f(r)}" fill="#1b3f94"/>`;
    for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6; end += `<circle cx="${f(cx + r * .7 * Math.cos(a))}" cy="${f(ry + r * .7 * Math.sin(a))}" r="${f(r * .15)}" fill="${glass[i % 5]}"/>`; }
    end += `<circle cx="${f(cx)}" cy="${f(ry)}" r="${f(r * .3)}" fill="${glass[0]}"/>`;
    for (let i = -1; i < 2; i++) end += `<path d="${arch(cx + i * e.hw * .5, e.hw * .17, vy + (e.floor - vy) * .2, ry + r * 1.65, e.hw * .34)}" fill="${glass[i + 2]}"/>`;
    o += `<g class="end">${end}</g>`;
    for (let k = N - 1; k >= 0; k--) {
      const b = bay(k), p = k ? bay(k - 1) : null, t = tone(k);
      o += `<path class="wall" style="${t}" fill-rule="evenodd" d="M-20-20H${W + 20}V${f(b.floor)}H-20Z${arch(cx, b.hw, b.floor + 2, b.spring, b.h)}"/>`;
      const u = b.hw * .032;
      o += `<g class="rib" style="${t}" stroke-width="${f(Math.max(.7, 2.1 * b.s))}">` + [1, 2.2, 3.8].map(m => `<path d="${arch(cx, b.hw + u * m, b.floor, b.spring, b.h + u * m * 1.25).slice(0, -1)}"/>`).join("") + `</g>`;
      for (const d of [-1, 1]) {   // capital and base of the clustered pier
        const x = cx + d * b.hw, w = u * 5.2, c = u * 2.2;
        o += `<path class="cap" style="${t}" d="M${f(x - d * c * .7)} ${f(b.spring)}H${f(x + d * w)}V${f(b.spring + c)}H${f(x)}Z M${f(x)} ${f(b.floor - c * 1.6)}H${f(x + d * w)}V${f(b.floor)}H${f(x - d * c * .8)}Z"/>`;
      }
      if (p) for (const d of [-1, 1]) {   // side wall seen between this bay and the nearer one: arcade, gallery, clerestory
        const w = p.hw - b.hw, x = cx + d * (b.hw + w * .56), s = (b.s + p.s) / 2, y = m => vy - B * s * m;
        o += `<path class="void" style="${t}" d="${arch(x, w * .26, vy + C * s * .96, y(.22), w * .62)}"/>`;
        for (let i = -1; i < 2; i++) o += `<path class="void" style="${t}" d="${arch(x + i * w * .17, w * .058, y(.5), y(.62), w * .15)}"/>`;
        o += `<path class="void" style="${t}" d="${arch(x, w * .17, y(.76), y(1.02), w * .42)}"/><path class="pane-far" d="${arch(x, w * .12, y(.785), y(1.02), w * .33)}" fill="${glass[(k + (d > 0 ? 2 : 0)) % 5]}"/>`;
      }
      if (p) {   // ribbed vault between the two arches
        const by = (b.spring - b.h + p.spring - p.h) / 2;
        o += `<g class="rib" style="${t}" stroke-width="${f(Math.max(.8, 2.4 * b.s))}">` + [-1, 1].map(d =>
          `<path d="M${f(cx + d * p.hw)} ${f(p.spring)}Q${f(cx + d * p.hw * .82)} ${f(by + (p.spring - by) * .2)} ${f(cx)} ${f(by)}"/><path d="M${f(cx + d * b.hw)} ${f(b.spring)}Q${f(cx + d * b.hw * .9)} ${f(by + (b.spring - by) * .12)} ${f(cx)} ${f(by)}"/>`).join("") + `</g>`;
      }
    }
    const a = bay(0), z = bay(N - 1); let floor = `<defs><linearGradient id="nf" x1="0" y1="0" x2="0" y2="1"><stop offset="0" class="f0"/><stop offset="1" class="f1"/></linearGradient></defs><rect x="0" y="${f(z.floor - 2)}" width="${W}" height="${f(H - z.floor + 4)}" fill="url(#nf)"/><g class="rib" stroke-width="1">`;
    for (let i = -7; i <= 7; i++) floor += `<path d="M${f(cx + i * z.hw * .36)} ${f(z.floor)}L${f(cx + i * a.hw * .36)} ${f(a.floor)}"/>`;
    floor += "</g>";
    host.innerHTML = `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" aria-hidden="true">${floor}${o}</svg>`;
  }
  let last = 0;
  const fit = () => { if (innerWidth !== last) { last = innerWidth; draw(); } };   // width only: phone toolbars change the height constantly
  fit(); addEventListener("resize", fit);
})();
