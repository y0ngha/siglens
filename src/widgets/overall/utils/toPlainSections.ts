import type { PlainSection } from '@/shared/ui/PlainSectionList';
import {
    splitPlainByTopic,
    type PlainTopicId,
    type PlainTopicSource,
} from './splitPlainByTopic';

/**
 * 종합 분석의 쉬운 글을 화면에 그릴 구역으로 바꾼다. 글이 없거나 주제를 나눌 수 없으면 `null`이다. 라이브 위젯과 서버
 * 스냅샷이 함께 쓴다.
 */
export function toPlainSections(
    plain: string | null | undefined,
    source: PlainTopicSource,
    titles: Record<PlainTopicId, string>
): readonly PlainSection[] | null {
    if (typeof plain !== 'string') return null;
    return (
        splitPlainByTopic(plain, source)?.map(({ id, paragraphs }) => ({
            id,
            title: titles[id],
            paragraphs,
        })) ?? null
    );
}
