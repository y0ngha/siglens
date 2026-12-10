import { render, screen, fireEvent } from '@testing-library/react';
import { ReasoningToggle } from '@/features/reasoning-toggle/ui/ReasoningToggle';
import { catalogMessage, koMessage } from '@/shared/test-utils/koMessage';
import { renderWithIntl } from '@/shared/test-utils/renderWithIntl';

// 기능 이름은 이제 `features.reasoning-toggle.a11y.featureLabel` 키다 —
// 예전엔 모듈 상수라 `/en`의 토글이 영어 UI 안에서 `상세 분석`을 렌더했다.
const REASONING_FEATURE_LABEL = koMessage(
    'features.reasoning-toggle.a11y.featureLabel'
);

vi.mock('@/shared/hooks/useEscapeKey', () => ({
    useEscapeKey: vi.fn(),
}));

vi.mock('@/shared/hooks/useOnClickOutside', () => ({
    useOnClickOutside: vi.fn(),
}));

vi.mock('@/shared/lib/tooltipPosition', () => ({
    getTooltipPosition: () => ({ top: 100, left: 200 }),
}));

const TOOLTIP_LINES = [
    'AI가 답을 내기 전에 여러 단계로 더 깊이 추론하는 기능이에요.',
    '켜면 지표, 뉴스, 시나리오를 더 꼼꼼히 따져 상세한 분석을 드려요.',
    '대신 분석에 시간이 조금 더 걸릴 수 있어요.',
];

function openTooltip() {
    fireEvent.click(
        screen.getByRole('button', {
            name: koMessage('shared.ui.InfoTooltip.9b3193'),
        })
    );
}

