import { afterEach, describe, expect, it } from 'vitest';
import {
    DEFAULT_LANGUAGE,
    detectLanguage,
    resolveLanguage,
    setLanguage,
    t,
    TRANSLATIONS,
    type Message
} from './i18n';
import { getJsonSummary, validateJson } from './json-utils';

afterEach(() => {
    setLanguage('en');
});

function placeholders(message: Message): string[][] {
    const forms = typeof message === 'string' ? [message] : [message.one, message.other];
    return forms.map((form) => [...form.matchAll(/\{(\w+)\}/g)].map((match) => match[1] ?? '').sort());
}

describe('translation tables', () => {
    it('has the same keys in every language', () => {
        const enKeys = Object.keys(TRANSLATIONS.en).sort();
        for (const language of Object.keys(TRANSLATIONS) as (keyof typeof TRANSLATIONS)[]) {
            expect(Object.keys(TRANSLATIONS[language]).sort()).toEqual(enKeys);
        }
    });

    it('uses the same placeholders as English in every message', () => {
        for (const key of Object.keys(TRANSLATIONS.en) as (keyof typeof TRANSLATIONS.en)[]) {
            const reference = new Set(placeholders(TRANSLATIONS.en[key]).flat());
            for (const form of placeholders(TRANSLATIONS['pt-BR'][key])) {
                expect(new Set(form), key).toEqual(reference);
            }
        }
    });

    it('has no empty messages', () => {
        for (const language of Object.values(TRANSLATIONS)) {
            for (const message of Object.values(language)) {
                const forms = typeof message === 'string' ? [message] : [message.one, message.other];
                for (const form of forms) {
                    expect(form.trim().length).toBeGreaterThan(0);
                }
            }
        }
    });
});

describe('t', () => {
    it('returns English text by default, unchanged from the original interface', () => {
        expect(t('csv.edit')).toBe('Edit');
        expect(t('csv.empty')).toBe('No data in CSV file');
        expect(t('csv.search')).toBe('🔍 Search...');
        expect(t('settings.reloadNotice')).toBe('Reload this plugin for file type changes to take effect.');
    });

    it('formats English counts exactly like the original interface', () => {
        expect(t('csv.summary', { rows: t('csv.rows', { count: 1234 }), columns: t('csv.columns', { count: 3 }) }))
            .toBe('1,234 rows · 3 columns');
        expect(t('csv.filtered', { visible: 2, count: 1234 })).toBe('2 of 1,234 rows');
        expect(t('log.count', { visible: 0, count: 5 })).toBe('0 of 5 lines');
        expect(t('transcript.count', { visible: 1, count: 1 })).toBe('1 of 1 cues');
    });

    it('translates to pt-BR when selected', () => {
        setLanguage('pt-BR');
        expect(t('csv.edit')).toBe('Editar');
        expect(t('csv.search')).toBe('🔍 Buscar...');
        expect(t('log.filter')).toBe('Filtrar...');
    });

    it('picks singular and plural forms by count', () => {
        expect(t('json.summary.array', { count: 1 })).toBe('Array with 1 item');
        expect(t('json.summary.array', { count: 2 })).toBe('Array with 2 items');
        expect(t('json.summary.object', { count: 0 })).toBe('Object with 0 keys');
        setLanguage('pt-BR');
        expect(t('json.summary.array', { count: 1 })).toBe('Array com 1 item');
        expect(t('json.summary.array', { count: 2 })).toBe('Array com 2 itens');
        expect(t('csv.rows', { count: 1 })).toBe('1 linha');
        expect(t('csv.rows', { count: 0 })).toBe('0 linhas');
        expect(t('json.summary.object', { count: 1 })).toBe('Objeto com 1 chave');
    });

    it('formats numbers with the selected language', () => {
        setLanguage('pt-BR');
        expect(t('csv.rows', { count: 1234567 })).toBe('1.234.567 linhas');
        setLanguage('en');
        expect(t('csv.rows', { count: 1234567 })).toBe('1,234,567 rows');
    });

    it('leaves unknown placeholders untouched', () => {
        expect(t('log.count', { visible: 1 })).toBe('1 of {count} lines');
    });
});

describe('language resolution', () => {
    it('accepts pt-BR in any casing, with underscore, and plain pt', () => {
        for (const raw of ['pt-BR', 'pt-br', 'pt_BR', 'pt', 'PT', ' pt-BR ', 'pt-PT']) {
            expect(resolveLanguage(raw), raw).toBe('pt-BR');
        }
    });

    it('falls back to English for languages without translation or bad input', () => {
        for (const raw of ['en', 'en-GB', 'de', 'ja', 'zh-cn', '', 'xx', 'ptx', undefined, null]) {
            expect(resolveLanguage(raw), String(raw)).toBe(DEFAULT_LANGUAGE);
        }
    });
});

describe('language detection', () => {
    it('prefers getLanguage() when it exists', () => {
        expect(detectLanguage({ getLanguage: () => 'pt-BR', momentLocale: () => 'en' })).toBe('pt-BR');
        expect(detectLanguage({ getLanguage: () => 'en', momentLocale: () => 'pt-br' })).toBe('en');
    });

    it('falls back to moment.locale() when getLanguage() does not exist', () => {
        expect(detectLanguage({ momentLocale: () => 'pt-br' })).toBe('pt-BR');
        expect(detectLanguage({ getLanguage: undefined, momentLocale: () => 'en' })).toBe('en');
    });

    it('falls back to English when nothing is available or the language is unsupported', () => {
        expect(detectLanguage({})).toBe('en');
        expect(detectLanguage({ getLanguage: () => 'fr' })).toBe('en');
    });
});

describe('json-utils translations', () => {
    it('translates JSON summaries and errors', () => {
        setLanguage('pt-BR');
        expect(getJsonSummary([1, 2])).toBe('Array com 2 itens');
        expect(getJsonSummary({ a: 1 })).toBe('Objeto com 1 chave');
        expect(getJsonSummary(null)).toBe('JSON nulo');
        expect(getJsonSummary('x')).toBe('JSON de texto');
        const result = validateJson('{"a": ');
        expect(result.valid).toBe(false);
        if (!result.valid) {
            expect(result.error).toMatch(/ na linha \d+, coluna \d+$/);
        }
    });

    it('keeps the English wording of the original interface', () => {
        expect(getJsonSummary([1])).toBe('Array with 1 item');
        expect(getJsonSummary(7)).toBe('JSON number');
        expect(getJsonSummary(true)).toBe('JSON boolean');
    });
});
