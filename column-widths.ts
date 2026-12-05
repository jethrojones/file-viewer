export const MIN_COLUMN_WIDTH = 40;
export const AUTO_COLUMN_WIDTH = 120;

export type ColumnWidths = Map<number, number>;

export function clampColumnWidth(width: number): number {
    if (!Number.isFinite(width)) return MIN_COLUMN_WIDTH;
    return Math.max(MIN_COLUMN_WIDTH, Math.round(width));
}

/**
 * Width of the table when at least one column has a fixed width: the fixed
 * widths plus a floor for every column still sizing itself. Returns null when
 * no width is set, so the table keeps its automatic layout.
 */
export function computeTableWidth(widths: ColumnWidths, columnCount: number): number | null {
    let fixedSum = 0;
    let fixedCount = 0;
    widths.forEach((width, index) => {
        if (index < columnCount) {
            fixedSum += width;
            fixedCount++;
        }
    });
    if (fixedCount === 0) return null;
    return fixedSum + (columnCount - fixedCount) * AUTO_COLUMN_WIDTH;
}
