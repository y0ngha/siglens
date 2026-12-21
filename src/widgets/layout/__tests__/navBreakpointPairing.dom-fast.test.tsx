import { readFileSync } from 'node:fs';
import { join } from 'node:path';

/**
 * 데스크톱 내비(`Header.tsx`)와 햄버거(`HeaderMobileMenu.tsx`)는 **정확히 반대되는
 * 같은 브레이크포인트**를 써야 한다. 어긋나면 어떤 폭에서 두 내비가 동시에 보이거나
 * 둘 다 사라지는데, 렌더 테스트는 jsdom에 실제 미디어쿼리가 없어 이걸 못 잡는다.
 * 그래서 소스의 유틸리티 클래스를 직접 고정한다.
 *
 * `lg`인 이유: 내비 라벨에 시장("미국")이 붙어 폭이 늘었고, `md`(768px)에 두면
 * 768~896px에서 한글이 글자 단위로 줄바꿈돼 링크가 56px 헤더 밖으로 나간다
 * (768px 실측: 링크 높이 82px, top -12).
 */
const layoutDir = join(process.cwd(), 'src/widgets/layout');
const read = (f: string) => readFileSync(join(layoutDir, f), 'utf8');

describe('헤더 내비 브레이크포인트', () => {
    it('데스크톱 내비는 lg 이상에서만 보인다', () => {
        expect(read('Header.tsx')).toContain(
            'className="hidden shrink-0 lg:flex"'
        );
    });

    it('햄버거는 lg 미만에서만 보인다', () => {
        expect(read('HeaderMobileMenu.tsx')).toContain('className="lg:hidden"');
    });

    it('두 브레이크포인트가 같은 접두를 쓴다', () => {
        const desktop = read('Header.tsx').match(
            /hidden (?:shrink-0 )?(\w+):flex/
        )?.[1];
        const mobile = read('HeaderMobileMenu.tsx').match(
            /"(\w+):hidden"/
        )?.[1];
        expect(desktop).toBeDefined();
        expect(mobile).toBe(desktop);
    });
});

/**
 * 헤더 검색의 두 표면(입력창 모양 트리거 / 인라인 자동완성)도 같은 `lg` 경계를 쓴다 — 1024~1279px에서도
 * 입력창을 두고, 폭이 모자라면 검색 래퍼가 먼저 줄어든다. 경계가 내비와 어긋나면 그 구간에서
 * 검색 표면이 둘 다 보이거나 둘 다 사라진다.
 */
describe('헤더 검색 브레이크포인트', () => {
    const search = readFileSync(
        join(process.cwd(), 'src/features/ticker-search/ui/HeaderSearch.tsx'),
        'utf8'
    );

    it('트리거는 lg 미만, 인라인 자동완성은 lg 이상에서만 보인다', () => {
        expect(search).toContain('className="lg:hidden"');
        expect(search).toContain('className="hidden w-full min-w-0 lg:flex"');
        expect(search).not.toMatch(/\bxl:(hidden|flex)\b/);
    });

    it('검색 래퍼가 홈 숨김 표식(data-header-search)을 달고, 오른쪽 묶음이 ml-auto를 가진다', () => {
        expect(search).toContain('data-header-search=""');
        // 홈에서 검색이 통째로 숨어도 오른쪽 묶음이 로고 쪽으로 무너지지 않는다.
        expect(read('Header.tsx')).toContain(
            'className="ml-auto flex shrink-0 items-center gap-2 sm:gap-4"'
        );
        expect(search).not.toMatch(/className="[^"]*\bml-auto\b/);
    });
});

/**
 * 언어·테마 설정의 집은 **계정 영역**이다 — 비회원은 文A·◐ 버튼(`HeaderPreferencesMenu`), 회원은 아바타 메뉴의 두
 * 줄(`PreferencesSection`). 헤더 줄(`Header.tsx`)에 별도 스위처가 다시 생기면 폰 폭 예산이 깨진다.
 *
 * `lg` 미만 비회원 헤더 줄에는 文A·◐ 버튼과 로그인·회원가입이 없다(로고, 검색, 내 종목, 메뉴뿐). 같은 설정과 CTA는
 * 드로어가 그린다. 헤더가 게스트 묶음을 숨기는 경계와 드로어가 보이는 경계가 같은 `lg`여야 한다 — 어긋나면 어느 쪽에도 설정이 없는 폭이 생기는데, jsdom에는 미디어쿼리가 없어
 * 렌더 테스트로는 못 잡는다. 그래서 두 쪽의 클래스를 고정한다.
 */
describe('언어·테마 설정의 위치와 lg 경계', () => {
    it('비회원 헤더 묶음(文A·◐ + CTA)은 lg 이상에서만 보인다', () => {
        expect(read('HeaderUserMenu.tsx')).toMatch(
            /data-header-guest-cta=""\s+className="hidden items-center gap-2 lg:flex"/
        );
    });

    it('비회원 묶음과 드로어가 같은 접두(lg)를 쓴다', () => {
        const guest = read('HeaderUserMenu.tsx').match(
            /className="hidden items-center gap-2 (\w+):flex"/
        )?.[1];
        const drawer = read('HeaderMobileMenu.tsx').match(
            /"(\w+):hidden"/
        )?.[1];
        expect(guest).toBeDefined();
        expect(drawer).toBe(guest);
    });

    it('드로어의 언어·테마는 비회원에게만 그리고, 회원 아바타 메뉴와 같은 두 줄을 쓴다', () => {
        const drawer = read('HeaderMobileMenu.tsx');
        expect(drawer).toMatch(/\{showAuthCta && \(/);
        expect(drawer).toContain('<PreferencesSection');
        expect(drawer).not.toMatch(/LocaleRadioGroup|ThemeRadioGroup/);
    });

    it('회원 아바타 메뉴가 언어·테마 두 줄을 담는다', () => {
        expect(read('ui/user-menu/UserMenuPanel.tsx')).toContain(
            '<PreferencesSection'
        );
    });

    it('헤더 줄(Header.tsx)은 언어·테마 컨트롤을 직접 그리지 않는다', () => {
        expect(read('Header.tsx')).not.toMatch(
            /PreferencesSection|PreferencePopover|LocaleRadioGroup|ThemeRadioGroup/
        );
    });
});
