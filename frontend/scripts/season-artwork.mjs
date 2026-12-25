// Draws the bundled festival artwork: node frontend/scripts/season-artwork.mjs
// Each festival gets a bottom scene (repeats sideways), a background tile and a
// small heading motif. The ground colour matches the preset's footer exactly.
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { THEME_PRESETS, mixColors as mix } from '../../shared/seasonalThemes.js';
const W = 1440, H = 220, TILE = 480, WHITE = '#ffffff';
let seed = 1;
const random = (min = 0, max = 1) => { seed = (seed * 16807) % 2147483647; return min + (max - min) * (seed / 2147483647); };
const n = v => Number(v.toFixed(1));
const g = (x, y, body, scale = 1, turn = 0) => `<g transform="translate(${n(x)} ${n(y)})${turn ? ` rotate(${n(turn)})` : ''}${scale !== 1 ? ` scale(${Number(scale.toFixed(2))})` : ''}">${body}</g>`;
const circle = (x, y, r, fill, extra = '') => `<circle cx="${n(x)}" cy="${n(y)}" r="${n(r)}" fill="${fill}"${extra}/>`;
const path = (d, fill, extra = '') => `<path d="${d}" fill="${fill}"${extra}/>`;
const line = (d, stroke, width = 2, extra = '') => `<path d="${d}" fill="none" stroke="${stroke}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"${extra}/>`;
const rect = (x, y, w, h, fill, extra = '') => `<rect x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}" fill="${fill}"${extra}/>`;
const alpha = value => ` opacity="${value}"`;
const ring = (count, radius, draw, from = 0, to = 360) => Array.from({ length: count }, (_, i) => { const a = from + (to - from) * i / (to - from === 360 ? count : count - 1); return `<g transform="rotate(${n(a)}) translate(0 ${-radius})">${draw(i)}</g>`; }).join('');
// Waves complete whole cycles across the tile, so left and right edges meet.
const wave = (base, height, cycles, fill, phase = 0, width = W, bottom = H) => { const pts = Array.from({ length: 49 }, (_, i) => `${n(width * i / 48)} ${n(base + Math.sin(phase + Math.PI * 2 * cycles * i / 48) * height)}`); return path(`M0 ${bottom} L${pts.join(' L')} L${width} ${bottom}Z`, fill); };
const wrap = (x, y, body, scale, turn, margin = 130) => g(x, y, body, scale, turn) + (x < margin ? g(x + W, y, body, scale, turn) : '') + (x > W - margin ? g(x - W, y, body, scale, turn) : '');

const petal = (w, h) => `M0 0C${-w} ${-h * .35} ${-w * .7} ${-h * .8} 0 ${-h}C${w * .7} ${-h * .8} ${w} ${-h * .35} 0 0Z`;
const star4 = r => `M0 ${-r}Q${n(r * .16)} ${n(-r * .16)} ${r} 0Q${n(r * .16)} ${n(r * .16)} 0 ${r}Q${n(-r * .16)} ${n(r * .16)} ${-r} 0Q${n(-r * .16)} ${n(-r * .16)} 0 ${-r}Z`;
const crescent = r => `M${n(r * .35)} ${-r}A${r} ${r} 0 1 0 ${n(r * .95)} ${n(r * .35)}A${n(r * .8)} ${n(r * .8)} 0 1 1 ${n(r * .35)} ${-r}Z`;
const marigold = (r, a, b) => ring(12, r * .62, () => circle(0, 0, r * .34, a)) + ring(8, r * .32, () => circle(0, 0, r * .32, b)) + circle(0, 0, r * .28, a);
const diya = (bowl, trim, flame) => circle(0, -36, 34, flame, alpha(.13)) + circle(0, -36, 21, flame, alpha(.2)) + path('M0 -62C-15 -42 -12 -24 0 -22C12 -24 15 -42 0 -62Z', flame) + path('M0 -48C-7 -38 -5 -26 0 -25C5 -26 7 -38 0 -48Z', '#fff4c9') + path('M-38 -22Q0 -12 38 -22Q32 6 0 8Q-32 6 -38 -22Z', bowl) + line('M-36 -20Q0 -10 36 -20', trim, 3.5) + [-20, -10, 0, 10, 20].map(x => circle(x, -5 - Math.abs(x) * .12, 2.3, trim)).join('');
const pine = (dark, light, snow) => rect(-4, -10, 8, 12, '#6b4630') + [[34, -8, 42], [27, -38, 38], [19, -66, 34]].map(([w, y, h]) => path(`M0 ${y - h}L${w} ${y}Q0 ${y + 9} ${-w} ${y}Z`, dark) + path(`M0 ${y - h}L${w} ${y}Q${w * .5} ${y + 5} ${w * .2} ${y + 4}Z`, light, alpha(.55)) + path(`M0 ${y - h}L${n(w * .42)} ${n(y - h * .58)}Q${n(w * .2)} ${n(y - h * .42)} 0 ${n(y - h * .56)}Q${n(-w * .2)} ${n(y - h * .42)} ${n(-w * .42)} ${n(y - h * .58)}Z`, snow)).join('');
const snowflake = (r, color, width = 2) => ring(6, 0, () => line(`M0 0V${-r}M0 ${n(-r * .55)}L${n(-r * .26)} ${n(-r * .82)}M0 ${n(-r * .55)}L${n(r * .26)} ${n(-r * .82)}`, color, width));
const kite = (a, b, c) => path('M0 -40L28 0L0 46L-28 0Z', a) + path('M0 -40L28 0H-28Z', b) + path('M0 46L-13 22H13Z', c) + line('M0 -40V46M-28 0Q0 -16 28 0', WHITE, 1.6, alpha(.8));
const splash = (color, r) => { const d = Array.from({ length: 16 }, (_, i) => { const a = i / 16 * Math.PI * 2, k = r * (i % 3 === 1 ? random(1.05, 1.4) : random(.6, .95)); return [Math.cos(a) * k, Math.sin(a) * k]; }); const mid = (p, q) => `${n((p[0] + q[0]) / 2)} ${n((p[1] + q[1]) / 2)}`; return path(`M${mid(d[15], d[0])}${d.map((p, i) => `Q${n(p[0])} ${n(p[1])} ${mid(p, d[(i + 1) % 16])}`).join('')}Z`, color) + Array.from({ length: 7 }, () => { const a = random(0, 6.28), k = r * random(1.2, 1.6); return circle(Math.cos(a) * k, Math.sin(a) * k, random(1.5, r * .12 + 1.5), color); }).join(''); };
const burst = (r, a, b) => ring(16, 0, i => line(`M0 ${n(-r * .28)}V${n(-r * (i % 2 ? .7 : .92))}`, i % 2 ? b : a, 2.4) + circle(0, -r * (i % 2 ? .8 : 1.04), i % 2 ? 2 : 3, i % 2 ? b : a));
const lotus = (a, b, c) => [-64, 64, -36, 36].map((t, i) => `<g transform="rotate(${t})">${path(petal(15, 44), i < 2 ? a : b)}</g>`).join('') + path(petal(17, 50), c) + path('M-34 0Q0 12 34 0Q0 -8 -34 0Z', a);
const rakhi = (main, gold, r) => ring(16, r * .72, i => path(petal(r * .2, r * .46), i % 2 ? gold : main)) + circle(0, 0, r * .76, main) + ring(18, r * .64, () => circle(0, 0, r * .07, gold)) + circle(0, 0, r * .5, gold) + ring(8, r * .12, () => path(petal(r * .12, r * .32), main)) + circle(0, 0, r * .15, WHITE);
const lantern = (body, gold) => line('M0 -52V-38', gold, 2.5) + path('M-9 -32L0 -40L9 -32Z', gold) + path('M-10 -31H10L19 -12L11 14H-11L-19 -12Z', body) + path('M0 -27C-9 -14 -7 4 0 9C7 4 9 -14 0 -27Z', '#ffe9ad') + line('M-10 -31L-19 -12L-11 14M10 -31L19 -12L11 14M-19 -12H19', gold, 2) + path('M-8 15H8L4 22H-4Z', gold) + line('M0 22V34', gold, 2);

