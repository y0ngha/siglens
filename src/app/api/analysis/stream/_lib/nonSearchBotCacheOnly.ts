import type { ParsedStreamBody } from './types';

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
