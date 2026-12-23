/**
 * `AccountContent` — 회원 가드(로그인 이동)와, 공개 API 출시 플래그에 따라 "시그렌즈 API" 섹션과
 * 그 데이터 액션이 켜지고 꺼지는지. 비동기 서버 컴포넌트라 `react-dom/server` 스트림으로 최종
 * HTML을 읽는다.
 */
const { listKeys, getDefaultModel } = vi.hoisted(() => ({
    listKeys: vi.fn(),
    getDefaultModel: vi.fn(),
}));
vi.mock('@/features/api-key-management/ui/ApiKeySection', () => ({
    ApiKeySection: () => <div data-testid="byok-section">BYOK</div>,
}));
vi.mock(
    '@/features/siglens-api-key-management/ui/SiglensApiKeySection',
    () => ({
        SiglensApiKeySection: ({ docsHref }: { docsHref: string | null }) => (
            <div data-testid="siglens-api" data-docs={docsHref ?? 'none'}>
                API
            </div>
        ),
    })
);
vi.mock('@/features/siglens-api-key-management/ui/DefaultModelForm', () => ({
    DefaultModelForm: () => null,
}));
vi.mock('@/features/auth-logout/ui/LogoutButton', () => ({
    LogoutButton: ({ variant }: { variant?: string }) => (
        <button type="button" data-variant={variant}>
            로그아웃
        </button>
    ),
}));
vi.mock('@/entities/siglens-api-key/actions/listSiglensApiKeysAction', () => ({
    listSiglensApiKeysAction: listKeys,
}));
vi.mock('@/entities/siglens-api-key/actions/getApiDefaultModelAction', () => ({
    getApiDefaultModelAction: getDefaultModel,
}));
vi.mock('@/entities/auth/server/getCurrentUser', () => ({
    getCurrentUser: vi.fn(),
}));
vi.mock('@/entities/api-key/actions/getRegisteredProvidersAction', () => ({
    getRegisteredProvidersAction: vi.fn(async () => []),
}));
vi.mock('@/shared/ui/LocaleLink', () => ({
    LocaleLink: ({ href, children }: { href: string; children: ReactNode }) => (
        <a href={href}>{children}</a>
    ),
}));
vi.mock('next/navigation', () => ({
    redirect: vi.fn(() => {
        throw new Error('NEXT_REDIRECT');
    }),
}));

import { redirect } from 'next/navigation';
import type { ReactNode } from 'react';
import { renderToReadableStream } from 'react-dom/server';
import { getCurrentUser } from '@/entities/auth/server/getCurrentUser';
import { AccountContent } from '../AccountContent';

const OWNER_ID = '11111111-1111-4111-8111-111111111111';
const MEMBER = {
    id: 'u1',
    email: 'a@b.c',
    name: null,
    tier: 'free',
    emailVerified: true,
} as never;

async function renderHtml(): Promise<string> {
    const stream = await renderToReadableStream(
        await AccountContent({ locale: 'ko' })
    );
    await stream.allReady;
    return new Response(stream).text();
}

