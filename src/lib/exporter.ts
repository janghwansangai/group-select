import type { ColumnKey, Project, Student } from '../types';
import { classArgb } from './colors';
import { computeOverview, newClassMembers, newNumberMap, oldClassList, oldClassMembers, classOf } from './stats';
import { downloadBlob, fileStamp, genderLabel } from './util';
import { TEMPLATE_ORDER, FIELD_LABELS } from './importer';

// ── 출력 열 정의 ───────────────────────────────────────────
export interface Ctx {
  p: Project;
  newNo: Map<string, number>;
  byId: Map<string, Student>;
}

export function makeCtx(p: Project): Ctx {
  return { p, newNo: newNumberMap(p), byId: new Map(p.students.map((s) => [s.id, s])) };
}

export const COLUMN_ORDER: Record<'new' | 'old', ColumnKey[]> = {
  new: ['newNo', 'name', 'gender', 'oldClass', 'oldNo', 'transfer', 'slow', 'care', 'avoid', 'note'],
  old: ['oldNo', 'name', 'gender', 'newClass', 'newNo', 'transfer', 'slow', 'care', 'avoid', 'note'],
};

export function columnLabel(k: ColumnKey, listType: 'new' | 'old'): string {
  const L: Record<ColumnKey, string> = {
    newNo: listType === 'new' ? '번호' : '새 번호',
    name: '이름',
    gender: '성별',
    oldClass: '이전 반',
    oldNo: listType === 'old' ? '번호' : '이전 번호',
    newClass: '진학 반',
    transfer: '전학예정',
    slow: '학습부진',
    care: '지도요구',
    avoid: '분리 학생',
    note: '기타',
  };
  return L[k];
}

export const COLUMN_WIDTH: Record<ColumnKey, number> = {
  newNo: 6, name: 11, gender: 6, oldClass: 8, oldNo: 8, newClass: 8, transfer: 8, slow: 8, care: 8, avoid: 20, note: 26,
};

export function cellValue(k: ColumnKey, s: Student, ctx: Ctx): string {
  const K = ctx.p.meta.newClassCount;
  switch (k) {
    case 'newNo':
      return String(ctx.newNo.get(s.id) ?? '');
    case 'name':
      return s.name;
    case 'gender':
      return genderLabel(s.gender);
    case 'oldClass':
      return `${ctx.p.meta.fromGrade}-${s.oldClass}`;
    case 'oldNo':
      return String(s.number);
    case 'newClass': {
      const c = classOf(ctx.p.assignment, s.id, K);
      return c ? `${ctx.p.meta.toGrade}-${c}` : s.transfer ? '전학' : '미배정';
    }
    case 'transfer':
      return s.transfer ? 'O' : '';
    case 'slow':
      return s.slow ? 'O' : '';
    case 'care':
      return s.care ? String(s.care) : '';
    case 'avoid':
      return s.avoid
        .map((id) => ctx.byId.get(id))
        .filter((x): x is Student => !!x)
        .map((o) => `${o.name}(${o.oldClass}-${o.number})`)
        .join(', ');
    case 'note':
      return s.note;
  }
}

export function activeColumns(p: Project): ColumnKey[] {
  const sel = new Set(p.output.columns);
  sel.add('name');
  return COLUMN_ORDER[p.output.listType].filter((k) => sel.has(k));
}

export function defaultTitle(p: Project): string {
  const m = p.meta;
  return `${m.year}학년도 ${m.toGrade}학년 반편성 명단`;
}

// ── 엑셀 ───────────────────────────────────────────────────
type ExcelJSNS = typeof import('exceljs');
async function excel(): Promise<ExcelJSNS> {
  const mod = (await import('exceljs')) as unknown as ExcelJSNS & { default?: ExcelJSNS };
  return (mod.default ?? mod) as ExcelJSNS;
}

const thin = { style: 'thin' as const, color: { argb: 'FF9AA3AF' } };
const BORDER = { top: thin, left: thin, bottom: thin, right: thin };
const HEAD_FILL = { type: 'pattern' as const, pattern: 'solid' as const, fgColor: { argb: 'FFE8EEF9' } };

