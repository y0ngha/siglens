import { render, screen, waitFor, within } from '@testing-library/react';
import { describe, it, expect, afterEach } from 'vitest';
import { koMessage } from '@/shared/test-utils/koMessage';
import { SnapshotSummarySection } from '../SnapshotSummarySection';

describe('SnapshotSummarySection', () => {
    it('기본 타이틀·전일 장마감 캡션·children을 렌더한다', () => {
        render(
            <SnapshotSummarySection
                displayName="Apple Inc."
                marketProfile="us-equity"
            >
                <p>본문 텍스트</p>
            </SnapshotSummarySection>
        );

        expect(
            screen.getByRole('heading', { name: '최근 분석 요약' })
        ).toBeInTheDocument();
        expect(screen.getByText(/전일 장마감 기준/)).toBeInTheDocument();
        expect(screen.getByText('본문 텍스트')).toBeInTheDocument();
    });

    it('title prop이 있으면 기본 타이틀 대신 사용한다', () => {
        render(
            <SnapshotSummarySection
                title="커스텀 타이틀"
                displayName="Apple Inc."
                marketProfile="us-equity"
            >
                <p>본문</p>
            </SnapshotSummarySection>
        );

        expect(
            screen.getByRole('heading', { name: '커스텀 타이틀' })
        ).toBeInTheDocument();
        expect(
            screen.queryByRole('heading', { name: '최근 분석 요약' })
        ).not.toBeInTheDocument();
    });

    it('displayName을 캡션에 노출한다', () => {
        render(
            <SnapshotSummarySection
                displayName="Apple Inc."
                marketProfile="us-equity"
            >
                <p>본문</p>
            </SnapshotSummarySection>
        );

        expect(screen.getByText(/Apple Inc\./)).toBeInTheDocument();
    });

    // audit fix FIX 4: 카드 셸은 제품의 우세 패턴인 `SURFACE_CARD` + `p-6`을 따른다
    // — 이전 소수 패턴(표면 없는 `bg-secondary-800 p-4`)으로의 회귀 가드.
    //
    // 2026-08 리디자인에서 반경이 3단계로 통일돼(`rounded-lg` 하나로 수렴)
    // 두 패턴을 반경으로는 더 이상 구분할 수 없다. 2026-10에는 카드 경계선이
    // `.surface-raised` 면으로 바뀌었으므로 **카드 면 클래스와 패딩 크기**로 가린다.
    it('제품 우세 카드 셸 패턴을 사용한다(FIX 4)', () => {
        const { container } = render(
            <SnapshotSummarySection
                displayName="Apple Inc."
                marketProfile="us-equity"
            >
                <p>본문</p>
            </SnapshotSummarySection>
        );

        const section = container.querySelector('section');
        // 토큰으로 본다 — `border`는 `border-transparent`의 부분 문자열이기도 하다.
        expect(section).toHaveClass(
            'surface-raised',
            'rounded-lg',
            'border',
            'p-6'
        );
        /* 부분 문자열이 아니라 클래스 토큰으로 비교한다 — `gap-4`가 `p-4`를
           부분 문자열로 포함해 substring 단언은 항상 실패한다. */
        expect(section?.className.split(/\s+/)).not.toContain('p-4');
    });

    // audit fix FIX 5: h2는 h3(각 렌더러 내부, text-secondary-200/text-sm)보다
    // 밝고 큰 톤이어야 한다 — 이전엔 h2가 text-secondary-200/text-sm이라 h3와
    // 동일 톤(역전)이었다. 다른 카드 h2 컨벤션과 동일하게 맞춘다.
    it('제품 우세 h2 헤딩 톤(text-lg font-semibold tracking-tight)을 사용한다(FIX 5)', () => {
        render(
            <SnapshotSummarySection
                displayName="Apple Inc."
                marketProfile="us-equity"
            >
                <p>본문</p>
            </SnapshotSummarySection>
        );

        const heading = screen.getByRole('heading', { name: '최근 분석 요약' });
        expect(heading.className).toContain('text-secondary-100');
        expect(heading.className).toContain('text-lg');
        expect(heading.className).toContain('font-semibold');
        expect(heading.className).toContain('tracking-tight');
        expect(heading.className).not.toContain('text-sm');
    });
});

