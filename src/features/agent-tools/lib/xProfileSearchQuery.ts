import { brandNameOf, QUERY_UNSAFE } from '@/entities/x-posts/lib/companyName';

/** 이보다 짧은 이름은 회사를 가리키지 못한다. */
const MIN_NAME_CHARS = 2;

/**
 * 회사의 X 프로필을 찾는 검색어. 영문 이름은 법인 형태 표기를 떼고(`brandNameOf`) 구로 묶어 X로 범위를 좁힌다
 * (`"Rigetti Computing" site:x.com`). 한글 이름이 있으면 함께 싣는다 — 한국 회사의 공식 계정은 한글·영문 어느 쪽
 * 이름으로도 나온다. 쓸 이름이 없으면 `null`.
 */
export function xProfileSearchQuery(names: {
    companyName: string;
    koreanName: string | null;
}): string | null {
    const english = brandNameOf(names.companyName);
    const korean = (names.koreanName ?? '').replace(QUERY_UNSAFE, ' ').trim();
    if (korean.length >= MIN_NAME_CHARS)
        return english.length >= MIN_NAME_CHARS
            ? `${korean} ${english} site:x.com`
            : `${korean} site:x.com`;
    return english.length >= MIN_NAME_CHARS ? `"${english}" site:x.com` : null;
}
