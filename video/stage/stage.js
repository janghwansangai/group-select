// 영상 무대 — window.__load(timeline) 뒤 window.__render(t) 로 그 순간 화면을 그림
(() => {
  const WIN = { w: 1568, h: 882 };
  const VW = 1440, VH = 810;
  const K = WIN.w / VW; // 창 안에서 화면 배율
  const $ = (id) => document.getElementById(id);
  const ease = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
  const easeOut = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : 1 - Math.pow(1 - x, 3));
  const clamp01 = (x) => Math.max(0, Math.min(1, x));
  const lerp = (a, b, p) => a + (b - a) * p;
  const esc = (s) => s.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]);
  const fmtSub = (s) => esc(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');

  let TL = null;
  const imgs = {};
  let events = { shot: [], cam: [], cursor: [], click: [], press: [], release: [], hide: [], ghost: [] };

  function cardHtml(seg) {
    const v = seg.view;
    if (v.card === 'title')
      return `<div class="c-wrap">
        <div class="logo"><svg width="74" height="74" viewBox="0 0 32 32"><path d="M7 9h8v6H7zM17 9h8v6h-8zM7 17h8v6H7zM17 17h8v6h-8z" fill="#fff"/></svg></div>
        <div class="c-title">반편성 도우미</div>
        <div class="c-sub">사용 방법 안내</div>
        <div class="c-note">명단 입력부터 출력까지, 6단계로 따라 하기</div>
        <div class="url url-sm">무료 내려받기 · group-select-guide.pages.dev</div></div>`;
    if (v.card === 'outro')
      return `<div class="c-wrap">
        <div class="logo"><svg width="74" height="74" viewBox="0 0 32 32"><path d="M7 9h8v6H7zM17 9h8v6h-8zM7 17h8v6H7zM17 17h8v6h-8z" fill="#fff"/></svg></div>
        <div class="c-title" style="font-size:84px">지금 무료로 내려받으세요</div>
        <div class="url">group-select-guide.pages.dev</div>
        <div class="credit">만든 이 <b>다있쌤 로디</b> · 다른 유틸리티 <b>hwansang.kr/tools</b></div></div>`;
    const c = v.chapter;
    const m = /^(\d)단계/.exec(c.no);
    const n = m ? +m[1] : 0;
    const dots = n
      ? `<div class="dots">${[1, 2, 3, 4, 5, 6].map((k) => `<span class="${k === n ? 'on' : k < n ? 'done' : ''}"></span>`).join('')}</div>`
      : '';
    return `<div class="c-wrap"><div class="c-tag">${esc(c.no)}</div><div class="c-ch">${esc(c.title)}</div><div class="c-desc">${esc(c.desc)}</div>${dots}</div>`;
  }

  window.__load = async (tl, base) => {
    TL = tl;
    // 화면 그림 미리 불러오기
    const box = $('shots');
    for (const [id, file] of Object.entries(tl.shotFiles)) {
      const im = new Image();
      im.className = 'shot';
      im.src = base + file;
      await im.decode();
      box.appendChild(im);
      imgs[id] = im;
    }
    for (const seg of tl.segs) {
      for (const e of seg.events) {
        const k = e.type === 'cursorHide' ? 'hide' : e.type;
        (events[k] || (events[k] = [])).push(e);
      }
      if (seg.view.type === 'card') seg.html = cardHtml(seg);
    }
    for (const k of Object.keys(events)) events[k].sort((a, b) => a.t - b.t);
    $('ghost').style.backgroundSize = `${VW}px ${VH}px`;
    // 챕터 눈금
    $('ticks').innerHTML = tl.chapters.map((c) => `<i style="left:${(c.t / tl.total) * 1920}px"></i>`).join('');
    await document.fonts.ready;
    return Object.keys(imgs).length;
  };

  const lastBefore = (list, t) => {
    let r = null;
    for (const e of list) {
      if (e.t <= t) r = e;
      else break;
    }
    return r;
  };
  const segAt = (t) => {
    let s = TL.segs[0];
    for (const x of TL.segs) {
      if (x.start <= t) s = x;
      else break;
    }
    return s;
  };

  let lastCardHtml = '';
  window.__render = (t) => {
    const key = [];
    const seg = segAt(t);
    const idx = TL.segs.indexOf(seg);
    const prev = TL.segs[idx - 1];

    // ── 카드
    let cardA = 0, cardSeg = null;
    if (seg.view.type === 'card') {
      cardSeg = seg;
      cardA = prev && prev.view.type === 'card' ? 1 : easeOut((t - seg.start) / 0.5);
      if (idx === 0) cardA = 1;
    } else if (prev && prev.view.type === 'card') {
      cardSeg = prev;
      cardA = 1 - easeOut((t - seg.start) / 0.5);
    }
    if (cardSeg && cardA > 0.001) {
      if (lastCardHtml !== cardSeg.html) {
        $('card').innerHTML = cardSeg.html;
        lastCardHtml = cardSeg.html;
      }
      // 카드가 들어올 때 살짝 떠오름
      const inner = $('card').firstElementChild;
      if (inner) inner.style.transform = `translateY(${(1 - cardA) * 18}px)`;
    }
    $('card').style.opacity = cardA.toFixed(3);
    key.push('c', cardSeg ? cardSeg.i : -1, cardA.toFixed(3));

    // ── 화면(스크린샷)
    const se = lastBefore(events.shot, t);
    for (const im of Object.values(imgs)) {
      im.style.opacity = 0;
      im.style.zIndex = 0;
    }
    if (se) {
      const p = se.dur ? clamp01((t - se.t) / se.dur) : 1;
      if (se.from && p < 1 && imgs[se.from]) {
        imgs[se.from].style.opacity = 1;
        imgs[se.from].style.zIndex = 1;
      }
      if (imgs[se.to]) {
        imgs[se.to].style.opacity = se.from ? ease(p).toFixed(3) : 1;
        imgs[se.to].style.zIndex = 2;
      }
      key.push('s', se.from, se.to, p.toFixed(3));
    }

    // ── 소개 사이트 화면일 때 주소 표시
    const isSite = (id) => typeof id === 'string' && id.startsWith('site-');
    let addrA = 0;
    if (se) {
      const p = se.dur ? ease(clamp01((t - se.t) / se.dur)) : 1;
      const a0 = se.from && isSite(se.from) ? 1 : 0, a1 = isSite(se.to) ? 1 : 0;
      addrA = se.from ? lerp(a0, a1, p) : a1;
    }
    $('addr').style.opacity = addrA.toFixed(3);
    key.push('a', addrA.toFixed(3));

    // ── 카메라
    const ce = lastBefore(events.cam, t);
    let cam = { s: 1, cx: VW / 2, cy: VH / 2 };
    if (ce) {
      const p = ce.dur ? ease((t - ce.t) / ce.dur) : 1;
      const s = Math.exp(lerp(Math.log(ce.from.s), Math.log(ce.to.s), p));
      cam = { s, cx: lerp(ce.from.cx, ce.to.cx, p), cy: lerp(ce.from.cy, ce.to.cy, p) };
    }
    const S = K * cam.s;
    const tx = WIN.w / 2 - cam.cx * S, ty = WIN.h / 2 - cam.cy * S;
    $('cam').style.transform = `translate(${tx.toFixed(2)}px, ${ty.toFixed(2)}px) scale(${S.toFixed(5)})`;
    key.push('k', cam.s.toFixed(4), cam.cx.toFixed(1), cam.cy.toFixed(1));
    const toScreen = (p) => ({ x: tx + p.x * S, y: ty + p.y * S });

    // ── 강조 표시
    let mk = '';
    if (seg.marks && t >= seg.marks.t) {
      const a = easeOut((t - seg.marks.t) / 0.35) * (1 - clamp01((t - (seg.end - 0.22)) / 0.22));
      if (a > 0.001) {
        const sw = 3.2 / S; // 화면에서 보이는 선 두께를 일정하게
        const pad = 4 / S;
        const r = 10 / S;
        const pop = 1 + (1 - easeOut((t - seg.marks.t) / 0.45)) * 0.06;
        const rects = seg.marks.boxes.map((b) => {
          const cx = b.x + b.w / 2, cy = b.y + b.h / 2;
          const w = (b.w + pad * 2) * pop, h = (b.h + pad * 2) * pop;
          return { x: cx - w / 2, y: cy - h / 2, w, h };
        });
        const hole = rects.map((q) => `M${q.x + r},${q.y} h${q.w - 2 * r} a${r},${r} 0 0 1 ${r},${r} v${q.h - 2 * r} a${r},${r} 0 0 1 -${r},${r} h-${q.w - 2 * r} a${r},${r} 0 0 1 -${r},-${r} v-${q.h - 2 * r} a${r},${r} 0 0 1 ${r},-${r} z`).join(' ');
        mk += `<path d="M-2000,-2000 H4000 V4000 H-2000 Z ${hole}" fill="rgba(15,23,42,${(0.3 * a).toFixed(3)})" fill-rule="evenodd"/>`;
        for (const q of rects) {
          mk += `<rect x="${q.x}" y="${q.y}" width="${q.w}" height="${q.h}" rx="${r}" fill="none" stroke="rgba(47,91,211,${(0.28 * a).toFixed(3)})" stroke-width="${sw * 3.2}"/>`;
          mk += `<rect x="${q.x}" y="${q.y}" width="${q.w}" height="${q.h}" rx="${r}" fill="none" stroke="rgba(47,91,211,${a.toFixed(3)})" stroke-width="${sw}"/>`;
        }
        key.push('m', seg.i, a.toFixed(3), pop.toFixed(3));
      }
    }
    if ($('marks').__last !== mk) {
      $('marks').innerHTML = mk;
      $('marks').__last = mk;
    }

    // ── 끌고 가는 카드
    const ge = lastBefore(events.ghost, t);
    const g = $('ghost');
    if (ge && t <= ge.t + ge.dur + 0.05 && imgs[ge.shot]) {
      const p = ease((t - ge.t) / ge.dur);
      const pos = { x: lerp(ge.from.x, ge.to.x, p), y: lerp(ge.from.y, ge.to.y, p) };
      const ox = ge.from.x - ge.box.x, oy = ge.from.y - ge.box.y;
      g.style.display = 'block';
      g.style.left = `${pos.x - ox}px`;
      g.style.top = `${pos.y - oy}px`;
      g.style.width = `${ge.box.w}px`;
      g.style.height = `${ge.box.h}px`;
      g.style.backgroundImage = `url("${imgs[ge.shot].src}")`;
      g.style.backgroundPosition = `${-ge.box.x}px ${-ge.box.y}px`;
      g.style.transform = `rotate(${(Math.sin(p * Math.PI) * 2.5).toFixed(2)}deg) scale(1.04)`;
      key.push('g', pos.x.toFixed(1), pos.y.toFixed(1));
    } else g.style.display = 'none';

    // ── 커서
    const cu = lastBefore(events.cursor, t);
    const hide = lastBefore(events.hide, t);
    const cur = $('cursor');
    let ca = 0;
    if (cu) {
      // 이 동작에서 커서가 처음 나타난 때
      let first = cu;
      for (let j = events.cursor.indexOf(cu) - 1; j >= 0; j--) {
        const pc = events.cursor[j];
        if (events.hide.some((h) => h.t > pc.t && h.t <= first.t)) break;
        first = pc;
      }
      ca = easeOut((t - first.t) / 0.2);
      if (hide && hide.t >= cu.t) ca *= 1 - clamp01((t - hide.t) / 0.3);
    }
    if (cu && ca > 0.001) {
      const p = ease((t - cu.t) / cu.dur);
      const pt = { x: lerp(cu.from.x, cu.to.x, p), y: lerp(cu.from.y, cu.to.y, p) };
      const sp = toScreen(pt);
      // 누르는 동안 살짝 작아짐
      const ck = lastBefore(events.click, t);
      const pr = lastBefore(events.press, t);
      const rl = lastBefore(events.release, t);
      let sc = 1;
      if (ck && t - ck.t < 0.2) sc = 0.84;
      if (pr && (!rl || rl.t < pr.t)) sc = 0.86;
      cur.style.opacity = ca.toFixed(3);
      cur.style.transform = `translate(${(sp.x - 4).toFixed(1)}px, ${(sp.y - 3).toFixed(1)}px) scale(${sc})`;
      key.push('u', sp.x.toFixed(1), sp.y.toFixed(1), ca.toFixed(2), sc);
    } else cur.style.opacity = 0;

    // ── 누름 물결
    const rp = $('ripple');
    const rev = [lastBefore(events.click, t), lastBefore(events.release, t)].filter(Boolean).sort((a, b) => b.t - a.t)[0];
    if (rev && t - rev.t < 0.55) {
      const p = (t - rev.t) / 0.55;
      const sp = toScreen(rev.at);
      rp.style.left = `${sp.x}px`;
      rp.style.top = `${sp.y}px`;
      rp.style.opacity = (0.75 * (1 - p)).toFixed(3);
      rp.style.transform = `scale(${(0.35 + easeOut(p) * 1.1).toFixed(3)})`;
      key.push('r', p.toFixed(3));
    } else rp.style.opacity = 0;

    // ── 자막
    let sub = null;
    for (const s of TL.subs) {
      if (s.t <= t && t < s.end) sub = s;
      if (s.t > t) break;
    }
    const st = $('subText');
    if (sub) {
      if (st.__t !== sub) {
        st.innerHTML = fmtSub(sub.text);
        st.__t = sub;
      }
      const a = Math.min(clamp01((t - sub.t) / 0.12), clamp01((sub.end - t) / 0.12));
      st.style.opacity = a.toFixed(3);
      key.push('t', TL.subs.indexOf(sub), a.toFixed(2));
    } else st.style.opacity = 0;

    // ── 진행 막대
    const w = Math.round((t / TL.total) * 1920);
    $('progress').style.width = `${w}px`;
    key.push('p', w);
    return key.join('|');
  };
})();
