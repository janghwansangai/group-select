import { useEffect, useRef, useState } from 'react';
import { useStore, toast } from '../store';
import { Button, Icon, NumberInput, PageHeader, Segmented, Toggle, askConfirm, askText } from '../components/ui';
import {
  backupFolderName, changePassword, clearBackupFolder, decryptFile, deleteBackup, exportEncrypted, folderBackupSupported, isEncryptedFile,
  listBackups, loadMeta, pickBackupFolder, readBackup, saveMeta, unlock, type AppMeta, type BackupInfo,
} from '../lib/storage';
import { cryptoAvailable } from '../lib/crypto';
import { newProject, normalizeProject } from '../lib/defaults';
import { downloadBlob, fileStamp, formatDateTime } from '../lib/util';
import { snapshot, useSave, saveNow } from '../persist';
import { lockNow, refreshLockState, resetEverything } from '../appState';
import type { Project } from '../types';

export function StoragePage() {
  const project = useStore((s) => s.project);
  const [meta, setMeta] = useState<AppMeta>(loadMeta);
  const [backups, setBackups] = useState<BackupInfo[]>([]);
  const tick = useSave((s) => s.backupTick);
  const [folder, setFolder] = useState<string | null>(backupFolderName());
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    listBackups().then(setBackups).catch(() => setBackups([]));
  }, [tick]);

  const patchMeta = (m: Partial<AppMeta>) => {
    const next = { ...loadMeta(), ...m };
    saveMeta(next);
    setMeta(next);
  };

  const fileName = () => `반편성_${project.meta.year}_${project.meta.toGrade}학년_${fileStamp()}.json`;
  const saveFile = async () => {
    const text = await exportEncrypted(project);
    downloadBlob(new Blob([text], { type: 'application/json' }), fileName());
    toast(meta.lock ? '암호화된 작업 파일을 저장했습니다. 열 때 같은 비밀번호가 필요해요.' : '작업 파일을 저장했습니다.', 'ok');
  };

  const openFile = async (file: File) => {
    try {
      let obj: unknown = JSON.parse(await file.text());
      if (isEncryptedFile(obj)) {
        const pw = await askText({ title: '암호화된 파일입니다', message: '이 파일을 저장할 때 쓰던 비밀번호를 입력하세요.', inputType: 'password', okLabel: '열기' });
        if (pw == null) return;
        try {
          obj = await decryptFile(obj, pw);
        } catch {
          toast('비밀번호가 맞지 않습니다.', 'error');
          return;
        }
      }
      const p = normalizeProject(obj);
      const ok = await askConfirm({
        title: '이 파일을 열까요?',
        message: (
          <>
            학생 {p.students.length}명{p.assignment ? ' · 배정 결과 있음' : ''} ({formatDateTime(p.updatedAt)} 저장)
            <br />
            <span className="muted">지금 작업은 자동 백업한 뒤 바꿉니다.</span>
          </>
        ),
        okLabel: '열기',
      });
      if (!ok) return;
      await openProject(p, '파일 열기 전');
    } catch (e) {
      toast(`파일을 열 수 없습니다: ${(e as Error).message}`, 'error');
    }
  };

  const openProject = async (p: Project, label: string) => {
    await snapshot(label);
    useStore.getState().load(p);
    useStore.getState().setPage(p.assignment ? 'result' : 'roster');
    await saveNow();
    toast('불러왔습니다.', 'ok');
  };

  const restore = async (b: BackupInfo) => {
    const ok = await askConfirm({ title: '이 백업으로 되돌릴까요?', message: `${formatDateTime(b.at)} · ${b.label} · 학생 ${b.students}명\n지금 상태도 백업해 둡니다.`, okLabel: '복원' });
    if (!ok) return;
    try {
      await openProject(await readBackup(b.id), '복원 전');
    } catch (e) {
      toast((e as Error).message, 'error');
    }
  };

  const downloadBackup = async (b: BackupInfo) => {
    const p = await readBackup(b.id);
    const text = await exportEncrypted(p);
    downloadBlob(new Blob([text], { type: 'application/json' }), `반편성_백업_${fileStamp(b.at)}.json`);
  };

  return (
    <div className="page">
      <PageHeader step={6} title="저장 · 보안" desc="작업은 이 컴퓨터의 브라우저에 자동 저장됩니다. 다른 컴퓨터로 옮기거나 보관하려면 작업 파일로 저장하세요." />

      <div className="storage-grid">
        <section className="card">
          <div className="card-head">
            <span className="card-icon blue"><Icon name="save" size={18} /></span>
            <div>
              <h3>작업 파일</h3>
              <p className="muted">명단·설정·배정 결과를 파일 하나로 저장하고, 나중에 그대로 다시 열 수 있어요.</p>
            </div>
          </div>
          <div className="btn-row">
            <Button variant="primary" icon="download" onClick={saveFile} disabled={!project.students.length}>작업 파일 저장</Button>
            <Button icon="folder" onClick={() => fileRef.current?.click()}>작업 파일 열기</Button>
            <input ref={fileRef} type="file" accept=".json,application/json" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) openFile(f); }} />
          </div>
          {meta.lock && <p className="muted small"><Icon name="lock" size={12} /> 비밀번호가 켜져 있어 파일도 암호화되어 저장됩니다.</p>}
        </section>

        <section className="card">
          <div className="card-head">
            <span className="card-icon green"><Icon name="history" size={18} /></span>
            <div>
              <h3>자동 백업</h3>
              <p className="muted">일정 시간마다, 그리고 배정·불러오기 같은 큰 작업 직전에 자동으로 백업합니다.</p>
            </div>
            <Toggle checked={meta.backup.enabled} onChange={(v) => patchMeta({ backup: { ...meta.backup, enabled: v } })} />
          </div>
          <div className="opt-inline">
            <span>백업 간격</span>
            <NumberInput value={meta.backup.intervalMin} min={1} max={120} width={52} suffix="분마다" onChange={(v) => patchMeta({ backup: { ...meta.backup, intervalMin: v } })} />
            <span className="sep" />
            <span>보관 개수</span>
            <NumberInput value={meta.backup.keep} min={5} max={200} width={52} suffix="개" onChange={(v) => patchMeta({ backup: { ...meta.backup, keep: v } })} />
            <span className="spacer" />
            <Button size="sm" icon="save" onClick={async () => { await snapshot('직접 백업'); toast('지금 상태를 백업했습니다.', 'ok'); }}>지금 백업</Button>
          </div>
          {folderBackupSupported() && (
            <div className="folder-row">
              <Icon name="folder" size={16} />
              {folder ? (
                <>
                  <span>백업 파일도 <b>{folder}</b> 폴더에 저장 중</span>
                  <button className="link-btn" onClick={() => { clearBackupFolder(); setFolder(null); }}>중지</button>
                </>
              ) : (
                <>
                  <span className="muted">컴퓨터 폴더에도 백업 파일을 남기려면</span>
                  <button className="link-btn" onClick={async () => { try { setFolder(await pickBackupFolder()); toast('백업 폴더를 지정했습니다. (프로그램을 다시 열면 다시 지정해야 해요)', 'ok'); } catch { /* 취소 */ } }}>백업 폴더 지정</button>
                </>
              )}
            </div>
          )}
          <div className="backup-list">
            {backups.length === 0 && <p className="muted center pad">아직 백업이 없습니다.</p>}
            {backups.map((b) => (
              <div key={b.id} className="backup-row">
                <div className="bk-time">{formatDateTime(b.at)}</div>
                <div className="bk-label">{b.label}</div>
                <div className="muted small">학생 {b.students}명{b.assigned ? ' · 배정됨' : ''}</div>
                <span className="spacer" />
                <Button size="sm" variant="ghost" icon="history" onClick={() => restore(b)}>복원</Button>
                <button className="icon-btn" title="파일로 받기" onClick={() => downloadBackup(b)}><Icon name="download" size={15} /></button>
                <button className="icon-btn danger-hover" title="삭제" onClick={async () => { await deleteBackup(b.id); setBackups(await listBackups()); }}><Icon name="trash" size={15} /></button>
              </div>
            ))}
          </div>
        </section>

        <PasswordCard meta={meta} onChange={() => { setMeta(loadMeta()); refreshLockState(); }} />

        <section className="card danger-zone">
          <div className="card-head">
            <span className="card-icon red"><Icon name="trash" size={18} /></span>
            <div>
              <h3>새로 시작 · 초기화</h3>
              <p className="muted">새 학년도 작업을 시작하거나, 이 컴퓨터에 남은 데이터를 지울 때 사용합니다.</p>
            </div>
          </div>
          <div className="btn-row">
            <Button
              icon="plus"
              onClick={async () => {
                if (!(await askConfirm({ title: '새 작업을 시작할까요?', message: '지금 작업은 백업 목록에 남겨 두고 빈 상태로 시작합니다.', okLabel: '새로 시작' }))) return;
                await snapshot('새 작업 시작 전');
                useStore.getState().load(newProject());
                useStore.getState().setPage('roster');
              }}
            >
              새 작업 시작
            </Button>
            <Button
              variant="danger"
              icon="trash"
              onClick={async () => {
                if (!(await askConfirm({ title: '모든 데이터를 지울까요?', message: '작업 내용, 모든 백업, 비밀번호 설정이 이 컴퓨터에서 완전히 삭제되며 되돌릴 수 없습니다.', okLabel: '모두 삭제', danger: true }))) return;
                await resetEverything();
                toast('모든 데이터를 삭제했습니다.', 'ok');
              }}
            >
              모든 데이터 삭제
            </Button>
          </div>
        </section>
      </div>
    </div>
  );
}

