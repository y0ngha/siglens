import { isBot } from '@/shared/api/isBot';
import { claimedCrawler } from '@/shared/api/verifiedCrawler';
import type { ParsedStreamBody } from './types';

/**
 * 검색엔진이 아닌 봇의 요청인가 — 이 라우트에서 새 생성 없이 캐시만 읽게 할 대상이다.
 *
 * 봇 UA(`isBot`)이면서 검색 크롤러(Googlebot·Bingbot·Yeti·Daumoa, `VERIFIABLE_CRAWLERS`)를
 * **주장하지 않는** 요청이다. 메타 AI 색인 봇(meta-webindexer)·Applebot·Baiduspider·AI 검색·인용
 * 크롤러, 그리고 curl 같은 스크립트 클라이언트가 여기에 든다.
 *
 * 검색 크롤러를 주장하는 UA는 DNS 검증 결과와 무관하게 여기서 빠진다(종전대로 생성한다). 검증은
 * 요청당 최대 500ms가 걸리고 장애 때 미검증으로 떨어지는데, 진짜 Googlebot이 그 순간 캐시 전용을
 * 받으면 색인되는 DOM에 "AI 분석 시작" 대기 화면이 남는다. 위조 UA는 지금처럼 생성 한도
 * (`generationQuota.ts`)가 막는다 — 이 함수가 새로 여는 경로는 없다.
 *
 * 왜 필요한가(2026-12 운영 점검): 큐레이션 종목 페이지는 첫 렌더에서 분석 캐시가 비어 있으면
 * 브라우저가 이 라우트로 생성을 요청한다(`useAiAutoRunAllowed`가 색인 페이지는 막지 않는다).
 * JS를 렌더하는 봇도 똑같이 생성을 일으켰고, 12월 9일 이 라우트 호출의 약 3분의 2가 meta-webindexer,
 * 사람은 30건 남짓이었다. 이 봇들이 색인하는 본문은 서버 HTML의 SEO 스냅샷 산문과 캐시 시드라
 * 새 생성이 없어도 색인 내용은 같다.
 */
export function isNonSearchBotRequest(headers: Headers): boolean {
    if (!isBot(headers)) return false;
    return claimedCrawler(headers.get('user-agent')) === null;
}

/**
 * 요청 본문을 캐시 전용으로 바꾼다 — 적중이면 평소대로 내주고, 미스면 생성 없이
 * `miss_no_trigger`로 끝난다(클라이언트는 비색인 종목과 같은 "AI 분석 시작" 대기 화면을 그린다).
 *
 * 재분석 의도(`reanalyze`)도 버린다. 재분석은 캐시 우회 = 새 생성인데, 캐시 전용 요청은 생성 한도에서
 * `exempt`라 `shouldAttemptReanalyze`가 그 의도를 막지 않는다.
 */
export function toCacheOnlyBody(body: ParsedStreamBody): ParsedStreamBody {
    if (body.kind === 'technical') {
        return {
            kind: 'technical',
            params: { ...body.params, cacheOnly: true, reanalyze: false },
        };
    }
    return {
        kind: 'dispatch',
        type: body.type,
        params: { ...body.params, cacheOnly: true, reanalyze: false },
    };
}
