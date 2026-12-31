import type { AnalysisInstrument } from '@y0ngha/siglens-core';
import { resolveInstrumentProfile } from '@/entities/ticker/lib/instrumentProfile';
import type { AssetInfo } from '@/shared/lib/types';

const profileOf = (
    symbol: string,
    name: string,
    over: Partial<AssetInfo> = {}
): AnalysisInstrument | undefined =>
    resolveInstrumentProfile(symbol, { symbol, name, ...over });

const SP500 = 'S&P 500';
const etf = (tracks?: string): AnalysisInstrument =>
    tracks === undefined ? { kind: 'etf' } : { kind: 'etf', tracks };

describe('resolveInstrumentProfile — 대표 상품', () => {
    it.each<[string, string, AnalysisInstrument]>([
        ['SPY', 'SPDR S&P 500 ETF Trust', etf(SP500)],
        ['QQQ', 'Invesco QQQ Trust, Series 1', etf()],
        ['QQQM', 'Invesco NASDAQ 100 ETF', etf('NASDAQ-100')],
        ['VOO', 'Vanguard S&P 500 ETF', etf(SP500)],
        ['IWM', 'iShares Russell 2000 ETF', etf('Russell 2000')],
        ['SMH', 'VanEck Semiconductor ETF', etf()],
        ['SOXX', 'iShares Semiconductor ETF', etf()],
        ['GLD', 'SPDR Gold Trust', etf('Gold')],
        ['SLV', 'iShares Silver Trust', etf('Silver')],
        ['USO', 'United States Oil Fund, LP', etf()],
        [
            'TLT',
            'iShares 20+ Year Treasury Bond ETF',
            etf('20+ year US Treasury bonds'),
        ],
        ['SCHD', 'Schwab U.S. Dividend Equity ETF', etf()],
        ['JEPI', 'JPMorgan Equity Premium Income ETF', etf()],
        ['ARKK', 'ARK Innovation ETF', etf()],
        ['BITO', 'ProShares Bitcoin Strategy ETF', etf('Bitcoin')],
        [
            'SOXL',
            'Direxion Daily Semiconductor Bull 3X Shares',
            { kind: 'leveraged_etf', leverage: 3 },
        ],
        [
            'SOXS',
            'Direxion Daily Semiconductor Bear 3X Shares',
            { kind: 'inverse_etf', leverage: -3 },
        ],
        ['TQQQ', 'ProShares UltraPro QQQ', { kind: 'leveraged_etf' }],
        ['SQQQ', 'ProShares UltraPro Short QQQ', { kind: 'inverse_etf' }],
        [
            'UPRO',
            'ProShares UltraPro S&P500',
            { kind: 'leveraged_etf', tracks: SP500 },
        ],
        [
            'SPXU',
            'ProShares UltraPro Short S&P500',
            { kind: 'inverse_etf', tracks: SP500 },
        ],
        [
            'TNA',
            'Direxion Daily Small Cap Bull 3X Shares',
            { kind: 'leveraged_etf', leverage: 3 },
        ],
        [
            'TZA',
            'Direxion Daily Small Cap Bear 3X Shares',
            { kind: 'inverse_etf', leverage: -3 },
        ],
        [
            'NAIL',
            'Direxion Daily Homebuilders & Supplies Bull 3X Shares',
            { kind: 'leveraged_etf', leverage: 3 },
        ],
        [
            'LABU',
            'Direxion Daily S&P Biotech Bull 3X Shares',
            { kind: 'leveraged_etf', leverage: 3 },
        ],
        [
            'LABD',
            'Direxion Daily S&P Biotech Bear 3X Shares',
            { kind: 'inverse_etf', leverage: -3 },
        ],
        [
            'FNGU',
            'MicroSectors FANG+ Index 3X Leveraged ETN',
            { kind: 'etn', leverage: 3, tracks: 'NYSE FANG+' },
        ],
        ['VIXY', 'ProShares VIX Short-Term Futures ETF', etf()],
        [
            'SVXY',
            'ProShares Short VIX Short-Term Futures ETF',
            { kind: 'inverse_etf' },
        ],
        ['069500.KS', 'KODEX 200', etf()],
        ['122630.KS', 'KODEX 레버리지', { kind: 'leveraged_etf' }],
        [
            '252670.KS',
            'KODEX 200선물인버스2X',
            { kind: 'inverse_etf', leverage: -2 },
        ],
        ['114800.KS', 'KODEX 인버스', { kind: 'inverse_etf' }],
        ['133690.KS', 'TIGER 미국나스닥100', etf('NASDAQ-100')],
        ['360750.KS', 'TIGER 미국S&P500', etf(SP500)],
        ['371460.KS', 'TIGER 차이나전기차SOLACTIVE', etf()],
        ['AAPL', 'Apple Inc.', { kind: 'stock' }],
        ['005930.KS', '삼성전자', { kind: 'stock' }],
    ])('%s "%s"', (symbol, name, expected) => {
        expect(profileOf(symbol, name)).toStrictEqual(expected);
    });

    it('BTCUSD는 marketProfile이 crypto일 때만 crypto다', () => {
        expect(
            profileOf('BTCUSD', 'Bitcoin', { marketProfile: 'crypto' })
        ).toStrictEqual({ kind: 'crypto' });
        expect(profileOf('BTCUSD', 'Bitcoin')).toStrictEqual({ kind: 'stock' });
    });
});