describe('SnapshotSummarySection — 기준일 표기', () => {
    it('asOf가 있으면 "지난 AI 분석" 배지와 실제 기준일 캡션을 렌더한다', () => {
        render(
            <SnapshotSummarySection
                displayName="Apple Inc."
                marketProfile="us-equity"
                asOf={new Date('2026-07-31T21:00:00Z')}
            >
                <p>본문</p>
            </SnapshotSummarySection>
        );

        expect(screen.getByText('지난 AI 분석')).toBeInTheDocument();
        expect(
            screen.getByText(/2026년 7월 31일 미국 장마감 기준/)
        ).toBeInTheDocument();
    });

    it('제목과 "지난 AI 분석" 배지 사이에 실제 공백이 있다', () => {
        const { container } = render(
            <SnapshotSummarySection
                displayName="Apple Inc."
                marketProfile="us-equity"
                asOf={new Date('2026-07-31T21:00:00Z')}
            >
                <p>본문</p>
            </SnapshotSummarySection>
        );

        expect(container.textContent).toContain('최근 분석 요약 지난 AI 분석');
    });

    it('기준일 캡션은 기계가 읽는 시각을 단 <time dateTime>이다', () => {
        render(
            <SnapshotSummarySection
                displayName="Apple Inc."
                marketProfile="us-equity"
                asOf={new Date('2026-07-31T21:00:00Z')}
            >
                <p>본문</p>
            </SnapshotSummarySection>
        );

        const time = screen.getByText(/2026년 7월 31일 미국 장마감 기준/);
        expect(time.tagName).toBe('TIME');
        // 값은 `resolveSnapshotAsOf`가 고른 기준 시각(ISO 8601)이다 — 형식만 고정한다.
        expect(time.getAttribute('dateTime')).toMatch(
            /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/
        );
    });

    // C5(감사): 이전에는 1일 전 케이스와 완전히 같은 날짜(2026-07-31T21:00:00Z)를
    // 재사용해 "7일 된 스냅샷"이라는 제목이 실제로는 아무것도 검증하지 않았다.
    // 서로 다른 age의 두 스냅샷을 각각 렌더해, 둘 다 "전일"이 아니라 각자의
    // 실제 기준일을 렌더하는지 확인한다.
    it.each([
        {
            label: '1일 된 스냅샷',
            asOf: new Date('2026-07-31T21:00:00Z'),
            expectedDate: '2026년 7월 31일',
        },
        {
            label: '6일 23시간 된 스냅샷',
            asOf: new Date('2026-07-24T21:00:00Z'),
            expectedDate: '2026년 7월 24일',
        },
    ])(
        'asOf가 있으면 "전일" 고정 문구 대신 자신의 실제 기준일을 렌더한다 — $label',
        ({ asOf, expectedDate }) => {
            render(
                <SnapshotSummarySection
                    displayName="Apple Inc."
                    marketProfile="us-equity"
                    asOf={asOf}
                >
                    <p>본문</p>
                </SnapshotSummarySection>
            );

            expect(
                screen.queryByText(/전일 장마감 기준/)
            ).not.toBeInTheDocument();
            expect(
                screen.getByText(new RegExp(`${expectedDate} 미국 장마감 기준`))
            ).toBeInTheDocument();
        }
    );

    it('asOf가 없으면 기존 캡션으로 폴백한다', () => {
        render(
            <SnapshotSummarySection
                displayName="Apple Inc."
                marketProfile="us-equity"
            >
                <p>본문</p>
            </SnapshotSummarySection>
        );

        expect(screen.getByText(/전일 장마감 기준/)).toBeInTheDocument();
        expect(screen.queryByText('지난 AI 분석')).not.toBeInTheDocument();
    });
});

