import { buildSectorSignalQuery } from '@/widgets/dashboard/utils/sectorSignalUrl';

describe('buildSectorSignalQuery', () => {
    // 쿼리 없는 주소가 여는 섹터는 그때 종목이 있는 곳이라 날마다 다르다. 고른 섹터를 빼면 저장한 주소가 다른 섹터를 연다.
    it('섹터는 늘 쿼리에 쓴다', () => {
        expect(
            buildSectorSignalQuery('', { sector: 'XLK', timeframe: '1Day' })
        ).toBe('sector=XLK');
    });

    it('기본이 아닌 타임프레임을 쿼리에 쓴다', () => {
        expect(
            buildSectorSignalQuery('', { sector: 'XLF', timeframe: '1Hour' })
        ).toBe('sector=XLF&timeframe=1Hour');
    });

    it('기본 타임프레임으로 돌아오면 기존 쿼리에서 그 키를 지운다', () => {
        expect(
            buildSectorSignalQuery('sector=XLF&timeframe=1Hour', {
                sector: 'XLK',
                timeframe: '1Day',
            })
        ).toBe('sector=XLK');
    });

    it('utm 같은 다른 쿼리는 보존한다', () => {
        expect(
            buildSectorSignalQuery('utm_source=news', {
                sector: 'XLF',
                timeframe: '1Day',
            })
        ).toBe('utm_source=news&sector=XLF');
    });
});
