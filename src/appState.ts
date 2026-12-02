import { create } from 'zustand';
import { useStore } from './store';
import { enablePersistence, saveNow } from './persist';
import { clearSessionKey, loadMeta, readCurrent, unlock, wipeAll } from './lib/storage';
import { newProject } from './lib/defaults';

type Phase = 'boot' | 'locked' | 'ready' | 'error';

interface AppState {
  phase: Phase;
  error: string | null;
  lockEnabled: boolean;
}

export const useApp = create<AppState>(() => ({ phase: 'boot', error: null, lockEnabled: !!loadMeta().lock }));

export const refreshLockState = () => useApp.setState({ lockEnabled: !!loadMeta().lock });

async function loadCurrentIntoStore() {
  const p = await readCurrent();
  useStore.getState().load(p ?? newProject());
  if (p && p.students.length) {
    useStore.getState().setPage(p.assignment ? 'result' : 'roster');
  }
  enablePersistence(true);
  useApp.setState({ phase: 'ready', error: null });
}

export async function boot() {
  const meta = loadMeta();
  if (meta.lock) {
    useApp.setState({ phase: 'locked' });
    return;
  }
  try {
    await loadCurrentIntoStore();
  } catch (e) {
    useApp.setState({ phase: 'error', error: (e as Error).message });
  }
}

export async function unlockWith(password: string): Promise<boolean> {
  const ok = await unlock(password);
  if (!ok) return false;
  try {
    await loadCurrentIntoStore();
  } catch (e) {
    useApp.setState({ phase: 'error', error: (e as Error).message });
  }
  return true;
}

export async function lockNow() {
  if (!loadMeta().lock) return;
  await saveNow();
  enablePersistence(false);
  clearSessionKey();
  useStore.getState().load(newProject());
  useApp.setState({ phase: 'locked' });
}

export async function resetEverything() {
  enablePersistence(false);
  await wipeAll();
  refreshLockState();
  useStore.getState().load(newProject());
  useStore.getState().setPage('roster');
  enablePersistence(true);
  useApp.setState({ phase: 'ready', error: null });
}
