import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AnalysisSignupNudgeModal } from '@/features/analysis-nudge/ui/AnalysisSignupNudgeModal';
import { koMessage } from '@/shared/test-utils/koMessage';

// 기능 이름은 이제 `features.reasoning-toggle.a11y.featureLabel` 키다 —
// 예전엔 모듈 상수라 `/en`의 토글이 영어 UI 안에서 `상세 분석`을 렌더했다.
const REASONING_FEATURE_LABEL = koMessage(
    'features.reasoning-toggle.a11y.featureLabel'
);

vi.mock('next/link', () => ({
    default: ({
        href,
        children,
        ...rest
    }: {
        href: string;
        children: React.ReactNode;
        [key: string]: unknown;
    }) => (
        <a href={href} {...rest}>
            {children}
        </a>
    ),
}));

vi.mock('@/shared/hooks/useEscapeKey', () => ({
    useEscapeKey: vi.fn(),
}));

vi.mock('@/shared/hooks/useFocusTrap', () => ({
    useFocusTrap: vi.fn(),
}));

const track = vi.hoisted(() => vi.fn());
vi.mock('@/shared/lib/funnel/trackFunnelEvent', () => ({
    trackFunnelEvent: track,
}));

describe('AnalysisSignupNudgeModal', () => {
    it('renders the nudge title and body copy', () => {
        render(
            <AnalysisSignupNudgeModal
                kind="reasoning_toggle"
                variant="reasoning"
                onClose={vi.fn()}
            />
        );
        expect(
            screen.getByText(
                koMessage(
                    'features.analysis-nudge.AnalysisSignupNudgeModal.84ff73'
                )
            )
        ).toBeInTheDocument();
        expect(
            screen.getByText(
                new RegExp(
                    `회원가입하면 '${REASONING_FEATURE_LABEL}'을 켜고 더 자세한 분석 리포트를 받을 수 있어요\\.`
                )
            )
        ).toBeInTheDocument();
    });

    it('emailReport 문구는 메일 리포트를 알리고 상세 분석 문구는 싣지 않는다', () => {
        render(
            <AnalysisSignupNudgeModal
                kind="anon_auto"
                variant="emailReport"
                onClose={vi.fn()}
            />
        );
        expect(
            screen.getByRole('heading', {
                name: koMessage(
                    'features.analysis-nudge.AnalysisSignupNudgeModal.3dc0b0'
                ),
            })
        ).toBeInTheDocument();
        expect(
            screen.getByText(/고른 요일과 시각에 일봉 차트/)
        ).toBeInTheDocument();
        expect(
            screen.queryByText(
                koMessage(
                    'features.analysis-nudge.AnalysisSignupNudgeModal.84ff73'
                )
            )
        ).not.toBeInTheDocument();
        expect(
            screen.getByRole('link', {
                name: koMessage(
                    'features.analysis-nudge.AnalysisSignupNudgeModal.2b8afd'
                ),
            })
        ).toHaveAttribute('href', '/signup');
    });

    it('timeframe 문구는 시간 프레임을 알리고 샘플 메일 링크는 싣지 않는다', () => {
        render(
            <AnalysisSignupNudgeModal
                kind="timeframe_nudge"
                variant="timeframe"
                onClose={vi.fn()}
            />
        );
        expect(
            screen.getByRole('heading', {
                name: koMessage(
                    'features.analysis-nudge.AnalysisSignupNudgeModal.timeframeTitle'
                ),
            })
        ).toBeInTheDocument();
        expect(screen.getByText(/5분봉부터 주봉까지/)).toBeInTheDocument();
        expect(
            screen.queryByRole('link', {
                name: koMessage(
                    'features.analysis-nudge.AnalysisSignupNudgeModal.d7bbf8'
                ),
            })
        ).not.toBeInTheDocument();
        // 봉 주기 넛지는 "무료"를 CTA에도 싣는다. 두 버튼 모두 누를 높이 44px다.
        const cta = screen.getByRole('link', {
            name: koMessage(
                'features.analysis-nudge.AnalysisSignupNudgeModal.timeframeCta'
            ),
        });
        expect(cta).toHaveClass('min-h-11');
        expect(screen.getByRole('button', { name: '닫기' })).toHaveClass(
            'min-h-11'
        );
    });

    it('timeframe 넛지의 가입 클릭은 variant 없이 kind만 기록한다', async () => {
        track.mockClear();
        render(
            <AnalysisSignupNudgeModal
                kind="timeframe_nudge"
                variant="timeframe"
                onClose={vi.fn()}
            />
        );
        await userEvent.setup().click(
            screen.getByRole('link', {
                name: koMessage(
                    'features.analysis-nudge.AnalysisSignupNudgeModal.timeframeCta'
                ),
            })
        );
        expect(track).toHaveBeenCalledWith('nudge_clicked', {
            kind: 'timeframe_nudge',
            cta: 'signup',
        });
    });

    it('emailReport 문구는 가입 CTA 아래에 샘플 메일 보기 링크를 둔다', () => {
        render(
            <AnalysisSignupNudgeModal
                kind="anon_auto"
                variant="emailReport"
                onClose={vi.fn()}
            />
        );
        const links = screen.getAllByRole('link');
        expect(links.map(l => l.getAttribute('href'))).toEqual([
            '/signup',
            '/email-report/sample',
        ]);
        expect(
            screen.getByRole('link', {
                name: koMessage(
                    'features.analysis-nudge.AnalysisSignupNudgeModal.d7bbf8'
                ),
            })
        ).toHaveAttribute('href', '/email-report/sample');
    });

    it('샘플 메일 링크를 누르면 모달을 닫고 가입 퍼널 이벤트는 남기지 않는다', async () => {
        const onClose = vi.fn();
        track.mockClear();
        render(
            <AnalysisSignupNudgeModal
                kind="anon_auto"
                variant="emailReport"
                onClose={onClose}
            />
        );
        await userEvent.setup().click(
            screen.getByRole('link', {
                name: koMessage(
                    'features.analysis-nudge.AnalysisSignupNudgeModal.d7bbf8'
                ),
            })
        );
        expect(onClose).toHaveBeenCalledTimes(1);
        expect(track).not.toHaveBeenCalledWith(
            'nudge_clicked',
            expect.anything()
        );
    });

    it('상세 분석 문구에는 샘플 메일 링크가 없다', () => {
        render(
            <AnalysisSignupNudgeModal
                kind="reasoning_toggle"
                variant="reasoning"
                onClose={vi.fn()}
            />
        );
        expect(
            screen.queryByRole('link', {
                name: koMessage(
                    'features.analysis-nudge.AnalysisSignupNudgeModal.d7bbf8'
                ),
            })
        ).not.toBeInTheDocument();
    });

    it('renders the signup CTA linking to /signup', () => {
        render(
            <AnalysisSignupNudgeModal
                kind="reasoning_toggle"
                variant="reasoning"
                onClose={vi.fn()}
            />
        );
        expect(
            screen.getByRole('link', {
                name: koMessage(
                    'features.analysis-nudge.AnalysisSignupNudgeModal.2b8afd'
                ),
            })
        ).toHaveAttribute('href', '/signup');
    });

    it('has dialog a11y attributes', () => {
        render(
            <AnalysisSignupNudgeModal
                kind="reasoning_toggle"
                variant="reasoning"
                onClose={vi.fn()}
            />
        );
        const dialog = screen.getByRole('dialog');
        expect(dialog).toHaveAttribute(
            'aria-labelledby',
            'analysis-signup-nudge-title'
        );
    });

    it('calls onClose when the close button is clicked', async () => {
        const onClose = vi.fn();
        render(
            <AnalysisSignupNudgeModal
                kind="reasoning_toggle"
                variant="reasoning"
                onClose={onClose}
            />
        );
        const user = userEvent.setup();
        await user.click(screen.getByText('닫기'));
        expect(onClose).toHaveBeenCalledTimes(1);
    });

    it('calls onClose when the signup CTA is clicked (dismisses the modal on navigation)', async () => {
        const onClose = vi.fn();
        render(
            <AnalysisSignupNudgeModal
                kind="reasoning_toggle"
                variant="reasoning"
                onClose={onClose}
            />
        );
        const user = userEvent.setup();
        await user.click(
            screen.getByRole('link', {
                name: koMessage(
                    'features.analysis-nudge.AnalysisSignupNudgeModal.2b8afd'
                ),
            })
        );
        expect(onClose).toHaveBeenCalledTimes(1);
    });

    it('calls onClose when the backdrop is clicked', async () => {
        const onClose = vi.fn();
        render(
            <AnalysisSignupNudgeModal
                kind="reasoning_toggle"
                variant="reasoning"
                onClose={onClose}
            />
        );
        const user = userEvent.setup();
        await user.click(screen.getByTestId('modal-backdrop'));
        expect(onClose).toHaveBeenCalledTimes(1);
    });

    describe('퍼널 이벤트', () => {
        beforeEach(() => {
            track.mockReset();
        });

        it('자동 넛지로 열리면 nudge_shown{anon_auto, variant}를 한 번 보낸다', () => {
            render(
                <AnalysisSignupNudgeModal
                    kind="anon_auto"
                    variant="emailReport"
                    onClose={vi.fn()}
                />
            );
            expect(
                track.mock.calls.filter(([event]) => event === 'nudge_shown')
            ).toEqual([
                ['nudge_shown', { kind: 'anon_auto', variant: 'emailReport' }],
            ]);
        });

        it('잠긴 토글 클릭으로 열리면 variant 없이 nudge_shown{reasoning_toggle}', () => {
            render(
                <AnalysisSignupNudgeModal
                    kind="reasoning_toggle"
                    variant="reasoning"
                    onClose={vi.fn()}
                />
            );
            expect(track).toHaveBeenCalledWith('nudge_shown', {
                kind: 'reasoning_toggle',
            });
        });

        it('가입 CTA 클릭은 nudge_clicked{cta: signup}을 보낸다', async () => {
            render(
                <AnalysisSignupNudgeModal
                    kind="anon_auto"
                    variant="reasoning"
                    onClose={vi.fn()}
                />
            );
            await userEvent.setup().click(
                screen.getByRole('link', {
                    name: koMessage(
                        'features.analysis-nudge.AnalysisSignupNudgeModal.2b8afd'
                    ),
                })
            );
            expect(track).toHaveBeenCalledWith('nudge_clicked', {
                kind: 'anon_auto',
                variant: 'reasoning',
                cta: 'signup',
            });
        });

        it('닫기는 nudge_clicked를 보내지 않는다', async () => {
            render(
                <AnalysisSignupNudgeModal
                    kind="reasoning_toggle"
                    variant="reasoning"
                    onClose={vi.fn()}
                />
            );
            await userEvent.setup().click(screen.getByText('닫기'));
            expect(
                track.mock.calls.some(([event]) => event === 'nudge_clicked')
            ).toBe(false);
        });
    });
});
