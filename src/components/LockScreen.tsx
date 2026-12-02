import { useState } from 'react';
import { Button, Icon, askConfirm } from './ui';
import { resetEverything, unlockWith } from '../appState';

export function LockScreen() {
  const [pw, setPw] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    if (!pw) return;
    setBusy(true);
    setErr('');
    const ok = await unlockWith(pw);
    setBusy(false);
    if (!ok) {
      setErr('비밀번호가 맞지 않습니다.');
      setPw('');
    }
  };

  const forgot = async () => {
    const ok = await askConfirm({
      title: '비밀번호를 잊으셨나요?',
      message: (
        <>
          저장된 명단은 비밀번호로 암호화되어 있어 비밀번호 없이는 복구할 수 없습니다.
          <br />
          <b>모든 데이터를 지우고 새로 시작</b>할 수 있어요. 따로 저장해 둔 작업 파일(비밀번호 없이 저장한 파일)이 있다면 새로 시작한 뒤 불러오면 됩니다.
        </>
      ),
      okLabel: '모두 지우고 새로 시작',
      danger: true,
    });
    if (ok) await resetEverything();
  };

  return (
    <div className="lock-screen">
      <form
        className="lock-card"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <div className="lock-logo">
          <Icon name="lock" size={28} />
        </div>
        <h1>반편성 도우미</h1>
        <p className="muted">잠겨 있습니다. 비밀번호를 입력하세요.</p>
        <input className={`input lock-input ${err ? 'err' : ''}`} type="password" autoFocus value={pw} onChange={(e) => setPw(e.target.value)} placeholder="비밀번호" autoComplete="current-password" />
        {err && <div className="lock-err">{err}</div>}
        <Button variant="primary" size="lg" className="block" type="submit" busy={busy} icon="unlock">
          열기
        </Button>
        <button type="button" className="link-btn muted" onClick={forgot}>
          비밀번호를 잊으셨나요?
        </button>
      </form>
    </div>
  );
}
