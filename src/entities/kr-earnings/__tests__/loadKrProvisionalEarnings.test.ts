import { strToU8, zipSync } from 'fflate';
import type { DartListPage } from '@/shared/api/dart/dartClient';
import {
    KR_PROVISIONAL_DOCUMENT_LIMIT,
    KR_PROVISIONAL_EARNINGS_LIMIT,
    KR_PROVISIONAL_LIST_PAGE_LIMIT,
    loadKrProvisionalEarnings,
    type KrProvisionalEarningsDeps,
} from '../api/loadKrProvisionalEarnings';

const WINDOW = { beginDate: '2026-12-11', endDate: '2026-12-11' };

/** 매출만 있는 잠정 실적 원문(단위 백만원). */
function documentXml(revenue: string): string {
    return `<?xml version="1.0" encoding="utf-8"?>(단위 : 백만원)<TABLE>
<TR><TD>매출액</TD><TD>당해실적</TD><TD>${revenue}</TD><TD>-</TD><TD>-</TD><TD>-</TD><TD>5.0</TD></TR>
</TABLE>`;
}

function zipOf(files: Record<string, string>): Uint8Array {
    return zipSync(
        Object.fromEntries(
            Object.entries(files).map(([name, text]) => [name, strToU8(text)])
        )
    );
}

/** 종목코드 `code`의 공시 행. 접수번호는 코드에서 만든다. */
function filingRow(code: string) {
    return {
        corp_name: `회사${code}`,
        stock_code: code,
        report_nm: '연결재무제표기준영업(잠정)실적(공정공시)',
        rcept_no: `20261211${code}`,
        rcept_dt: '20261211',
    };
}

const page = (rows: DartListPage['rows'], totalPage = 1): DartListPage => ({
    pageNo: 1,
    rows,
    totalCount: rows.length,
    totalPage,
});

const codeOf = (index: number): string => String(100_000 + index);

const universeOf = (count: number) =>
    Array.from({ length: count }, (_, index) => ({
        symbol: `${codeOf(index)}.KS`,
        koreanName: `종목${index}`,
    }));

class FatalError extends Error {}

function makeDeps(
    overrides: Partial<KrProvisionalEarningsDeps> = {}
): KrProvisionalEarningsDeps {
    return {
        fetchListPage: vi.fn().mockResolvedValue(page([])),
        fetchDocumentZip: vi.fn().mockResolvedValue(null),
        fatalReason: error =>
            error instanceof FatalError ? 'quota_exhausted' : null,
        universe: universeOf(3),
        ...overrides,
    };
}

