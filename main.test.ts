import { describe, expect, it, vi } from 'vitest';
import type { App, PluginManifest } from 'obsidian';

// Minimal stand-ins for the parts of Obsidian that the CSV view touches when it saves:
// a vault that keeps bytes (Obsidian strips the BOM on `read` and does not write it back
// on `modify`, but `process` keeps what the callback returns), a `TextFileView` with the
// debounced `requestSave`/`save` cycle, and just enough DOM for the table and its cells.
const doubles = vi.hoisted(() => {
    class FakeEl {
        textContent: string;
        cls: string;
        attrs: Record<string, string>;
        private listeners: Record<string, Array<() => void>> = {};

        constructor(readonly tag: string, readonly registry: FakeEl[], options?: { cls?: string, text?: string, attr?: Record<string, string> }) {
            this.cls = options?.cls ?? '';
            this.textContent = options?.text ?? '';
            this.attrs = { ...options?.attr };
            registry.push(this);
        }

        createDiv(options?: { cls?: string, text?: string }): FakeEl {
            return new FakeEl('div', this.registry, options);
        }

        createSpan(options?: { cls?: string, text?: string, attr?: Record<string, string> }): FakeEl {
            return new FakeEl('span', this.registry, options);
        }

        createEl(tag: string, options?: { cls?: string, text?: string, attr?: Record<string, string> }): FakeEl {
            return new FakeEl(tag, this.registry, options);
        }

        addClass(cls: string): void {
            this.cls = `${this.cls} ${cls}`.trim();
        }

        removeClass(cls: string): void {
            this.cls = this.cls.split(' ').filter((c) => c !== cls).join(' ');
        }

        setAttribute(name: string, value: string): void {
            this.attrs[name] = value;
        }

        removeAttribute(name: string): void {
            delete this.attrs[name];
        }

        addEventListener(type: string, listener: () => void): void {
            (this.listeners[type] ??= []).push(listener);
        }

        fire(type: string): void {
            (this.listeners[type] ?? []).forEach((listener) => listener());
        }

        empty(): void {
            this.registry.length = 0;
        }
    }

    class TFile {
        constructor(readonly path: string) {}
    }

    type ModifyListener = (file: TFile) => void;

    class FakeVault {
        files = new Map<string, Uint8Array>();
        listeners: ModifyListener[] = [];
        modifyCalls = 0;
        processCalls = 0;
        /** Pretend that `modify` keeps a BOM, to cover a disk that already has it. */
        modifyKeepsBom = false;

        adapter = {
            readBinary: (path: string): Promise<ArrayBuffer> => {
                const bytes = this.files.get(path) ?? new Uint8Array(0);
                return Promise.resolve(bytes.slice().buffer);
            }
        };

        on(name: string, listener: ModifyListener): { name: string } {
            if (name === 'modify') this.listeners.push(listener);
            return { name };
        }

        /** Like Obsidian's `vault.read`: the BOM is stripped. */
        read(file: TFile): Promise<string> {
            return Promise.resolve(new TextDecoder('utf-8').decode(this.files.get(file.path)));
        }

        /** Like `vault.modify`: writes the text as UTF-8 and does not add a BOM. */
        modify(file: TFile, text: string): Promise<void> {
            this.modifyCalls++;
            this.write(file, this.modifyKeepsBom ? '﻿' + text : text);
            return Promise.resolve();
        }

        /** Like `vault.process`: the callback sees the text with its BOM and what it returns is written as is. */
        process(file: TFile, fn: (data: string) => string): Promise<string> {
            this.processCalls++;
            const current = new TextDecoder('utf-8', { ignoreBOM: true }).decode(this.files.get(file.path));
            const next = fn(current);
            this.write(file, next);
            return Promise.resolve(next);
        }

        bytes(path: string): number[] {
            return Array.from(this.files.get(path) ?? []);
        }

        private write(file: TFile, text: string): void {
            this.files.set(file.path, new TextEncoder().encode(text));
            this.listeners.forEach((listener) => listener(file));
        }
    }

    interface FakeLeaf {
        app: { vault: FakeVault };
    }

    class TextFileView {
        app: { vault: FakeVault };
        file: TFile | null = null;
        data = '';
        lastSavedData = '';
        savePending = false;
        readonly registry: FakeEl[] = [];
        contentEl = new FakeEl('div', this.registry);

        constructor(leaf: FakeLeaf) {
            this.app = leaf.app;
        }

        // An instance property, as in Obsidian (where it is a debounced function).
        requestSave = (): void => {
            this.savePending = true;
        };

        registerEvent(_ref: unknown): void {}

        getViewData(): string {
            return '';
        }

        setViewData(_data: string, _clear: boolean): void {}

        async save(): Promise<void> {
            this.savePending = false;
            if (!this.file) return;
            const data = this.getViewData();
            if (data === this.lastSavedData) return;
            this.lastSavedData = data;
            await this.app.vault.modify(this.file, data);
        }

        /** Stands for the 2 second debounce of `requestSave` running. */
        async flushRequestedSave(): Promise<void> {
            if (this.savePending) await this.save();
        }

        async onLoadFile(file: TFile): Promise<void> {
            this.file = file;
            const data = await this.app.vault.read(file);
            this.lastSavedData = data;
            this.setViewData(data, true);
        }

        async onUnloadFile(_file: TFile): Promise<void> {
            await this.flushRequestedSave();
        }
    }

    const registeredViews = new Map<string, (leaf: FakeLeaf) => TextFileView>();

    class Plugin {
        registerView(type: string, factory: (leaf: FakeLeaf) => TextFileView): void {
            registeredViews.set(type, factory);
        }

        registerExtensions(_extensions: string[], _type: string): void {}

        addSettingTab(_tab: unknown): void {}

        loadData(): Promise<unknown> {
            return Promise.resolve(null);
        }

        saveData(_data: unknown): Promise<void> {
            return Promise.resolve();
        }
    }

    return { FakeEl, FakeVault, TFile, TextFileView, Plugin, registeredViews };
});

