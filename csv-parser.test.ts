import { describe, it, expect } from 'vitest';
import { detectDelimiter, parseCSV, parseTranscript, serializeCSV } from './csv-parser';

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

describe('detectDelimiter', () => {
    it('detects a comma in a comma-separated file', () => {
        expect(detectDelimiter('Name,Age,City\nAlice,30,NYC\nBob,25,LA')).toBe(',');
    });

    it('detects a semicolon', () => {
        expect(detectDelimiter('Name;Age;City\nAlice;30;NYC\nBob;25;LA')).toBe(';');
    });

    it('detects a semicolon when fields use a decimal comma', () => {
        expect(detectDelimiter('Item;Price;Qty\nPen;1,50;10\nBook;12,90;3')).toBe(';');
    });

    it('ignores semicolons and commas inside quoted fields', () => {
        const csv = 'Name;Note;Amount\nAna;"a; b, c";10\nBruno;"x, y; z";20';
        expect(detectDelimiter(csv)).toBe(';');
    });

    it('keeps a comma when semicolons only appear inside quoted fields', () => {
        const csv = 'Name,Note\nAna,"a; b; c"\nBruno,"d; e"';
        expect(detectDelimiter(csv)).toBe(',');
    });

    it('detects a tab', () => {
        expect(detectDelimiter('A\tB\tC\n1\t2\t3\n4\t5\t6')).toBe('\t');
    });

    it('detects a pipe', () => {
        expect(detectDelimiter('A|B|C\n1|2|3\n4|5|6')).toBe('|');
    });

    it('prefers the order comma, semicolon, tab, pipe when several are consistent', () => {
        expect(detectDelimiter('a,b;c\n1,2;3')).toBe(',');
        expect(detectDelimiter('a;b|c\n1;2|3')).toBe(';');
        expect(detectDelimiter('a\tb|c\n1\t2|3')).toBe('\t');
    });

    it('falls back to a comma for empty text', () => {
        expect(detectDelimiter('')).toBe(',');
        expect(detectDelimiter('\n\n  \n')).toBe(',');
    });

    it('falls back to a comma for a single-column file', () => {
        expect(detectDelimiter('Name\nAlice\nBob')).toBe(',');
    });

    it('skips empty lines when sampling', () => {
        expect(detectDelimiter('\n\nA;B\n\n1;2\n\n3;4\n')).toBe(';');
    });

    it('handles CRLF line endings', () => {
        expect(detectDelimiter('A;B;C\r\n1;2;3\r\n4;5;6\r\n')).toBe(';');
    });

    it('ignores a BOM at the start', () => {
        expect(detectDelimiter('﻿Name;Age\nAlice;30\nBob;25')).toBe(';');
        expect(detectDelimiter('﻿"Name;x";Age\nAlice;30')).toBe(';');
        expect(detectDelimiter('﻿Name,Age\nAlice,30')).toBe(',');
    });

    it('does not split a record at a line break inside quotes', () => {
        const csv = 'Name;Address\nJohn;"123 Main St;\nApt, 4"\nJane;"456 Oak Ave"';
        expect(detectDelimiter(csv)).toBe(';');
    });

    it('uses the candidate that splits most lines when none is consistent', () => {
        const csv = 'A;B;C\n1;2;3\n4;5\n6;7;8\n9;10;11';
        expect(detectDelimiter(csv)).toBe(';');
    });

    it('falls back to a comma when no candidate splits most lines', () => {
        const csv = 'Title\nplain text\nanother line\na;b\nmore text';
        expect(detectDelimiter(csv)).toBe(',');
    });

    it('keeps a comma when the majority delimiter does not split the header', () => {
        expect(detectDelimiter('note\nfeira; pão\nbanco; ir cedo')).toBe(',');
    });

    it('treats a single line with a semicolon as consistent', () => {
        expect(detectDelimiter('Hello; world')).toBe(';');
        expect(detectDelimiter('a;b')).toBe(';');
    });

    it('detects a pipe that is consistent on every line even when commas are present', () => {
        expect(detectDelimiter('id|tipo,valor,obs\n1|a,10\n2|b,20,x')).toBe('|');
    });

    it('prefers the consistent candidate that gives more fields, even with an unquoted comma in the header', () => {
        expect(detectDelimiter('Nome;Cidade, UF;Valor\nAna;Recife, PE;10\nBruno;Natal, RN;20')).toBe(';');
    });

    it('breaks a tie in the number of fields by the order comma, semicolon, tab, pipe', () => {
        expect(detectDelimiter('a,b;c')).toBe(',');
        expect(detectDelimiter('a,b;c\n1,2;3')).toBe(',');
        expect(detectDelimiter('a;b|c')).toBe(';');
    });

    it('keeps the delimiter that gives more fields when a comma is consistent but splits less', () => {
        expect(detectDelimiter('a,b|c|d\n1,2|3|4\n5,6|7|8')).toBe('|');
    });

    it('only samples the first 10 non-empty lines', () => {
        const lines = ['A;B;C'];
        for (let i = 0; i < 9; i++) lines.push('1;2;3');
        lines.push('x;y');
        expect(detectDelimiter(lines.join('\n'))).toBe(';');
    });
});

