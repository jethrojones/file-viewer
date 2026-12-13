export interface JsonlEntry {
    /** 1-based source line number. */
    number: number;
    raw: string;
    /** Parsed value, or undefined when the line is blank or invalid JSON. */
    value?: unknown;
    error?: string;
}

export function parseJsonl(text: string): JsonlEntry[] {
    return text
        .split('\n')
        .map((raw, index) => ({ raw, number: index + 1 }))
        .filter((entry) => entry.raw.trim().length > 0)
        .map((entry) => {
            try {
                return { ...entry, value: JSON.parse(entry.raw) as unknown };
            } catch (error) {
                return { ...entry, error: error instanceof Error ? error.message : String(error) };
            }
        });
}

/**
 * Wrap a per-line jq query so one jq call handles the whole file and every output
 * keeps the source line number. Also tags entries so filtered-out lines disappear.
 */
export function tagEntries(entries: JsonlEntry[]): { n: number, v: unknown }[] {
    return entries
        .filter((entry) => entry.error === undefined)
        .map((entry) => ({ n: entry.number, v: entry.value }));
}

export function buildQuery(query: string): string {
    // `.value | query` keeps `.` = the line, exactly like running jq per line.
    return `.[] | (.v | ${query}) as $o | {n: .n, o: $o}`;
}

export function formatJsonlValue(value: unknown): string {
    return JSON.stringify(value, null, 2) ?? String(value);
}

export interface JsonlCounts {
    /** Non-blank lines, valid or not. */
    records: number;
    /** Non-blank lines that are not valid JSON. */
    invalid: number;
}

export function countEntries(entries: JsonlEntry[]): JsonlCounts {
    return {
        records: entries.length,
        invalid: entries.filter((entry) => entry.error !== undefined).length
    };
}

function formatNumber(value: number, locale?: string): string {
    return value.toLocaleString(locale);
}

/** "1 record" / "270 records". */
function formatRecords(records: number, locale?: string): string {
    return `${formatNumber(records, locale)} ${records === 1 ? 'record' : 'records'}`;
}

/** "14 records, 2 invalid". */
export function formatRecordCount({ records, invalid }: JsonlCounts, locale?: string): string {
    return `${formatRecords(records, locale)}, ${formatNumber(invalid, locale)} invalid`;
}

/** "3 results from 14 records, 2 invalid" (jq only sees the valid lines). */
export function formatResultCount(results: number, { records, invalid }: JsonlCounts, locale?: string): string {
    const resultsText = `${formatNumber(results, locale)} ${results === 1 ? 'result' : 'results'}`;
    return `${resultsText} from ${formatRecords(records, locale)}, ${formatNumber(invalid, locale)} invalid`;
}

/** Longest preview shown in a collapsed record, in characters. */
export const PREVIEW_LENGTH = 120;

/** Cut text to a one-line preview of at most `max` characters, ending in an ellipsis when cut. */
export function truncatePreview(text: string, max: number = PREVIEW_LENGTH): string {
    const oneLine = text.trim();
    if (oneLine.length <= max) {
        return oneLine;
    }

    let cut = oneLine.slice(0, max - 1);
    // Do not leave half of a surrogate pair at the end.
    const last = cut.charCodeAt(cut.length - 1);
    if (last >= 0xd800 && last <= 0xdbff) {
        cut = cut.slice(0, -1);
    }
    return `${cut}\u2026`;
}

/** One-line preview of a parsed value (for example a jq result), as compact JSON. */
export function previewValue(value: unknown, max: number = PREVIEW_LENGTH): string {
    return truncatePreview(JSON.stringify(value) ?? String(value), max);
}

/** A record as shown in the list: collapsed to `preview`, formatted from `value` only when expanded. */
export interface JsonlRow {
    number: number;
    preview: string;
    value?: unknown;
    error?: string;
}

/** Rows for the unfiltered list. The preview comes from the source line, so no value is serialized up front. */
export function entriesToRows(entries: JsonlEntry[]): JsonlRow[] {
    return entries.map((entry) => ({
        number: entry.number,
        preview: truncatePreview(entry.raw),
        value: entry.value,
        error: entry.error
    }));
}

/** Rows for the jq results: `n` is the source line and `o` the jq output. */
export function resultsToRows(results: { n: number, o: unknown }[]): JsonlRow[] {
    return results.map((result) => ({
        number: result.n,
        preview: previewValue(result.o),
        value: result.o
    }));
}
