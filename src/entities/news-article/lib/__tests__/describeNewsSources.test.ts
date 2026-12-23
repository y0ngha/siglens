import { describeNewsSources } from '../describeNewsSources';

describe('describeNewsSources', () => {
    it('기사가 없는 것, 답이 없는 것, 찾지 않은 것을 구분한다', () => {
        expect(
            describeNewsSources({
                sources: [
                    { name: 'FMP', status: 'ok', count: 0 },
                    { name: 'Yahoo Finance', status: 'failed', count: 0 },
                    { name: 'Naver', status: 'skipped', count: 0 },
                ],
            })
        ).toBe(
            'FMP 0, Yahoo Finance did not answer, Naver not searched (no Korean name on file)'
        );
    });

    it('쓸 수 있는 출처가 없으면 그렇게 적는다', () => {
        expect(describeNewsSources({ sources: [] })).toBe(
            'no news source is available right now'
        );
    });
});
