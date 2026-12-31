import {
    CONFLUENCE_EXIT_SCORE,
    CONFLUENCE_MIN_BARS,
    CONFLUENCE_TRIGGER_SCORE,
    FEAR_GREED_LABEL_CUTOFFS,
    PULLBACK_WASHOUT_WILLIAMS_R,
} from '@y0ngha/siglens-core';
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

    it('손절점은 AI 원본 값이고 흐름이 깨지는 가격은 고친 값을 따른다', () => {
        const stop = findGlossaryTerm('손절점');
        expect(stop?.how).toContain('AI가 제안한 값 그대로');
        expect(stop?.how).toContain("'손절 (보정)' 선으로 따로");
        expect(findGlossaryTerm('무효화 기준')?.how).toContain(
            '코드가 그 값을 고쳤으면 고친 값'
        );
    });

    it('차트에서 고친 값으로 따로 그리는 것은 손절뿐이다', () => {
        expect(findGlossaryTerm('청산점')?.how).not.toContain('(보정)');
        const corrected = findGlossaryTerm('고친 손절가와 목표가');
        expect(corrected?.where).toContain(
            "고친 손절가만 '손절 (보정)' 선으로"
        );
        expect(corrected?.how).toContain('새 값으로 바꾸지 않고');
    });

    it('맞는 손절가를 정할 수 없으면 손절선이 없다고 밝힌다', () => {
        expect(findGlossaryTerm('손절점')?.how).toContain(
            '손절선이 나오지 않아요'
        );
    });

    it('이익의 질은 순이익이 흑자일 때만 읽는다고 밝힌다', () => {
        expect(findGlossaryTerm('이익의 질 주의')?.how).toContain(
            '순이익이 흑자일 때만 읽어서, 적자 기업은 비율이 비고 이익의 질 표시도 붙지 않아요.'
        );
    });

    it('core가 정한 숫자는 상수에서 온다', () => {
        const score = findGlossaryTerm('신호 일치도')?.how;
        expect(score).toContain(`상승은 ${CONFLUENCE_TRIGGER_SCORE}`);
        expect(score).toContain(`하락은 ${CONFLUENCE_EXIT_SCORE}`);
        expect(score).toContain(`일봉이 ${CONFLUENCE_MIN_BARS}개를 넘어야`);
        expect(findGlossaryTerm('극단 구간 기록')?.how).toContain(
            `${FEAR_GREED_LABEL_CUTOFFS.EXTREME_FEAR_MAX} 미만이거나 ${FEAR_GREED_LABEL_CUTOFFS.GREED_MAX} 이상`
        );
        expect(findGlossaryTerm('눌림목')?.how).toContain(
            `${PULLBACK_WASHOUT_WILLIAMS_R} 이하`
        );
    });

    it('공포 탐욕 지수는 시장 지수와 종목 지수를 모두 설명한다', () => {
        expect(findGlossaryTerm('공포탐욕지수')?.meaning).toMatch(
            /^시장 전체 지수와 종목별 지수 두 가지가 있어요/
        );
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
        ['Volatility', '변동성'],
        ['스킬 신뢰도', '비중 높은 기법'],
        ['공포탐욕', '공포 탐욕 지수'],
        ['풋콜', '풋/콜 비율'],
        ['목표가', '목표가'],
        ['상승 신호', '상승 신호'],
        ['혼재', '혼재'],
        ['이익의 질 주의', '이익의 질 주의'],
        ['Invalidation Price', '흐름이 깨지는 가격'],
    ])('%s → %s', (query, title) => {
        expect(findGlossaryTerm(query)?.title).toBe(title);
    });

    it.each([
        '내재변동성',
        '청산점 위치',
        '없는말',
        '',
        // 화면 이름이 아닌 일반 개념
        '청산',
        '청산 가격',
        '신뢰도',
        '보정',
        '원본',
        '추론',
        '숏스퀴즈',
        '손절매',
    ])('이름이 정확히 같지 않으면(%s) null', query => {
        expect(findGlossaryTerm(query)).toBeNull();
    });
});
