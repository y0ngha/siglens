import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { koMessage } from '@/shared/test-utils/koMessage';
import { test, expect } from '../support/fixtures';

/**
 * 구형 브라우저 흉내 — 지원 대상인데 일부 표준 메서드가 없는 브라우저(Chrome 109의
 * `toSorted`·`toReversed`, iOS 15.0~15.3의 `at`·`findLast`·`Object.hasOwn`, iOS 15의
 * `AbortSignal.timeout`)에서도 페이지가 깨지지 않는지 본다.
 *
 * 페이지 스크립트보다 먼저 도는 `addInitScript`로 그 메서드들을 지운다. 그러면 앱이 쓰는
 * 순간 `… is not a function`이 나는데, `instrumentation-client.ts`의
 * `installLegacyBrowserPolyfills`가 앱 코드보다 먼저 채워 두므로 오류가 없어야 한다.
 * 운영 로그의 `[client-error] RootRoute … toSorted is not a function`이 이 형태였다.
 */
/** 폴리필(`legacyBrowserPolyfills.ts`)이 채우는 대상과 같게 둔다 — 단위 테스트의 TARGETS와도 같다. */
const REMOVE_MODERN_METHODS = `
    for (const [target, name] of [
        [Array.prototype, 'toSorted'],
        [Array.prototype, 'toReversed'],
        [Array.prototype, 'findLast'],
        [Array.prototype, 'findLastIndex'],
        [Array.prototype, 'at'],
        [String.prototype, 'at'],
        [Object, 'hasOwn'],
        [AbortSignal, 'timeout'],
    ]) {
        delete target[name];
    }
`;

const NOT_A_FUNCTION = /is not a function/;

test.describe('legacy browser without ES2022/ES2023 built-ins', () => {
    test.beforeEach(async ({ page }) => {
        await page.addInitScript(REMOVE_MODERN_METHODS);
    });

    for (const { path, heading } of [
        {
            path: '/',
            heading: /종목 하나를 넣으면 지켜볼 가격대를 정리해 드려요/,
        },
        { path: '/AAPL', heading: /AAPL/ },
    ]) {
        test(`${path} renders and hydrates without missing-method errors`, async ({
            page,
        }) => {
            const errors: string[] = [];
            page.on('pageerror', error => errors.push(error.message));
            page.on('console', message => {
                if (
                    message.type() === 'error' &&
                    NOT_A_FUNCTION.test(message.text())
                ) {
                    errors.push(message.text());
                }
            });

            await page.goto(path);

            await expect(
                page.getByRole('heading', { level: 1, name: heading })
            ).toBeVisible();
            // 하이드레이션까지 끝나야 클라이언트 모듈이 모두 평가된다 — 검색이 입력을 받는지로 본다.
            // 홈은 헤더 검색을 숨기고 히어로 검색(`#search`)을 쓴다.
            const scope =
                path === '/'
                    ? page.locator('#search')
                    : page.getByRole('banner');
            const search = scope.getByRole('combobox', {
                name: koMessage(
                    'features.ticker-search.TickerAutocomplete.30cf1e'
                ),
            });
            await search.fill('ms');
            await expect(search).toHaveValue('ms');

            expect(errors).toEqual([]);
        });
    }
});

/**
 * iOS 16.3 이하 Safari는 후방 탐색 정규식을 읽지 못한다. 하나만 있어도 그 파일(리터럴)이나 모듈(`new RegExp`)이 통째로
 * 로드되지 않아 화면이 멈춘다. 폴리필로 채울 수 없고, 의존 패키지가 넣어도 같으므로 빌드된 번들을 모두 본다
 * (TOOLCHAIN.md#TC-36). 테스트가 서버와 같은 `.next`를 쓴다.
 */
test('no built browser bundle uses a regex lookbehind', () => {
    const root = join(process.cwd(), '.next/static');
    const scripts = readdirSync(root, { recursive: true, encoding: 'utf8' })
        .filter(path => path.endsWith('.js'))
        .map(path => ({ path, code: readFileSync(join(root, path), 'utf8') }));

    expect(scripts.length).toBeGreaterThan(0);
    expect(
        scripts.flatMap(({ path, code }) => {
            const at = code.search(/\(\?<[=!]/);
            return at === -1 ? [] : [`${path}: ${code.slice(at, at + 60)}`];
        })
    ).toEqual([]);
});
