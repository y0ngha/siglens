/**
 * 스냅샷 v2가 `macro_snapshots`에서 마감 슬롯 값을 읽어 `assets`에 싣는 자산. 순서가 표 순서다(금 다음).
 * `symbol`은 `macro_snapshots.instrument`와 같다. 유가·천연가스·달러 인덱스는 FMP가 402라 야후로 받은 값이다.
 *
 * `nameKo`는 표 이름이자 글 생성 모델 입력의 라벨(`toMarketWrapInput`)이다 — 둘이 갈라지면 모델이 표에 없는 이름을 쓴다.
 * `missingKey`는 못 읽었을 때 `snapshot.missing`에 적는 이름이다.
 *
 * 이 파일의 한국어는 저장 데이터(`QuoteRow.nameKo`)와 모델 입력의 라벨이지 화면 문구가 아니다. 글은 한국어 원문 한 벌만
 * 저장하고 화면은 그대로 보인다(`lang="ko"`), 섹터 ETF의 `koreanName`과 같은 자리다.
 */
export const MARKET_ARTICLE_MACRO_ASSETS = [
    { symbol: '^NDX', nameKo: '나스닥 100', missingKey: 'ndx' },
    { symbol: 'CL=F', nameKo: 'WTI', missingKey: 'wti' },
    { symbol: 'NG=F', nameKo: '천연가스', missingKey: 'naturalGas' },
    { symbol: 'DX-Y.NYB', nameKo: '달러 인덱스', missingKey: 'dollarIndex' },
    { symbol: 'KRW=X', nameKo: '원/달러', missingKey: 'usdKrw' },
    { symbol: 'BTCUSD', nameKo: '비트코인', missingKey: 'bitcoin' },
] as const;

/** 모델 입력에 쓰는 자산 라벨. 목록 밖 심볼(지수·금)은 `null`이라 호출부가 저장된 이름을 쓴다. */
export function articleAssetLabel(symbol: string): string | null {
    return (
        MARKET_ARTICLE_MACRO_ASSETS.find(asset => asset.symbol === symbol)
            ?.nameKo ?? null
    );
}
