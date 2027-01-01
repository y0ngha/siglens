import type { AnalysisInstrument, KrxTickTable } from '@y0ngha/siglens-core';
import {
    needsProviderEtfFlag,
    resolveInstrumentProfile,
    resolveNamedInstrument,
} from '@/entities/ticker/lib/instrumentProfile';
import type { AssetInfo } from '@/shared/lib/types';

/** 국내 상장 심볼은 따로 적지 않으면 상장 유형이 ETF·ETN(`etp`)이다. */
const profileOf = (
    symbol: string,
    name: string,
    over: Partial<AssetInfo> = {},
    krxTickTable: KrxTickTable | undefined = 'etp'
): AnalysisInstrument | undefined =>
    resolveInstrumentProfile(symbol, { symbol, name, ...over }, krxTickTable);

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

    it('서로 다른 배수가 적혀 있으면 배수를 싣지 않는다', () => {
        expect(
            profileOf('ZZZT', 'Sample 2X or 3X Leveraged ETF')
        ).toStrictEqual({
            kind: 'leveraged_etf',
        });
    });

    it('국내 상장 상품의 한글 배수와 방향을 읽고, "배당"은 배수로 읽지 않는다', () => {
        const korean = (koreanName: string) =>
            profileOf('100000.KS', 'Sample', { koreanName });
        expect(korean('샘플 나스닥 2배 레버리지 ETF')).toStrictEqual({
            kind: 'leveraged_etf',
            leverage: 2,
        });
        expect(korean('샘플 나스닥 3배 숏 ETF')).toStrictEqual({
            kind: 'inverse_etf',
            leverage: -3,
        });
        expect(korean('코스피 200 곱버스')).toStrictEqual({
            kind: 'inverse_etf',
        });
        expect(korean('상위 5배당 ETF')).toStrictEqual({ kind: 'etf' });
        expect(korean('KODEX 미국레버리지론')).toStrictEqual({ kind: 'etf' });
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
        for (const name of [
            'Ultra Clean Holdings',
            'Bull Horn Holdings',
            'Short Hills Capital',
            'Sample Bull 2X',
        ])
            expect(profileOf('ZZZT', name)).toStrictEqual({ kind: 'stock' });
    });

    it.each<[string, AnalysisInstrument]>([
        ['United States Brent Oil Fund, LP', etf()],
        ['Invesco CurrencyShares Euro Trust', etf()],
        ['DB Gold Double Long Exchange Traded Notes', { kind: 'etn' }],
        ['GraniteShares Gold Trust', etf('Gold')],
        ['T-REX Bitcoin ETF', etf('Bitcoin')],
    ])('%s 는 유형어나 브랜드로 펀드다', (name, expected) => {
        expect(profileOf('ZZZT', name)).toStrictEqual(expected);
    });

    it('유형어나 브랜드가 있어도 회사명으로 끝나면 stock이다', () => {
        for (const name of [
            'Direxion Holdings Corp.',
            'Sample ETF Managers Group, Inc.',
            'Sample ETN Services Ltd',
        ])
            expect(profileOf('ZZZT', name)).toStrictEqual({ kind: 'stock' });
    });

    it('Trust만 붙은 이름은 펀드 표지가 아니다', () => {
        expect(profileOf('ZZZT', 'Grayscale Bitcoin Trust')).toStrictEqual({
            kind: 'stock',
        });
    });

    it('이름만으로는 회사 같아도 큐레이션 목록에 있으면 펀드다', () => {
        expect(profileOf('DXYZ', 'Destiny Tech100 Inc.')).toStrictEqual({
            kind: 'etf',
        });
    });

    it('자산 정보가 없으면(null) ETF 목록의 티커는 etf, 나머지는 undefined다', () => {
        expect(resolveInstrumentProfile('SPY', null, undefined)).toStrictEqual(
            etf()
        );
        expect(
            resolveInstrumentProfile('AAPL', null, undefined)
        ).toBeUndefined();
    });

    it('읽을 이름이 티커뿐이어도 ETF 목록의 티커, 국내 상장의 한글명, 코인은 판별한다', () => {
        expect(profileOf('SPY', 'spy')).toStrictEqual(etf());
        // 미국 상장은 한글명을 읽지 않는다. 추종 대상이 없는 것이 그 증거다.
        expect(
            profileOf('SPY', 'SPY', { koreanName: 'SPDR S&P 500 ETF' })
        ).toStrictEqual(etf());
        expect(profileOf('AAPL', 'AAPL')).toBeUndefined();
        expect(
            profileOf('069500.KS', '069500.KS', { koreanName: 'KODEX 200' })
        ).toStrictEqual({ kind: 'etf' });
        expect(
            profileOf('BTCUSD', 'BTCUSD', { marketProfile: 'crypto' })
        ).toStrictEqual({ kind: 'crypto' });
    });

    it('이름이 빈 문자열이어도 같다', () => {
        expect(profileOf('TQQQ', '')).toStrictEqual(etf());
        expect(profileOf('AAPL', ' ')).toBeUndefined();
    });

    it('이름만 읽는 판정은 목록의 티커라도 이름이 없으면 모르는 것이다', () => {
        const fallback = { symbol: 'SPY', name: 'SPY' };
        expect(resolveNamedInstrument('SPY', fallback, 'share')).toBe(
            undefined
        );
        expect(resolveNamedInstrument('SPY', null, 'share')).toBeUndefined();
    });

    it('지수는 stock이다', () => {
        expect(
            profileOf('SPX', 'S&P 500 Index', { fmpSymbol: '^SPX' })
        ).toStrictEqual({ kind: 'stock' });
    });
});

