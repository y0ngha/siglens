import type { SeoSelfCheckReason } from '../../lib/seoSelfCheck';

/**
 * 운영자 메일에 싣는 SEO 자가 점검 이유의 한국어 이름. 코드값(`too_similar`)은 운영자도 읽기 어려워서 메일에는 이 이름을 쓴다.
 * 이슈와 생성 해설의 점검(`SeoCopyReason`)은 이 목록의 부분집합이다.
 */
export const SEO_REASON_LABELS: Record<SeoSelfCheckReason, string> = {
    title_length: '제목 길이',
    description_length: '설명 길이',
    no_narrative: '서술 없음',
    paragraph_count: '단락 수 부족',
    narrative_too_short: '서술이 짧음',
    no_tables: '표 없음',
    internal_links: '내부 링크 부족',
    jsonld_missing_field: '구조화 데이터 필드 누락',
    duplicate_session: '같은 날 글이 이미 있음',
    too_similar: '직전 글과 너무 비슷함',
    too_similar_cross_kind: '같은 날 다른 종류 글과 너무 비슷함',
};

/** 이유 코드를 이름으로. 모르는 코드(옛 기록이나 새 점검)는 코드 그대로 둔다. */
export function seoReasonLabel(reason: string): string {
    return Object.hasOwn(SEO_REASON_LABELS, reason)
        ? SEO_REASON_LABELS[reason as SeoSelfCheckReason]
        : reason;
}
