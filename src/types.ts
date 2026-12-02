export type Gender = 'M' | 'F' | '';

export interface Student {
  id: string;
  oldClass: number; // 현재(이전) 반
  number: number; // 현재 번호
  name: string;
  gender: Gender;
  transfer: boolean; // 전학예정
  slow: boolean; // 학습부진
  care: number; // 지도요구 수치 0~100
  avoid: string[]; // 같은 반 배정 불가 학생 id
  avoidRaw?: string; // 아직 학생과 연결되지 않은 분리 학생 입력값
  twins: string[]; // 쌍둥이(세쌍둥이) 형제 id
  twinsRaw?: string;
  together: string[]; // 반드시 같은 반에 배정할 학생 id
  togetherRaw?: string;
  note: string; // 기타 내용
}

export interface Meta {
  schoolName: string;
  year: string; // 편성 학년도 (예: 2027)
  fromGrade: number;
  toGrade: number;
  oldClassCount: number;
  newClassCount: number;
}

/** 0 끄기 · 1 낮음 · 2 보통 · 3 높음 */
export type Level = 0 | 1 | 2 | 3;

export type BaseMethod = 'cycle' | 'snake' | 'random';
export type TransferMode = 'spread' | 'exclude' | 'normal';
export type Strength = 'none' | 'fast' | 'normal' | 'thorough';
/** 쌍둥이: 다른 반으로 · 같은 반으로 · 상관없음 */
export type TwinMode = 'apart' | 'together' | 'free';

export interface AssignSettings {
  method: BaseMethod;
  genderBalance: boolean;
  slow: Level;
  care: Level;
  high: Level;
  highThreshold: number;
  mix: Level;
  avoid: boolean;
  together: boolean; // 같은 반 배정 학생 함께 두기
  twinMode: TwinMode;
  sameNameApart: boolean; // 동명이인은 다른 반으로
  keepLocks: boolean;
  transferMode: TransferMode;
  strength: Strength;
  seed: number;
}

export type NumberingMode = 'name' | 'maleFirst' | 'femaleFirst';
export type ColumnKey =
  | 'newNo'
  | 'name'
  | 'gender'
  | 'oldClass'
  | 'oldNo'
  | 'newClass'
  | 'transfer'
  | 'slow'
  | 'care'
  | 'avoid'
  | 'marks'
  | 'note';

export interface OutputSettings {
  listType: 'new' | 'old';
  layout: 'list' | 'split';
  numbering: NumberingMode;
  title: string;
  columns: ColumnKey[];
  classColor: boolean;
  showSummary: boolean;
  classes: number[] | null; // null = 전체
}

export type Assignment = Record<string, number>;

export interface RunInfo {
  at: number;
  seed: number;
  cost: number;
  remainingViolations: number;
}

export interface Project {
  version: 1;
  meta: Meta;
  students: Student[];
  settings: AssignSettings;
  assignment: Assignment | null;
  locks: Record<string, boolean>;
  output: OutputSettings;
  lastRun: RunInfo | null;
  updatedAt: number;
}