const scenes = {
  diwali: c => { let out = '';
    for (const [x, r] of [[180, 96], [540, 126], [900, 96], [1260, 126]]) out += g(x, 180, circle(0, 0, r * 1.02, c.highlight, alpha(.14)) + ring(25, r * .72, i => path(petal(r * .11, r * .3), i % 2 ? c.highlight : c.main), -96, 96) + circle(0, 0, r * .7, mix(c.main, c.footer, .35)) + ring(21, r * .6, () => circle(0, 0, r * .035, '#ffd97a'), -94, 94) + ring(15, r * .3, i => path(petal(r * .08, r * .25), i % 2 ? '#ffd97a' : '#f0702f'), -92, 92) + circle(0, 0, r * .28, c.highlight));
    out += path(`M0 178H${W}V${H}H0Z`, c.footer) + rect(0, 178, W, 4, c.highlight);
    for (let x = 60; x < W; x += 120) out += g(x, 178, diya(x % 240 === 60 ? '#b4552d' : mix(c.main, '#d0532f', .45), '#ffd97a', '#ffb02e'), x % 240 === 60 ? 1 : .82);
    for (let x = 0; x <= W; x += 120) out += g(x, 180, marigold(13, '#f28c1e', '#ffc13b'));
    return out; },
  holi: c => { const colors = ['#e91e78', '#ffb400', '#00a7a0', '#7b3fd3', '#3fae49', '#ff6d2e']; let out = '';
    for (let i = 0; i < 16; i++) out += wrap(i * 90 + random(0, 40), random(60, 150), splash(colors[i % 6], random(26, 50)), 1, 0, 90).replace(/<g /g, `<g opacity="${i % 2 ? .5 : .8}" `);
    out += wave(176, 9, 3, mix(c.footer, c.main, .42)) + wave(188, 7, 2, c.footer, 1.2);
    for (const [i, x] of [90, 300, 470, 700, 880, 1090, 1310].entries()) { const color = colors[i % 6], s = i % 2 ? .8 : 1; out += g(x, 192, path('M-64 0Q-30 -20 -8 -66Q0 -76 8 -66Q30 -20 64 0Z', color) + path('M8 -66Q30 -20 64 0H14Q18 -34 8 -66Z', mix(color, BLACK, .16)) + path('M-78 -2H78Q70 15 48 17H-48Q-70 15 -78 -2Z', '#e3a93c') + line('M-72 4Q0 12 72 4', '#fff0bf', 2.5), s); }
    for (let i = 0; i < 70; i++) out += circle(random(8, W - 8), random(14, 150), random(1.5, 5), colors[i % 6], alpha(.85));
    return out; },
  eid: c => { const far = mix(c.footer, '#8fc9b4', .52), mid = mix(c.footer, c.main, .7), dome = (w, h, fill) => path(`M${-w} 0C${-w * 1.18} ${-h * .5} ${-w * .3} ${-h * .72} 0 ${-h}C${w * .3} ${-h * .72} ${w * 1.18} ${-h * .5} ${w} 0Z`, fill) + line(`M0 ${-h}V${-h - 12}`, c.highlight, 2.5) + g(1, -h - 18, path(crescent(6), c.highlight));
    const minaret = (h, fill) => rect(-8, -h, 16, h + 40, fill) + rect(-13, -h * .62, 26, 6, c.highlight) + rect(-13, -h, 26, 6, c.highlight) + g(0, -h, dome(9, 24, fill));
    const arch = (w, h, fill) => path(`M${-w} 0V${-h * .55}Q${-w} ${-h * .8} 0 ${-h}Q${w} ${-h * .8} ${w} ${-h * .55}V0Z`, fill);
    let out = '';
    for (const x of [250, 970]) out += g(x, 74, circle(0, 0, 60, c.highlight, alpha(.1)) + path(crescent(40), c.highlight));
    for (let i = 0; i < 34; i++) out += g(random(20, W - 20), random(14, 120), path(star4(random(4, 9)), c.highlight, alpha(random(.4, .95).toFixed(2))));
    for (const x of [0, 360, 720, 1080]) out += wrap(x, 170, rect(-70, -34, 140, 70, far) + g(0, -34, dome(38, 52, far)) + g(-88, 0, minaret(72, far)) + g(88, 0, minaret(72, far)), 1, 0, 130);
    for (const x of [540, 1260]) out += g(x, 186, rect(-124, -52, 248, 90, mid) + g(0, -52, dome(52, 76, mid)) + g(-86, -52, dome(24, 34, mid)) + g(86, -52, dome(24, 34, mid)) + g(-142, 0, minaret(124, mid)) + g(142, 0, minaret(124, mid)) + [-88, -44, 0, 44, 88].map(a => g(a, 0, arch(a ? 13 : 19, a ? 34 : 46, '#ffe2a0'))).join(''));
    out += wave(188, 4, 4, c.footer);
    for (const x of [180, 900]) out += g(x, 186, [-46, 0, 46].map((a, i) => g(a, i === 1 ? -44 : -34, lantern(i === 1 ? c.main : mix(c.highlight, c.main, .3), c.highlight), i === 1 ? 1 : .78)).join(''));
    return out; },
  christmas: c => { const house = (wall, roof) => rect(-36, -44, 72, 50, wall) + path('M-48 -40L0 -84L48 -40Z', roof) + path('M-50 -38L0 -86L50 -38L40 -38Q32 -48 22 -48Q12 -58 0 -66Q-12 -58 -22 -48Q-32 -48 -40 -38Z', WHITE) + rect(20, -84, 12, 24, '#8d4a3a') + rect(18, -88, 16, 6, WHITE) + rect(-26, -32, 18, 18, '#ffd777') + rect(10, -32, 18, 18, '#ffd777') + line('M-17 -32V-14M-26 -23H-8M19 -32V-14M10 -23H28', wall, 2) + rect(-7, -24, 14, 28, '#6b3227');
    const snowman = circle(0, -16, 19, WHITE) + circle(0, -44, 13, WHITE) + rect(-12, -64, 24, 4, '#2b3440') + rect(-8, -78, 16, 16, '#2b3440') + circle(-4, -46, 1.7, '#2b3440') + circle(4, -46, 1.7, '#2b3440') + path('M0 -43L11 -40L0 -39Z', '#f08a34') + line('M-11 -33Q0 -27 11 -33M7 -31L11 -17', c.main, 5) + circle(0, -20, 1.8, '#2b3440') + circle(0, -11, 1.8, '#2b3440');
    let out = wave(140, 14, 2, '#d3e6e8') ;
    for (let i = 0; i < 18; i++) out += wrap(i * 80 + 20, 150 + random(-6, 8), pine('#7fae9f', '#9cc4b6', '#eef7f7'), random(.5, .78));
    out += wave(164, 10, 3, '#e8f3f5', 1.5);
    for (const [x, s] of [[70, 1.05], [140, .8], [400, .9], [470, 1.15], [545, .85], [800, 1.05], [870, .8], [1110, 1.15], [1185, .85], [1385, .95]]) out += wrap(x, 178, pine('#1f6a49', '#3c8f68', WHITE), s);
    out += g(270, 182, house('#c5523f', '#7d2f2a')) + g(670, 184, house('#d8954a', '#8c4b2b'), .92) + g(1000, 182, house('#4e7f92', '#2f5263')) + g(350, 190, snowman) + g(1280, 190, house('#c5523f', '#7d2f2a'), .86) + g(935, 192, snowman, .8);
    out += wave(188, 5, 4, WHITE, .4) + wave(203, 5, 3, c.footer, 2);
    for (let i = 0; i < 60; i++) out += circle(random(4, W - 4), random(6, 120), random(1.2, 3.4), '#a9c9d3', alpha(.8));
    return out; },
  newyear: c => { const far = mix(c.footer, '#8b93d8', .5), near = mix(c.footer, c.main, .42); let out = '';
    for (const [x, y, r, a, b] of [[150, 66, 46, c.highlight, '#e4568a'], [400, 48, 36, '#4aa8d8', c.highlight], [640, 78, 50, '#e4568a', '#ffcf5c'], [900, 52, 40, c.highlight, '#6f78e0'], [1130, 74, 48, '#4aa8d8', '#e4568a'], [1340, 50, 36, '#ffcf5c', '#6f78e0']]) out += g(x, y, circle(0, 0, r, a, alpha(.1)) + burst(r, a, b));
    for (let x = 0; x < W; x += 48) { const h = random(38, 92); out += rect(x, 190 - h, 49, h, far); }
    for (let x = 0; x < W; x += 72) { const h = random(34, 100), w = 60; out += rect(x + 6, 194 - h, w, h, near) + (h > 70 ? rect(x + 33, 180 - h, 4, 16, near) : ''); for (let y = 194 - h + 9; y < 184; y += 13) for (let k = 0; k < 4; k++) if (random() > .36) out += rect(x + 13 + k * 13, y, 6, 7, random() > .3 ? '#ffd97a' : '#a9b4ff', alpha(.9)); }
    return out + rect(0, 186, W, H - 186, c.footer) + rect(0, 186, W, 3, c.highlight); },
  independence: c => { const far = '#e7b98d', wall = '#a8431f', shade = '#8a3318';
    const chhatri = path('M-18 0V-20H-13V0ZM13 0V-20H18V0ZM-2.5 0V-20H2.5V0Z', shade) + rect(-22, -24, 44, 5, wall) + path('M-19 -24C-20 -42 -5 -42 0 -52C5 -42 20 -42 19 -24Z', '#efab62') + line('M0 -52V-60', c.highlight, 2.5);
    const tower = rect(-32, -86, 64, 96, wall) + rect(-37, -90, 74, 7, shade) + rect(-37, -50, 74, 5, shade) + g(0, -90, chhatri) + path('M-10 0V-22Q-10 -34 0 -38Q10 -34 10 -22V0Z', shade);
    let out = wave(150, 12, 3, far, .6);
    for (const [x, y, s, t, a, b, k] of [[110, 66, .9, -18, '#ff8a1f', '#ffa94d', c.highlight], [330, 48, .7, 14, WHITE, c.footer, '#ff8a1f'], [560, 74, .85, -10, c.highlight, '#34a568', '#ff8a1f'], [800, 50, .75, 20, '#ff8a1f', WHITE, c.highlight], [1010, 72, .9, -16, c.footer, '#34558c', '#ff8a1f'], [1290, 52, .8, 12, c.highlight, WHITE, '#ff8a1f']]) out += line(`M${x} ${y + 34}Q${x + t * 3} ${y + 80} ${x - t} 190`, '#9a7a62', 1.4, alpha(.7)) + g(x, y, kite(a, b, k), s, t);
    out += rect(0, 146, W, 50, wall); for (let x = 0; x < W; x += 24) out += path(`M${x + 2} 147V137Q${x + 11} 126 ${x + 20} 137V147Z`, wall);
    for (let x = 60; x < W; x += 60) out += path(`M${x - 9} 190V170Q${x} 158 ${x + 9} 170V190Z`, shade);
    for (const x of [230, 700, 1170]) out += g(x, 190, tower);
    for (let x = 0; x < W; x += 36) out += path(`M${x} 151H${x + 36}L${x + 18} 170Z`, ['#ff8a1f', WHITE, '#1f9a57'][(x / 36) % 3 | 0], alpha(.95));
    return out + rect(0, 190, W, H - 190, c.footer) + rect(0, 189, W, 4, '#ff8a1f'); },
  republic: c => { const ribbon = (y, color, width) => { const pts = Array.from({ length: 73 }, (_, i) => `${i * 20} ${n(y + Math.sin(i / 72 * Math.PI * 4) * 22)}`); return line(`M${pts.join('L')}`, color, width).replace(/stroke-linecap="round"/, ''); };
    const stone = '#d9b27c', dark = '#b98d55', gate = rect(-78, -120, 156, 130, stone) + rect(-88, -128, 176, 9, dark) + rect(-60, -140, 120, 13, stone) + rect(-66, -145, 132, 6, dark) + path('M-32 10V-54Q-32 -90 0 -92Q32 -90 32 -54V10Z', '#fff5e3') + path('M-63 10V-28Q-63 -42 -53 -43Q-43 -42 -43 -28V10ZM43 10V-28Q43 -42 53 -43Q63 -42 63 -28V10Z', dark) + rect(-78, -104, 156, 4, dark) + line('M-32 -54H-78M32 -54H78', dark, 3);
    const tree = (s) => g(0, 0, rect(-3, -22, 6, 26, '#7a5637') + circle(0, -40, 22, '#3f8f5a') + circle(-14, -28, 15, '#347a4c') + circle(14, -28, 15, '#4ea06a'), s);
    let out = ribbon(66, '#ff9330', 15) + ribbon(81, '#ffffff', 15) + ribbon(96, '#1f9a57', 15);
    out += wave(168, 5, 2, '#9fcfa8');
    for (const [x, s] of [[40, 1.1], [120, .8], [205, 1], [560, 1], [640, .75], [720, 1.15], [800, .8], [880, 1], [1240, 1], [1320, .8], [1400, 1.1]]) out += wrap(x, 178, tree(s));
    out += g(380, 184, gate) + g(1060, 184, gate);
    out += wave(188, 3, 4, c.footer);
    for (let x = 24, i = 0; x < W; x += 48, i++) out += g(x, 191, marigold(12, ['#ff8a1f', '#fff8ec', '#ffb429'][i % 3], ['#ffb04d', '#ffe9b8', '#ffd45e'][i % 3]));
    return out; },
  raksha: c => { const rope = x => 82 + Math.sin(x / W * Math.PI * 8) * 24; let out = ''; const d = `M${Array.from({ length: 145 }, (_, i) => `${i * 10} ${n(rope(i * 10))}`).join('L')}`;
    out += line(d, c.main, 7) + line(d, c.highlight, 3, ' stroke-dasharray="10 9"');
    for (let x = 0; x < W; x += 30) out += circle(x + 15, rope(x + 15), 4.5, x % 60 ? '#e8739a' : c.highlight);
    for (const [x, r] of [[180, 44], [540, 54], [900, 44], [1260, 54]]) out += g(x, rope(x), circle(0, 0, r * 1.25, c.highlight, alpha(.13)) + rakhi(c.main, c.highlight, r)) ;
    for (const x of [360, 720, 1080]) out += g(x, rope(x), circle(0, 0, 8, c.highlight) + path('M-6 6H6L11 40H-11Z', '#e8739a') + line('M-5 12L-7 38M0 12V38M5 12L7 38', c.main, 1.8));
    out += wave(178, 6, 3, mix(c.main, '#ffc4d2', .55)) + wave(190, 5, 2, c.footer, 1);
    for (const [i, x] of [60, 250, 430, 610, 800, 980, 1160, 1370].entries()) out += wrap(x, 194, path('M-52 4Q-26 -10 0 4Q26 -10 52 4Q26 14 0 6Q-26 14 -52 4Z', '#3f8f6b') + lotus('#d95f88', '#ef8fae', '#ffc9d8'), i % 2 ? .8 : 1.08);
    return out; },
};
const BLACK = '#000000';
const motifs = {
  diwali: c => g(24, 40, diya('#b4552d', '#ffd97a', '#ffab22'), .56), holi: c => g(18, 20, splash('#e91e78', 13)) + g(32, 30, splash('#00a7a0', 9)) + g(15, 36, splash('#ffb400', 6)),
  eid: c => g(22, 24, path(crescent(18), c.highlight)) + g(34, 17, path(star4(8), c.highlight)), christmas: c => g(24, 45, pine('#1f6a49', '#3c8f68', '#dff0ee'), .43),
  newyear: c => g(24, 24, burst(20, c.highlight, '#e4568a')), independence: c => g(24, 23, kite('#ff8a1f', '#ffa94d', c.highlight), .48, 16),
  republic: c => g(24, 24, ring(24, 9, () => line('M0 0V-9', c.main, 1.4)) + `<circle r="19" fill="none" stroke="${c.main}" stroke-width="3"/>` + circle(0, 0, 5, c.main)), raksha: c => g(24, 24, rakhi(c.main, c.highlight, 19)),
};
const symbols = {
  diwali: c => [diya(c.main, c.highlight, c.highlight), marigold(24, c.highlight, mix(c.highlight, WHITE, .4)), ring(12, 14, i => path(petal(7, 24), i % 2 ? c.main : c.highlight)) + circle(0, 0, 9, c.highlight), path(star4(20), c.highlight)],
  holi: c => ['#e91e78', '#ffb400', '#00a7a0', '#7b3fd3'].map(color => splash(color, 28)),
  eid: c => [path(crescent(28), c.highlight), lantern(c.main, c.highlight), path(star4(20), c.highlight), ring(8, 0, () => path(petal(9, 30), c.main, alpha(.8))) + circle(0, 0, 7, c.highlight)],
  christmas: c => [snowflake(32, '#6fa8b5', 3), pine(c.highlight, c.highlight, '#cfe5dc'), snowflake(22, c.main, 2.6), `<g transform="rotate(-20)">${path('M-16 -4Q0 -38 16 -4Z', c.highlight)}</g><g transform="rotate(20)">${path('M-16 -4Q0 -38 16 -4Z', c.highlight)}</g>` + [-8, 8, 0].map((x, i) => circle(x, i === 2 ? 7 : -3, 7, c.main)).join('')],
  newyear: c => [burst(32, c.highlight, c.main), path(star4(20), c.highlight), burst(24, '#e4568a', c.highlight), circle(0, 0, 13, c.main, alpha(.25)) + line('M-18 14Q0 -20 18 14', c.main, 3)],
  independence: c => [kite('#ff8a1f', '#ffa94d', c.highlight), kite(c.highlight, '#5bbf8a', '#ff8a1f'), kite(c.footer, '#5b7bb0', '#ff8a1f'), path(star4(16), c.main)],
  republic: c => [ring(24, 12, () => line('M0 0V-14', c.main, 1.8)) + `<circle r="28" fill="none" stroke="${c.main}" stroke-width="4"/>` + circle(0, 0, 7, c.main), marigold(22, '#ff8a1f', '#ffc16b'), marigold(18, '#1f9a57', '#8fd0a8'), path(star4(16), c.highlight)],
  raksha: c => [rakhi(c.main, c.highlight, 28), lotus(c.main, '#e8739a', '#f7b1c5'), circle(-14, 0, 5, c.highlight) + circle(0, 0, 8, c.main) + circle(14, 0, 5, c.highlight), path(star4(16), c.highlight)],
};
const spots = [[70, 78, 0], [232, 52, 2], [392, 96, 1], [150, 206, 3], [310, 214, 0], [440, 258, 2], [62, 330, 1], [214, 352, 2], [366, 368, 3], [130, 440, 0], [288, 446, 1]];
const svg = (w, h, body) => `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${body}</svg>\n`;
for (const key of Object.keys(scenes)) {
  const colors = THEME_PRESETS[key].colors, folder = fileURLToPath(new URL(`../public/season/${key}/`, import.meta.url));
  mkdirSync(folder, { recursive: true }); seed = 20261 + key.length * 97;
  writeFileSync(`${folder}bottom.svg`, svg(W, H, scenes[key](colors)));
  writeFileSync(`${folder}motif.svg`, svg(48, 48, motifs[key](colors)));
  const set = symbols[key](colors);
  writeFileSync(`${folder}background.svg`, svg(TILE, TILE, spots.map(([x, y, i], k) => g(x, y, set[i], random(.62, .9), i === 1 || key === 'christmas' ? 0 : random(-22, 22))).join('') + Array.from({ length: 18 }, () => circle(random(10, 470), random(10, 470), random(1.6, 3.6), random() > .5 ? colors.highlight : colors.main)).join('')));
}

