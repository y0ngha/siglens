import type { ShareableStatus } from '../model/ShareableAnalysisContext';

/**
 * Maps a raw hook status string (from any analysis hook) to a canonical
 * `ShareableStatus` understood by the share system.
 *
 * Options empty market: `useOptionsAnalysis` does NOT emit a distinct
 * empty-market status token. When options data is unavailable for a
 * symbol, the widget renders a separate `OptionsEmptyState` component and the
 * hook never mounts — so no mapping is needed here. The `no_trades` token
 * (mapped to 'unavailable' below) covers other analysis hooks that explicitly
 * surface a no-data condition via status.
 */
export function mapAnalysisStatus(status: string): ShareableStatus {
    switch (status) {
        case 'done':
            return 'success';

        case 'loading':
        // 종합 탭의 마운트 엿보기. 답이 오기 전에 공유가 생성을 시작하지 않게 진행 중으로 본다.
        case 'checking':
        case 'submitting':
        case 'polling':
        case 'pending_dependencies':
            return 'pending';

        case 'cache_miss':
        case 'no_trades':
        case 'not_for_funds':
            return 'unavailable';

        case 'error':
            return 'error';

        default:
            return 'idle';
    }
}
