// Runs inside the page (page.evaluate) and reports dark-appearance problems:
// text below WCAG AA contrast against its effective background, and sizable
// light surfaces. `exempt` lists selectors that intentionally stay light, such
// as storefront and email previews. The primary rose button is light by design.
export const auditDarkAppearance = (exempt = []) => {
  const parse = c => { const m = c.match(/rgba?\(([^)]+)\)/); if (!m) { const o = c.match(/oklch|lab|color\(/); return o ? null : [0,0,0,0]; } const p = m[1].split(/[ ,/]+/).filter(Boolean).map(Number); return [p[0],p[1],p[2],p.length>3?p[3]:1]; };
  // Convert any CSS colour to rgba via canvas so oklch() etc. resolve.
  const ctx = document.createElement('canvas').getContext('2d', {willReadFrequently:true});
  const toRgba = c => { if (!c || c === 'transparent') return [0,0,0,0]; const d = parse(c); if (d) return d; ctx.clearRect(0,0,1,1); ctx.fillStyle = '#000'; ctx.fillStyle = c; ctx.fillRect(0,0,1,1); const [r,g,b,a] = ctx.getImageData(0,0,1,1).data; return [r,g,b,a/255]; };
  const lum = ([r,g,b]) => { const f = v => { v/=255; return v<=0.03928? v/12.92 : ((v+0.055)/1.055)**2.4; }; return 0.2126*f(r)+0.7152*f(g)+0.0722*f(b); };
  const ratio = (a,b) => { const [x,y] = [lum(a),lum(b)].sort((p,q)=>q-p); return (x+0.05)/(y+0.05); };
  const blend = (top, bottom) => { const a = top[3]; return [top[0]*a+bottom[0]*(1-a), top[1]*a+bottom[1]*(1-a), top[2]*a+bottom[2]*(1-a), 1]; };
  const visible = el => { const r = el.getBoundingClientRect(); if (r.width < 2 || r.height < 2) return false; const s = getComputedStyle(el); return s.visibility !== 'hidden' && s.display !== 'none' && Number(s.opacity) > 0.15; };
  const bgOf = el => { const layers = []; let unknown = false; for (let n = el; n && n.nodeType === 1; n = n.parentElement) { const s = getComputedStyle(n); if (s.backgroundImage && s.backgroundImage !== 'none' && !/gradient/.test(s.backgroundImage)) unknown = true; if (/gradient/.test(s.backgroundImage)) { const m = s.backgroundImage.match(/(rgba?\([^)]+\)|oklch\([^)]+\)|#[0-9a-f]{3,8})/i); if (m) layers.push(toRgba(m[1])); } const c = toRgba(s.backgroundColor); if (c[3] > 0) layers.push(c); if (c[3] >= 0.99) break; } let out = [18,23,34,1]; for (const l of layers.reverse()) out = blend(l, out); return {color: out, unknown}; };
  const describe = el => { const cls = (el.getAttribute('class') || '').split(/\s+/).filter(Boolean).slice(0,14).join(' '); const t = (el.innerText || el.value || el.getAttribute('aria-label') || '').trim().replace(/\s+/g,' ').slice(0,50); return `<${el.tagName.toLowerCase()} class="${cls}">${t}`; };
  const issues = [];
  const seen = new Set();
  for (const el of document.querySelectorAll('body *')) {
    if (['SCRIPT','STYLE','SVG','PATH','IMG','VIDEO','CANVAS','NOSCRIPT','OPTION'].includes(el.tagName.toUpperCase())) continue;
    if (el.closest(['svg','[aria-hidden="true"]','.sr-only',...exempt].join(','))) continue;
    if (!visible(el)) continue;
    const s = getComputedStyle(el);
    const ownText = [...el.childNodes].some(n => n.nodeType === 3 && n.textContent.trim()) || ['INPUT','SELECT','TEXTAREA'].includes(el.tagName);
    const {color: bg, unknown} = bgOf(el);
    // Light surfaces: any sizable box whose own background is light.
    const own = toRgba(s.backgroundColor);
    const r = el.getBoundingClientRect();
    if (own[3] > 0.5 && lum(blend(own,[18,23,34,1])) > 0.45 && r.width*r.height > 1200 && !(el.getAttribute('style')||'').includes('background') && ![...el.classList].some(name => /^!?bg-primary(\/\d+)?$/.test(name))) {
      const key = 'surface'+describe(el); if (!seen.has(key)) { seen.add(key); issues.push({type:'light-surface', el: describe(el), bg: s.backgroundColor}); }
    }
    if (!ownText || unknown) continue;
    if (el.tagName === 'INPUT' && ['checkbox','radio','range','color','file','hidden'].includes(el.type)) continue;
    const fg = blend(toRgba(s.color), bg);
    const size = parseFloat(s.fontSize), bold = Number(s.fontWeight) >= 700;
    const need = (size >= 24 || (bold && size >= 18.66)) ? 3 : 4.5;
    const disabled = el.closest(':disabled,[aria-disabled="true"]');
    const cr = ratio(fg, bg);
    if (cr < (disabled ? 2.2 : need)) { const key = 'text'+describe(el); if (!seen.has(key)) { seen.add(key); issues.push({type:'contrast', ratio: +cr.toFixed(2), el: describe(el), color: s.color, bg: `rgb(${bg.slice(0,3).map(Math.round)})`}); } }
  }
  return issues;
};
