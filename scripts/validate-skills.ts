import {
    COMPUTED_CARD_KINDS,
    getCandlePatternLabel,
    getMultiCandlePatternLabel,
    STRATEGY_OVERLAY_KINDS,
} from '@y0ngha/siglens-core';
import type {
    CandlePattern,
    CycleCardKind,
    MultiCandlePattern,
    SignalType,
    SkillUsageRole,
} from '@y0ngha/siglens-core';
import { glob } from 'glob';
import matter from 'gray-matter';
/**
 * Skill frontmatter validation gate.
 *
 * Loads every `skills/**\/*.md`, validates each file's `gating` block against
 * the snake_case schema, and cross-checks every `triggers` value against the
 * detectSignals signal catalog + candle-pattern catalog exported by
 * `@y0ngha/siglens-core` (the resolved core — see STEP-0 finding: siglens
 * consumes the core via the bare package specifier, never via `@/domain`) plus
 * the hand-mirrored chart-pattern pre-screener catalog (`PATTERN_TRIGGER_CATALOG`).
 *
 * Trigger validation is **type-aware**: a skill's own `type` selects which one
 * of the three trigger vocabularies its `triggers` entries must belong to —
 * `type: pattern` → chart-pattern pre-screener ids only, `type: candlestick` →
 * candle-pattern names only, every other gated type → detectSignals catalog
 * names only. A trigger valid in one vocabulary but wrong for the skill's own
 * `type` is rejected the same as an unknown name.
 *
 * Exits non-zero on any of:
 *   - frontmatter that cannot be parsed,
 *   - a skill with no `gating` block at all (explicit gating is required —
 *     see skills/CLAUDE.md),
 *   - a `gating` block missing a required field / with an invalid value,
 *   - an unreachable gated skill (no triggers and no state predicate),
 *   - a `triggers` entry that is not a known catalog signal, candle pattern, or
 *     chart-pattern id — or that belongs to the wrong vocabulary for the
 *     skill's own `type`,
 *   - a `gating.timeframes` value that is not a non-empty list of distinct
 *     timeframe names (core reads a bad value as absent, so this is the only guard),
 *   - a `usage_roles` value missing/invalid on an indicator_guide skill or
 *     present on any other type,
 *   - a `display.chart.color` that is not a 6-digit hex,
 *   - an `overlay_kind` on a non-strategy skill or with an unknown value,
 *   - an `indicator_guide` without `computed_card` that is neither a reference doc nor listed in
 *     `CARDLESS_INDICATOR_GUIDES`, or an entry of that list whose file is gone,
 *   - a digest that quotes Bulkowski as a SIGLENS measurement or as a
 *     percentage, gives a breakout or target outcome rate as a percentage, or
 *     calls a direction a coin flip (`findDigestEvidenceErrors`).
 *
 * Run via `yarn validate:skills`; wired into CI.
 */
import { readFileSync } from 'node:fs';
import { dirname, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
    SKILL_STATE_FEATURES,
    SKILL_STATE_PREDICATE_KINDS,
    VALID_STATE_PAIRS,
} from '../src/entities/skill/lib/parseGating';
import { TIMEFRAMES } from '../src/shared/config/market';
import { extractDigestSection } from './skills-digest';

const SCRIPT_DIR = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = join(SCRIPT_DIR, '..');
const SKILLS_DIR = join(REPO_ROOT, 'skills');

/**
 * Every detectSignals catalog entry (post-PR1, bidirectional). Declared
 * `satisfies readonly SignalType[]` so a drift between this list and the core's
 * `SignalType` union surfaces as a tsc error here. The exhaustiveness check
 * below additionally fails the build if the union grows but this list does not.
 */
