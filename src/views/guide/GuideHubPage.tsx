import { getTranslations } from 'next-intl/server';
import type { GuideEntrySummary } from '@/entities/guide/types';
import { AI_SITE_URL } from '@/shared/config/aiHost';
import { BENCHMARK_PATH, BENCHMARK_PUBLISHED } from '@/shared/config/benchmark';
import { localePath, type Locale } from '@/shared/i18n/locales';
import { LINK_ACTION } from '@/shared/lib/buttonStyles';
import {
    ABOUT_PATH,
    aboutTitle,
    METHODOLOGY_PATH,
    methodologyTitle,
} from '@/shared/lib/legal';
import { BACKTESTING_PATH } from '@/shared/lib/seo';
import { HEADING_SECTION } from '@/shared/lib/typographyStyles';
import { Breadcrumb } from '@/shared/ui/Breadcrumb';
import { LocaleLink as Link } from '@/shared/ui/LocaleLink';
import { toGuideSummary } from './lib/guideBrowse';
import { loadGuideCategoryCopy } from './lib/guideCopy';
import { GuideBrowser } from './ui/GuideBrowser';
import { GuidePageHeader } from './ui/GuidePageHeader';

interface GuideHubPageProps {
    readonly locale: Locale;
    readonly entries: readonly GuideEntrySummary[];
}

/**
 * `/guide` — 가이드 허브(차트 용어와 시장 용어 해설). 소개 + 검색·분류 필터 + 분류별 카드 목록, 끝에 "분석 방법과 기록" 묶음.
 *
 * 카드 목록 전체를 서버가 그린다(크롤 가능). 클라이언트에는 본문·FAQ를 뺀 요약만 넘긴다.
 *
 * 끝 묶음은 용어를 읽은 사람이 "이 분석을 믿을 수 있나"를 확인하러 가는 곳(분석 방법, 백테스트, 벤치마크, 소개)이다. 이동이라
 * `LINK_ACTION` 목록이다. 벤치마크는 정본이 AI 호스트라 절대 주소의 일반 앵커이고, 공개 전(`BENCHMARK_PUBLISHED` 꺼짐)에는 404라 뺀다(푸터와 같다).
 */
export async function GuideHubPage({ locale, entries }: GuideHubPageProps) {
    const [t, tSeo, copy] = await Promise.all([
        getTranslations({ locale, namespace: 'views.guide' }),
        getTranslations({ locale, namespace: 'shared.seo' }),
        loadGuideCategoryCopy(locale),
    ]);
    const trustLinks = [
        { href: METHODOLOGY_PATH, label: methodologyTitle(tSeo) },
        { href: BACKTESTING_PATH, label: t('trustBacktesting') },
        ...(BENCHMARK_PUBLISHED
            ? [
                  {
                      href: `${AI_SITE_URL}${localePath(locale, BENCHMARK_PATH)}`,
                      label: t('trustBenchmark'),
                      external: true,
                  },
              ]
            : []),
        { href: ABOUT_PATH, label: aboutTitle(tSeo) },
    ];

    return (
        <main className="page-container flex flex-1 flex-col py-8 sm:py-12">
            <Breadcrumb trail={[{ label: t('hubTitle') }]} />

            <GuidePageHeader title={t('hubTitle')} intro={t('hubIntro')} />

            <GuideBrowser
                entries={entries.map(toGuideSummary)}
                categoryLabels={copy.label}
            />

            <nav aria-labelledby="guide-trust-heading" className="mt-12">
                <h2 id="guide-trust-heading" className={HEADING_SECTION}>
                    {t('trustHeading')}
                </h2>
                <ul className="mt-2 flex flex-col items-start">
                    {trustLinks.map(link => (
                        <li key={link.href}>
                            {'external' in link ? (
                                <a href={link.href} className={LINK_ACTION}>
                                    {link.label}{' '}
                                    <span aria-hidden="true">→</span>
                                </a>
                            ) : (
                                <Link
                                    href={link.href}
                                    prefetch={false}
                                    className={LINK_ACTION}
                                >
                                    {link.label}{' '}
                                    <span aria-hidden="true">→</span>
                                </Link>
                            )}
                        </li>
                    ))}
                </ul>
            </nav>
        </main>
    );
}
