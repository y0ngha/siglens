import { describe, expect, it } from 'vitest';
import { MS_PER_HOUR } from '@/shared/config/time';
import { dedupeStories } from '../dedupeStories';

const NOW = Date.parse('2026-06-15T12:00:00.000Z');
const story = (id: string, url: string, titleEn: string, hoursAgo = 0) => ({
    id,
    url,
    titleEn,
    publishedAt: new Date(NOW - hoursAgo * MS_PER_HOUR),
});
const idsOf = (rows: { id: string }[]) => rows.map(row => row.id);

describe('dedupeStories', () => {
    it('추적용 쿼리와 해시만 다른 주소는 같은 기사로 보고 앞의 것을 남긴다', () => {
        expect(
            idsOf(
                dedupeStories([
                    story('a', 'https://n.com/x?utm_source=feed&id=1', 'One'),
                    story('b', 'https://n.com/x/?id=1&fbclid=z#top', 'Two'),
                    story('c', 'https://n.com/y', 'Three'),
                ])
            )
        ).toEqual(['a', 'c']);
    });

    it('기사 번호가 쿼리에 있는 주소는 서로 다른 기사다', () => {
        expect(
            idsOf(
                dedupeStories([
                    story('a', 'https://n.kr/articleView.html?idxno=1', '가'),
                    story('b', 'https://n.kr/articleView.html?idxno=2', '나'),
                ])
            )
        ).toEqual(['a', 'b']);
    });

    it('주소가 달라도 문장 부호와 띄어쓰기만 다른 제목이면 같은 기사다', () => {
        expect(
            idsOf(
                dedupeStories([
                    story('a', 'https://a.com/1', 'Fed holds rates, again'),
                    story('b', 'https://b.com/2', 'FED HOLDS RATES AGAIN!'),
                    story('c', 'https://c.com/3', 'Fed holds rates'),
                ])
            )
        ).toEqual(['a', 'c']);
    });

    it.each([
        ['코스피 1.2%↑', '코스피 1.2%↓'],
        ['코스닥 ▲1%', '코스닥 ▼1%'],
        ['Tesla +5%', 'Tesla -5%'],
        ['Tesla -5%', 'Tesla 5%'],
        ['Tesla –5%', 'Tesla 5%'],
        ['Tesla －5%', 'Tesla 5%'],
        ['Tesla —5%', 'Tesla 5%'],
        ['Tesla -.5%', 'Tesla .5%'],
        ['Tesla ⬆5%', 'Tesla ⬇5%'],
        ['Tesla 🔺5%', 'Tesla 🔻5%'],
        ['Tesla ▴5%', 'Tesla ▾5%'],
        ['Tesla ↗5%', 'Tesla ↘5%'],
        ['Fed cuts 1.2%', 'Fed cuts 12%'],
        ['Deal worth $1.5B', 'Deal worth $15B'],
    ])('숫자나 방향이 다른 제목(%s / %s)은 다른 기사다', (one, other) => {
        expect(
            idsOf(
                dedupeStories([
                    story('a', 'https://a.com/1', one),
                    story('b', 'https://b.com/2', other),
                ])
            )
        ).toEqual(['a', 'b']);
    });

    it('이음표와 마침표만 다른 제목은 같은 기사다', () => {
        expect(
            idsOf(
                dedupeStories([
                    story(
                        'a',
                        'https://a.com/1',
                        'U.S. long-term yields rise.'
                    ),
                    story('b', 'https://b.com/2', 'US long term yields rise'),
                ])
            )
        ).toEqual(['a']);
    });

    it.each([
        ['Tesla –5%', 'Tesla -5%'],
        ['Tesla －5%', 'Tesla −5%'],
        ['코스피 1%↑', '코스피 1%▲'],
        ['코스피 △1%', '코스피 ▲1%'],
        ['코스피 1%↓', '코스피 1%▼'],
        ['코스피 ▽1%', '코스피 ▼1%'],
        ['Tesla —5%', 'Tesla -5%'],
        ['코스피 ⬆1%', '코스피 ↑1%'],
        ['코스피 🔻1%', '코스피 ↓1%'],
    ])(
        '같은 방향을 다른 글자로 적은 제목(%s / %s)은 같은 기사다',
        (one, other) => {
            expect(
                idsOf(
                    dedupeStories([
                        story('a', 'https://a.com/1', one),
                        story('b', 'https://b.com/2', other),
                    ])
                )
            ).toEqual(['a']);
        }
    );

    it('매일 같은 제목으로 나오는 기사는 합치지 않는다', () => {
        const daily = Array.from({ length: 7 }, (_, day) =>
            story(
                `d${day}`,
                `https://a.com/${day}`,
                '[표] 오늘의 증시 일정',
                day * 24
            )
        );
        expect(dedupeStories(daily)).toEqual(daily);
    });

    it('같은 제목은 남긴 기사와 18시간 안에 나온 것만 합친다', () => {
        const title = '[표] 오늘의 증시 일정';
        expect(
            idsOf(
                dedupeStories([
                    story('a', 'https://a.com/1', title),
                    story('b', 'https://b.com/2', title, 18),
                    story('c', 'https://c.com/3', title, 19),
                    story('d', 'https://d.com/4', title, 37),
                ])
            )
        ).toEqual(['a', 'c']);
    });

    it('제목이 비었거나 주소로 읽을 수 없는 행끼리 잘못 합치지 않는다', () => {
        expect(
            idsOf(
                dedupeStories([
                    story('a', 'not a url', '…'),
                    story('b', 'another', '!!'),
                    story('c', 'another', ''),
                ])
            )
        ).toEqual(['a', 'b']);
    });
});