describe('loadKrProvisionalEarnings', () => {
    beforeEach(() => {
        vi.spyOn(console, 'info').mockImplementation(() => {});
        vi.spyOn(console, 'warn').mockImplementation(() => {});
    });

    afterEach(() => vi.restoreAllMocks());

    it('후보가 없으면 원문을 받지 않고 빈 배열이다', async () => {
        const deps = makeDeps();

        await expect(loadKrProvisionalEarnings(WINDOW, deps)).resolves.toEqual(
            []
        );
        expect(deps.fetchListPage).toHaveBeenCalledWith({
            ...WINDOW,
            pageNo: 1,
        });
        expect(deps.fetchDocumentZip).not.toHaveBeenCalled();
    });

    it('원문 zip의 본문을 읽어 공시 정보와 합친다(접수번호로 시작하는 파일을 먼저 본다)', async () => {
        const rceptNo = `20261211${codeOf(0)}`;
        const deps = makeDeps({
            fetchListPage: vi
                .fn()
                .mockResolvedValue(page([filingRow(codeOf(0))])),
            fetchDocumentZip: vi.fn().mockResolvedValue(
                zipOf({
                    'attachment.xml': documentXml('9'),
                    [`${rceptNo}.xml`]: documentXml('1,000'),
                    'image.jpg': 'binary',
                })
            ),
        });

        const result = await loadKrProvisionalEarnings(WINDOW, deps);

        expect(deps.fetchDocumentZip).toHaveBeenCalledWith(rceptNo);
        expect(result).toEqual([
            {
                symbol: `${codeOf(0)}.KS`,
                nameKo: '종목0',
                rceptNo,
                rceptDate: '2026-12-11',
                basis: 'consolidated',
                periodLabel: null,
                revenue: { value: 1_000e6, yoyPct: 5, yoyTurn: null },
                operatingIncome: null,
                netIncome: null,
            },
        ]);
    });

    it('본문 파일이 실적 표가 아니면 다른 파일을 본다', async () => {
        const deps = makeDeps({
            fetchListPage: vi
                .fn()
                .mockResolvedValue(page([filingRow(codeOf(0))])),
            fetchDocumentZip: vi.fn().mockResolvedValue(
                zipOf({
                    [`20261211${codeOf(0)}.xml`]: '<DOC>표 없음</DOC>',
                    'krx.htm': documentXml('7'),
                })
            ),
        });

        const [item] = await loadKrProvisionalEarnings(WINDOW, deps);

        expect(item.revenue?.value).toBe(7e6);
    });

    it('목록을 마지막 페이지까지 읽는다', async () => {
        const fetchListPage = vi
            .fn()
            .mockResolvedValueOnce(page([filingRow(codeOf(0))], 2))
            .mockResolvedValueOnce(page([filingRow(codeOf(1))], 2));
        const deps = makeDeps({
            fetchListPage,
            fetchDocumentZip: vi
                .fn()
                .mockResolvedValue(zipOf({ 'a.xml': documentXml('1') })),
        });

        const result = await loadKrProvisionalEarnings(WINDOW, deps);

        expect(fetchListPage).toHaveBeenCalledTimes(2);
        expect(fetchListPage).toHaveBeenLastCalledWith({
            ...WINDOW,
            pageNo: 2,
        });
        expect(result).toHaveLength(2);
    });

    it('목록이 페이지 상한을 넘으면 앞 페이지만 읽고 경고를 남긴다', async () => {
        const fetchListPage = vi.fn().mockResolvedValue(page([], 99));
        const deps = makeDeps({ fetchListPage });

        await loadKrProvisionalEarnings(WINDOW, deps);

        expect(fetchListPage).toHaveBeenCalledTimes(
            KR_PROVISIONAL_LIST_PAGE_LIMIT
        );
        expect(console.warn).toHaveBeenCalledWith(
            expect.stringContaining('more than 10 pages')
        );
    });

    it('앞 글에 실은 접수번호는 빼고, 원문은 상한까지만 받는다', async () => {
        const count = KR_PROVISIONAL_DOCUMENT_LIMIT + 3;
        const fetchDocumentZip = vi
            .fn()
            .mockResolvedValue(zipOf({ 'a.xml': documentXml('1') }));
        const deps = makeDeps({
            universe: universeOf(count),
            fetchListPage: vi
                .fn()
                .mockResolvedValue(
                    page(
                        Array.from({ length: count }, (_, i) =>
                            filingRow(codeOf(i))
                        )
                    )
                ),
            fetchDocumentZip,
            readExcludedRceptNos: vi
                .fn()
                .mockResolvedValue([`20261211${codeOf(0)}`]),
        });

        await loadKrProvisionalEarnings(WINDOW, deps);

        expect(fetchDocumentZip).toHaveBeenCalledTimes(
            KR_PROVISIONAL_DOCUMENT_LIMIT
        );
        expect(fetchDocumentZip).not.toHaveBeenCalledWith(
            `20261211${codeOf(0)}`
        );
    });

    it('매출이 큰 순으로 상한만큼 남기고, 매출이 없는 공시는 뒤로 간다', async () => {
        const count = KR_PROVISIONAL_EARNINGS_LIMIT + 2;
        const revenueOf = (rceptNo: string): number =>
            Number(rceptNo.slice(-2));
        const deps = makeDeps({
            universe: universeOf(count),
            fetchListPage: vi
                .fn()
                .mockResolvedValue(
                    page(
                        Array.from({ length: count }, (_, i) =>
                            filingRow(codeOf(i))
                        )
                    )
                ),
            fetchDocumentZip: vi.fn(async (rceptNo: string) =>
                zipOf({
                    'a.xml': rceptNo.endsWith('00')
                        ? documentXml('-')
                              .replace('5.0', '-')
                              .replace(
                                  '</TABLE>',
                                  '<TR><TD>영업이익</TD><TD>당해실적</TD><TD>3</TD><TD>-</TD><TD>-</TD><TD>-</TD><TD>-</TD></TR></TABLE>'
                              )
                        : documentXml(String(revenueOf(rceptNo))),
                })
            ),
        });

        const result = await loadKrProvisionalEarnings(WINDOW, deps);

        expect(result).toHaveLength(KR_PROVISIONAL_EARNINGS_LIMIT);
        expect(result.map(item => item.revenue?.value)).toEqual(
            [9, 8, 7, 6, 5, 4, 3, 2].map(n => n * 1e6)
        );
    });

    it('원문이 없거나 읽지 못하거나 한 건이 실패하면 그 공시만 건너뛴다', async () => {
        const fetchDocumentZip = vi
            .fn()
            .mockResolvedValueOnce(null)
            .mockResolvedValueOnce(zipOf({ 'a.xml': '<DOC/>' }))
            .mockRejectedValueOnce(new Error('timeout'))
            .mockRejectedValueOnce('not an error')
            .mockResolvedValueOnce(zipOf({ 'a.xml': documentXml('5') }));
        const deps = makeDeps({
            universe: universeOf(5),
            fetchListPage: vi
                .fn()
                .mockResolvedValue(
                    page(
                        Array.from({ length: 5 }, (_, i) =>
                            filingRow(codeOf(i))
                        )
                    )
                ),
            fetchDocumentZip,
        });

        const result = await loadKrProvisionalEarnings(WINDOW, deps);

        expect(result.map(item => item.symbol)).toEqual([`${codeOf(4)}.KS`]);
        expect(console.warn).toHaveBeenCalledWith(
            `[kr-earnings] document 20261211${codeOf(2)} failed: Error`
        );
        expect(console.warn).toHaveBeenCalledWith(
            `[kr-earnings] document 20261211${codeOf(3)} failed: unknown`
        );
        expect(console.info).toHaveBeenCalledWith(
            '[kr-earnings] window=2026-12-11..2026-12-11 rows=5 candidates=5 parsed=1 noDocument=1 unparsed=1 failed=2'
        );
    });

    it('실행 전체를 멈출 오류(할당량·키)면 거기서 던진다', async () => {
        const fetchDocumentZip = vi.fn().mockRejectedValue(new FatalError());
        const deps = makeDeps({
            fetchListPage: vi
                .fn()
                .mockResolvedValue(
                    page([filingRow(codeOf(0)), filingRow(codeOf(1))])
                ),
            fetchDocumentZip,
        });

        await expect(
            loadKrProvisionalEarnings(WINDOW, deps)
        ).rejects.toBeInstanceOf(FatalError);
        expect(fetchDocumentZip).toHaveBeenCalledTimes(1);
    });

    it('후보가 있었는데 하나도 못 읽으면 던진다(못 모음이지 "실적 없음"이 아니다)', async () => {
        const deps = makeDeps({
            fetchListPage: vi
                .fn()
                .mockResolvedValue(page([filingRow(codeOf(0))])),
        });

        await expect(loadKrProvisionalEarnings(WINDOW, deps)).rejects.toThrow(
            '[kr-earnings] none of 1 provisional filings could be read'
        );
    });

    it('정규장 등락률은 유한수일 때만 붙인다(못 읽으면 빼고 간다)', async () => {
        const deps = makeDeps({
            fetchListPage: vi
                .fn()
                .mockResolvedValue(
                    page([0, 1, 2].map(i => filingRow(codeOf(i))))
                ),
            fetchDocumentZip: vi.fn(async (rceptNo: string) =>
                zipOf({ 'a.xml': documentXml(rceptNo.slice(-1)) })
            ),
            getSessionChangePct: vi.fn(async (symbol: string) => {
                if (symbol.startsWith(codeOf(0))) return 2.1;
                if (symbol.startsWith(codeOf(1))) return Number.NaN;
                throw new Error('quote failed');
            }),
        });

        const result = await loadKrProvisionalEarnings(WINDOW, deps);

        expect(
            result.map(item => [item.symbol, item.sessionChangePct])
        ).toEqual([
            [`${codeOf(2)}.KS`, undefined],
            [`${codeOf(1)}.KS`, undefined],
            [`${codeOf(0)}.KS`, 2.1],
        ]);
        expect(result.every(item => 'sessionChangePct' in item)).toBe(false);
    });

    it('등락률이 null이면 붙이지 않는다', async () => {
        const deps = makeDeps({
            fetchListPage: vi
                .fn()
                .mockResolvedValue(page([filingRow(codeOf(0))])),
            fetchDocumentZip: vi
                .fn()
                .mockResolvedValue(zipOf({ 'a.xml': documentXml('1') })),
            getSessionChangePct: vi.fn().mockResolvedValue(null),
        });

        const [item] = await loadKrProvisionalEarnings(WINDOW, deps);

        expect('sessionChangePct' in item).toBe(false);
    });
});