// --- Ready stickers and the big festive moments -----------------------------
// Animations inside these pictures are plain CSS, so they also run in an <img>.
const hub = (x, y, name, body) => `<g transform="translate(${x} ${y})"><g class="${name}">${body}</g></g>`;
const deer = (nose = '#5b3a26') => { const coat = '#a5693c', shade = '#8a5430', cream = '#efd9bd', hoof = '#4a2f20';
  const leg = (d, x, y, fill, name) => hub(x, y, name, line(d, fill, 9) + line(d.replace(/^M0 0/, 'M0 0').split('L').slice(-1).map(p => { const [px, py] = p.trim().split(' ').map(Number); return `M${px - 1} ${py - 1}L${px + 5} ${py + 3}`; })[0], hoof, 9));
  return leg('M0 0L-26 24L-52 30', -42, 14, shade, 'kick') + leg('M0 0L26 16L54 8', 40, 14, shade, 'reach')
    + path('M-62 -8C-60 -30 -24 -30 6 -28C30 -26 46 -34 58 -52L80 -44C76 -14 66 16 42 22C16 28 -26 28 -48 20C-60 14 -63 4 -62 -8Z', coat) + path('M-30 23C-6 28 24 28 42 22C30 12 -10 12 -30 23Z', cream) + path('M-60 -12Q-78 -24 -74 -34Q-62 -32 -54 -18Z', cream)
    + leg('M0 0L-22 28L-46 40', -46, 12, coat, 'reach') + leg('M0 0L30 20L56 18', 44, 14, coat, 'kick')
    + line('M66 -76C52 -88 50 -104 56 -118M57 -92L42 -100M55 -104L66 -114M74 -78C72 -92 80 -104 92 -110M76 -92L68 -104M84 -104L98 -100', '#7b5233', 5)
    + path('M54 -48C50 -70 64 -82 80 -76C92 -72 108 -62 114 -54C116 -46 104 -40 94 -42C88 -34 72 -32 54 -48Z', coat) + path('M96 -62C106 -58 114 -52 113 -48C108 -40 98 -42 94 -44Z', cream) + path('M58 -72Q40 -80 36 -68Q46 -58 60 -62Z', shade)
    + circle(84, -62, 3.4, '#2a1a12') + circle(85, -63, 1.1, WHITE) + circle(113, -54, nose === '#e02b34' ? 8 : 5.5, nose) + (nose === '#e02b34' ? circle(113, -54, 16, nose, alpha(.22)) : '')
    + line('M46 -38Q62 -20 76 -26', '#c8242f', 8) + line('M4 -28Q-4 0 6 25', '#c8242f', 7) + [[52, -30], [62, -24], [72, -24]].map(([x, y]) => circle(x, y + 3, 4.2, '#f4c542')).join(''); };
