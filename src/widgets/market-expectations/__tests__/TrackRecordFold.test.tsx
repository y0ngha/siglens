import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { TrackRecordFold } from '../TrackRecordFold';
import { renderServer } from './helpers';

describe('TrackRecordFold', () => {
    it('접힌 칸에 구간 안 발표 수를 문장으로 쓴다', async () => {
        const { container } = await renderServer(
            <TrackRecordFold
                record={{
                    total: 12,
                    withinExpected: 9,
                    outside: 3,
                    outsideReactionMeasured: 0,
                    outsideWithBigReaction: 0,
                }}
            />
        );

        expect(container.querySelector('details')).not.toHaveAttribute('open');
        expect(
            screen.getByText(
                '최근 12번 중 9번은 예측시장이 본 구간 안에서 발표됐어요.'
            )
        ).toBeInTheDocument();
        expect(screen.queryByText(/크게 움직였어요/)).not.toBeInTheDocument();
    });

    it('반응을 잰 기록이 있으면 구간 밖 발표 중 크게 움직인 수를 덧붙인다', async () => {
        await renderServer(
            <TrackRecordFold
                record={{
                    total: 12,
                    withinExpected: 9,
                    outside: 3,
                    outsideReactionMeasured: 2,
                    outsideWithBigReaction: 1,
                }}
            />
        );

        expect(
            screen.getByText(/확인한 2번을 보면, 1번은 발표 뒤 한 시간 안에/)
        ).toBeInTheDocument();
    });
});
