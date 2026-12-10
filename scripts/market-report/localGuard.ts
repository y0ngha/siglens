/** 하네스가 쓸 수 있는 호스트. `postgres`·`host.docker.internal` 같은 별칭은 받지 않는다. */
const ALLOWED_HOSTS: ReadonlySet<string> = new Set(['localhost', '127.0.0.1']);

/** `yarn db:dev:up`의 호스트 포트(`scripts/db-dev.sh` 기본값, 셸 스크립트라 TS에서 읽을 수 없어 같은 값을 둔다). */
const DEV_DB_PORT = '5435';

/** `scripts/db-dev.sh`가 만드는 로컬 개발 DB 이름. */
const DEV_DB_NAME = 'siglens_dev';

/**
 * 로컬 하네스는 글을 DB에 **쓴다**. 허용 목록 방식이다: 호스트가 localhost·127.0.0.1이고, 포트가 정확히 5435이고,
 * DB 이름이 `siglens_dev`일 때만 통과한다. 포트가 없는 URL도 거부한다(기본 5432가 어디로 이어질지 모른다). 오류 문구에는
 * 호스트·포트·DB 이름만 싣는다(자격증명 금지).
 */
export function assertLocalDatabaseUrl(databaseUrl: string | undefined): void {
    if (databaseUrl === undefined || databaseUrl === '')
        throw new Error('DATABASE_URL is required');
    const parsed = URL.canParse(databaseUrl) ? new URL(databaseUrl) : null;
    if (parsed === null)
        throw new Error('DATABASE_URL is not a parseable URL: refusing to run');
    if (!ALLOWED_HOSTS.has(parsed.hostname))
        throw new Error(
            `DATABASE_URL host "${parsed.hostname}" is not localhost or 127.0.0.1: refusing to run`
        );
    if (parsed.port !== DEV_DB_PORT)
        throw new Error(
            `DATABASE_URL port "${parsed.port}" is not the local dev port ${DEV_DB_PORT}: refusing to run`
        );
    const dbName = decodeURIComponent(parsed.pathname.replace(/^\//, ''));
    if (dbName !== DEV_DB_NAME)
        throw new Error(
            `DATABASE_URL database "${dbName}" is not ${DEV_DB_NAME}: refusing to run`
        );
}

/**
 * Redis도 쓴다(뉴스 적재 캐시 등). `UPSTASH_REDIS_REST_URL`이 비어 있거나(Redis 없이 동작) localhost·127.0.0.1(로컬 srh
 * 컨테이너)일 때만 통과한다. 코드가 읽는 Redis URL 환경 변수는 이것 하나다.
 */
export function assertLocalRedisUrl(redisUrl: string | undefined): void {
    if (redisUrl === undefined || redisUrl === '') return;
    const parsed = URL.canParse(redisUrl) ? new URL(redisUrl) : null;
    if (parsed === null)
        throw new Error(
            'UPSTASH_REDIS_REST_URL is not a parseable URL: refusing to run'
        );
    if (!ALLOWED_HOSTS.has(parsed.hostname))
        throw new Error(
            `UPSTASH_REDIS_REST_URL host "${parsed.hostname}" is not localhost or 127.0.0.1: refusing to run`
        );
}

/** ICU 없이 `{name}` 자리만 채운다. 제목 문구가 쓰는 범위(단순 치환)로 충분하다. */
export function interpolate(
    template: string,
    values: Record<string, string | number> = {}
): string {
    return template.replace(/\{(\w+)\}/g, (match, key: string) =>
        key in values ? String(values[key]) : match
    );
}

export type LocalReportKind = 'close' | 'preopen';

/**
 * `--kind <close|preopen>` 또는 `--kind=<...>`. 없으면 `close`다. 다른 값은 던진다 — 오타가 마감 글을 조용히 만들면 안 된다.
 */
export function parseReportKind(argv: readonly string[]): LocalReportKind {
    const index = argv.findIndex(
        arg => arg === '--kind' || arg.startsWith('--kind=')
    );
    if (index < 0) return 'close';
    const arg = argv[index] ?? '';
    const value = arg.startsWith('--kind=')
        ? arg.slice('--kind='.length)
        : argv[index + 1];
    if (value === 'close' || value === 'preopen') return value;
    throw new Error(`--kind must be close or preopen, got ${String(value)}`);
}
