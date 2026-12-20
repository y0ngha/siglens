'use client';

import { type ReactNode, useEffect, useRef } from 'react';
import type { FunnelPath } from '@/shared/lib/funnel/funnelEvents';
import { trackPathClick } from '@/shared/lib/funnel/usageEvents';

interface FunnelPathAreaProps {
    /** 이 묶음 안의 링크를 눌렀을 때 남길 이동 종류. */
    path: FunnelPath;
    children: ReactNode;
}

/**
 * 서버 컴포넌트가 그린 링크 묶음을 마크업 그대로 두고 감싸, 그 안의 `<a href>` 클릭을 `path_clicked`로 센다.
 *
 * `display: contents`라 상자를 만들지 않는다 — 감싸도 부모의 flex·grid 배치와 여백이 그대로다. 클릭은 버블링으로
 * 받으므로 링크 자체에는 손대지 않는다(키보드 Enter도 링크의 클릭으로 온다). 링크가 아닌 곳의 클릭, 스크립트가 만든
 * 클릭, 방침 v19 시행 전의 클릭은 `trackPathClick`이 버린다.
 *
 * 리스너는 JSX `onClick`이 아니라 DOM에 직접 단다. 이 `div`는 누르는 요소가 아니라 지나가는 클릭을 세기만 하므로,
 * `onClick`을 달아 상호작용 요소처럼 보이게 하지 않는다(jsx-a11y `no-static-element-interactions`).
 */
export function FunnelPathArea({ path, children }: FunnelPathAreaProps) {
    const areaRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        const area = areaRef.current;
        if (area === null) return;
        const onClick = (event: MouseEvent): void =>
            trackPathClick(path, event);
        area.addEventListener('click', onClick);
        return () => area.removeEventListener('click', onClick);
    }, [path]);

    return (
        <div ref={areaRef} className="contents">
            {children}
        </div>
    );
}
