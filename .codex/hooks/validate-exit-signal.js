#!/usr/bin/env node

/**
 * SubagentStop hook — checks that a project sub-agent ends with a valid exit signal.
 *
 * Input (JSON on stdin): agent_type, stop_hook_active, last_assistant_message, agent_transcript_path, ...
 * See https://code.claude.com/docs/en/hooks#subagentstop
 *
 * Exit codes:
 * 0 — valid exit signal, or nothing to check (not a project agent, no readable report)
 * 2 — no valid exit signal: the sub-agent keeps working and gets stderr as the reason
 */

const fs = require('fs');

// One name per file in .claude/agents. An agent missing here is never checked,
// so src/__tests__/guards/exitSignalHook.test.ts compares the two (CONVENTIONS.md#CS-7).
const KNOWN_AGENTS = [
    'general-writer',
    'git-agent',
    'issue-agent',
    'mistake-managing-agent',
    'review-agent',
];

const VALID_STATUSES = [
    'done',
    'failed',
    'blocked',
    'approved',
    'changes_requested',
    'loop_limit_reached',
];

function parseJson(text) {
    try {
        return JSON.parse(text);
    } catch {
        return null;
    }
}

function readFile(fileOrFd) {
    try {
        return fs.readFileSync(fileOrFd, 'utf8');
    } catch {
        return '';
    }
}

/**
 * The last report the sub-agent handed back through the `SubagentHandback` tool.
 * Recent Claude Code versions deliver reports this way, and `last_assistant_message`
 * then holds only the closing text after it.
 */
function findHandback(transcript) {
    return transcript
        .split('\n')
        .flatMap(line => parseJson(line)?.message?.content ?? [])
        .filter(
            block =>
                block.type === 'tool_use' && block.name === 'SubagentHandback'
        )
        .at(-1)?.input?.message;
}

/** The JSON object in the report, from its first `{` to its last `}`. A code fence around it is fine. */
function parseSignal(report) {
    return parseJson(
        report.slice(report.indexOf('{'), report.lastIndexOf('}') + 1)
    );
}

/** What is wrong with the report, or null when it carries a valid exit signal. */
function findProblem(report, agentType) {
    const signal = parseSignal(report);

    if (!signal) {
        return `Your final message must be the exit signal JSON, for example { "agent": "${agentType}", "status": "done" }.`;
    }
    if (signal.agent !== agentType) {
        return `"agent" must be "${agentType}", got "${signal.agent}".`;
    }
    if (!VALID_STATUSES.includes(signal.status)) {
        return `"status" must be one of ${VALID_STATUSES.join(', ')}, got "${signal.status}".`;
    }
    return null;
}

function main() {
    // File descriptor 0, not '/dev/stdin': on Linux that path cannot be opened when stdin is a socket.
    const input = parseJson(readFile(0));

    // After one blocked stop, let the agent finish instead of looping.
    if (input?.stop_hook_active || !KNOWN_AGENTS.includes(input?.agent_type)) {
        return;
    }

    const report =
        findHandback(readFile(input.agent_transcript_path)) ??
        input.last_assistant_message;
    const problem = report && findProblem(report, input.agent_type);

    if (problem) {
        console.error(`[hook] ${problem}`);
        process.exitCode = 2;
    }
}

main();
