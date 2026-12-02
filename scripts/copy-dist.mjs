import { copyFileSync, mkdirSync, statSync } from 'node:fs';

// 1) 더블클릭으로 여는 HTML 한 파일
const out = '반편성 프로그램.html';
copyFileSync('dist/index.html', out);
// 2) 맥·윈도우 앱이 띄울 화면
mkdirSync('electron/app', { recursive: true });
copyFileSync('dist/index.html', 'electron/app/index.html');

console.log(`\n✔ ${out} (${(statSync(out).size / 1024 / 1024).toFixed(2)} MB) 생성 완료`);
