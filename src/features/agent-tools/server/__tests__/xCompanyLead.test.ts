vi.mock('server-only', () => ({}));

const { profile, brave, site, asset, fmp, cap } = vi.hoisted(() => ({
    profile: { get: vi.fn() },
    brave: { search: vi.fn() },
    site: { fetch: vi.fn() },
    asset: { lookup: vi.fn() },
    fmp: { identifiers: vi.fn() },
    cap: { reserve: vi.fn(), refund: vi.fn() },
}));

vi.mock('@/shared/api/fmp/getFundamentalDataProvider', () => ({
    getFundamentalDataProvider: () => ({ getProfile: profile.get }),
}));
vi.mock('@/entities/ticker/server/resolveAssetInfo', () => ({
    resolveAssetLookup: asset.lookup,
}));
vi.mock('@/shared/api/fmp/profileIdentifiersClient', () => ({
    fetchFmpProfileIdentifiers: fmp.identifiers,
}));
vi.mock('@/entities/x-posts/server/xDailyBudget', () => ({
    reserveXDiscoverySearch: cap.reserve,
    refundXDiscoverySearch: cap.refund,
}));
// 실제 Brave·외부 페이지 요청은 없다 — 두 I/O 함수를 통째로 바꾼다.
vi.mock('@/features/agent-tools/server/tools/webSearch', () => ({
    searchBrave: brave.search,
}));
vi.mock('@/features/agent-tools/server/fetchPageExcerpt', () => ({
    fetchHtmlPage: site.fetch,
}));

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { XCompanySearchPlan } from '@/entities/x-posts/model';
import { createXCompanySearchPlanner } from '@/features/agent-tools/server/xCompanyLead';

const KEY = 'test-brave-key';
const profileOf = (overrides: Record<string, unknown> = {}) => ({
    symbol: 'ZZZZ',
    companyName: 'Acme Robotics, Inc.',
    sector: 'Technology',
    industry: 'Robotics',
    marketCap: 1,
    ceo: null,
    website: 'https://www.acme.com',
    description: null,
    ...overrides,
});
const hits = (...urls: string[]) => ({
    ok: true as const,
    hits: urls.map(url => ({ title: 't', url, snippet: '', age: null })),
});
const sitePage = (html: string, finalUrl = 'https://www.acme.com/') => ({
    ok: true as const,
    html,
    finalUrl,
});
type Claim = () => Promise<
    | { ok: true }
    | { ok: false; refusal: { error: 'quota'; scope: 'global_day' } }
>;
const claimOk = () => vi.fn<Claim>(async () => ({ ok: true }));
const claimRefused = () =>
    vi.fn<Claim>(async () => ({
        ok: false,
        refusal: { error: 'quota', scope: 'global_day' },
    }));
const plannerWith = (
    claimWebSearchUnit: ReturnType<typeof claimOk>,
    signal: AbortSignal = new AbortController().signal
) => {
    const plan = createXCompanySearchPlanner({ signal, claimWebSearchUnit });
    if (plan === undefined) throw new Error('expected a planner');
    return plan;
};
/** 준비가 `ready`로 끝났다고 보고 `search`를 돌려준다(아니면 테스트가 틀렸다). */
const searchOf = (planned: XCompanySearchPlan) => {
    if (planned.status !== 'ready')
        throw new Error(`expected ready, got ${planned.status}`);
    return planned.search;
};
/** 준비와 검색을 이어서 돌린다. */
const runAll = async (
    claim: ReturnType<typeof claimOk>,
    symbol = 'ZZZZ',
    signal?: AbortSignal
) => searchOf(await plannerWith(claim, signal)(symbol))();
const assetOf = (overrides: Record<string, unknown>) =>
    asset.lookup.mockImplementation(async (symbol: string) => ({
        asset: { symbol, name: 'Acme Robotics, Inc.', ...overrides },
        lookupFailed: false,
    }));

