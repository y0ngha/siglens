import { truncateWithEllipsis } from '@/shared/lib/truncate';

/** 목록 결과에 싣는 이름의 최대 글자 수(코드 포인트). 긴 회사명이 수십 줄의 크기를 결과 상한 위로 밀어 올리지 않게 한다. */
const LIST_NAME_MAX_CHARS = 48;

/** 목록 한 줄에 싣는 회사·펀드 이름. 길면 말줄임표로 줄인다. */
export const shortenListName = (name: string): string =>
    truncateWithEllipsis(name, LIST_NAME_MAX_CHARS);