describe('ReasoningToggle', () => {
    it('is always rendered for non-members (canUse=false), not returning null', () => {
        const { container } = render(
            <ReasoningToggle
                checked={false}
                onChange={vi.fn()}
                canUse={false}
            />
        );
        expect(container.firstChild).not.toBeNull();
        expect(screen.getByRole('switch')).toBeDefined();
    });

    it('renders the "상세 분석" label for members', () => {
        render(
            <ReasoningToggle checked={false} onChange={vi.fn()} canUse={true} />
        );
        expect(screen.getByRole('switch')).toBeDefined();
        expect(screen.getByText(REASONING_FEATURE_LABEL)).toBeDefined();
    });

    it('renders the "상세 분석" label for non-members too', () => {
        render(
            <ReasoningToggle
                checked={false}
                onChange={vi.fn()}
                canUse={false}
            />
        );
        expect(screen.getByText(REASONING_FEATURE_LABEL)).toBeDefined();
    });

    // 잠긴 스위치는 낮춘 트랙만으로는 "꺼져 있다"로 읽힌다 — 비회원에게는 "회원 전용"을 글자로 보인다.
    it('shows a visible "회원 전용" caption only when locked', () => {
        const { rerender } = render(
            <ReasoningToggle
                checked={false}
                onChange={vi.fn()}
                canUse={false}
            />
        );
        expect(
            screen.getByText(
                koMessage(
                    'features.reasoning-toggle.ReasoningToggle.membersOnly'
                )
            )
        ).toBeInTheDocument();

        rerender(<ReasoningToggle checked={false} onChange={vi.fn()} canUse />);
        expect(
            screen.queryByText(
                koMessage(
                    'features.reasoning-toggle.ReasoningToggle.membersOnly'
                )
            )
        ).toBeNull();
    });

    it('uses the renamed aria-label for members', () => {
        render(
            <ReasoningToggle checked={false} onChange={vi.fn()} canUse={true} />
        );
        expect(screen.getByRole('switch').getAttribute('aria-label')).toBe(
            `${REASONING_FEATURE_LABEL} (추론) 토글`
        );
    });

    it('uses a gate-conveying aria-label for locked non-members', () => {
        render(
            <ReasoningToggle
                checked={false}
                onChange={vi.fn()}
                canUse={false}
            />
        );
        expect(screen.getByRole('switch').getAttribute('aria-label')).toBe(
            `${REASONING_FEATURE_LABEL}: 회원가입하면 사용할 수 있어요`
        );
    });

    it('shows an info tooltip with each explanatory sentence on its own line', () => {
        render(
            <ReasoningToggle checked={false} onChange={vi.fn()} canUse={true} />
        );
        openTooltip();
        for (const line of TOOLTIP_LINES) {
            expect(screen.getByText(line)).toBeInTheDocument();
        }
    });

    it('shows the info tooltip for non-members too', () => {
        render(
            <ReasoningToggle
                checked={false}
                onChange={vi.fn()}
                canUse={false}
            />
        );
        openTooltip();
        for (const line of TOOLTIP_LINES) {
            expect(screen.getByText(line)).toBeInTheDocument();
        }
    });

    it('no longer renders the old always/checked delay notice paragraph', () => {
        render(
            <ReasoningToggle checked={true} onChange={vi.fn()} canUse={true} />
        );
        expect(
            screen.queryByText(
                '추론을 켜면 상세 분석을 하느라 응답이 다소 지연될 수 있어요.'
            )
        ).toBeNull();
    });

    it('reflects checked=true via aria-checked for members', () => {
        render(
            <ReasoningToggle checked={true} onChange={vi.fn()} canUse={true} />
        );
        expect(screen.getByRole('switch').getAttribute('aria-checked')).toBe(
            'true'
        );
    });

    it('reflects checked=false via aria-checked for members', () => {
        render(
            <ReasoningToggle checked={false} onChange={vi.fn()} canUse={true} />
        );
        expect(screen.getByRole('switch').getAttribute('aria-checked')).toBe(
            'false'
        );
    });

    it('member: calls onChange with the toggled value on click', () => {
        const onChange = vi.fn();
        render(
            <ReasoningToggle
                checked={false}
                onChange={onChange}
                canUse={true}
            />
        );

        fireEvent.click(screen.getByRole('switch'));

        expect(onChange).toHaveBeenCalledWith(true);
    });

    it('member: a genuinely disabled switch has the native disabled attribute (out of tab order) and clicking fires nothing', () => {
        const onChange = vi.fn();
        const onLockedClick = vi.fn();
        render(
            <ReasoningToggle
                checked={false}
                onChange={onChange}
                canUse={true}
                disabled={true}
                onLockedClick={onLockedClick}
            />
        );

        const toggle = screen.getByRole('switch');
        // A genuine `disabled` (the PROP, not `locked`) is a true no-op, so it
        // carries the native `disabled` attribute — which also removes it from
        // the tab order — unlike the locked switch, which must stay focusable.
        expect(toggle).toBeDisabled();
        expect(toggle.hasAttribute('disabled')).toBe(true);

        fireEvent.click(toggle);

        expect(onChange).not.toHaveBeenCalled();
        expect(onLockedClick).not.toHaveBeenCalled();
    });

    it('non-member: switch renders locked (disabled-styled) and forced off, but NOT aria-disabled (it is still interactive)', () => {
        render(
            <ReasoningToggle
                checked={false}
                onChange={vi.fn()}
                canUse={false}
            />
        );
        const toggle = screen.getByRole('switch');
        // The locked switch stays interactive (clicking it opens the signup
        // nudge), so it must NOT report aria-disabled — that would tell
        // assistive tech the control cannot be activated.
        expect(toggle.hasAttribute('aria-disabled')).toBe(false);
        expect(toggle.getAttribute('aria-checked')).toBe('false');
        // The switch itself conveys "locked/unavailable": a muted track plus a
        // muted thumb read as disabled, while it stays clickable
        // (cursor-pointer, not cursor-not-allowed, and no native `disabled`
        // attribute) — the switch carries the locked meaning.
        //
        // The signal used to be `opacity-50` on the button. That was dropped
        // because opacity dims the element's BORDER too, and the track/thumb
        // borders are what make this switch visible at all in the light theme
        // (before them the whole control measured 1.01~1.10:1 — white thumb on
        // a white track on a near-white popover). At 50% the `border-control`
        // token fell to ~1.65:1, well under the 3:1 WCAG 1.4.11 requires of an
        // operable control — and this control IS operable when locked (the
        // click opens the signup nudge). The muted thumb carries the same
        // meaning without touching the border.
        expect(toggle.className).not.toContain('opacity-50');
        expect(toggle.className).toContain('border-border-control');
        expect(toggle.className).toContain('cursor-pointer');
        expect(toggle.hasAttribute('disabled')).toBe(false);
        const thumb = toggle.querySelector('span[aria-hidden="true"]');
        expect(thumb?.className).toContain('bg-secondary-400');
        expect(thumb?.className).not.toContain('bg-white');
    });

    it('member: a genuinely disabled (no-op) switch is natively disabled', () => {
        render(
            <ReasoningToggle
                checked={false}
                onChange={vi.fn()}
                canUse={true}
                disabled={true}
            />
        );
        const toggle = screen.getByRole('switch');
        // Unlike `locked`, a `disabled` member switch is a true no-op, so it is
        // natively disabled (announced as unavailable, out of the tab order).
        expect(toggle).toBeDisabled();
    });

    it('non-member: no standalone lock icon is rendered (the switch carries the meaning)', () => {
        const { container } = render(
            <ReasoningToggle
                checked={false}
                onChange={vi.fn()}
                canUse={false}
            />
        );
        // Only the knob is aria-hidden; there is no separate lock <svg>.
        expect(container.querySelector('svg')).toBeNull();
    });

    it('non-member: a stale checked=true prop is still forced to the OFF state (aria-checked and knob position)', () => {
        render(
            <ReasoningToggle checked={true} onChange={vi.fn()} canUse={false} />
        );
        const toggle = screen.getByRole('switch');
        expect(toggle.getAttribute('aria-checked')).toBe('false');

        const knob = toggle.querySelector('span[aria-hidden="true"]');
        expect(knob).not.toBeNull();
        expect(knob?.className).toContain('translate-x-0.5');
        expect(knob?.className).not.toContain('translate-x-5.5');
    });

    it('locked AND disabled: clicking is fully inert (neither onChange nor onLockedClick) and the switch is natively disabled', () => {
        const onChange = vi.fn();
        const onLockedClick = vi.fn();
        render(
            <ReasoningToggle
                checked={false}
                onChange={onChange}
                canUse={false}
                disabled={true}
                onLockedClick={onLockedClick}
            />
        );

        const toggle = screen.getByRole('switch');
        // A genuine `disabled` takes precedence over `locked`: it is a true
        // no-op, so it must fire nothing on click — not even the locked nudge.
        expect(toggle).toBeDisabled();
        // The cursor must match that no-op behaviour: `disabled` wins, so it
        // reads as non-operable (cursor-not-allowed) rather than clickable, and
        // the locked tone (a clickable signup prompt) is not applied.
        expect(toggle.className).toContain('disabled:cursor-not-allowed');
        expect(toggle.className).not.toContain('bg-secondary-800');

        fireEvent.click(toggle);

        expect(onChange).not.toHaveBeenCalled();
        expect(onLockedClick).not.toHaveBeenCalled();
    });

    /**
     * 회귀: locked이면서 disabled(추론 미지원 모델)인 스위치가 "회원가입하면 사용할 수
     * 있어요"라고 읽혔다. 그 모델은 가입해도 열리지 않으므로 거짓 약속이었다.
     */
    it('locked AND disabled: uses the generic toggle name, not the signup promise', () => {
        render(
            <ReasoningToggle
                checked={false}
                onChange={vi.fn()}
                canUse={false}
                disabled={true}
            />
        );

        expect(
            screen.getByRole('switch', { name: '상세 분석 (추론) 토글' })
        ).toBeInTheDocument();
        expect(
            screen.queryByRole('switch', {
                name: '상세 분석: 회원가입하면 사용할 수 있어요',
            })
        ).toBeNull();
    });

    /**
     * 회귀: 툴팁 둘째 문장의 ja 값에 JSX 들여쓰기(줄바꿈+공백)가 남아 있어
     * 「詳細な分析を 提供します」처럼 일본어 문장 한가운데 공백이 보였다.
     */
    it('renders the ja tooltip sentence without a stray indentation space', () => {
        renderWithIntl(
            <ReasoningToggle
                checked={false}
                onChange={vi.fn()}
                canUse={true}
            />,
            { locale: 'ja' }
        );
        fireEvent.click(
            screen.getByRole('button', {
                name: catalogMessage('ja', 'shared.ui.InfoTooltip.9b3193'),
            })
        );

        expect(
            screen.getByText(
                catalogMessage(
                    'ja',
                    'features.reasoning-toggle.ReasoningToggle.ddf353'
                )
            )
        ).toBeInTheDocument();
    });

    it('renders the shared Switch: a 44x24 track whose tap area an out-of-flow before: pseudo extends to 44px', () => {
        render(
            <ReasoningToggle checked={false} onChange={vi.fn()} canUse={true} />
        );
        const toggle = screen.getByRole('switch');

        // The switch now lives in the analysis-settings popover, not in the
        // header row, but its box still stays the compact pill: the 44px tap
        // height (DESIGN.md#DS-23) comes from the pseudo element, so rows that
        // place the switch next to a label do not grow.
        expect(toggle.className).toContain('h-6');
        expect(toggle.className).toContain('w-11');
        expect(toggle.className).not.toContain('min-h-11');
        expect(toggle.className).toContain('before:absolute');
        expect(toggle.className).toContain('before:-inset-y-2.5');
    });

    it('non-member: clicking the locked switch calls onLockedClick, not onChange', () => {
        const onChange = vi.fn();
        const onLockedClick = vi.fn();
        render(
            <ReasoningToggle
                checked={false}
                onChange={onChange}
                canUse={false}
                onLockedClick={onLockedClick}
            />
        );

        fireEvent.click(screen.getByRole('switch'));

        expect(onLockedClick).toHaveBeenCalledTimes(1);
        expect(onChange).not.toHaveBeenCalled();
    });
});