/**
 * SEO 감사(2026-08-18): 이전에는 `marketProfile`이 없어 캡션이 항상
 * "미국 장마감 기준"이었다 — 한국 주식·크립토 페이지도 미국 장마감을 자처했다.
 * us-equity 커버리지는 위 두 describe가 이미 촘촘히 맡고 있으므로, 여기서는
 * kr-equity·crypto가 각자의 캡션 문구로 갈리는지만 겨냥한다.
 */
describe('SnapshotSummarySection — 시장별 캡션(kr-equity/crypto)', () => {
    it('kr-equity는 asOf가 있으면 "국내 장마감 기준"을 렌더한다', () => {
        render(
            <SnapshotSummarySection
                displayName="삼성전자"
                marketProfile="kr-equity"
                asOf={new Date('2026-08-14T07:30:00Z')}
            >
                <p>본문</p>
            </SnapshotSummarySection>
        );

        expect(
            screen.getByText(/2026년 8월 14일 국내 장마감 기준/)
        ).toBeInTheDocument();
        expect(screen.queryByText(/미국 장마감 기준/)).not.toBeInTheDocument();
    });

    it('kr-equity는 asOf가 없으면 "전일 국내 장마감 기준"으로 폴백한다', () => {
        render(
            <SnapshotSummarySection
                displayName="삼성전자"
                marketProfile="kr-equity"
            >
                <p>본문</p>
            </SnapshotSummarySection>
        );

        expect(screen.getByText(/전일 국내 장마감 기준/)).toBeInTheDocument();
    });

    it('crypto는 asOf가 있으면 "UTC 시세 기준"을 렌더한다 — "장마감"을 쓰지 않는다', () => {
        render(
            <SnapshotSummarySection
                displayName="비트코인"
                marketProfile="crypto"
                asOf={new Date('2026-08-14T00:00:00Z')}
            >
                <p>본문</p>
            </SnapshotSummarySection>
        );

        expect(
            screen.getByText(/2026년 8월 14일 00:00 UTC 시세 기준/)
        ).toBeInTheDocument();
        expect(screen.queryByText(/장마감/)).not.toBeInTheDocument();
    });

    it('basis(content)의 analyzedAt이 있으면 generatedAt이 아니라 그 데이터 기준 세션 날짜를 표기한다 — KR', () => {
        render(
            <SnapshotSummarySection
                displayName="삼성전자"
                marketProfile="kr-equity"
                asOf={new Date('2026-10-05T22:00:00Z')}
                basis={{
                    barTimeMs: null,
                    analyzedAtMs: Date.parse('2026-10-02T02:00:00.000Z'),
                    close: null,
                }}
            >
                <p>본문</p>
            </SnapshotSummarySection>
        );

        expect(
            screen.getByText(/2026년 10월 1일 국내 장마감 기준/)
        ).toBeInTheDocument();
    });

    it('basis의 dataAsOf.barTime이 analyzedAt보다 우선한다 — US', () => {
        render(
            <SnapshotSummarySection
                displayName="Apple Inc."
                marketProfile="us-equity"
                asOf={new Date('2026-10-05T22:00:00Z')}
                basis={{
                    barTimeMs: Date.parse('2026-10-02T00:00:00Z'),
                    analyzedAtMs: Date.parse('2026-10-05T21:30:00.000Z'),
                    close: 100,
                }}
            >
                <p>본문</p>
            </SnapshotSummarySection>
        );

        expect(
            screen.getByText(/2026년 10월 2일 미국 장마감 기준/)
        ).toBeInTheDocument();
    });

    it('크립토는 basis의 analyzedAt 시각(UTC)까지 표기한다', () => {
        render(
            <SnapshotSummarySection
                displayName="비트코인"
                marketProfile="crypto"
                asOf={new Date('2026-10-05T22:00:00Z')}
                basis={{
                    barTimeMs: null,
                    analyzedAtMs: Date.parse('2026-10-05T09:00:00.000Z'),
                    close: null,
                }}
            >
                <p>본문</p>
            </SnapshotSummarySection>
        );

        expect(
            screen.getByText(/2026년 10월 5일 09:00 UTC 시세 기준/)
        ).toBeInTheDocument();
    });

    it('basis에 기준 시각이 하나도 없으면 asOf(generatedAt)로 폴백한다', () => {
        render(
            <SnapshotSummarySection
                displayName="Apple Inc."
                marketProfile="us-equity"
                asOf={new Date('2026-07-31T21:00:00Z')}
                basis={{ barTimeMs: null, analyzedAtMs: null, close: null }}
            >
                <p>본문</p>
            </SnapshotSummarySection>
        );

        expect(
            screen.getByText(/2026년 7월 31일 미국 장마감 기준/)
        ).toBeInTheDocument();
    });

    it('crypto는 asOf가 없으면 "전일 UTC 자정 기준"으로 폴백한다', () => {
        render(
            <SnapshotSummarySection
                displayName="비트코인"
                marketProfile="crypto"
            >
                <p>본문</p>
            </SnapshotSummarySection>
        );

        expect(screen.getByText(/전일 UTC 자정 기준/)).toBeInTheDocument();
    });
});

