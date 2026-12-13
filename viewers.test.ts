import { describe, expect, it, vi } from 'vitest';

vi.mock('obsidian', () => ({
    App: class App {},
    Notice: class Notice {},
    Plugin: class Plugin {},
    PluginSettingTab: class PluginSettingTab {},
    Setting: class Setting {},
    TextFileView: class TextFileView {}
}));

import CSVViewerPlugin, { DEFAULT_SETTINGS, getBuiltInExtensions, VIEWERS } from './main';

function viewer(key: string) {
    const found = VIEWERS.find((candidate) => candidate.key === key);
    if (!found) throw new Error(`Missing viewer: ${key}`);
    return found;
}

describe('default viewer extensions', () => {
    it('opens both .jsonl and .ndjson in the JSONL viewer without extra configuration', () => {
        expect(viewer('jsonl').extensions).toEqual(['jsonl', 'ndjson']);
    });
});

describe('.txt in the log viewer', () => {
    it('is off by default, so .txt files are not claimed', () => {
        expect(DEFAULT_SETTINGS.openTxtInLogViewer).toBe(false);
        expect(getBuiltInExtensions(viewer('log'), DEFAULT_SETTINGS)).toEqual(['log']);
    });

    it('is claimed only after the new option is turned on', () => {
        expect(getBuiltInExtensions(viewer('log'), { openTxtInLogViewer: true })).toEqual(['log', 'txt']);
    });

    it('never adds .txt to the other viewers', () => {
        for (const other of VIEWERS.filter((candidate) => candidate.key !== 'log')) {
            expect(getBuiltInExtensions(other, { openTxtInLogViewer: true })).not.toContain('txt');
        }
    });

    it('describes the log viewer without mentioning .txt', () => {
        expect(viewer('log').desc).not.toContain('.txt');
    });

    it('reads the saved option and ignores a non-boolean value', () => {
        const plugin = new CSVViewerPlugin({} as never, {} as never);
        expect(plugin.parseSettings({ openTxtInLogViewer: true }).openTxtInLogViewer).toBe(true);
        expect(plugin.parseSettings({ openTxtInLogViewer: 'yes' }).openTxtInLogViewer).toBeUndefined();
        expect(plugin.parseSettings(null)).toEqual({});
    });
});
