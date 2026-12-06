import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { App, PluginManifest } from 'obsidian';

// A tiny stand-in for the DOM that Obsidian adds to elements (createEl, addClass, ...),
// enough to render the CSV table and fire events at it without a browser.
const { FakeElement, FakeMenu } = vi.hoisted(() => {
    type Listener = (evt: Record<string, unknown>) => void;

    class FakeElement {
        tag: string;
        classes = new Set<string>();
        attrs = new Map<string, string>();
        children: FakeElement[] = [];
        parent: FakeElement | null = null;
        listeners = new Map<string, Listener[]>();
        ownText = '';
        value = '';
        ownerDocument: { activeElement: FakeElement | null } | undefined;

        constructor(tag: string) {
            this.tag = tag;
        }

        createEl(tag: string, opts: { text?: string, cls?: string, attr?: Record<string, string> } = {}): FakeElement {
            const el = new FakeElement(tag);
            el.parent = this;
            el.ownerDocument = this.ownerDocument;
            if (opts.text !== undefined) el.ownText = opts.text;
            if (opts.cls) opts.cls.split(' ').forEach(c => el.classes.add(c));
            if (opts.attr) Object.entries(opts.attr).forEach(([k, v]) => el.attrs.set(k, v));
            this.children.push(el);
            return el;
        }

        createDiv(opts: { text?: string, cls?: string, attr?: Record<string, string> } = {}): FakeElement {
            return this.createEl('div', opts);
        }

        createSpan(opts: { text?: string, cls?: string, attr?: Record<string, string> } = {}): FakeElement {
            return this.createEl('span', opts);
        }

        empty(): void {
            this.children = [];
            this.ownText = '';
        }

        addClass(cls: string): void { this.classes.add(cls); }
        removeClass(cls: string): void { this.classes.delete(cls); }
        hasClass(cls: string): boolean { return this.classes.has(cls); }
        setAttribute(name: string, value: string): void { this.attrs.set(name, value); }
        getAttribute(name: string): string | null { return this.attrs.get(name) ?? null; }
        removeAttribute(name: string): void { this.attrs.delete(name); }

        addEventListener(type: string, listener: Listener): void {
            const list = this.listeners.get(type) ?? [];
            list.push(listener);
            this.listeners.set(type, list);
        }

        dispatch(type: string, evt: Record<string, unknown> = {}): Record<string, unknown> {
            const event = { preventDefault: vi.fn(), stopPropagation: vi.fn(), ...evt };
            (this.listeners.get(type) ?? []).forEach(listener => listener(event));
            return event;
        }

        get textContent(): string {
            return this.ownText + this.children.map(child => child.textContent).join('');
        }

        set textContent(text: string) {
            this.children = [];
            this.ownText = text;
        }

        contains(node: FakeElement | null): boolean {
            for (let cur = node; cur; cur = cur.parent) {
                if (cur === this) return true;
            }
            return false;
        }

        // Like the real thing: attached only while every ancestor still lists it as a child
        // (the view's content element is the root of this test DOM).
        get isConnected(): boolean {
            if (!this.parent) return true;
            return this.parent.children.includes(this) && this.parent.isConnected;
        }

        closest(selector: string): FakeElement | null {
            const classes = selector.split('.').filter(Boolean);
            if (classes.every(c => this.classes.has(c))) return this;
            return this.parent ? this.parent.closest(selector) : null;
        }

        blur(): void {
            if (this.ownerDocument?.activeElement === this) this.ownerDocument.activeElement = null;
            this.dispatch('blur');
        }

        focus(): void {
            if (this.ownerDocument) this.ownerDocument.activeElement = this;
        }

        querySelectorAll(selector: string): FakeElement[] {
            const match = /^([a-z]*)((?:\.[\w-]+)*)((?:\[[\w-]+\])*)$/.exec(selector);
            if (!match) throw new Error(`Unsupported selector in test DOM: ${selector}`);
            const [, tag, classPart, attrPart] = match;
            const classes = classPart.split('.').filter(Boolean);
            const attrs = attrPart.split(/[[\]]/).filter(Boolean);
            const found: FakeElement[] = [];
            const walk = (el: FakeElement) => {
                el.children.forEach(child => {
                    if ((!tag || child.tag === tag)
                        && classes.every(c => child.classes.has(c))
                        && attrs.every(a => child.attrs.has(a))) {
                        found.push(child);
                    }
                    walk(child);
                });
            };
            walk(this);
            return found;
        }
    }

    class FakeMenuItem {
        title = '';
        icon = '';
        disabled = false;
        clickHandler: (() => void) | null = null;
        setTitle(title: string) { this.title = title; return this; }
        setIcon(icon: string) { this.icon = icon; return this; }
        setDisabled(disabled: boolean) { this.disabled = disabled; return this; }
        onClick(handler: () => void) { this.clickHandler = handler; return this; }
        click() { this.clickHandler?.(); }
    }

    class FakeMenu {
        static instances: FakeMenu[] = [];
        items: FakeMenuItem[] = [];
        shown = false;
        constructor() { FakeMenu.instances.push(this); }
        addItem(cb: (item: FakeMenuItem) => unknown) {
            const item = new FakeMenuItem();
            cb(item);
            this.items.push(item);
            return this;
        }
        showAtMouseEvent() { this.shown = true; return this; }
    }

    return { FakeElement, FakeMenu };
});

