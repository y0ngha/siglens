import type { ReactNode } from 'react';

/**
 * The app's stroke icon set (24px grid, 1.75 stroke). Reach for these before
 * drawing a one-off `<svg>` — hand-drawn copies drifted into three stroke
 * weights side by side. Inline SVG rather than emoji: emoji render
 * per-platform, ignore the theme's text colour and read as placeholders next
 * to the brand's mono wordmark.
 *
 * Lives in `shared/ui` rather than `widgets/agent-chat` so siglens.io pages can
 * use it without importing from `widgets/agent-chat`, which would pull the chat
 * shell's client modules and message keys into their route.
 */
interface IconFrameProps {
    readonly children: ReactNode;
    readonly className?: string;
}

function Icon({ children, className = 'size-4' }: IconFrameProps) {
    return (
        <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            className={className}
            fill="none"
            stroke="currentColor"
            strokeWidth="1.75"
            strokeLinecap="round"
            strokeLinejoin="round"
        >
            {children}
        </svg>
    );
}

interface IconProps {
    readonly className?: string;
}

export const PlusIcon = (p: IconProps) => (
    <Icon {...p}>
        <path d="M12 5v14M5 12h14" />
    </Icon>
);
export const MenuIcon = (p: IconProps) => (
    <Icon {...p}>
        <path d="M4 7h16M4 12h16M4 17h10" />
    </Icon>
);
/** 가로 점 셋. 모바일 종목 헤더의 "더보기" 메뉴 버튼. 점은 획이 아니라 채운 원이라 작은 크기에서도 또렷하다. */
export const MoreIcon = (p: IconProps) => (
    <Icon {...p}>
        <circle cx="5.5" cy="12" r="1.25" fill="currentColor" />
        <circle cx="12" cy="12" r="1.25" fill="currentColor" />
        <circle cx="18.5" cy="12" r="1.25" fill="currentColor" />
    </Icon>
);
export const PencilIcon = (p: IconProps) => (
    <Icon {...p}>
        <path d="M4 20h4L19 9l-4-4L4 16v4z" />
        <path d="M13.5 6.5l4 4" />
    </Icon>
);
export const CloseIcon = (p: IconProps) => (
    <Icon {...p}>
        <path d="M6 6l12 12M18 6L6 18" />
    </Icon>
);
export const TrashIcon = (p: IconProps) => (
    <Icon {...p}>
        <path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" />
    </Icon>
);
export const HomeIcon = (p: IconProps) => (
    <Icon {...p}>
        <path d="M4 11l8-7 8 7M6 9.5V20h12V9.5M10 20v-5h4v5" />
    </Icon>
);
export const ArrowUpRightIcon = (p: IconProps) => (
    <Icon {...p}>
        <path d="M7 17L17 7M9 7h8v8" />
    </Icon>
);
export const ChevronDownIcon = (p: IconProps) => (
    <Icon {...p}>
        <path d="M6 9l6 6 6-6" />
    </Icon>
);
export const ArrowUpIcon = (p: IconProps) => (
    <Icon {...p}>
        <path d="M12 19V5M6 11l6-6 6 6" />
    </Icon>
);
export const ArrowRightIcon = (p: IconProps) => (
    <Icon {...p}>
        <path d="M5 12h14M13 6l6 6-6 6" />
    </Icon>
);
export const ArrowDownIcon = (p: IconProps) => (
    <Icon {...p}>
        <path d="M12 5v14M6 13l6 6 6-6" />
    </Icon>
);
export const CheckIcon = (p: IconProps) => (
    <Icon {...p}>
        <path d="M5 12.5l4.5 4.5L19 7.5" />
    </Icon>
);
export const LinkIcon = (p: IconProps) => (
    <Icon {...p}>
        <path d="M10 13a5 5 0 007.5.5l3-3a5 5 0 00-7-7l-1.7 1.7" />
        <path d="M14 11a5 5 0 00-7.5-.5l-3 3a5 5 0 007 7l1.7-1.7" />
    </Icon>
);
export const SearchIcon = (p: IconProps) => (
    <Icon {...p}>
        <circle cx="11" cy="11" r="6.5" />
        <path d="M20 20l-4.2-4.2" />
    </Icon>
);
export const QuoteIcon = (p: IconProps) => (
    <Icon {...p}>
        <path d="M3 17l5-5 4 4 8-8" />
        <path d="M15 8h5v5" />
    </Icon>
);
export const CandlesIcon = (p: IconProps) => (
    <Icon {...p}>
        <path d="M7 3v4M7 17v4M17 3v6M17 17v4" />
        <rect x="4.5" y="7" width="5" height="10" rx="1" />
        <rect x="14.5" y="9" width="5" height="8" rx="1" />
    </Icon>
);
export const SparkIcon = (p: IconProps) => (
    <Icon {...p}>
        <path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3z" />
        <path d="M19 16l.7 2 2 .7-2 .7-.7 2-.7-2-2-.7 2-.7.7-2z" />
    </Icon>
);
export const NewsIcon = (p: IconProps) => (
    <Icon {...p}>
        <rect x="3.5" y="5" width="13" height="14" rx="1.5" />
        <path d="M16.5 9h4v8.5a1.5 1.5 0 01-3 0V9M7 9h6M7 12.5h6M7 16h4" />
    </Icon>
);
export const OptionsIcon = (p: IconProps) => (
    <Icon {...p}>
        <circle cx="12" cy="12" r="8" />
        <circle cx="12" cy="12" r="4" />
        <circle cx="12" cy="12" r="0.5" />
    </Icon>
);
export const PortfolioIcon = (p: IconProps) => (
    <Icon {...p}>
        <rect x="3.5" y="7" width="17" height="12" rx="1.5" />
        <path d="M9 7V5h6v2M3.5 12h17" />
    </Icon>
);
export const RefreshIcon = (p: IconProps) => (
    <Icon {...p}>
        <path d="M20 11a8 8 0 00-14.5-4.5L4 8M4 13a8 8 0 0014.5 4.5L20 16" />
        <path d="M4 4v4h4M20 20v-4h-4" />
    </Icon>
);
export const GlobeIcon = (p: IconProps) => (
    <Icon {...p}>
        <circle cx="12" cy="12" r="8.5" />
        <path d="M3.5 12h17M12 3.5c2.5 2.6 3.5 5.4 3.5 8.5s-1 5.9-3.5 8.5c-2.5-2.6-3.5-5.4-3.5-8.5s1-5.9 3.5-8.5z" />
    </Icon>
);
/**
 * 文A — 언어 전환 관용구. 지구본은 "지역·웹사이트"로도 읽혀서, 글자 체계가 바뀐다는 뜻이 바로
 * 읽히는 이 형태를 언어 설정 진입점에 쓴다.
 */