describe('resolveInstrumentProfile — 배수와 방향', () => {
    it.each<[string, AnalysisInstrument]>([
        [
            'Direxion Daily AAPL Bull 2X Shares',
            { kind: 'leveraged_etf', leverage: 2 },
        ],
        [
            'Direxion Daily AAPL Bear 1X Shares',
            { kind: 'inverse_etf', leverage: -1 },
        ],
        [
            'Tradr 1.5X Long NVDA Daily ETF',
            { kind: 'leveraged_etf', leverage: 1.5 },
        ],
        [
            'Defiance Daily Target 2X Short BMNR ETF',
            { kind: 'inverse_etf', leverage: -2 },
        ],
        [
            'MicroSectors FANG+ Index -3X Inverse Leveraged ETNs',
            { kind: 'etn', leverage: -3, tracks: 'NYSE FANG+' },
        ],
        ['Sample -2x Gold ETF', { kind: 'inverse_etf', leverage: -2 }],
        ['Sample Gold Miners 1X ETF', { kind: 'etf' }],
        [
            'ProShares UltraShort 20+ Year Treasury',
            { kind: 'inverse_etf', tracks: '20+ year US Treasury bonds' },
        ],
        ['iShares Gold Trust', { kind: 'etf', tracks: 'Gold' }],
        ['iPath Series B S&P 500 VIX ETN', { kind: 'etn' }],
    ])('%s', (name, expected) => {
        expect(profileOf('ZZZT', name)).toStrictEqual(expected);
    });

    it.each([
        'iShares Short Treasury Bond ETF',
        'JPMorgan Ultra-Short Income ETF',
        'Vanguard Short-Term Bond ETF',
        'Sample Leveraged Loan ETF',
        'Sample 10X Growth ETF',
        'Sample 0.5X Growth ETF',
        'Invesco S&P 500 Equal Weight ETF',
        'VanEck Gold Miners ETF',
    ])('%s 는 방향·배수·추종 대상이 없는 etf다', name => {
        expect(profileOf('ZZZT', name)).toStrictEqual({ kind: 'etf' });
    });

    it('추종 대상을 모르는 펀드에는 tracks 키 자체가 없다', () => {
        for (const name of ['VanEck Semiconductor ETF', 'Sample 2X Bull ETF'])
            expect(profileOf('ZZZT', name)).not.toHaveProperty('tracks');
    });

    it('배수 없이 "베어"로 시작하는 운용사 이름은 하락 방향이 아니다', () => {
        expect(profileOf('ZZZT', '베어링 고배당 ETF')).toStrictEqual({
            kind: 'etf',
        });
    });

    it('서로 다른 배수가 적혀 있으면 배수를 싣지 않는다', () => {
        expect(
            profileOf('ZZZT', 'Sample 2X or 3X Leveraged ETF')
        ).toStrictEqual({
            kind: 'leveraged_etf',
        });
    });

    it('한글 이름의 배수와 방향을 읽고, "배당"은 배수로 읽지 않는다', () => {
        const korean = (koreanName: string) =>
            profileOf('NVDL', 'NVDL', { koreanName });
        expect(
            korean('그래닛셰어스 2배 레버리지 NVDA 데일리 ETF')
        ).toStrictEqual({
            kind: 'leveraged_etf',
            leverage: 2,
        });
        expect(korean('나스닥 3배 숏')).toStrictEqual({
            kind: 'inverse_etf',
            leverage: -3,
        });
        expect(korean('코스피 200 곱버스')).toStrictEqual({
            kind: 'inverse_etf',
        });
        expect(korean('상위 5배당 ETF')).toStrictEqual({ kind: 'etf' });
    });
});

