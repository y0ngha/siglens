import type { AgentLocale } from '@y0ngha/siglens-core';

/**
 * core가 시간대를 받지 못했거나 잘못된 값을 받았을 때 쓰는 로케일별 시간대. core는 이 표를 공개하지 않아 같은 값을 여기 둔다.
 * `userTimeZone.test.ts`는 겨울의 한 시각에 만든 core의 턴 노트가 이 시간대를 넘겼을 때와 넘기지 않았을 때 같은지만 본다. 표기와
 * 오프셋이 같은 다른 시간대로 바뀐 것은 잡지 못한다. core가 시간대 판정 함수를 내보내면 이 파일을 지우고 그것을 쓴다.
 */
const DEFAULT_TIME_ZONE: Readonly<Record<AgentLocale, string>> = {
    ko: 'Asia/Seoul',
    en: 'America/New_York',
    ja: 'Asia/Tokyo',
    zh: 'Asia/Shanghai',
};

/** 받아들이는 IANA 시간대 이름의 최대 길이. core와 같다. */
const MAX_TIME_ZONE_LENGTH = 64;

function isTimeZone(value: string): boolean {
    try {
        new Intl.DateTimeFormat('en-US', { timeZone: value });
        return true;
    } catch {
        return false;
    }
}

/**
 * 사용자가 시각을 읽는 시간대. 요청 헤더에서 온 값이라 믿지 않는다: 올바른 IANA 이름이면 그 값, 아니면 로케일의
 * 기본값이다. core의 판정(이름 길이 상한, `Intl` 검사)을 따랐다.
 */
export function resolveUserTimeZone(
    raw: string | undefined,
    locale: AgentLocale
): string {
    const candidate = raw?.trim() ?? '';
    return candidate !== '' &&
        candidate.length <= MAX_TIME_ZONE_LENGTH &&
        isTimeZone(candidate)
        ? candidate
        : DEFAULT_TIME_ZONE[locale];
}
