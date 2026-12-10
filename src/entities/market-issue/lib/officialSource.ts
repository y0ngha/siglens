import { normalizeOutlet } from './normalizeOutlet';

/**
 * 감독기관이 직접 낸 글로 보는 발행처의 허용 목록(정규화한 이름). 제도 변경(`market_structure`: 거래 시간·결제·공매도)은
 * 가격이 안 움직여도 중요해서 반응 대신 "공식 출처 확인"으로 통과시키는데(스펙 §4-2), 그 확인이 이 목록이다.
 *
 * 일부러 작게 둔다. 통신사·매체는 넣지 않는다(공식 확인이 아니라 보도다). 거래소(NYSE·Nasdaq·Cboe·CME·ICE)와 청산기관
 * (DTCC)은 뺐다: 이 이름들은 보도자료를 재배포하는 쪽으로도 쓰여서 이름만으로는 직접 발표라고 할 수 없다. 2026-12-10
 * 리플레이 캐시(FMP 일반·외환 피드 3,823건, 발행처 50종)에는 이 목록의 이름이 한 건도 없었다 — 아래는 감독기관·정부
 * 부처처럼 재배포 쪽으로 쓰일 수 없는 이름이고, 실제로 실리는 걸 확인하면 그때 더한다. 이름을 넓게 잡으면
 * `officialSource`가 거의 늘 참이 되어 제도 변경 게이트가 사라진다.
 */
const OFFICIAL_PUBLISHERS: ReadonlySet<string> = new Set([
    'sec',
    'sec.gov',
    'u.s. securities and exchange commission',
    'securities and exchange commission',
    'cftc',
    'cftc.gov',
    'commodity futures trading commission',
    'finra',
    'federal reserve',
    'federal reserve board',
    'u.s. department of the treasury',
]);

/** 이 발행처가 거래소·감독기관의 직접 발표인가. */
export function isOfficialPublisher(outlet: string): boolean {
    return OFFICIAL_PUBLISHERS.has(normalizeOutlet(outlet));
}

/** 묶음 기사의 발행처 중 하나라도 공식 출처이면 참이다. */
export function hasOfficialSource(outlets: readonly string[]): boolean {
    return outlets.some(isOfficialPublisher);
}
