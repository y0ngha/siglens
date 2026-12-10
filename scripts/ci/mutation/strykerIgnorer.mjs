/**
 * Stryker Ignore 플러그인. 테스트가 잡을 이유가 없는 변형을 심기 전에 건너뛴다.
 *
 * - `console.*` 호출 안: 로그 문구와 호출 여부는 동작이 아니다.
 * - `setTimeout`·`setInterval`의 지연 인자: 숫자를 바꿔도 테스트가 시간을 재지 않는 한 같은 결과다.
 *
 * Stryker가 플러그인을 경로로 불러오므로 의존 없이 이 파일 하나로 동작해야 한다.
 */
import { fileURLToPath } from 'node:url';

export const IGNORER_PLUGIN_NAME = 'siglens-mutation';
export const IGNORER_MODULE_PATH = fileURLToPath(import.meta.url);

/** Stryker 리포트의 `statusReason` 접두사. 요약이 "규칙으로 제외"를 세는 데 쓴다. */
export const IGNORE_REASON_PREFIX = `${IGNORER_PLUGIN_NAME}:`;

const CALL_TYPES = new Set(['CallExpression', 'OptionalCallExpression']);
const TIMER_NAMES = new Set(['setTimeout', 'setInterval']);

const isConsoleCall = node =>
    CALL_TYPES.has(node?.type) &&
    node.callee?.type?.endsWith('MemberExpression') &&
    node.callee.object?.type === 'Identifier' &&
    node.callee.object.name === 'console';

/** 부모 사슬을 거슬러 올라가며 조건을 만족하는 첫 경로를 찾는다. */
const someAncestor = (nodePath, predicate) => {
    for (let p = nodePath; p; p = p.parentPath) {
        if (predicate(p)) return true;
    }
    return false;
};

const insideConsoleCall = nodePath =>
    (nodePath.node?.type === 'ExpressionStatement' &&
        isConsoleCall(nodePath.node.expression)) ||
    someAncestor(nodePath, p => isConsoleCall(p.node));

const isTimerDelayArgument = p => {
    const call = p.parentPath?.node;
    return (
        CALL_TYPES.has(call?.type) &&
        call.callee?.type === 'Identifier' &&
        TIMER_NAMES.has(call.callee.name) &&
        call.arguments?.indexOf(p.node) >= 1
    );
};

/** 건너뛸 이유(문자열)를 돌려준다. 없으면 `undefined`. */
export function ignoreReason(nodePath) {
    if (insideConsoleCall(nodePath)) return `${IGNORE_REASON_PREFIX}console`;
    if (someAncestor(nodePath, isTimerDelayArgument))
        return `${IGNORE_REASON_PREFIX}timer`;
    return undefined;
}

export const strykerPlugins = [
    {
        kind: 'Ignore',
        name: IGNORER_PLUGIN_NAME,
        value: { shouldIgnore: ignoreReason },
    },
];
