// @vitest-environment jsdom
import { renderHook } from '@testing-library/react';
import { useContext } from 'react';
import { SearchOverlayTriggerContext } from '@/shared/model/SearchOverlayTriggerContext';

describe('SearchOverlayTriggerContext', () => {
    it('프로바이더가 없으면 트리거는 null이다', () => {
        const { result } = renderHook(() =>
            useContext(SearchOverlayTriggerContext)
        );

        expect(result.current).toBeNull();
    });
});
