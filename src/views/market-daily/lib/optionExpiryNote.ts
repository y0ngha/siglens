import type { OptionExpiryKind } from '@/entities/market-article/model';

/** 만기 종류별 안내 문구. 호출부가 `t('optionExpiryUsMonthly')`처럼 키를 글자 그대로 불러 넘긴다(추출 스크립트가 키를 찾게). */
export type OptionExpiryNoteTexts = Readonly<Record<OptionExpiryKind, string>>;

/** 일정의 만기 종류 → 안내 문구. 만기일이 아니면(필드 없음) `null`이라 안내를 그리지 않는다. */
export function optionExpiryNote(
    kind: OptionExpiryKind | undefined,
    texts: OptionExpiryNoteTexts
): string | null {
    return kind === undefined ? null : texts[kind];
}
