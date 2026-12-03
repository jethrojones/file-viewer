const DELIMITER_CANDIDATES = [',', ';', '\t', '|'];
const DELIMITER_SAMPLE_RECORDS = 10;

/**
 * Detect the field delimiter of CSV text.
 * Candidates are comma, semicolon, tab and pipe. Looks at the first 10 non-empty
 * records and counts delimiters outside quotes, so quoted fields (including ones
 * with line breaks) do not distort the result.
 * Among the candidates that split every sampled record into the same number of
 * fields (more than one), picks the one giving the most fields; a tie goes to the
 * first in the order above. With no such candidate, picks the
 * one that splits most of the records, provided it also splits the first record (the
 * header). Falls back to a comma.
 */
export function detectDelimiter(csvText: string): string {
    const text = csvText.charCodeAt(0) === 0xFEFF ? csvText.slice(1) : csvText;
    const records: number[][] = [];
    let counts = DELIMITER_CANDIDATES.map(() => 0);
    let hasContent = false;
    let inQuotes = false;

    const endRecord = () => {
        if (hasContent) records.push(counts);
        counts = DELIMITER_CANDIDATES.map(() => 0);
        hasContent = false;
    };

    for (let i = 0; i < text.length && records.length < DELIMITER_SAMPLE_RECORDS; i++) {
        const char = text[i];
        if (char === '"') {
            inQuotes = !inQuotes;
            hasContent = true;
        } else if (inQuotes) {
            hasContent = true;
        } else if (char === '\n') {
            endRecord();
        } else if (char !== '\r') {
            const candidate = DELIMITER_CANDIDATES.indexOf(char);
            if (candidate >= 0) {
                counts[candidate]++;
            } else if (char.trim() !== '') {
                hasContent = true;
            }
        }
    }
    if (records.length < DELIMITER_SAMPLE_RECORDS) endRecord();

    if (records.length === 0) return ',';

    let consistent = -1;
    let consistentCount = 0;
    for (let c = 0; c < DELIMITER_CANDIDATES.length; c++) {
        const expected = records[0][c];
        if (expected > consistentCount && records.every(record => record[c] === expected)) {
            consistent = c;
            consistentCount = expected;
        }
    }
    if (consistent >= 0) return DELIMITER_CANDIDATES[consistent];

    let best = ',';
    let bestRecords = 0;
    for (let c = 0; c < DELIMITER_CANDIDATES.length; c++) {
        if (records[0][c] === 0) continue;
        const splitRecords = records.filter(record => record[c] > 0).length;
        if (splitRecords > bestRecords) {
            best = DELIMITER_CANDIDATES[c];
            bestRecords = splitRecords;
        }
    }
    return bestRecords * 2 > records.length ? best : ',';
}

/**
 * Parse CSV text into a 2D array of strings.
 * RFC 4180 compliant - handles quoted fields, escaped quotes, and mixed line endings.
 * The field delimiter defaults to a comma; see detectDelimiter for other separators.
 */
export function parseCSV(csvText: string, delimiter: string = ','): string[][] {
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
            } else if (char === delimiter) {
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
 * Properly quotes fields containing the delimiter (a comma by default), quotes, or newlines.
 * With a delimiter other than a comma, fields containing any other candidate delimiter
 * (comma, semicolon, tab or pipe) are quoted too, so a file does not read back with a
 * different delimiter. With a comma the output is unchanged.
 */
export function serializeCSV(rows: string[][], delimiter: string = ','): string {
    const needsQuotes = (cell: string): boolean => {
        if (cell.includes(delimiter) || cell.includes('"') || cell.includes('\n')) {
            return true;
        }
        return delimiter !== ',' && DELIMITER_CANDIDATES.some(candidate => cell.includes(candidate));
    };
    return rows.map(row =>
        row.map(cell => {
            if (needsQuotes(cell)) {
                return '"' + cell.replace(/"/g, '""') + '"';
            }
            return cell;
        }).join(delimiter)
    ).join('\n');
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