vi.mock('obsidian', () => ({
    App: class App {},
    Notice: class Notice {},
    Plugin: doubles.Plugin,
    PluginSettingTab: class PluginSettingTab {},
    Setting: class Setting {},
    TextFileView: doubles.TextFileView,
    TFile: doubles.TFile
}));

// The explicit extension makes vitest load main.ts: a plain './main' would pick up the built
// main.js next to it (which requires the real 'obsidian'), and the build runs before the tests.
// @ts-expect-error TS5097: importing a .ts path is only allowed with allowImportingTsExtensions
import CSVViewerPlugin from './main.ts';
import { SUPPORT_ISSUES_URL } from './support';

describe('support link', () => {
    it('points users to the File Viewer GitHub issues page', () => {
        expect(SUPPORT_ISSUES_URL).toBe('https://github.com/jethrojones/file-viewer/issues');
    });
});

type CsvView = InstanceType<typeof doubles.TextFileView> & {
    onOpen(): Promise<void>;
    onClose(): Promise<void>;
    onLoadFile(file: InstanceType<typeof doubles.TFile>): Promise<void>;
};

const BOM_BYTES = [0xEF, 0xBB, 0xBF];
// No final line break: the editor does not write one back, and that is outside the BOM rule.
const CSV_TEXT = 'Name,City\nAna,Lima\nBeto,Quito';
const EDITED_TEXT = 'Name,City\nAna Maria,Lima\nBeto,Quito';

const encode = (text: string): Uint8Array => new TextEncoder().encode(text);
const withBom = (text: string): Uint8Array => new Uint8Array([...BOM_BYTES, ...encode(text)]);
const bytesOf = (text: string): number[] => Array.from(encode(text));
// Lets every pending promise step of the view (the BOM restore chain) run.
async function settle(): Promise<void> {
    for (let i = 0; i < 50; i++) await Promise.resolve();
}

async function openCsv(content: Uint8Array, vault = new doubles.FakeVault()) {
    const file = new doubles.TFile('data.csv');
    vault.files.set(file.path, content);

    const plugin = new CSVViewerPlugin({} as App, {} as PluginManifest);
    await plugin.onload();
    const createView = doubles.registeredViews.get('csv-view');
    if (!createView) throw new Error('The CSV view was not registered');
    const view = createView({ app: { vault } }) as CsvView;

    await view.onOpen();
    await view.onLoadFile(file);
    return { vault, view, file };
}

