// 인쇄 시험 (예시 데이터, 컴퓨터 안에서만): 모든 표시 항목·배치에서 학생이 종이 밖으로 잘리지 않는가, PDF·엑셀 저장
// 실행: npm run build && npm run test:print   (다른 파일: npm run test:print -- 파일.html) — 크롬 필요, 1분쯤
import { launch, sleep } from '../video/lib/cdp.mjs';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import * as XLSX from 'xlsx';

const FILE = pathToFileURL(resolve(process.argv[2] || '반편성 프로그램.html')).href;
const OUT = process.env.OUT || join(tmpdir(), 'group-select-print');
mkdirSync(OUT, { recursive: true });
const results = [];
const ok = (name, pass, info = '') => results.push([name, !!pass, info]);

async function scene(name, extreme) {
  const page = await launch({ width: 1300, height: 900, scale: 1 });
  const wait = async (fn, ms = 30000) => {
    for (const t = Date.now(); Date.now() - t < ms; await sleep(100)) if (await page.eval(fn)) return;
    throw new Error('기다림 초과: ' + fn);
  };
  const click = (text, sel = 'button') =>
    page.eval((text, sel) => {
      const b = [...document.querySelectorAll(sel)].find((e) => e.textContent.includes(text) && !e.disabled);
      if (!b) throw new Error('버튼 없음: ' + text);
      b.click();
      return true;
    }, text, sel);
  const step = (label) => click(label, '.stepper .step');
  try {
    await page.goto(FILE);
    await wait(() => /예시 데이터로 체험하기/.test(document.body.innerText));
    await click('예시 데이터로 체험하기');
    await wait(() => /예시 명단을 불러왔습니다/.test(document.body.innerText));
    await step('배정 설정');
    await click('반 배정 실행');
    await wait(() => document.querySelectorAll('.board-col, .result-card, .page').length > 0 && !/반 배정을 실행하는 중/.test(document.body.innerText));
    await sleep(2500);
    if (extreme) {
      // 저장된 작업을 극단 자료로 바꿈: 8개 반(한 반 40명 넘게), 긴 이름, 아주 긴 특기 사항
      const n = await page.eval((len) => new Promise((done, fail) => {
        const rq = indexedDB.open('class-assign', 1);
        rq.onerror = () => fail(rq.error);
        rq.onsuccess = () => {
          let hit = 0;
          const tx = rq.result.transaction('kv', 'readwrite');
          tx.objectStore('kv').openCursor().onsuccess = (e) => {
            const c = e.target.result;
            if (!c) return;
            const p = c.key === 'current' && JSON.parse(c.value);
            if (p?.students && p.assignment) {
              hit++;
              p.meta.newClassCount = 8;
              p.students.forEach((s, i) => {
                p.assignment[s.id] = (i % 8) + 1;
                if (i % 7 === 0) s.name = '알렉산드라 마리아 이바노바';
                s.note = '가상으로 지어낸 긴 특기 사항 문장입니다. '.repeat(20).slice(0, len);
              });
              c.update(JSON.stringify(p));
            }
            c.continue();
          };
          tx.oncomplete = () => {
            IDBObjectStore.prototype.put = () => ({}); // 화면을 닫을 때 옛 작업이 다시 저장되지 않게
            done(hit);
          };
        };
      }), extreme);
      if (!n) throw new Error('저장된 작업을 찾지 못함');
      await page.goto(FILE);
      await wait(() => !!document.querySelector('.stepper .step'));
    }
    await step('출력');
    await wait(() => document.querySelectorAll('.print-root .sheet').length > 0);
    if (extreme && (await page.eval(() => document.querySelectorAll('.class-check-grid .cc').length)) !== 8) throw new Error('극단 자료가 들어가지 않음');
    for (const all of extreme ? [true] : [false, true]) {
      for (const kind of ['진학 반 명단', '이전 반 명단']) {
        await click(kind, '.type-card');
        await sleep(300);
        if (all)
          await page.eval(() => {
            for (const c of document.querySelectorAll('.output-opts input[type=checkbox]')) if (!c.checked && !c.disabled) c.click();
            return true;
          });
        for (const layout of ['한 줄 목록', '남녀 나란히']) {
          await click(layout, '.output-opts button');
          await sleep(700);
          const r = await page.eval(() => {
            const st = document.createElement('style');
            st.textContent = '.print-root{position:static!important;left:auto!important}';
            document.head.append(st);
            let cut = 0, side = 0, foot = 0, wrong = 0, rows = 0, total = 0;
            const groups = {}; // 반 이름 → [종이에 적힌 인원, 온전히 보이는 줄]
            const pages = [...document.querySelectorAll('.print-root .sheet')];
            for (const p of pages) {
              const b = p.getBoundingClientRect(), f = p.querySelector('.sheet-foot').getBoundingClientRect();
              const want = p.querySelector('.sh-counts')?.textContent.match(/계 (\d+)/);
              const key = p.querySelector('.sh-class').textContent;
              for (const tr of p.querySelectorAll('.ptable tbody tr')) {
                const q = tr.getBoundingClientRect();
                const bad = q.bottom > b.bottom + 1;
                if (bad) cut++;
                if (q.right > b.right + 1) side++;
                if (!bad && q.bottom > f.top + 1) foot++;
                if (want) (groups[key] ??= [+want[1], 0])[1] += bad ? 0 : 1;
              }
            }
            for (const [w, n] of Object.values(groups)) { total += w; rows += n; if (w !== n) wrong++; }
            st.remove();
            return { n: pages.length, cut, side, foot, wrong, rows, total, fit: [...new Set(pages.map((e) => (e.style.getPropertyValue('--fit') || '-') + (e.classList.contains('fit-short') ? '…' : '')))].join(' ') };
          });
          const { data } = await page.send('Page.printToPDF', { preferCSSPageSize: true, printBackground: true });
          const buf = Buffer.from(data, 'base64');
          const id = `${name}-${kind[0]}-${all ? '모두' : '기본'}-${layout[0]}`;
          writeFileSync(join(OUT, id + '.pdf'), buf);
          const n = (buf.toString('latin1').match(/\/Type\s*\/Page[^s]/g) || []).length;
          ok(`${name} ${kind} ${all ? '모든 항목' : '기본'} ${layout}`, n === r.n && !r.cut && !r.side && !r.foot && !r.wrong && r.rows === r.total && r.total > 0,
            `종이 ${n}/${r.n}장, 보이는 학생 ${r.rows}/${r.total}명, 잘린 줄 ${r.cut}, 옆으로 나간 줄 ${r.side}, 꼬리말과 겹친 줄 ${r.foot}, 글자 배율 ${r.fit}`);
        }
        await page.screenshot(join(OUT, `${name}-${kind[0]}-${all ? '모두' : '기본'}.png`));
      }
    }
    // 'PDF 저장' 단추: 첫 반만
    for (;;) {
      const left = await page.eval(() => {
        const on = [...document.querySelectorAll('.class-check-grid .cc.on')];
        if (on.length > 1) on.pop().click();
        return on.length;
      });
      await sleep(60);
      if (left <= 1) break;
    }
    const down = join(OUT, name + '-저장');
    rmSync(down, { recursive: true, force: true });
    mkdirSync(down);
    await page.send('Page.setDownloadBehavior', { behavior: 'allow', downloadPath: down });
    await sleep(500);
    await click('PDF 저장');
    let file = '';
    for (let i = 0; i < 200 && !file; i++, await sleep(100)) file = readdirSync(down).find((f) => f.endsWith('.pdf')) || '';
    ok(`${name} 'PDF 저장'`, file && existsSync(join(down, file)) && readFileSync(join(down, file)).subarray(0, 4).toString() === '%PDF', file);
    // '엑셀 저장': 모든 반을 다시 켜고, 반별 시트의 학생 줄이 모두 있는지
    await click('전체 선택', '.output-opts button');
    await sleep(400);
    await click('엑셀 저장');
    let xls = '';
    for (let i = 0; i < 100 && !xls; i++, await sleep(100)) xls = readdirSync(down).find((f) => f.endsWith('.xlsx')) || '';
    let n = 0;
    if (xls) {
      const wb = XLSX.read(readFileSync(join(down, xls)));
      for (const sn of wb.SheetNames.slice(1)) n += XLSX.utils.sheet_to_json(wb.Sheets[sn], { header: 1 }).filter((r) => typeof r[0] === 'number' && r[1]).length;
    }
    ok(`${name} '엑셀 저장'`, n === 330, `${n}/330명`);
    ok(`${name} 콘솔 오류 없음`, !page.consoleErrors.length, page.consoleErrors[0]?.slice(0, 200));
  } catch (e) {
    ok(name, false, '중단: ' + e.message.slice(0, 300));
    await page.screenshot(join(OUT, `fail-${name}.png`)).catch(() => {});
  } finally {
    await page.close();
  }
}

await Promise.all([scene('예시', 0), scene('긴글40', 40), scene('긴글200', 200)]);
for (const [n, p, x] of results) console.log(p ? '통과' : '실패', n, '—', x);
const bad = results.filter((r) => !r[1]).length;
console.log(`\n${results.length - bad}/${results.length} 통과 · 결과 파일 ${OUT}`);
process.exit(bad ? 1 : 0);