async function saveWorkbook(wb: import('exceljs').Workbook, filename: string) {
  const buf = await wb.xlsx.writeBuffer();
  downloadBlob(new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), filename);
}

export async function downloadTemplate(classCount = 15) {
  const ExcelJS = await excel();
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('명단');
  ws.columns = TEMPLATE_ORDER.map((k) => ({
    header: FIELD_LABELS[k],
    key: k,
    width: k === 'note' ? 30 : k === 'avoid' ? 24 : k === 'name' ? 12 : 9,
  }));
  ws.addRow({ oldClass: 1, number: 1, name: '김하늘', gender: '남', transfer: '', slow: 'O', care: 40, avoid: '1-3 이바다', note: '정서 지원 필요' });
  ws.addRow({ oldClass: 1, number: 2, name: '박나래', gender: '여', transfer: '', slow: '', care: 0, avoid: '', note: '' });
  ws.addRow({ oldClass: 1, number: 3, name: '이바다', gender: '남', transfer: 'O', slow: '', care: 75, avoid: '1-1 김하늘, 최구름(2반)', note: '' });
  ws.getRow(1).font = { bold: true };
  ws.getRow(1).eachCell((c) => {
    c.fill = HEAD_FILL;
    c.border = BORDER;
    c.alignment = { horizontal: 'center' };
  });
  for (let r = 2; r <= 400; r++) {
    ws.getCell(`D${r}`).dataValidation = { type: 'list', allowBlank: true, formulae: ['"남,여"'] };
    ws.getCell(`E${r}`).dataValidation = { type: 'list', allowBlank: true, formulae: ['"O"'] };
    ws.getCell(`F${r}`).dataValidation = { type: 'list', allowBlank: true, formulae: ['"O"'] };
    ws.getCell(`G${r}`).dataValidation = { type: 'whole', allowBlank: true, operator: 'between', formulae: [0, 100] };
  }
  ws.views = [{ state: 'frozen', ySplit: 1 }];
  const help = wb.addWorksheet('작성 방법');
  help.getColumn(1).width = 16;
  help.getColumn(2).width = 80;
  const lines: [string, string][] = [
    ['반', `현재 반 번호 (1 ~ ${classCount}). '3반', '5-3'처럼 써도 됩니다.`],
    ['번호', '현재 반의 출석 번호'],
    ['이름', '학생 이름 (필수)'],
    ['성별', '남 / 여'],
    ['전학예정', '전학 예정이면 O'],
    ['학습부진', '학습부진(기초학력 지원) 학생이면 O'],
    ['지도요구', '0 ~ 100점. 높을수록 지도가 어려운 학생. 비우면 0점'],
    ['분리학생', "같은 반이 되면 안 되는 학생. '반-번호' 또는 '반-번호 이름' 형식 추천 (예: 3-12, 3-12 김철수). 여러 명은 쉼표로 구분. 이름만 쓰면 동명이인이 없을 때만 연결됩니다."],
    ['기타', '자유롭게 적는 메모'],
    ['', ''],
    ['팁', "반별로 시트를 나누어도 됩니다. 이 경우 '반' 열을 지우고 시트 이름을 '1반', '2반'처럼 지으세요."],
  ];
  lines.forEach(([a, b]) => {
    const row = help.addRow([a, b]);
    row.getCell(1).font = { bold: true };
    row.getCell(2).alignment = { wrapText: true, vertical: 'top' };
  });
  await saveWorkbook(wb, '반편성_명단_양식.xlsx');
}

