/**
 * Parse CSV text into a 2D array of strings.
 * RFC 4180 compliant - handles quoted fields, escaped quotes, and mixed line endings.
 */
export function parseCSV(csvText: string): string[][] {
    const rows: string[][] = [];
    let currentRow: string[] = [];
    let currentCell = '';
    let inQuotes = false;
    let wasQuoted = false;

    for (let i = 0; i < csvText.length; i++) {
        const char = csvText[i];
        const nextChar = csvText[i + 1];

        if (inQuotes) {
            if (char === '"') {
                if (nextChar === '"') {
                    // Escaped quote
                    currentCell += '"';
                    i++;
                } else {
                    // End of quoted field
                    inQuotes = false;
                }
            } else {
                currentCell += char;
            }
        } else {
            if (char === '"') {
                inQuotes = true;
                wasQuoted = true;
            } else if (char === ',') {
                currentRow.push(wasQuoted ? currentCell : currentCell.trim());
                currentCell = '';
                wasQuoted = false;
            } else if (char === '\n' || (char === '\r' && nextChar === '\n')) {
                currentRow.push(wasQuoted ? currentCell : currentCell.trim());
                if (currentRow.length > 0 && currentRow.some(cell => cell !== '')) {
                    rows.push(currentRow);
                }
                currentRow = [];
                currentCell = '';
                wasQuoted = false;
                if (char === '\r') i++;
            } else if (char !== '\r') {
                currentCell += char;
            }
        }
    }

    // Handle last row (no trailing newline)
    if (currentCell || currentRow.length > 0) {
        currentRow.push(wasQuoted ? currentCell : currentCell.trim());
        if (currentRow.some(cell => cell !== '')) {
            rows.push(currentRow);
        }
    }

    return rows;
}

/**
 * Serialize a 2D array back to CSV text.
 * Properly quotes fields containing commas, quotes, or newlines.
 */
export function serializeCSV(rows: string[][]): string {
    return rows.map(row =>
        row.map(cell => {
            if (cell.includes(',') || cell.includes('"') || cell.includes('\n')) {
                return '"' + cell.replace(/"/g, '""') + '"';
            }
            return cell;
        }).join(',')
    ).join('\n');
}

/**
 * Whether moving column `from` to position `to` changes anything: both indices
 * must be integers inside the header row (row 0) and different from each other.
 */
export function canMoveColumn(rows: string[][], from: number, to: number): boolean {
    if (rows.length === 0) return false;
    const columnCount = rows[0].length;
    return Number.isInteger(from) && Number.isInteger(to)
        && from >= 0 && to >= 0
        && from < columnCount && to < columnCount
        && from !== to;
}

/**
 * Move column `from` so that it ends up at index `to` in every row, header
 * included, and return new rows (the input is not modified).
 *
 * The header defines the number of columns. A row shorter than the header is
 * padded with empty cells first, so each value follows its own column; cells
 * beyond the header stay at the end of their row, in their original order.
 * Indices outside the header range, `from === to` or no rows return a copy of
 * the rows unchanged (without padding).
 */
export function moveColumn(rows: string[][], from: number, to: number): string[][] {
    if (!canMoveColumn(rows, from, to)) {
        return rows.map(row => row.slice());
    }

    const columnCount = rows[0].length;
    return rows.map(row => {
        const cells = Array.from({ length: Math.max(row.length, columnCount) }, (_, i) => row[i] ?? '');
        const columns = cells.slice(0, columnCount);
        const extra = cells.slice(columnCount);
        const moved = columns.splice(from, 1);
        columns.splice(to, 0, ...moved);
        return [...columns, ...extra];
    });
}

/**
 * Where the column that sat at `index` ends up after column `from` is moved to
 * position `to`. Negative indices (no column) are returned as they are.
 */
export function movedColumnIndex(index: number, from: number, to: number): number {
    if (index < 0) return index;
    if (index === from) return to;
    if (from < to && index > from && index <= to) return index - 1;
    if (to < from && index >= to && index < from) return index + 1;
    return index;
}

export type TranscriptFormat = 'srt' | 'vtt';

export interface TranscriptCue {
    number: number;
    start: string;
    end: string;
    text: string;
}

/**
 * Parse SRT or WebVTT text into display-ready transcript cues.
 */
export function parseTranscript(transcriptText: string, _format: TranscriptFormat): TranscriptCue[] {
    const blocks = transcriptText
        .replace(/\r\n?/g, '\n')
        .split(/\n{2,}/)
        .map(block => block.split('\n').map(line => line.trim()).filter(line => line.length > 0));

    const cues: TranscriptCue[] = [];
    const timestampPattern = /((?:\d{2}:)?\d{2}:\d{2}[.,]\d{3})\s+-->\s+((?:\d{2}:)?\d{2}:\d{2}[.,]\d{3})/;

    for (const block of blocks) {
        if (block.length === 0) continue;

        const firstLine = block[0].toUpperCase();
        if (
            firstLine.startsWith('WEBVTT') ||
            firstLine.startsWith('NOTE') ||
            firstLine.startsWith('STYLE') ||
            firstLine.startsWith('REGION')
        ) {
            continue;
        }

        const timingLineIndex = block.findIndex(line => line.includes('-->'));
        if (timingLineIndex === -1) continue;

        const timingMatch = block[timingLineIndex].match(timestampPattern);
        if (!timingMatch) continue;

        cues.push({
            number: cues.length + 1,
            start: timingMatch[1],
            end: timingMatch[2],
            text: block.slice(timingLineIndex + 1).join('\n')
        });
    }

    return cues;
}
