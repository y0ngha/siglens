import { expectation } from '@/entities/market-expectations/__tests__/fixtures/displayFixtures';
import type { MarketExpectation } from '@/entities/market-expectations/model';

/**
 * 로컬 Redis(`mx:latest:v1:*`, 2026-12-10 22:54Z 수집)에 실제로 저장돼 있던 항목의 모양. 구간 이름과 경계, 호가가 얇을 때
 * 0%가 되는 칸, 구간 이름이 영어 문장으로만 있는 비트코인 사다리를 손으로 만들지 않고 저장된 그대로 옮겼다(확률은 소수 넷째
 * 자리까지만).
 */

export const US10Y_MONTH_LADDER: MarketExpectation = expectation({
    family: 'price_range',
    subject: 'us10y-month:2026-12-31',
    market: 'us',
    resolvesAt: '2026-12-31T19:00:00Z',
    quality: 'thin',
    sourceRef: 'KXUST10AM-26DEC31',
    liquidity: { volume24hUsd: 910, openInterest: 2357.21, spread: 0.49 },
    outcomes: [
        {
            key: 'lt:4.82%',
            label: null,
            bounds: { lower: null, upper: 4.82, unit: '%' },
            prob: 0.14,
        },
        {
            key: 'b:4.82%-4.86%',
            label: null,
            bounds: { lower: 4.82, upper: 4.86, unit: '%' },
            prob: 0.3,
        },
        {
            key: 'b:4.86%-4.88%',
            label: null,
            bounds: { lower: 4.86, upper: 4.88, unit: '%' },
            prob: 0,
        },
        {
            key: 'b:4.88%-4.9%',
            label: null,
            bounds: { lower: 4.88, upper: 4.9, unit: '%' },
            prob: 0,
        },
        {
            key: 'b:4.9%-4.92%',
            label: null,
            bounds: { lower: 4.9, upper: 4.92, unit: '%' },
            prob: 0,
        },
        {
            key: 'b:4.92%-4.98%',
            label: null,
            bounds: { lower: 4.92, upper: 4.98, unit: '%' },
            prob: 0.13,
        },
        {
            key: 'b:4.98%-5%',
            label: null,
            bounds: { lower: 4.98, upper: 5, unit: '%' },
            prob: 0,
        },
        {
            key: 'b:5%-5.04%',
            label: null,
            bounds: { lower: 5, upper: 5.04, unit: '%' },
            prob: 0.03,
        },
        {
            key: 'b:5.04%-5.08%',
            label: null,
            bounds: { lower: 5.04, upper: 5.08, unit: '%' },
            prob: 0.14,
        },
        {
            key: 'b:5.08%-5.1%',
            label: null,
            bounds: { lower: 5.08, upper: 5.1, unit: '%' },
            prob: 0,
        },
        {
            key: 'b:5.1%-5.12%',
            label: null,
            bounds: { lower: 5.1, upper: 5.12, unit: '%' },
            prob: 0,
        },
        {
            key: 'b:5.12%-5.14%',
            label: null,
            bounds: { lower: 5.12, upper: 5.14, unit: '%' },
            prob: 0.06,
        },
        {
            key: 'b:5.14%-5.16%',
            label: null,
            bounds: { lower: 5.14, upper: 5.16, unit: '%' },
            prob: 0,
        },
        {
            key: 'b:5.16%-5.24%',
            label: null,
            bounds: { lower: 5.16, upper: 5.24, unit: '%' },
            prob: 0,
        },
        {
            key: 'gt:5.24%',
            label: null,
            bounds: { lower: 5.24, upper: null, unit: '%' },
            prob: 0.2,
        },
    ],
});

