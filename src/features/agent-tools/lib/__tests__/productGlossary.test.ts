import { describe, expect, it } from 'vitest';
import {
    findGlossaryTerm,
    PRODUCT_GLOSSARY,
} from '@/features/agent-tools/lib/productGlossary';
import { resolveCatalogPath } from '@/shared/test-utils/catalogTranslator';
import { MESSAGE_CATALOGS } from '@/shared/test-utils/messageCatalogs';

const squash = (text: string): string => text.replace(/\s+/gu, '');

describe('PRODUCT_GLOSSARY', () => {
    it('화면 용어를 20개 이상 싣는다', () => {
        expect(PRODUCT_GLOSSARY.length).toBeGreaterThanOrEqual(20);
    });

    it.each(PRODUCT_GLOSSARY.map(term => [term.title, term] as const))(
        '%s: 화면 문구(ko.json)에 실제로 있는 이름이다',
        (title, term) => {
            const message = resolveCatalogPath(
                MESSAGE_CATALOGS.ko,
                term.sourceKey
            );
            expect(typeof message).toBe('string');
            expect(message).toContain(title);
        }
    );

    it('뜻, 보이는 곳, 정해지는 방법을 모두 짧게 적는다', () => {
        for (const term of PRODUCT_GLOSSARY)
            for (const text of [term.meaning, term.where, term.how]) {
                expect(text.length).toBeGreaterThan(10);
                expect(text.length).toBeLessThanOrEqual(260);
            }
    });

    it('한 이름이 두 항목을 가리키지 않는다', () => {
        const owners = PRODUCT_GLOSSARY.flatMap(term => [
            ...new Set(
                [term.title, ...term.aliases].map(n => squash(n.toLowerCase()))
            ),
        ]);
        expect(new Set(owners).size).toBe(owners.length);
    });

    it('맥스 페인을 주가가 끌리는 가격으로 설명하지 않는다', () => {
        const term = findGlossaryTerm('맥스페인');
        expect(term?.meaning).toContain('예측이 아니에요');
        expect(`${term?.meaning}${term?.where}${term?.how}`).not.toMatch(
            /끌리|자석|수렴/
        );
    });
});

describe('findGlossaryTerm', () => {
    it.each([
        ['청산점', '청산점'],
        ['청산점 #2', '청산점'],
        ['진입구간', '진입 구간'],
        ['무효화 기준', '흐름이 깨지는 가격'],
        ['신호 일치도', '신호 일치도'],
        ['종목 공포탐욕 지수', '공포 탐욕 지수'],
        ['쉬운 말 보기', '쉽게 보기'],
        ['재분석', '재분석'],
        ['핵심 가격대', '주요 가격대'],
        ['현재 추세 배지', '현재 추세'],
        ['위험도', '변동성'],
        ['신뢰도', '비중 높은 기법'],
        ['Invalidation Price', '흐름이 깨지는 가격'],
    ])('%s → %s', (query, title) => {
        expect(findGlossaryTerm(query)?.title).toBe(title);
    });

    it.each(['내재변동성', '청산점 위치', '없는말', ''])(
        '이름이 정확히 같지 않으면(%s) null',
        query => {
            expect(findGlossaryTerm(query)).toBeNull();
        }
    );
});
