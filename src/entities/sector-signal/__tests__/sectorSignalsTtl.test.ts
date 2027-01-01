import {
    KR_DASHBOARD_SCOPE,
    US_DASHBOARD_SCOPE,
} from '@/shared/config/dashboardScope';
import { sectorSignalsTtlSeconds } from '../api/sectorSignalsCache';

const HOUR = 3600;
const at = (kst: string) => new Date(`2026-12-15T${kst}+09:00`);

describe('sectorSignalsTtlSeconds — 한국 마감 뒤', () => {
    // 기다리는 구간은 15:55 KST에 끝난다. 거기에 시세 캐시(5분)와 core 스캔 캐시, 층마다 여유 1분이 더해진다.
    it.each([
        ['1Day', '15:55:01', 300],
        ['1Day', '17:01:59', 300],
        ['1Day', '17:02:00', 15 * HOUR + 58 * 60],
        ['1Hour', '15:55:01', 300],
        ['1Hour', '16:16:59', 300],
        ['1Hour', '16:17:00', 16 * HOUR + 43 * 60],
        ['15Min', '15:55:01', 300],
        ['15Min', '16:06:59', 300],
        ['15Min', '16:07:00', 16 * HOUR + 53 * 60],
    ] as const)('%s 스캔은 %s KST에 %i초다', (timeframe, kst, expected) => {
        expect(
            sectorSignalsTtlSeconds(KR_DASHBOARD_SCOPE, timeframe, at(kst))
        ).toBe(expected);
    });

    it('미국은 같은 시각에 개장까지 그대로다', () => {
        expect(
            sectorSignalsTtlSeconds(US_DASHBOARD_SCOPE, '1Day', at('15:55:00'))
        ).toBe(7 * HOUR + 35 * 60);
    });
});
