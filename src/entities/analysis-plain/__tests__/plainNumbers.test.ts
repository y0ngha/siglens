import { describe, expect, it } from 'vitest';
import {
    buildAllowedNumbers,
    findUnsupportedNumbers,
    isExplainedBy,
    listPriceTokens,
} from '../lib/plainNumbers';

describe('buildAllowedNumbers', () => {
    it('facts 숫자와 산문 안의 숫자를 모두 모은다', () => {
        const allowed = buildAllowedNumbers(
            [183.6, 188.37],
            ['종가 186.29달러에서 1,234.56까지']
        );
        expect(allowed).toEqual(
            expect.arrayContaining([183.6, 188.37, 186.29, 1234.56])
        );
    });
});

describe('findUnsupportedNumbers', () => {
    const allowed = [183.6, 431.29, 433.68, 219522.5, 185];

    it('원본에 있는 값을 통과시킨다', () => {
        expect(findUnsupportedNumbers('지지선 183.60달러', allowed)).toEqual(
            []
        );
    });

    it('반올림 표현을 통과시킨다 — 초보자용 글에서 431.29보다 431이 낫다', () => {
        expect(
            findUnsupportedNumbers('431달러에서 434달러 사이', allowed)
        ).toEqual([]);
    });

    it('후행 0 변형을 통과시킨다', () => {
        expect(findUnsupportedNumbers('185.00달러', allowed)).toEqual([]);
    });

    /**
     * 회귀: 후행 단언이 `(?![\w])`이면 단위 접미사 `B`에 걸려 정규식이 백트래킹해
     * `219,522`만 잡고, 원본에 정확히 있는 값이 위반으로 찍힌다(실측).
     */
    it('단위 접미사가 붙은 값을 절단하지 않는다', () => {
        expect(findUnsupportedNumbers('총부채 219,522.5B', allowed)).toEqual(
            []
        );
    });

    it('날조된 가격을 잡는다', () => {
        expect(findUnsupportedNumbers('지지선 183.65달러', allowed)).toEqual([
            '183.65',
        ]);
    });

    it('날조된 3자리 정수를 잡는다', () => {
        expect(findUnsupportedNumbers('목표가 210달러', allowed)).toEqual([
            '210',
        ]);
    });

    it('모델이 계산해 낸 퍼센트를 잡는다', () => {
        expect(findUnsupportedNumbers('약 12.7% 상승', allowed)).toEqual([
            '12.7',
        ]);
    });

    it('자연어 수량(2자리 이하)은 검사하지 않는다', () => {
        expect(
            findUnsupportedNumbers(
                '세 번 반등했고 두 단계 강해졌으며 15일 만에',
                allowed
            )
        ).toEqual([]);
    });
});

describe('findUnsupportedNumbers — 표기 차이를 환각으로 오판하지 않는다', () => {
    /**
     * 이 검사기의 거부는 재작성 폐기(`plain: null`)로 이어져 기능이 조용히 꺼진다.
     * 그래서 "정상 문장을 거부하는 것"이 "환각을 통과시키는 것"보다 비싸다.
     * 아래 다섯은 전부 실제로 거부되던 케이스다(감사 실측).
     */
    it('음수 필드를 산문에서 양수로 쓴 것을 통과시킨다', () => {
        const allowed = buildAllowedNumbers([-3.5], []);
        expect(
            findUnsupportedNumbers('전분기 대비 3.5% 하락했습니다', allowed)
        ).toEqual([]);
    });

    it('음수 소수도 마찬가지', () => {
        const allowed = buildAllowedNumbers([-1.234], []);
        expect(
            findUnsupportedNumbers('지표가 1.234만큼 아래입니다', allowed)
        ).toEqual([]);
    });

    it('한국어 만 단위 분해를 통과시킨다', () => {
        const allowed = buildAllowedNumbers([71500], []);
        expect(
            findUnsupportedNumbers('7만 1500원 근처입니다', allowed)
        ).toEqual([]);
    });

    it('한국어 조·억 단위 분해를 통과시킨다', () => {
        // 42조 3000억 = 42 × 10^12 + 3000 × 10^8
        const allowed = buildAllowedNumbers([42_300_000_000_000], []);
        expect(
            findUnsupportedNumbers('약 42조 3000억원입니다', allowed)
        ).toEqual([]);
    });

    it('연도를 가격으로 오인하지 않는다', () => {
        const allowed = buildAllowedNumbers([], ['가격 100.5']);
        expect(
            findUnsupportedNumbers('2027년까지 지켜봐야 합니다', allowed)
        ).toEqual([]);
    });

    /** 면제는 `년` 접미사에만 걸린다 — 같은 숫자가 가격 자리에 오면 여전히 잡는다. */
    it('연도 면제가 가격 자리의 같은 숫자를 풀어주지 않는다', () => {
        const allowed = buildAllowedNumbers([], ['가격 100.5']);
        expect(
            findUnsupportedNumbers('목표가 2027달러입니다', allowed)
        ).toEqual(['2027']);
    });

    it('관대해진 뒤에도 날조된 가격은 계속 잡는다', () => {
        const allowed = buildAllowedNumbers([-3.5, 71500], []);
        expect(
            findUnsupportedNumbers('지지선은 183.65달러입니다', allowed)
        ).toEqual(['183.65']);
    });
});

