vi.mock('@/shared/lib/og', () => ({
    OG_IMAGE_WIDTH: 1200,
    OG_IMAGE_HEIGHT: 630,
}));
vi.mock('@/entities/og-image/server/buildSymbolOgImage', () => ({
    buildSymbolOgImage: vi.fn().mockResolvedValue(new Response('image')),
}));

import type { MockedFunction } from 'vitest';
import OgImage from '@/app/[locale]/[symbol]/fundamental/opengraph-image';
import { buildSymbolOgImage } from '@/entities/og-image/server/buildSymbolOgImage';

const mockBuildSymbolOgImage = buildSymbolOgImage as MockedFunction<
    typeof buildSymbolOgImage
>;

describe('[symbol]/fundamental OG images', () => {
    describe('opengraph-image', () => {
        it('calls buildSymbolOgImage with ticker and fundamental label', async () => {
            await OgImage({
                params: Promise.resolve({ locale: 'ko', symbol: 'nvda' }),
            });

            expect(mockBuildSymbolOgImage).toHaveBeenCalledWith({
                ticker: 'NVDA',
                label: '펀더멘털',
                locale: 'ko',
            });
        });
    });
});
