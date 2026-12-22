import { fireEvent, render, screen } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { describe, expect, it, vi } from 'vitest';
import messages from '../../../../messages/ko.json';
import { PlainAnalysisView } from '../PlainAnalysisView';

function renderView(
    props: Partial<Parameters<typeof PlainAnalysisView>[0]> = {}
) {
    return render(
        <NextIntlClientProvider locale="ko" messages={messages}>
            <PlainAnalysisView
                text="첫 문단입니다.\n\n둘째 문단입니다."
                hasLockedDetails={false}
                onShowRaw={vi.fn()}
                {...props}
            />
        </NextIntlClientProvider>
    );
}

describe('PlainAnalysisView', () => {
    it('빈 줄 기준으로 문단을 나눠 렌더한다', () => {
        renderView({ text: '첫 문단입니다.\n\n둘째 문단입니다.' });
        expect(screen.getByText('첫 문단입니다.')).toBeInTheDocument();
        expect(screen.getByText('둘째 문단입니다.')).toBeInTheDocument();
    });

    it('내용이 공백뿐이면 아무것도 렌더하지 않는다', () => {
        const { container } = renderView({ text: '   \n\n  ' });
        expect(container).toBeEmptyDOMElement();
    });

    /**
     * 원본 뷰는 필드별 잠금 카드로 이걸 표현하지만 쉽게보기에는 카드가 없다.
     * 안내를 빠뜨리면 무료 사용자는 잠긴 항목이 있다는 사실 자체를 알 수 없다.
     */
    it('잠긴 정보가 있으면 안내를 붙인다', () => {
        renderView({ hasLockedDetails: true });
        expect(
            screen.getByText(messages.widgets.analysis.viewToggle.lockedNotice)
        ).toBeInTheDocument();
    });

    it('잠긴 정보가 있으면 안내 옆에 가입 링크를 둔다', () => {
        renderView({ hasLockedDetails: true });
        expect(
            screen.getByRole('link', {
                name: messages.widgets.analysis.viewToggle.lockedCta,
            })
        ).toBeInTheDocument();
    });

    /**
     * 종목 화면의 비회원은 위쪽 "한눈에 보기" 카드가 채움 가입 버튼을 이미 들고 있다. 여기서 또 가입을 권하면
     * 한 화면에 가입 요청이 겹친다(DESIGN.md#DS-20). 잠긴 항목이 있다는 안내 문장은 남는다.
     */
    it('hideSignupCta면 가입 링크를 빼고 안내 문장만 남긴다', () => {
        renderView({ hasLockedDetails: true, hideSignupCta: true });
        expect(
            screen.getByText(messages.widgets.analysis.viewToggle.lockedNotice)
        ).toBeInTheDocument();
        expect(
            screen.queryByRole('link', {
                name: messages.widgets.analysis.viewToggle.lockedCta,
            })
        ).not.toBeInTheDocument();
    });

    it('잠금 안내 상자는 누를 수 없으므로 경계선을 두지 않는다', () => {
        renderView({ hasLockedDetails: true });
        const box = screen.getByText(
            messages.widgets.analysis.viewToggle.lockedNotice
        ).parentElement;
        expect(box?.className).not.toMatch(/\bborder\b/);
    });

    it('잠긴 정보가 없으면 안내를 붙이지 않는다', () => {
        renderView({ hasLockedDetails: false });
        expect(
            screen.queryByText(
                messages.widgets.analysis.viewToggle.lockedNotice
            )
        ).not.toBeInTheDocument();
    });

    it('CTA를 누르면 원본 전환 콜백이 불린다', () => {
        const onShowRaw = vi.fn();
        renderView({ onShowRaw });
        fireEvent.click(
            screen.getByRole('button', {
                name: messages.widgets.analysis.viewToggle.cta,
            })
        );
        expect(onShowRaw).toHaveBeenCalledOnce();
    });

    /** 프롬프트가 마크다운을 금지한다. 렌더러를 끼우면 규칙 위반이 가려진다. */
    it('마크다운을 해석하지 않는다', () => {
        renderView({ text: `**굵게** 표시되면 안 됩니다.${'가'.repeat(5)}` });
        expect(screen.getByText(/\*\*굵게\*\*/)).toBeInTheDocument();
    });

    describe('긴 글 접기', () => {
        const LONG = '첫 문단입니다.\n\n둘째 문단입니다.\n\n셋째 문단입니다.';
        const label = messages.widgets.analysis.viewToggle.fullText;

        it('foldRest면 첫 문단만 펼치고 나머지는 "글 전체 보기"로 접는다', () => {
            renderView({ text: LONG, foldRest: true });

            const details = screen.getByText(label).closest('details');
            expect(details).not.toHaveAttribute('open');
            expect(details).toHaveTextContent('둘째 문단입니다.');
            expect(details).toHaveTextContent('셋째 문단입니다.');
            expect(details).not.toHaveTextContent('첫 문단입니다.');
            expect(screen.getByText('첫 문단입니다.')).toBeInTheDocument();
        });

        it('두 문단 이하의 글은 접지 않는다', () => {
            renderView({
                text: '첫 문단입니다.\n\n둘째 문단입니다.',
                foldRest: true,
            });
            expect(screen.queryByText(label)).not.toBeInTheDocument();
            expect(screen.getByText('둘째 문단입니다.')).toBeInTheDocument();
        });

        it('foldRest를 주지 않으면 긴 글도 그대로 펼친다', () => {
            renderView({ text: LONG });
            expect(screen.queryByText(label)).not.toBeInTheDocument();
        });
    });

    it('주제별로 나눈 글을 주면 문단 대신 주제 목록을 그린다', () => {
        renderView({
            text: '첫 문단입니다.\n\n둘째 문단입니다.',
            sections: [
                { id: 'news', title: '뉴스', paragraphs: ['소식이 있습니다.'] },
            ],
        });

        expect(
            screen.getByRole('heading', { name: '뉴스', level: 3 })
        ).toBeInTheDocument();
        expect(screen.queryByText('첫 문단입니다.')).not.toBeInTheDocument();
    });
});