const gift = (box, ribbon) => rect(-22, -22, 44, 40, box, ' rx="3"') + rect(-25, -30, 50, 12, box, ' rx="3"') + rect(-25, -20, 50, 3, '#00000022') + rect(-5, -30, 10, 48, ribbon) + path('M0 -30C-6 -50 -28 -46 -20 -34Q-14 -28 0 -30C14 -28 14 -28 20 -34C28 -46 6 -50 0 -30Z', ribbon);
const sleigh = g(-88, -92, circle(0, 0, 52, '#8a5a34') + path('M-52 0C-56 -40 -20 -58 6 -52C34 -48 56 -24 52 6Z', '#9d6a3f') + line('M-30 -38Q-6 -24 28 -36', '#6d4526', 4)) + g(-126, -132, gift('#2f8f5b', '#f4c542'), .86, -14) + g(-70, -150, gift('#3f7fc4', '#ffffff'), .74, 12) + g(-98, -160, line('M0 40V-8Q0 -26 16 -26Q30 -26 30 -10', WHITE, 9) + line('M0 40V-8Q0 -26 16 -26Q30 -26 30 -10', '#d8303b', 9, ' stroke-dasharray="8 9"').replace('stroke-linecap="round"', 'stroke-linecap="butt"'), .8, -8)
  + path('M-14 6C-22 -50 -10 -92 24 -96C62 -98 78 -54 74 6Z', '#cf2430') + rect(-16, -24, 92, 13, '#2b2024') + rect(20, -27, 20, 19, '#f4c542', ' rx="3"') + rect(26, -21, 8, 7, '#2b2024') + rect(24, -92, 13, 66, WHITE)
  + line('M58 -70Q82 -56 104 -66', '#cf2430', 24) + circle(110, -68, 12, '#2f6b48') + rect(92, -78, 11, 24, WHITE, ' rx="5" transform="rotate(-18 97 -66)"')
  + hub(0, -72, 'wave', line('M0 0Q-26 -14 -30 -52', '#cf2430', 24) + circle(-31, -70, 13, '#2f6b48') + rect(-45, -62, 28, 12, WHITE, ' rx="6"'))
  + circle(34, -118, 27, '#f3c39d') + path('M8 -122C4 -82 24 -62 42 -62C64 -64 72 -90 62 -118C54 -104 46 -108 40 -106C28 -104 18 -108 8 -122Z', WHITE) + path('M36 -108Q48 -116 60 -106Q50 -98 40 -102Q34 -98 24 -102Q28 -110 36 -108Z', '#f3f3f3') + circle(47, -116, 6, '#e79a7c') + circle(39, -121, 3, '#2a1a12') + circle(56, -120, 3, '#2a1a12') + line('M40 -98Q46 -93 52 -98', '#a8434a', 2.5)
  + path('M6 -132C6 -172 42 -178 62 -138L58 -128Z', '#cf2430') + hub(24, -158, 'wave', path('M8 -8C-14 -16 -34 -6 -40 14Q-26 12 -8 10Z', '#cf2430') + circle(-42, 17, 9, WHITE)) + rect(-1, -147, 68, 15, WHITE, ' rx="7.5" transform="rotate(4 34 -139)"')
  + path('M-150 -72C-176 -76 -178 -48 -158 -46C-160 6 -136 46 -76 48H66C112 48 134 14 132 -30C131 -48 154 -54 156 -34C172 -66 116 -76 108 -30C102 -4 74 0 44 -8C6 -18 -24 -16 -60 -18C-104 -22 -100 -68 -150 -72Z', '#b51e2b') + path('M-140 -10C-126 30 -110 40 -76 40H66C100 40 118 20 124 -6C104 18 80 20 40 14C-10 6 -60 16 -100 6C-122 0 -132 -4 -140 -10Z', '#8f1521')
  + line('M-150 -72C-100 -68 -104 -22 -60 -18C-24 -16 6 -18 44 -8C74 0 102 -4 108 -30', '#f4c542', 5) + g(-40, 14, path(star4(15), '#f4c542')) + g(20, 18, path(star4(12), '#f4c542')) + g(-96, 6, path(star4(11), '#f4c542'))
  + line('M-104 48L-112 78M-20 48V78M62 46L70 78', '#d8a02c', 7) + line('M-164 78H112Q168 78 160 34Q156 20 146 28', '#f4c542', 9);