describe('parseCSV with a delimiter', () => {
    it('keeps comma as the default delimiter', () => {
        expect(parseCSV('a;b,c\n1;2,3')).toEqual([['a;b', 'c'], ['1;2', '3']]);
    });

    it('parses a semicolon-separated file', () => {
        expect(parseCSV('Name;Age;City\nAlice;30;NYC', ';')).toEqual([
            ['Name', 'Age', 'City'],
            ['Alice', '30', 'NYC']
        ]);
    });

    it('keeps a decimal comma inside the cell', () => {
        expect(parseCSV('Item;Price\nPen;1,50', ';')).toEqual([
            ['Item', 'Price'],
            ['Pen', '1,50']
        ]);
    });

    it('handles quoted fields containing the delimiter and a comma', () => {
        expect(parseCSV('A;B;C\n1;"x; y, z";3', ';')).toEqual([
            ['A', 'B', 'C'],
            ['1', 'x; y, z', '3']
        ]);
    });

    it('parses tab and pipe separated files', () => {
        expect(parseCSV('A\tB\n1\t2', '\t')).toEqual([['A', 'B'], ['1', '2']]);
        expect(parseCSV('A|B\n1|2', '|')).toEqual([['A', 'B'], ['1', '2']]);
    });

    it('handles line breaks inside quoted fields', () => {
        expect(parseCSV('Name;Address\nJohn;"123 Main St\nApt 4"\nJane;"456 Oak Ave"', ';')).toEqual([
            ['Name', 'Address'],
            ['John', '123 Main St\nApt 4'],
            ['Jane', '456 Oak Ave']
        ]);
    });

    it('keeps empty cells between delimiters', () => {
        expect(parseCSV('A;B;C\n1;;3\n;2;', ';')).toEqual([
            ['A', 'B', 'C'],
            ['1', '', '3'],
            ['', '2', '']
        ]);
    });

    it('opens the example from issue #13 with 3 columns and 2 data rows', () => {
        const csv = 'Name;City;Amount\nAna;Lisboa;1234,50\nBruno;"Porto, Norte";99,90';
        const delimiter = detectDelimiter(csv);
        expect(delimiter).toBe(';');
        expect(parseCSV(csv, delimiter)).toEqual([
            ['Name', 'City', 'Amount'],
            ['Ana', 'Lisboa', '1234,50'],
            ['Bruno', 'Porto, Norte', '99,90']
        ]);
    });

    it('returns no rows for empty text and one column for a single-column file', () => {
        expect(parseCSV('', detectDelimiter(''))).toEqual([]);
        expect(parseCSV('Name\nAlice\nBob', detectDelimiter('Name\nAlice\nBob'))).toEqual([['Name'], ['Alice'], ['Bob']]);
    });
});