describe('SnapshotSummarySection — Invalid Date (A1)', () => {
    it('asOf가 Invalid Date이면 throw하지 않고 고정 캡션으로 폴백하며 배지도 렌더하지 않는다', () => {
        expect(() =>
            render(
                <SnapshotSummarySection
                    displayName="Apple Inc."
                    marketProfile="us-equity"
                    asOf={new Date(NaN)}
                >
                    <p>본문</p>
                </SnapshotSummarySection>
            )
        ).not.toThrow();

        expect(screen.getByText(/전일 장마감 기준/)).toBeInTheDocument();
        expect(screen.queryByText('지난 AI 분석')).not.toBeInTheDocument();
    });
});

/**
 * 이 셸은 크롤러에게 본문을 실어 보내는 자리다. 평이화가 있으면 그것을, 없으면
 * 원문을 낸다 — 어느 쪽이든 **비어 있으면 안 된다**.
 */
describe('평이화 연동', () => {
    afterEach(() => {
        delete document.documentElement.dataset.analysisView;
    });

    it('평이화가 있으면 평이화를 렌더한다', () => {
        render(
            <SnapshotSummarySection
                displayName="Apple Inc."
                marketProfile="us-equity"
                plain="애플 주가는 지금 오르는 흐름입니다."
            >
                <p>전문 원문</p>
            </SnapshotSummarySection>
        );

        expect(
            screen.getByText('애플 주가는 지금 오르는 흐름입니다.')
        ).toBeInTheDocument();
        // 원문은 지우지 않고 닫힌 `<details>` 안에 남긴다(SSR HTML에 실리는 크롤 본문).
        const raw = screen.getByText('전문 원문');
        const disclosure = raw.closest('details');
        expect(disclosure).not.toBeNull();
        expect(disclosure?.open).toBe(false);
    });

    it('평이화가 없으면 원문을 렌더한다', () => {
        render(
            <SnapshotSummarySection
                displayName="Apple Inc."
                marketProfile="us-equity"
                plain={null}
            >
                <p>전문 원문</p>
            </SnapshotSummarySection>
        );

        expect(screen.getByText('전문 원문')).toBeInTheDocument();
        expect(screen.queryByRole('radiogroup')).toBeNull();
    });

    /**
     * 차트 탭은 라이브 위젯이 토글을 소유한다. 여기서 또 그리면 한 화면에
     * 쉽게보기가 둘이 된다. 대신 표식을 달아 라이브 평이화가 뜨면 숨는다.
     */
    it('duplicatesLiveWidget이면 토글 없이 표식만 단다', () => {
        const { container } = render(
            <SnapshotSummarySection
                displayName="Apple Inc."
                marketProfile="us-equity"
                plain="애플 주가는 지금 오르는 흐름입니다."
                duplicatesLiveWidget
            >
                <p>전문 원문</p>
            </SnapshotSummarySection>
        );

        expect(screen.queryByRole('radiogroup')).toBeNull();
        expect(container.querySelector('[data-snapshot-prose]')).not.toBeNull();
        // 토글이 없어도 본문은 평이화다 — 봇이 받는 텍스트가 이것이다.
        expect(
            screen.getByText('애플 주가는 지금 오르는 흐름입니다.')
        ).toBeInTheDocument();
    });

    /**
     * 표식은 라이브 위젯의 평이화만 세운다. 이 섹션의 스위치가 세우면 자기 자신을
     * 숨겨, 라이브 위젯에 서사가 없을 때 쉽게보기 화면이 통째로 빈다(2026-09-14 제보).
     */
    it('duplicatesLiveWidget이면 쉽게보기여도 스스로 숨기는 표식을 세우지 않는다', () => {
        render(
            <SnapshotSummarySection
                displayName="Apple Inc."
                marketProfile="us-equity"
                plain="애플 주가는 지금 오르는 흐름입니다."
                duplicatesLiveWidget
            >
                <p>전문 원문</p>
            </SnapshotSummarySection>
        );

        expect(document.documentElement.dataset.analysisView).toBeUndefined();
    });

    it('일반 탭에는 표식을 달지 않는다 — 스스로 숨으면 안 된다', () => {
        const { container } = render(
            <SnapshotSummarySection
                displayName="Apple Inc."
                marketProfile="us-equity"
                plain="애플 주가는 지금 오르는 흐름입니다."
            >
                <p>전문 원문</p>
            </SnapshotSummarySection>
        );

        expect(container.querySelector('[data-snapshot-prose]')).toBeNull();
        expect(screen.getByRole('radiogroup')).toBeInTheDocument();
    });

    /**
     * 라이브 분석이 뜨면 이 섹션을 **감추지 않고 접는다**.
     *
     * 예전에는 `[data-analysis-view='plain'] [data-snapshot-prose]`가
     * `display: none`이었다. 그 섹션은 2026-07 thin 콘텐츠 절벽 대응으로 넣은
     * SEO 자산인데, 구글은 `display:none` 텍스트를 감가하고 접힌 아코디언 안의
     * 텍스트는 동등하게 취급한다. 그래서 텍스트가 **DOM에 그대로 남아 있는지**가
     * 이 묶음의 핵심 단언이다 — 접힘 여부가 아니라.
     */
    describe('지난 AI 분석 접기(아코디언)', () => {
        afterEach(() => {
            delete document.documentElement.dataset.analysisView;
        });

        const renderChartTab = () =>
            render(
                <SnapshotSummarySection
                    displayName="Apple Inc."
                    marketProfile="us-equity"
                    asOf={new Date('2026-09-16T20:00:00Z')}
                    plain="애플 주가는 지금 오르는 흐름입니다."
                    duplicatesLiveWidget
                >
                    <p>전문 원문</p>
                </SnapshotSummarySection>
            );

        const detailsOf = (container: HTMLElement) => {
            const details = container.querySelector('details');
            expect(details).not.toBeNull();
            return details as HTMLDetailsElement;
        };

        it('라이브 분석이 없으면 펼쳐진 채로 렌더된다 (SSR·JS 미실행과 동일)', () => {
            const { container } = renderChartTab();

            expect(detailsOf(container).open).toBe(true);
            expect(
                screen.getByText('애플 주가는 지금 오르는 흐름입니다.')
            ).toBeInTheDocument();
        });

        it('라이브 분석이 떠 있으면 접히지만 본문은 DOM에 남는다', async () => {
            document.documentElement.dataset.analysisView = 'plain';

            const { container } = renderChartTab();

            await waitFor(() => expect(detailsOf(container).open).toBe(false));
            // display:none이 아니라 접기다 — 텍스트는 그대로 색인 대상이다.
            expect(
                screen.getByText('애플 주가는 지금 오르는 흐름입니다.')
            ).toBeInTheDocument();
        });

        it('렌더 이후에 라이브 분석이 떠도 접힌다 (표식 변화를 관찰한다)', async () => {
            const { container } = renderChartTab();
            expect(detailsOf(container).open).toBe(true);

            document.documentElement.dataset.analysisView = 'plain';

            await waitFor(() => expect(detailsOf(container).open).toBe(false));
        });

        it('summary가 "지난 AI 분석 보기 · 기준일 캡션"을 읽는다', () => {
            renderChartTab();

            const summary = screen.getByText(/지난 AI 분석 보기/);
            expect(summary.tagName).toBe('SUMMARY');
            expect(summary).toHaveTextContent('Apple Inc.');
            expect(summary).toHaveTextContent('미국 장마감 기준');
        });

        it('일반 탭은 라이브 위젯용 접기를 두지 않는다 — 원문 접기 하나만 있다', () => {
            const { container } = render(
                <SnapshotSummarySection
                    displayName="Apple Inc."
                    marketProfile="us-equity"
                    plain="애플 주가는 지금 오르는 흐름입니다."
                >
                    <p>전문 원문</p>
                </SnapshotSummarySection>
            );

            expect(container.querySelector('[data-snapshot-prose]')).toBeNull();
            const disclosures = container.querySelectorAll('details');
            expect(disclosures).toHaveLength(1);
            expect(disclosures[0]?.querySelector('summary')).toHaveTextContent(
                koMessage('widgets.analysis.viewToggle.rawDisclosure')
            );
        });
    });

    /**
     * 출처 고지(`AnalysisProvenanceNote`)는 이 셸이 **한 번만** 그린다. 일곱 개 산문
     * 렌더러가 전부 이 셸을 감싸므로, 렌더러에 따로 넣었다면 이 단언이 둘을 세거나
     * (이중 렌더) 하나도 못 센다(누락).
     */
    describe('출처 고지', () => {
        afterEach(() => {
            delete document.documentElement.dataset.analysisView;
        });

        it('정확히 한 번 렌더되고, 시장별 데이터 출처를 밝힌다', () => {
            render(
                <SnapshotSummarySection
                    displayName="삼성전자"
                    marketProfile="kr-equity"
                >
                    <p>본문</p>
                </SnapshotSummarySection>
            );

            expect(
                screen.getAllByText(/AI가 문장으로 정리한 글이에요/)
            ).toHaveLength(1);
            expect(
                screen.getByText(
                    /데이터: 시세 Yahoo Finance, 뉴스 네이버 뉴스 검색 등\./
                )
            ).toBeInTheDocument();
            expect(
                screen.getByRole('link', {
                    name: koMessage(
                        'views.symbol.AnalysisProvenanceNote.methodLink'
                    ),
                })
            ).toHaveAttribute('href', '/methodology#ai');
        });

        it('본문(children) 뒤에 온다 — 산문에 딸린 고지다', () => {
            render(
                <SnapshotSummarySection
                    displayName="Apple Inc."
                    marketProfile="us-equity"
                >
                    <p>본문 텍스트</p>
                </SnapshotSummarySection>
            );

            const body = screen.getByText('본문 텍스트');
            const note = screen.getByText(/AI가 문장으로 정리한 글이에요/);
            expect(
                body.compareDocumentPosition(note) &
                    Node.DOCUMENT_POSITION_FOLLOWING
            ).toBeTruthy();
        });

        it('duplicatesLiveWidget이면 접히는 <details> 안에 들어간다', () => {
            const { container } = render(
                <SnapshotSummarySection
                    displayName="Apple Inc."
                    marketProfile="us-equity"
                    plain="애플 주가는 지금 오르는 흐름입니다."
                    duplicatesLiveWidget
                >
                    <p>전문 원문</p>
                </SnapshotSummarySection>
            );

            const details = container.querySelector('details')!;
            expect(
                within(details).getAllByText(/AI가 문장으로 정리한 글이에요/)
            ).toHaveLength(1);
            expect(
                screen.getAllByText(/AI가 문장으로 정리한 글이에요/)
            ).toHaveLength(1);
        });

        it('쉽게보기 토글이 있어도 고지는 하나다', () => {
            render(
                <SnapshotSummarySection
                    displayName="Apple Inc."
                    marketProfile="crypto"
                    plain="비트코인은 지금 오르는 흐름입니다."
                >
                    <p>전문 원문</p>
                </SnapshotSummarySection>
            );

            expect(screen.getByRole('radiogroup')).toBeInTheDocument();
            expect(
                screen.getAllByText(/AI가 문장으로 정리한 글이에요/)
            ).toHaveLength(1);
        });
    });
});