export const BTC_YEAR_LADDER: MarketExpectation = expectation({
    family: 'price_range',
    subject: 'btc-year:2027-01-01',
    market: 'crypto',
    resolvesAt: '2027-01-01T05:00:00Z',
    quality: 'ok',
    sourceRef: 'KXBTCY-27JAN0100',
    liquidity: {
        volume24hUsd: 465940.93,
        openInterest: 17184409.289999995,
        spread: 0.005,
    },
    outcomes: [
        { key: 'T20000.00', label: '19,999.99 or below', prob: 0.0163 },
        { key: 'B22500', label: '20,000 to 24,999.99', prob: 0.0133 },
        { key: 'B27500', label: '25,000 to 29,999.99', prob: 0.0168 },
        { key: 'B32500', label: '30,000 to 34,999.99', prob: 0.0409 },
        { key: 'B37500', label: '35,000 to 39,999.99', prob: 0.0878 },
        { key: 'B42500', label: '40,000 to 44,999.99', prob: 0.1889 },
        { key: 'B47500', label: '45,000 to 49,999.99', prob: 0.2807 },
        { key: 'B52500', label: '50,000 to 54,999.99', prob: 0.1954 },
        { key: 'B57500', label: '55,000 to 59,999.99', prob: 0.0839 },
        { key: 'B62500', label: '60,000 to 64,999.99', prob: 0.035 },
        { key: 'B67500', label: '65,000 to 69,999.99', prob: 0.0128 },
        { key: 'B72500', label: '70,000 to 74,999.99', prob: 0.0064 },
        { key: 'B77500', label: '75,000 to 79,999.99', prob: 0.0035 },
        { key: 'B82500', label: '80,000 to 84,999.99', prob: 0.0039 },
        { key: 'B87500', label: '85,000 to 89,999.99', prob: 0.0025 },
        { key: 'B92500', label: '90,000 to 94,999.99', prob: 0.0015 },
        { key: 'B97500', label: '95,000 to 99,999.99', prob: 0.0039 },
        { key: 'B102500', label: '100,000 to 104,999.99', prob: 0.001 },
        { key: 'B107500', label: '105,000 to 109,999.99', prob: 0.0005 },
        { key: 'B112500', label: '110,000 to 114,999.99', prob: 0.0005 },
        { key: 'B117500', label: '115,000 to 119,999.99', prob: 0.0005 },
        { key: 'B122500', label: '120,000 to 124,999.99', prob: 0.0005 },
        { key: 'B127500', label: '125,000 to 129,999.99', prob: 0.0005 },
        { key: 'B132500', label: '130,000 to 134,999.99', prob: 0.0005 },
        { key: 'B137500', label: '135,000 to 139,999.99', prob: 0.0005 },
        { key: 'B142500', label: '140,000 to 144,999.99', prob: 0.0005 },
        { key: 'B147500', label: '145,000 to 149,999.99', prob: 0.0005 },
        { key: 'T149999.99', label: '150,000 or above', prob: 0.001 },
    ],
});

export const DVOL_BTC: MarketExpectation = expectation({
    family: 'crypto_derivs',
    subject: 'dvol:BTC',
    market: 'crypto',
    source: 'deribit',
    sourceKind: 'derivatives',
    scalar: { value: 73.11, unit: 'percent' },
    sourceRef: 'BTC-DVOL',
    primary: true,
});

export const DVOL_ETH: MarketExpectation = expectation({
    family: 'crypto_derivs',
    subject: 'dvol:ETH',
    market: 'crypto',
    source: 'deribit',
    sourceKind: 'derivatives',
    scalar: { value: 75.79, unit: 'percent' },
    sourceRef: 'ETH-DVOL',
    primary: true,
});

export const FUNDING_BTC: MarketExpectation = expectation({
    family: 'crypto_derivs',
    subject: 'funding:BTC',
    market: 'crypto',
    source: 'binance',
    sourceKind: 'derivatives',
    scalar: { value: 0.007784999999999999, unit: 'percent_per_8h' },
    sourceRef: 'BTCUSDT',
    primary: true,
});

export const FUNDING_ETH: MarketExpectation = expectation({
    family: 'crypto_derivs',
    subject: 'funding:ETH',
    market: 'crypto',
    source: 'binance',
    sourceKind: 'derivatives',
    scalar: { value: 0.0058980000000000005, unit: 'percent_per_8h' },
    sourceRef: 'ETHUSDT',
    primary: true,
});
