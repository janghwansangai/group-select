// 이전 반을 구분하는 색상표 (서로 구별이 잘 되도록 고른 20색)
const PALETTE = [
  '#e6194b', '#3cb44b', '#4363d8', '#f58231', '#911eb4',
  '#2bb5d8', '#e040c8', '#9bc53d', '#469990', '#9a6324',
  '#800000', '#808000', '#000075', '#f2c500', '#f48fb1',
  '#9575cd', '#26a69a', '#ff8a65', '#78909c', '#37474f',
];

export function classColor(n: number): string {
  if (n >= 1 && n <= PALETTE.length) return PALETTE[n - 1];
  const hue = Math.round((n * 137.508) % 360);
  return `hsl(${hue} 60% 45%)`;
}

function luminance(hex: string): number {
  const m = hex.match(/^#([0-9a-f]{6})$/i);
  if (!m) return 0.3;
  const v = parseInt(m[1], 16);
  const ch = [(v >> 16) & 255, (v >> 8) & 255, v & 255].map((c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2];
}

export function classTextColor(n: number): string {
  return luminance(classColor(n)) > 0.45 ? '#1b1b1b' : '#ffffff';
}

/** 행 배경 등에 쓰는 옅은 색 */
export function classTint(n: number, alpha = 0.14): string {
  const c = classColor(n);
  const m = c.match(/^#([0-9a-f]{6})$/i);
  if (!m) return `hsl(${Math.round((n * 137.508) % 360)} 60% 45% / ${alpha})`;
  const v = parseInt(m[1], 16);
  return `rgba(${(v >> 16) & 255}, ${(v >> 8) & 255}, ${v & 255}, ${alpha})`;
}

/** 엑셀용 ARGB */
export function classArgb(n: number, light = false): string {
  const c = classColor(n);
  const m = c.match(/^#([0-9a-f]{6})$/i);
  let r = 120, g = 120, b = 120;
  if (m) {
    const v = parseInt(m[1], 16);
    r = (v >> 16) & 255; g = (v >> 8) & 255; b = v & 255;
  }
  if (light) {
    r = Math.round(r + (255 - r) * 0.8);
    g = Math.round(g + (255 - g) * 0.8);
    b = Math.round(b + (255 - b) * 0.8);
  }
  const h = (x: number) => x.toString(16).padStart(2, '0');
  return ('FF' + h(r) + h(g) + h(b)).toUpperCase();
}

/** 지도요구 수치 색 (0 → 회색, 100 → 진한 빨강) */
export function careColor(v: number): string {
  if (v <= 0) return '#c9ced6';
  if (v < 30) return '#f2b01e';
  if (v < 60) return '#f07a22';
  return '#d6332a';
}
