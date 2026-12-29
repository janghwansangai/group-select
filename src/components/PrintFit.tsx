import { useEffect, useState } from 'react';
import { Icon } from './ui';

const STEPS = [1, 0.95, 0.9, 0.85, 0.8, 0.75, 0.7];
/** 긴 글을 줄인 뒤에도 넘칠 때(남녀 나란히 + 모든 항목)만 쓰는 더 작은 글자 */
const SHORT_STEPS = [0.8, 0.75, 0.7, 0.65, 0.6, 0.55, 0.5];

/** 표가 종이(꼬리말 위)까지 다 들어가는가 */
function fits(sheet: HTMLElement): boolean {
  const foot = sheet.querySelector<HTMLElement>('.sheet-foot');
  const limit = (foot ? foot.offsetTop : sheet.clientHeight) - 4;
  const side = parseFloat(getComputedStyle(sheet).paddingRight) || 0;
  return [...sheet.querySelectorAll<HTMLElement>('.ptable')].every((t) => {
    const box = t.parentElement!;
    const room = box === sheet ? sheet.clientWidth - side * 2 : box.clientWidth;
    return t.offsetTop + t.offsetHeight <= limit && t.offsetWidth <= room + 1;
  });
}

/** 글자를 조금씩 줄여 한 장에 맞춤. 그래도 넘치면 긴 글만 한 줄로 줄임 — 학생이 잘려 나가는 일은 없게 */
function fitSheet(sheet: HTMLElement): { fit: string; short: boolean } {
  sheet.classList.remove('fit-short');
  for (const k of STEPS) {
    sheet.style.setProperty('--fit', String(k));
    if (fits(sheet)) return { fit: String(k), short: false };
  }
  sheet.classList.add('fit-short');
  for (const k of SHORT_STEPS) {
    sheet.style.setProperty('--fit', String(k));
    if (fits(sheet)) return { fit: String(k), short: true };
  }
  return { fit: String(SHORT_STEPS[SHORT_STEPS.length - 1]), short: true };
}

/** 출력 화면에 두면 인쇄·PDF·미리보기 종이를 모두 맞춰 줌 (온라인판도 이 화면을 함께 씀) */
export function PrintFit() {
  const [short, setShort] = useState(0);
  useEffect(() => {
    let raf = 0;
    let seen: Element | null = null;
    const run = () => {
      raf = 0;
      // 인쇄용 종이 묶음은 배정 결과가 생겨야 나타남
      const root = document.querySelector('.print-root');
      if (root && root !== seen) mo.observe(root, { childList: true, subtree: true, characterData: true });
      seen = root;
      const pages = [...document.querySelectorAll<HTMLElement>('.print-root .sheet')];
      const shown = [...document.querySelectorAll<HTMLElement>('.preview-pages .sheet')];
      let n = 0;
      pages.forEach((p, i) => {
        const r = fitSheet(p);
        if (r.short) n++;
        shown[i]?.style.setProperty('--fit', r.fit);
        shown[i]?.classList.toggle('fit-short', r.short);
      });
      setShort(n);
    };
    const later = () => {
      if (!raf) raf = requestAnimationFrame(run);
    };
    const mo = new MutationObserver(later);
    mo.observe(document.body, { childList: true });
    run();
    document.fonts?.ready.then(later);
    window.addEventListener('beforeprint', run);
    return () => {
      mo.disconnect();
      window.removeEventListener('beforeprint', run);
      if (raf) cancelAnimationFrame(raf);
    };
  }, []);
  if (!short) return null;
  return (
    <div className="callout warn" style={{ marginBottom: 14 }} role="status">
      <Icon name="alert" />
      <div>글이 길어 한 장에 다 들어가지 않는 종이가 {short}장 있어요. 긴 글은 끝을 ‘…’로 줄였어요. 전체 내용이 필요하면 엑셀로 저장하거나 표시 항목을 줄여 주세요.</div>
    </div>
  );
}
