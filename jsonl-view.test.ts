import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('obsidian', () => ({
    App: class App {},
    Notice: class Notice {},
    Plugin: class Plugin {},
    PluginSettingTab: class PluginSettingTab {},
    Setting: class Setting {},
    TextFileView: class TextFileView {
        requestSave = vi.fn();
    }
}));

import { JsonlView } from './main';
import { entriesToRows, parseJsonl } from './jsonl';

interface ElementOptions {
    cls?: string;
    text?: string;
}

/** The small part of Obsidian's DOM helpers that the list rendering uses. */
class FakeElement {
    children: FakeElement[] = [];
    parent?: FakeElement;
    cls: string;
    text: string;
    open = false;

    constructor(readonly tag: string, options: ElementOptions = {}) {
        this.cls = options.cls ?? '';
        this.text = options.text ?? '';
    }

    createEl(tag: string, options?: ElementOptions): FakeElement {
        const child = new FakeElement(tag, options);
        child.parent = this;
        this.children.push(child);
        return child;
    }

    createDiv(options?: ElementOptions): FakeElement {
        return this.createEl('div', options);
    }

    createSpan(options?: ElementOptions): FakeElement {
        return this.createEl('span', options);
    }

    hasClass(cls: string): boolean {
        return this.cls.split(' ').includes(cls);
    }

    /** Only the `:scope > .class` form, which is all the view uses. */
    querySelector(selector: string): FakeElement | null {
        const cls = selector.replace(':scope > .', '');
        return this.children.find((child) => child.hasClass(cls)) ?? null;
    }

    appendChild(fragment: FakeElement): void {
        for (const child of fragment.children) {
            child.parent = this;
            this.children.push(child);
        }
        fragment.children = [];
    }

    remove(): void {
        if (this.parent) {
            this.parent.children = this.parent.children.filter((child) => child !== this);
        }
    }
}

vi.stubGlobal('createFragment', () => new FakeElement('fragment'));
vi.stubGlobal('window', globalThis);

function makeView(): JsonlView {
    return new JsonlView({} as never, {} as never);
}

describe('collapsed records', () => {
    const source = ['{"level":"info","msg":"started","extra":{"deep":[1,2,3]}}', '', 'not json', '{"level":"error"}'].join('\n');

    it('shows each valid record as a one-line summary with its line number and no formatted JSON yet', () => {
        const view = makeView();
        const body = new FakeElement('div');

        view.renderRows(body as never, entriesToRows(parseJsonl(source)));

        const [first, , last] = body.children;
        expect(first.tag).toBe('details');
        expect(first.open).toBe(false);
        const summary = first.children[0];
        expect(summary.tag).toBe('summary');
        expect(summary.children.map((child) => child.text)).toEqual(['1', '{"level":"info","msg":"started","extra":{"deep":[1,2,3]}}']);
        expect(first.querySelector(':scope > .jsonl-json')).toBeNull();
        expect(last.children[0].children[0].text).toBe('4');
    });

    it('builds the formatted JSON when a record opens and drops it when it closes', () => {
        const view = makeView();
        const body = new FakeElement('div');
        view.renderRows(body as never, entriesToRows(parseJsonl('{"a":{"b":1}}')));
        const record = body.children[0];

        record.open = true;
        view.syncExpanded(record as never);
        expect(record.querySelector(':scope > .jsonl-json')?.text).toBe('{\n  "a": {\n    "b": 1\n  }\n}');

        // A second toggle event for the same state must not add another copy.
        view.syncExpanded(record as never);
        expect(record.children.filter((child) => child.hasClass('jsonl-json'))).toHaveLength(1);

        record.open = false;
        view.syncExpanded(record as never);
        expect(record.querySelector(':scope > .jsonl-json')).toBeNull();
    });

    it('keeps invalid lines visible, with the parser message and the line, and not collapsible', () => {
        const view = makeView();
        const body = new FakeElement('div');

        view.renderRows(body as never, entriesToRows(parseJsonl('{"a":1}\nnot json')));

        const invalid = body.children[1];
        expect(invalid.tag).toBe('div');
        expect(invalid.hasClass('invalid')).toBe(true);
        expect(invalid.children[0].text).toBe('2');
        const message = invalid.children[1];
        expect(message.children[0].text).toMatch(/^Invalid JSON: /);
        expect(message.children[1].text).toBe('not json');
    });
});

