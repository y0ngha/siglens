import {
    EMAIL_REPORT_MAX_BRIEF_SYMBOLS,
    EMAIL_REPORT_MAX_SYMBOLS,
} from '@/entities/email-report/lib/emailReportConstants';
import {
    reportCandidateSymbols,
    selectReportSymbols,
    type ReportHolding,
    type ReportSymbolPref,
    type ReportWatchlistItem,
} from '@/entities/email-report/lib/selectReportSymbols';

function holding(
    symbol: string,
    quantity: string,
    averagePrice: string
): ReportHolding {
    return { symbol, quantity, averagePrice };
}

function watched(symbol: string, createdAt: string): ReportWatchlistItem {
    return { symbol, createdAt: new Date(createdAt) };
}

describe('selectReportSymbols', () => {
    describe('보유 종목 순서', () => {
        it('해외 종목을 먼저, 그룹 안에서는 매입 원가가 큰 순으로 고른다', () => {
            const { full } = selectReportSymbols({
                holdings: [
                    holding('005930.KS', '100', '70000'),
                    holding('AAPL', '10', '150'),
                    holding('NVDA', '20', '100'),
                    holding('MSFT', '1', '400'),
                ],
                watchlist: [],
            });

            expect(full).toEqual(['NVDA', 'AAPL', 'MSFT', '005930.KS']);
        });

        it('원가가 같으면 심볼 순이다', () => {
            expect(
                selectReportSymbols({
                    holdings: [
                        holding('TSLA', '1', '10'),
                        holding('AMD', '1', '10'),
                    ],
                    watchlist: [],
                }).full
            ).toEqual(['AMD', 'TSLA']);
        });

        it('숫자로 읽을 수 없는 원가는 0으로 친다', () => {
            expect(
                selectReportSymbols({
                    holdings: [
                        holding('BAD', 'x', '10'),
                        holding('OK', '1', '1'),
                    ],
                    watchlist: [],
                }).full
            ).toEqual(['OK', 'BAD']);
        });
    });

    describe('관심종목 결합', () => {
        it('보유 종목 뒤에 관심종목을 최근 담은 순으로 잇는다', () => {
            const { full, brief } = selectReportSymbols({
                holdings: [holding('AAPL', '1', '100')],
                watchlist: [
                    watched('OLD', '2026-10-01T00:00:00Z'),
                    watched('NEW', '2026-10-08T00:00:00Z'),
                    watched('MID', '2026-10-05T00:00:00Z'),
                ],
            });

            expect(full).toEqual(['AAPL', 'NEW', 'MID', 'OLD']);
            expect(brief).toEqual([]);
        });

        it('보유와 관심에 모두 있는 심볼은 보유 자리에서 한 번만 나온다', () => {
            const { full } = selectReportSymbols({
                holdings: [
                    holding('MSFT', '1', '300'),
                    holding('AAPL', '1', '100'),
                ],
                watchlist: [
                    watched('AAPL', '2026-10-08T00:00:00Z'),
                    watched('TSLA', '2026-10-07T00:00:00Z'),
                ],
            });

            expect(full).toEqual(['MSFT', 'AAPL', 'TSLA']);
        });

        it('같은 시각에 담은 관심종목은 심볼 순이다', () => {
            expect(
                selectReportSymbols({
                    holdings: [],
                    watchlist: [
                        watched('ZM', '2026-10-08T00:00:00Z'),
                        watched('ABNB', '2026-10-08T00:00:00Z'),
                    ],
                }).full
            ).toEqual(['ABNB', 'ZM']);
        });
    });

    describe('상한', () => {
        const many = Array.from({ length: 25 }, (_, i) =>
            watched(
                `S${String(i).padStart(2, '0')}`,
                `2026-09-${String(30 - i).padStart(2, '0')}T00:00:00Z`
            )
        );

        it(`앞의 ${EMAIL_REPORT_MAX_SYMBOLS}개는 full, 그다음 ${EMAIL_REPORT_MAX_BRIEF_SYMBOLS}개는 brief, 나머지는 버린다`, () => {
            const { full, brief } = selectReportSymbols({
                holdings: [],
                watchlist: many,
            });

            expect(full).toHaveLength(EMAIL_REPORT_MAX_SYMBOLS);
            expect(brief).toHaveLength(EMAIL_REPORT_MAX_BRIEF_SYMBOLS);
            expect(full[0]).toBe('S00');
            expect(brief[0]).toBe(
                `S${String(EMAIL_REPORT_MAX_SYMBOLS).padStart(2, '0')}`
            );
            expect([...full, ...brief]).not.toContain('S20');
        });

        it('보유가 상한을 넘으면 넘친 보유 종목이 brief로 간다', () => {
            const holdings = Array.from({ length: 7 }, (_, i) =>
                holding(`H${i}`, '1', String(1000 - i))
            );
            const { full, brief } = selectReportSymbols({
                holdings,
                watchlist: [watched('WATCH', '2026-10-08T00:00:00Z')],
            });

            expect(full).toEqual(['H0', 'H1', 'H2', 'H3', 'H4']);
            expect(brief).toEqual(['H5', 'H6', 'WATCH']);
        });
    });

    it('둘 다 비면 빈 선택이다', () => {
        expect(selectReportSymbols({ holdings: [], watchlist: [] })).toEqual({
            full: [],
            brief: [],
            excluded: [],
            staleExcluded: [],
        });
    });

    describe('뺀 종목', () => {
        it('뺀 심볼은 full·brief에서 사라지고 자르기 전에 걸러져 뒤의 종목이 빈자리를 채운다', () => {
            const holdings = Array.from({ length: 7 }, (_, i) =>
                holding(`H${i}`, '1', String(1000 - i))
            );
            const { full, brief, excluded } = selectReportSymbols({
                holdings,
                watchlist: [watched('WATCH', '2026-10-08T00:00:00Z')],
                excluded: ['H1'],
            });

            expect(full).toEqual(['H0', 'H2', 'H3', 'H4', 'H5']);
            expect(brief).toEqual(['H6', 'WATCH']);
            expect(excluded).toEqual(['H1']);
        });

        it('excluded는 목록에 있는 심볼을 보유 → 관심 순으로, 목록에서 지운 심볼은 staleExcluded에 저장 순서대로 나눠 담는다', () => {
            const { excluded, staleExcluded } = selectReportSymbols({
                holdings: [holding('AAPL', '1', '100')],
                watchlist: [
                    watched('TSLA', '2026-10-08T00:00:00Z'),
                    watched('NVDA', '2026-10-07T00:00:00Z'),
                ],
                excluded: ['NVDA', 'GONE', 'AAPL', 'OLD'],
            });

            expect(excluded).toEqual(['AAPL', 'NVDA']);
            // GONE·OLD는 목록에서 지워졌지만 화면에서 기록을 지울 수 있어야 한다.
            expect(staleExcluded).toEqual(['GONE', 'OLD']);
        });

        it('보유와 관심에 모두 있는 뺀 심볼은 한 번만 나오고 full에는 없다', () => {
            const result = selectReportSymbols({
                holdings: [holding('AAPL', '1', '100')],
                watchlist: [
                    watched('AAPL', '2026-10-08T00:00:00Z'),
                    watched('TSLA', '2026-10-07T00:00:00Z'),
                ],
                excluded: ['AAPL'],
            });

            expect(result).toEqual({
                full: ['TSLA'],
                brief: [],
                excluded: ['AAPL'],
                staleExcluded: [],
            });
        });

        it('전부 빼면 full·brief가 비고 excluded만 남는다', () => {
            expect(
                selectReportSymbols({
                    holdings: [holding('AAPL', '1', '100')],
                    watchlist: [],
                    excluded: ['AAPL'],
                })
            ).toEqual({
                full: [],
                brief: [],
                excluded: ['AAPL'],
                staleExcluded: [],
            });
        });
    });

    describe('회원이 종목별로 상세·요약을 직접 골랐을 때', () => {
        /** 기본 순서가 S01 … S08인 관심종목(최근 담은 순). 기본 선택은 S01~S05 상세, S06~S08 요약이다. */
        const EIGHT = Array.from({ length: 8 }, (_, i) =>
            watched(
                `S0${i + 1}`,
                new Date(Date.UTC(2026, 10, 20 - i)).toISOString()
            )
        );
        /** `minute`가 클수록 나중에 고른 것이다. */
        const pref = (
            symbol: string,
            mode: ReportSymbolPref['mode'],
            minute: number
        ): ReportSymbolPref => ({
            symbol,
            mode,
            createdAt: new Date(Date.UTC(2026, 10, 21, 0, minute)),
        });
        const select = (
            prefs: readonly ReportSymbolPref[],
            excluded?: string[]
        ) =>
            selectReportSymbols({
                holdings: [],
                watchlist: EIGHT,
                excluded,
                prefs,
            });

        it('고른 것이 없으면 기본 순서 그대로다', () => {
            expect(select([])).toMatchObject({
                full: ['S01', 'S02', 'S03', 'S04', 'S05'],
                brief: ['S06', 'S07', 'S08'],
            });
        });

        it('상세로 고른 종목이 맨 앞에 오고, 남은 자리는 기본 순서가 채우며, 밀린 종목은 요약으로 내려간다', () => {
            const { full, brief } = select([pref('S07', 'detail', 1)]);

            expect(full).toEqual(['S07', 'S01', 'S02', 'S03', 'S04']);
            expect(brief).toEqual(['S05', 'S06', 'S08']);
        });

        it('상세로 고른 종목들은 고른 순서대로다(목록의 기본 순서가 아니다)', () => {
            const { full } = select([
                pref('S02', 'detail', 9),
                pref('S08', 'detail', 3),
                pref('S06', 'detail', 5),
            ]);

            expect(full).toEqual(['S08', 'S06', 'S02', 'S01', 'S03']);
        });

        it('같은 시각에 고른 상세는 심볼 순으로 결정적이다', () => {
            const { full } = select([
                pref('S07', 'detail', 4),
                pref('S06', 'detail', 4),
            ]);

            expect(full.slice(0, 2)).toEqual(['S06', 'S07']);
        });

        it('요약으로 고른 종목은 상세 자리를 건너뛰고 다음 종목이 그 자리를 채운다', () => {
            const { full, brief } = select([
                pref('S01', 'summary', 1),
                pref('S03', 'summary', 2),
            ]);

            expect(full).toEqual(['S02', 'S04', 'S05', 'S06', 'S07']);
            // 요약은 기본 순서다(고른 순서가 아니다).
            expect(brief).toEqual(['S01', 'S03', 'S08']);
        });

        it('상세와 요약을 함께 고르면 둘 다 지킨다', () => {
            const { full, brief } = select([
                pref('S08', 'detail', 1),
                pref('S01', 'summary', 2),
            ]);

            expect(full).toEqual(['S08', 'S02', 'S03', 'S04', 'S05']);
            expect(brief).toEqual(['S01', 'S06', 'S07']);
        });

        it('상세로 다섯 개를 고르면 자동 상세는 하나도 남지 않는다', () => {
            const { full, brief } = select([
                pref('S04', 'detail', 1),
                pref('S05', 'detail', 2),
                pref('S06', 'detail', 3),
                pref('S07', 'detail', 4),
                pref('S08', 'detail', 5),
            ]);

            expect(full).toEqual(['S04', 'S05', 'S06', 'S07', 'S08']);
            expect(brief).toEqual(['S01', 'S02', 'S03']);
        });

        it('상세로 고른 종목이 상한을 넘으면 먼저 고른 다섯 개만 상세이고 넘친 종목은 기본 순서의 요약이다', () => {
            const { full, brief } = select([
                pref('S08', 'detail', 1),
                pref('S07', 'detail', 2),
                pref('S06', 'detail', 3),
                pref('S05', 'detail', 4),
                pref('S04', 'detail', 5),
                pref('S03', 'detail', 6),
            ]);

            expect(full).toHaveLength(EMAIL_REPORT_MAX_SYMBOLS);
            expect(full).toEqual(['S08', 'S07', 'S06', 'S05', 'S04']);
            expect(brief).toEqual(['S01', 'S02', 'S03']);
        });

        it('모두 요약으로 고르면 상세는 비고 전부 요약이다', () => {
            const { full, brief } = select(
                EIGHT.map((item, i) => pref(item.symbol, 'summary', i))
            );

            expect(full).toEqual([]);
            expect(brief).toEqual(EIGHT.map(item => item.symbol));
        });

        it('제외가 먼저다: 뺀 종목은 상세로 골랐어도 실리지 않고 그 자리를 다음 종목이 채운다', () => {
            const selection = select(
                [pref('S07', 'detail', 1)],
                ['S07', 'S01']
            );

            expect(selection.full).toEqual(['S02', 'S03', 'S04', 'S05', 'S06']);
            expect(selection.brief).toEqual(['S08']);
            expect(selection.excluded).toEqual(['S01', 'S07']);
        });

        it('보유·관심종목에서 사라진 종목의 선택은 무시한다(자리를 차지하지 않는다)', () => {
            const { full, brief } = select([
                pref('GONE', 'detail', 1),
                pref('ALSO_GONE', 'summary', 2),
            ]);

            expect(full).toEqual(['S01', 'S02', 'S03', 'S04', 'S05']);
            expect(brief).toEqual(['S06', 'S07', 'S08']);
        });

        it('한 종목은 상세와 요약에 함께 실리지 않고, 상세로 고른 종목을 요약 상한이 잘라 내지 않는다', () => {
            const watchlist = Array.from({ length: 30 }, (_, i) =>
                watched(
                    `W${String(i).padStart(2, '0')}`,
                    new Date(Date.UTC(2026, 9, 30 - i)).toISOString()
                )
            );
            const { full, brief } = selectReportSymbols({
                holdings: [],
                watchlist,
                // 기본 순서로는 20번째 밖이라 실리지 않던 종목이다.
                prefs: [pref('W29', 'detail', 1)],
            });

            expect(full[0]).toBe('W29');
            expect(brief).toHaveLength(EMAIL_REPORT_MAX_BRIEF_SYMBOLS);
            expect(new Set([...full, ...brief]).size).toBe(
                full.length + brief.length
            );
        });

        it('보유 종목이 관심종목보다 앞선다는 기본 순서는 남은 상세 자리에도 그대로다', () => {
            const { full } = selectReportSymbols({
                holdings: [holding('HOLD', '1', '10')],
                watchlist: EIGHT,
                prefs: [pref('S08', 'detail', 1)],
            });

            expect(full).toEqual(['S08', 'HOLD', 'S01', 'S02', 'S03']);
        });
    });

    describe('reportCandidateSymbols', () => {
        it('보유 → 관심 순으로 잇고 뺀 종목을 제외한다(상한으로 자르지 않는다)', () => {
            const watchlist = Array.from({ length: 25 }, (_, i) =>
                watched(
                    `W${String(i).padStart(2, '0')}`,
                    new Date(Date.UTC(2026, 9, 30 - i)).toISOString()
                )
            );

            const candidates = reportCandidateSymbols({
                holdings: [holding('HOLD', '1', '10')],
                watchlist,
                excluded: ['W03'],
            });

            expect(candidates).toHaveLength(25);
            expect(candidates.slice(0, 3)).toEqual(['HOLD', 'W00', 'W01']);
            expect(candidates).not.toContain('W03');
        });
    });
});
