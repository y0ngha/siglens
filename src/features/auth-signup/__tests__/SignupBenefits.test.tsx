import { render, screen, within } from '@testing-library/react';
import { SignupBenefits } from '@/features/auth-signup/ui/SignupBenefits';
import { WATCHLIST_MAX_MEMBER } from '@/shared/config/watchlist';
import { catalogMessage, koMessage } from '@/shared/test-utils/koMessage';
import { renderWithIntl } from '@/shared/test-utils/renderWithIntl';

describe('SignupBenefits', () => {
    it('제목(영역 이름)과 일곱 항목을 목록으로 그린다', () => {
        render(<SignupBenefits />);

        const heading = screen.getByRole('heading', {
            level: 2,
            name: koMessage('features.auth-signup.SignupBenefits.heading'),
        });
        expect(heading).toBeInTheDocument();
        // 첫 화면에 가입 버튼이 들어오도록 보이는 제목 줄은 두지 않는다.
        expect(heading).toHaveClass('sr-only');
        expect(screen.getAllByRole('listitem')).toHaveLength(7);
    });

    it('시간 프레임 범위·상세 분석 이름·모델 수를 등급 설정에서 가져와 적는다', () => {
        render(<SignupBenefits />);
        const items = within(screen.getByRole('list'))
            .getAllByRole('listitem')
            .map(item => item.textContent);

        // 종목 화면의 "가입하고 가격대 보기"를 누르고 온 사람이 찾는 혜택이 맨 앞이다.
        expect(items[0]).toBe('모든 종목의 지지선과 저항선 가격');
        expect(items[1]).toBe('5분~1주 AI 분석');
        expect(items[2]).toBe("모든 종목 '상세 분석'");
        expect(items[3]).toBe('AI 모델 5개 더');
        expect(items[4]).toBe('메일로 종목 소식');
        expect(items[5]).toBe('시그렌즈 AI 질문 횟수 제한 없음, 대화 저장');
        // 숫자는 회원 계정의 관심종목 저장 상한에서 온다.
        expect(items[6]).toBe(
            `관심종목 ${WATCHLIST_MAX_MEMBER}개와 보유종목 관리`
        );
    });

    it('진입·손절·목표가·무제한 같은 단정적 표현을 쓰지 않는다', () => {
        const { container } = render(<SignupBenefits />);

        ['진입', '손절', '목표가', '무제한'].forEach(word => {
            expect(container.textContent).not.toContain(word);
        });
    });

    it('항목 문구는 좁은 화면에서 넘치지 않게 wrap-anywhere를 가진다', () => {
        render(<SignupBenefits />);

        screen.getAllByRole('listitem').forEach(item => {
            expect(item.querySelector('span')).toHaveClass('wrap-anywhere');
        });
    });

    it('목록은 제목에 연결된 영역이다', () => {
        render(<SignupBenefits />);

        expect(
            screen.getByRole('region', {
                name: koMessage('features.auth-signup.SignupBenefits.heading'),
            })
        ).toBeInTheDocument();
    });

    it('영어 로케일은 영어 카탈로그와 로케일별 시간 프레임 표기를 쓴다', () => {
        renderWithIntl(<SignupBenefits />, { locale: 'en' });

        expect(
            screen.getByRole('heading', {
                name: catalogMessage(
                    'en',
                    'features.auth-signup.SignupBenefits.heading'
                ),
            })
        ).toBeInTheDocument();
        const items = screen
            .getAllByRole('listitem')
            .map(item => item.textContent ?? '');
        expect(items[0]).toBe('Support and resistance prices for every stock');
        expect(items[1]).toMatch(/5 min–1 wk/);
        expect(items[2]).toContain("'Detailed analysis'");
        expect(items[3]).toContain('5 more AI models');
    });
});