export const TranslateIcon = (p: IconProps) => (
    <Icon {...p}>
        <path d="M3 6h10M8 3.5V6M11 6c-.9 3.8-3.6 6.9-7.5 8.6M5.6 9.2c1.4 2.3 3.5 4.1 5.9 5.1" />
        <path d="M12.5 20.5 16.5 11l4 9.5M13.8 17.5h5.4" />
    </Icon>
);
/** ◐ — 라이트/다크 대비를 한 도형으로 말한다. 테마 설정 진입점용. */
export const ContrastIcon = (p: IconProps) => (
    <Icon {...p}>
        <circle cx="12" cy="12" r="8.5" />
        <path d="M12 3.5a8.5 8.5 0 0 1 0 17z" fill="currentColor" />
    </Icon>
);
export const BuildingIcon = (p: IconProps) => (
    <Icon {...p}>
        <rect x="5" y="3.5" width="10" height="17" rx="1" />
        <path d="M8 7h1M11 7h1M8 10.5h1M11 10.5h1M8 14h1M11 14h1M15 10v10.5h5V13a1.5 1.5 0 00-1.5-1.5H15" />
    </Icon>
);
export const MailIcon = (p: IconProps) => (
    <Icon {...p}>
        <rect x="3.5" y="5.5" width="17" height="13" rx="1.5" />
        <path d="M4 7l8 6 8-6" />
    </Icon>
);
export const LayersIcon = (p: IconProps) => (
    <Icon {...p}>
        <path d="M12 3.5L4 8l8 4.5L20 8z" />
        <path d="M4 12l8 4.5L20 12M4 16l8 4.5L20 16" />
    </Icon>
);
export const BankIcon = (p: IconProps) => (
    <Icon {...p}>
        <path d="M4 9.5L12 4l8 5.5" />
        <path d="M5 9.5h14M6 9.5v9M10 9.5v9M14 9.5v9M18 9.5v9M4 20.5h16" />
    </Icon>
);
export const GavelIcon = (p: IconProps) => (
    <Icon {...p}>
        <path d="M9 6.5l4 4M6 9.5l7 7M14 4l6 6M4 20l4-4" />
        <path d="M11.5 8.5l-6 6" />
    </Icon>
);
/** 수급(자금의 들어옴·나감) — 위아래로 엇갈린 두 화살표. */
export const FlowsIcon = (p: IconProps) => (
    <Icon {...p}>
        <path d="M8 20V5M4.5 8.5L8 5l3.5 3.5" />
        <path d="M16 4v15M12.5 15.5L16 19l3.5-3.5" />
    </Icon>
);

