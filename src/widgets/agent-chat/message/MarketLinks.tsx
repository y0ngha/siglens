'use client';

/**
 * 시장 개요 답 아래의 "관련 글" 링크 — 그날의 시장 글과 지금 움직이는 이슈로 가는 길.
 */
import { useTranslations } from 'next-intl';
import { useId } from 'react';
import { cn } from '@/shared/lib/cn';
import { ArrowUpRightIcon } from '@/shared/ui/StrokeIcons';
import type { MessageMarketLinks } from '../utils/messageMarketLinks';

const LINK_CLASS = cn(
    'group inline-flex min-h-11 max-w-full touch-manipulation items-center gap-1 rounded-lg text-sm text-primary-300 underline-offset-4 hover:underline focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:outline-none'
);

interface MarketLinksProps {
    readonly links: MessageMarketLinks;
}

/**
 * 모델이 답 끝에 링크를 붙이지 않아도 서버가 읽은 글·이슈를 글자 링크로 덧붙인다(모델의 문장은 고치지 않는다).
 * 채움 버튼이 아니라 글자 링크다. 새 탭으로 연다 — 비회원 대화는 서버에 남지 않아 같은 탭으로 넘어가면 돌아왔을 때
 * 대화가 사라진다(`RelatedPages`와 같은 이유).
 */
export function MarketLinks({ links }: MarketLinksProps) {
    const t = useTranslations('widgets.agent-chat');
    const labelId = useId();
    const items = [
        ...(links.article === null
            ? []
            : [
                  {
                      link: links.article,
                      text: t('MessageList.marketArticleLink', {
                          title: links.article.title,
                      }),
                  },
              ]),
        ...links.issues.map(link => ({ link, text: link.title })),
    ];
    return (
        <nav aria-labelledby={labelId} className="mt-4">
            <p id={labelId} className="mb-1 text-xs text-secondary-400">
                {t('MessageList.marketLinksLabel')}
            </p>
            <ul className="flex flex-col items-start">
                {items.map(({ link, text }) => (
                    <li key={link.url} className="max-w-full">
                        <a
                            href={link.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className={LINK_CLASS}
                        >
                            <span className="min-w-0 break-words">{text}</span>
                            <span className="sr-only">
                                {t('MessageList.newTab')}
                            </span>
                            <ArrowUpRightIcon className="size-3 shrink-0" />
                        </a>
                    </li>
                ))}
            </ul>
        </nav>
    );
}
