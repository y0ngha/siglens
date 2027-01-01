import type { ReactNode } from 'react';
import { cn } from '@/shared/lib/cn';
import { SURFACE_CARD } from '@/shared/lib/surfaceStyles';

interface FundNoticeCardProps {
    message: string;
    /** 다음 행동 하나(차트로 가는 링크). 기다리면 되는 안내에는 없다. */
    action?: ReactNode;
}

/** 펀드 정보가 없거나 읽지 못했을 때의 한 문장. */
export function FundNoticeCard({ message, action }: FundNoticeCardProps) {
    return (
        <section className={cn(SURFACE_CARD, 'px-5 py-8 text-center')}>
            <p className="text-sm text-secondary-200">{message}</p>
            {action !== undefined && (
                <div className="mt-2 flex justify-center">{action}</div>
            )}
        </section>
    );
}
