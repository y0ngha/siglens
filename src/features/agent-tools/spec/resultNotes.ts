import type { EarlySessionEnd, InstrumentNotice } from '@y0ngha/siglens-core';

/**
 * 도구 결과의 `notes` 문구.
 *
 * 각 문장은 그 조건이 **이 결과에서** 맞을 때만(대부분 필드가 null일 때) 실행기가 결과의 `notes` 배열에 붙인다. 필드가 null일 때만
 * 필요한 문장을 매 턴 읽히는 도구 설명에 두지 않으려고 여기로 뺐고, 도구 설명은 null이 아닌 경우의 규칙과
 * "notes가 있으면 따르라"만 남긴다(시스템 프롬프트에도 같은 규칙이 한 줄 있다).
 *
 * 문장은 코드가 이 결과에 대해 아는 것만 말한다(데이터의 빈 칸은 시장에 대한 사실이 아니다). 대신한 설명 구절의
 * 의무(출처 인용, 웹 검색이 있으면 검색, 기억으로 답하지 않기, 직접 계산하지 않기)는 그대로 지킨다. 테스트와
 * 평가 검사는 문장을 다시 쓰지 않고 이 상수를 import한다.
 */

/**
 * Result-note texts the executor attaches to a `get_bars_indicators` result.
 */
export const BARS_RESULT_NOTES = {
    /**
     * Any timeframe other than 1Day. `timeframe` is the requested one.
     */
    dailyOnlyFields: (timeframe: string): string =>
        `This result is on timeframe ${timeframe}: calendarChange, closeStreak, maCross50_200, pullback, fearGreed and lastCompletedClose are not computed for it (null or absent). When the question needs one of them, call get_bars_indicators with timeframe 1Day and say the figure is on daily bars; if you cannot, say it is not available on this timeframe. Never fill one from these bars, from your own count or from memory. When the question does not need them, do not mention them.`,
    /** 1Day and `derived.closeStreak` is null. */
    closeStreakUnavailable:
        'derived.closeStreak is null in this result: no streak could be computed from the loaded daily bars. If the question asks about consecutive up or down sessions, say the streak cannot be determined; never count one yourself or give it from memory.',
    /** 1Day, and the 252-session cross scan could not be completed. */
    maCrossShortHistory:
        'derived.maCross50_200 is null in this result: the loaded daily history is too short to scan the last 252 sessions for 50/200-day crosses. If the question asks about a golden or dead cross, say the data does not reach that far; never say that no cross happened.',
    /** 1Day and `fearGreed` is null. */
    fearGreedUnavailable:
        "fearGreed is null in this result: SIGLENS could not compute this symbol's fear & greed reading from the loaded data. If the question asks about it, say it is not available; never estimate one and never substitute the market-wide index.",
    /**
     * The last bar is still filling, on any timeframe (`derived.volumeVsAvg20Completed` is present). `forming: true`
     * marks it in `bars`; `lastCompletedClose` exists on 1Day only.
     */
    partialVolume:
        "The last bar in this result is unfinished. Never read its partial volume as low or as not confirming a move: use derived.volumeVsAvg20Completed (null: unavailable). Its `d` is the colour so far: for yesterday's or the last finished bar use lastCompletedClose (1Day).",
} as const;

/**
 * What the executor adds to a `get_bars_indicators` result's `notes` when the symbol is a fund, keyed by
 * core `instrumentNoticeOf(instrument)`.
 */
export const BARS_FUND_NOTES: Readonly<Record<InstrumentNotice, string>> = {
    etf: 'This is a fund: its price follows what it holds, not a company. Say so once.',
    leveraged_etf:
        'This is a leveraged fund: its price follows what it holds and the multiple is reset daily, so long-range highs, lows and chart patterns mean little. Say so once.',
    inverse_etf:
        'This is an inverse fund: it moves against what it tracks and is reset daily, so long-range highs, lows and chart patterns mean little. Say so once.',
};

/**
 * Result-note texts the executor attaches to a `get_fundamentals` result.
 */
