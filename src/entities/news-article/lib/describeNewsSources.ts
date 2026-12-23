import type { LatestNews, LatestNewsSource } from '../model';

const SOURCE_NOTE: Readonly<
    Record<LatestNewsSource['status'], (source: LatestNewsSource) => string>
> = {
    ok: ({ name, count }) => `${name} ${count}`,
    failed: ({ name }) => `${name} did not answer`,
    skipped: ({ name }) => `${name} not searched (no Korean name on file)`,
};

/** 기사를 어디서 몇 건 찾았는지 적는다. 답을 쓰는 모델이 읽는 영어 문구다. */
export function describeNewsSources({
    sources,
}: Pick<LatestNews, 'sources'>): string {
    return sources.length === 0
        ? 'no news source is available right now'
        : sources.map(source => SOURCE_NOTE[source.status](source)).join(', ');
}
