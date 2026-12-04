// 티커 모양은 그것을 실제로 검사하는 server-only 모듈의 것을 그대로 쓴다(사본을 두지 않는다).
vi.mock('server-only', () => ({}));

import { describe, expect, it, vi } from 'vitest';
import { WIKIDATA_TICKER_PATTERN } from '@/shared/api/wikidata/stockXAccounts';
import { X_HANDLE_PATTERN } from '@/shared/api/x/xHandle';
import { KR_EXCHANGE_SUFFIX_RE, KR_SYMBOL_RE } from '@/shared/config/ticker';
import { CURATED_X_ACCOUNTS } from '../curatedXAccounts';
import {
    CURATED_X_CEO_EVIDENCE,
    CURATED_X_CEO_SUPPRESSED,
    CURATED_X_COMPANY_EVIDENCE,
} from '../curatedXAccountsEvidence';

const WIKIDATA_ITEM_URL = /^https:\/\/www\.wikidata\.org\/wiki\/Q\d+$/;

describe('CURATED_X_ACCOUNTS', () => {
    const symbols = Object.keys(CURATED_X_ACCOUNTS);

    it('회사 계정마다 근거가 있고 핸들이 근거 표와 같다', () => {
        const companies = Object.fromEntries(
            Object.entries(CURATED_X_ACCOUNTS).flatMap(([symbol, entry]) =>
                entry.company === undefined ? [] : [[symbol, entry.company]]
            )
        );
        expect(companies).toEqual(
            Object.fromEntries(
                Object.entries(CURATED_X_COMPANY_EVIDENCE).map(
                    ([symbol, evidence]) => [symbol, evidence.handle]
                )
            )
        );
    });

    it('CEO 칸은 근거가 있는 계정이거나, 이유가 적힌 "싣지 않음"이다', () => {
        const handles = Object.fromEntries(
            Object.entries(CURATED_X_ACCOUNTS).flatMap(([symbol, entry]) =>
                entry.ceo === undefined || entry.ceo === null
                    ? []
                    : [[symbol, entry.ceo.handle]]
            )
        );
        expect(handles).toEqual(
            Object.fromEntries(
                Object.entries(CURATED_X_CEO_EVIDENCE).map(
                    ([symbol, evidence]) => [symbol, evidence.handle]
                )
            )
        );
        const suppressed = Object.entries(CURATED_X_ACCOUNTS).flatMap(
            ([symbol, entry]) => (entry.ceo === null ? [symbol] : [])
        );
        expect(suppressed.toSorted()).toEqual(
            Object.keys(CURATED_X_CEO_SUPPRESSED).toSorted()
        );
    });

    it('근거 URL은 웹 주소이고, 위키데이터 근거는 항목 주소다', () => {
        const all = [
            ...Object.entries(CURATED_X_COMPANY_EVIDENCE),
            ...Object.entries(CURATED_X_CEO_EVIDENCE),
        ];
        for (const [symbol, evidence] of all) {
            expect(URL.canParse(evidence.url), symbol).toBe(true);
            expect(evidence.url, symbol).toMatch(/^https?:\/\//);
            if (evidence.kind === 'wikidata')
                expect(evidence.url, symbol).toMatch(WIKIDATA_ITEM_URL);
            else expect(evidence.url, symbol).not.toContain('wikidata.org');
        }
        for (const url of Object.values(CURATED_X_CEO_SUPPRESSED))
            expect(url).toMatch(WIKIDATA_ITEM_URL);
    });

    it('핸들은 X 핸들 모양이고(@ 없음), 모든 항목이 역할을 하나 이상 정한다', () => {
        for (const [symbol, entry] of Object.entries(CURATED_X_ACCOUNTS)) {
            expect(
                entry.company !== undefined || entry.ceo !== undefined,
                symbol
            ).toBe(true);
            if (entry.company !== undefined)
                expect(entry.company, symbol).toMatch(X_HANDLE_PATTERN);
            if (entry.ceo !== undefined && entry.ceo !== null) {
                expect(entry.ceo.handle, symbol).toMatch(X_HANDLE_PATTERN);
                expect(entry.ceo.name.trim(), symbol).not.toBe('');
            }
        }
    });

    it('키는 앱 정식 심볼이다: 한국 종목(.KS·.KQ)은 보통주(끝자리 0), 그 밖은 위키데이터 조회가 받는 티커 모양', () => {
        expect(symbols.length).toBeGreaterThan(0);
        for (const symbol of symbols) {
            // 대문자, 앞뒤 공백 없음 — `xAccountSymbol`이 만드는 키와 같은 모양이어야 찾아진다.
            expect(symbol, symbol).toBe(symbol.trim().toUpperCase());
            if (KR_SYMBOL_RE.test(symbol))
                expect(
                    symbol.replace(KR_EXCHANGE_SUFFIX_RE, '').slice(-1),
                    symbol
                ).toBe('0');
            // 한국 종목 모양이 아니면 미국 티커다 — 접미사가 틀린 한국 코드(`005930.KX`)는 여기서 걸린다.
            else expect(symbol, symbol).toMatch(WIKIDATA_TICKER_PATTERN);
        }
    });

    it('한국 종목은 발행사(단축코드)마다 한 항목이다 — 거래소 접미사만 다른 중복이 없다', () => {
        const codes = symbols
            .filter(symbol => KR_SYMBOL_RE.test(symbol))
            .map(symbol => symbol.replace(KR_EXCHANGE_SUFFIX_RE, ''));
        expect(codes.length).toBeGreaterThan(0);
        expect(new Set(codes).size).toBe(codes.length);
    });

    it('정렬: 미국 종목(심볼 순) 다음에 한국 종목(코드 순), 근거 목록도 같은 순서다', () => {
        const expected = [
            ...symbols.filter(symbol => !KR_SYMBOL_RE.test(symbol)).toSorted(),
            ...symbols.filter(symbol => KR_SYMBOL_RE.test(symbol)).toSorted(),
        ];
        expect(symbols).toEqual(expected);
        expect(Object.keys(CURATED_X_COMPANY_EVIDENCE)).toEqual(expected);
    });

    it('한 핸들은 한 종목에만 쓴다(대소문자 무시) — 같은 회사의 다른 주식 종류는 xAccountSymbol이 모은다', () => {
        const handles = Object.values(CURATED_X_ACCOUNTS).flatMap(entry => [
            ...(entry.company === undefined
                ? []
                : [entry.company.toLowerCase()]),
            ...(entry.ceo === undefined || entry.ceo === null
                ? []
                : [entry.ceo.handle.toLowerCase()]),
        ]);
        expect(new Set(handles).size).toBe(handles.length);
    });
});