beforeEach(() => {
    vi.stubEnv('BRAVE_SEARCH_API_KEY', KEY);
    for (const mock of [
        profile.get,
        brave.search,
        site.fetch,
        asset.lookup,
        fmp.identifiers,
        cap.reserve,
        cap.refund,
    ])
        mock.mockReset();
    profile.get.mockResolvedValue(profileOf());
    assetOf({});
    fmp.identifiers.mockResolvedValue({
        cusip: null,
        isin: null,
        isEtf: false,
        isFund: false,
    });
    cap.reserve.mockResolvedValue('reserved');
    cap.refund.mockResolvedValue(undefined);
    brave.search.mockResolvedValue(hits('https://x.com/AcmeRobotics'));
    site.fetch.mockResolvedValue(
        sitePage('<a href="https://x.com/AcmeRobotics">X</a>')
    );
    vi.spyOn(console, 'info').mockImplementation(() => undefined);
});

afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
});

describe('createXCompanySearchPlanner', () => {
    it('Brave 키가 없거나 공용 검색 예산을 차감할 길이 없으면 준비기를 만들지 않는다', () => {
        const signal = new AbortController().signal;
        expect(createXCompanySearchPlanner({ signal })).toBeUndefined();
        vi.stubEnv('BRAVE_SEARCH_API_KEY', '');
        expect(
            createXCompanySearchPlanner({
                signal,
                claimWebSearchUnit: claimOk(),
            })
        ).toBeUndefined();
    });
});

