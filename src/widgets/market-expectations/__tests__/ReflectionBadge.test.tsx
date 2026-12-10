import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import ko from '../../../../messages/ko.json';
import { ReflectionBadge } from '../ReflectionBadge';
import { renderServer } from './helpers';

const copy = ko.widgets['market-expectations'].reflection;

describe('ReflectionBadge', () => {
    it.each([
        ['mostly', copy.mostly],
        ['largely', copy.largely],
        ['mixed', copy.mixed],
    ] as const)('%s는 해당 문구다', async (reflection, label) => {
        await renderServer(<ReflectionBadge reflection={reflection} />);

        expect(screen.getByText(label)).toBeInTheDocument();
    });
});
