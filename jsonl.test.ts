import { describe, expect, it } from 'vitest';
import { loadJq } from 'jq-wasm/inline';
import { buildQuery, countEntries, entriesToRows, formatRecordCount, formatResultCount, parseJsonl, previewValue, resultsToRows, tagEntries, truncatePreview } from './jsonl';

describe('parseJsonl', () => {
    it('parses lines, keeps 1-based line numbers, skips blanks and flags bad lines', () => {
        const entries = parseJsonl('{"a":1}\n\nnot json\n{"b":2}\n');

        expect(entries.map((entry) => entry.number)).toEqual([1, 3, 4]);
        expect(entries[0].value).toEqual({ a: 1 });
        expect(entries[1].error).toBeTruthy();
        expect(entries[2].value).toEqual({ b: 2 });
    });
});

describe('jq pipeline over jsonl', () => {
    it('filters and reshapes while keeping source line numbers', async () => {
        const jq = await loadJq();
        const entries = parseJsonl(['{"level":"info","n":1}', '{"level":"error","n":2}', '{"level":"error","n":3}'].join('\n'));

        const out = jq.json(tagEntries(entries), buildQuery('select(.level == "error") | .n')) as { n: number, o: unknown }[];

        expect(out.map((row) => [row.n, row.o])).toEqual([[2, 2], [3, 3]]);
    });

    it('reports jq errors instead of throwing raw', async () => {
        const jq = await loadJq();
        expect(() => jq.json([{ n: 1, v: { a: 1 } }], buildQuery('.a |'))).toThrow();
    });
});

describe('record counts', () => {
    it('counts non-blank lines and how many of them are invalid', () => {
        expect(countEntries(parseJsonl('{"a":1}\n\nnot json\n{"b":2}\noops\n'))).toEqual({ records: 4, invalid: 2 });
        expect(countEntries(parseJsonl(''))).toEqual({ records: 0, invalid: 0 });
    });

    it('formats the unfiltered count with singular and plural', () => {
        expect(formatRecordCount({ records: 270, invalid: 1 }, 'en-US')).toBe('270 records, 1 invalid');
        expect(formatRecordCount({ records: 1, invalid: 0 }, 'en-US')).toBe('1 record, 0 invalid');
        expect(formatRecordCount({ records: 0, invalid: 0 }, 'en-US')).toBe('0 records, 0 invalid');
        expect(formatRecordCount({ records: 5000, invalid: 2 }, 'en-US')).toBe('5,000 records, 2 invalid');
    });

    it('formats the count under a jq filter with singular and plural', () => {
        expect(formatResultCount(3, { records: 14, invalid: 2 }, 'en-US')).toBe('3 results from 14 records, 2 invalid');
        expect(formatResultCount(1, { records: 1, invalid: 0 }, 'en-US')).toBe('1 result from 1 record, 0 invalid');
        expect(formatResultCount(0, { records: 14, invalid: 2 }, 'en-US')).toBe('0 results from 14 records, 2 invalid');
    });
});

describe('record previews', () => {
    it('keeps short text as is and cuts long text with an ellipsis', () => {
        expect(truncatePreview('  {"a":1}  ')).toBe('{"a":1}');
        const cut = truncatePreview(`{"msg":"${'x'.repeat(500)}"}`, 20);
        expect(cut).toHaveLength(20);
        expect(cut.endsWith('\u2026')).toBe(true);
    });

    it('does not split a surrogate pair when cutting', () => {
        const cut = truncatePreview('ab\u{1F600}\u{1F600}', 4);
        expect(cut).toBe('ab\u2026');
    });

    it('previews parsed values as compact JSON', () => {
        expect(previewValue({ a: 1, b: [2, 3] })).toBe('{"a":1,"b":[2,3]}');
        expect(previewValue('text')).toBe('"text"');
        expect(previewValue(null)).toBe('null');
    });

    it('builds rows from entries, keeping line numbers, previews, values and errors', () => {
        const rows = entriesToRows(parseJsonl('{"a":1}\n\nnot json\n'));

        expect(rows.map((row) => [row.number, row.preview])).toEqual([[1, '{"a":1}'], [3, 'not json']]);
        expect(rows[0].value).toEqual({ a: 1 });
        expect(rows[0].error).toBeUndefined();
        expect(rows[1].error).toBeTruthy();
    });

    it('builds rows from jq results with the source line number', () => {
        const rows = resultsToRows([{ n: 4, o: 'boom' }, { n: 9, o: { code: 500 } }]);

        expect(rows).toEqual([
            { number: 4, preview: '"boom"', value: 'boom' },
            { number: 9, preview: '{"code":500}', value: { code: 500 } }
        ]);
    });
});
