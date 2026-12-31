import { describe, expect, it } from 'vitest';
import type { GuideEntry } from '@/entities/guide/types';
import {
    findByExactName,
    findByTitle,
    type GuideMatches,
} from '@/features/agent-tools/lib/guideNames';

function entry(
    slug: string,
    title: string,
    aliases: string[] = [],
    over: Partial<GuideEntry> = {}
): GuideEntry {
    return {
        slug,
        title,
        aliases,
        category: 'indicators',
        order: 1,
        summary: '',
        updatedAt: '2026-10-01T00:00:00.000Z',
        about: [],
        signals: [],
        demoFrom: null,
        seoTitle: title,
        seoDescription: '',
        demoCaption: null,
        bodyMd: '',
        faq: [],
        related: [],
        isFallback: false,
        indexable: true,
        origin: 'seed',
        publishedAt: null,
        ...over,
    };
}

/** 시드 가이드 글의 이름. */
const SEEDS = [
    entry('gap-continuation', '갭 지속형(타스키 갭, 온넥, 인넥)', [
        '갭 지속형',
    ]),
    entry('gap-analysis', '갭 분석', ['갭 상승', '갭 하락', 'Gap Analysis']),
    entry('ascending-channel', '상승 채널'),
    entry('three-methods', '상승 / 하락 삼법형'),
    entry('candle-basics', '캔들 차트 읽는 법', ['양봉 음봉']),
    entry('macd-v', 'MACD-V', ['변동성 정규화 MACD'], {
        summary: '모멘텀을 재는 지표',
    }),
    entry('mfi', 'MFI(자금 흐름 지수)', ['MFI']),
    entry('dmi', 'DMI', ['+DI -DI']),
    entry('harami', '잉태형(하라미)', ['Harami Cross']),
    entry('bollinger-bands', '볼린저 밴드', ['Bollinger Bands']),
    entry('smart-money', '스마트 머니 컨셉(SMC)', ['BOS', 'CHoCH']),
    entry('volume-check', '주식 거래량 보는 법', [], { category: 'howto' }),
    entry('volume-delta', '매수/매도 거래량'),
    entry('trendline-drawing', '추세선 그리는 법', [], { category: 'howto' }),
];
const EN_SEEDS = [
    entry('gap-two-crows', 'Upside Gap Two Crows'),
    entry('gap-continuation', 'Gap Continuation'),
    entry('gap-analysis', 'Gap Analysis'),
    entry('golden', 'Golden Cross'),
    entry('percent', 'Upper Band'),
];
const slugs = (matches: GuideMatches | null) =>
    matches?.map(match => match.slug) ?? [];

describe('findByExactName', () => {
    it.each([
        ['갭상승', 'gap-analysis'],
        ['갭 하 락', 'gap-analysis'],
        ['상승채널', 'ascending-channel'],
        ['bollinger band', 'bollinger-bands'],
        ['BOLLINGER BANDS', 'bollinger-bands'],
        ['bollinger-bands', 'bollinger-bands'],
        ['gap analysis', 'gap-analysis'],
        ['BOS', 'smart-money'],
    ])('"%s" → %s', (query, slug) => {
        expect(slugs(findByExactName(SEEDS, query, 1))).toEqual([slug]);
    });

    it.each([
        // 라틴 이름은 띄어쓰기를 지운 말과 같다고 보지 않는다.
        'bollingerbands',
        // 제목의 반쪽은 이름이 아니다.
        '상승',
        'MACD',
        // 짧은 말에는 복수형을 붙이지 않는다("BO" ≠ "BOS").
        'BO',
        '',
    ])('"%s"는 이름이 아니다', query => {
        expect(findByExactName(SEEDS, query, 3)).toBeNull();
    });

    it('같은 이름 뒤를 제목이 맞은 글로 채우되 같은 글을 두 번 싣지 않고 한도를 지킨다', () => {
        const rsi = [
            entry('rsi-settings', 'RSI 설정값'),
            entry('rsi', 'RSI'),
            entry('stoch-rsi', '스토캐스틱 RSI'),
            entry('connors-rsi', '코너스 RSI'),
        ];
        expect(slugs(findByExactName(rsi, 'RSI', 3))).toEqual([
            'rsi',
            'rsi-settings',
            'stoch-rsi',
        ]);
    });
});

