import { readFileSync } from 'node:fs';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { viteSingleFile } from 'vite-plugin-singlefile';

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf-8')) as { version: string };

/**
 * 오류 신고 위젯 script 태그 정리
 * - data-version 을 package.json 버전과 항상 맞춤
 * - 앱 스크립트 뒤로 옮겨, 인터넷이 없거나 느릴 때도 앱이 바로 켜지게 함
 */
function bugReporterTag(): Plugin {
  const re = /[ \t]*<script\b[^>]*data-app="group-select"[^>]*><\/script>\s*/;
  return {
    name: 'bug-reporter-tag',
    transformIndexHtml: {
      order: 'post',
      handler(html) {
        const m = html.match(re);
        if (!m) return html;
        const tag = m[0].trim().replace(/data-version="[^"]*"/, `data-version="${pkg.version}"`);
        return html.replace(re, '').replace('</head>', `  ${tag}\n  </head>`);
      },
    },
  };
}

export default defineConfig({
  define: { __APP_VERSION__: JSON.stringify(pkg.version) },
  plugins: [react(), bugReporterTag(), viteSingleFile()],
  build: { chunkSizeWarningLimit: 8000, assetsInlineLimit: 100000000 },
});