const SIGNAL_CATALOG = [
    'rsi_oversold',
    'rsi_overbought',
    'rsi_bullish_divergence',
    'rsi_bearish_divergence',
    'golden_cross',
    'death_cross',
    'short_ma_bullish_cross',
    'short_ma_bearish_cross',
    'macd_bullish_cross',
    'macd_bearish_cross',
    'macd_histogram_bullish_convergence',
    'macd_histogram_bearish_convergence',
    'bollinger_lower_bounce',
    'bollinger_upper_breakout',
    'bollinger_percentb_oversold',
    'bollinger_percentb_overbought',
    'bollinger_squeeze_bullish',
    'bollinger_squeeze_bearish',
    'supertrend_bullish_flip',
    'supertrend_bearish_flip',
    'parabolic_sar_flip',
    'parabolic_sar_bearish_flip',
    'ichimoku_cloud_breakout',
    'ichimoku_cloud_breakdown',
    'cci_bullish_cross',
    'cci_bearish_cross',
    'dmi_bullish_cross',
    'dmi_bearish_cross',
    'cmf_bullish_flip',
    'cmf_bearish_flip',
    'mfi_oversold_bounce',
    'mfi_overbought_reversal',
    'keltner_upper_breakout',
    'keltner_lower_breakout',
    'squeeze_momentum_bullish',
    'squeeze_momentum_bearish',
    'support_proximity_bullish',
    'resistance_proximity_bearish',
    'new_52w_high',
    'new_52w_low',
    'gap_up',
    'gap_down',
] as const satisfies readonly SignalType[];

// Exhaustiveness guard: if the core's SignalType union ever contains a member
// not listed above, `missing` becomes a non-`never` type and tsc fails here.
type MissingSignal = Exclude<SignalType, (typeof SIGNAL_CATALOG)[number]>;
const _signalCatalogIsExhaustive: MissingSignal extends never ? true : never =
    true;
void _signalCatalogIsExhaustive;

const SIGNAL_SET = new Set<string>(SIGNAL_CATALOG);

/**
 * Chart-pattern pre-screener candidates — the 22 `ChartPatternId` values the
 * core's `screenChartPatterns()` can flag on a chart. When a pattern is a
 * plausible candidate, its detailed pattern skill is gated in via an `event`
 * trigger (exactly the way a detectSignals catalog entry gates an
 * indicator/strategy skill). These live in a separate catalog from
 * SIGNAL_CATALOG on purpose: they are `ChartPatternId` values, not `SignalType`
 * members, so the SIGNAL_CATALOG `satisfies readonly SignalType[]` clause (and
 * its exhaustiveness guard) would reject them.
 *
 * Version note: this tuple is hand-mirrored from the core's `ChartPatternId`
 * union (siglens-core `domain/types`). As of the pinned core version
 * (0.31.0), `ChartPatternId` is still annotated `@internal` in the core and
 * is not re-exported from the package's public root barrel (the package has
 * no subpath exports either, so there is no public import path for it at
 * all) — confirmed by checking `node_modules/@y0ngha/siglens-core/dist/index.d.ts`
 * and the package's `exports` map. A `satisfies readonly ChartPatternId[]` +
 * exhaustiveness guard (mirroring SIGNAL_CATALOG above) therefore is not
 * possible yet; this tuple must stay a hand-maintained, untyped mirror until
 * the core promotes `ChartPatternId` to a public export. Once it does,
 * tighten this to the `satisfies`/exhaustiveness-guard pattern so a future
 * drift in the pattern union fails the build here instead of silently
 * accepting a stale id.
 */
export const PATTERN_TRIGGER_CATALOG = [
    'head_and_shoulders',
    'inverse_head_and_shoulders',
    'double_top',
    'double_bottom',
    'triple_top',
    'triple_bottom',
    'ascending_triangle',
    'descending_triangle',
    'symmetrical_triangle',
    'ascending_wedge',
    'descending_wedge',
    'bull_flag',
    'bear_flag',
    'pennant',
    'rectangle',
    'cup_and_handle',
    'rounding_bottom',
    'rounding_top',
    'high_tight_flag',
    'ascending_channel',
    'descending_channel',
    'broadening_formation',
] as const;

const PATTERN_TRIGGER_SET = new Set<string>(PATTERN_TRIGGER_CATALOG);

/** A trigger is a valid candle pattern when the core has a label for it. */
const isCandlePattern = (name: string): boolean =>
    // (a) why cast: the label getters are typed to accept only the
    // CandlePattern / MultiCandlePattern unions, but `name` is an arbitrary
    // frontmatter string we are probing for membership.
    // (b) why safe: both getters return `undefined` for any unknown key, and we
    // use only the truthiness of the result — we never treat `name` as a real
    // pattern — so casting an out-of-union string is runtime-safe.
    getCandlePatternLabel(name as CandlePattern) !== undefined ||
    getMultiCandlePatternLabel(name as MultiCandlePattern) !== undefined;

