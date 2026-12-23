import { getTranslations } from 'next-intl/server';
import { redirect } from 'next/navigation';
import { getRegisteredProvidersAction } from '@/entities/api-key/actions/getRegisteredProvidersAction';
import { getCurrentUser } from '@/entities/auth/server/getCurrentUser';
import { getApiDefaultModelAction } from '@/entities/siglens-api-key/actions/getApiDefaultModelAction';
import { listSiglensApiKeysAction } from '@/entities/siglens-api-key/actions/listSiglensApiKeysAction';
import { ACCOUNT_API_KEYS_SECTION_ID } from '@/features/api-key-management/lib/apiKeysSection';
import { ApiKeySection } from '@/features/api-key-management/ui/ApiKeySection';
import { LogoutButton } from '@/features/auth-logout/ui/LogoutButton';
import {
    buildApiModelOptionGroups,
    listApiKeyProviderLabels,
} from '@/features/siglens-api-key-management/lib/buildApiModelOptions';
import { DefaultModelForm } from '@/features/siglens-api-key-management/ui/DefaultModelForm';
import { SiglensApiKeySection } from '@/features/siglens-api-key-management/ui/SiglensApiKeySection';
import {
    canUsePublicApi,
    isPublicApiReachable,
} from '@/shared/api/publicApiAccess';
import { isPublicApiEnabled } from '@/shared/api/publicApiEnabled';
import {
    API_KEY_MAX_ACTIVE_PER_USER,
    DEVELOPERS_PATH,
    PUBLIC_API_BASE_PATH,
} from '@/shared/config/publicApi';
import type { Locale } from '@/shared/i18n/locales';
import type { AuthUserRecord } from '@/shared/lib/auth/types';
import { cn } from '@/shared/lib/cn';
import { SITE_URL } from '@/shared/lib/seo';
import { SURFACE_CARD, SURFACE_NESTED } from '@/shared/lib/surfaceStyles';
import { LocaleLink as Link } from '@/shared/ui/LocaleLink';
import { ArrowRightIcon } from '@/shared/ui/StrokeIcons';
import { localePathToLogin } from '../../_personal/localePathToLogin';
import { defaultModelLabel } from '../_lib/defaultModelLabel';
import { ACCOUNT_PATH } from '../_lib/paths';

interface ProfileSectionProps {
    readonly user: AuthUserRecord;
}

async function ProfileSection({ user }: ProfileSectionProps) {
    const t = await getTranslations('app.account');
    // 회원 등급 이름. 사용자 메뉴(`useTierLabel`)와 같은 말이다. 키마다 `t()`를 그대로 불러야 추출기가 쓰이는 키로 본다(동적 키는 미사용으로 지워진다).
    const tierLabel: Record<AuthUserRecord['tier'], string> = {
        free: t('page.tierFree'),
        member: t('page.tierMember'),
        pro: t('page.tierPro'),
    };
    return (
        <section
            aria-label={t('page.14fab1')}
            className={cn(SURFACE_CARD, 'space-y-4 p-6')}
        >
            <h2 className="text-lg font-semibold text-secondary-100">
                {t('page.14fab1')}
            </h2>
            <dl className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-[120px_1fr]">
                <dt className="text-secondary-400">{t('page.3c3776')}</dt>
                <dd className="break-all text-secondary-100">{user.email}</dd>
                <dt className="text-secondary-400">{t('page.7be993')}</dt>
                <dd className="text-secondary-100">
                    {user.name ?? (
                        <span className="text-secondary-500">
                            {t('page.c6c674')}
                        </span>
                    )}
                </dd>
                <dt className="text-secondary-400">{t('page.f5162c')}</dt>
                <dd className="text-secondary-100">{tierLabel[user.tier]}</dd>
            </dl>
        </section>
    );
}

/**
 * 계정 화면에 온 사람이 다음으로 자주 찾는 두 곳. 아바타 메뉴에도 같은 길이 있지만, 이 화면에서 알림이나 내 종목을 찾는
 * 사람은 이미 메뉴를 닫고 여기까지 온 뒤다. API 키 구역보다 먼저 둔다.
 */
async function AccountLinksSection() {
    const t = await getTranslations('app.account');
    const links = [
        {
            href: '/watchlist',
            label: t('page.linkMyStocks'),
            body: t('page.linkMyStocksBody'),
        },
        {
            href: '/email-report',
            label: t('page.linkMail'),
            body: t('page.linkMailBody'),
        },
    ];
    return (
        <nav
            aria-label={t('page.linksLabel')}
            className={cn(SURFACE_CARD, 'px-6 py-2')}
        >
            <ul className="divide-y divide-secondary-700/60">
                {links.map(link => (
                    <li key={link.href}>
                        <Link
                            href={link.href}
                            className="flex min-h-16 items-center justify-between gap-3 rounded py-3 focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:outline-none"
                        >
                            <span className="min-w-0">
                                <span className="block text-sm font-semibold text-secondary-100">
                                    {link.label}
                                </span>{' '}
                                <span className="mt-0.5 block text-sm text-secondary-400">
                                    {link.body}
                                </span>
                            </span>
                            <ArrowRightIcon className="size-4 shrink-0 text-primary-300" />
                        </Link>
                    </li>
                ))}
            </ul>
        </nav>
    );
}