function PasswordCard({ meta, onChange }: { meta: AppMeta; onChange: () => void }) {
  const [mode, setMode] = useState<'none' | 'set' | 'change' | 'off'>('none');
  const [cur, setCur] = useState('');
  const [pw1, setPw1] = useState('');
  const [pw2, setPw2] = useState('');
  const [busy, setBusy] = useState(false);
  const on = !!meta.lock;
  const reset = () => {
    setMode('none');
    setCur('');
    setPw1('');
    setPw2('');
  };

  const submit = async () => {
    if (mode === 'set' || mode === 'change') {
      if (pw1.length < 6) return toast('비밀번호는 6자 이상으로 정하세요. 숫자와 글자를 섞으면 더 안전해요.', 'warn');
      if (pw1 !== pw2) return toast('새 비밀번호가 서로 다릅니다.', 'warn');
    }
    setBusy(true);
    try {
      if (mode !== 'set' && !(await unlock(cur))) {
        toast('현재 비밀번호가 맞지 않습니다.', 'error');
        return;
      }
      await saveNow();
      await changePassword(mode === 'off' ? null : pw1, useStore.getState().project);
      toast(mode === 'off' ? '비밀번호 잠금을 껐습니다.' : mode === 'set' ? '비밀번호 잠금을 켰습니다. 다음에 열 때부터 비밀번호가 필요합니다.' : '비밀번호를 바꿨습니다.', 'ok');
      reset();
      onChange();
    } catch (e) {
      toast((e as Error).message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const setAutoLock = (v: number) => {
    saveMeta({ ...loadMeta(), autoLockMin: v });
    onChange();
  };

  return (
    <section className="card">
      <div className="card-head">
        <span className={`card-icon ${on ? 'violet' : 'gray'}`}><Icon name={on ? 'lock' : 'unlock'} size={18} /></span>
        <div>
          <h3>비밀번호 잠금 <span className={`pill ${on ? 'on' : ''}`}>{on ? '켜짐' : '꺼짐'}</span></h3>
          <p className="muted">켜면 프로그램을 열 때 비밀번호를 물어보고, 이 컴퓨터에 저장되는 명단과 백업을 모두 암호화합니다.</p>
        </div>
      </div>
      {!cryptoAvailable() && <div className="callout warn slim">이 브라우저에서는 암호화를 사용할 수 없습니다. 크롬·엣지·웨일 최신 버전을 사용하세요.</div>}

      {mode === 'none' && (
        <div className="btn-row">
          {!on && <Button variant="primary" icon="key" disabled={!cryptoAvailable()} onClick={() => setMode('set')}>비밀번호 설정</Button>}
          {on && (
            <>
              <Button icon="lock" onClick={() => lockNow()}>지금 잠그기</Button>
              <Button icon="key" onClick={() => setMode('change')}>비밀번호 변경</Button>
              <Button variant="ghost" icon="unlock" onClick={() => setMode('off')}>잠금 끄기</Button>
            </>
          )}
        </div>
      )}

      {mode !== 'none' && (
        <form className="pw-form" onSubmit={(e) => { e.preventDefault(); submit(); }}>
          {mode !== 'set' && (
            <label>현재 비밀번호<input className="input" type="password" autoFocus value={cur} onChange={(e) => setCur(e.target.value)} autoComplete="current-password" /></label>
          )}
          {mode !== 'off' && (
            <>
              <label>새 비밀번호<input className="input" type="password" autoFocus={mode === 'set'} value={pw1} onChange={(e) => setPw1(e.target.value)} autoComplete="new-password" placeholder="6자 이상" /></label>
              <label>새 비밀번호 확인<input className="input" type="password" value={pw2} onChange={(e) => setPw2(e.target.value)} autoComplete="new-password" /></label>
            </>
          )}
          <div className="btn-row">
            <Button variant="ghost" type="button" onClick={reset}>취소</Button>
            <Button variant={mode === 'off' ? 'danger' : 'primary'} type="submit" busy={busy}>
              {mode === 'set' ? '설정하고 켜기' : mode === 'change' ? '변경' : '잠금 끄기'}
            </Button>
          </div>
          {mode === 'set' && (
            <div className="callout warn slim small">
              <Icon name="alert" size={14} />
              <span>비밀번호를 잊으면 저장된 데이터를 복구할 수 없어요. 비밀번호를 따로 적어 두세요.</span>
            </div>
          )}
        </form>
      )}

      {on && mode === 'none' && (
        <div className="opt-inline">
          <span>자리를 비우면 자동 잠금</span>
          <Segmented<number>
            size="sm"
            value={meta.autoLockMin}
            onChange={setAutoLock}
            options={[{ value: 0, label: '안 함' }, { value: 5, label: '5분' }, { value: 10, label: '10분' }, { value: 30, label: '30분' }]}
          />
        </div>
      )}
    </section>
  );
}