/**
 * The trigger vocabulary a skill's `event` triggers must draw from, selected
 * by the skill's own `type`. A trigger valid in a *different* vocabulary
 * (e.g. a candle name on a `pattern` skill) is still rejected — each skill
 * type owns exactly one vocabulary; see skills/CLAUDE.md's event-triggers
 * section for the authored version of this table.
 *
 *   - `pattern`      → `type: pattern` skills (chart-pattern pre-screener ids)
 *   - `candlestick`  → `type: candlestick` skills (candle-pattern names)
 *   - `signal`       → every other gated type (`indicator_guide`, `strategy`,
 *                      `support_resistance`, or an absent/unknown `type`) —
 *                      detectSignals catalog names only. No skill file
 *                      currently mixes candle names into this vocabulary, so
 *                      it is not extended to accept them (see PR #673 review).
 */
type TriggerVocabulary = 'pattern' | 'candlestick' | 'signal';

const triggerVocabularyForType = (type: unknown): TriggerVocabulary => {
    if (type === 'pattern') return 'pattern';
    if (type === 'candlestick') return 'candlestick';
    return 'signal';
};

const isValidTriggerForVocabulary = (
    name: string,
    vocabulary: TriggerVocabulary
): boolean => {
    switch (vocabulary) {
        case 'pattern':
            return PATTERN_TRIGGER_SET.has(name);
        case 'candlestick':
            return isCandlePattern(name);
        case 'signal':
            return SIGNAL_SET.has(name);
    }
};

/** Per-file error hint naming the vocabulary a rejected trigger should have come from. */
const triggerVocabularyErrorHint = (vocabulary: TriggerVocabulary): string => {
    switch (vocabulary) {
        case 'pattern':
            return 'type: pattern skills may only trigger on a PATTERN_TRIGGER_CATALOG chart-pattern pre-screener id';
        case 'candlestick':
            return 'type: candlestick skills may only trigger on a candle-pattern name the core has a label for';
        case 'signal':
            return 'this skill type may only trigger on a detectSignals catalog entry (not a candle pattern or chart-pattern id)';
    }
};