describe('buildAllowedNumbers — 자릿수 단위 분해', () => {
    it('만/억 분해 조각을 허용한다 — ko·ja·zh가 같은 자릿수를 쓴다', () => {
        const allowed = buildAllowedNumbers([71500], []);
        expect(allowed).toContain(7); // 7만
        expect(allowed).toContain(1500); // 1500
    });

    it('백만/십억 분해 조각도 허용한다 — 영어는 short scale로 끊는다', () => {
        const allowed = buildAllowedNumbers([3_500_000_000], []);
        expect(allowed).toContain(3); // 3 billion
    });
});

/**
 * 재무·펀더멘털 탭은 `285.5B` 같은 표기가 데이터의 본질이다. 접미사를 그대로
 * 옮기는 길은 `magnitude_suffix`가 막으므로, **풀어 쓰는 길**은 열려 있어야
 * 한다. 실측: 열려 있지 않아 두 탭의 평이화가 초회·재시도 모두 실패했다.
 */
describe('buildAllowedNumbers — 크기 접미사 표기', () => {
    it('285.5B의 한국어 자릿수 표기(2,855억)를 허용한다', () => {
        const allowed = buildAllowedNumbers([], ['총부채는 285.5B입니다']);

        expect(
            findUnsupportedNumbers('총부채는 2,855억 달러입니다', allowed)
        ).toEqual([]);
    });

    it('M·K도 같은 규칙을 따른다', () => {
        const allowed = buildAllowedNumbers([], ['영업이익 12.7M, 배당 500K']);

        expect(allowed).toContain(12_700_000);
        expect(allowed).toContain(500_000);
    });
});

describe('buildAllowedNumbers — facts.asOf 날짜 숫자', () => {
    it('asOf 문구 안의 월·일 숫자를 허용 집합에 넣는다', () => {
        const allowed = buildAllowedNumbers([], ['9월 29일 종가']);
        expect(allowed).toEqual(expect.arrayContaining([9, 29]));
    });
});

describe('listPriceTokens', () => {
    it('나온 순서대로 표기 그대로 돌려주고 중복도 남긴다', () => {
        expect(
            listPriceTokens('345.63달러를 넘으면 1,234.5달러, 다시 345.63달러')
        ).toEqual(['345.63', '1,234.5', '345.63']);
    });

    it('두 자리 이하 정수와 연도는 가격으로 보지 않는다', () => {
        expect(listPriceTokens('2026년 12월 28일까지 6일, 3건')).toEqual([]);
    });

    it('글자나 점에 붙은 숫자는 빼고, 쉼표 뒤의 숫자는 센다', () => {
        expect(listPriceTokens('MA200 v1.500 (252)200,300')).toEqual([
            '252',
            '200,300',
        ]);
    });
});

describe('isExplainedBy', () => {
    it('출력 자릿수로 반올림해 같으면 설명된다', () => {
        expect(isExplainedBy('431', [431.29])).toBe(true);
        expect(isExplainedBy('431.3', [431.29])).toBe(true);
        expect(isExplainedBy('431.4', [431.29])).toBe(false);
    });
});