export async function exportRoster(p: Project) {
  const ExcelJS = await excel();
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('명단');
  ws.columns = TEMPLATE_ORDER.map((k) => ({ header: FIELD_LABELS[k], key: k, width: k === 'note' ? 30 : k === 'avoid' ? 28 : 10 }));
  const byId = new Map(p.students.map((s) => [s.id, s]));
  const sorted = p.students.slice().sort((a, b) => a.oldClass - b.oldClass || a.number - b.number);
  for (const s of sorted) {
    const avoid = s.avoid
      .map((id) => byId.get(id))
      .filter((x): x is Student => !!x)
      .map((o) => `${o.oldClass}-${o.number} ${o.name}`);
    if (s.avoidRaw) avoid.push(s.avoidRaw);
    ws.addRow({
      oldClass: s.oldClass, number: s.number, name: s.name, gender: genderLabel(s.gender).replace('-', ''),
      transfer: s.transfer ? 'O' : '', slow: s.slow ? 'O' : '', care: s.care, avoid: avoid.join(', '), note: s.note,
    });
  }
  ws.getRow(1).font = { bold: true };
  ws.getRow(1).eachCell((c) => (c.fill = HEAD_FILL));
  ws.views = [{ state: 'frozen', ySplit: 1 }];
  await saveWorkbook(wb, `현재명단_${p.meta.fromGrade}학년_${fileStamp()}.xlsx`);
}

