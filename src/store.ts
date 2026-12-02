import { create } from 'zustand';
import type { Assignment, AssignSettings, Meta, OutputSettings, Project, RunInfo, Student } from './types';
import { newProject } from './lib/defaults';
import { cleanRelations, REL_KEYS, type RelKey } from './lib/relations';

export type Page = 'roster' | 'settings' | 'result' | 'board' | 'output' | 'storage';

interface State {
  project: Project;
  page: Page;
  past: { assignment: Assignment | null; locks: Record<string, boolean> }[];
  future: { assignment: Assignment | null; locks: Record<string, boolean> }[];
  setPage: (p: Page) => void;
  load: (p: Project) => void;
  updateMeta: (m: Partial<Meta>) => void;
  setStudents: (list: Student[]) => void;
  updateStudent: (id: string, patch: Partial<Student>) => void;
  addStudent: (s: Student) => void;
  removeStudents: (ids: string[]) => void;
  /** 한 학생의 분리·쌍둥이·같은 반 배정 학생을 정함 (상대 학생에게도 자동 반영) */
  setRelations: (id: string, rel: Record<RelKey, string[]>) => void;
  updateSettings: (s: Partial<AssignSettings>) => void;
  updateOutput: (o: Partial<OutputSettings>) => void;
  applyAssignment: (a: Assignment, info: RunInfo) => void;
  moveStudent: (id: string, cls: number | null) => void;
  swapStudents: (a: string, b: string) => void;
  toggleLock: (id: string) => void;
  clearAssignment: () => void;
  undo: () => void;
  redo: () => void;
}

const touch = (p: Project): Project => ({ ...p, updatedAt: Date.now() });

export const useStore = create<State>((set, get) => {
  const snapshot = () => {
    const { assignment, locks } = get().project;
    return { assignment: assignment ? { ...assignment } : null, locks: { ...locks } };
  };
  const pushHistory = () => set((st) => ({ past: [...st.past.slice(-79), snapshot()], future: [] }));

  return {
    project: newProject(),
    page: 'roster',
    past: [],
    future: [],
    setPage: (page) => set({ page }),
    load: (project) => set({ project, past: [], future: [] }),
    updateMeta: (m) => set((st) => ({ project: touch({ ...st.project, meta: { ...st.project.meta, ...m } }) })),
    setStudents: (students) => set((st) => ({ project: touch({ ...st.project, students }) })),
    updateStudent: (id, patch) =>
      set((st) => ({
        project: touch({ ...st.project, students: st.project.students.map((s) => (s.id === id ? { ...s, ...patch } : s)) }),
      })),
    addStudent: (s) => set((st) => ({ project: touch({ ...st.project, students: [...st.project.students, s] }) })),
    removeStudents: (ids) =>
      set((st) => {
        const del = new Set(ids);
        const students = cleanRelations(st.project.students.filter((s) => !del.has(s.id)));
        const assignment = st.project.assignment ? { ...st.project.assignment } : null;
        const locks = { ...st.project.locks };
        for (const id of ids) {
          if (assignment) delete assignment[id];
          delete locks[id];
        }
        return { project: touch({ ...st.project, students, assignment, locks }) };
      }),
    setRelations: (id, rel) =>
      set((st) => {
        let students = st.project.students;
        // 쌍둥이 묶음에서 뺀 학생은 묶음 전체에서 빠짐 (세쌍둥이 중 한 명을 뺄 때)
        const me = students.find((s) => s.id === id);
        const removed = new Set((me?.twins ?? []).filter((x) => !rel.twins.includes(x)));
        if (removed.size) {
          const group = new Set([id, ...rel.twins]);
          students = students.map((s) =>
            removed.has(s.id) ? { ...s, twins: s.twins.filter((x) => !group.has(x)) } : group.has(s.id) ? { ...s, twins: s.twins.filter((x) => !removed.has(x)) } : s,
          );
        }
        for (const k of REL_KEYS) {
          const want = new Set(rel[k].filter((x) => x !== id));
          students = students.map((s) => {
            if (s.id === id) return { ...s, [k]: [...want] };
            const has = s[k].includes(id);
            if (want.has(s.id) && !has) return { ...s, [k]: [...s[k], id] };
            if (!want.has(s.id) && has) return { ...s, [k]: s[k].filter((a) => a !== id) };
            return s;
          });
        }
        return { project: touch({ ...st.project, students: cleanRelations(students) }) };
      }),
    updateSettings: (s) => set((st) => ({ project: touch({ ...st.project, settings: { ...st.project.settings, ...s } }) })),
    updateOutput: (o) => set((st) => ({ project: touch({ ...st.project, output: { ...st.project.output, ...o } }) })),
    applyAssignment: (a, info) => {
      pushHistory();
      set((st) => ({ project: touch({ ...st.project, assignment: a, lastRun: info }) }));
    },
    moveStudent: (id, cls) => {
      pushHistory();
      set((st) => {
        const assignment = { ...(st.project.assignment || {}) };
        if (cls == null) delete assignment[id];
        else assignment[id] = cls;
        return { project: touch({ ...st.project, assignment }) };
      });
    },
    swapStudents: (a, b) => {
      const asg = get().project.assignment || {};
      if (asg[a] === asg[b]) return;
      pushHistory();
      set((st) => {
        const assignment = { ...(st.project.assignment || {}) };
        const ca = assignment[a];
        const cb = assignment[b];
        if (cb == null) delete assignment[a];
        else assignment[a] = cb;
        if (ca == null) delete assignment[b];
        else assignment[b] = ca;
        return { project: touch({ ...st.project, assignment }) };
      });
    },
    toggleLock: (id) => {
      pushHistory();
      set((st) => {
        const locks = { ...st.project.locks };
        if (locks[id]) delete locks[id];
        else locks[id] = true;
        return { project: touch({ ...st.project, locks }) };
      });
    },
    clearAssignment: () => {
      pushHistory();
      set((st) => ({ project: touch({ ...st.project, assignment: null, lastRun: null }) }));
    },
    undo: () => {
      const { past } = get();
      if (!past.length) return;
      const prev = past[past.length - 1];
      const cur = snapshot();
      set((st) => ({
        past: st.past.slice(0, -1),
        future: [cur, ...st.future].slice(0, 80),
        project: touch({ ...st.project, ...prev }),
      }));
    },
    redo: () => {
      const { future } = get();
      if (!future.length) return;
      const next = future[0];
      const cur = snapshot();
      set((st) => ({
        future: st.future.slice(1),
        past: [...st.past, cur],
        project: touch({ ...st.project, ...next }),
      }));
    },
  };
});

// ── 알림(토스트) ───────────────────────────────────────────
export interface Toast {
  id: number;
  text: string;
  kind: 'info' | 'ok' | 'warn' | 'error';
  action?: { label: string; run: () => void };
}
interface ToastState {
  toasts: Toast[];
  push: (t: Omit<Toast, 'id'>, ms?: number) => number;
  dismiss: (id: number) => void;
}
let toastId = 1;
export const useToasts = create<ToastState>((set, get) => ({
  toasts: [],
  push: (t, ms = 3200) => {
    const id = toastId++;
    set({ toasts: [...get().toasts.slice(-3), { ...t, id }] });
    setTimeout(() => get().dismiss(id), ms);
    return id;
  },
  dismiss: (id) => set({ toasts: get().toasts.filter((t) => t.id !== id) }),
}));
export const toast = (text: string, kind: Toast['kind'] = 'info', action?: Toast['action']) =>
  useToasts.getState().push({ text, kind, action }, action ? 6000 : 3200);
