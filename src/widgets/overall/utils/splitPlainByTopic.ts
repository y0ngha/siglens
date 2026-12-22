import type {
    OverallAnalysisResponse,
    OverallScenario,
} from '@y0ngha/siglens-core';
import { opensAsClosing } from '@/entities/analysis-plain/lib/closingParagraph';
import {
    buildAllowedNumbers,
    isExplainedBy,
    listPriceTokens,
} from '@/entities/analysis-plain/lib/plainNumbers';
import { splitParagraphs } from '@/shared/lib/splitParagraphs';

/** 쉬운 글의 주제. 종목 화면의 탭과 같은 이름을 쓴다(`shared.symbolTab`). */
export type PlainTopicId =
    | 'chart'
    | 'company'
    | 'news'
    | 'options'
    | 'flows'
    | 'overall';

/** 분석 축에서 온 주제. 전체를 묶는 `overall`만 축이 없다. */
type AxisTopicId = Exclude<PlainTopicId, 'overall'>;

/** 한 주제로 묶인 문단들. */
export interface PlainTopic {
    readonly id: PlainTopicId;
    readonly paragraphs: readonly string[];
}

/**
 * 주제를 가리는 데 쓰는 원문. 공유 링크는 옛 결과를 저장된 그대로 읽으므로 뒤에 생긴 축의 필드가 없을 수 있다. 모두
 * 선택 필드로 읽는다.
 */
export type PlainTopicSource = Partial<
    Pick<
        OverallAnalysisResponse,
        | 'technicalBulletsKo'
        | 'fundamentalBulletsKo'
        | 'financialsBulletsKo'
        | 'newsBulletsKo'
        | 'optionsBulletsKo'
        | 'investorFlowsBulletsKo'
    >
> & {
    readonly scenarios?: readonly Pick<
        OverallScenario,
        'triggerConditionKo' | 'priceRangeKo'
    >[];
};

/** 한 축의 원문에서 뽑은, 문단의 출처를 알려 주는 단서. */
interface AxisClues {
    readonly id: AxisTopicId;
    /** 원문에 나온 숫자(단위를 풀어 쓴 표기 포함). */
    readonly numbers: readonly number[];
    readonly letterPairs: ReadonlySet<string>;
}

/**
 * 숫자 하나가 글자 쌍 몇 개 몫인가. 숫자는 우연히 겹치는 일이 드물어 출처를 훨씬 잘 가리킨다.
 *
 * 사람이 주제를 붙인 글 일곱 편(운영에서 만든 두 편 포함, 네 언어 50문단)으로 골랐다. 15~20이면 모두 맞고, 0(낱말만)이면
 * 6문단, 30이면 숫자가 거의 없는 뉴스 문단이 틀렸다. 고른 뒤 새로 쓴 네 편 36문단에서도 어긋난 것이 없었다.
 */
const NUMBER_WEIGHT = 15;
/** 주제가 이보다 적으면 나눈 의미가 없다. */
const MIN_TOPICS = 2;

/** 낱말을 두 글자씩 겹쳐 자른 조각. 조사나 어미가 달라도 같은 낱말이 겹치고, 띄어 쓰지 않는 언어에서도 쓸 수 있다. */
function toLetterPairs(text: string): ReadonlySet<string> {
    return new Set(
        text
            .toLowerCase()
            .split(/[^\p{L}]+/u)
            .flatMap(word =>
                Array.from({ length: Math.max(0, word.length - 1) }, (_, i) =>
                    word.slice(i, i + 2)
                )
            )
    );
}

function toAxisClues(analysis: PlainTopicSource): AxisClues[] {
    const sources: readonly [AxisTopicId, readonly string[]][] = [
        ['chart', analysis.technicalBulletsKo ?? []],
        [
            'company',
            [
                ...(analysis.fundamentalBulletsKo ?? []),
                ...(analysis.financialsBulletsKo ?? []),
            ],
        ],
        ['news', analysis.newsBulletsKo ?? []],
        ['options', analysis.optionsBulletsKo ?? []],
        ['flows', analysis.investorFlowsBulletsKo ?? []],
    ];
    return sources.map(([id, texts]) => ({
        id,
        numbers: buildAllowedNumbers([], texts),
        letterPairs: toLetterPairs(texts.join(' ')),
    }));
}

/**
 * 문단의 숫자와 낱말이 가장 많이 나온 축. 단서 하나를 여러 축이 함께 말하면 그 수만큼 나눠 센다 — 유동비율처럼 두 축에
 * 다 나오는 값보다 한 축에만 있는 값이 출처를 더 잘 가리킨다. 겹치는 단서가 하나도 없으면 `null`이다.
 */