export async function exportResultExcel(p: Project, classes: number[]) {
  const ExcelJS = await excel();
  const wb = new ExcelJS.Workbook();
  const ctx = makeCtx(p);
  const cols = activeColumns(p);
  const lt = p.output.listType;
  const title = p.output.title || defaultTitle(p);
  const m = p.meta;

  if (p.output.showSummary && p.assignment) {
    const ov = computeOverview(p);
    const ws = wb.addWorksheet('요약');
    ws.addRow([title + ' — 반별 요약']).font = { bold: true, size: 13 };
    ws.addRow([]);
    const head = ws.addRow(['반', '남', '여', '계', '전학예정', '학습부진', '지도요구 합', '지도요구 평균', `고지도(${p.settings.highThreshold}점+)`, '분리 위반']);
    head.eachCell((c) => {
      c.font = { bold: true };
      c.fill = HEAD_FILL;
      c.border = BORDER;
      c.alignment = { horizontal: 'center' };
    });
    for (const c of ov.classes) {
      const r = ws.addRow([`${m.toGrade}-${c.cls}`, c.m, c.f, c.total, c.transfer, c.slow, c.careSum, Math.round(c.careAvg * 10) / 10, c.high, c.violations]);
      r.eachCell((cell) => {
        cell.border = BORDER;
        cell.alignment = { horizontal: 'center' };
      });
    }
    ws.columns.forEach((c) => (c.width = 12));
  }

  const addListSheet = (name: string, heading: string, list: Student[]) => {
    const ws = wb.addWorksheet(name, { pageSetup: { paperSize: 9, orientation: 'portrait', fitToPage: true, fitToWidth: 1, fitToHeight: 0 } });
    ws.columns = cols.map((k) => ({ width: COLUMN_WIDTH[k] + 2 }));
    const t = ws.addRow([heading]);
    t.font = { bold: true, size: 14 };
    ws.mergeCells(1, 1, 1, cols.length);
    t.getCell(1).alignment = { horizontal: 'center' };
    const mm = list.filter((s) => s.gender === 'M').length;
    const ff = list.filter((s) => s.gender === 'F').length;
    const sub = ws.addRow([`남 ${mm}명 · 여 ${ff}명 · 계 ${list.length}명`]);
    ws.mergeCells(2, 1, 2, cols.length);
    sub.getCell(1).alignment = { horizontal: 'right' };
    sub.font = { color: { argb: 'FF555555' } };
    const head = ws.addRow(cols.map((k) => columnLabel(k, lt)));
    head.eachCell((c) => {
      c.font = { bold: true };
      c.fill = HEAD_FILL;
      c.border = BORDER;
      c.alignment = { horizontal: 'center', vertical: 'middle' };
    });
    for (const s of list) {
      const r = ws.addRow(cols.map((k) => {
        const v = cellValue(k, s, ctx);
        return /^\d+$/.test(v) && (k === 'newNo' || k === 'oldNo' || k === 'care') ? Number(v) : v;
      }));
      r.eachCell({ includeEmpty: true }, (cell, ci) => {
        const k = cols[ci - 1];
        cell.border = BORDER;
        cell.alignment = { horizontal: k === 'note' || k === 'avoid' ? 'left' : 'center', vertical: 'middle', wrapText: k === 'note' || k === 'avoid' };
        if (p.output.classColor && k === 'oldClass') {
          cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: classArgb(s.oldClass, true) } };
        }
        if (p.output.classColor && k === 'newClass') {
          const nc = classOf(p.assignment, s.id, m.newClassCount);
          if (nc) cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFEFF3FB' } };
        }
        if (k === 'gender') cell.font = { color: { argb: s.gender === 'M' ? 'FF2F5BD3' : s.gender === 'F' ? 'FFD0367A' : 'FF666666' } };
      });
    }
    ws.views = [{ state: 'frozen', ySplit: 3 }];
  };

  if (lt === 'new') {
    for (const k of classes) addListSheet(`${m.toGrade}-${k}반`, `${title} (${m.toGrade}학년 ${k}반)`, newClassMembers(p, k));
  } else {
    for (const k of classes) addListSheet(`${m.fromGrade}-${k}반`, `${title} (${m.fromGrade}학년 ${k}반 → 진학 반)`, oldClassMembers(p, k));
  }

  // 전체 시트
  const all = wb.addWorksheet('전체');
  const allCols = ['진학 반', '새 번호', '이름', '성별', '이전 반', '이전 번호', '전학예정', '학습부진', '지도요구', '분리 학생', '기타'];
  all.columns = allCols.map((h, i) => ({ header: h, width: [8, 8, 11, 6, 8, 9, 9, 9, 9, 24, 30][i] }));
  all.getRow(1).eachCell((c) => {
    c.font = { bold: true };
    c.fill = HEAD_FILL;
    c.border = BORDER;
  });
  const sorted = p.students.slice().sort((a, b) => {
    const ca = classOf(p.assignment, a.id, m.newClassCount) ?? 999;
    const cb = classOf(p.assignment, b.id, m.newClassCount) ?? 999;
    return ca - cb || (ctx.newNo.get(a.id) ?? 0) - (ctx.newNo.get(b.id) ?? 0);
  });
  for (const s of sorted) {
    const nc = classOf(p.assignment, s.id, m.newClassCount);
    all.addRow([
      nc ? `${m.toGrade}-${nc}` : '미배정', ctx.newNo.get(s.id) ?? '', s.name, genderLabel(s.gender), `${m.fromGrade}-${s.oldClass}`, s.number,
      s.transfer ? 'O' : '', s.slow ? 'O' : '', s.care || '', cellValue('avoid', s, ctx), s.note,
    ]);
  }
  all.autoFilter = { from: 'A1', to: 'K1' };
  all.views = [{ state: 'frozen', ySplit: 1 }];

  const kind = lt === 'new' ? '진학반명단' : '이전반명단';
  await saveWorkbook(wb, `${m.year}_${m.toGrade}학년_${kind}_${fileStamp()}.xlsx`);
}

// ── PDF ────────────────────────────────────────────────────
export async function exportPdf(pages: HTMLElement[], filename: string, onProgress?: (i: number, n: number) => void) {
  const [{ default: html2canvas }, { jsPDF }] = await Promise.all([import('html2canvas'), import('jspdf')]);
  const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4', compress: true });
  for (let i = 0; i < pages.length; i++) {
    onProgress?.(i + 1, pages.length);
    const el = pages[i];
    const canvas = await html2canvas(el, {
      scale: 2,
      backgroundColor: '#ffffff',
      logging: false,
      onclone: (doc) => {
        const root = doc.querySelector('.print-root') as HTMLElement | null;
        if (root) {
          root.style.left = '0px';
          root.style.top = '0px';
          root.style.position = 'absolute';
        }
      },
    });
    const img = canvas.toDataURL('image/jpeg', 0.93);
    if (i > 0) pdf.addPage();
    pdf.addImage(img, 'JPEG', 0, 0, 210, 297);
  }
  pdf.save(filename);
}

export function oldClassesOf(p: Project) {
  return oldClassList(p);
}
