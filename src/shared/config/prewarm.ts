/**
 * Pre-warm submits have no user-chosen model (SEO pre-warm runs without a
 * request context), so core's provider fallback (DEEPSEEK_FALLBACK_MODEL, now gpt-6-luna)
 * is always safe to opt into: there is no user preference to override.
 */
export const PREWARM_PROVIDER_FALLBACK = true;
