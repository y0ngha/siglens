import { spawnSync } from 'node:child_process';
import {
    mkdtempSync,
    readdirSync,
    readFileSync,
    rmSync,
    writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, expect, it, onTestFinished } from 'vitest';

/**
 * 종료 신호 훅(`.claude/hooks/validate-exit-signal.js`)을 실제로 실행해 확인한다.
 *
 * 훅은 `KNOWN_AGENTS`에 없는 에이전트를 검사하지 않고 통과시킨다. 에이전트를 더하고
 * 목록을 잊으면 조용히 빠지므로, 에이전트 정의 파일마다 잘못된 신호가 막히는지
 * 본다(CONVENTIONS.md#CS-7).
 */

const ROOT = path.resolve(__dirname, '../../..');
const HOOK = path.join(ROOT, '.claude/hooks/validate-exit-signal.js');
const CODEX_HOOK = path.join(ROOT, '.codex/hooks/validate-exit-signal.js');
const AGENTS = readdirSync(path.join(ROOT, '.claude/agents'))
    .filter(name => name.endsWith('.md'))
    .map(name => path.basename(name, '.md'));

const ALLOWED = 0;
const BLOCKED = 2;

interface HookInput {
    readonly agent_type?: string;
    readonly stop_hook_active?: boolean;
    readonly last_assistant_message?: string;
    readonly agent_transcript_path?: string;
}

/** 훅의 종료 코드. 문자열을 넘기면 JSON으로 감싸지 않고 그대로 stdin에 쓴다. */
function runHook(input: HookInput | string): number | null {
    return spawnSync(process.execPath, [HOOK], {
        input: typeof input === 'string' ? input : JSON.stringify(input),
        encoding: 'utf8',
    }).status;
}

/** 서브에이전트가 `SubagentHandback` 도구로 보고한 기록 파일. */
function writeTranscript(report: string): string {
    const dir = mkdtempSync(path.join(tmpdir(), 'exit-signal-'));
    onTestFinished(() => rmSync(dir, { recursive: true, force: true }));
    const file = path.join(dir, 'agent.jsonl');
    const entries = [
        { type: 'user', message: { role: 'user', content: 'task' } },
        {
            type: 'assistant',
            message: {
                role: 'assistant',
                content: [
                    {
                        type: 'tool_use',
                        name: 'SubagentHandback',
                        input: { message: report },
                    },
                ],
            },
        },
    ];
    writeFileSync(file, entries.map(entry => JSON.stringify(entry)).join('\n'));
    return file;
}

describe('종료 신호 훅', () => {
    describe('에이전트 목록', () => {
        it.each(AGENTS)('%s의 신호를 검사한다', agent => {
            const signal = JSON.stringify({ agent, status: 'done' });

            expect(
                runHook({ agent_type: agent, last_assistant_message: signal })
            ).toBe(ALLOWED);
            expect(
                runHook({ agent_type: agent, last_assistant_message: 'done' })
            ).toBe(BLOCKED);
        });

        it('정의 파일이 없는 에이전트를 남기지 않는다', () => {
            const source = readFileSync(HOOK, 'utf8');
            const list = /const KNOWN_AGENTS = \[([^\]]*)\]/.exec(source)?.[1];
            const known = [...(list ?? '').matchAll(/'([^']+)'/g)].map(
                match => match[1]
            );

            expect(known.toSorted()).toEqual(AGENTS.toSorted());
        });

        it('Codex 사본과 내용이 같다', () => {
            expect(readFileSync(CODEX_HOOK, 'utf8')).toBe(
                readFileSync(HOOK, 'utf8')
            );
        });
    });

    describe('신호 판정', () => {
        const withFindings = JSON.stringify(
            {
                agent: 'review-agent',
                status: 'changes_requested',
                round: 1,
                findings: {
                    required: [{ file: 'src/a.ts', line: 1, issue: '{}' }],
                    recommended: [],
                },
            },
            null,
            2
        );

        it.each([
            ['객체가 중첩된 신호', withFindings],
            ['코드 펜스로 감싼 신호', `\`\`\`json\n${withFindings}\n\`\`\``],
        ])('%s를 통과시킨다', (_, report) => {
            expect(
                runHook({
                    agent_type: 'review-agent',
                    last_assistant_message: report,
                })
            ).toBe(ALLOWED);
        });

        it.each([
            ['다른 에이전트 이름', '{"agent":"git-agent","status":"done"}'],
            ['모르는 status', '{"agent":"review-agent","status":"ok"}'],
            ['깨진 JSON', '{"agent":"review-agent","status":'],
        ])('%s을(를) 막는다', (_, report) => {
            expect(
                runHook({
                    agent_type: 'review-agent',
                    last_assistant_message: report,
                })
            ).toBe(BLOCKED);
        });
    });

    describe('SubagentHandback 보고', () => {
        const approved = '{"agent":"review-agent","status":"approved"}';

        it('마지막 메시지에 신호가 없어도 보고에 있으면 통과시킨다', () => {
            expect(
                runHook({
                    agent_type: 'review-agent',
                    agent_transcript_path: writeTranscript(approved),
                    last_assistant_message: 'Report delivered.',
                })
            ).toBe(ALLOWED);
        });

        it('보고에 신호가 없으면 마지막 메시지에 있어도 막는다', () => {
            expect(
                runHook({
                    agent_type: 'review-agent',
                    agent_transcript_path: writeTranscript('Looks good.'),
                    last_assistant_message: approved,
                })
            ).toBe(BLOCKED);
        });
    });

    describe('검사하지 않는 경우', () => {
        it.each<[string, HookInput | string]>([
            [
                '내장 에이전트',
                { agent_type: 'Explore', last_assistant_message: 'done' },
            ],
            [
                '이미 한 번 막힌 에이전트',
                {
                    agent_type: 'review-agent',
                    stop_hook_active: true,
                    last_assistant_message: 'done',
                },
            ],
            ['읽을 보고가 없는 에이전트', { agent_type: 'review-agent' }],
            ['JSON이 아닌 입력', 'not json'],
        ])('%s은(는) 통과시킨다', (_, input) => {
            expect(runHook(input)).toBe(ALLOWED);
        });
    });
});
