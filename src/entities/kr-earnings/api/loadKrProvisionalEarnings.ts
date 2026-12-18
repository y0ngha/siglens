import type { DartListPage } from '@/shared/api/dart/dartClient';
import { unzipEntries } from '@/shared/lib/unzipEntries';
import {
    decodeDocument,
    parseProvisionalDocument,
} from '../lib/parseProvisionalDocument';
import {
    selectProvisionalFilings,
    type KrUniverseMember,
    type ProvisionalFilingCandidate,
} from '../lib/selectProvisionalFilings';
import type { KrProvisionalEarning } from '../model';

/**
 * 한국 시황 글의 잠정 실적 재료를 DART에서 모은다: 공정공시 목록 → 지수 종목의 잠정 실적 공시 → 공시 원문 → 당해 실적.
 * DART 접근·유니버스·앞 글 조회는 호출부(크론 `createDeps`)가 주입한다.
 *
 * - 글 하나에 싣는 수는 `KR_PROVISIONAL_EARNINGS_LIMIT`, 원문을 받는 수는 `KR_PROVISIONAL_DOCUMENT_LIMIT`까지다(실적 시즌
 *   하루에 지수 종목 수십 곳이 낸다). 원문을 읽은 공시는 매출이 큰 순으로 남긴다.
 * - 원문 하나가 실패하면 그 공시만 건너뛴다. 할당량·키 같은 실행 전체의 오류(`fatalReason`)면 거기서 멈춘다.
 * - 후보가 있었는데 하나도 못 읽으면 던진다 — 호출부가 `missing`에 적어 글이 "실적 없음"으로 읽지 않게 한다. 후보가 없으면 빈 배열이다.
 */

export const KR_PROVISIONAL_EARNINGS_LIMIT = 8;
export const KR_PROVISIONAL_DOCUMENT_LIMIT = 20;
/** 공시검색 페이지 상한(페이지당 100건). 공정공시는 하루 수백 건이라 주말을 낀 창도 넉넉하다. */
export const KR_PROVISIONAL_LIST_PAGE_LIMIT = 10;

const DOCUMENT_ENTRY_MAX_BYTES = 4 * 1024 * 1024;
const DOCUMENT_MAX_ENTRIES = 20;
const DOCUMENT_FILE = /\.(?:xml|html?)$/i;

export interface KrProvisionalEarningsWindow {
    /** 접수일 범위(KST `YYYY-MM-DD`, 양끝 포함). */
    beginDate: string;
    endDate: string;
}

export interface KrProvisionalEarningsDeps {
    /** 공정공시 목록 한 페이지. */
    fetchListPage(query: {
        beginDate: string;
        endDate: string;
        pageNo: number;
    }): Promise<DartListPage>;
    /** 공시 원문 zip. 원본이 없으면 `null`. */
    fetchDocumentZip(rceptNo: string): Promise<Uint8Array | null>;
    /** 실행 전체를 멈출 오류면 그 이유(`dartFatalReason`). */
    fatalReason(error: unknown): string | null;
    /** 실을 수 있는 종목(코스피 200 다음 코스닥 150). */
    universe: readonly KrUniverseMember[];
    /** 앞 글에 이미 실은 접수번호(장 시작 전 글: 전 거래일 마감 글). */
    readExcludedRceptNos?(): Promise<readonly string[]>;
    /** 그 세션 정규장 등락률(장 마감 글). 시세가 그 세션 것이 아니면 `null`. */
    getSessionChangePct?(symbol: string): Promise<number | null>;
}

async function listAllRows(
    window: KrProvisionalEarningsWindow,
    deps: KrProvisionalEarningsDeps
): Promise<Readonly<Record<string, unknown>>[]> {
    const rows: Readonly<Record<string, unknown>>[] = [];
    for (let pageNo = 1; pageNo <= KR_PROVISIONAL_LIST_PAGE_LIMIT; pageNo++) {
        const page = await deps.fetchListPage({ ...window, pageNo });
        rows.push(...page.rows);
        if (pageNo >= page.totalPage) return rows;
    }
    console.warn(
        `[kr-earnings] fair-disclosure list has more than ${KR_PROVISIONAL_LIST_PAGE_LIMIT} pages; reading the first ones only`
    );
    return rows;
}

function readDocument(
    zip: Uint8Array,
    rceptNo: string
): ReturnType<typeof parseProvisionalDocument> {
    const entries = unzipEntries(zip, {
        maxBytesPerEntry: DOCUMENT_ENTRY_MAX_BYTES,
        maxEntries: DOCUMENT_MAX_ENTRIES,
        pick: name => DOCUMENT_FILE.test(name),
    });
    const ordered = [
        ...entries.filter(entry => entry.name.startsWith(rceptNo)),
        ...entries.filter(entry => !entry.name.startsWith(rceptNo)),
    ];
    for (const entry of ordered) {
        const parsed = parseProvisionalDocument(decodeDocument(entry.data));
        if (parsed !== null) return parsed;
    }
    return null;
}

const revenueOf = (item: KrProvisionalEarning): number =>
    item.revenue?.value ?? -Number.MAX_VALUE;

export async function loadKrProvisionalEarnings(
    window: KrProvisionalEarningsWindow,
    deps: KrProvisionalEarningsDeps
): Promise<KrProvisionalEarning[]> {
    const rows = await listAllRows(window, deps);
    const excluded = new Set(
        deps.readExcludedRceptNos === undefined
            ? []
            : await deps.readExcludedRceptNos()
    );
    const candidates: ProvisionalFilingCandidate[] = selectProvisionalFilings(
        rows,
        deps.universe,
        excluded
    ).slice(0, KR_PROVISIONAL_DOCUMENT_LIMIT);

    const parsed: KrProvisionalEarning[] = [];
    const counts = { noDocument: 0, unparsed: 0, failed: 0 };
    for (const candidate of candidates) {
        try {
            const zip = await deps.fetchDocumentZip(candidate.rceptNo);
            if (zip === null) {
                counts.noDocument++;
                continue;
            }
            const document = readDocument(zip, candidate.rceptNo);
            if (document === null) {
                counts.unparsed++;
                continue;
            }
            parsed.push({ ...candidate, ...document });
        } catch (error) {
            if (deps.fatalReason(error) !== null) throw error;
            counts.failed++;
            console.warn(
                `[kr-earnings] document ${candidate.rceptNo} failed: ${error instanceof Error ? error.name : 'unknown'}`
            );
        }
    }
    console.info(
        `[kr-earnings] window=${window.beginDate}..${window.endDate} rows=${rows.length} candidates=${candidates.length} parsed=${parsed.length} noDocument=${counts.noDocument} unparsed=${counts.unparsed} failed=${counts.failed}`
    );
    if (candidates.length > 0 && parsed.length === 0) {
        throw new Error(
            `[kr-earnings] none of ${candidates.length} provisional filings could be read`
        );
    }

    const kept = parsed
        .toSorted((a, b) => revenueOf(b) - revenueOf(a))
        .slice(0, KR_PROVISIONAL_EARNINGS_LIMIT);
    const getChange = deps.getSessionChangePct;
    if (getChange === undefined) return kept;
    // 시세 조회는 동시에 보낸다. `kept`가 `KR_PROVISIONAL_EARNINGS_LIMIT`(8)건으로 잘린 뒤라 제공자 호출도 그만큼으로 묶인다.
    return Promise.all(
        kept.map(async item => {
            const change = await getChange(item.symbol).catch(() => null);
            return change === null || !Number.isFinite(change)
                ? item
                : { ...item, sessionChangePct: change };
        })
    );
}
