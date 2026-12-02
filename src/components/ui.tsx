import { useEffect, useRef, useState, type ReactNode, type ButtonHTMLAttributes } from 'react';
import { create } from 'zustand';
import type { Student } from '../types';
import { careColor, classColor, classTextColor } from '../lib/colors';
import { byIdOf, ruleProblem, RULE_SHORT, sameNameMap, type RuleLink } from '../lib/relations';
import { useStore } from '../store';

// ── 아이콘 ─────────────────────────────────────────────────
const ICONS: Record<string, ReactNode> = {
  upload: (<><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" /><polyline points="17 8 12 3 7 8" /><line x1="12" y1="3" x2="12" y2="15" /></>),
  download: (<><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" /><polyline points="7 10 12 15 17 10" /><line x1="12" y1="15" x2="12" y2="3" /></>),
  clipboard: (<><rect x="8" y="2" width="8" height="4" rx="1" /><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2" /></>),
  users: (<><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M22 21v-2a4 4 0 0 0-3-3.87" /><path d="M16 3.13a4 4 0 0 1 0 7.75" /></>),
  sliders: (<><line x1="4" y1="21" x2="4" y2="14" /><line x1="4" y1="10" x2="4" y2="3" /><line x1="12" y1="21" x2="12" y2="12" /><line x1="12" y1="8" x2="12" y2="3" /><line x1="20" y1="21" x2="20" y2="16" /><line x1="20" y1="12" x2="20" y2="3" /><line x1="1" y1="14" x2="7" y2="14" /><line x1="9" y1="8" x2="15" y2="8" /><line x1="17" y1="16" x2="23" y2="16" /></>),
  play: <polygon points="7 4 20 12 7 20 7 4" />,
  columns: (<><rect x="3" y="3" width="18" height="18" rx="2" /><path d="M9 3v18" /><path d="M15 3v18" /></>),
  split: (<><rect x="3" y="3" width="18" height="18" rx="2" /><path d="M12 3v18" /></>),
  printer: (<><polyline points="6 9 6 2 18 2 18 9" /><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2" /><rect x="6" y="14" width="12" height="8" /></>),
  file: (<><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" /><polyline points="14 2 14 8 20 8" /></>),
  sheet: (<><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" /><polyline points="14 2 14 8 20 8" /><path d="M8 13h8M8 17h8M12 11v8" /></>),
  save: (<><path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z" /><polyline points="17 21 17 13 7 13 7 21" /><polyline points="7 3 7 8 15 8" /></>),
  lock: (<><rect x="4" y="11" width="16" height="10" rx="2" /><path d="M8 11V7a4 4 0 0 1 8 0v4" /></>),
  unlock: (<><rect x="4" y="11" width="16" height="10" rx="2" /><path d="M8 11V7a4 4 0 0 1 7.8-1.2" /></>),
  undo: (<><path d="M3 7v6h6" /><path d="M21 17a9 9 0 0 0-9-9 9 9 0 0 0-6 2.3L3 13" /></>),
  redo: (<><path d="M21 7v6h-6" /><path d="M3 17a9 9 0 0 1 9-9 9 9 0 0 1 6 2.3l3 2.7" /></>),
  search: (<><circle cx="11" cy="11" r="7" /><line x1="21" y1="21" x2="16.65" y2="16.65" /></>),
  x: (<><line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" /></>),
  check: <polyline points="20 6 9 17 4 12" />,
  alert: (<><path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" /><line x1="12" y1="9" x2="12" y2="13" /><line x1="12" y1="17" x2="12.01" y2="17" /></>),
  info: (<><circle cx="12" cy="12" r="10" /><line x1="12" y1="16" x2="12" y2="12" /><line x1="12" y1="8" x2="12.01" y2="8" /></>),
  arrowRight: (<><line x1="5" y1="12" x2="19" y2="12" /><polyline points="12 5 19 12 12 19" /></>),
  sparkles: (<><path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z" /><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z" /></>),
  trash: (<><polyline points="3 6 5 6 21 6" /><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" /><path d="M10 11v6M14 11v6" /><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2" /></>),
  plus: (<><line x1="12" y1="5" x2="12" y2="19" /><line x1="5" y1="12" x2="19" y2="12" /></>),
  pencil: <path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z" />,
  swap: (<><polyline points="17 1 21 5 17 9" /><path d="M3 11V9a4 4 0 0 1 4-4h14" /><polyline points="7 23 3 19 7 15" /><path d="M21 13v2a4 4 0 0 1-4 4H3" /></>),
  shield: <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />,
  folder: <path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z" />,
  history: (<><path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" /><path d="M3 3v5h5" /><path d="M12 7v5l4 2" /></>),
  ban: (<><circle cx="12" cy="12" r="9" /><line x1="5.6" y1="5.6" x2="18.4" y2="18.4" /></>),
  note: <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />,
  refresh: (<><polyline points="23 4 23 10 17 10" /><polyline points="1 20 1 14 7 14" /><path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15" /></>),
  eye: (<><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" /><circle cx="12" cy="12" r="3" /></>),
  table: (<><rect x="3" y="3" width="18" height="18" rx="2" /><path d="M3 9h18M3 15h18M9 3v18" /></>),
  shuffle: (<><polyline points="16 3 21 3 21 8" /><line x1="4" y1="20" x2="21" y2="3" /><polyline points="21 16 21 21 16 21" /><line x1="15" y1="15" x2="21" y2="21" /><line x1="4" y1="4" x2="9" y2="9" /></>),
  key: (<><circle cx="7.5" cy="15.5" r="5.5" /><path d="m21 2-9.6 9.6" /><path d="m15.5 7.5 3 3L22 7l-3-3" /></>),
  grip: (<><circle cx="9" cy="6" r="1.2" /><circle cx="15" cy="6" r="1.2" /><circle cx="9" cy="12" r="1.2" /><circle cx="15" cy="12" r="1.2" /><circle cx="9" cy="18" r="1.2" /><circle cx="15" cy="18" r="1.2" /></>),
  chevronDown: <polyline points="6 9 12 15 18 9" />,
  chevronRight: <polyline points="9 6 15 12 9 18" />,
  school: (<><path d="M22 10 12 5 2 10l10 5 10-5z" /><path d="M6 12v5c3 2 9 2 12 0v-5" /></>),
  help: (<><circle cx="12" cy="12" r="10" /><path d="M9.1 9a3 3 0 0 1 5.8 1c0 2-3 3-3 3" /><line x1="12" y1="17" x2="12.01" y2="17" /></>),
  bug: (<><rect x="8" y="6" width="8" height="14" rx="4" /><path d="M9 6.5 7.5 4M15 6.5 16.5 4M8 11H4M20 11h-4M8 16H4.5M19.5 16H16M12 10v9" /></>),
  external: (<><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" /><polyline points="15 3 21 3 21 9" /><line x1="10" y1="14" x2="21" y2="3" /></>),
  book: (<><path d="M2 4h6a4 4 0 0 1 4 4v13a3 3 0 0 0-3-3H2z" /><path d="M22 4h-6a4 4 0 0 0-4 4v13a3 3 0 0 1 3-3h7z" /></>),
  link: (<><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" /><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" /></>),
  twins: (<><circle cx="8" cy="7" r="3.2" /><circle cx="16" cy="7" r="3.2" /><path d="M2.5 20v-1.5A4.5 4.5 0 0 1 7 14h2a4.5 4.5 0 0 1 4.5 4.5V20" /><path d="M10.5 20v-1.5A4.5 4.5 0 0 1 15 14h2a4.5 4.5 0 0 1 4.5 4.5V20" /></>),
  idcard: (<><rect x="2.5" y="5" width="19" height="14" rx="2" /><circle cx="8.5" cy="11" r="2.3" /><path d="M5 16.5a3.6 3.6 0 0 1 7 0" /><path d="M14.5 10h4M14.5 13.5h3" /></>),
  gift: (<><rect x="3" y="8" width="18" height="4" rx="1" /><path d="M12 8v13M19 12v7a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-7" /><path d="M7.5 8a2.5 2.5 0 0 1 0-5C11 3 12 8 12 8s1-5 4.5-5a2.5 2.5 0 0 1 0 5" /></>),
};

export type IconName = keyof typeof ICONS;

export function Icon({ name, size = 18, className = '', strokeWidth = 2 }: { name: string; size?: number; className?: string; strokeWidth?: number }) {
  return (
    <svg className={`icon ${className}`} width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {ICONS[name]}
    </svg>
  );
}

// ── 버튼 ───────────────────────────────────────────────────
type BtnProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger' | 'soft';
  size?: 'sm' | 'md' | 'lg';
  icon?: string;
  busy?: boolean;
};
export function Button({ variant = 'secondary', size = 'md', icon, busy, children, className = '', disabled, ...rest }: BtnProps) {
  return (
    <button className={`btn btn-${variant} btn-${size} ${className}`} disabled={disabled || busy} {...rest}>
      {busy ? <span className="spinner" /> : icon ? <Icon name={icon} size={size === 'lg' ? 20 : size === 'sm' ? 15 : 17} /> : null}
      {children}
    </button>
  );
}

// ── 모달 ───────────────────────────────────────────────────
export function Modal({ title, onClose, children, footer, width = 560, subtitle }: { title: ReactNode; subtitle?: ReactNode; onClose: () => void; children: ReactNode; footer?: ReactNode; width?: number }) {
  useEffect(() => {
    // 오류 신고 창(섀도 DOM)에서 누른 Esc는 그 창만 닫히도록 무시
    const h = (e: KeyboardEvent) => e.key === 'Escape' && !(e.target as HTMLElement | null)?.shadowRoot && onClose();
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [onClose]);
  return (
    <div className="modal-overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal" style={{ width: `min(${width}px, calc(100vw - 32px))` }} role="dialog" aria-modal="true">
        <div className="modal-head">
          <div>
            <h3>{title}</h3>
            {subtitle && <p className="muted">{subtitle}</p>}
          </div>
          <button className="icon-btn" onClick={onClose} aria-label="닫기">
            <Icon name="x" />
          </button>
        </div>
        <div className="modal-body">{children}</div>
        {footer && <div className="modal-foot">{footer}</div>}
      </div>
    </div>
  );
}

// ── 확인/입력 대화상자 ──────────────────────────────────────
interface DialogReq {
  kind: 'confirm' | 'prompt';
  title: string;
  message?: ReactNode;
  okLabel?: string;
  danger?: boolean;
  inputType?: string;
  placeholder?: string;
  resolve: (v: string | boolean | null) => void;
}
const useDialog = create<{ req: DialogReq | null }>(() => ({ req: null }));

export function askConfirm(o: { title: string; message?: ReactNode; okLabel?: string; danger?: boolean }): Promise<boolean> {
  return new Promise((resolve) => useDialog.setState({ req: { kind: 'confirm', ...o, resolve: (v) => resolve(!!v) } }));
}
export function askText(o: { title: string; message?: ReactNode; okLabel?: string; inputType?: string; placeholder?: string }): Promise<string | null> {
  return new Promise((resolve) => useDialog.setState({ req: { kind: 'prompt', ...o, resolve: (v) => resolve(typeof v === 'string' ? v : null) } }));
}

export function DialogHost() {
  const req = useDialog((s) => s.req);
  const [val, setVal] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    setVal('');
    if (req?.kind === 'prompt') setTimeout(() => inputRef.current?.focus(), 30);
  }, [req]);
  if (!req) return null;
  const close = (v: string | boolean | null) => {
    useDialog.setState({ req: null });
    req.resolve(v);
  };
  return (
    <Modal
      title={req.title}
      onClose={() => close(req.kind === 'confirm' ? false : null)}
      width={440}
      footer={
        <>
          <Button variant="ghost" onClick={() => close(req.kind === 'confirm' ? false : null)}>취소</Button>
          <Button variant={req.danger ? 'danger' : 'primary'} onClick={() => close(req.kind === 'confirm' ? true : val)} autoFocus={req.kind === 'confirm'}>
            {req.okLabel || '확인'}
          </Button>
        </>
      }
    >
      {req.message && <div className="dialog-msg">{req.message}</div>}
      {req.kind === 'prompt' && (
        <input
          ref={inputRef}
          className="input"
          type={req.inputType || 'text'}
          placeholder={req.placeholder}
          value={val}
          onChange={(e) => setVal(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && close(val)}
          style={{ width: '100%', marginTop: 8 }}
        />
      )}
    </Modal>
  );
}

// ── 입력 요소 ──────────────────────────────────────────────
export function Segmented<T extends string | number>({ value, options, onChange, size = 'md' }: { value: T; options: { value: T; label: ReactNode; title?: string }[]; onChange: (v: T) => void; size?: 'sm' | 'md' }) {
  return (
    <div className={`segmented seg-${size}`} role="radiogroup">
      {options.map((o) => (
        <button key={String(o.value)} role="radio" aria-checked={o.value === value} className={o.value === value ? 'on' : ''} onClick={() => onChange(o.value)} title={o.title} type="button">
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Toggle({ checked, onChange, label, disabled }: { checked: boolean; onChange: (v: boolean) => void; label?: ReactNode; disabled?: boolean }) {
  return (
    <label className={`toggle ${disabled ? 'disabled' : ''}`}>
      <input type="checkbox" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
      <span className="track"><span className="thumb" /></span>
      {label && <span className="toggle-label">{label}</span>}
    </label>
  );
}

export function NumberInput({ value, onChange, min, max, width = 72, suffix }: { value: number; onChange: (v: number) => void; min?: number; max?: number; width?: number; suffix?: string }) {
  const [text, setText] = useState(String(value));
  useEffect(() => setText(String(value)), [value]);
  const commit = () => {
    let v = parseInt(text, 10);
    if (!isFinite(v)) v = value;
    if (min !== undefined) v = Math.max(min, v);
    if (max !== undefined) v = Math.min(max, v);
    setText(String(v));
    if (v !== value) onChange(v);
  };
  return (
    <span className="num-input">
      <input className="input" style={{ width }} inputMode="numeric" value={text} onChange={(e) => setText(e.target.value.replace(/[^\d-]/g, ''))} onBlur={commit} onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()} />
      {suffix && <span className="suffix">{suffix}</span>}
    </span>
  );
}

// ── 학생 표시 요소 ─────────────────────────────────────────
export function OldClassChip({ cls, grade, compact }: { cls: number; grade?: number; compact?: boolean }) {
  return (
    <span className={`class-chip ${compact ? 'compact' : ''}`} style={{ background: classColor(cls), color: classTextColor(cls) }} title={`이전 ${grade ? grade + '학년 ' : ''}${cls}반`}>
      {compact ? cls : grade ? `${grade}-${cls}` : `${cls}반`}
    </span>
  );
}

export function NewClassChip({ cls, grade }: { cls: number | null; grade?: number }) {
  if (!cls) return <span className="new-chip none">미배정</span>;
  return (
    <span className="new-chip" title={`진학 반 ${grade ? grade + '학년 ' : ''}${cls}반`}>
      <Icon name="arrowRight" size={11} strokeWidth={3} />
      {grade ? `${grade}-${cls}` : `${cls}반`}
    </span>
  );
}

export function GenderMark({ g }: { g: string }) {
  return <span className={`gender-mark g-${g || 'U'}`}>{g === 'M' ? '남' : g === 'F' ? '여' : '?'}</span>;
}

/** '3-12 김민준' 처럼 이전 반-번호와 이름 */
export const whoLabel = (s: Student) => `${s.oldClass}-${s.number} ${s.name}`;

export function StudentTags({ s, violation, locked, showCare = true }: { s: Student; violation?: RuleLink[]; locked?: boolean; showCare?: boolean }) {
  const students = useStore((st) => st.project.students);
  const byId = byIdOf(students);
  const same = sameNameMap(students).get(s.id);
  const names = (ids: string[]) => ids.map((id) => byId.get(id)).filter((x): x is Student => !!x).map(whoLabel).join(', ');
  const bad = new Set((violation ?? []).map((v) => v.kind));
  return (
    <span className="tags">
      {locked && (
        <span className="tag tag-lock" title="위치 잠금 (재배정해도 이 반에 유지)">
          <Icon name="lock" size={11} strokeWidth={2.5} />
        </span>
      )}
      {s.twins.length > 0 && !bad.has('twin') && (
        <span className="tag tag-twin" title={`쌍둥이: ${names(s.twins)}`}>쌍둥이</span>
      )}
      {same && !bad.has('sameName') && (
        <span className="tag tag-same" title={`동명이인: ${same.map(whoLabel).join(', ')}`}>동명</span>
      )}
      {s.transfer && <span className="tag tag-transfer" title="전학예정">전학</span>}
      {s.slow && <span className="tag tag-slow" title="학습부진">부진</span>}
      {showCare && s.care > 0 && (
        <span className="tag tag-care" style={{ background: careColor(s.care) }} title={`지도요구 ${s.care}점`}>
          {s.care}
        </span>
      )}
      {violation && violation.length > 0 && (
        <span className="tag tag-violation" title={violation.map((v) => `${ruleProblem(v.kind, v.apart)}: ${whoLabel(v.other)}`).join('\n')}>
          <Icon name="alert" size={11} strokeWidth={2.5} />
          {RULE_SHORT[violation[0].kind]}
        </span>
      )}
      {s.avoid.length > 0 && !bad.has('avoid') && (
        <span className="tag tag-avoid" title={`분리 학생(같은 반 불가): ${names(s.avoid)}`}>
          <Icon name="ban" size={11} strokeWidth={2.5} />
          {s.avoid.length}
        </span>
      )}
      {s.together.length > 0 && !bad.has('together') && (
        <span className="tag tag-together" title={`같은 반 배정: ${names(s.together)}`}>
          <Icon name="link" size={11} strokeWidth={2.5} />
          {s.together.length}
        </span>
      )}
      {s.note && (
        <span className="tag tag-note" title={s.note}>
          <Icon name="note" size={11} strokeWidth={2.5} />
        </span>
      )}
    </span>
  );
}

export function EmptyState({ icon, title, children }: { icon: string; title: string; children?: ReactNode }) {
  return (
    <div className="empty">
      <div className="empty-icon">
        <Icon name={icon} size={30} />
      </div>
      <h3>{title}</h3>
      {children}
    </div>
  );
}

export function PageHeader({ step, title, desc, actions }: { step?: number; title: string; desc?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="page-head">
      <div>
        <div className="page-title">
          {step && <span className="step-badge">{step}</span>}
          <h2>{title}</h2>
        </div>
        {desc && <p className="page-desc">{desc}</p>}
      </div>
      {actions && <div className="page-actions">{actions}</div>}
    </div>
  );
}
