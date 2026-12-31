/**
 * scripts/agent-eval/dev-server.sh의 X 키 처리와 새 도구 목록. X 키: 평가용 서버에는 실제 X 키가 닿으면 안 된다(X는 읽은 글마다 과금한다).
 * 스크립트의 표식(`# >>> x-posts-token` … `# <<< x-posts-token`) 사이 줄을 그대로 bash로 실행해, 그 뒤에 서버가 받을
 * `X_BEARER_TOKEN`과 상태 파일에 적힐 값을 본다. 아래 토큰은 지어낸 값이다.
 */
import { spawnSync } from 'node:child_process';
import {
    mkdirSync,
    mkdtempSync,
    readFileSync,
    rmSync,
    writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { NEW_TOOLS } from '../agent-eval/checks.mjs';

const SCRIPT = readFileSync(
    resolve(__dirname, '../agent-eval/dev-server.sh'),
    'utf8'
);
const START = '# >>> x-posts-token';
const END = '# <<< x-posts-token';
const PLACEHOLDER = 'agent-eval-placeholder';

function tokenBlock(): string {
    const start = SCRIPT.indexOf(START);
    const end = SCRIPT.indexOf(END);
    if (start === -1 || end === -1 || end < start)
        throw new Error('x-posts-token markers not found in dev-server.sh');
    return SCRIPT.slice(start, end);
}

/** 블록을 실행한 뒤의 값: 자식 프로세스가 받을 `X_BEARER_TOKEN`, 그 변수가 설정돼 있는지, 상태 파일에 적힐 `x_posts`. */
function runBlock(env: Record<string, string>): {
    token: string;
    isSet: boolean;
    xPosts: string;
} {
    const result = spawnSync(
        'bash',
        [
            '-c',
            `set -euo pipefail\n${tokenBlock()}\nprintf '%s|%s|%s' "$(printenv X_BEARER_TOKEN)" "\${X_BEARER_TOKEN+set}" "$x_posts"`,
        ],
        { env: { PATH: process.env.PATH ?? '', ...env }, encoding: 'utf8' }
    );
    if (result.status !== 0)
        throw new Error(`block exited ${String(result.status)}`);
    const [token = '', isSet = '', xPosts = ''] = result.stdout.split('|');
    return { token, isSet: isSet === 'set', xPosts };
}

describe('dev-server.sh X token block', () => {
    it('a real key in the calling shell is emptied and the state says not offered', () => {
        expect(runBlock({ X_BEARER_TOKEN: 'made-up-real-looking' })).toEqual({
            token: '',
            // 빈 값으로 "설정"돼 있어야 한다 — unset이면 dotenv-cli와 Next가 .env 파일에서 다시 채운다.
            isSet: true,
            xPosts: 'false',
        });
    });

    it('with no key anywhere the variable is still set to empty', () => {
        expect(runBlock({})).toEqual({
            token: '',
            isSet: true,
            xPosts: 'false',
        });
    });

    it('placeholder mode replaces a real key with the placeholder and the state says offered', () => {
        expect(
            runBlock({
                AGENT_EVAL_X_POSTS: 'placeholder',
                X_BEARER_TOKEN: 'made-up-real-looking',
            })
        ).toEqual({ token: PLACEHOLDER, isSet: true, xPosts: 'true' });
    });

    it('any other value of the switch is not placeholder mode', () => {
        expect(
            runBlock({
                AGENT_EVAL_X_POSTS: '1',
                X_BEARER_TOKEN: 'made-up-real-looking',
            })
        ).toEqual({ token: '', isSet: true, xPosts: 'false' });
    });

    it('the block comes after the .env.local allowlist re-read and before the state file is written', () => {
        const block = SCRIPT.indexOf(START);
        expect(SCRIPT.indexOf('for name in $ALLOWLIST')).toBeLessThan(block);
        expect(SCRIPT.indexOf('"xPosts": %s')).toBeGreaterThan(block);
        // 허용 목록에 X 키가 없다 — 있으면 .env.local의 실제 값이 블록 앞에서 읽힌다(블록이 덮지만 읽지도 않는다).
        const allowlist = /^ALLOWLIST="([^"]*)"/m.exec(SCRIPT)?.[1] ?? '';
        expect(allowlist).not.toBe('');
        expect(allowlist.split(' ')).not.toContain('X_BEARER_TOKEN');
        // 블록 뒤에서 그 변수를 다시 내보내는 줄이 없다.
        const after = SCRIPT.slice(SCRIPT.indexOf(END));
        expect(after).not.toMatch(/X_BEARER_TOKEN/);
    });
});

describe('dev-server.sh new-tools block', () => {
    const block = SCRIPT.slice(
        SCRIPT.indexOf('# >>> new-tools'),
        SCRIPT.indexOf('# <<< new-tools')
    );
    const apps: string[] = [];
    /** 스펙 폴더만 있는 임시 앱. 테스트가 끝나면 지운다. */
    const makeApp = (): string => {
        const app = mkdtempSync(join(tmpdir(), 'agent-eval-spec-'));
        mkdirSync(join(app, 'src/features/agent-tools/spec/__tests__'), {
            recursive: true,
        });
        apps.push(app);
        return app;
    };
    afterEach(() => {
        for (const app of apps.splice(0))
            rmSync(app, { recursive: true, force: true });
    });

    /** 임시 앱 폴더에서 블록을 실행해 상태 파일에 적힐 `newTools` 배열을 읽는다. */
    const runInApp = (app: string): unknown => {
        const result = spawnSync(
            'bash',
            ['-c', `set -euo pipefail\n${block}\nprintf '[%s]' "$new_tools"`],
            {
                cwd: app,
                env: { PATH: process.env.PATH ?? '' },
                encoding: 'utf8',
            }
        );
        expect(result.status).toBe(0);
        return JSON.parse(result.stdout);
    };
    const writeSpec = (app: string, file: string, content: string) =>
        writeFileSync(
            join(app, 'src/features/agent-tools/spec', file),
            content
        );

    it('names the tools the app spec declares and ignores its tests', () => {
        const app = makeApp();
        writeSpec(app, 'a.ts', "name: 'calculate',");
        writeSpec(app, 'b.ts', "name: 'get_etf_profile',");
        writeSpec(app, '__tests__/c.ts', "name: 'get_market_movers',");
        expect(runInApp(app)).toEqual(['get_etf_profile', 'calculate']);
    });

    it('an app without any of them yields an empty list', () => {
        const app = makeApp();
        writeSpec(app, 'a.ts', "name: 'get_quote',");
        expect(runInApp(app)).toEqual([]);
    });

    it('the state file records the port the server is started on and the pid it keeps', () => {
        expect(SCRIPT).toMatch(/"port": 4200, "pid": %s\}.*"\$\$" >/);
        expect(SCRIPT).toMatch(/^exec .*next dev .*-p 4200$/m);
    });

    it('looks for exactly the tools checks.mjs calls new', () => {
        const names = /^NEW_TOOLS="([^"]*)"/m.exec(block)?.[1]?.split(' ');
        expect(names).toEqual(NEW_TOOLS);
    });
});
