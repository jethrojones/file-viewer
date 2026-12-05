import { describe, it, expect } from 'vitest';
import { canMoveColumn, moveColumn, movedColumnIndex, parseCSV, parseTranscript, serializeCSV } from './csv-parser';

describe('parseCSV', () => {
    it('parses simple CSV with headers', () => {
        const csv = 'Name,Age,City\nAlice,30,NYC\nBob,25,LA';
        const result = parseCSV(csv);
        expect(result).toEqual([
            ['Name', 'Age', 'City'],
            ['Alice', '30', 'NYC'],
            ['Bob', '25', 'LA']
        ]);
    });

    it('handles quoted fields with commas', () => {
        const csv = 'Name,Description\nJohn,"Hello, World"\nJane,"A, B, C"';
        const result = parseCSV(csv);
        expect(result).toEqual([
            ['Name', 'Description'],
            ['John', 'Hello, World'],
            ['Jane', 'A, B, C']
        ]);
    });

    it('handles escaped quotes inside quoted fields', () => {
        const csv = 'Name,Quote\nBob,"He said ""Hello"""\nAlice,"Test ""one"" and ""two"""';
        const result = parseCSV(csv);
        expect(result).toEqual([
            ['Name', 'Quote'],
            ['Bob', 'He said "Hello"'],
            ['Alice', 'Test "one" and "two"']
        ]);
    });

    it('handles newlines inside quoted fields', () => {
        const csv = 'Name,Address\nJohn,"123 Main St\nApt 4"\nJane,"456 Oak Ave"';
        const result = parseCSV(csv);
        expect(result).toEqual([
            ['Name', 'Address'],
            ['John', '123 Main St\nApt 4'],
            ['Jane', '456 Oak Ave']
        ]);
    });

    it('handles CRLF line endings', () => {
        const csv = 'A,B\r\n1,2\r\n3,4';
        const result = parseCSV(csv);
        expect(result).toEqual([
            ['A', 'B'],
            ['1', '2'],
            ['3', '4']
        ]);
    });

    it('trims whitespace from unquoted cells', () => {
        const csv = 'Name,  Age  \n  Alice  ,  30  ';
        const result = parseCSV(csv);
        expect(result).toEqual([
            ['Name', 'Age'],
            ['Alice', '30']
        ]);
    });

    it('preserves whitespace in quoted cells', () => {
        const csv = 'Name,Value\n"  Alice  ","  30  "';
        const result = parseCSV(csv);
        expect(result).toEqual([
            ['Name', 'Value'],
            ['  Alice  ', '  30  ']
        ]);
    });

    it('skips empty rows', () => {
        const csv = 'A,B\n\n1,2\n\n3,4';
        const result = parseCSV(csv);
        expect(result).toEqual([
            ['A', 'B'],
            ['1', '2'],
            ['3', '4']
        ]);
    });

    it('handles empty string', () => {
        expect(parseCSV('')).toEqual([]);
    });

    it('handles single cell', () => {
        expect(parseCSV('hello')).toEqual([['hello']]);
    });

    it('handles trailing newline', () => {
        const csv = 'A,B\n1,2\n';
        const result = parseCSV(csv);
        expect(result).toEqual([
            ['A', 'B'],
            ['1', '2']
        ]);
    });
});

describe('serializeCSV', () => {
    it('serializes simple data', () => {
        const rows = [['A', 'B'], ['1', '2']];
        expect(serializeCSV(rows)).toBe('A,B\n1,2');
    });

    it('quotes fields with commas', () => {
        const rows = [['Name', 'Value'], ['Test', 'A, B']];
        expect(serializeCSV(rows)).toBe('Name,Value\nTest,"A, B"');
    });

    it('escapes quotes in fields', () => {
        const rows = [['Name'], ['Say "Hello"']];
        expect(serializeCSV(rows)).toBe('Name\n"Say ""Hello"""');
    });

    it('quotes fields with newlines', () => {
        const rows = [['Addr'], ['Line 1\nLine 2']];
        expect(serializeCSV(rows)).toBe('Addr\n"Line 1\nLine 2"');
    });
});

describe('round-trip', () => {
    it('can parse and serialize back to equivalent CSV', () => {
        const original = [
            ['Name', 'Description', 'Value'],
            ['Item 1', 'Has a comma, here', '100'],
            ['Item 2', 'Has "quotes"', '200'],
            ['Item 3', 'Normal text', '300']
        ];
        const serialized = serializeCSV(original);
        const parsed = parseCSV(serialized);
        expect(parsed).toEqual(original);
    });
});

