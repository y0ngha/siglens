import type { Locale } from '@/shared/i18n/locales';
import { resolveCatalogPath } from './catalogTranslator';
import { MESSAGE_CATALOGS } from './messageCatalogs';

/**
 * 지정한 로케일 카탈로그에서 메시지를 꺼낸다 — 테스트가 기대값을 만들 때 쓴다.
 *
 * 화면 문구를 테스트에 다시 적으면 카탈로그와 갈라져도 통과하거나, 문구만 다듬어도
 * 테스트가 깨진다(TESTING.md#TE-10). 메시지 ID로 꺼내면 카탈로그가 문구의 단일
 * 원본으로 남고, 키가 빠졌을 때는 즉시 던져 실패한다.
 */
export function catalogMessage(locale: Locale, path: string): string {
    const value = resolveCatalogPath(MESSAGE_CATALOGS[locale], path);
    if (typeof value !== 'string') {
        throw new Error(
            `[catalogMessage] ${locale} 카탈로그에 없는 키: ${path}`
        );
    }
    return value;
}

/** ko 카탈로그에서 메시지를 꺼낸다 — 테스트 기본 로케일용 `catalogMessage('ko', path)`. */
export function koMessage(path: string): string {
    return catalogMessage('ko', path);
}