describe('준비 단계(plan): 예산을 쓰지 않는다', () => {
    /** 준비만 돌리고, 어떤 예산도 쓰지 않았고 어떤 검색 요청도 없었음을 확인한다. */
    const planOnly = async (symbol = 'ZZZZ') => {
        const claim = claimOk();
        const planned = await plannerWith(claim)(symbol);
        expect(cap.reserve).not.toHaveBeenCalled();
        expect(claim).not.toHaveBeenCalled();
        expect(brave.search).not.toHaveBeenCalled();
        expect(site.fetch).not.toHaveBeenCalled();
        return planned.status;
    };

    it('사업을 하는 회사이고 견줄 도메인·이름이 있으면 ready다 — 여기까지 예산은 0이다', async () => {
        expect(await planOnly()).toBe('ready');
    });

    describe('다시 물어도 같은 답(not_searchable)', () => {
        it.each([
            ['프로필이 없다', () => profile.get.mockResolvedValue(null)],
            [
                '웹사이트가 없다',
                () =>
                    profile.get.mockResolvedValue(profileOf({ website: null })),
            ],
            [
                '웹사이트가 SNS 페이지다',
                () =>
                    profile.get.mockResolvedValue(
                        profileOf({ website: 'https://www.facebook.com/acme' })
                    ),
            ],
            [
                '쓸 이름이 없다',
                () =>
                    profile.get.mockResolvedValue(
                        profileOf({ companyName: '' })
                    ),
            ],
            [
                '앱이 모르는 심볼(자산 정보 없음)',
                () =>
                    asset.lookup.mockResolvedValue({
                        asset: null,
                        lookupFailed: false,
                    }),
            ],
            [
                '업종이 비어 있는 프로필',
                () => profile.get.mockResolvedValue(profileOf({ sector: ' ' })),
            ],
            [
                'FMP에 프로필이 없어 종류를 모르는 미국 심볼',
                () => fmp.identifiers.mockResolvedValue(null),
            ],
        ])('%s', async (_label, arrange) => {
            arrange();
            expect(await planOnly()).toBe('not_searchable');
        });

        it('크립토', async () => {
            assetOf({ name: 'Bitcoin USD', marketProfile: 'crypto' });
            profile.get.mockResolvedValue(
                profileOf({
                    companyName: 'Bitcoin USD',
                    website: 'https://bitcoin.org',
                })
            );
            expect(await planOnly('BTCUSD')).toBe('not_searchable');
        });

        it('지수(FMP 심볼이 ^로 시작)', async () => {
            assetOf({ name: 'S&P 500', fmpSymbol: '^SPX' });
            expect(await planOnly('SPX')).toBe('not_searchable');
        });

        it('알려진 ETF 티커 — 운용사 사이트가 프로필에 있어도', async () => {
            assetOf({ name: 'Invesco QQQ Trust, Series 1' });
            profile.get.mockResolvedValue(
                profileOf({
                    companyName: 'Invesco QQQ Trust, Series 1',
                    sector: 'Financial Services',
                    website: 'https://www.invesco.com',
                })
            );
            expect(await planOnly('QQQ')).toBe('not_searchable');
        });

        it('이름이 펀드 유형어로 끝나는 심볼(자산 이름이든 프로필 이름이든)', async () => {
            assetOf({ name: 'Acme Robotics Innovation ETF' });
            expect(await planOnly()).toBe('not_searchable');
            assetOf({ name: 'Acme' });
            profile.get.mockResolvedValue(
                profileOf({ companyName: 'Acme Total Market Index Fund' })
            );
            expect(await planOnly()).toBe('not_searchable');
        });

        it('한국 ETF(브랜드로 시작하는 이름)', async () => {
            assetOf({ name: 'KODEX 200' });
            profile.get.mockResolvedValue(
                profileOf({
                    companyName: 'KODEX 200',
                    website: 'https://www.samsungfund.com',
                })
            );
            expect(await planOnly('069500.KS')).toBe('not_searchable');
        });

        it.each([
            ['ETF 표시', { isEtf: true, isFund: false }],
            ['펀드 표시', { isEtf: false, isFund: true }],
        ])(
            '이름으로는 회사처럼 보여도 FMP가 %s를 단 심볼(운용사 계정이 통과하지 않게)',
            async (_label, flags) => {
                assetOf({ name: 'Grayscale Bitcoin Trust' });
                profile.get.mockResolvedValue(
                    profileOf({
                        companyName: 'Grayscale Bitcoin Trust',
                        sector: 'Financial Services',
                        website: 'https://www.grayscale.com',
                    })
                );
                fmp.identifiers.mockResolvedValue({
                    cusip: null,
                    isin: null,
                    ...flags,
                });
                expect(await planOnly('GBTC')).toBe('not_searchable');
            }
        );
    });

    describe('지금은 판단하지 못했다(unavailable) — "검색 대상이 아니다"로 굳히지 않는다', () => {
        it.each([
            [
                '프로필 읽기가 실패했다',
                () => profile.get.mockRejectedValue(new Error('fmp down')),
            ],
            [
                '자산 정보 조회가 실패했다',
                () =>
                    asset.lookup.mockResolvedValue({
                        asset: null,
                        lookupFailed: true,
                    }),
            ],
            [
                'FMP의 ETF·펀드 표시 조회가 실패했다',
                () => fmp.identifiers.mockRejectedValue(new Error('fmp down')),
            ],
            [
                '자산 정보 조회가 던졌다',
                () => asset.lookup.mockRejectedValue(new Error('boom')),
            ],
        ])('%s', async (_label, arrange) => {
            arrange();
            expect(await planOnly()).toBe('unavailable');
        });

        it('마감(2초)을 넘기면 기다리지 않고 unavailable로 끝난다', async () => {
            vi.useFakeTimers();
            // 끝나지 않는 프로필 읽기.
            profile.get.mockReturnValue(new Promise(() => undefined));
            const pending = plannerWith(claimOk())('ZZZZ');
            await vi.advanceTimersByTimeAsync(2_000);
            expect((await pending).status).toBe('unavailable');
        });

        it('턴이 이미 중단됐으면 unavailable이다', async () => {
            const controller = new AbortController();
            controller.abort();
            expect(
                (await plannerWith(claimOk(), controller.signal)('ZZZZ')).status
            ).toBe('unavailable');
        });
    });

    it('한국 회사는 FMP 표시를 묻지 않고(다루지 않는 시장) 이름·업종 확인만 거친다', async () => {
        fmp.identifiers.mockRejectedValue(new Error('must not be called'));
        profile.get.mockResolvedValue(
            profileOf({
                companyName: 'SK hynix Inc.',
                website: 'https://www.skhynix.com',
            })
        );
        assetOf({ name: 'SK hynix Inc.' });
        expect(await planOnly('000660.KS')).toBe('ready');
        expect(fmp.identifiers).not.toHaveBeenCalled();
    });

    it('미국 회사는 앱 표기를 FMP 표기로 바꿔 표시를 한 번만 묻는다(재시도 없음)', async () => {
        await planOnly('BRK.B');
        expect(fmp.identifiers).toHaveBeenCalledTimes(1);
        expect(fmp.identifiers).toHaveBeenCalledWith('BRK-B', {
            retryTransient: false,
        });
    });
});