export const BookIcon = (p: IconProps) => (
    <Icon {...p}>
        <path d="M4 5.5A2.5 2.5 0 016.5 3H20v15H6.5A2.5 2.5 0 004 20.5v-15z" />
        <path d="M4 20.5A2.5 2.5 0 006.5 18H20v3H6.5A2.5 2.5 0 014 20.5z" />
    </Icon>
);
export const GaugeIcon = (p: IconProps) => (
    <Icon {...p}>
        <path d="M4 16a8 8 0 0 1 16 0" />
        <path d="m12 16 4-5" />
        <circle cx="12" cy="16" r="1" />
    </Icon>
);
export const FileIcon = (p: IconProps) => (
    <Icon {...p}>
        <path d="M14 3H7a2 2 0 00-2 2v14a2 2 0 002 2h10a2 2 0 002-2V8l-5-5z" />
        <path d="M14 3v5h5M9 13h6M9 17h6" />
    </Icon>
);
export const SpeechIcon = (p: IconProps) => (
    <Icon {...p}>
        <path d="M5 4h14a2 2 0 012 2v9a2 2 0 01-2 2h-7l-5 4v-4H5a2 2 0 01-2-2V6a2 2 0 012-2z" />
        <path d="M8 9h8M8 12.5h5" />
    </Icon>
);
export const GridIcon = (p: IconProps) => (
    <Icon {...p}>
        <rect x="4" y="4" width="7" height="7" rx="1.5" />
        <rect x="13" y="4" width="7" height="7" rx="1.5" />
        <rect x="4" y="13" width="7" height="7" rx="1.5" />
        <rect x="13" y="13" width="7" height="7" rx="1.5" />
    </Icon>
);
export const HistoryIcon = (p: IconProps) => (
    <Icon {...p}>
        <path d="M3 12a9 9 0 103-6.7L3 8" />
        <path d="M3 3v5h5M12 7v5l3 2" />
    </Icon>
);
export const SwingIcon = (p: IconProps) => (
    <Icon {...p}>
        <path d="M3 6l6 8 4-4 8 9" />
        <path d="M3 20h18" />
    </Icon>
);
export const LockIcon = (p: IconProps) => (
    <Icon {...p}>
        <rect x="4" y="11" width="16" height="10" rx="2" />
        <path d="M8 11V7a4 4 0 0 1 8 0v4" />
    </Icon>
);

interface StarIconProps extends IconProps {
    readonly filled?: boolean;
}

