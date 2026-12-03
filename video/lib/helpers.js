// 촬영할 페이지 안에 미리 넣어 두는 도우미 (window.__v)
(() => {
  const visible = (el) => {
    const r = el.getBoundingClientRect();
    if (r.width < 1 || r.height < 1) return false;
    const st = getComputedStyle(el);
    return st.visibility !== 'hidden' && st.display !== 'none' && +st.opacity !== 0;
  };
  const norm = (s) => (s || '').replace(/\s+/g, ' ').trim();
  /** 선택자 + (선택) 글자로 화면에 보이는 요소 찾기. text 는 문자열(포함) 또는 /정규식/ 문자열 */
  function find(sel, text, nth) {
    nth = nth ?? 0;
    let els = Array.from(document.querySelectorAll(sel)).filter(visible);
    if (text != null) {
      const re = typeof text === 'string' && text.startsWith('/') ? new RegExp(text.slice(1, text.lastIndexOf('/'))) : null;
      els = els.filter((e) => {
        const t = norm(e.innerText || e.textContent || e.getAttribute('aria-label') || e.value || '');
        return re ? re.test(t) : t.includes(text);
      });
      // 가장 안쪽(글자를 직접 가진) 요소 우선
      els.sort((a, b) => (a.contains(b) ? 1 : b.contains(a) ? -1 : 0));
    }
    return els[nth] || null;
  }
  function must(sel, text, nth) {
    const el = find(sel, text, nth);
    if (!el) throw new Error(`요소 없음: ${sel} ${text ?? ''}`);
    return el;
  }
  /** 요소 위치 — 스크롤 영역과 화면 밖으로 넘친 부분은 잘라 냄 */
  function box(el, pad = 0) {
    pad = pad ?? 0;
    const r = el.getBoundingClientRect();
    let x1 = r.left, y1 = r.top, x2 = r.right, y2 = r.bottom;
    for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
      const st = getComputedStyle(p);
      if (/(auto|scroll|hidden|clip)/.test(st.overflowX + ' ' + st.overflowY)) {
        const q = p.getBoundingClientRect();
        x1 = Math.max(x1, q.left); y1 = Math.max(y1, q.top); x2 = Math.min(x2, q.right); y2 = Math.min(y2, q.bottom);
      }
    }
    x1 = Math.max(x1, 0); y1 = Math.max(y1, 0); x2 = Math.min(x2, innerWidth); y2 = Math.min(y2, innerHeight);
    return { x: x1 - pad, y: y1 - pad, w: Math.max(0, x2 - x1) + pad * 2, h: Math.max(0, y2 - y1) + pad * 2 };
  }
  function union(boxes, pad = 0) {
    const x1 = Math.min(...boxes.map((b) => b.x)), y1 = Math.min(...boxes.map((b) => b.y));
    const x2 = Math.max(...boxes.map((b) => b.x + b.w)), y2 = Math.max(...boxes.map((b) => b.y + b.h));
    return { x: x1 - pad, y: y1 - pad, w: x2 - x1 + pad * 2, h: y2 - y1 + pad * 2 };
  }
  function setValue(el, value) {
    const proto = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : el.tagName === 'SELECT' ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, value);
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  }
  function dump() {
    const out = [];
    const seen = new Set();
    for (const el of document.querySelectorAll('h1,h2,h3,h4,button,[role=tab],label,a,.chip,.tag,th,legend,summary')) {
      if (!visible(el)) continue;
      const t = norm(el.innerText || el.getAttribute('aria-label') || '');
      if (!t || seen.has(el.tagName + t)) continue;
      seen.add(el.tagName + t);
      const r = el.getBoundingClientRect();
      out.push(`${el.tagName.toLowerCase()}${el.className && typeof el.className === 'string' ? '.' + el.className.split(' ').filter(Boolean).slice(0, 2).join('.') : ''} @${Math.round(r.left)},${Math.round(r.top)} ${Math.round(r.width)}x${Math.round(r.height)}: ${t.slice(0, 90)}`);
    }
    return out.join('\n');
  }
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  async function until(fn, timeout = 8000) {
    const t0 = Date.now();
    while (Date.now() - t0 < timeout) {
      try {
        const v = fn();
        if (v) return v;
      } catch {}
      await wait(50);
    }
    throw new Error('until timeout: ' + fn.toString().slice(0, 120));
  }
  window.__v = { find, must, box, union, setValue, dump, wait, until, norm };
})();
