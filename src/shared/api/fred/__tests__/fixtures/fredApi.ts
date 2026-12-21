/**
 * FRED `series/observations`(file_type=json) 응답을 공식 문서 예시의 필드대로 손으로 만든 것이다(실응답 본문이 아니다).
 * 12-16~12-18 값은 2026-12-20에 받은 T10YIE CSV와 같고, 12-15는 지어낸 값이다. 결측은 문서대로 `"."`다.
 */
export const T10YIE_API_JSON = {
    realtime_start: '2026-12-21',
    realtime_end: '2026-12-21',
    observation_start: '2026-12-15',
    observation_end: '9999-12-31',
    units: 'lin',
    output_type: 1,
    file_type: 'json',
    order_by: 'observation_date',
    sort_order: 'asc',
    count: 5,
    offset: 0,
    limit: 100000,
    observations: [
        {
            realtime_start: '2026-12-21',
            realtime_end: '2026-12-21',
            date: '2026-12-15',
            value: '2.08',
        },
        {
            realtime_start: '2026-12-21',
            realtime_end: '2026-12-21',
            date: '2026-12-16',
            value: '2.09',
        },
        {
            realtime_start: '2026-12-21',
            realtime_end: '2026-12-21',
            date: '2026-12-17',
            value: '2.13',
        },
        {
            realtime_start: '2026-12-21',
            realtime_end: '2026-12-21',
            date: '2026-12-18',
            value: '2.14',
        },
        {
            realtime_start: '2026-12-21',
            realtime_end: '2026-12-21',
            date: '2026-12-19',
            value: '.',
        },
    ],
} as const;