describe('resolveInstrumentProfile — 번역된 이름이 도착해도 값이 같다', () => {
    const TLT_INDEX = '20+ year US Treasury bonds';

    it.each<[string, string, string, AnalysisInstrument]>([
        [
            'SDS',
            'ProShares UltraShort S&P500',
            '프로셰어즈 울트라숏 S&P500',
            { kind: 'inverse_etf', tracks: SP500 },
        ],
        [
            'SH',
            'ProShares Short S&P500',
            '프로셰어즈 숏 S&P500',
            { kind: 'inverse_etf', tracks: SP500 },
        ],
        [
            'PSQ',
            'ProShares Short QQQ',
            '프로셰어즈 숏 QQQ',
            { kind: 'inverse_etf' },
        ],
        [
            'TBT',
            'ProShares UltraShort 20+ Year Treasury',
            '프로셰어즈 울트라숏 20년 이상 국채',
            { kind: 'inverse_etf', tracks: TLT_INDEX },
        ],
        [
            'FAS',
            'Direxion Daily Financial Bull 3X Shares',
            '디렉시온 데일리 금융 강세 3X',
            { kind: 'leveraged_etf', leverage: 3 },
        ],
        [
            'FAZ',
            'Direxion Daily Financial Bear 3X Shares',
            '디렉시온 데일리 금융 약세 3X',
            { kind: 'inverse_etf', leverage: -3 },
        ],
        [
            'LABD',
            'Direxion Daily S&P Biotech Bear 3X Shares',
            '디렉시온 데일리 S&P 바이오테크 약세 3X',
            { kind: 'inverse_etf', leverage: -3 },
        ],
        [
            'SSO',
            'ProShares Ultra S&P500',
            '프로셰어즈 울트라 S&P500',
            { kind: 'leveraged_etf', tracks: SP500 },
        ],
        [
            'KOLD',
            'ProShares UltraShort Bloomberg Natural Gas',
            '프로셰어즈 울트라숏 블룸버그 천연가스',
            { kind: 'inverse_etf' },
        ],
        [
            'YINN',
            'Direxion Daily FTSE China Bull 3X Shares',
            '디렉시온 데일리 FTSE 중국 강세 3X',
            { kind: 'leveraged_etf', leverage: 3 },
        ],
        ['AAPL', 'Apple Inc.', '애플', { kind: 'stock' }],
    ])('%s "%s"', (symbol, name, koreanName, expected) => {
        expect(profileOf(symbol, name)).toStrictEqual(expected);
        expect(profileOf(symbol, name, { koreanName })).toStrictEqual(expected);
    });
});

