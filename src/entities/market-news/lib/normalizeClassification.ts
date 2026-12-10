import type { MarketNewsClassification } from '../model';

const EVENT_KEY_MAX_LENGTH = 48;
const EVENT_KEY_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/**
 * 저장 직전 분류 정리. 사건 키는 `scope`가 `market`일 때만 의미가 있고(kebab-case 영문 48자 이하), 모양이 틀리면
 * 버린다 — 잘못된 키 하나가 서로 다른 사건을 한 이슈로 묶는 것보다 키 없이 제목 유사도로 묶이는 편이 낫다.
 */
export function normalizeClassification(
    input: MarketNewsClassification
): MarketNewsClassification {
    const key = input.eventKey?.trim() ?? '';
    const keyUsable =
        input.scope === 'market' &&
        key.length > 0 &&
        key.length <= EVENT_KEY_MAX_LENGTH &&
        EVENT_KEY_PATTERN.test(key);
    return {
        scope: input.scope,
        topic: input.topic,
        eventKey: keyUsable ? key : null,
    };
}