describe('moveColumn', () => {
    const fourColumns = (): string[][] => [['a', 'b', 'c', 'd'], ['1', '2', '3', '4']];

    it('moves a column to the start in every row, header included', () => {
        const rows = [['a', 'b', 'c'], ['1', '2', '3'], ['x', 'y', 'z']];
        expect(moveColumn(rows, 2, 0)).toEqual([['c', 'a', 'b'], ['3', '1', '2'], ['z', 'x', 'y']]);
    });

    it('moves a column to the right and to the end', () => {
        expect(moveColumn(fourColumns(), 0, 3)).toEqual([['b', 'c', 'd', 'a'], ['2', '3', '4', '1']]);
        expect(moveColumn(fourColumns(), 1, 2)).toEqual([['a', 'c', 'b', 'd'], ['1', '3', '2', '4']]);
    });

    it('moves a column to the left and to the start', () => {
        expect(moveColumn(fourColumns(), 3, 0)).toEqual([['d', 'a', 'b', 'c'], ['4', '1', '2', '3']]);
        expect(moveColumn(fourColumns(), 2, 1)).toEqual([['a', 'c', 'b', 'd'], ['1', '3', '2', '4']]);
    });

    it('pads rows shorter than the header with empty cells', () => {
        expect(moveColumn([['a', 'b', 'c'], ['1']], 0, 2)).toEqual([['b', 'c', 'a'], ['', '', '1']]);
        expect(moveColumn([['a', 'b', 'c'], ['1', '2']], 2, 0)).toEqual([['c', 'a', 'b'], ['', '1', '2']]);
    });

    it('pads rows that have holes left by an edit past the end of the row', () => {
        const sparse: string[] = ['1'];
        sparse[2] = '3';
        expect(moveColumn([['a', 'b', 'c'], sparse], 2, 0)).toEqual([['c', 'a', 'b'], ['3', '1', '']]);
    });

    it('keeps cells beyond the header at the end in their original order', () => {
        expect(moveColumn([['a', 'b'], ['1', '2', 'x', 'y']], 0, 1)).toEqual([['b', 'a'], ['2', '1', 'x', 'y']]);
        expect(moveColumn([['a', 'b', 'c'], ['1', '2', '3', 'x', 'y']], 2, 0)).toEqual([['c', 'a', 'b'], ['3', '1', '2', 'x', 'y']]);
    });

    it('returns the rows unchanged when from equals to', () => {
        const irregular = [['a', 'b', 'c'], ['1'], ['1', '2', '3', 'x']];
        expect(moveColumn(irregular, 1, 1)).toEqual(irregular);
        expect(canMoveColumn(irregular, 1, 1)).toBe(false);
    });

    it('ignores indices outside the header range', () => {
        const rows = [['a', 'b'], ['1', '2']];
        expect(moveColumn(rows, 0, 2)).toEqual(rows);
        expect(moveColumn(rows, 2, 0)).toEqual(rows);
        expect(moveColumn(rows, -1, 0)).toEqual(rows);
        expect(moveColumn(rows, 0, -1)).toEqual(rows);
        expect(moveColumn(rows, 0.5, 1)).toEqual(rows);
        expect(moveColumn([], 0, 1)).toEqual([]);
        expect(canMoveColumn([], 0, 1)).toBe(false);
        expect(canMoveColumn(rows, 0, 1)).toBe(true);
    });

    it('leaves short rows unpadded when the indices are invalid', () => {
        const rows = [['a', 'b', 'c'], ['1']];
        expect(moveColumn(rows, 0, 3)).toEqual([['a', 'b', 'c'], ['1']]);
    });

    it('maps a column index through a move', () => {
        expect(movedColumnIndex(2, 2, 0)).toBe(0);
        expect(movedColumnIndex(1, 0, 2)).toBe(0);
        expect(movedColumnIndex(3, 0, 1)).toBe(3);
        expect(movedColumnIndex(0, 3, 1)).toBe(0);
        expect(movedColumnIndex(1, 3, 1)).toBe(2);
        expect(movedColumnIndex(-1, 0, 2)).toBe(-1);
    });

    it('round trip returns the original rows', () => {
        const rows = [
            ['id', 'name "q"', 'note, with comma', 'line\nbreak'],
            ['1', 'diz "oi", ele', 'a,b', 'first\nsecond'],
            ['2', '', 'plain', 'x']
        ];
        const copy = JSON.parse(JSON.stringify(rows)) as string[][];
        expect(moveColumn(moveColumn(rows, 0, 2), 2, 0)).toEqual(copy);

        // every from/to pair of a four-column file is an identity after going and coming back
        for (let from = 0; from < 4; from++) {
            for (let to = 0; to < 4; to++) {
                expect(moveColumn(moveColumn(rows, from, to), to, from)).toEqual(copy);
            }
        }
    });

    it('round trip of an irregular file returns the rows completed with empty cells', () => {
        const irregular = [['a', 'b', 'c'], ['1'], ['1', '2', '3', 'x', 'y'], ['1', '2']];
        const completed = [['a', 'b', 'c'], ['1', '', ''], ['1', '2', '3', 'x', 'y'], ['1', '2', '']];
        for (let from = 0; from < 3; from++) {
            for (let to = 0; to < 3; to++) {
                if (from === to) continue; // a move to the same place changes nothing, not even the padding
                expect(moveColumn(moveColumn(irregular, from, to), to, from)).toEqual(completed);
            }
        }
    });

    it('round trip survives serialize and parse with quotes and line breaks', () => {
        const rows = [
            ['id', 'text', 'tag'],
            ['1', 'diz "oi", ele', 'a'],
            ['2', 'first\nsecond', 'b'],
            ['3', 'plain', '']
        ];
        const moved = moveColumn(rows, 0, 2);
        const text = serializeCSV(moved);
        const reparsed = parseCSV(text);
        expect(reparsed).toEqual(moved);
        expect(moveColumn(reparsed, 2, 0)).toEqual(rows);
        expect(text.split('\n')[0]).toBe('text,tag,id');
    });

    it('round trip keeps cells that contain semicolons, quotes and line breaks', () => {
        // The serialize/parse half with the ';' delimiter needs the delimiter detection branch; see the integration.
        const rows = [['a;b', 'c', 'd;e'], ['x;y', '"q"', 'line\nbreak;1']];
        const copy = JSON.parse(JSON.stringify(rows)) as string[][];
        expect(moveColumn(moveColumn(rows, 0, 2), 2, 0)).toEqual(copy);
        expect(moveColumn(moveColumn(rows, 1, 0), 0, 1)).toEqual(copy);
    });

    it('does not mutate its input', () => {
        const rows = [['a', 'b', 'c'], ['1'], ['1', '2', '3', 'x']];
        const copy = JSON.parse(JSON.stringify(rows)) as string[][];
        const result = moveColumn(rows, 0, 2);
        expect(rows).toEqual(copy);
        expect(result).not.toBe(rows);
        expect(result[0]).not.toBe(rows[0]);
        expect(moveColumn(rows, 1, 1)[1]).not.toBe(rows[1]);
    });
});