describe('serializeCSV with a delimiter', () => {
    it('joins with the given delimiter', () => {
        expect(serializeCSV([['A', 'B'], ['1', '2']], ';')).toBe('A;B\n1;2');
        expect(serializeCSV([['A', 'B'], ['1', '2']], '\t')).toBe('A\tB\n1\t2');
        expect(serializeCSV([['A', 'B'], ['1', '2']], '|')).toBe('A|B\n1|2');
    });

    it('quotes fields that contain the delimiter', () => {
        expect(serializeCSV([['A', 'B'], ['x|y', '15']], '|')).toBe('A|B\n"x|y"|15');
        expect(serializeCSV([['A', 'B'], ['x;y', '1,5']])).toBe('A,B\nx;y,"1,5"');
    });

    it('quotes fields with any other candidate delimiter when the delimiter is not a comma', () => {
        expect(serializeCSV([['A', 'B'], ['x;y', '1,5']], ';')).toBe('A;B\n"x;y";"1,5"');
        expect(serializeCSV([['A', 'B'], ['1,5', 'z']], '\t')).toBe('A\tB\n"1,5"\tz');
        expect(serializeCSV([['A', 'B'], ['1,5', 'z']], '|')).toBe('A|B\n"1,5"|z');
        expect(serializeCSV([['A', 'B'], ['a|b', 'c\td']], ';')).toBe('A;B\n"a|b";"c\td"');
        expect(serializeCSV([['A', 'B'], ['a;b', 'c|d']], '\t')).toBe('A\tB\n"a;b"\t"c|d"');
        expect(serializeCSV([['A', 'B'], ['a;b', 'c\td']], '|')).toBe('A|B\n"a;b"|"c\td"');
    });

    it('leaves the comma output unchanged for cells with other candidates', () => {
        expect(serializeCSV([['A', 'B', 'C'], ['a;b', 'c|d', 'e\tf']])).toBe('A,B,C\na;b,c|d,e\tf');
    });

    it('still escapes quotes and newlines', () => {
        expect(serializeCSV([['A'], ['Say "Hi"'], ['L1\nL2']], ';')).toBe('A\n"Say ""Hi"""\n"L1\nL2"');
    });
});

