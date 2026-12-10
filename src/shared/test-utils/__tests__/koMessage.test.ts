import { describe, expect, it } from 'vitest';
import { resolveCatalogPath } from '@/shared/test-utils/catalogTranslator';
import { catalogMessage, koMessage } from '@/shared/test-utils/koMessage';
import { MESSAGE_CATALOGS } from '@/shared/test-utils/messageCatalogs';

describe('catalogMessage', () => {
    it('지정한 로케일 카탈로그에서 꺼낸다', () => {
        const path = 'entities.analysis.fallback.unavailable';
        expect(catalogMessage('en', path)).toBe(
            resolveCatalogPath(MESSAGE_CATALOGS.en, path)
        );
        expect(catalogMessage('en', path)).not.toBe(koMessage(path));
    });

    it('그 로케일에 없는 경로는 로케일을 밝혀 던진다', () => {
        expect(() => catalogMessage('ja', 'shared.__missing__')).toThrow(
            'ja 카탈로그에 없는 키: shared.__missing__'
        );
    });
});

describe('koMessage', () => {
    it('있는 경로는 ko 카탈로그의 문자열을 돌려준다', () => {
        expect(koMessage('entities.analysis.fallback.unavailable')).toBe(
            resolveCatalogPath(
                MESSAGE_CATALOGS.ko,
                'entities.analysis.fallback.unavailable'
            )
        );
    });

    it('없는 경로는 던진다', () => {
        expect(() => koMessage('shared.__missing__')).toThrow('__missing__');
    });
});