export const FUNDAMENTALS_RESULT_NOTES = {
    /** A next earnings date is present, earningsSession is null or absent, there is no earningsDateAlt and earningsDateConfirmed is not false. */
    earningsSessionUnknown:
        "earningsSession is null or absent in this result: this tool does not carry the before/after-market timing of this report date. If the question asks about that timing, never state it from memory and do not cite the company's usual reporting time from memory either: search the company announcement and cite it when web_search is available, otherwise say SIGLENS does not carry it and it could not be confirmed.",
    /** A figure field (epsDiluted, revenue, revenueYoYPct) inside a recentQuarters row `sec` is null. */
    secFieldMissing:
        'A figure field of a recentQuarters row `sec` is null in this result: SIGLENS has no filed value for that figure. When the answer needs that figure, say it is not in the filing data SIGLENS has (for a fiscal Q4 derived from the 10-K, sec.epsDiluted is null: the quarterly EPS is not in the filing); never take it from the row fields and never compute it.',
    /** `dividends` has the confirmed non-payer shape. */
    dividendsNonPayer:
        'dividends in this result shows a confirmed non-payer (latestExDate and latestAmount null, trailing12mAmount 0, trailingYieldPct 0): for a dividend question say the company pays no dividend and do not web_search for one.',
    /** `dividends` is null or absent. */
    dividendsUnknown:
        'dividends is null or absent in this result, so SIGLENS has no dividend information here. For a dividend question, search and cite when web_search is available, otherwise say it could not be confirmed; never answer from memory and never derive a yield.',
    /** `dividends.latestExDate` is present and both trailing fields are null. */
    dividendsTrailingUnknown:
        'dividends.latestExDate is present but trailing12mAmount and trailingYieldPct are both null in this result. For a dividend question, report only the latest payment and say the trailing-12-month yield could not be confirmed (or web_search it when available). Never derive an annual or trailing yield from a single payment.',
    /** annualReported is present, yieldOnLastClosePct is null and dpsCommon is not null. */
    krYieldOnLastCloseNull:
        'dividends.annualReported.yieldOnLastClosePct is null in this result. For a yield question, quote dartYieldPct labeled as the DART-reported yield on the record-date price, and when it is null too say the yield could not be confirmed. Never compute a yield yourself.',
    /** annualReported.dpsCommon is null. */
    krDpsUnknown:
        'dividends.annualReported.dpsCommon is null in this result: the DPS for that fiscal year could not be confirmed. For a dividend question, use the trailing fields, never a single payment.',
    /** A US stock whose indexMemberships is null or absent. */
    indexMembershipUnknown:
        'indexMemberships is null or absent in this result. For an index-membership question, search and cite when web_search is available, otherwise say SIGLENS does not carry it and it could not be confirmed; never answer from memory.',
    /** P/E is null. */
    peUntrusted:
        'The P/E in this result is null: SIGLENS returned no usable price-to-earnings figure. When the answer needs a P/E, say it is not available; never estimate it and never compute it from price and EPS yourself.',
    /** `balanceSheet` is null (no latest quarterly balance-sheet row could be read). */
    balanceSheetUnknown:
        'balanceSheet is null in this result: SIGLENS has no balance-sheet figures for this stock here. For a question about cash on hand, debt or net cash, search and cite the publisher, the date and the period end when web_search is available, otherwise say it could not be confirmed; never answer from memory and never derive it from other fields.',
} as const;

/**
 * What these intraday bars leave out, when core `detectEarlySessionEnd` finds that they stop before the regular close
 * (`null` otherwise: no note). Attached by every tool whose result is built from such bars (`get_bars_indicators`,
 * `get_intraday_window_stats`), which runs the detector on the bars it loaded. The times come from the reading.
 *
 * It says where the bars end, not why. Sessions that end elsewhere make it "most loaded sessions", and when the sessions
 * close at different times the close has no time in the text.
 */
export function earlySessionEndNote({
    timeZone,
    lastBarEndTime,
    closeTime,
    closesDiffer,
    sessions,
    finishedSessions,
}: EarlySessionEnd): string {
    const where = sessions < finishedSessions ? ' in most loaded sessions' : '';
    const close = closesDiffer ? 'the close' : `the ${closeTime} close`;
    return `The intraday bars here end at ${lastBarEndTime} (${timeZone})${where}: trading from ${lastBarEndTime} to ${close}, including any closing auction, is not in them. A volume summed from these bars is therefore smaller than the day's volume: say so when you quote one.`;
}

