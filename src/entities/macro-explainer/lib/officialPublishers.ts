import type { OfficialPublisher } from '../model';

/**
 * 해설 글의 근거로 읽을 수 있는 공식 발행처 허용 목록: 중앙은행, 정부 통계·감독기관, 거래소, 지수를 직접 산출하는 기관(Cboe).
 * 통신사·매체·증권사 리포트는 넣지 않는다 — 날짜·제도 같은 사실은 발표한 쪽의 문서만 근거가 된다.
 *
 * 호스트는 정확히 같거나 `.호스트`로 끝나는 하위 도메인만 맞는다(`evilbls.gov`·`bls.gov.example.com`은 아니다).
 * 새 발행처를 넣을 때는 도메인이 그 기관 소유인지 직접 확인한다.
 */
export const OFFICIAL_PUBLISHERS: readonly OfficialPublisher[] = [
    { id: 'fed', name: '미국 연방준비제도', hosts: ['federalreserve.gov'] },
    { id: 'bls', name: '미국 노동통계국', hosts: ['bls.gov'] },
    { id: 'bea', name: '미국 경제분석국', hosts: ['bea.gov'] },
    { id: 'treasury', name: '미국 재무부', hosts: ['treasury.gov'] },
    { id: 'sec', name: '미국 증권거래위원회', hosts: ['sec.gov'] },
    { id: 'cftc', name: '미국 상품선물거래위원회', hosts: ['cftc.gov'] },
    { id: 'bok', name: '한국은행', hosts: ['bok.or.kr'] },
    { id: 'fsc', name: '금융위원회', hosts: ['fsc.go.kr'] },
    { id: 'krx', name: '한국거래소', hosts: ['krx.co.kr'] },
    { id: 'census', name: '미국 인구조사국', hosts: ['census.gov'] },
    { id: 'dol', name: '미국 노동부', hosts: ['dol.gov', 'doleta.gov'] },
    { id: 'eia', name: '미국 에너지정보청', hosts: ['eia.gov'] },
    {
        id: 'treasurydirect',
        name: '미국 재무부 재정서비스국',
        hosts: ['treasurydirect.gov'],
    },
    {
        id: 'stlouisfed',
        name: '세인트루이스 연방준비은행',
        hosts: ['stlouisfed.org'],
    },
    {
        id: 'newyorkfed',
        name: '뉴욕 연방준비은행',
        hosts: ['newyorkfed.org'],
    },
    {
        id: 'philadelphiafed',
        name: '필라델피아 연방준비은행',
        hosts: ['philadelphiafed.org'],
    },
    {
        id: 'atlantafed',
        name: '애틀랜타 연방준비은행',
        hosts: ['atlantafed.org'],
    },
    {
        id: 'kansascityfed',
        name: '캔자스시티 연방준비은행',
        hosts: ['kansascityfed.org'],
    },
    // VIX는 Cboe가 소유·산출하는 지수라 산출 기관의 문서가 근거다(정부 기관은 아니다: 소유자 결정).
    { id: 'cboe', name: '시카고옵션거래소(Cboe)', hosts: ['cboe.com'] },
    { id: 'indexgo', name: 'e-나라지표(국가데이터처)', hosts: ['index.go.kr'] },
];

function parseUrl(rawUrl: string): URL | null {
    try {
        return new URL(rawUrl);
    } catch {
        return null;
    }
}

/**
 * 주소가 허용 목록 발행처의 것이면 그 발행처, 아니면 `null`.
 * 조건: `https`, 사용자 정보·비표준 포트 없음, 호스트가 허용 호스트와 같거나 그 하위 도메인.
 */
export function resolveOfficialPublisher(
    rawUrl: string
): OfficialPublisher | null {
    const url = parseUrl(rawUrl);
    if (url === null) return null;
    if (url.protocol !== 'https:') return null;
    if (url.username !== '' || url.password !== '' || url.port !== '')
        return null;
    const host = url.hostname;
    return (
        OFFICIAL_PUBLISHERS.find(publisher =>
            publisher.hosts.some(
                allowed => host === allowed || host.endsWith(`.${allowed}`)
            )
        ) ?? null
    );
}
