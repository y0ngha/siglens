import { EXPLAINER_TOPICS } from '@/entities/macro-explainer/lib/explainerTopics';

/** 글 하나에 이어 주는 용어 해설 수 상한. 표 아래의 보조 링크라 몇 개로 끝낸다. */
export const ARTICLE_RELATED_GUIDE_LIMIT = 4;

/**
 * 글에 나온 지표 이름(발표된 지표, 다음 일정의 지표)과 이름이 맞는 거시 용어 해설의 slug. 한국어 이름은 `explainerTopics`의 제목과
 * 별칭(이슈 쪽 `relatedGuideSlugs`와 같은 표)을 대소문자 없이 부분 일치로 보고, 영어 이벤트 이름은 같은 표의 `calendarPattern`
 * (대기열이 캘린더 행과 주제를 잇는 규칙)으로 본다: "근원 소비자물가지수(전월 대비)"와 "Core CPI MoM"은 CPI 해설에 맞고
 * "신규 실업수당 청구 건수"는 실업률 해설에 맞지 않는다. 먼저 나온 지표의 해설이 앞서고, 같은 해설은 한 번만 담는다.
 *
 * 가이드에 글이 있는지는 호출부가 카탈로그로 확인한다(해설은 감사를 통과해야 공개되므로 없는 항목은 그리지 않는다).
 */
export function guideSlugsForIndicators(
    names: readonly (string | null | undefined)[]
): string[] {
    const matched = names.flatMap(name =>
        name === null || name === undefined || name === ''
            ? []
            : EXPLAINER_TOPICS.filter(
                  topic =>
                      topic.calendarPattern.test(name) ||
                      [topic.titleKo, ...topic.aliases].some(alias =>
                          name.toLowerCase().includes(alias.toLowerCase())
                      )
              ).map(topic => topic.slug)
    );
    // Set은 처음 넣은 순서를 지킨다: 먼저 나온 지표의 해설이 앞서고 같은 해설은 한 번만 담긴다.
    return [...new Set(matched)].slice(0, ARTICLE_RELATED_GUIDE_LIMIT);
}
