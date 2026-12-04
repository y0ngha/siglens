import { render, screen } from '@testing-library/react';
import { NoticeDialogHeader } from '../ui/dialog/NoticeDialogHeader';

describe('NoticeDialogHeader', () => {
    it('제목에 다이얼로그가 가리킬 id를 단다', () => {
        render(<NoticeDialogHeader titleId="title-id" title="서버 점검" />);
        expect(
            screen.getByRole('heading', { level: 2, name: '서버 점검' })
        ).toHaveAttribute('id', 'title-id');
    });

    it('닫기 버튼을 따로 두지 않는다 — 닫기는 바닥의 "닫기" 하나다', () => {
        render(<NoticeDialogHeader titleId="title-id" title="서버 점검" />);
        expect(screen.queryByRole('button')).toBeNull();
    });
});