vi.mock('obsidian', () => ({
    App: class App {},
    Menu: FakeMenu,
    Notice: class Notice {},
    Plugin: class Plugin {
        views: Record<string, (leaf: unknown) => unknown> = {};
        registerView(type: string, creator: (leaf: unknown) => unknown) { this.views[type] = creator; }
        registerExtensions() { /* not needed */ }
        addSettingTab() { /* not needed */ }
        loadData() { return Promise.resolve(null); }
        saveData() { return Promise.resolve(); }
    },
    PluginSettingTab: class PluginSettingTab {},
    Setting: class Setting {},
    TextFileView: class TextFileView {
        contentEl = new FakeElement('div');
        file = null;
        requestSave = vi.fn();
        constructor(public leaf: unknown) {
            this.contentEl.ownerDocument = { activeElement: null };
        }
    }
}));

// The explicit extension makes vitest load main.ts: a plain './main' would pick up the built
// main.js next to it (which requires the real 'obsidian'), and the build runs before the tests.
// @ts-expect-error TS5097: importing a .ts path is only allowed with allowImportingTsExtensions
import CSVViewerPlugin from './main.ts';
import { moveColumn, parseCSV, serializeCSV } from './csv-parser';
import { SUPPORT_ISSUES_URL } from './support';

describe('support link', () => {
    it('points users to the File Viewer GitHub issues page', () => {
        expect(SUPPORT_ISSUES_URL).toBe('https://github.com/jethrojones/file-viewer/issues');
    });
});

type El = InstanceType<typeof FakeElement>;

interface TestCSVView {
    contentEl: El;
    data: string;
    parsedRows: string[][];
    sortColumn: number;
    sortAscending: boolean;
    editMode: boolean;
    requestSave: ReturnType<typeof vi.fn>;
    setViewData(data: string, clear: boolean): void;
    moveColumnTo(from: number, to: number): void;
    renderCSV(): void;
}

async function openCSV(text: string): Promise<TestCSVView> {
    const plugin = new CSVViewerPlugin({} as App, {} as PluginManifest) as unknown as {
        views: Record<string, (leaf: unknown) => unknown>;
        onload(): Promise<void>;
    };
    await plugin.onload();
    const view = plugin.views['csv-view']({}) as TestCSVView;
    view.setViewData(text, true);
    return view;
}

const headers = (view: TestCSVView): El[] => view.contentEl.querySelectorAll('th');
const headerTexts = (view: TestCSVView): string[] => headers(view).map(th => th.textContent);
const bodyRows = (view: TestCSVView): string[][] => view.contentEl.querySelectorAll('tbody')[0]
    .querySelectorAll('tr').map(tr => tr.children.map(td => td.textContent));
const toggleEdit = (view: TestCSVView): void => {
    view.contentEl.querySelectorAll('button.csv-edit-btn')[0].dispatch('click');
};
const dataTransfer = () => ({ setData: vi.fn(), effectAllowed: '', dropEffect: '' });
const drop = (view: TestCSVView, from: number, to: number): void => {
    const dt = dataTransfer();
    const ths = headers(view);
    ths[from].dispatch('dragstart', { dataTransfer: dt });
    ths[to].dispatch('dragover', { dataTransfer: dt });
    ths[to].dispatch('drop', { dataTransfer: dt });
    ths[from].dispatch('dragend');
};
const openMenu = (view: TestCSVView, column: number): InstanceType<typeof FakeMenu> => {
    const before = FakeMenu.instances.length;
    headers(view)[column].dispatch('contextmenu');
    expect(FakeMenu.instances.length).toBe(before + 1);
    return FakeMenu.instances[before];
};