describe('long files', () => {
    const lines = (count: number) => entriesToRows(parseJsonl(Array.from({ length: count }, (_, index) => `{"n":${index}}`).join('\n')));

    afterEach(() => {
        vi.useRealTimers();
    });

    it('lays out the first records at once and the rest in later batches', () => {
        vi.useFakeTimers();
        const view = makeView();
        const body = new FakeElement('div');

        view.renderRows(body as never, lines(2600));
        expect(body.children).toHaveLength(500);

        vi.advanceTimersToNextTimer();
        expect(body.children).toHaveLength(1500);

        vi.runAllTimers();
        expect(body.children).toHaveLength(2600);
        expect(body.children.map((child) => child.children[0].children[0].text).slice(0, 3)).toEqual(['1', '2', '3']);
        expect(body.children[2599].children[0].children[0].text).toBe('2600');
    });

    it('stops adding records once the list is replaced or the view closes', () => {
        vi.useFakeTimers();
        const view = makeView();
        const body = new FakeElement('div');

        view.renderRows(body as never, lines(2600));
        view.stopRendering();
        vi.runAllTimers();

        expect(body.children).toHaveLength(500);
    });

    it('opens the records that arrive in later batches after Expand all', () => {
        vi.useFakeTimers();
        const view = makeView();
        const body = new FakeElement('div');
        view.renderRows(body as never, lines(1200));

        view.expandNewRows = true;
        vi.runAllTimers();

        const late = body.children[1199];
        expect(late.open).toBe(true);
        expect(late.children.map((child) => child.tag)).toEqual(['summary', 'pre']);
        expect(late.children[1].text).toBe('{\n  "n": 1199\n}');
        expect(body.children[0].open).toBe(false);
    });
});

describe('edit mode', () => {
    // Odd on purpose: a blank line, an invalid line, CRLF, a record with its own spacing, no final newline.
    const rawText = '{"a":1}\r\n\n  {"b" : [1,  2]}\nnot json\n\n\n{"c":"é"}';

    it('saves the text as it was typed, with no reformatting', () => {
        const view = makeView();
        const requestSave = vi.spyOn(view, 'requestSave');
        view.editorEl = { value: rawText } as HTMLTextAreaElement;

        view.handleEditorInput(rawText);

        expect(requestSave).toHaveBeenCalledTimes(1);
        expect(view.getViewData()).toBe(rawText);
        expect(view.data).toBe(rawText);
    });

    it('saves each edit as typed even when it leaves the file invalid', () => {
        const view = makeView();
        view.editorEl = { value: '' } as HTMLTextAreaElement;

        view.editorEl.value = '{"a":1}\n{"broken": ';
        view.handleEditorInput(view.editorEl.value);

        expect(view.getViewData()).toBe('{"a":1}\n{"broken": ');
    });

    it('returns the file text unchanged when the editor is not open', () => {
        const view = makeView();
        vi.spyOn(view, 'renderJsonl').mockImplementation(() => undefined);

        view.setViewData(rawText, true);

        expect(view.editMode).toBe(false);
        expect(view.getViewData()).toBe(rawText);
    });

    it('goes back to the list with the edited text parsed again', () => {
        const view = makeView();
        vi.spyOn(view, 'renderJsonl').mockImplementation(() => undefined);
        view.setViewData('{"a":1}', true);

        view.toggleEditMode();
        expect(view.editMode).toBe(true);

        view.editorEl = { value: '{"a":1}\nnot json\n{"b":2}' } as HTMLTextAreaElement;
        view.toggleEditMode();

        expect(view.editMode).toBe(false);
        expect(view.data).toBe('{"a":1}\nnot json\n{"b":2}');
        expect(view.entries.map((entry) => [entry.number, entry.error === undefined])).toEqual([[1, true], [2, false], [3, true]]);
    });

    it('opens a different file in the list, not in the editor', () => {
        const view = makeView();
        vi.spyOn(view, 'renderJsonl').mockImplementation(() => undefined);
        view.editMode = true;

        view.setViewData('{"a":1}', true);

        expect(view.editMode).toBe(false);
    });
});
