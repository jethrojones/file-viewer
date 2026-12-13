import { describe, expect, it, vi } from 'vitest';

vi.mock('obsidian', () => ({
    App: class App {},
    Notice: class Notice {},
    Plugin: class Plugin {},
    PluginSettingTab: class PluginSettingTab {},
    Setting: class Setting {},
    TextFileView: class TextFileView {}
}));

import { VIEWERS } from './main';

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