/** 관심종목 ☆/★. `filled`면 `currentColor`로 채운다 — 테두리와 같은 색이라 테마와 함께 바뀐다. */
export const StarIcon = ({ filled = false, className }: StarIconProps) => (
    <svg
        aria-hidden="true"
        viewBox="0 0 24 24"
        className={className ?? 'size-4'}
        fill={filled ? 'currentColor' : 'none'}
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
    >
        <path d="m12 3 2.9 5.9 6.5.9-4.7 4.6 1.1 6.5L12 17.8 6.2 20.9l1.1-6.5L2.6 9.8l6.5-.9z" />
    </svg>
);

/**
 * 별이 붙은 목록. 헤더의 "내 종목"이 쓴다 — 종목 화면의 ☆(담기)와 같은 별 하나로 두면 두 버튼이 같은 일로 보이고, 줄만
 * 그리면 햄버거 메뉴와 구분되지 않는다. `filled`면 별만 채운다(담은 종목이 있음).
 */
export const StarListIcon = ({ filled = false, className }: StarIconProps) => (
    <Icon className={className}>
        <path d="M4 6h16M4 12h7M4 18h6" />
        <path
            d="M17.2 12.1 18.3 14.8 21.3 15.1 19.1 17 19.7 19.9 17.2 18.3 14.7 19.9 15.3 17 13.1 15.1 16.1 14.8z"
            fill={filled ? 'currentColor' : 'none'}
            strokeWidth="1.5"
        />
    </Icon>
);

/** 저절로 넘어가는 것을 멈춘다. */
export const PauseIcon = ({ className }: IconProps) => (
    <Icon className={className}>
        <path d="M9 5v14M15 5v14" />
    </Icon>
);

/** 멈춘 것을 다시 돌린다. */
export const PlayIcon = ({ className }: IconProps) => (
    <Icon className={className}>
        <path d="M7 5l12 7-12 7z" />
    </Icon>
);

interface BellIconProps extends IconProps {
    readonly filled?: boolean;
}

/** 알림 종. `filled`면 몸통을 `currentColor`로 채운다(받는 중) — 테두리와 같은 색이라 테마와 함께 바뀐다. */
export const BellIcon = ({ filled = false, className }: BellIconProps) => (
    <svg
        aria-hidden="true"
        viewBox="0 0 24 24"
        className={className ?? 'size-4'}
        fill="none"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
    >
        <path
            d="M6 16v-5a6 6 0 0 1 12 0v5l1.5 2.5h-15z"
            fill={filled ? 'currentColor' : 'none'}
        />
        <path d="M10 21a2.2 2.2 0 0 0 4 0" />
    </svg>
);

/** AI 응답 평가 👍. 선택 상태는 색과 `aria-pressed`로 나타내므로 윤곽선만 그린다. */
export const ThumbsUpIcon = (p: IconProps) => (
    <Icon {...p}>
        <path d="M7 10v11" />
        <path d="M7 10l4-7a2 2 0 0 1 3 2l-1 4h6a2 2 0 0 1 2 2.3l-1.3 7A2 2 0 0 1 17.7 20H7" />
        <path d="M3 10h4v11H3z" />
    </Icon>
);

/** AI 응답 평가 👎. */
export const ThumbsDownIcon = (p: IconProps) => (
    <Icon {...p}>
        <path d="M17 14V3" />
        <path d="M17 14l-4 7a2 2 0 0 1-3-2l1-4H5a2 2 0 0 1-2-2.3l1.3-7A2 2 0 0 1 6.3 4H17" />
        <path d="M17 3h4v11h-4z" />
    </Icon>
);
export const ImageIcon = (p: IconProps) => (
    <Icon {...p}>
        <rect x="3.5" y="4.5" width="17" height="15" rx="2" />
        <circle cx="9" cy="10" r="1.6" />
        <path d="M4 17.5l4.5-4.5 3.5 3.5 3-3 5 5" />
    </Icon>
);
