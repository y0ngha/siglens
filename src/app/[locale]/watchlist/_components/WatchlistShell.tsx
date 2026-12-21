import { getTranslations } from 'next-intl/server';
import { WatchlistPageContent } from '@/views/watchlist/WatchlistPageContent';
import { MyStocksHeader } from '@/widgets/my-stocks/MyStocksHeader';

/**
 * `/watchlist` 본문 셸(내 종목 머리의 관심 탭 + 클라이언트 목록). 쿠키·DB를 읽지 않는 정적
 * 셸이고 목록의 출처(계정 DB 또는 기기 localStorage)는 `useWatchlist`가 숨긴다. 보유 탭(`/portfolio`)으로는
 * 머리의 탭이 간다.
 */
export async function WatchlistShell() {
    const t = await getTranslations('app.watchlist');
    return (
        <main className="min-h-[calc(100dvh-var(--header-h))] bg-secondary-950 px-4 py-12">
            <div className="mx-auto w-full max-w-5xl space-y-6">
                <MyStocksHeader
                    current="watchlist"
                    subtitle={t('page.subtitle')}
                />
                <WatchlistPageContent />
            </div>
        </main>
    );
}