const THREE_COLUMNS = 'a,b,c\n1,2,3\n4,5,6';
const FOUR_COLUMNS = 'a,b,c,d\n1,2,3,4\n5,6,7,8';

describe('CSVView column reorder', () => {
    beforeEach(() => {
        FakeMenu.instances.length = 0;
    });

    it('does not save when the column is dropped in place', async () => {
        const view = await openCSV(THREE_COLUMNS);
        toggleEdit(view);
        view.requestSave.mockClear();
        const rowsBefore = JSON.parse(JSON.stringify(view.parsedRows)) as string[][];

        drop(view, 1, 1);

        expect(view.requestSave).not.toHaveBeenCalled();
        expect(view.data).toBe(THREE_COLUMNS);
        expect(view.parsedRows).toEqual(rowsBefore);
        expect(headerTexts(view)).toEqual(['a', 'b', 'c']);

        // the menu items that would not move anything do nothing either
        const first = openMenu(view, 0);
        first.items.find(i => i.title === 'Move left')?.click();
        first.items.find(i => i.title === 'Move to start')?.click();
        const last = openMenu(view, 2);
        last.items.find(i => i.title === 'Move right')?.click();
        last.items.find(i => i.title === 'Move to end')?.click();
        expect(view.requestSave).not.toHaveBeenCalled();
        expect(view.data).toBe(THREE_COLUMNS);
    });

    it('ignores a move to the same index, and an irregular file is not padded by it', async () => {
        const view = await openCSV('a,b,c\n1\n1,2,3,x');
        toggleEdit(view);
        view.requestSave.mockClear();
        view.moveColumnTo(1, 1);
        expect(view.requestSave).not.toHaveBeenCalled();
        expect(view.parsedRows).toEqual([['a', 'b', 'c'], ['1'], ['1', '2', '3', 'x']]);
    });

    it('does not save for indices outside the header', async () => {
        const view = await openCSV(THREE_COLUMNS);
        toggleEdit(view);
        view.requestSave.mockClear();
        view.moveColumnTo(0, 3);
        view.moveColumnTo(-1, 0);
        view.moveColumnTo(3, 0);
        expect(view.requestSave).not.toHaveBeenCalled();
        expect(view.data).toBe(THREE_COLUMNS);
    });

    it('makes every data header movable in both modes, and Edit mode only stops the sort click', async () => {
        const view = await openCSV(THREE_COLUMNS);
        const allMenuTitles = ['Move left', 'Move right', 'Move to start', 'Move to end'];

        // Edit mode off: draggable, the menu has the four items, a click still sorts
        expect(view.editMode).toBe(false);
        expect(headers(view).map(th => th.getAttribute('draggable'))).toEqual(['true', 'true', 'true']);
        expect(headers(view).some(th => th.hasClass('sort-disabled'))).toBe(false);
        const outside = openMenu(view, 1);
        expect(outside.shown).toBe(true);
        expect(outside.items.map(i => i.title)).toEqual(allMenuTitles);
        headers(view)[1].dispatch('click');
        expect(view.sortColumn).toBe(1);

        // Edit mode on: still draggable with the same menu, click does not sort
        toggleEdit(view);
        expect(view.editMode).toBe(true);
        expect(headers(view).map(th => th.getAttribute('draggable'))).toEqual(['true', 'true', 'true']);
        expect(headers(view).every(th => th.hasClass('sort-disabled'))).toBe(true);
        const sortBefore = view.sortColumn;
        headers(view)[2].dispatch('click');
        expect(view.sortColumn).toBe(sortBefore);
        expect(openMenu(view, 1).items.map(i => i.title)).toEqual(allMenuTitles);

        // Edit mode off again: same as the start
        toggleEdit(view);
        expect(view.editMode).toBe(false);
        expect(headers(view).map(th => th.getAttribute('draggable'))).toEqual(['true', 'true', 'true']);
        expect(headers(view).some(th => th.hasClass('sort-disabled'))).toBe(false);
    });

    it('moves a column by dragging its header outside Edit mode, and saves at once', async () => {
        const view = await openCSV(THREE_COLUMNS);
        expect(view.editMode).toBe(false);
        view.requestSave.mockClear();

        drop(view, 2, 0);

        expect(view.editMode).toBe(false);
        expect(view.parsedRows).toEqual([['c', 'a', 'b'], ['3', '1', '2'], ['6', '4', '5']]);
        expect(headerTexts(view)).toEqual(['c', 'a', 'b']);
        expect(view.data).toBe('c,a,b\n3,1,2\n6,4,5');
        expect(view.requestSave).toHaveBeenCalledTimes(1);
        // a drag is not a sort
        expect(view.sortColumn).toBe(-1);
        expect(headers(view).some(th => th.hasClass('sorted'))).toBe(false);
    });

    it('moves a column from the header context menu outside Edit mode, and saves at once', async () => {
        const view = await openCSV(FOUR_COLUMNS);
        view.requestSave.mockClear();

        openMenu(view, 1).items.find(i => i.title === 'Move to end')?.click();
        expect(view.parsedRows).toEqual([['a', 'c', 'd', 'b'], ['1', '3', '4', '2'], ['5', '7', '8', '6']]);
        expect(view.data).toBe('a,c,d,b\n1,3,4,2\n5,7,8,6');
        expect(view.requestSave).toHaveBeenCalledTimes(1);

        const first = openMenu(view, 0);
        expect(first.items.filter(i => i.disabled).map(i => i.title)).toEqual(['Move left', 'Move to start']);
        first.items.find(i => i.title === 'Move left')?.click();
        expect(view.requestSave).toHaveBeenCalledTimes(1);
        expect(view.editMode).toBe(false);
    });

    it('a plain click on a header sorts and does not save, a drag does not sort', async () => {
        const view = await openCSV('a,b,c\n3,x,1\n1,y,2\n2,z,3');
        view.requestSave.mockClear();

        // click without a drag: sorts (ascending, then descending, then off), never saves
        headers(view)[0].dispatch('click');
        expect(view.sortColumn).toBe(0);
        expect(view.sortAscending).toBe(true);
        expect(bodyRows(view).map(row => row[0])).toEqual(['1', '2', '3']);
        headers(view)[0].dispatch('click');
        expect(view.sortAscending).toBe(false);
        headers(view)[0].dispatch('click');
        expect(view.sortColumn).toBe(-1);
        expect(view.requestSave).not.toHaveBeenCalled();
        expect(view.data).toBe('a,b,c\n3,x,1\n1,y,2\n2,z,3');

        // a drag, drop in place, drop outside and cancel: none of them sorts or saves
        drop(view, 1, 1);
        const dt = dataTransfer();
        let ths = headers(view);
        ths[1].dispatch('dragstart', { dataTransfer: dt });
        ths[1].dispatch('dragend');
        ths = headers(view);
        ths[2].dispatch('dragstart', { dataTransfer: dt });
        ths[2].dispatch('dragover', { dataTransfer: dt });
        ths[2].dispatch('dragend');
        expect(view.sortColumn).toBe(-1);
        expect(view.sortAscending).toBe(true);
        expect(view.requestSave).not.toHaveBeenCalled();

        // a drag that moves a column does not sort either; the file is saved once
        drop(view, 0, 2);
        expect(view.sortColumn).toBe(-1);
        expect(headers(view).some(th => th.hasClass('sorted'))).toBe(false);
        expect(view.requestSave).toHaveBeenCalledTimes(1);
        expect(headerTexts(view)).toEqual(['b', 'c', 'a']);

        // the click still sorts afterwards, and still does not save
        headers(view)[2].dispatch('click');
        expect(view.sortColumn).toBe(2);
        expect(bodyRows(view).map(row => row[2])).toEqual(['1', '2', '3']);
        expect(view.requestSave).toHaveBeenCalledTimes(1);
    });

    it('keeps the file order on disk when a column is moved while the table is sorted, outside Edit mode', async () => {
        const view = await openCSV('a,b,c\n3,x,1\n1,y,2\n2,z,3');
        headers(view)[0].dispatch('click');
        expect(bodyRows(view).map(row => row[0])).toEqual(['1', '2', '3']);
        view.requestSave.mockClear();

        drop(view, 2, 1);

        // the screen keeps the sort (same column), the file keeps the original row order
        expect(view.sortColumn).toBe(0);
        expect(bodyRows(view).map(row => row[0])).toEqual(['1', '2', '3']);
        expect(view.parsedRows).toEqual([['a', 'c', 'b'], ['3', '1', 'x'], ['1', '2', 'y'], ['2', '3', 'z']]);
        expect(view.requestSave).toHaveBeenCalledTimes(1);
    });

    it('moves a column by dragging its header', async () => {
        const view = await openCSV(THREE_COLUMNS);
        toggleEdit(view);
        view.requestSave.mockClear();

        drop(view, 2, 0);

        expect(view.parsedRows).toEqual([['c', 'a', 'b'], ['3', '1', '2'], ['6', '4', '5']]);
        expect(headerTexts(view)).toEqual(['c', 'a', 'b']);
        expect(bodyRows(view)).toEqual([['3', '1', '2'], ['6', '4', '5']]);
        expect(view.data).toBe('c,a,b\n3,1,2\n6,4,5');
        expect(view.requestSave).toHaveBeenCalledTimes(1);
        expect(headers(view).some(th => th.hasClass('csv-col-drop-target'))).toBe(false);
    });

    it('shows where the column will land while dragging, and clears it on drop or cancel', async () => {
        const view = await openCSV(THREE_COLUMNS);
        toggleEdit(view);
        const dt = dataTransfer();
        let ths = headers(view);

        ths[0].dispatch('dragstart', { dataTransfer: dt });
        expect(dt.setData).toHaveBeenCalledTimes(1);
        expect(dt.effectAllowed).toBe('move');
        expect(ths[0].hasClass('csv-col-dragging')).toBe(true);

        const over = ths[1].dispatch('dragover', { dataTransfer: dt });
        expect(over.preventDefault).toHaveBeenCalled();
        expect(ths[1].hasClass('csv-col-drop-target')).toBe(true);
        expect(ths[1].hasClass('csv-col-drop-after')).toBe(true);
        expect(ths[0].hasClass('csv-col-drop-target')).toBe(false);

        // moving the pointer to another header moves the indicator
        ths[2].dispatch('dragover', { dataTransfer: dt });
        expect(ths[1].hasClass('csv-col-drop-target')).toBe(false);
        expect(ths[2].hasClass('csv-col-drop-target')).toBe(true);

        // cancelling the drag removes it
        ths[0].dispatch('dragend');
        expect(ths.some(th => th.hasClass('csv-col-drop-target') || th.hasClass('csv-col-dragging'))).toBe(false);

        // dragging to the left puts the indicator before the target
        ths = headers(view);
        ths[2].dispatch('dragstart', { dataTransfer: dt });
        ths[0].dispatch('dragover', { dataTransfer: dt });
        expect(ths[0].hasClass('csv-col-drop-before')).toBe(true);

        // leaving the header clears it, and so does dropping
        ths[0].dispatch('dragleave', { relatedTarget: null });
        expect(ths[0].hasClass('csv-col-drop-target')).toBe(false);
        ths[0].dispatch('dragover', { dataTransfer: dt });
        ths[0].dispatch('drop', { dataTransfer: dt });
        expect(headers(view).some(th => th.hasClass('csv-col-drop-target'))).toBe(false);
        expect(headerTexts(view)).toEqual(['c', 'a', 'b']);
    });

    it('ignores a drop that did not start from a column header', async () => {
        const view = await openCSV(THREE_COLUMNS);
        toggleEdit(view);
        view.requestSave.mockClear();

        const ths = headers(view);
        const over = ths[1].dispatch('dragover', { dataTransfer: dataTransfer() });
        ths[1].dispatch('drop', { dataTransfer: dataTransfer() });

        expect(over.preventDefault).not.toHaveBeenCalled();
        expect(ths[1].hasClass('csv-col-drop-target')).toBe(false);
        expect(view.requestSave).not.toHaveBeenCalled();
        expect(view.parsedRows[0]).toEqual(['a', 'b', 'c']);
    });

    it('ignores a gesture pressed on the width handle, even when dragstart fires on the th', async () => {
        const view = await openCSV(THREE_COLUMNS);
        toggleEdit(view);
        view.requestSave.mockClear();
        const ths = headers(view);
        // the handle of the resize branch is a .csv-resize-handle element inside the th
        const handle = ths[1].createDiv({ cls: 'csv-resize-handle' });
        const grip = handle.createSpan({ cls: 'grip' });
        const dt = dataTransfer();
        const nothingMoved = () => {
            ths[0].dispatch('dragover', { dataTransfer: dt });
            ths[0].dispatch('drop', { dataTransfer: dt });
            ths[1].dispatch('dragend');
            expect(ths.some(th => th.hasClass('csv-col-drop-target') || th.hasClass('csv-col-dragging'))).toBe(false);
            expect(view.requestSave).not.toHaveBeenCalled();
            expect(view.data).toBe(THREE_COLUMNS);
            expect(view.parsedRows).toEqual(parseCSV(THREE_COLUMNS));
            expect(headerTexts(view)).toEqual(['a', 'b', 'c']);
        };

        // the real browser case: the press lands on the handle (or a child of it) and dragstart
        // fires on the draggable th itself
        for (const pressType of ['pointerdown', 'mousedown']) {
            for (const pressed of [handle, grip]) {
                ths[1].dispatch(pressType, { target: pressed });
                const start = ths[1].dispatch('dragstart', { dataTransfer: dt, target: ths[1] });
                expect(start.preventDefault).toHaveBeenCalled();
                expect(dt.setData).not.toHaveBeenCalled();
                nothingMoved();
            }
        }

        // second guard: dragstart whose own target is inside the handle, with no press seen
        const direct = ths[1].dispatch('dragstart', { dataTransfer: dt, target: grip });
        expect(direct.preventDefault).toHaveBeenCalled();
        expect(dt.setData).not.toHaveBeenCalled();
        nothingMoved();

        // releasing the pointer clears the mark: a later drag of that header is not cancelled
        ths[1].dispatch('pointerdown', { target: handle });
        ths[1].dispatch('pointerup', { target: handle });
        const afterRelease = ths[1].dispatch('dragstart', { dataTransfer: dt, target: ths[1] });
        expect(afterRelease.preventDefault).not.toHaveBeenCalled();
        ths[1].dispatch('dragend');

        // so does a redraw
        ths[1].dispatch('mousedown', { target: handle });
        view.renderCSV();
        const fresh = headers(view);
        const afterRender = fresh[1].dispatch('dragstart', { dataTransfer: dt, target: fresh[1] });
        expect(afterRender.preventDefault).not.toHaveBeenCalled();
        fresh[1].dispatch('dragend');
        expect(view.requestSave).not.toHaveBeenCalled();
    });

    it('still moves the column when the press is outside the width handle', async () => {
        const view = await openCSV(THREE_COLUMNS);
        toggleEdit(view);
        view.requestSave.mockClear();
        const ths = headers(view);
        ths[1].createDiv({ cls: 'csv-resize-handle' });
        const text = ths[1].createDiv({ cls: 'th-content' });
        const dt = dataTransfer();

        ths[1].dispatch('pointerdown', { target: text });
        const start = ths[1].dispatch('dragstart', { dataTransfer: dt, target: ths[1] });
        expect(start.preventDefault).not.toHaveBeenCalled();
        expect(dt.setData).toHaveBeenCalledTimes(1);
        ths[0].dispatch('dragover', { dataTransfer: dt });
        ths[0].dispatch('drop', { dataTransfer: dt });

        expect(headerTexts(view)).toEqual(['b', 'a', 'c']);
        expect(view.requestSave).toHaveBeenCalledTimes(1);

        // a press on the handle of one header does not block a later, clean drag of another
        const next = headers(view);
        next[0].dispatch('pointerdown', { target: next[0].createDiv({ cls: 'csv-resize-handle' }) });
        next[2].dispatch('pointerdown', { target: next[2] });
        const second = next[2].dispatch('dragstart', { dataTransfer: dt, target: next[2] });
        expect(second.preventDefault).not.toHaveBeenCalled();
    });

    it('ignores a menu item when the header it was opened on is gone', async () => {
        const view = await openCSV(FOUR_COLUMNS);
        toggleEdit(view);
        view.requestSave.mockClear();

        // the menu is open on column 1; meanwhile the file is reloaded from outside (setViewData)
        const menu = openMenu(view, 1);
        const staleTh = headers(view)[1];
        view.setViewData('x,y,z,w\n1,2,3,4', false);
        expect(staleTh.isConnected).toBe(false);
        view.requestSave.mockClear();
        menu.items.find(i => i.title === 'Move to end')?.click();
        menu.items.find(i => i.title === 'Move left')?.click();
        expect(view.requestSave).not.toHaveBeenCalled();
        expect(view.data).toBe('x,y,z,w\n1,2,3,4');
        expect(view.parsedRows[0]).toEqual(['x', 'y', 'z', 'w']);

        // the same after a plain redraw (here the Edit button turned off and on)
        const second = openMenu(view, 2);
        toggleEdit(view);
        toggleEdit(view);
        second.items.find(i => i.title === 'Move to start')?.click();
        expect(view.requestSave).not.toHaveBeenCalled();
        expect(view.parsedRows[0]).toEqual(['x', 'y', 'z', 'w']);

        // a menu opened on the current render still works
        openMenu(view, 3).items.find(i => i.title === 'Move to start')?.click();
        expect(view.parsedRows[0]).toEqual(['w', 'x', 'y', 'z']);
        expect(view.requestSave).toHaveBeenCalledTimes(1);
    });

    it('ignores a menu item opened before the last redraw even if its header is still attached', async () => {
        const view = await openCSV(FOUR_COLUMNS);
        toggleEdit(view);
        view.requestSave.mockClear();

        const menu = openMenu(view, 1);
        // force the "header still in the document" half of the check, so only the render counter can stop it
        Object.defineProperty(headers(view)[1], 'isConnected', { value: true });
        view.renderCSV();
        menu.items.find(i => i.title === 'Move to end')?.click();

        expect(view.requestSave).not.toHaveBeenCalled();
        expect(view.data).toBe(FOUR_COLUMNS);
        expect(view.parsedRows[0]).toEqual(['a', 'b', 'c', 'd']);
    });

    it('ignores a menu item when the header was removed from the document without a redraw', async () => {
        const view = await openCSV(FOUR_COLUMNS);
        toggleEdit(view);
        view.requestSave.mockClear();

        const menu = openMenu(view, 1);
        const th = headers(view)[1];
        view.contentEl.empty();
        expect(th.isConnected).toBe(false);
        menu.items.find(i => i.title === 'Move to end')?.click();

        expect(view.requestSave).not.toHaveBeenCalled();
        expect(view.data).toBe(FOUR_COLUMNS);
        expect(view.parsedRows[0]).toEqual(['a', 'b', 'c', 'd']);
    });

    it('stops the column drag events at the table so they never reach Obsidian', async () => {
        const view = await openCSV(THREE_COLUMNS);
        toggleEdit(view);
        const dt = dataTransfer();
        const ths = headers(view);

        // a drag that is not a column drag is left alone, propagation included
        const foreignOver = ths[1].dispatch('dragover', { dataTransfer: dt });
        const foreignDrop = ths[1].dispatch('drop', { dataTransfer: dt });
        expect(foreignOver.stopPropagation).not.toHaveBeenCalled();
        expect(foreignDrop.stopPropagation).not.toHaveBeenCalled();

        // a column drag is handled by the table and stops there
        ths[0].dispatch('dragstart', { dataTransfer: dt });
        const over = ths[2].dispatch('dragover', { dataTransfer: dt });
        const dropped = ths[2].dispatch('drop', { dataTransfer: dt });
        expect(over.stopPropagation).toHaveBeenCalledTimes(1);
        expect(dropped.stopPropagation).toHaveBeenCalledTimes(1);
        expect(headerTexts(view)).toEqual(['b', 'c', 'a']);
    });

    it('moves a column from the header context menu', async () => {
        const view = await openCSV(FOUR_COLUMNS);
        toggleEdit(view);
        view.requestSave.mockClear();

        // column 1 of 4: every item is available
        let menu = openMenu(view, 1);
        expect(menu.shown).toBe(true);
        expect(menu.items.map(i => i.title)).toEqual(['Move left', 'Move right', 'Move to start', 'Move to end']);
        expect(menu.items.some(i => i.disabled)).toBe(false);
        menu.items.find(i => i.title === 'Move to end')?.click();
        expect(view.parsedRows).toEqual([['a', 'c', 'd', 'b'], ['1', '3', '4', '2'], ['5', '7', '8', '6']]);
        expect(view.requestSave).toHaveBeenCalledTimes(1);

        // the other three items, from the new order
        menu = openMenu(view, 2);
        menu.items.find(i => i.title === 'Move left')?.click();
        expect(view.parsedRows[0]).toEqual(['a', 'd', 'c', 'b']);
        menu = openMenu(view, 1);
        menu.items.find(i => i.title === 'Move right')?.click();
        expect(view.parsedRows[0]).toEqual(['a', 'c', 'd', 'b']);
        menu = openMenu(view, 2);
        menu.items.find(i => i.title === 'Move to start')?.click();
        expect(view.parsedRows).toEqual([['d', 'a', 'c', 'b'], ['4', '1', '3', '2'], ['8', '5', '7', '6']]);
        expect(view.requestSave).toHaveBeenCalledTimes(4);

        // first column: left and start are disabled and do nothing
        view.requestSave.mockClear();
        menu = openMenu(view, 0);
        expect(menu.items.filter(i => i.disabled).map(i => i.title)).toEqual(['Move left', 'Move to start']);
        menu.items.find(i => i.title === 'Move left')?.click();
        menu.items.find(i => i.title === 'Move to start')?.click();
        expect(view.requestSave).not.toHaveBeenCalled();

        // last column: right and end are disabled
        menu = openMenu(view, 3);
        expect(menu.items.filter(i => i.disabled).map(i => i.title)).toEqual(['Move right', 'Move to end']);
    });

    it('never moves the row number column', async () => {
        const view = await openCSV(THREE_COLUMNS);
        toggleEdit(view);

        // This branch has no "#" column yet (it comes with the row numbers PR): every header
        // renderCSV creates is a data column, and only those get move handlers.
        // The part with the "#" header itself is covered once the branches are integrated.
        const ths = headers(view);
        expect(ths.length).toBe(3);
        expect(ths.every(th => th.getAttribute('draggable') === 'true')).toBe(true);
        expect(ths.some(th => th.hasClass('csv-row-number-header'))).toBe(false);

        // indices are always those of the data columns: moving 2 to 0 reorders data only
        drop(view, 2, 0);
        expect(headerTexts(view)).toEqual(['c', 'a', 'b']);
        expect(view.parsedRows.map(row => row.length)).toEqual([3, 3, 3]);
        expect(headers(view).length).toBe(3);
    });

    it('keeps the row order and makes sortColumn follow the moved column', async () => {
        const view = await openCSV('a,b,c\n1,x,3\n2,y,1\n3,z,2');

        // sorted by column c (ascending) while in the original file order 3, 1, 2
        headers(view)[2].dispatch('click');
        expect(view.sortColumn).toBe(2);
        expect(bodyRows(view).map(row => row[2])).toEqual(['1', '2', '3']);
        toggleEdit(view);

        drop(view, 2, 0);

        // the file rows keep their order; the sort is still on c, now column 0
        expect(view.parsedRows).toEqual([['c', 'a', 'b'], ['3', '1', 'x'], ['1', '2', 'y'], ['2', '3', 'z']]);
        expect(view.sortColumn).toBe(0);
        expect(view.sortAscending).toBe(true);
        expect(bodyRows(view).map(row => row[0])).toEqual(['1', '2', '3']);
        expect(headers(view)[0].hasClass('sorted')).toBe(true);

        // the other cases of the index map: [sortColumn, from, to, expected sortColumn]
        const cases: Array<[number, number, number, number]> = [
            [1, 0, 2, 0],
            [3, 0, 1, 3],
            [-1, 0, 2, -1],
            [0, 3, 1, 0],
            [1, 3, 1, 2]
        ];
        for (const [sortColumn, from, to, expected] of cases) {
            const fresh = await openCSV(FOUR_COLUMNS);
            toggleEdit(fresh);
            fresh.sortColumn = sortColumn;
            fresh.sortAscending = false;
            fresh.moveColumnTo(from, to);
            expect(fresh.sortColumn).toBe(expected);
            expect(fresh.sortAscending).toBe(false);
        }
    });

    it('saves the moved rows through serializeCSV and requestSave once', async () => {
        // This branch has no delimiter detection (that is another PR): comma only.
        // The ';' case, and so the detected delimiter, is exercised once the branches are integrated.
        const text = 'a,b,c\n"x, y",2,"say ""hi"""\n4,5,6';
        const view = await openCSV(text);
        const original = parseCSV(text);
        toggleEdit(view);
        view.requestSave.mockClear();

        drop(view, 2, 0);

        expect(view.data).toBe(serializeCSV(moveColumn(original, 2, 0)));
        expect(view.data).toBe('c,a,b\n"say ""hi""","x, y",2\n6,4,5');
        expect(view.requestSave).toHaveBeenCalledTimes(1);
    });

    it('commits a cell that is still being edited before moving', async () => {
        const view = await openCSV(THREE_COLUMNS);
        toggleEdit(view);
        view.requestSave.mockClear();

        // the user typed in cell (row 1, column 0) and has not left it yet
        const cell = view.contentEl.querySelectorAll('td')[0];
        cell.textContent = 'Edited';
        cell.focus();

        drop(view, 0, 2);

        expect(view.parsedRows).toEqual([['b', 'c', 'a'], ['2', '3', 'Edited'], ['5', '6', '4']]);
        expect(view.data).toBe('b,c,a\n2,3,Edited\n5,6,4');
        // the cell save and the move save are two calls (Obsidian coalesces them), and nothing more
        expect(view.requestSave).toHaveBeenCalledTimes(2);
    });

    it('a move and its way back leave the file as it was', async () => {
        const view = await openCSV(FOUR_COLUMNS);
        toggleEdit(view);

        drop(view, 0, 3);
        expect(view.data).toBe('b,c,d,a\n2,3,4,1\n6,7,8,5');
        drop(view, 3, 0);
        expect(view.data).toBe(FOUR_COLUMNS);
        expect(view.parsedRows).toEqual(parseCSV(FOUR_COLUMNS));
    });
});