function axisOf(
    paragraph: string,
    tokens: readonly string[],
    axes: readonly AxisClues[]
): AxisTopicId | null {
    const clues = [
        ...tokens.map(token => ({
            weight: NUMBER_WEIGHT,
            owners: axes.filter(axis => isExplainedBy(token, axis.numbers)),
        })),
        ...[...toLetterPairs(paragraph)].map(pair => ({
            weight: 1,
            owners: axes.filter(axis => axis.letterPairs.has(pair)),
        })),
    ];
    const [best] = axes
        .map(axis => ({
            id: axis.id,
            score: clues
                .filter(clue => clue.owners.includes(axis))
                .reduce(
                    (sum, clue) => sum + clue.weight / clue.owners.length,
                    0
                ),
        }))
        .toSorted((a, b) => b.score - a.score);
    return best.score > 0 ? best.id : null;
}

/**
 * 마지막 문단이 전체를 묶는 결론인가. 맺음말로 시작하거나, 문단의 가격이 어느 한 축보다 시나리오의 가격과 더 많이
 * 맞으면 결론으로 본다. 시나리오는 차트와 같은 지지·저항 가격을 되풀이하므로 가운데 문단에는 묻지 않는다 — 물으면
 * 가격대를 설명하는 차트 문단이 결론으로 잡힌다(삼성전자 실제 글, 2026-12-22).
 */
function isClosing(
    paragraph: string,
    tokens: readonly string[],
    axes: readonly AxisClues[],
    analysis: PlainTopicSource
): boolean {
    if (opensAsClosing(paragraph)) return true;
    const countIn = (numbers: readonly number[]): number =>
        tokens.filter(token => isExplainedBy(token, numbers)).length;
    const inScenarios = countIn(
        buildAllowedNumbers(
            [],
            (analysis.scenarios ?? []).flatMap(scenario => [
                scenario.triggerConditionKo,
                scenario.priceRangeKo,
            ])
        )
    );
    return axes.every(axis => inScenarios > countIn(axis.numbers));
}

/**
 * 종합 분석의 쉬운 글을 주제별로 나눈다. 주제가 하나뿐이면 `null`이고, 호출부는 글을 통째로 보여 준다.
 *
 * 쉬운 글은 여러 축의 분석을 한 편으로 이어 쓴 평문이라 어디서부터 무슨 이야기인지 표시가 없다(실제 애플 글은 소제목
 * 없이 아홉 문단이었다). 모델에게 제목을 붙이게 하는 대신, 이미 있는 사실로 가린다. 쉬운 글의 숫자는 원문에 있는
 * 숫자뿐이므로(`guardPlainText`) 문단의 숫자와 낱말이 어느 축의 원문에 있는지 보면 그 문단의 출처가 나온다. 이미
 * 저장된 글에도 그대로 쓸 수 있고 네 언어에서 같은 규칙이 통한다.
 *
 * - 같은 주제가 떨어져 나오면 처음 나온 자리에 모은다(기업 이야기가 뉴스 앞뒤로 갈리는 글이 있다).
 * - 겹치는 단서가 없는 문단은 바로 앞 주제에 이어 붙인다. 첫 문단이면 차트다 — 쉬운 글은 기준 가격을 밝히며
 *   시작한다(`buildPlainPrompt`).
 * - 결론(`overall`)은 마지막 문단에만 붙는다.
 */
export function splitPlainByTopic(
    plain: string,
    analysis: PlainTopicSource
): readonly PlainTopic[] | null {
    const paragraphs = splitParagraphs(plain);
    const axes = toAxisClues(analysis);
    const lastIndex = paragraphs.length - 1;

    const { byId } = paragraphs.reduce<{
        readonly current: PlainTopicId;
        readonly byId: ReadonlyMap<PlainTopicId, readonly string[]>;
    }>(
        ({ current, byId: grouped }, paragraph, index) => {
            const tokens = [...new Set(listPriceTokens(paragraph))];
            const id =
                index === lastIndex &&
                isClosing(paragraph, tokens, axes, analysis)
                    ? 'overall'
                    : (axisOf(paragraph, tokens, axes) ?? current);
            return {
                current: id,
                byId: new Map(grouped).set(id, [
                    ...(grouped.get(id) ?? []),
                    paragraph,
                ]),
            };
        },
        { current: 'chart', byId: new Map() }
    );

    if (byId.size < MIN_TOPICS) return null;
    return [...byId].map(([id, grouped]) => ({ id, paragraphs: grouped }));
}
