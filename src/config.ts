// 프로그램 정보 · 외부 연결 주소를 한곳에 모아 둡니다.
declare const __APP_VERSION__: string;

/** package.json 의 version (빌드할 때 자동으로 들어감) */
export const APP_VERSION: string = __APP_VERSION__;
export const APP_NAME = '반편성 도우미';
export const AUTHOR = '다있쌤 로디';
export const TOOLS_URL = 'https://hwansang.kr/tools';
export const TOOLS_LABEL = 'hwansang.kr/tools';

/** 오류 취합 센터 — 프로그램 ID와 접수 주소 (비밀 키 없음) */
export const BUG_APP_ID = 'group-select';
export const BUG_ENDPOINT =
  'https://script.google.com/macros/s/AKfycbxsRD7vRlEP9oKlvlDDPww8cYaDadTTIp1KrqYWSVU5qE5_gUh3bNUskBhHDlXH6FskvA/exec';

/**
 * 새 버전 확인에 쓰는 GitHub 저장소 ("계정/저장소").
 * 비어 있으면 업데이트 확인을 하지 않습니다.
 */
export const UPDATE_REPO = 'janghwansangai/group-select';
export const RELEASES_URL = 'https://github.com/janghwansangai/group-select/releases/latest';