describe('round-trip with a semicolon', () => {
    const csv = [
        'Name;City;Amount;Note',
        'Ana;Lisboa;"1234,50";"line 1',
        'line 2"',
        'Bruno;"Porto; Norte";"99,90";"He said ""hi"""',
        'Carla;Faro;"5,00";'
    ].join('\n');

    it('keeps every column when parsing and serializing back', () => {
        const delimiter = detectDelimiter(csv);
        expect(delimiter).toBe(';');
        const rows = parseCSV(csv, delimiter);
        expect(rows.every(row => row.length === 4)).toBe(true);
        expect(serializeCSV(rows, delimiter)).toBe(csv);
    });

    it('writes an edited cell back with the semicolon and the same column count', () => {
        const delimiter = detectDelimiter(csv);
        const rows = parseCSV(csv, delimiter);
        rows[1][2] = '2000,00';
        const saved = serializeCSV(rows, delimiter);
        expect(detectDelimiter(saved)).toBe(';');
        const reread = parseCSV(saved, detectDelimiter(saved));
        expect(reread.length).toBe(rows.length);
        expect(reread.every(row => row.length === 4)).toBe(true);
        expect(reread[1][2]).toBe('2000,00');
        expect(reread[2]).toEqual(rows[2]);
    });

    it('quotes cells with a comma on save and rereads the same cells when every line has the same number of commas', () => {
        const text = 'Preço;Custo\n"1,5";"2,5"\n"3,5";"4,5"';
        const delimiter = detectDelimiter(text);
        expect(delimiter).toBe(';');
        const rows = parseCSV(text, delimiter);
        expect(rows).toEqual([['Preço', 'Custo'], ['1,5', '2,5'], ['3,5', '4,5']]);
        const saved = serializeCSV(rows, delimiter);
        expect(saved).toBe(text);
        expect(detectDelimiter(saved)).toBe(';');
        expect(parseCSV(saved, detectDelimiter(saved))).toEqual(rows);
    });

    it('quotes the same cells when the file came with unquoted decimals', () => {
        const text = 'Preço;Custo\n1,5;2,5\n3,5;4,5';
        const rows = parseCSV(text, ';');
        const saved = serializeCSV(rows, ';');
        expect(saved).toBe('Preço;Custo\n"1,5";"2,5"\n"3,5";"4,5"');
        expect(detectDelimiter(saved)).toBe(';');
        expect(parseCSV(saved, ';')).toEqual(rows);
    });

    it('quotes an edited cell with a comma in a semicolon file', () => {
        const text = 'Nome;Cidade\nAna;Recife\nBruno;Natal';
        const delimiter = detectDelimiter(text);
        expect(delimiter).toBe(';');
        const rows = parseCSV(text, delimiter);
        rows[2][1] = 'Natal, RN';
        const saved = serializeCSV(rows, delimiter);
        expect(saved).toBe('Nome;Cidade\nAna;Recife\nBruno;"Natal, RN"');
        expect(detectDelimiter(saved)).toBe(';');
        expect(parseCSV(saved, ';')).toEqual(rows);
    });

    it('edits a cell in a single-column file with semicolons in the data without touching other lines', () => {
        const text = 'note\nfeira; pão\nbanco; ir cedo';
        const delimiter = detectDelimiter(text);
        expect(delimiter).toBe(',');
        const rows = parseCSV(text, delimiter);
        expect(rows).toEqual([['note'], ['feira; pão'], ['banco; ir cedo']]);
        rows[1][0] = 'feira; pão e leite';
        expect(serializeCSV(rows, delimiter)).toBe('note\nfeira; pão e leite\nbanco; ir cedo');
    });

    it('round-trips tab and pipe files', () => {
        for (const d of ['\t', '|']) {
            const text = ['a', 'b', 'c'].join(d) + '\n' + ['1', '2', '3'].join(d);
            expect(serializeCSV(parseCSV(text, d), d)).toBe(text);
        }
    });
});

describe('round-trip keeps the delimiter when a cell holds another candidate', () => {
    const cases: Array<{ name: string; text: string; delimiter: string; edited: [number, number, string]; columns: number }> = [
        { name: 'semicolon file, pipes in the last cell', text: '"1";"a|b|c"\n"2";"d|e|f"', delimiter: ';', edited: [1, 1, 'g|h|i'], columns: 2 },
        { name: 'semicolon file with a header, pipes in the last column', text: '"id";"caminho|x|y"\n"1";"a|b|c"', delimiter: ';', edited: [1, 1, 'd|e|f'], columns: 2 },
        { name: 'tab file, semicolons in the last cell', text: '"1"\t"a;b;c"\n"2"\t"d;e;f"', delimiter: '\t', edited: [1, 1, 'g;h;i'], columns: 2 },
        { name: 'pipe file, semicolons in the last cell', text: '"1"|"a;b;c"\n"2"|"d;e;f"', delimiter: '|', edited: [1, 1, 'g;h;i'], columns: 2 }
    ];

    for (const { name, text, delimiter, edited, columns } of cases) {
        it(name, () => {
            expect(detectDelimiter(text)).toBe(delimiter);
            const rows = parseCSV(text, delimiter);
            expect(rows.every(row => row.length === columns)).toBe(true);
            expect(parseCSV(serializeCSV(rows, delimiter), delimiter)).toEqual(rows);

            const [r, c, value] = edited;
            rows[r][c] = value;
            const saved = serializeCSV(rows, delimiter);
            expect(detectDelimiter(saved)).toBe(delimiter);
            const reread = parseCSV(saved, detectDelimiter(saved));
            expect(reread).toEqual(rows);
            expect(reread.every(row => row.length === columns)).toBe(true);
        });
    }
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
