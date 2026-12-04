import { useTranslations } from 'next-intl';
import { OpenTickerSearchButton } from '@/features/watchlist/ui/OpenTickerSearchButton';
import { LINK_ACTION } from '@/shared/lib/buttonStyles';
import { LocaleLink as Link } from '@/shared/ui/LocaleLink';
import { ArrowRightIcon } from '@/shared/ui/StrokeIcons';

/**
 * 백테스트 맨 아래의 다음 행동. 결과를 다 읽은 사람이 할 일은 "내 종목도 이렇게 분석해 보기"라서 종목 검색을 여는
 * 채움 버튼 하나를 주 버튼으로 두고, 숫자를 어떻게 냈는지 더 보고 싶은 사람을 위한 분석 방법 링크를 글자 링크로
 * 낮춘다(DESIGN.md#DS-20).
 */
export function BacktestNextSteps() {
    const t = useTranslations('widgets.backtesting.nextSteps');
    return (
        <section
            aria-labelledby="backtest-next-steps-heading"
            className="border-t border-secondary-700 px-6 py-10 text-center"
        >
            <h2
                id="backtest-next-steps-heading"
                className="text-lg font-semibold text-secondary-100"
            >
                {t('heading')}
            </h2>
            <div className="mt-4 flex flex-col items-center gap-2">
                <OpenTickerSearchButton>{t('search')}</OpenTickerSearchButton>
                <Link
                    href="/methodology"
                    prefetch={false}
                    className={LINK_ACTION}
                >
                    {t('methodology')}
                    <ArrowRightIcon className="size-4" />
                </Link>
            </div>
        </section>
    );
}
