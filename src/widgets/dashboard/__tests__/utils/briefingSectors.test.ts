import { KR_DASHBOARD_SCOPE } from '@/shared/config/dashboardScope';
import {
    filterKnownSectors,
    resolveBriefingSectorLine,
    sectorChangesOf,
} from '@/widgets/dashboard/utils/briefingSectors';
import { TEST_SCOPE } from '../helpers/testScope';

describe('filterKnownSectors', () => {
    it('이 시장의 섹터명만 심볼과 함께 남긴다', () => {
        expect(filterKnownSectors(['기술', '금융'], TEST_SCOPE)).toEqual([
            { symbol: 'XLK', name: '기술' },
            { symbol: 'XLF', name: '금융' },
        ]);
    });

    it('이 시장에 없는 이름은 걸러낸다', () => {
        expect(filterKnownSectors(['기술', '지어낸섹터'], TEST_SCOPE)).toEqual([
            { symbol: 'XLK', name: '기술' },
        ]);
    });

    it('티커로 적힌 값은 이름이 아니라서 걸러낸다', () => {
        expect(filterKnownSectors(['XLK'], TEST_SCOPE)).toEqual([]);
    });

    it('다른 시장의 섹터명은 걸러낸다', () => {
        expect(
            filterKnownSectors(['기술', '에너지'], KR_DASHBOARD_SCOPE)
        ).toEqual([]);
    });

    it('입력 순서를 유지한다', () => {
        expect(
            filterKnownSectors(['금융', '기술'], TEST_SCOPE).map(s => s.symbol)
        ).toEqual(['XLF', 'XLK']);
    });

    it('빈 입력은 빈 배열이다', () => {
        expect(filterKnownSectors([], TEST_SCOPE)).toEqual([]);
    });
});

describe('resolveBriefingSectorLine', () => {
    const XLK = { symbol: 'XLK', name: '기술' };
    const XLF = { symbol: 'XLF', name: '금융' };

    it('등락을 모르면 모델 출력과 기본 라벨 그대로다', () => {
        expect(resolveBriefingSectorLine([XLK], 'down', undefined)).toEqual({
            label: 'moved',
            sectors: [XLK],
        });
        expect(
            resolveBriefingSectorLine([XLK], 'down', new Map([['XLE', -1]]))
        ).toEqual({ label: 'moved', sectors: [XLK] });
    });

    it('내린 섹터가 하나도 없으면 하락 줄을 "덜 오른 섹터"로 바꾼다', () => {
        expect(
            resolveBriefingSectorLine(
                [XLK, XLF],
                'down',
                new Map([
                    ['XLK', 0.4],
                    ['XLF', 1.2],
                ])
            )
        ).toEqual({ label: 'lessMoved', sectors: [XLK, XLF] });
    });

    it('내린 섹터가 있으면 기본 라벨로 두고 오른 섹터만 뺀다', () => {
        expect(
            resolveBriefingSectorLine(
                [XLK, XLF],
                'down',
                new Map([
                    ['XLK', -0.4],
                    ['XLF', 1.2],
                ])
            )
        ).toEqual({ label: 'moved', sectors: [XLK] });
    });

    it('상승 줄도 같은 규칙이다(오른 섹터가 없으면 "덜 내린 섹터")', () => {
        expect(
            resolveBriefingSectorLine([XLK], 'up', new Map([['XLK', -0.2]]))
        ).toEqual({ label: 'lessMoved', sectors: [XLK] });
        expect(
            resolveBriefingSectorLine([XLK], 'up', new Map([['XLK', 0]]))
        ).toEqual({ label: 'lessMoved', sectors: [XLK] });
    });
});

describe('sectorChangesOf', () => {
    const sector = (symbol: string, price: number, change: number) =>
        ({
            symbol,
            price,
            changesPercentage: change,
        }) as Parameters<typeof sectorChangesOf>[0] extends Iterable<infer T>
            ? T
            : never;

    it('시세 조회에 실패한 섹터(가격 0)는 빼서 보합으로 세지 않는다', () => {
        const changes = sectorChangesOf([
            sector('XLK', 210, 1.2),
            sector('XLE', 0, 0),
        ]);
        expect(changes).toEqual(new Map([['XLK', 1.2]]));
    });

    it('일부 섹터가 실패해도 "하락 섹터" 라벨은 실제로 내린 섹터로만 판정한다', () => {
        const changes = sectorChangesOf([
            sector('XLK', 210, 0.4),
            sector('XLE', 0, 0),
        ]);
        // 실패한 XLE는 등락을 모르는 섹터라 목록에 남고 라벨을 바꾸지 않는다.
        expect(
            resolveBriefingSectorLine(
                [{ symbol: 'XLE', name: '에너지' }],
                'down',
                changes
            )
        ).toEqual({
            label: 'moved',
            sectors: [{ symbol: 'XLE', name: '에너지' }],
        });
    });
});
