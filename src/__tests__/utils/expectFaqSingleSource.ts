import type { ReactNode } from 'react';
import { expect } from 'vitest';
import type { FaqItem } from '@/shared/lib/seo';
import { FaqDisclosureList } from '@/shared/ui/FaqDisclosureList';
import { FaqSection } from '@/shared/ui/FaqSection';
import { collectJsonLdData } from './collectJsonLdData';
import { findAllElementsByType } from './findElementByType';

interface FaqQuestionNode {
    name: string;
    acceptedAnswer: { text: string };
}

/** 화면의 FAQ 자리 — 제목이 있는 구역(`FaqSection`)이거나, 접힌 줄 안의 문항 목록(`FaqDisclosureList`, 홈)이다. */
const visibleFaqs = (tree: ReactNode) => [
    ...findAllElementsByType(tree, FaqSection),
    ...findAllElementsByType(tree, FaqDisclosureList),
];

/**
 * 두 가드가 공유하는 부분 — 화면 FAQ가 **한 벌** 있고 항목이 비어 있지 않은지.
 * 어느 쪽이든 여기서 실패하면 마크업 유무를 따질 필요가 없다.
 */
function expectSingleVisibleFaq(tree: ReactNode): readonly FaqItem[] {
    const sections = visibleFaqs(tree);
    expect(sections, '화면 FAQ는 한 번만 렌더돼야 한다').toHaveLength(1);
    const items = (sections[0]?.props as { items: readonly FaqItem[] }).items;
    expect(items.length).toBeGreaterThan(0);
    return items;
}

/**
 * FAQPage 구조화데이터가 **화면에 렌더된 것과 같은 배열**에서 나왔는지 못 박는다.
 *
 * JSON-LD가 파싱된다는 것만 확인하는 테스트는 이 결함을 못 잡는다 — 종목 탭 5개가
 * 오랫동안 마크업만 내보내고 화면에는 Q&A가 없었고, 그 상태로도 스키마는 유효했다.
 * 그래서 `FaqSection`에 넘어간 items와 마크업의 `mainEntity`를 **순서까지** 대조한다.
 */
export function expectFaqSingleSource(tree: ReactNode): void {
    const items = expectSingleVisibleFaq(tree);

    // **개수까지 본다.** 예전엔 첫 일치만 집어서, 같은 페이지에 `FaqSection`이나
    // FAQPage 블록이 두 벌 있어도 통과했다 — 이 레포가 리디자인 브랜치와
    // 구조화데이터 PR을 병합할 때 실제로 만들 뻔한 형태이고, 중복 FAQPage는
    // 구글이 스팸으로 보는 신호다. "단일 소스"라는 이름값을 하려면 한 벌임을
    // 먼저 단언해야 한다.
    const faqBlocks = collectJsonLdData(tree).filter(
        d => d['@type'] === 'FAQPage'
    );
    expect(faqBlocks, 'FAQPage JSON-LD는 한 벌이어야 한다').toHaveLength(1);
    const faqJsonLd = faqBlocks[0];

    const entities = faqJsonLd?.mainEntity as FaqQuestionNode[];
    expect(entities).toHaveLength(items.length);
    items.forEach((item, index) => {
        expect(entities[index].name).toBe(item.question);
        expect(entities[index].acceptedAnswer.text).toBe(item.answer);
    });
}

/**
 * 종목 탭용 가드 — 화면 FAQ도, FAQPage 구조화데이터도 **없어야** 한다.
 *
 * 2026-09-17에 마크업을 먼저 뺐고(FAQ 리치 결과는 2023-08부터 권위 사이트 한정),
 * 2026-10-01에 화면 문답까지 걷어냈다 — 종목명만 바뀌는 템플릿이라 종목 페이지끼리의
 * 공통 문장 비율을 끌어올리던 주범이었다(`SEO_RECOVERY_2026_09.md` §10). 허브(홈·경제·
 * 공포탐욕)는 그대로 {@link expectFaqSingleSource}를 쓴다.
 */
export function expectNoFaq(tree: ReactNode): void {
    expect(
        visibleFaqs(tree),
        '종목 탭에는 화면 FAQ를 두지 않는다'
    ).toHaveLength(0);

    const faqBlocks = collectJsonLdData(tree).filter(
        d => d['@type'] === 'FAQPage'
    );
    expect(faqBlocks, '종목 탭에는 FAQPage JSON-LD를 싣지 않는다').toHaveLength(
        0
    );
}