describe('resolveInstrumentProfile — 국내 상장', () => {
    const KR = '100000.KS';

    it.each([
        'ACE BED',
        'KIWOOM 제8호스팩',
        'Kiwoom Securities Co., Ltd.',
        'Macquarie Korea Infrastructure Fund',
        'KODEX 레버리지',
    ])('상장 유형이 주식이면 이름이 %s 여도 stock이다', name => {
        expect(profileOf(KR, name, {}, 'share')).toStrictEqual({
            kind: 'stock',
        });
        expect(
            profileOf(KR, 'Sample', { koreanName: name }, 'share')
        ).toStrictEqual({ kind: 'stock' });
    });

    it('상장 유형이 주식이면 자산 정보가 없어도 stock이다', () => {
        expect(resolveInstrumentProfile(KR, null, 'share')).toStrictEqual({
            kind: 'stock',
        });
    });

    it('상장 유형을 모르면 이름이 펀드 같아도 undefined다', () => {
        expect(
            resolveInstrumentProfile(
                KR,
                { symbol: KR, name: 'KODEX 레버리지' },
                undefined
            )
        ).toBeUndefined();
    });

    it('ETF·ETN인데 읽을 이름이 없으면 방향 없는 etf다', () => {
        expect(resolveInstrumentProfile(KR, null, 'etp')).toStrictEqual(etf());
        expect(profileOf(KR, KR)).toStrictEqual(etf());
        expect(profileOf(KR, '', { koreanName: KR })).toStrictEqual(etf());
    });

    it('영문명의 Ultrashort는 초단기 채권이지 역방향이 아니다', () => {
        const english = 'Hanwha ARIRANG Ultrashort-Term Bond ETF';
        expect(profileOf(KR, english)).toStrictEqual(etf());
        expect(
            profileOf(KR, english, { koreanName: 'ARIRANG 단기채권액티브' })
        ).toStrictEqual(etf());
    });

    it('숏텀은 만기를 말하므로 매도 방향으로 읽지 않는다', () => {
        for (const name of ['샘플 VIX 숏텀 2X ETN', '샘플 VIX 숏 텀 2X ETN'])
            expect(profileOf(KR, name)).toStrictEqual({
                kind: 'etn',
                leverage: 2,
            });
    });

    it('ETN 여부와 추종 대상이 한 이름에만 있으면 그 이름이 저장될 때 값이 바뀐다', () => {
        expect(profileOf(KR, 'Sample Treasury')).toStrictEqual(etf());
        expect(
            profileOf(KR, 'Sample Treasury', { koreanName: '샘플 국채 ETN' })
        ).toStrictEqual({ kind: 'etn' });
        expect(
            profileOf(KR, 'Sample Large Cap', { koreanName: '샘플 코스피200' })
        ).toStrictEqual(etf('KOSPI 200'));
    });

    it.each<[string, string, AnalysisInstrument]>([
        [
            'Samsung KODEX Leverage',
            '삼성 KODEX 레버리지',
            { kind: 'leveraged_etf' },
        ],
        ['KODEX Inverse', 'KODEX 인버스', { kind: 'inverse_etf' }],
        [
            'KIWOOM 200 Futures Inverse 2X',
            'KIWOOM 200선물인버스2X',
            { kind: 'inverse_etf', leverage: -2 },
        ],
        [
            'Sample Inverse 2X WTI Futures ETN',
            '샘플 인버스 2X WTI원유 선물 ETN',
            { kind: 'etn', leverage: -2 },
        ],
        ['TIGER BANKS', 'TIGER 은행', etf()],
        ['Sample Treasury ETN', '샘플 국채 ETN', { kind: 'etn' }],
    ])(
        '%s / %s: 영문만, 둘 다, 한글만 있을 때 값이 같다',
        (english, koreanName, expected) => {
            expect(profileOf(KR, english)).toStrictEqual(expected);
            expect(profileOf(KR, english, { koreanName })).toStrictEqual(
                expected
            );
            expect(profileOf(KR, KR, { koreanName })).toStrictEqual(expected);
        }
    );

    it('한 이름에만 적힌 방향, 배수, ETN 여부도 읽는다', () => {
        expect(
            profileOf(KR, 'Sample Energy', { koreanName: '샘플 에너지 곱버스' })
        ).toStrictEqual({ kind: 'inverse_etf' });
        expect(
            profileOf(KR, 'Sample 2X', { koreanName: '샘플 레버리지 ETN' })
        ).toStrictEqual({ kind: 'etn', leverage: 2 });
    });

    it('배수가 한 이름에, 역방향이 다른 이름에 있어도 역방향이다', () => {
        expect(
            profileOf(KR, 'Sample 200 2X', { koreanName: '샘플 200 인버스' })
        ).toStrictEqual({ kind: 'inverse_etf', leverage: -2 });
        expect(
            profileOf(KR, 'Sample 200 Inverse', { koreanName: '샘플 200 2X' })
        ).toStrictEqual({ kind: 'inverse_etf', leverage: -2 });
    });

    it('두 이름이 다른 추종 대상을 말하면 영문이 이긴다', () => {
        expect(
            profileOf(KR, 'TIGER S&P 500', { koreanName: 'TIGER 코스피200' })
        ).toStrictEqual(etf(SP500));
    });
});