describe('검색 단계(search)', () => {
    it('하루 상한 → 공용 검색 예산 → Brave 검색·홈페이지 읽기 순이고, 프로필 주소의 핸들만 후보로 돌려준다', async () => {
        const order: string[] = [];
        const timeouts: number[] = [];
        const claim = vi.fn<Claim>(async () => {
            order.push('claim');
            return { ok: true };
        });
        cap.reserve.mockImplementation(async () => {
            order.push('discovery-cap');
            return 'reserved';
        });
        brave.search.mockImplementation(
            async (
                ...args: [
                    string,
                    string,
                    string,
                    unknown,
                    AbortSignal,
                    number,
                    number,
                ]
            ) => {
                order.push('search');
                timeouts.push(args[5]);
                return hits(
                    'https://x.com/AcmeRobotics/status/1790000000000000000',
                    'https://x.com/AcmeRobotics',
                    'https://twitter.com/acmerobotics',
                    'https://x.com/search?q=acme',
                    'https://www.acme.com/news',
                    'https://x.com/AcmeFans'
                );
            }
        );
        site.fetch.mockResolvedValue(
            sitePage(`<!-- <a href="https://x.com/old_acme">old</a> -->
                   <footer><a href="https://x.com/AcmeRobotics">X</a></footer>`)
        );
        expect(await runAll(claim)).toEqual({
            handles: ['AcmeRobotics', 'AcmeFans'],
            domain: 'acme.com',
            siteLinkedHandles: ['acmerobotics'],
            siteRead: true,
            companyNames: ['Acme Robotics'],
        });
        expect(order).toEqual(['discovery-cap', 'claim', 'search']);
        expect(cap.reserve).toHaveBeenCalledTimes(1);
        // 검색을 했으면 예약은 돌려주지 않는다.
        expect(cap.refund).not.toHaveBeenCalled();
        expect(brave.search).toHaveBeenCalledWith(
            KEY,
            '"Acme Robotics" site:x.com',
            'en',
            undefined,
            expect.any(AbortSignal),
            expect.any(Number),
            10
        );
        expect(timeouts).toHaveLength(1);
        expect(Math.min(...timeouts)).toBeGreaterThan(0);
        expect(Math.max(...timeouts)).toBeLessThanOrEqual(2_000);
        expect(site.fetch).toHaveBeenCalledWith(
            'https://www.acme.com',
            expect.any(AbortSignal),
            expect.any(Number),
            expect.any(String)
        );
    });

    it('후보는 다섯 개까지다', async () => {
        brave.search.mockResolvedValue(
            hits(...'abcdefg'.split('').map(c => `https://x.com/acme_${c}`))
        );
        expect((await runAll(claimOk()))?.handles).toHaveLength(5);
    });

    it('한국 종목: 한글·영문 이름으로 한국어 검색을 하고, 두 이름을 견줄 이름으로 싣는다', async () => {
        profile.get.mockResolvedValue(
            profileOf({
                companyName: 'SK hynix Inc.',
                website: 'https://www.skhynix.com',
            })
        );
        assetOf({ name: 'SK hynix Inc.' });
        site.fetch.mockResolvedValue(sitePage('', 'https://www.skhynix.com/'));
        const lead = await runAll(claimOk(), '000660.KS');
        expect(brave.search).toHaveBeenCalledWith(
            KEY,
            'SK하이닉스 SK hynix site:x.com',
            'ko',
            undefined,
            expect.any(AbortSignal),
            expect.any(Number),
            10
        );
        expect(lead?.companyNames).toEqual(['SK hynix', 'SK하이닉스']);
    });

    describe('홈페이지', () => {
        it('읽지 못해도 검색 후보는 돌려주고, 읽지 못했다고 표시한다', async () => {
            site.fetch.mockResolvedValue({ ok: false, status: 'robots' });
            expect(await runAll(claimOk())).toMatchObject({
                handles: ['AcmeRobotics'],
                siteLinkedHandles: [],
                siteRead: false,
            });
        });

        it('웹사이트가 하위 호스트(IR 사이트)이고 홈페이지가 대표 주소로 넘어가도 읽은 것으로 친다', async () => {
            profile.get.mockResolvedValue(
                profileOf({ website: 'https://ir.acme.com' })
            );
            site.fetch.mockResolvedValue(
                sitePage(
                    '<a href="https://x.com/AcmeRobotics">X</a>',
                    'https://www.acme.com/'
                )
            );
            expect(await runAll(claimOk())).toMatchObject({
                // 계정의 프로필 링크를 견줄 도메인은 그대로 프로필의 웹사이트 호스트다.
                domain: 'ir.acme.com',
                siteRead: true,
                siteLinkedHandles: ['acmerobotics'],
            });
        });

        it('나라 코드 도메인에서는 끝의 두 라벨(co.kr)만 같은 다른 회사로 넘어간 것을 읽은 것으로 치지 않는다', async () => {
            profile.get.mockResolvedValue(
                profileOf({ website: 'https://www.acme.co.kr' })
            );
            site.fetch.mockResolvedValue(
                sitePage(
                    '<a href="https://x.com/Other">X</a>',
                    'https://www.other.co.kr/'
                )
            );
            expect(await runAll(claimOk())).toMatchObject({
                siteRead: false,
                siteLinkedHandles: [],
            });
        });

        it.each([
            ['회사 도메인', 'https://www.acme.com/en/', true],
            ['회사 도메인의 하위 호스트', 'https://global.acme.com/', true],
            ['다른 사이트', 'https://parked-domains.example/acme', false],
            ['이름만 닮은 사이트', 'https://acme.com.evil.example/', false],
        ])(
            '리다이렉트 끝이 %s이면 읽은 것으로 %s',
            async (_label, finalUrl, read) => {
                site.fetch.mockResolvedValue(
                    sitePage(
                        '<a href="https://x.com/AcmeRobotics">X</a>',
                        finalUrl
                    )
                );
                expect(await runAll(claimOk())).toMatchObject({
                    siteRead: read,
                    // 다른 사이트로 넘어간 페이지의 링크는 회사의 말이 아니다.
                    siteLinkedHandles: read ? ['acmerobotics'] : [],
                });
            }
        );
    });

    describe('계정 찾기 몫의 하루 상한', () => {
        it.each(['exhausted', 'unavailable'] as const)(
            '상한이 %s이면 null이고 공용 검색 예산을 건드리지 않는다',
            async reservation => {
                cap.reserve.mockResolvedValue(reservation);
                const claim = claimOk();
                expect(await runAll(claim)).toBeNull();
                expect(claim).not.toHaveBeenCalled();
                expect(brave.search).not.toHaveBeenCalled();
                expect(site.fetch).not.toHaveBeenCalled();
                // 예약되지 않았으니 돌려줄 것도 없다.
                expect(cap.refund).not.toHaveBeenCalled();
            }
        );

        it('공용 검색 예산이 거절하면 검색하지 않고 예약을 돌려준다', async () => {
            const claim = claimRefused();
            expect(await runAll(claim)).toBeNull();
            expect(cap.reserve).toHaveBeenCalledTimes(1);
            expect(claim).toHaveBeenCalledTimes(1);
            expect(cap.refund).toHaveBeenCalledTimes(1);
            expect(brave.search).not.toHaveBeenCalled();
            expect(site.fetch).not.toHaveBeenCalled();
        });

        it('예약과 환불은 같은 시각을 쓴다 — 그 사이에 날짜(UTC)가 바뀌어도 예약한 날의 카운터에서 뺀다', async () => {
            vi.useFakeTimers();
            vi.setSystemTime(new Date('2026-12-04T23:59:59.900Z'));
            const stamps: Date[] = [];
            cap.reserve.mockImplementation(async (now: Date) => {
                stamps.push(now);
                return 'reserved';
            });
            cap.refund.mockImplementation(async (now: Date) => {
                stamps.push(now);
            });
            // 차감(거절)하는 사이에 자정이 지난다.
            const claim = vi.fn<Claim>(async () => {
                vi.setSystemTime(new Date('2026-12-05T00:00:00.200Z'));
                return {
                    ok: false,
                    refusal: { error: 'quota', scope: 'global_day' },
                };
            });
            expect(await runAll(claim)).toBeNull();
            expect(stamps.map(stamp => stamp.toISOString())).toEqual([
                '2026-12-04T23:59:59.900Z',
                '2026-12-04T23:59:59.900Z',
            ]);
        });

        it('검색을 했으면 결과가 실패여도 예약을 돌려주지 않는다(공용 단위는 이미 쓰였다)', async () => {
            brave.search.mockResolvedValue({
                ok: false,
                error: 'search_failed',
                status: 500,
            });
            expect(await runAll(claimOk())).toBeNull();
            expect(cap.refund).not.toHaveBeenCalled();
        });
    });

    describe('마감', () => {
        it('공용 예산을 차감하는 사이에 마감이 지나면 Brave를 부르지 않고 하루 상한의 예약을 돌려준다', async () => {
            const controller = new AbortController();
            const claim = vi.fn<Claim>(async () => {
                // 차감이 끝나기 전에 턴이 중단된다.
                controller.abort();
                return { ok: true };
            });
            expect(await runAll(claim, 'ZZZZ', controller.signal)).toBeNull();
            expect(claim).toHaveBeenCalledTimes(1);
            expect(brave.search).not.toHaveBeenCalled();
            expect(site.fetch).not.toHaveBeenCalled();
            expect(cap.refund).toHaveBeenCalledTimes(1);
        });

        it('하루 상한을 예약하는 사이에 마감이 지나면 공용 예산을 차감하지 않고 예약을 돌려준다', async () => {
            const controller = new AbortController();
            cap.reserve.mockImplementation(async () => {
                controller.abort();
                return 'reserved';
            });
            const claim = claimOk();
            expect(await runAll(claim, 'ZZZZ', controller.signal)).toBeNull();
            expect(claim).not.toHaveBeenCalled();
            expect(cap.refund).toHaveBeenCalledTimes(1);
        });

        it('준비가 끝난 뒤 검색 전에 마감이 지났으면 어떤 예산도 쓰지 않는다', async () => {
            const controller = new AbortController();
            const claim = claimOk();
            const search = searchOf(
                await plannerWith(claim, controller.signal)('ZZZZ')
            );
            controller.abort();
            expect(await search()).toBeNull();
            expect(cap.reserve).not.toHaveBeenCalled();
            expect(claim).not.toHaveBeenCalled();
        });

        it('준비를 시작한 때부터 2초가 마감이다 — 검색이 그 안에 끝나지 않으면 null', async () => {
            vi.useFakeTimers();
            brave.search.mockReturnValue(new Promise(() => undefined));
            const search = searchOf(await plannerWith(claimOk())('ZZZZ'));
            const pending = search();
            await vi.advanceTimersByTimeAsync(2_000);
            expect(await pending).toBeNull();
        });
    });

    it.each([
        [{ ok: false, error: 'search_failed', status: 429 }],
        [{ ok: false, error: 'timeout' }],
    ])('Brave가 실패하면(%o) null이다', async outcome => {
        brave.search.mockResolvedValue(outcome);
        expect(await runAll(claimOk())).toBeNull();
    });

    it('안에서 무엇이 던져도 null로 끝난다', async () => {
        brave.search.mockRejectedValue(new Error('boom'));
        expect(await runAll(claimOk())).toBeNull();
    });

    it('로그는 한 줄 JSON이고 검색어·URL을 싣지 않는다', async () => {
        const lines: string[] = [];
        vi.mocked(console.info).mockImplementation((entry: unknown) => {
            lines.push(String(entry));
        });
        await runAll(claimOk());
        expect(lines).toHaveLength(1);
        const line = lines.join('');
        expect(JSON.parse(line)).toMatchObject({
            tag: '[AgentTool] get_x_posts lead',
            symbol: 'ZZZZ',
            outcome: 'ok',
            candidates: 1,
            siteRead: true,
        });
        expect(line).not.toContain('acme.com');
        expect(line).not.toContain('site:x.com');
        expect(line).not.toContain('\n');
    });
});