interface SkillError {
    file: string;
    message: string;
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
    typeof value === 'object' && value !== null && !Array.isArray(value);

/**
 * Mirror of USAGE_ROLE_ORDER in src/entities/skill/lib/parseUsageRoles.ts and siglens-core's
 * confidenceLevel module. Keep all three in sync: when the core adds a new
 * SkillUsageRole, update this array and the parseUsageRoles.ts copy (+ its satisfies
 * clause) in the same commit. The satisfies + exhaustiveness guard below fail
 * the build here if this copy drifts behind the core union.
 */
const USAGE_ROLE_ORDER = [
    'signal',
    'confirmation',
    'regime',
    'measurement',
    'risk',
] as const satisfies readonly SkillUsageRole[];

type MissingUsageRole = Exclude<
    SkillUsageRole,
    (typeof USAGE_ROLE_ORDER)[number]
>;
const _usageRolesAreExhaustive: MissingUsageRole extends never ? true : never =
    true;
void _usageRolesAreExhaustive;

// O(1) membership that accepts an arbitrary `string` directly — mirrors the
// USAGE_ROLE_SET in src/entities/skill/lib/parseUsageRoles.ts and avoids a widening cast.
const USAGE_ROLE_SET: ReadonlySet<string> = new Set<string>(USAGE_ROLE_ORDER);

/**
 * Validate the `usage_roles` field for a skill.
 *
 * Rules:
 * - `type: indicator_guide` with `gating.tier: always_on` → `usage_roles` is
 *   optional (always-on skills are injected unconditionally; role-based routing
 *   does not apply). If present, it must still be a valid array.
 * - `type: indicator_guide` (all other cases) → `usage_roles` REQUIRED,
 *   non-empty array of known roles in canonical order, no duplicates.
 * - any other type → `usage_roles` MUST be absent (build error if present).
 *
 * Returns a single error string, or null when the field is valid.
 */
function validateUsageRoles(
    type: unknown,
    raw: unknown,
    gating: unknown
): string | null {
    if (type !== 'indicator_guide') {
        return raw !== undefined
            ? 'usage_roles is only allowed on type: indicator_guide'
            : null;
    }
    // always_on indicator_guide skills are injected unconditionally — usage_roles
    // is optional. Skip the required-field check but still validate content if present.
    const isAlwaysOn = isRecord(gating) && gating.tier === 'always_on';
    if (raw === undefined && isAlwaysOn) return null;
    if (!Array.isArray(raw) || raw.length === 0) {
        return 'indicator_guide requires a non-empty usage_roles array';
    }
    // A Set preserves insertion order in JS, so iterating `seen` reflects the
    // input order — no parallel array needed for the canonical-order check.
    const seen = new Set<string>();
    for (const r of raw) {
        if (typeof r !== 'string' || !USAGE_ROLE_SET.has(r)) {
            return `invalid usage_role: ${String(r)}`;
        }
        if (seen.has(r)) return `duplicate usage_role: ${r}`;
        seen.add(r);
    }
    const canonical = USAGE_ROLE_ORDER.filter(o => seen.has(o));
    if (canonical.join(',') !== [...seen].join(',')) {
        return `usage_roles must be in canonical order: [${canonical.join(', ')}]`;
    }
    return null;
}

/** `display.chart.color`는 6자리 hex만 허용한다 — 차트 작도 렌더러(`useChartOverlays`의
 * `withOpacity`)가 강조·흐림용 불투명도를 hex 뒤에 알파 두 자리로 붙이기 때문에,
 * `rgb()`·색 이름 같은 다른 CSS 값은 흐림 처리가 조용히 빠진다. */
const CHART_COLOR_PATTERN = /^#[0-9a-f]{6}$/i;

function validateDisplayColor(display: unknown): string | null {
    if (!isRecord(display) || !isRecord(display.chart)) return null;
    const color = display.chart.color;
    if (color === undefined) return null;
    return typeof color === 'string' && CHART_COLOR_PATTERN.test(color)
        ? null
        : `\`display.chart.color\` must be a 6-digit hex color like "#26a69a" (got ${String(color)}).`;
}

// core's own list — no copy to drift (siglens #903 review suggestion).
const OVERLAY_KIND_SET: ReadonlySet<string> = new Set<string>(
    STRATEGY_OVERLAY_KINDS
);

/** `overlay_kind`는 전략 스킬 전용이고 값이 틀리면 core가 그 전략 작도를 전부 버린다 —
 * 오타가 "작도가 조용히 사라짐"으로만 드러나지 않게 빌드에서 막는다. */
function validateOverlayKind(type: unknown, raw: unknown): string | null {
    if (raw === undefined) return null;
    if (type !== 'strategy')
        return '`overlay_kind` is only allowed on type: strategy';
    return typeof raw === 'string' && OVERLAY_KIND_SET.has(raw)
        ? null
        : `\`overlay_kind\` must be one of ${STRATEGY_OVERLAY_KINDS.join(' | ')} (got ${String(raw)}).`;
}

// core's own list — a catalog tag is checked against it, never a local copy.
const COMPUTED_CARD_KIND_SET: ReadonlySet<string> = new Set<string>(
    COMPUTED_CARD_KINDS
);

/**
 * The `computed_card` values a strategy skill may carry; every other kind belongs to an `indicator_guide`.
 * Core exports no cycle-only list, so the record is tied to `CycleCardKind`: a new cycle kind is a
 * compile error here until it is listed.
 */
const CYCLE_CARD_KINDS = Object.keys({
    ma_cycle: true,
    macd_cycle: true,
} satisfies Record<CycleCardKind, true>);
const CYCLE_CARD_KIND_SET: ReadonlySet<string> = new Set<string>(
    CYCLE_CARD_KINDS
);

interface ComputedCardOptions {
    /**
     * Every `indicator_guide` that is not a reference doc (`_core/`, the SMC full guide) must
     * carry a tag: without one core builds no card and the panel silently loses that indicator.
     */
    readonly requireOnIndicatorGuide: boolean;
}

/**
 * `computed_card` makes core build this skill's card in code from the lines the prompt
 * prints (the model no longer writes it). A wrong value drops the card without an error
 * (core ignores an unknown kind), so the build rejects it first.
 */
function validateComputedCard(
    type: unknown,
    raw: unknown,
    options: ComputedCardOptions
): string | null {
    if (raw === undefined) {
        return type === 'indicator_guide' && options.requireOnIndicatorGuide
            ? '`computed_card` is required on a non-reference `indicator_guide` (core builds no card without it).'
            : null;
    }
    if (type !== 'indicator_guide' && type !== 'strategy') {
        return '`computed_card` is only allowed on type: indicator_guide or strategy';
    }
    if (typeof raw !== 'string' || !COMPUTED_CARD_KIND_SET.has(raw)) {
        return `\`computed_card\` must be one of ${COMPUTED_CARD_KINDS.join(' | ')} (got ${String(raw)}).`;
    }
    const isCycle = CYCLE_CARD_KIND_SET.has(raw);
    if (type === 'strategy' && !isCycle) {
        return `\`computed_card: ${raw}\` is an indicator card kind; a strategy takes ${CYCLE_CARD_KINDS.join(' | ')}.`;
    }
    if (type === 'indicator_guide' && isCycle) {
        return `\`computed_card: ${raw}\` is a cycle card kind; an indicator_guide takes an indicator card kind.`;
    }
    return null;
}

/**
 * Validate a single skill's frontmatter `data`. Returns the list of error
 * messages (empty when the skill is valid). Exported for unit testing without
 * spawning the CLI.
 */
export const validateSkillData = (
    data: Record<string, unknown>,
    options: ComputedCardOptions = { requireOnIndicatorGuide: false }
): string[] => {
    const computedCardError = validateComputedCard(
        data.type,
        data.computed_card,
        options
    );
    const usageRolesError = validateUsageRoles(
        data.type,
        data.usage_roles,
        data.gating
    );
    const displayColorError = validateDisplayColor(data.display);
    const overlayKindError = validateOverlayKind(data.type, data.overlay_kind);

    // Explicit gating is mandatory (skills/CLAUDE.md's explicit-gating
    // policy): a skill with no `gating` block at all is a validation error,
    // not "intentionally untagged". This retires the old fail-open behavior
    // where an absent block skipped gating validation entirely.
    if (!('gating' in data)) {
        return [
            ...(usageRolesError !== null ? [usageRolesError] : []),
            ...(displayColorError !== null ? [displayColorError] : []),
            ...(overlayKindError !== null ? [overlayKindError] : []),
            ...(computedCardError !== null ? [computedCardError] : []),
            'missing `gating` block — every skill must declare `gating.tier` (see skills/CLAUDE.md explicit-gating policy).',
        ];
    }

    return [
        ...(usageRolesError !== null ? [usageRolesError] : []),
        ...(displayColorError !== null ? [displayColorError] : []),
        ...(overlayKindError !== null ? [overlayKindError] : []),
        ...(computedCardError !== null ? [computedCardError] : []),
        ...validateGatingTimeframes(data.gating),
        ...validateGating(data.gating, data.type),
    ];
};

/**
 * `gating.timeframes` is optional on every tier. The allowed names are the runtime parser's own
 * list (`TIMEFRAMES`), so the two cannot drift.
 */
function validateGatingTimeframes(gating: unknown): string[] {
    if (!isRecord(gating) || gating.timeframes === undefined) return [];
    const raw = gating.timeframes;
    if (!Array.isArray(raw) || raw.length === 0) {
        return ['`gating.timeframes` must be a non-empty list when present.'];
    }
    const known: ReadonlySet<unknown> = new Set(TIMEFRAMES);
    return raw.flatMap((name: unknown, index) => {
        if (!known.has(name)) {
            return [
                `unknown \`gating.timeframes\` entry "${String(name)}" — use ${TIMEFRAMES.join(' | ')}.`,
            ];
        }
        return raw.indexOf(name) === index
            ? []
            : [`duplicate \`gating.timeframes\` entry "${String(name)}".`];
    });
}

function validateGating(gating: unknown, type: unknown): string[] {
    if (!isRecord(gating)) {
        return ['`gating` must be a mapping.'];
    }

    const tier = gating.tier;
    if (tier !== 'always_on' && tier !== 'gated') {
        return [
            `\`gating.tier\` must be 'always_on' or 'gated' (got ${String(tier)}).`,
        ];
    }
    if (tier === 'always_on') return [];

    const signalKind = gating.signal_kind;
    if (signalKind !== 'event' && signalKind !== 'state') {
        return [
            `gated skill requires \`signal_kind\` of 'event' or 'state' (got ${String(signalKind)}).`,
        ];
    }

    if (signalKind === 'event') {
        const triggers = gating.triggers;
        if (!Array.isArray(triggers) || triggers.length === 0) {
            return [
                'event-gated skill is unreachable: `triggers` is missing or empty.',
            ];
        }
        const vocabulary = triggerVocabularyForType(type);
        return triggers.flatMap(trigger => {
            if (typeof trigger !== 'string') {
                return [
                    `\`triggers\` entry is not a string: ${String(trigger)}.`,
                ];
            }
            if (!isValidTriggerForVocabulary(trigger, vocabulary)) {
                return [
                    `unknown trigger "${trigger}" — ${triggerVocabularyErrorHint(vocabulary)}.`,
                ];
            }
            return [];
        });
    }

    const state = gating.state;
    if (!isRecord(state)) {
        return [
            'state-gated skill is unreachable: `state` predicate is missing.',
        ];
    }
    const feature = state.feature;
    const predicate = state.predicate;
    if (
        typeof feature !== 'string' ||
        // Tuple `.includes` is typed to its own members; widen to readonly string[].
        !(SKILL_STATE_FEATURES as readonly string[]).includes(feature)
    ) {
        return [`invalid \`state.feature\`: ${String(feature)}.`];
    }
    if (
        typeof predicate !== 'string' ||
        // Tuple `.includes` is typed to its own members; widen to readonly string[].
        !(SKILL_STATE_PREDICATE_KINDS as readonly string[]).includes(predicate)
    ) {
        return [`invalid \`state.predicate\`: ${String(predicate)}.`];
    }
    if (!VALID_STATE_PAIRS.has(`${feature}:${predicate}`)) {
        return [
            `unreachable state predicate: (${feature}, ${predicate}) is never evaluated by the core — use the supported predicate for this feature.`,
        ];
    }
    return [];
}

/**
 * Bulkowski's figures are literature (US stocks), not SIGLENS measurements, and the digest is the only skill text the
 * prompt sees: a percentage there gets quoted to the user as if SIGLENS had measured it, and "coin flip" / "about as
 * often as not" reads as a measured 50%. The digest states his results in words only.
 *
 * A line that cites Bulkowski or thepatternsite may still carry a percentage that is part of a definition, not one
 * of his results. Those phrases are listed exactly; anything else with a `%` on such a line fails.
 */
export const DIGEST_DEFINITIONAL_PERCENT_PHRASES: readonly string[] = [
    // The standard disclaimer itself: it forbids restating a figure "as a ratio such as 50%".
    'a ratio such as 50% or 반반',
    // High tight flag pole: the pattern's defining minimum rise.
    '≥+90% from pole base',
    '≥90% in ≤2 months',
    // The app's conservative target (half the pattern height), named in the geometry instructions.
    '보수 목표가(50%)',
];

const DIGEST_FORBIDDEN_PHRASES: readonly (readonly [string, RegExp])[] = [
    ['Measured (Bulkowski', /Measured \(Bulkowski/],
    ['about as often as not', /about as often as not/i],
    ['coin flip', /coin flip/i],
];
const BULKOWSKI_CITATION = /Bulkowski|thepatternsite/i;
const PERCENT = /\d(?:[\d.,]*)\s?%/;
/**
 * One percentage that can be an outcome rate: below 100 and stated flat. A multiple ("150%"), a range ("1–2%") and a
 * bound ("≥30%", "at least 70%") are not.
 */
const FLAT_RATE = String.raw`(?<![\d.,–-])(?<![≥≤<>+]\s?)(?<!\b(?:at least|at most|more than|less than|up to|over|under|above|below)\s)\d{1,2}(?:\.\d+)?\s?%`;
/**
 * A line that forbids something names the figure it forbids ("Never state a 60% chance of a breakout", "Do not add
 * figures, e.g. a failure rate of 14%"), so a line with one of these words is not checked for outcome rates. The whole
 * line is skipped, not the rest of a sentence: a sentence end cannot be told from the period of "e.g." or "1.5x".
 */
const PROHIBITION = /\b(?:never|not|don['’]t)\b/i;
const outcomeRate = (before: string, after: string): RegExp =>
    new RegExp(`${before}${FLAT_RATE}${after}`, 'i');
const BREAK_OR_TARGET = String.raw`\b(?:break(?:s|outs?|downs?)?|targets?)\b`;
/**
 * A breakout or target outcome rate on a line that does not name Bulkowski: without the name core leaves the line
 * unmarked, so the model quotes the figure as a measurement. This is a CI gate, so it favours precision: only the
 * phrasings beside each pattern are covered, and anything that could also be a threshold passes. Known to pass:
 * "63% upward breakout" (reads like "a 2% upward break"), "It breaks up 53%", "Target met: 66%" (reads like "Target hit:
 * 50% off"), "54% reach the full target", and any rate on a line with a prohibition word ({@link PROHIBITION}).
 */
const OUTCOME_RATES: readonly RegExp[] = [
    // "14% of down breakouts", "60% of all upward breaks"
    outcomeRate(
        '',
        String.raw`\s+of\s+(?:(?:all|his|up|down|upward|downward|bullish|bearish)[\s-]+){0,3}break(?:s|outs|downs)\b(?!['’]|[\s-]+(?:volume|average|range|height)\b)`
    ),
    // "Breakouts are upward 60% of the time." (the phrase must end there: "of the time-of-day average" is a volume basis)
    outcomeRate(
        String.raw`${BREAK_OR_TARGET}[^.,;%]*`,
        String.raw`\s+of\s+the\s+time(?=\s*(?:[.,;:)]|$))`
    ),
    // "Price reaches the target in 61% of cases"
    outcomeRate(
        String.raw`${BREAK_OR_TARGET}[^.,;%]*\bin\s+(?:(?:only|about)\s+)?`,
        String.raw`\s+of\s+(?:(?:all|his|the)\s+)?cases\b`
    ),
    // "Down breakouts: only 14% of them reach it"
    outcomeRate(
        String.raw`\bbreak(?:s|outs|downs)\b[^.,;%]*`,
        String.raw`\s+of\s+(?:them|these|those)\s+(?:reach(?:ed)?|met|meet|hit|fail(?:ed)?)\b`
    ),
    // "61% met their target", "14% of them reach the full target"
    outcomeRate(
        '',
        String.raw`\s+(?:(?:met|meet|reach(?:ed)?|hit)\s+their|of\s+(?:them|these|those|cases|patterns)\s+(?:met|meet|reach(?:ed)?|hit)\b[^.,;%]*)\s+targets?\b`
    ),
    // "failure rate 25%", "Target hit rate is 14%"
    outcomeRate(
        String.raw`\b(?:failure|success|hit)\s+rates?(?:\s+(?:is|was|of|only|about))*\s*:?\s*`,
        ''
    ),
    // "Upward breakout probability 60%", "Up breakout rate: 60%" (not a speed: "breakout rate: 5% per bar")
    outcomeRate(
        String.raw`${BREAK_OR_TARGET}\s+(?:probability|chance|rate)(?:\s+(?:is|was|of))?\s*:?\s*`,
        String.raw`(?!\s*(?:per|a)\b)`
    ),
    // "A 60% chance of an upward breakout"
    outcomeRate(
        '',
        String.raw`\s+(?:probability|chance)\s+of\s+[^.,;%]*${BREAK_OR_TARGET}`
    ),
    // "Percentage meeting price target: 61%"
    outcomeRate(
        String.raw`\b(?:percentage|percent|share)\s+(?:meeting|reaching|hitting)\s+(?:(?:the|its|their|price|full)\s+)*targets?(?:\s+(?:is|was))?\s*:?\s*`,
        ''
    ),
];

/** Digest lines that present Bulkowski's study as a measurement or a percentage. A file without a digest has none. */
export function findDigestEvidenceErrors(content: string): string[] {
    const section = extractDigestSection(content);
    if (section.kind !== 'ok') return [];
    return section.digestText.split('\n').flatMap((line, index) => {
        const where = `digest line ${index + 1}`;
        const forbidden = DIGEST_FORBIDDEN_PHRASES.filter(([, pattern]) =>
            pattern.test(line)
        ).map(
            ([phrase]) =>
                `${where}: "${phrase}" — describe Bulkowski's study in words (literature, not a SIGLENS measurement); say "no reliable direction" instead of a coin flip.`
        );
        const definitionsRemoved = DIGEST_DEFINITIONAL_PERCENT_PHRASES.reduce(
            (text, phrase) => text.replaceAll(phrase, ''),
            line
        );
        const percent =
            BULKOWSKI_CITATION.test(line) && PERCENT.test(definitionsRemoved)
                ? [
                      `${where}: a percentage on a line citing Bulkowski — state his result in words. A defining threshold goes in DIGEST_DEFINITIONAL_PERCENT_PHRASES.`,
                  ]
                : [];
        // A line citing Bulkowski is already covered by `percent`, so each line reports one percentage error at most.
        const outcome =
            !BULKOWSKI_CITATION.test(line) &&
            !PROHIBITION.test(line) &&
            OUTCOME_RATES.some(pattern => pattern.test(definitionsRemoved))
                ? [
                      `${where}: a breakout or target outcome given as a percentage — state the result in words and name its source.`,
                  ]
                : [];
        return [...forbidden, ...percent, ...outcome];
    });
}

/** `_core/` docs and the SMC full guide are reference text: core builds no card for them. */
const isReferenceDoc = (rel: string, data: Record<string, unknown>): boolean =>
    rel.split('/').includes('_core') || data.smc_full_guide === true;

/**
 * Indicator guides that explain a printed line core builds no card for. Each entry names that line,
 * because reading it is the only reason the guide is useful without a card. A guide for a line that
 * has a card kind is tagged with `computed_card` instead of being listed here.
 */
export const CARDLESS_INDICATOR_GUIDES: readonly string[] = [
    // `- Volume: last finished bar (…) x× 20-bar average` in ## Indicator State.
    'skills/indicators/relative-volume.md',
];

/** Listed guides with no file behind them, so a rename or removal cannot leave a stale exemption. */
export function findStaleCardlessGuides(
    files: readonly string[],
    listed: readonly string[] = CARDLESS_INDICATOR_GUIDES
): SkillError[] {
    const existing = new Set(files);
    return listed
        .filter(file => !existing.has(file))
        .map(file => ({
            file,
            message:
                'listed in `CARDLESS_INDICATOR_GUIDES` but the file does not exist — remove or rename the entry.',
        }));
}

interface FileResult {
    hasGating: boolean;
    errors: SkillError[];
}

/**
 * Read + validate one skill file. Returns its errors (with file context) and
 * whether it carries a gating block. Exported for unit testing the fail-closed
 * parse-failure branches (unparseable YAML, non-mapping frontmatter) without
 * spawning the CLI.
 */
export const parseSkillFile = (file: string): FileResult => {
    const rel = relative(REPO_ROOT, file);
    const withFile = (message: string): SkillError => ({ file: rel, message });

    const content = readFileSync(file, 'utf-8');
    let data: Record<string, unknown>;
    try {
        const parsed = matter(content);
        if (!isRecord(parsed.data)) {
            return {
                hasGating: false,
                errors: [withFile('frontmatter is missing or not a mapping.')],
            };
        }
        data = parsed.data;
    } catch (error) {
        const reason = error instanceof Error ? error.message : String(error);
        return {
            hasGating: false,
            errors: [withFile(`failed to parse frontmatter: ${reason}`)],
        };
    }

    return {
        hasGating: 'gating' in data,
        errors: [
            ...validateSkillData(data, {
                requireOnIndicatorGuide:
                    !isReferenceDoc(rel, data) &&
                    !CARDLESS_INDICATOR_GUIDES.includes(
                        rel.split(sep).join('/')
                    ),
            }),
            ...findDigestEvidenceErrors(content),
        ].map(withFile),
    };
};

const main = async (): Promise<void> => {
    // `CLAUDE.md` is authoring documentation, not a skill file — it has no
    // frontmatter at all and must not be validated as one.
    const allFiles = await glob('**/*.md', {
        cwd: SKILLS_DIR,
        absolute: true,
        ignore: ['CLAUDE.md'],
    });
    // `.sort()` not `.toSorted()`: scripts/ isn't covered by the main tsconfig's
    // esnext lib, so Array.prototype.toSorted isn't available; the spread copies
    // the array first so the original is not mutated.
    const files = [...allFiles].sort();

    const parsed = files.map(file => parseSkillFile(file));
    const withGating = parsed.filter(p => p.hasGating).length;
    const errors: SkillError[] = [
        ...parsed.flatMap(p => p.errors),
        ...findStaleCardlessGuides(
            files.map(file => relative(REPO_ROOT, file).split(sep).join('/'))
        ),
    ];

    if (errors.length > 0) {
        console.error(
            `\n✖ Skill validation failed (${errors.length} error${errors.length === 1 ? '' : 's'}):\n`
        );
        for (const { file, message } of errors) {
            console.error(`  ${file}\n    ${message}`);
        }
        console.error('');
        process.exit(1);
    }

    console.log(
        `✓ Validated ${files.length} skill file${files.length === 1 ? '' : 's'} (${withGating} tagged with gating).`
    );
};

// Run the CLI only when executed directly (`tsx scripts/validate-skills.ts`),
// not when imported by the unit test, which exercises `validateSkillData`.
const executedDirectly =
    process.argv[1] !== undefined &&
    fileURLToPath(import.meta.url) === process.argv[1];

if (executedDirectly) {
    main().catch((error: unknown) => {
        const reason = error instanceof Error ? error.message : String(error);
        console.error(`✖ validate-skills crashed: ${reason}`);
        process.exit(1);
    });
}