/**
 * Result-note texts the executor attaches to a technical `get_cached_analysis` or `run_fresh_analysis` result.
 */
export const ANALYSIS_RESULT_NOTES = {
    /** `sinceAnalysis.levelsBroken` is not empty. */
    levelsBroken:
        'The levels in sinceAnalysis.levelsBroken are already behind the current price: say they have been passed, never as something to watch for ("if it breaks").',
} as const;

/**
 * Result-note texts the executor attaches to a `get_company_filings` result.
 */
export const COMPANY_FILINGS_RESULT_NOTES = {
    /**
     * A US-listed symbol that SIGLENS identifies as a fund (ETF, ETN) and that has no row in the map of SEC filers. It
     * says what SIGLENS covers, not what the fund files. It names no tool: the public API returns it too, without the
     * fund profile tool.
     */
    fund: 'This symbol is a fund. SIGLENS carries company current reports (8-K, 6-K) for operating companies only and has none for funds, so there is nothing to list in this result. If the question asks for its filings or announcements, say in one sentence that SIGLENS does not carry filings for funds; never say the lookup failed, and never say that the fund files nothing with the SEC (funds can file reports with it too). Its holdings, fees and size are fund profile data, not filings.',
} as const;

/**
 * Result-note texts the executor attaches to a `show_chart` compare summary.
 */
export const COMPARE_CHART_NOTES = {
    /** The series do not all start on the same date (`sameStart` false). */
    differentStarts:
        'The series start on different dates (each `from`), so this is not a comparison over the same period: say so, with the dates, before comparing the returns.',
} as const;

/**
 * Result-note texts the executor attaches to a `get_guide` result.
 */
export const GUIDE_RESULT_NOTES = {
    /** Neither the guide nor the screen glossary has an entry for the query. */
    noEntry:
        'No entry for this query. Explain the general concept in plain words without a web search, and without mentioning the guide unless the user asked whether it has an article. If it is a label on a SIGLENS screen, do not say how SIGLENS computes it. Do not call get_guide again for this concept.',
} as const;

/**
 * Result-note texts the executor attaches to a `get_market_report` result.
 */
export const MARKET_REPORT_RESULT_NOTES = {
    /** `report.summary` is absent (the report was stored without a written narrative). */
    summaryMissing:
        'report.summary is absent in this result: this report was stored without its written summary. Answer only from the figures it carries, say the written summary is not available, and link report.url; never write a summary or a cause of your own.',
    /** The snapshot lists items it could not collect (`missing`). `items` are those names. */
    itemsMissing: (items: readonly string[]): string =>
        `This report could not collect: ${items.join(', ')}. If the question asks about one of them, say this report does not carry it; never fill it in from memory and never read its absence as zero or none.`,
    /** Tables left out of this result to keep it within the size limit. `items` are those names. */
    itemsOmitted: (items: readonly string[]): string =>
        `To keep this result short, these tables were left out: ${items.join(', ')}. They exist in the report; if the question asks about one, say it is not in this result and link report.url; never read the absence as none or zero.`,
    /** Lists cut to their first entries to keep the result short. `items` are `table.list` names (or `released`). */
    listsShortened: (items: readonly string[]): string =>
        `To keep this result short, these lists carry only their first entries: ${items.join(', ')}. The report has more; never present them as the complete list or count them as the total, and for the rest say it is not in this result and link report.url.`,
} as const;

/**
 * Result-note texts the executor attaches to a `get_market_issue` result for a single issue.
 */
export const MARKET_ISSUE_RESULT_NOTES = {
    /** `issue.explainer` is absent. */
    explainerAbsent:
        'issue.explainer is absent in this result: SIGLENS has no verified background write-up for this issue. If the question asks for background, answer from issue.summary only, say SIGLENS has no explainer for it, and link issue.url; never write the background from memory as if it were SIGLENS content.',
    /** `issue.reaction` is absent (empty list). */
    reactionAbsent:
        'issue.reaction is absent in this result: SIGLENS recorded no market reaction for this issue. If the question asks how the market reacted, say it was not recorded; never estimate one and never infer it from the index levels.',
} as const;
