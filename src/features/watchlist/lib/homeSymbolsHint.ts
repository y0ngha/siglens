/**
 * @file 홈의 "다시 온 사람" 표식(`<html data-home-symbols>`).
 *
 * 홈은 정적(ISR)이라 서버 HTML은 모두에게 같다. 관심종목이나 최근 본 종목이 있는 비회원도 회원처럼
 * "내 관심종목" 카드를 히어로 바로 아래에서 봐야 하는데(회원은 `data-auth-hint`), 그 판단을 하이드레이션 뒤에
 * 하면 카드가 오늘의 시장 위로 뛰어오르며 화면이 밀린다. 그래서 루트 레이아웃이 첫 페인트 전에 아래 스크립트를
 * 돌려 표식을 찍고, `globals.css`가 그 표식으로 카드 순서와 자리표시자 높이를 정한다.
 *
 * 스크립트는 두 키(`LOCAL_STORAGE_WATCHLIST_KEY`·`LOCAL_STORAGE_RECENT_SYMBOLS_KEY`)가 비어 있지 않은 배열인지만
 * 본다. 항목 값은 읽지 않고, 서버로 보내지 않고, 새 저장 항목을 만들지 않는다. 키마다 따로 `try`로 감싸 한 키의
 * 깨진 값이 다른 키의 판정을 막지 않게 하고, 저장소 접근 자체가 막히면(Safari 프라이빗 모드) 아무것도 찍지
 * 않는다 — 속성이 없으면 서버 HTML과 같은 처음 온 사람의 배치다.
 *
 * `next/script`의 `beforeInteractive`가 아니라 `<body>` 첫머리의 인라인 `<script>`다. App Router의
 * `beforeInteractive`는 Next 런타임 청크가 로드될 때 실행돼 하이드레이션과 거의 같은 시점이다
 * (`features/pwa-install/lib/firstInputProbe.ts`의 실측). 인라인은 파싱 즉시 돌아 아래 본문보다 먼저 속성이 선다.
 *
 * shortcut: 표식은 문서를 처음 받을 때 한 번만 찍는다. 다른 화면에서 처음 종목을 본 뒤 클라이언트 이동으로 홈에
 * 오면 그 방문은 처음 온 사람의 배치로 보인다(카드는 같은 내용을 아래 자리에서 보여 준다). 이동 때마다 맞추려면
 * 카드가 페인트 전에 표식을 다시 찍어야 하는데, 하이드레이션 뒤 순서가 바뀌는 밀림을 새로 만들지 않는지 먼저 잰다.
 */
import {
    LOCAL_STORAGE_RECENT_SYMBOLS_KEY,
    LOCAL_STORAGE_WATCHLIST_KEY,
} from '@/shared/lib/storageKeys';

/** `<html>`에 찍는 표식. 값은 비어 있고 있는지만 본다. */
export const HOME_SYMBOLS_ATTRIBUTE = 'data-home-symbols';

/** 루트 레이아웃이 `<body>` 첫머리에 인라인으로 싣는 스크립트(ES5). */
export const HOME_SYMBOLS_HINT_SCRIPT = `(function(){var k=${JSON.stringify([
    LOCAL_STORAGE_WATCHLIST_KEY,
    LOCAL_STORAGE_RECENT_SYMBOLS_KEY,
])};for(var i=0;i<k.length;i++){try{var v=JSON.parse(localStorage.getItem(k[i])||'null');if(Array.isArray(v)&&v.length>0){document.documentElement.setAttribute(${JSON.stringify(HOME_SYMBOLS_ATTRIBUTE)},'');return;}}catch(e){}}})();`;
