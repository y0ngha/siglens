import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useApiKeyForms } from '@/features/api-key-management/hooks/useApiKeyForms';
import { ApiKeySection } from '@/features/api-key-management/ui/ApiKeySection';
import { BUTTON_PRIMARY } from '@/shared/lib/buttonStyles';
import type { ApiKeyActionState } from '@/shared/lib/types';
import { HEADING_SECTION } from '@/shared/lib/typographyStyles';
import { koMessage } from '@/shared/test-utils/koMessage';

vi.mock('@/shared/db/client', () => ({
    getDatabaseClient: vi.fn(() => ({ db: {}, sql: () => null })),
}));
vi.mock('@/features/api-key-management/hooks/useApiKeyForms');

const mockUseApiKeyForms = vi.mocked(useApiKeyForms);

const IDLE_STATE: ApiKeyActionState = { status: 'idle', message: null };

function setApiKeyForms(
    saveState: ApiKeyActionState = IDLE_STATE,
    deleteState: ApiKeyActionState = IDLE_STATE
) {
    mockUseApiKeyForms.mockReturnValue({
        saveState,
        saveFormAction: vi.fn(),
        isSavePending: false,
        deleteState,
        deleteFormAction: vi.fn(),
        isDeletePending: false,
    });
}

describe('ApiKeySection', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        setApiKeyForms();
    });

    it('renders section heading', () => {
        render(<ApiKeySection registeredProviders={[]} />);
        expect(
            screen.getByRole('heading', { name: 'AI 모델 API 키' })
        ).toBeInTheDocument();
    });

    it('renders all four provider cards', () => {
        render(<ApiKeySection registeredProviders={[]} />);
        expect(screen.getByText('Claude (Anthropic)')).toBeInTheDocument();
        expect(screen.getByText('Gemini (Google)')).toBeInTheDocument();
        expect(screen.getByText('ChatGPT (OpenAI)')).toBeInTheDocument();
        expect(screen.getByText('DeepSeek')).toBeInTheDocument();
    });

    it('shows "등록 안 됨" badge for unregistered providers', () => {
        render(<ApiKeySection registeredProviders={[]} />);
        const badges = screen.getAllByText(
            koMessage('features.api-key-management.ApiKeySection.363c34')
        );
        expect(badges).toHaveLength(4);
    });

    it('shows "등록됨" badge for registered providers', () => {
        render(<ApiKeySection registeredProviders={['anthropic']} />);
        expect(screen.getByText('등록됨')).toBeInTheDocument();
        expect(
            screen.getAllByText(
                koMessage('features.api-key-management.ApiKeySection.363c34')
            )
        ).toHaveLength(3);
    });

    it('starts every unregistered provider collapsed, with one 등록하기 each', () => {
        render(<ApiKeySection registeredProviders={[]} />);
        expect(screen.queryByRole('button', { name: '저장' })).toBeNull();
        expect(screen.queryByRole('textbox')).toBeNull();
        expect(
            screen.getAllByRole('button', { name: /키 등록하기$/ })
        ).toHaveLength(4);
        expect(
            screen.getByRole('button', {
                name: 'Claude (Anthropic) 키 등록하기',
            })
        ).toHaveTextContent('등록하기');
    });

    it('opens the key form with a filled 저장 when 등록하기 is clicked', async () => {
        const user = userEvent.setup();
        render(<ApiKeySection registeredProviders={[]} />);
        const card = screen.getByTestId('api-key-card-anthropic');

        await user.click(
            within(card).getByRole('button', { name: /등록하기/ })
        );

        expect(
            screen.getByLabelText('Claude (Anthropic) API 키')
        ).toHaveFocus();
        expect(within(card).getByRole('button', { name: '저장' })).toHaveClass(
            ...BUTTON_PRIMARY.split(' ')
        );
        // 다른 줄은 접힌 채로 남는다.
        expect(screen.getAllByRole('button', { name: '저장' })).toHaveLength(1);
    });

    it('keeps only one provider form open: opening another closes the first and drops its draft', async () => {
        const user = userEvent.setup();
        render(<ApiKeySection registeredProviders={['google']} />);
        const claude = screen.getByTestId('api-key-card-anthropic');
        const gemini = screen.getByTestId('api-key-card-google');

        await user.click(
            within(claude).getByRole('button', { name: /등록하기/ })
        );
        await user.type(
            screen.getByLabelText('Claude (Anthropic) API 키'),
            'sk-ant-draft'
        );
        await user.click(
            within(gemini).getByRole('button', { name: '재등록' })
        );

        expect(screen.getAllByRole('button', { name: '저장' })).toHaveLength(1);
        expect(
            within(gemini).getByRole('button', { name: '저장' })
        ).toBeInTheDocument();
        expect(within(claude).queryByRole('textbox')).toBeNull();
        // 새로 연 줄의 입력칸이 포커스를 가진다(닫힌 줄이 가져가지 않는다).
        expect(screen.getByLabelText('Gemini (Google) API 키')).toHaveFocus();

        // 다시 열면 버린 초안 없이 빈 칸이다.
        await user.click(
            within(claude).getByRole('button', { name: /등록하기/ })
        );
        expect(screen.getByLabelText('Claude (Anthropic) API 키')).toHaveValue(
            ''
        );
        expect(screen.getAllByRole('button', { name: '저장' })).toHaveLength(1);
    });

    it('collapses again and returns focus to 등록하기 when 취소 is clicked', async () => {
        const user = userEvent.setup();
        render(<ApiKeySection registeredProviders={[]} />);
        const card = screen.getByTestId('api-key-card-anthropic');
        await user.click(
            within(card).getByRole('button', { name: /등록하기/ })
        );

        await user.click(within(card).getByRole('button', { name: '취소' }));

        expect(within(card).queryByRole('textbox')).toBeNull();
        expect(
            within(card).getByRole('button', { name: /등록하기/ })
        ).toHaveFocus();
    });

    it('shows 재등록 and 삭제 buttons for registered providers', () => {
        render(<ApiKeySection registeredProviders={['anthropic', 'google']} />);
        const reRegisterButtons = screen.getAllByRole('button', {
            name: '재등록',
        });
        expect(reRegisterButtons).toHaveLength(2);
        const deleteButtons = screen.getAllByRole('button', { name: '삭제' });
        expect(deleteButtons).toHaveLength(2);
    });

    it('opens save input when 재등록 is clicked', async () => {
        const user = userEvent.setup();
        render(
            <ApiKeySection
                registeredProviders={[
                    'anthropic',
                    'google',
                    'openai',
                    'deepseek',
                ]}
            />
        );

        // All providers start with 재등록 + 삭제 (no save inputs visible)
        expect(screen.queryByRole('button', { name: '저장' })).toBeNull();

        const reRegisterButtons = screen.getAllByRole('button', {
            name: '재등록',
        });
        await user.click(reRegisterButtons[0]);

        expect(
            screen.getByRole('button', { name: '저장' })
        ).toBeInTheDocument();
        expect(
            screen.getByRole('button', { name: '취소' })
        ).toBeInTheDocument();
    });

    it('shows success status message for save', () => {
        setApiKeyForms(
            { status: 'success', message: 'API 키가 저장되었습니다.' },
            IDLE_STATE
        );
        render(<ApiKeySection registeredProviders={[]} />);
        expect(
            screen.getAllByText('API 키가 저장되었습니다.').length
        ).toBeGreaterThan(0);
    });

    it('shows error status message for save', () => {
        setApiKeyForms(
            {
                status: 'error',
                message: '저장에 실패했습니다.',
                code: 'unknown',
            },
            IDLE_STATE
        );
        render(<ApiKeySection registeredProviders={[]} />);
        expect(
            screen.getAllByText('저장에 실패했습니다.').length
        ).toBeGreaterThan(0);
    });

    it('closes the save input again when 취소 is clicked from edit mode', async () => {
        const user = userEvent.setup();
        render(<ApiKeySection registeredProviders={['anthropic']} />);

        await user.click(screen.getByRole('button', { name: '재등록' }));
        expect(
            screen.getByRole('button', { name: '취소' })
        ).toBeInTheDocument();

        await user.click(screen.getByRole('button', { name: '취소' }));
        expect(screen.queryByRole('button', { name: '취소' })).toBeNull();
        expect(
            screen.getByRole('button', { name: '재등록' })
        ).toBeInTheDocument();
    });

    it('optimistically closes the edit form and calls saveFormAction on re-register submit', async () => {
        const user = userEvent.setup();
        const saveFormAction = vi.fn();
        mockUseApiKeyForms.mockReturnValue({
            saveState: IDLE_STATE,
            saveFormAction,
            isSavePending: false,
            deleteState: IDLE_STATE,
            deleteFormAction: vi.fn(),
            isDeletePending: false,
        });
        render(<ApiKeySection registeredProviders={['anthropic']} />);
        const card = screen.getByTestId('api-key-card-anthropic');

        await user.click(within(card).getByRole('button', { name: '재등록' }));
        await user.type(
            screen.getByLabelText('Claude (Anthropic) API 키'),
            'sk-ant-new-key'
        );
        await user.click(within(card).getByRole('button', { name: '저장' }));

        expect(saveFormAction).toHaveBeenCalledTimes(1);
        expect(within(card).queryByRole('button', { name: '저장' })).toBeNull();
        expect(
            within(card).getByRole('button', { name: '재등록' })
        ).toBeInTheDocument();
    });

    it('calls deleteFormAction with the provider when 삭제 is clicked', async () => {
        const user = userEvent.setup();
        const deleteFormAction = vi.fn();
        mockUseApiKeyForms.mockReturnValue({
            saveState: IDLE_STATE,
            saveFormAction: vi.fn(),
            isSavePending: false,
            deleteState: IDLE_STATE,
            deleteFormAction,
            isDeletePending: false,
        });
        render(<ApiKeySection registeredProviders={['anthropic']} />);

        await user.click(screen.getByRole('button', { name: '삭제' }));

        expect(deleteFormAction).toHaveBeenCalledTimes(1);
    });

    it('shows the delete status message once deleteState leaves idle', () => {
        setApiKeyForms(IDLE_STATE, {
            status: 'error',
            message: '삭제에 실패했습니다.',
            code: 'unknown',
        });
        render(<ApiKeySection registeredProviders={['anthropic']} />);
        expect(screen.getByText('삭제에 실패했습니다.')).toBeInTheDocument();
    });

    it('does not render a delete status region while deleteState is idle', () => {
        render(<ApiKeySection registeredProviders={['anthropic']} />);
        expect(
            document.getElementById('api-key-delete-status-anthropic')
        ).toBeNull();
    });

    it('does not point the delete button at a status region while deleteState is idle', () => {
        render(<ApiKeySection registeredProviders={['anthropic']} />);
        expect(
            screen.getByRole('button', { name: '삭제' })
        ).not.toHaveAttribute('aria-describedby');
    });

    it('points the delete button at the delete status region once it is shown', () => {
        setApiKeyForms(IDLE_STATE, {
            status: 'error',
            message: '삭제에 실패했습니다.',
            code: 'unknown',
        });
        render(<ApiKeySection registeredProviders={['anthropic']} />);
        expect(screen.getByRole('button', { name: '삭제' })).toHaveAttribute(
            'aria-describedby',
            'api-key-delete-status-anthropic'
        );
    });

    it('shows the re-register save result after the edit form has closed', () => {
        setApiKeyForms({
            status: 'error',
            message: '저장에 실패했습니다.',
            code: 'unknown',
        });
        render(<ApiKeySection registeredProviders={['anthropic']} />);
        const card = screen.getByTestId('api-key-card-anthropic');
        expect(within(card).queryByRole('button', { name: '저장' })).toBeNull();
        expect(
            within(card).getByText('저장에 실패했습니다.')
        ).toBeInTheDocument();
    });

    it('keeps the save status region mounted while a re-register save is pending', () => {
        mockUseApiKeyForms.mockReturnValue({
            saveState: IDLE_STATE,
            saveFormAction: vi.fn(),
            isSavePending: true,
            deleteState: IDLE_STATE,
            deleteFormAction: vi.fn(),
            isDeletePending: false,
        });
        render(<ApiKeySection registeredProviders={['anthropic']} />);
        expect(
            document.getElementById('api-key-save-status-anthropic')
        ).toHaveAttribute('role', 'status');
    });

    it('does not render a save status region for a collapsed registered card with no result', () => {
        render(<ApiKeySection registeredProviders={['anthropic']} />);
        expect(
            document.getElementById('api-key-save-status-anthropic')
        ).toBeNull();
    });

    it('mounts the delete status region while a delete is pending', () => {
        mockUseApiKeyForms.mockReturnValue({
            saveState: IDLE_STATE,
            saveFormAction: vi.fn(),
            isSavePending: false,
            deleteState: IDLE_STATE,
            deleteFormAction: vi.fn(),
            isDeletePending: true,
        });
        render(<ApiKeySection registeredProviders={['anthropic']} />);
        expect(
            document.getElementById('api-key-delete-status-anthropic')
        ).toHaveAttribute('role', 'status');
    });

    it('moves focus to the key input when 재등록 opens the form', async () => {
        const user = userEvent.setup();
        render(<ApiKeySection registeredProviders={['anthropic']} />);

        await user.click(screen.getByRole('button', { name: '재등록' }));

        expect(
            screen.getByLabelText('Claude (Anthropic) API 키')
        ).toHaveFocus();
    });

    it('moves focus back to 재등록 when 취소 closes the form', async () => {
        const user = userEvent.setup();
        render(<ApiKeySection registeredProviders={['anthropic']} />);
        await user.click(screen.getByRole('button', { name: '재등록' }));

        await user.click(screen.getByRole('button', { name: '취소' }));

        expect(screen.getByRole('button', { name: '재등록' })).toHaveFocus();
    });

    it('does not move focus on first render', () => {
        render(<ApiKeySection registeredProviders={[]} />);
        expect(document.body).toHaveFocus();
    });

    it('uses the shared section heading token', () => {
        render(<ApiKeySection registeredProviders={[]} />);
        expect(
            screen.getByRole('heading', { name: 'AI 모델 API 키' })
        ).toHaveClass(...HEADING_SECTION.split(' '));
    });

    it('does not leave a failed save under the row after 취소 collapses it', async () => {
        const user = userEvent.setup();
        setApiKeyForms({
            status: 'error',
            message: '저장에 실패했습니다.',
            code: 'unknown',
        });
        render(<ApiKeySection registeredProviders={[]} />);
        const card = screen.getByTestId('api-key-card-anthropic');
        await user.click(
            within(card).getByRole('button', { name: /등록하기/ })
        );
        expect(
            within(card).getByText('저장에 실패했습니다.')
        ).toBeInTheDocument();

        await user.click(within(card).getByRole('button', { name: '취소' }));

        expect(within(card).queryByText('저장에 실패했습니다.')).toBeNull();
    });

    describe('when the page is opened at #byok-keys (model gate modal link)', () => {
        afterEach(() => {
            window.location.hash = '';
        });

        it('scrolls to and focuses the section once it has mounted', () => {
            window.location.hash = '#byok-keys';
            const scrollIntoView = vi.fn();
            Element.prototype.scrollIntoView = scrollIntoView;
            render(
                <section id="byok-keys" tabIndex={-1} aria-label="keys">
                    <ApiKeySection registeredProviders={[]} />
                </section>
            );
            const section = screen.getByRole('region', { name: 'keys' });
            expect(scrollIntoView).toHaveBeenCalledTimes(1);
            expect(section).toHaveFocus();
        });

        it('leaves scroll and focus alone without the hash', () => {
            const scrollIntoView = vi.fn();
            Element.prototype.scrollIntoView = scrollIntoView;
            render(
                <section id="byok-keys" tabIndex={-1} aria-label="keys">
                    <ApiKeySection registeredProviders={[]} />
                </section>
            );
            expect(scrollIntoView).not.toHaveBeenCalled();
            expect(document.body).toHaveFocus();
        });
    });

    it('renders the intro that ties keys to the model badge, then the storage note', () => {
        render(<ApiKeySection registeredProviders={[]} />);
        expect(
            screen.getByText(
                "내 API 키를 등록하면 '내 키 필요' 표시가 붙은 모델을 쓸 수 있어요."
            )
        ).toBeInTheDocument();
        expect(
            screen.getByText(
                koMessage('features.api-key-management.ApiKeySection.017638')
            )
        ).toBeInTheDocument();
    });
});
