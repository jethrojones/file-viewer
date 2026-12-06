import { describe, expect, it } from 'vitest';
import { AUTO_COLUMN_WIDTH, clampColumnWidth, computeTableWidth, MIN_COLUMN_WIDTH } from './column-widths';

describe('clampColumnWidth', () => {
    it('keeps widths above the minimum, with no maximum', () => {
        expect(clampColumnWidth(200)).toBe(200);
        expect(clampColumnWidth(5000)).toBe(5000);
    });

    it('raises widths below the minimum to 40px', () => {
        expect(MIN_COLUMN_WIDTH).toBe(40);
        expect(clampColumnWidth(10)).toBe(40);
        expect(clampColumnWidth(-30)).toBe(40);
    });

    it('rounds to whole pixels and survives non-finite input', () => {
        expect(clampColumnWidth(120.6)).toBe(121);
        expect(clampColumnWidth(NaN)).toBe(40);
    });
});

describe('computeTableWidth', () => {
    it('returns null when no column has a width, keeping the automatic layout', () => {
        expect(computeTableWidth(new Map(), 4)).toBeNull();
    });

    it('adds a floor for each column that is still automatic', () => {
        const widths = new Map([[1, 300]]);
        expect(computeTableWidth(widths, 3)).toBe(300 + 2 * AUTO_COLUMN_WIDTH);
    });

    it('sums the widths when every column is set', () => {
        const widths = new Map([[0, 100], [1, 200]]);
        expect(computeTableWidth(widths, 2)).toBe(300);
    });

    it('ignores widths of columns past the header', () => {
        const widths = new Map([[5, 400]]);
        expect(computeTableWidth(widths, 3)).toBeNull();
    });
});