describe('resolveInstrumentProfile — 방향만 아는 ETN과 롱숏', () => {
    it.each<[string, string, AnalysisInstrument]>([
        [
            '530063.KS',
            '삼성 레버리지 WTI원유 선물 ETN',
            { kind: 'leveraged_etf' },
        ],
        [
            '510013.KS',
            '대신 인버스 철광석 선물 ETN(H)',
            { kind: 'inverse_etf' },
        ],
        [
            '500027.KS',
            '신한 인버스 2X WTI원유 선물 ETN(H)',
            { kind: 'etn', leverage: -2 },
        ],
        ['CLIX', 'ProShares Long Online/Short Stores ETF', etf()],
        ['RALS', 'ProShares RAFI Long/Short', etf()],
        ['ZZZT', 'Sample 2X Long/Short ETF', etf()],
        ['100000.KS', 'KODEX 200롱코스닥150숏선물', etf()],
        ['ZZZT', 'Innovator U.S. Equity Power Buffer ETF - January', etf()],

        ['152100.KS', 'ARIRANG 코스피200', etf('KOSPI 200')],
        ['TQQQ', '프로셰어즈 울트라프로 QQQ', { kind: 'leveraged_etf' }],
        ['SQQQ', '프로셰어즈 울트라프로 숏 QQQ', { kind: 'inverse_etf' }],
        ['VIXY', '프로셰어즈 VIX 숏텀 퓨처스 ETF', etf()],
        [
            'TZA',
            '디렉션 데일리 스몰캡 베어 3X 셰어즈',
            { kind: 'inverse_etf', leverage: -3 },
        ],
    ])('%s "%s"', (symbol, name, expected) => {
        expect(profileOf(symbol, name)).toStrictEqual(expected);
    });
});

describe('resolveInstrumentProfile — 확실하지 않으면 stock/etf', () => {
    it('회사 이름의 배수·방향어·브랜드 닮은꼴은 펀드가 아니다', () => {
        expect(profileOf('ZZZT', 'Bear Creek Mining')).toStrictEqual({
            kind: 'stock',
        });
        expect(profileOf('ZZZT', '3X Capital')).toStrictEqual({
            kind: 'stock',
        });
        expect(profileOf('088800.KQ', 'ACE TECHNOLOGIES CORP')).toStrictEqual({
            kind: 'stock',
        });
        for (const name of [
            'Ultra Clean Holdings',
            'Bull Horn Holdings',
            'Short Hills Capital',
            'Sample Bull 2X',
        ])
            expect(profileOf('ZZZT', name)).toStrictEqual({ kind: 'stock' });
    });

    it('이름만으로는 회사 같아도 큐레이션 목록에 있으면 펀드다', () => {
        expect(profileOf('DXYZ', 'Destiny Tech100 Inc.')).toStrictEqual({
            kind: 'etf',
        });
    });

    it('자산 정보가 없으면(null) undefined다', () => {
        expect(resolveInstrumentProfile('TQQQ', null)).toBeUndefined();
    });

    it('이름이 티커뿐이면 undefined이고, 한글명이 있거나 코인이면 그대로 판별한다', () => {
        expect(profileOf('SPY', 'spy')).toBeUndefined();
        expect(profileOf('SPY', 'SPY', { koreanName: 'SPY' })).toStrictEqual({
            kind: 'etf',
        });
        expect(
            profileOf('BTCUSD', 'BTCUSD', { marketProfile: 'crypto' })
        ).toStrictEqual({ kind: 'crypto' });
    });

    it('이름이 없으면 티커로 종류를 정하지 않고 undefined다', () => {
        expect(profileOf('TQQQ', '')).toBeUndefined();
        expect(profileOf('TQQQ', ' ')).toBeUndefined();
    });

    it('표시 이름(koreanName ?? name) 하나만 읽는다', () => {
        expect(
            profileOf('ZZZT', 'Direxion Daily AAPL Bull 2X Shares', {
                koreanName: '샘플 ETF',
            })
        ).toStrictEqual({ kind: 'etf' });
    });

    it('지수는 stock이다', () => {
        expect(
            profileOf('SPX', 'S&P 500 Index', { fmpSymbol: '^SPX' })
        ).toStrictEqual({ kind: 'stock' });
    });
});