const dust = (count, from, to, height, colors) => Array.from({ length: count }, (_, i) => { const x = random(from, to), near = (x - from) / (to - from); return g(x, height + random(-1, 1) * (14 + 40 * (1 - near)), i % 3 ? circle(0, 0, random(1.4, 3.6), colors[i % colors.length]) : path(star4(random(5, 11)), colors[i % colors.length]), 1); }).map((mark, i) => mark.replace('<g ', `<g class="glint" style="animation-delay:-${n((i % 7) * .13)}s" `)).join('');
const moving = `<style>.kick{animation:kick .3s ease-in-out infinite alternate}.reach{animation:kick .3s ease-in-out -.3s infinite alternate}.wave{animation:wave .42s ease-in-out infinite alternate}.glint{animation:glint .7s ease-in-out infinite alternate}.hop{animation:hop .6s ease-in-out infinite alternate}.roll{animation:roll 1.6s linear infinite}@keyframes kick{from{transform:rotate(-17deg)}to{transform:rotate(17deg)}}@keyframes wave{from{transform:rotate(-9deg)}to{transform:rotate(13deg)}}@keyframes glint{from{opacity:.25}to{opacity:1}}@keyframes hop{from{transform:translateY(-6px)}to{transform:translateY(6px)}}@keyframes roll{to{transform:rotate(360deg)}}</style>`;
const plane = tone => path('M-92 -5C-60 -16 40 -16 96 0C40 12 -60 12 -92 6Z', '#dfe5ec') + path('M-92 2C-40 9 50 8 96 0C40 12 -60 12 -92 6Z', '#aab5c3') + path('M8 2L-46 40H-64L-32 3Z', '#8d9aab') + path('M-58 -8L-92 -42H-76L-34 -11Z', tone) + path('M30 -11Q48 -22 66 -7Z', '#31507c') + path('M-70 3L-92 18H-102L-88 2Z', '#8d9aab');
const trail = (id, color, y, x) => `<linearGradient id="${id}"><stop offset="0" stop-color="${color}" stop-opacity="0"/><stop offset=".45" stop-color="${color}" stop-opacity=".75"/><stop offset="1" stop-color="${color}"/></linearGradient><path d="M0 ${y - 34}Q${x / 2} ${y - 26} ${x} ${y - 4}V${y + 5}Q${x / 2} ${y + 26} 0 ${y + 34}Z" fill="url(#${id})"/>${Array.from({ length: 16 }, (_, i) => circle(x * (.2 + i * .048), y + (i % 2 ? 1 : -1) * (24 - i * 1.3), 20 - i, color, alpha(n(.16 + i * .028)))).join('')}`;
const tail = (color, second) => line('M0 46C-30 80 -60 60 -92 92S-150 90 -186 126', color, 3) + [[-32, 68, 20], [-70, 76, -16], [-108, 96, 20], [-146, 98, -10], [-180, 122, 24]].map(([x, y, t], i) => g(x, y, path('M0 0L-15 -9V9ZM0 0L15 -9V9Z', i % 2 ? color : second), 1, t)).join('');
const christmas = THEME_PRESETS.christmas.colors, dusk = THEME_PRESETS.diwali.colors, rakhiColors = THEME_PRESETS.raksha.colors;
seed = 20262;
const beads = (from, to) => Array.from({ length: Math.floor((to - from) / 26) }, (_, i) => circle(from + 13 + i * 26, 150 + Math.sin((from + i * 26) / 60) * 9, i % 3 ? 5 : 8, i % 3 ? rakhiColors.highlight : rakhiColors.main)).join('');
const thread = (from, to) => `M${Array.from({ length: Math.floor((to - from) / 13) + 1 }, (_, i) => `${from + i * 13} ${n(150 + Math.sin((from + i * 13) / 60) * 9)}`).join('L')}`;
const rakhiParts = rakhi(rakhiColors.main, rakhiColors.highlight, 92);
const momentArt = {
  santa: [1220, 400, dust(54, 20, 300, 262, ['#f4c542', '#ffe9a6', '#f0a92c']) + line('M452 178Q560 214 640 206T930 158T1090 130', '#7a4a2a', 4) + line('M452 192Q600 236 700 214T1000 160', '#7a4a2a', 3) + g(330, 262, sleigh)
    + [[640, 226, '#5b3a26'], [850, 192, '#5b3a26'], [1060, 158, '#e02b34']].map(([x, y, nose], i) => g(x, y, `<g class="hop" style="animation-delay:-${i * .2}s">${deer(nose)}</g>`, 1.12, -6)).join('')],
  kites: [980, 420, [[250, 238, 1.25, 26, '#ff8a1f', '#ffb45e', '#128047', 0], [560, 120, 1.05, 32, WHITE, '#1b3f8b', '#ff8a1f', .2], [812, 220, 1.5, 24, '#128047', '#4fb97b', '#ff8a1f', .4]].map(([x, y, s, turn, a, b, c, delay]) => `<g class="hop" style="animation-delay:-${delay}s">${g(x, y, tail(a === WHITE ? '#1b3f8b' : a, c) + g(0, 0, kite(a, b, c), 1.5), s, turn)}</g>`).join('')],
  flypast: [1500, 330, trail('one', '#ff8a1f', 78, 1160) + trail('two', '#d5deea', 164, 1300) + trail('three', '#1f9a57', 250, 1160) + g(1240, 78, plane('#ff8a1f'), 1) + g(1384, 164, plane('#1b3f8b'), 1.12) + g(1240, 250, plane('#1f9a57'), 1)],
  rakhi: [980, 300, line(thread(20, 960), rakhiColors.main, 9) + line(thread(20, 960), rakhiColors.highlight, 3, ' stroke-dasharray="12 10"') + beads(60, 400) + beads(585, 930) + g(490, 150, circle(0, 0, 122, rakhiColors.highlight, alpha(.16)) + `<g class="roll">${rakhiParts}</g>`) + dust(26, 30, 940, 150, ['#ef8fae', rakhiColors.highlight, '#ffc9d8'])],
};
const bell = path('M-26 18C-20 10 -22 -8 -16 -22C-10 -34 10 -34 16 -22C22 -8 20 10 26 18Z', '#f2b632') + path('M8 -30C20 -22 18 6 26 18H12C14 0 14 -20 8 -30Z', '#d8931f') + rect(-29, 15, 58, 8, '#f7cf63', ' rx="4"') + circle(0, 29, 7, '#b9771a');
const balloon = (color, x, y, turn) => g(x, y, line('M0 30Q-4 56 2 78', '#8a8f9c', 1.6) + path('M0 30C-34 10 -30 -36 0 -36C30 -36 34 10 0 30Z', color) + path('M-6 35L0 28L6 35Z', color) + path('M-14 -18Q-10 -28 0 -29Q-12 -24 -12 -12Z', WHITE, alpha(.7)), 1, turn);
// Each sticker is centred on a 120-unit square.
const stickers = {
  diya: g(60, 82, diya('#b4552d', '#ffd97a', '#ffab22'), 1.18), rangoli: g(60, 60, ring(16, 34, i => path(petal(9, 24), i % 2 ? dusk.highlight : dusk.main)) + ring(12, 18, i => path(petal(8, 22), i % 2 ? '#e4568a' : '#1f9a8a')) + circle(0, 0, 19, dusk.highlight) + ring(8, 4, () => path(petal(5, 14), dusk.main)) + circle(0, 0, 4, WHITE)),
  marigold: g(60, 60, marigold(52, '#f28c1e', '#ffc13b')), firework: g(60, 60, burst(48, '#f2b632', '#e4568a') + burst(26, '#4aa8d8', '#f2b632')), skylantern: g(60, 62, circle(0, 0, 56, '#ffb547', alpha(.16)) + path('M-27 -30C-20 -46 20 -46 27 -30L20 36H-20Z', '#f39a35') + path('M-14 30C-22 0 -10 -22 0 -26C10 -22 22 0 14 30Z', '#ffe08c') + rect(-20, 34, 40, 6, '#a8541f', ' rx="3"') + path('M0 18C-8 26 -6 34 0 35C6 34 8 26 0 18Z', '#fff7d6')),
  santa: g(60, 78, sleigh, .33), reindeer: g(54, 76, deer('#e02b34'), .5), pine: g(60, 112, pine('#1f6a49', '#3c8f68', WHITE) + g(0, -106, path(star4(11), '#f4c542')) + [[-14, -28, '#cf2430'], [12, -22, '#f4c542'], [2, -52, '#3f7fc4'], [-8, -72, '#f4c542'], [8, -76, '#cf2430']].map(([x, y, color]) => circle(x, y, 3.6, color)).join(''), .95),
  snowman: g(60, 108, circle(0, -24, 27, '#cfdfe8') + circle(0, -25, 25.5, WHITE) + circle(0, -62, 19.5, '#cfdfe8') + circle(0, -62.6, 18, WHITE) + rect(-19, -80, 38, 6, '#2b3440', ' rx="3"') + rect(-12, -100, 24, 22, '#2b3440') + rect(-12, -86, 24, 5, '#cf2430') + circle(-6, -66, 2.4, '#2b3440') + circle(6, -66, 2.4, '#2b3440') + path('M0 -61L17 -57L0 -55Z', '#f08a34') + rect(-17, -49, 34, 7, '#cf2430', ' rx="3.5"') + rect(7, -46, 8, 20, '#cf2430', ' rx="3"') + [-30, -18].map(y => circle(0, y, 2.6, '#2b3440')).join('') + line('M-24 -32L-44 -46M24 -32L44 -48', '#7a5637', 3.4)),
  gift: g(60, 82, gift('#cf2430', '#f4c542'), 1.6), bells: g(38, 64, bell, .95, 18) + g(82, 64, bell, .95, -18) + g(60, 28, path('M0 0C-8 -22 -34 -16 -26 -2Q-18 6 0 0C18 6 18 6 26 -2C34 -16 8 -22 0 0Z', '#cf2430') + circle(0, 0, 6, '#8f1521')),
  candycane: g(48, 104, line('M0 0V-62Q0 -86 20 -86Q40 -86 40 -64V-58', '#d9dee6', 19) + line('M0 0V-62Q0 -86 20 -86Q40 -86 40 -64V-58', WHITE, 16) + line('M0 4V-62Q0 -86 20 -86Q40 -86 40 -64V-54', '#d8303b', 16, ' stroke-dasharray="12 14"').replace('stroke-linecap="round"', 'stroke-linecap="butt"'), 1, 6),
  snowflake: g(60, 60, snowflake(52, '#6fb1cf', 5)), crescent: g(52, 62, path(crescent(46), '#e3ac34')) + g(88, 36, path(star4(17), '#e3ac34')), lantern: g(60, 66, lantern('#0f5c4d', '#d8a635'), 1.36), star: g(60, 60, path('M0 -50L14 -17L50 -14L23 9L31 44L0 25L-31 44L-23 9L-50 -14L-14 -17Z', '#f4b92e') + path('M0 -50L14 -17L50 -14L0 5Z', '#ffd564')),
  gulal: g(60, 100, path('M-52 0Q-26 -18 -7 -60Q0 -70 7 -60Q26 -18 52 0Z', '#e91e78') + path('M7 -60Q26 -18 52 0H12Q16 -30 7 -60Z', '#b9125d') + path('M-56 0H56Q46 14 0 14Q-46 14 -56 0Z', '#c98a35') + [[-34, -52, 5, '#ffb400'], [30, -60, 6, '#00a7a0'], [-18, -76, 4, '#7b3fd3'], [38, -34, 4, '#e91e78'], [14, -84, 3, '#ffb400']].map(([x, y, r, color]) => circle(x, y, r, color)).join('')),
  splashpink: g(60, 60, splash('#e91e78', 34)), splashblue: g(60, 60, splash('#1f8fd6', 34)), kite: g(66, 48, line('M0 46C-10 64 -26 58 -40 74', '#128047', 2.6) + g(-18, 60, path('M0 0L-9 -6V6ZM0 0L9 -6V6Z', '#ff8a1f'), 1, 10) + kite('#ff8a1f', '#ffb45e', '#128047'), 1.05, 14),
  flag: [['#ff8a1f', 36], ['#ffffff', 53], ['#1f9a57', 70]].map(([color, y]) => path(`M8 ${y}C34 ${y - 14} 50 ${y + 14} 76 ${y}Q96 ${y - 9} 112 ${y - 2}V${y + 15}Q96 ${y + 8} 76 ${y + 17}C50 ${y + 31} 34 ${y + 3} 8 ${y + 17}Z`, color, ' stroke="#00000014"')).join('') + g(60, 62, `<circle r="7" fill="none" stroke="#1b3f8b" stroke-width="1.6"/>` + ring(12, 0, () => line('M0 0V-6', '#1b3f8b', .9))),
  lotus: g(60, 82, lotus('#d95f88', '#ef8fae', '#ffc9d8'), 1.2), rakhi: line('M2 62Q30 50 60 60T118 58', rakhiColors.main, 5) + [12, 24, 96, 108].map(x => circle(x, x < 60 ? 57 : 59, 5, rakhiColors.highlight)).join('') + g(60, 60, rakhi(rakhiColors.main, rakhiColors.highlight, 36)), balloons: balloon('#4aa8d8', 32, 46, -12) + balloon('#f4b92e', 88, 46, 12) + balloon('#e4568a', 60, 40, 0),
};
const place = name => fileURLToPath(new URL(`../public/season/${name}/`, import.meta.url));
for (const name of ['stickers', 'moments']) mkdirSync(place(name), { recursive: true });
for (const [name, body] of Object.entries(stickers)) writeFileSync(`${place('stickers')}${name}.svg`, svg(120, 120, body));
for (const [name, [w, h, body]] of Object.entries(momentArt)) writeFileSync(`${place('moments')}${name}.svg`, svg(w, h, moving + body));
