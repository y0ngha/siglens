/**
 * 로컬 실검증용 시계 고정(`MARKET_REPORT_FAKE_NOW`, ISO). **운영에서는 무시한다** — 환경 값 하나로 운영 크론의
 * 세션 판정이 바뀌면 안 된다. 파싱할 수 없는 값도 무시한다.
 *
 * `NODE_ENV`로 가르므로 로컬 `yarn build && yarn start`(standalone 포함)에서도 무시된다. 고정 시계는 `next dev`와
 * 테스트에서만 쓸 수 있다.
 */
export function resolveReportNow(real: Date): Date {
    if (process.env.NODE_ENV === 'production') return real;
    const raw = process.env.MARKET_REPORT_FAKE_NOW;
    if (raw === undefined || raw === '') return real;
    const fake = new Date(raw);
    return Number.isNaN(fake.getTime()) ? real : fake;
}
