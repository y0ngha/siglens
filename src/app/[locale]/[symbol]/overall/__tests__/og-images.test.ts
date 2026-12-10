vi.mock('@/shared/lib/og', () => ({
    OG_IMAGE_WIDTH: 1200,
    OG_IMAGE_HEIGHT: 630,
}));
vi.mock('@/entities/og-image/server/buildSymbolOgImage', () => ({
    buildSymbolOgImage: vi.fn().mockResolvedValue(new Response('image')),
}));

import type { MockedFunction } from 'vitest';
import OgImage from '@/app/[locale]/[symbol]/overall/opengraph-image';
import { buildSymbolOgImage } from '@/entities/og-image/server/buildSymbolOgImage';

const mockBuildSymbolOgImage = buildSymbolOgImage as MockedFunction<
    typeof buildSymbolOgImage
>;

describe('[symbol]/overall OG images', () => {
    describe('opengraph-image', () => {
        it('calls buildSymbolOgImage with ticker and overall label', async () => {
            await OgImage({
                params: Promise.resolve({ locale: 'ko', symbol: 'goog' }),
            });

            expect(mockBuildSymbolOgImage).toHaveBeenCalledWith({
                ticker: 'GOOG',
                label: 'AI 종합 분석',
                locale: 'ko',
            });
        });
    });
});