describe('AccountContent', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        listKeys.mockResolvedValue([]);
        getDefaultModel.mockResolvedValue(null);
    });

    it('세션이 유효하지 않으면 돌아올 경로를 달아 로케일 로그인으로 보낸다', async () => {
        vi.mocked(getCurrentUser).mockResolvedValue(null);

        await expect(AccountContent({ locale: 'en' })).rejects.toThrow(
            'NEXT_REDIRECT'
        );
        expect(redirect).toHaveBeenCalledWith('/en/login?next=%2Fen%2Faccount');
    });

    it('회원이면 프로필 이메일과 BYOK 섹션을 그린다', async () => {
        vi.mocked(getCurrentUser).mockResolvedValue(MEMBER);

        const html = await renderHtml();

        expect(html).toContain('a@b.c');
        expect(html).toContain('data-testid="byok-section"');
    });

    it('회원 등급을 영문 토큰이 아니라 로케일 문구로 적는다', async () => {
        vi.mocked(getCurrentUser).mockResolvedValue({
            ...(MEMBER as object),
            tier: 'member',
        } as never);

        const html = await renderHtml();

        expect(html).toContain('<dd class="text-secondary-100">회원</dd>');
        expect(html).not.toContain('Member');
    });

    it('프로필 다음에 내 종목과 메일 설정으로 가는 길을 두고, API 키는 그 뒤에 온다', async () => {
        vi.mocked(getCurrentUser).mockResolvedValue(MEMBER);

        const html = await renderHtml();

        const myStocks = html.indexOf('href="/watchlist"');
        const mail = html.indexOf('href="/email-report"');
        const byok = html.indexOf('data-testid="byok-section"');
        expect(html.indexOf('a@b.c')).toBeLessThan(myStocks);
        expect(myStocks).toBeGreaterThan(-1);
        expect(myStocks).toBeLessThan(mail);
        expect(mail).toBeLessThan(byok);
    });

    it('탈퇴 영역 앞에 테두리 로그아웃 버튼을 둔다', async () => {
        vi.mocked(getCurrentUser).mockResolvedValue(MEMBER);

        const html = await renderHtml();

        const logout = html.indexOf('data-variant="outline"');
        expect(logout).toBeGreaterThan(-1);
        expect(logout).toBeLessThan(html.indexOf('aria-label="위험 영역"'));
    });

    it('출시 플래그가 꺼져 있으면 시그렌즈 API 섹션을 그리지 않는다', async () => {
        vi.stubEnv('PUBLIC_API_ENABLED', '');
        vi.mocked(getCurrentUser).mockResolvedValue(MEMBER);

        const html = await renderHtml();

        expect(html).not.toContain('data-testid="siglens-api"');
        expect(html).not.toContain('aria-label="시그렌즈 API"');
    });

    it('출시 플래그가 꺼져 있으면 키·기본 모델 액션을 부르지 않는다', async () => {
        vi.stubEnv('PUBLIC_API_ENABLED', '');
        vi.mocked(getCurrentUser).mockResolvedValue(MEMBER);

        await renderHtml();

        expect(listKeys).not.toHaveBeenCalled();
        expect(getDefaultModel).not.toHaveBeenCalled();
    });

    it('지정 회원 전용 상태에서 지정된 회원에게는 문서 링크 없이 섹션을 그린다', async () => {
        vi.stubEnv('PUBLIC_API_ENABLED', '');
        vi.stubEnv('PUBLIC_API_OWNER_USER_IDS', OWNER_ID);
        vi.mocked(getCurrentUser).mockResolvedValue({
            ...(MEMBER as object),
            id: OWNER_ID,
        } as never);

        const html = await renderHtml();

        expect(html).toContain('data-testid="siglens-api" data-docs="none"');
    });

    it('지정 회원 전용 상태에서 키·기본 모델 액션을 한 번씩 부른다', async () => {
        vi.stubEnv('PUBLIC_API_ENABLED', '');
        vi.stubEnv('PUBLIC_API_OWNER_USER_IDS', OWNER_ID);
        vi.mocked(getCurrentUser).mockResolvedValue({
            ...(MEMBER as object),
            id: OWNER_ID,
        } as never);

        await renderHtml();

        expect(listKeys).toHaveBeenCalledTimes(1);
        expect(getDefaultModel).toHaveBeenCalledTimes(1);
    });

    it('지정 회원 전용 상태에서 다른 회원에게는 섹션을 그리지 않는다', async () => {
        vi.stubEnv('PUBLIC_API_ENABLED', '');
        vi.stubEnv('PUBLIC_API_OWNER_USER_IDS', OWNER_ID);
        vi.mocked(getCurrentUser).mockResolvedValue(MEMBER);

        const html = await renderHtml();

        expect(html).not.toContain('data-testid="siglens-api"');
        expect(html).not.toContain('aria-label="시그렌즈 API"');
    });

    it('출시 플래그가 켜져 있으면 시그렌즈 API 섹션을 그린다', async () => {
        vi.stubEnv('PUBLIC_API_ENABLED', 'true');
        vi.mocked(getCurrentUser).mockResolvedValue(MEMBER);

        const html = await renderHtml();

        expect(html).toContain('aria-label="시그렌즈 API"');
        expect(html).toContain(
            'data-testid="siglens-api" data-docs="/developers"'
        );
    });

    it('출시 플래그가 켜져 있으면 키·기본 모델 액션을 한 번씩 부른다', async () => {
        vi.stubEnv('PUBLIC_API_ENABLED', 'true');
        vi.mocked(getCurrentUser).mockResolvedValue(MEMBER);

        await renderHtml();

        expect(listKeys).toHaveBeenCalledTimes(1);
        expect(getDefaultModel).toHaveBeenCalledTimes(1);
    });
});