describe('resolveInstrumentProfile — 매일 다시 맞춘다고 말하지 않는 이름', () => {
    it.each<[string, AnalysisInstrument]>([
        ['Fidelity Leveraged Company Stock Fund', etf()],
        ['AdvisorShares Ranger Equity Bear ETF', etf()],
        [
            'ETRACS Monthly Pay 1.5X Leveraged Closed-End Fund Index ETN',
            { kind: 'etn' },
        ],
        ['Sample Quarterly 2X Leveraged Gold ETF', etf()],
        ['Tradr 2X Long SPY Weekly ETF', etf()],
        ['Tradr 1.75X Long NVDA Weekly ETF', etf()],
        ['ETRACS 2x Leveraged US Value Factor TR ETN', { kind: 'etn' }],
        ['ProShares Decline of the Retail Store ETF', etf()],
        ['Defiance Leveraged Long + Income MSTR ETF', etf()],
        ['Sample Inverse Volatility ETN', { kind: 'etn' }],
    ])('%s 는 방향을 내지 않는다', (name, expected) => {
        expect(profileOf('ZZZT', name)).toStrictEqual(expected);
    });

    it.each<[string, AnalysisInstrument]>([
        ['Sample Daily Inverse Volatility ETN', { kind: 'inverse_etf' }],
        ['Sample Short Innovation Daily ETF', { kind: 'inverse_etf' }],
        ['Sample Daily Leveraged Gold ETF', { kind: 'leveraged_etf' }],
        [
            'Sample Daily 2X Monthly Income ETF',
            { kind: 'leveraged_etf', leverage: 2 },
        ],
        ['Sample Daily Income ETF', etf()],
        ['ETRACS Daily 2X Gold ETN', { kind: 'etn', leverage: 2 }],
    ])('%s 는 Daily가 있어 이름의 방향대로다', (name, expected) => {
        expect(profileOf('ZZZT', name)).toStrictEqual(expected);
    });
});

describe('resolveInstrumentProfile: 공급자의 ETF 여부', () => {
    const withFlag = (
        symbol: string,
        name: string,
        isEtf: boolean | undefined
    ): AnalysisInstrument | undefined =>
        resolveInstrumentProfile(symbol, { symbol, name }, 'share', isEtf);

    it('이름이 펀드라고 말하지 않아도 공급자가 ETF라고 하면 etf다', () => {
        expect(withFlag('GBTC', 'Grayscale Bitcoin Trust', true)).toEqual(
            etf()
        );
        expect(withFlag('ACME', 'Acme Income Inc.', true)).toEqual(etf());
    });

    it('이름이 말하는 방향과 배수는 공급자 값이 참이어도 그대로다', () => {
        expect(withFlag('ZZZL', 'Acme Daily 2X Long NVDA Inc.', true)).toEqual({
            kind: 'leveraged_etf',
            leverage: 2,
        });
    });

    it.each([false, undefined])(
        '공급자 값이 %s면 이름 규칙 그대로다(실적을 내는 폐쇄형 펀드는 회사로 남는다)',
        isEtf => {
            expect(
                withFlag(
                    'UTF',
                    'Cohen & Steers Infrastructure Fund, Inc.',
                    isEtf
                )
            ).toEqual({ kind: 'stock' });
            expect(withFlag('SPY', 'SPDR S&P 500 ETF Trust', isEtf)).toEqual(
                etf(SP500)
            );
        }
    );

    it('이름을 읽지 못했어도 공급자가 ETF라고 하면 etf고, 아니면 모르는 것이다', () => {
        expect(withFlag('ZZZ', 'ZZZ', true)).toEqual(etf());
        expect(withFlag('ZZZ', 'ZZZ', false)).toBeUndefined();
    });

    it('코인과 국내 상장은 공급자 값을 보지 않는다', () => {
        expect(
            resolveInstrumentProfile(
                'BTCUSD',
                { symbol: 'BTCUSD', name: 'Bitcoin', marketProfile: 'crypto' },
                'share',
                true
            )
        ).toEqual({ kind: 'crypto' });
        expect(withFlag('100000.KS', 'Sample Holdings', true)).toEqual({
            kind: 'stock',
        });
    });
});

describe('needsProviderEtfFlag', () => {
    it.each<[string, AssetInfo | null, boolean]>([
        ['AAPL', { symbol: 'AAPL', name: 'Apple Inc.' }, true],
        ['ZZZ', { symbol: 'ZZZ', name: 'ZZZ' }, true],
        ['SPY', { symbol: 'SPY', name: 'SPY' }, false],
        ['SPY', { symbol: 'SPY', name: 'SPDR S&P 500 ETF Trust' }, false],
        ['100000.KS', { symbol: '100000.KS', name: 'Sample' }, false],
        ['^GSPC', { symbol: '^GSPC', name: 'S&P 500' }, false],
        [
            'VIX',
            { symbol: 'VIX', name: 'Volatility', fmpSymbol: '^VIX' },
            false,
        ],
        [
            'BTCUSD',
            { symbol: 'BTCUSD', name: 'Bitcoin', marketProfile: 'crypto' },
            false,
        ],
        ['AAPL', null, false],
    ])('%s %j → %s', (symbol, assetInfo, expected) => {
        expect(needsProviderEtfFlag(symbol, assetInfo)).toBe(expected);
    });
});