async function DangerZoneSection() {
    const t = await getTranslations('app.account');
    return (
        <section
            aria-label={t('page.1987ac')}
            className="space-y-4 rounded-lg border border-ui-danger/30 bg-ui-danger/5 p-6"
        >
            <div
                className={cn(
                    SURFACE_NESTED,
                    'flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between'
                )}
            >
                <div>
                    <h3 className="text-sm font-semibold text-secondary-100">
                        {t('page.3a0c2b')}
                    </h3>
                    <p className="mt-1 text-sm text-secondary-400">
                        {t('page.54ac38')}
                    </p>
                </div>
                <Link
                    href="/account/delete"
                    className="inline-flex h-11 shrink-0 items-center justify-center rounded-lg border border-ui-danger px-5 text-sm font-semibold text-ui-danger-text transition-colors hover:bg-ui-danger/10 focus-visible:ring-2 focus-visible:ring-ui-danger focus-visible:outline-none"
                >
                    {t('page.fa7c86')}
                </Link>
            </div>
        </section>
    );
}

/** 요청 로케일 — 세션이 없을 때 같은 로케일의 로그인으로 보내는 데 쓴다. */
export interface AccountContentProps {
    readonly locale: Locale;
}

/**
 * `/account` 회원 본문 — 프로필·내 종목과 메일 링크·AI 모델 API 키·시그렌즈 API·로그아웃·탈퇴 영역.
 * 쿠키로 세션을 읽으므로 페이지의 Suspense 안에서 그려 머리말이 먼저 스트리밍되게 한다.
 * 세션과 키 데이터는 한 번에 병렬로 읽는다 — 키 액션들은 비회원이면 DB를 읽지 않고 빈 값을
 * 돌려주므로 세션 확인을 기다렸다 시작할 이유가 없다. "시그렌즈 API" 섹션은 공개 API를 쓸 수 있는 회원에게만
 * 그린다(`canUsePublicApi`). 쓸 수 있는 회원이 아무도 없으면 그 데이터도 읽지 않는다.
 */
export async function AccountContent({ locale }: AccountContentProps) {
    const t = await getTranslations('app.account');
    const publicApiReachable = isPublicApiReachable();
    const [user, rawProviders, siglensApiKeys, apiDefaultModel] =
        await Promise.all([
            getCurrentUser(),
            getRegisteredProvidersAction(),
            publicApiReachable ? listSiglensApiKeysAction() : null,
            publicApiReachable ? getApiDefaultModelAction() : null,
        ]);
    if (!user) redirect(localePathToLogin(locale, ACCOUNT_PATH));
    const registeredProviders = rawProviders.map(({ provider }) => provider);
    const apiModelGroups = buildApiModelOptionGroups(registeredProviders);
    return (
        <>
            <ProfileSection user={user} />

            <AccountLinksSection />

            <section
                id={ACCOUNT_API_KEYS_SECTION_ID}
                aria-label={t('page.64f90b')}
                // 시그렌즈 API 키 발급 안내 모달의 "키 등록하러 가기"가 포커스를 옮기는 대상이다.
                // `scroll-mt-24`: 그 이동(`scrollIntoView`)과 `#byok-keys` 링크가 섹션 머리를 sticky
                // 헤더 아래로 숨기지 않게 한다.
                tabIndex={-1}
                className={cn(
                    SURFACE_CARD,
                    'scroll-mt-24 space-y-4 p-6 focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:outline-none'
                )}
            >
                <ApiKeySection registeredProviders={registeredProviders} />
            </section>

            {canUsePublicApi(user.id) && (
                <section
                    aria-label={t('page.siglensApi')}
                    className={cn(SURFACE_CARD, 'space-y-4 p-6')}
                >
                    <SiglensApiKeySection
                        keys={siglensApiKeys}
                        maxKeys={API_KEY_MAX_ACTIVE_PER_USER}
                        emailVerified={user.emailVerified}
                        hasByokKey={apiModelGroups.length > 0}
                        byokSectionId={ACCOUNT_API_KEYS_SECTION_ID}
                        apiBaseUrl={`${SITE_URL}${PUBLIC_API_BASE_PATH}`}
                        skillHref={`${PUBLIC_API_BASE_PATH}/skill`}
                        // 지정 회원 전용 상태에서는 `/developers`가 404다.
                        docsHref={isPublicApiEnabled() ? DEVELOPERS_PATH : null}
                        defaultModelSlot={
                            <DefaultModelForm
                                defaultModel={apiDefaultModel}
                                groups={apiModelGroups}
                                defaultModelLabel={defaultModelLabel(
                                    apiDefaultModel
                                )}
                                byokHref={`#${ACCOUNT_API_KEYS_SECTION_ID}`}
                                keyProviderLabels={listApiKeyProviderLabels()}
                            />
                        }
                    />
                </section>
            )}

            {/* 계정 화면을 연 사람이 찾는 마지막 일. 되돌릴 수 있는 일이라 테두리 버튼으로 두고, 되돌릴 수 없는
                탈퇴는 그 아래 위험 영역에 따로 둔다. */}
            <div className="flex justify-end">
                <LogoutButton variant="outline" />
            </div>

            <DangerZoneSection />
        </>
    );
}