describe('findByTitle', () => {
    it.each(['', '   '])('빈 질의(%j)는 어떤 글도 찾지 않는다', query => {
        // 괄호로 끝나는 제목에는 글자와 맞닿지 않은 자리가 있어 빈 말의 정규식이 맞는다.
        const entries = [entry('ma', 'Moving Average (MA)')];
        expect(findByTitle(entries, query, 3)).toBeNull();
        expect(findByExactName(entries, query, 3)).toBeNull();
    });

    it('질의로 시작하는 제목끼리는 짧은 제목이 먼저다', () => {
        expect(slugs(findByTitle(SEEDS, '갭', 3))).toEqual([
            'gap-analysis',
            'gap-continuation',
        ]);
        expect(slugs(findByTitle(EN_SEEDS, 'gap', 3))).toEqual([
            'gap-analysis',
            'gap-continuation',
            'gap-two-crows',
        ]);
    });

    it('질의로 시작하는 제목은 더 길어도 중간에 든 제목보다 먼저다', () => {
        const entries = [entry('a', 'X Gap'), entry('b', 'Gap Continuation')];
        expect(slugs(findByTitle(entries, 'gap', 3))).toEqual(['b', 'a']);
        expect(slugs(findByTitle(entries, 'gaps', 3))).toEqual(['b', 'a']);
    });

    it('질의가 중간에 든 제목끼리는 뒤의 것이 짧아도 입력 순서를 지킨다', () => {
        const entries = [
            entry('ewma-volatility', 'EWMA 변동성'),
            entry('yang-zhang', '양-장 변동성'),
        ];
        expect(slugs(findByTitle(entries, '변동성', 3))).toEqual([
            'ewma-volatility',
            'yang-zhang',
        ]);
    });

    it('동아시아 문자는 띄어쓰기가 달라도 찾는다', () => {
        const entries = [
            entry('ma', '이동평균선(MA)'),
            entry('broadening', '확장형 패턴(브로드닝)'),
        ];
        expect(slugs(findByTitle(entries, '이동 평균선', 3))).toEqual(['ma']);
        expect(slugs(findByTitle(entries, '확장형패턴', 3))).toEqual([
            'broadening',
        ]);
    });

    it('띄어쓰기를 건너뛴 일치는 낱말의 처음과 끝에 맞을 때만 받는다', () => {
        const entries = [
            entry('bearish-engulfing', '하락 장악형'),
            entry('bullish-engulfing', '상승 장악형(불리시 인걸핑)'),
        ];
        // "하락장"(약세장)은 "하락 장악형"의 앞 조각일 뿐이다.
        expect(findByTitle(entries, '하락장', 3)).toBeNull();
        expect(findByTitle(entries, '상승장', 3)).toBeNull();
        // 낱말이 끝나는 자리(괄호 앞)까지 맞으면 받는다.
        expect(slugs(findByTitle(entries, '상승장악형', 3))).toEqual([
            'bullish-engulfing',
        ]);
        // 띄어쓰기를 건너뛰지 않으면 낱말 안의 부분 문자열도 받는다.
        expect(slugs(findByTitle(entries, '장악형', 3))).toEqual([
            'bearish-engulfing',
            'bullish-engulfing',
        ]);
    });

    it('다른 이름에만 든 말은 찾지 않는다', () => {
        const entries = [
            entry('candle-basics', '캔들 차트 읽는 법', ['양봉 음봉']),
        ];
        expect(findByTitle(entries, '양봉', 3)).toBeNull();
    });

    it('복수형으로 물어도 순서가 같다', () => {
        expect(findByTitle(EN_SEEDS, 'gaps', 3)).toEqual(
            findByTitle(EN_SEEDS, 'gap', 3)
        );
    });

    it('질문형 글에도 같은 순서를 쓴다', () => {
        expect(slugs(findByTitle(SEEDS, '거래량', 3))).toEqual([
            'volume-check',
            'volume-delta',
        ]);
        expect(slugs(findByTitle(SEEDS, '추세선', 3))).toEqual([
            'trendline-drawing',
        ]);
    });

    it.each(['금', 'V', '모멘텀', '변동성'])(
        '"%s"는 제목의 낱말이 아니다',
        query => {
            expect(findByTitle(SEEDS, query, 3)).toBeNull();
        }
    );

    it.each(['gold', 'per', 'eps', 'rate', 'ga'])(
        '"%s"는 다른 낱말의 조각이라 맞지 않는다',
        query => {
            expect(findByTitle(EN_SEEDS, query, 3)).toBeNull();
        }
    );

    it('두 글자부터는 동아시아 문자를 부분 문자열로 찾는다', () => {
        expect(slugs(findByTitle(SEEDS, '자금 흐름', 3))).toEqual(['mfi']);
    });

    it('라틴 한 글자는 띄어 쓴 낱말 하나일 때만 맞는다', () => {
        const entries = [entry('a', 'MACD-V'), entry('b', 'Wave V Count')];
        expect(slugs(findByTitle(entries, 'v', 3))).toEqual(['b']);
    });
});
