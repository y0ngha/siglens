import { getTranslations } from 'next-intl/server';
import type { ExpectationsDisplay } from '@/entities/market-expectations/lib/displayModel';
import { DEFAULT_LOCALE } from '@/shared/i18n/locales';
import { zonedDate } from '@/shared/lib/marketSessionDate';

const KST_TIME_ZONE = 'Asia/Seoul';

/** `YYYY-MM-DD`에서 월·일을 숫자 문자열로 꺼낸다(ICU가 `2,026`처럼 자릿점을 찍지 않게 문자열). */
function monthDay(date: string): { month: string; day: string } {
    const [, month = '', day = ''] = date.split('-');
    return { month: String(Number(month)), day: String(Number(day)) };
}

export interface ExpectationsSeo {
    readonly title: string;
    readonly description: string;
}

/**
 * 제목과 메타 설명. 제목은 값이 있으면 가장 가까운 FOMC의 가장 높은 결과를 담는다(`시장 기대: 1월 FOMC 금리 인상
 * 확률 75% (12월 10일 기준)`). 값은 5%p 단위이고 기준일은 KST 날짜다. 그 사실을 못 정하면(선물과 예측시장 모두 얇거나
 * 없음) 사실 없는 제목을, 값이 없으면 이름만 쓴다.
 *
 * 번역 키는 이 파일에서 리터럴로 부른다(`I18N.md#I18-18`). 메타데이터와 JSON-LD가 같은 문장을 쓰도록 한 함수다.
 */
export async function buildExpectationsSeo(
    display: ExpectationsDisplay | null
): Promise<ExpectationsSeo> {
    const t = await getTranslations({
        locale: DEFAULT_LOCALE,
        namespace: 'app.market.expectations',
    });
    const description = t('description');
    if (display === null || display.asOf === null) {
        return { title: t('titleEmpty'), description };
    }
    const asOf = monthDay(zonedDate(new Date(display.asOf), KST_TIME_ZONE));
    const fact = display.titleFact;
    if (fact === null) {
        return {
            title: t('titleNoFact', {
                asOfMonth: asOf.month,
                asOfDay: asOf.day,
            }),
            description,
        };
    }
    const args = {
        month: monthDay(fact.meeting).month,
        pct: fact.pct,
        asOfMonth: asOf.month,
        asOfDay: asOf.day,
    };
    switch (fact.direction) {
        case 'hike':
            return { title: t('titleHike', args), description };
        case 'hold':
            return { title: t('titleHold', args), description };
        case 'cut':
            return { title: t('titleCut', args), description };
    }
}
