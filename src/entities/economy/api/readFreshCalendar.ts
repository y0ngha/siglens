import 'server-only';
import { redactDbErrorForLog } from '@/shared/db/redactDbErrorForLog';
import { DEFAULT_LOCALE } from '@/shared/i18n/locales';
import type {
    CalendarCountry,
    EconomicCalendarEventWithAnalysis,
} from '../model';
import { getCalendarFromDbUncached } from './getCalendarFromDb';
import { ingestEconomicCalendar } from './ingestEconomicCalendar';

/**
 * 시황 크론용 캘린더 읽기: FMP에서 먼저 새로 적재하고(refresh-flag 무시), 캐시 없이 DB에서 읽는다.
 *
 * 캘린더 적재는 허브 프리웜 시간대(미국 장중이 빠져 있다)와 방문자 경로에서만 돈다. 그 사이에 발표된
 * 지표의 실제치를 마감 글이 보려면 크론이 직접 적재해야 한다. 적재가 실패해도 DB에 이미 있는 값으로
 * 읽는다. 읽기 실패는 던진다 — 호출부가 빠진 데이터로 기록한다.
 *
 * FMP 호출량: 크론 한 번은 마감이나 개장 전 수집 하나만 돌아(`getCalendar`는 그 수집 안에서 한 번) 국가당
 * 한 번 적재한다. 미국·한국 크론은 서로 다른 국가 캘린더를 적재하므로 시간이 겹쳐도 같은 조각을 두 번 받지 않는다.
 * 확인: 각 크론 `route.ts`가 수집 함수 하나만 부르는지, `ingestEconomicCalendar`의 `country` 인자를 본다.
 *
 * @param anchor - 캘린더 창의 기준일(미국은 ET, 한국은 KST 날짜).
 * @param country - 캘린더 국가.
 * @param logLabel - 적재 실패 로그의 접두어.
 * @returns 기준일 창의 캘린더 이벤트.
 */
export async function readFreshCalendar(
    anchor: string,
    country: CalendarCountry,
    logLabel: string
): Promise<EconomicCalendarEventWithAnalysis[]> {
    await ingestEconomicCalendar(country, logLabel, {
        ignoreRecentFetch: true,
    }).catch((error: unknown) => {
        console.error(
            `[${logLabel}] calendar ingest failed:`,
            redactDbErrorForLog(error)
        );
    });
    return getCalendarFromDbUncached(anchor, country, DEFAULT_LOCALE);
}
