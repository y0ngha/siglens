import { useTranslations } from 'next-intl';

/**
 * 심볼 → 표시 이름.
 *
 * `'use client'`를 붙이지 않는다 — next-intl의 `useTranslations`만 쓰고, 그건 RSC
 * 진입점에도 있어 경계와 무관하다. 클라이언트 전용으로 표시하면 서버 컴포넌트가
 * 이 훅을 부르는 순간 그 서브트리 렌더가 죽는다.
 *
 * 지수·섹터명은 config 상수에 **한국어로만** 있고(`koreanName`), 그 값은 core
 * 프롬프트로도 흘러간다. 그래서 화면에서는 심볼로 카탈로그를 다시 찾는다.
 *
 * ## 왜 전용 네임스페이스(`shared.assetName`)인가
 *
 * 키가 심볼 변수라 정적 스캔이 못 본다 → 추출기가 네임스페이스를 통째로 넓힌다.
 * 이 표를 `widgets.dashboard` 아래 두면 **그 슬라이스 전체**가 크롬 페이로드에
 * 실려 카탈로그의 36%가 전 라우트에 딸려갔다(목표 15% 미만). 2세그먼트 전용
 * 네임스페이스로 빼면 넓혀도 이 표만 실린다.
 *
 * ## 왜 훅인가
 *
 * 예전에는 `assetLabel(t, symbol, fallback)`처럼 번역자를 **인자로** 받았다.
 * 추출기는 `t(변수)` 호출만 동적으로 보므로 그 파일은 "리터럴 전용"으로 분류됐고,
 * 네임스페이스가 좁혀져 **번역 60개가 페이로드에서 통째로 빠졌다** — 전 로케일이
 * 한국어로 렌더되는데 `t.has()` 폴백 때문에 에러조차 안 났다. 훅이 직접
 * `useTranslations`를 부르면 그 오분류가 원천적으로 불가능하다.
 */
export function useAssetLabel(): (symbol: string, fallback: string) => string {
    const t = useTranslations('shared.assetName');
    return (symbol, fallback) => {
        // next-intl은 `.`를 중첩 구분자로 쓴다. `091160.KS`를 그대로 키에 넣으면
        // `assetName → 091160 → KS`를 찾다 실패하고, 카탈로그 로드 시점에
        // `INVALID_KEY`를 매 요청 console.error로 뱉는다. 이스케이프 수단이 없어
        // 양쪽에서 똑같이 치환하는 것 말고는 방법이 없다.
        const key = symbol.replace(/\./g, '_');
        return t.has(key) ? t(key) : fallback;
    };
}

/** `useAssetLabel`이 돌려주는 조회 함수 — 카탈로그에 없으면 `fallback`을 그대로 돌려준다. */
export type AssetLabelLookup = (symbol: string, fallback: string) => string;

/**
 * 담아 둔 종목(관심종목·보유종목)의 표시명. 카탈로그 이름(ko는 한글명) → 저장된 회사명 → 심볼 순이다 — 저장된
 * 이름이 영문이라도 ko 화면은 한글명을 우선한다. 관심종목 행·이름 순 정렬, 보유종목 행·위치 카드, 저장·삭제
 * 안내가 모두 이 규칙 하나를 써서 같은 종목이 화면마다 다른 이름으로 보이지 않는다.
 */
export function assetDisplayName(
    item: { readonly symbol: string; readonly companyName: string | null },
    assetLabel: AssetLabelLookup
): string {
    return assetLabel(item.symbol, item.companyName ?? item.symbol);
}