/** Turns on Edit mode and changes the first data cell, the way a user would (the blur handler runs). */
function editFirstCell(view: CsvView, text: string): void {
    const editButton = view.registry.find((el) => el.tag === 'button' && el.cls.includes('csv-edit-btn'));
    if (!editButton) throw new Error('Edit button not found');
    editButton.fire('click');

    const cell = view.registry.find((el) => el.tag === 'td' && el.attrs.contenteditable === 'true');
    if (!cell) throw new Error('Editable cell not found');
    cell.textContent = text;
    cell.fire('blur');
}

describe('UTF-8 BOM when saving a CSV', () => {
    it('puts the BOM back after a cell edit on a file that had one', async () => {
        const { vault, view } = await openCsv(withBom(CSV_TEXT));

        editFirstCell(view, 'Ana Maria');
        await view.flushRequestedSave();
        await settle();

        expect(vault.bytes('data.csv')).toEqual([...BOM_BYTES, ...bytesOf(EDITED_TEXT)]);
        expect(vault.processCalls).toBe(1);
        // The text kept in memory stays BOM-free, so the next read still matches the last saved data.
        expect(view.getViewData()).toBe(EDITED_TEXT);
        expect(view.lastSavedData).toBe(EDITED_TEXT);
    });

    it('does not add a BOM to a file that had none', async () => {
        const { vault, view } = await openCsv(encode(CSV_TEXT));

        editFirstCell(view, 'Ana Maria');
        await view.flushRequestedSave();
        await settle();

        expect(vault.bytes('data.csv')).toEqual(bytesOf(EDITED_TEXT));
        expect(vault.modifyCalls).toBe(1);
        expect(vault.processCalls).toBe(0);
    });

    it('writes nothing for an empty file', async () => {
        const { vault, view } = await openCsv(new Uint8Array(0));

        await view.flushRequestedSave();
        await view.onClose();
        await settle();

        expect(vault.bytes('data.csv')).toEqual([]);
        expect(vault.modifyCalls).toBe(0);
        expect(vault.processCalls).toBe(0);
    });

    it('does not write when a file with a BOM is opened and closed without an edit', async () => {
        const { vault, view } = await openCsv(withBom(CSV_TEXT));

        await view.onClose();
        await settle();

        expect(vault.bytes('data.csv')).toEqual([...BOM_BYTES, ...bytesOf(CSV_TEXT)]);
        expect(vault.modifyCalls).toBe(0);
        expect(vault.processCalls).toBe(0);
    });

    it('restores the BOM when the tab is closed before the delayed save runs', async () => {
        const { vault, view } = await openCsv(withBom(CSV_TEXT));

        editFirstCell(view, 'Ana Maria');
        await view.onClose();
        await settle();

        expect(vault.bytes('data.csv')).toEqual([...BOM_BYTES, ...bytesOf(EDITED_TEXT)]);
        expect(vault.modifyCalls).toBe(1);
        expect(vault.processCalls).toBe(1);
    });

    it('does not rewrite a file that already has the BOM on disk after the save', async () => {
        const { vault, view } = await openCsv(withBom(CSV_TEXT));
        vault.modifyKeepsBom = true;

        editFirstCell(view, 'Ana Maria');
        await view.flushRequestedSave();
        await settle();

        expect(vault.bytes('data.csv')).toEqual([...BOM_BYTES, ...bytesOf(EDITED_TEXT)]);
        expect(vault.processCalls).toBe(0);
    });

    it('ignores a file start that is shorter than the three BOM bytes', async () => {
        const vault = new doubles.FakeVault();
        const readBinary = vi.spyOn(vault.adapter, 'readBinary')
            .mockResolvedValueOnce(new Uint8Array([0xEF, 0xBB]).buffer);
        const { view } = await openCsv(encode(CSV_TEXT), vault);
        expect(readBinary).toHaveBeenCalledTimes(1);

        editFirstCell(view, 'Ana Maria');
        await view.flushRequestedSave();
        await settle();

        expect(vault.bytes('data.csv')).toEqual(bytesOf(EDITED_TEXT));
        expect(vault.processCalls).toBe(0);
    });
});