describe('parseTranscript', () => {
    it('parses SRT cues with indices and multiline text', () => {
        const srt = [
            '1',
            '00:00:01,000 --> 00:00:03,500',
            'Hello there.',
            'Welcome back.',
            '',
            '2',
            '00:00:05,250 --> 00:00:07,000',
            'Next cue'
        ].join('\n');

        expect(parseTranscript(srt, 'srt')).toEqual([
            {
                number: 1,
                start: '00:00:01,000',
                end: '00:00:03,500',
                text: 'Hello there.\nWelcome back.'
            },
            {
                number: 2,
                start: '00:00:05,250',
                end: '00:00:07,000',
                text: 'Next cue'
            }
        ]);
    });

    it('parses VTT cues while skipping headers and notes', () => {
        const vtt = [
            'WEBVTT',
            '',
            'NOTE generated by example',
            'this note should be ignored',
            '',
            'intro',
            '00:00:01.000 --> 00:00:03.500 align:start position:0%',
            'Hello from VTT.',
            '',
            '00:00:05.250 --> 00:00:07.000',
            'Second cue'
        ].join('\n');

        expect(parseTranscript(vtt, 'vtt')).toEqual([
            {
                number: 1,
                start: '00:00:01.000',
                end: '00:00:03.500',
                text: 'Hello from VTT.'
            },
            {
                number: 2,
                start: '00:00:05.250',
                end: '00:00:07.000',
                text: 'Second cue'
            }
        ]);
    });
});
