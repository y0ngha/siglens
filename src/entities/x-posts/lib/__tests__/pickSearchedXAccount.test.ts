import { describe, expect, it } from 'vitest';
import type { XCompanyLead } from '../../model';
import {
    pickSearchedXAccount,
    X_SEARCH_CANDIDATES_MAX,
} from '../pickSearchedXAccount';
import { X_UNCURATED_MIN_FOLLOWERS } from '../pickXAccounts';

const DOMAIN = 'acme.com';

const user = (
    username: string,
    overrides: Partial<{
        followers: number;
        verifiedType: string | null;
        profileUrl: string | null;
        name: string;
        id: string;
    }> = {}
) => ({
    id: overrides.id ?? `id-${username}`,
    username,
    // 기본은 회사 이름을 쓰는 계정이다 — 각 테스트가 한 조건만 바꿔 그 조건이 가르는지 본다.
    name: overrides.name ?? 'Acme',
    followers: overrides.followers ?? 50_000,
    verifiedType: overrides.verifiedType ?? null,
    profileUrl:
        overrides.profileUrl === undefined
            ? `https://www.${DOMAIN}`
            : overrides.profileUrl,
});

const lead = (
    handles: string[],
    siteLinkedHandles: string[] = [],
    siteRead = true
): XCompanyLead => ({
    handles,
    domain: DOMAIN,
    siteLinkedHandles,
    siteRead,
    companyNames: ['Acme', '아크미'],
});

describe('pickSearchedXAccount', () => {
    it('조직 인증 계정이고 프로필 링크가 회사 도메인이면 받는다(business_verified)', () => {
        expect(
            pickSearchedXAccount(lead(['Acme']), [
                user('Acme', { verifiedType: 'business', id: '7' }),
            ])
        ).toEqual({
            userId: '7',
            handle: 'Acme',
            name: 'Acme',
            role: 'company',
            followers: 50_000,
            source: 'search',
            acceptedBy: 'business_verified',
        });
    });

    it('회사 홈페이지가 링크를 건 계정이고 프로필 링크가 회사 도메인이면 받는다(site_linked)', () => {
        expect(
            pickSearchedXAccount(lead(['Acme'], ['acme']), [user('Acme')])
        ).toMatchObject({ handle: 'Acme', acceptedBy: 'site_linked' });
    });

    it('이름이 같고 프로필 링크까지 회사 도메인이어도, 인증도 홈페이지 링크도 없으면 받지 않는다(팬·사칭 계정)', () => {
        expect(
            pickSearchedXAccount(lead(['AcmeOfficial']), [
                user('AcmeOfficial', { name: 'Acme', followers: 900_000 }),
            ])
        ).toBeNull();
        // 유료 구독 체크(blue)는 근거가 아니다.
        expect(
            pickSearchedXAccount(lead(['AcmeOfficial']), [
                user('AcmeOfficial', { verifiedType: 'blue' }),
            ])
        ).toBeNull();
    });

    it('프로필 링크가 회사 도메인이 아니면 조직 인증·홈페이지 링크가 있어도 받지 않는다(다른 회사의 계정)', () => {
        for (const profileUrl of [
            null,
            'https://t.co/abc',
            'https://acme-plumbing.example',
        ])
            expect(
                pickSearchedXAccount(lead(['Acme'], ['acme']), [
                    user('Acme', { verifiedType: 'business', profileUrl }),
                ]),
                String(profileUrl)
            ).toBeNull();
    });

    it('표시 이름이 회사 이름이 아니면 다른 조건을 다 채워도 받지 않는다(창업자·임원의 개인 계정)', () => {
        // 회사 도메인을 프로필에 걸고, 회사 홈페이지에도 실려 있고, 조직 소속 인증까지 받은 창업자 계정.
        const founder = (name: string) =>
            pickSearchedXAccount(lead(['founder'], ['founder']), [
                user('founder', { name, verifiedType: 'business' }),
            ]);
        expect(founder('Jane Doe')).toBeNull();
        expect(founder('Jane Doe | Acme')).toBeNull();
        // 같은 계정이 회사 이름을 쓰면 받는다 — 위의 거절은 이름 때문이다.
        expect(founder('Acme')).not.toBeNull();
        expect(founder('아크미 공식')).not.toBeNull();
    });

    it('팔로워 하한 미만이면 받지 않는다', () => {
        const verified = (followers: number) =>
            pickSearchedXAccount(lead(['Acme']), [
                user('Acme', { verifiedType: 'business', followers }),
            ]);
        expect(verified(X_UNCURATED_MIN_FOLLOWERS - 1)).toBeNull();
        expect(verified(X_UNCURATED_MIN_FOLLOWERS)).not.toBeNull();
    });

    it('X가 모르는 핸들, 제외 목록의 핸들(다른 역할의 후보)은 받지 않는다', () => {
        expect(
            pickSearchedXAccount(lead(['Gone', 'Acme']), [
                user('Acme', { verifiedType: 'business' }),
            ])
        ).toMatchObject({ handle: 'Acme' });
        expect(
            pickSearchedXAccount(
                lead(['founder']),
                [user('founder', { verifiedType: 'business' })],
                ['Founder']
            )
        ).toBeNull();
    });

    it('검색에 나오지 않은 사용자는 조회 결과에 있어도 받지 않는다', () => {
        // 같은 X 조회에 CEO 후보가 함께 실린다 — 후보 목록에 없는 사용자를 회사 계정으로 고르면 안 된다.
        expect(
            pickSearchedXAccount(lead([]), [
                user('Acme', { verifiedType: 'business' }),
            ])
        ).toBeNull();
    });

    it('여럿이면 조직 인증이 먼저, 그다음 팔로워, 그다음 핸들 순이다', () => {
        const users = [
            user('AcmeBig', { followers: 900_000 }),
            user('AcmeGold', { verifiedType: 'business', followers: 5_000 }),
            user('AcmeGoldB', { verifiedType: 'business', followers: 5_000 }),
            user('AcmeMid', { followers: 100_000 }),
        ];
        const handles = ['AcmeBig', 'AcmeMid', 'AcmeGoldB', 'AcmeGold'];
        const linked = ['acmebig', 'acmemid'];
        expect(pickSearchedXAccount(lead(handles, linked), users)?.handle).toBe(
            'AcmeGold'
        );
        expect(
            pickSearchedXAccount(lead(['AcmeBig', 'AcmeMid'], linked), users)
        ).toMatchObject({ handle: 'AcmeBig', acceptedBy: 'site_linked' });
    });

    it('후보 상한은 X 조회 한 번에 싣는 검색 후보 수다', () => {
        expect(X_SEARCH_CANDIDATES_MAX).toBe(5);
    });
});
