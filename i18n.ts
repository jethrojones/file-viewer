/**
 * Minimal internationalization for File Viewer (no external library).
 *
 * To add a language, see "Translating File Viewer" in the README.
 */

/** A message is a plain string, or one/other forms picked by `params.count`. */
export type Message = string | { one: string; other: string };

const en = {
    'csv.empty': 'No data in CSV file',
    'csv.search': '🔍 Search...',
    'csv.edit': 'Edit',
    'csv.rows': '{count} rows',
    'csv.columns': '{count} columns',
    'csv.summary': '{rows} · {columns}',
    'csv.filtered': '{visible} of {count} rows',
    'log.title': 'Log',
    'log.filter': 'Filter...',
    'log.errors': 'Errors',
    'log.warnings': 'Warnings',
    'log.info': 'Info',
    'log.debug': 'Debug',
    'log.autoScroll': 'Auto-scroll',
    'log.empty': 'No matching log lines',
    'log.count': '{visible} of {count} lines',
    'transcript.title': 'Transcript',
    'transcript.filter': 'Filter transcript...',
    'transcript.empty': 'No matching transcript cues',
    'transcript.count': '{visible} of {count} cues',
    'json.validate': 'Validate',
    'json.format': 'Format',
    'json.minify': 'Minify',
    'json.indent2': '2 Spaces',
    'json.indent4': '4 Spaces',
    'json.indentLabel': 'JSON indentation size',
    'json.editorLabel': 'JSON editor',
    'json.valid': 'JSON is valid.',
    'json.needsFix': 'JSON needs a fix before formatting.',
    'json.formatted': 'JSON formatted.',
    'json.minified': 'JSON minified.',
    'json.invalid': 'Invalid JSON',
    'json.errorAt': '{message} at line {line}, column {column}',
    'json.summary.array': { one: 'Array with {count} item', other: 'Array with {count} items' },
    'json.summary.object': { one: 'Object with {count} key', other: 'Object with {count} keys' },
    'json.summary.null': 'JSON null',
    'json.summary.string': 'JSON string',
    'json.summary.number': 'JSON number',
    'json.summary.boolean': 'JSON boolean',
    'settings.reloadNotice': 'Reload this plugin for file type changes to take effect.',
    'settings.csv.name': 'CSV viewer',
    'settings.csv.desc': 'Open .csv files in the interactive table viewer.',
    'settings.log.name': 'Log viewer',
    'settings.log.desc': 'Open .log files in the filtered log viewer.',
    'settings.vtt.name': '.vtt transcript viewer',
    'settings.vtt.desc': 'Open .vtt files in the transcript viewer.',
    'settings.srt.name': '.srt transcript viewer',
    'settings.srt.desc': 'Open .srt files in the transcript viewer.',
    'settings.json.name': 'JSON viewer',
    'settings.json.desc': 'Open .json files in an editable JSON viewer with validation and formatting controls.',
    'settings.feedback.name': 'Feedback',
    'settings.feedback.desc': 'Report a bug or suggest a feature on GitHub.',
    'settings.feedback.button': 'Open issues'
} satisfies Record<string, Message>;

export type TranslationKey = keyof typeof en;

/** Every language must define exactly the keys of `en` (enforced by the type). */
export type Translations = Record<TranslationKey, Message>;

const ptBR: Translations = {
    'csv.empty': 'Nenhum dado no arquivo CSV',
    'csv.search': '🔍 Buscar...',
    'csv.edit': 'Editar',
    'csv.rows': { one: '{count} linha', other: '{count} linhas' },
    'csv.columns': { one: '{count} coluna', other: '{count} colunas' },
    'csv.summary': '{rows} · {columns}',
    'csv.filtered': { one: '{visible} de {count} linha', other: '{visible} de {count} linhas' },
    'log.title': 'Log',
    'log.filter': 'Filtrar...',
    'log.errors': 'Erros',
    'log.warnings': 'Avisos',
    'log.info': 'Informações',
    'log.debug': 'Depuração',
    'log.autoScroll': 'Rolagem automática',
    'log.empty': 'Nenhuma linha de log correspondente',
    'log.count': { one: '{visible} de {count} linha', other: '{visible} de {count} linhas' },
    'transcript.title': 'Transcrição',
    'transcript.filter': 'Filtrar transcrição...',
    'transcript.empty': 'Nenhuma legenda correspondente',
    'transcript.count': { one: '{visible} de {count} legenda', other: '{visible} de {count} legendas' },
    'json.validate': 'Validar',
    'json.format': 'Formatar',
    'json.minify': 'Minificar',
    'json.indent2': '2 espaços',
    'json.indent4': '4 espaços',
    'json.indentLabel': 'Tamanho da indentação do JSON',
    'json.editorLabel': 'Editor de JSON',
    'json.valid': 'O JSON é válido.',
    'json.needsFix': 'O JSON precisa de correção antes de formatar.',
    'json.formatted': 'JSON formatado.',
    'json.minified': 'JSON minificado.',
    'json.invalid': 'JSON inválido',
    'json.errorAt': '{message} na linha {line}, coluna {column}',
    'json.summary.array': { one: 'Array com {count} item', other: 'Array com {count} itens' },
    'json.summary.object': { one: 'Objeto com {count} chave', other: 'Objeto com {count} chaves' },
    'json.summary.null': 'JSON nulo',
    'json.summary.string': 'JSON de texto',
    'json.summary.number': 'JSON numérico',
    'json.summary.boolean': 'JSON booleano',
    'settings.reloadNotice': 'Recarregue este plugin para que as mudanças nos tipos de arquivo tenham efeito.',
    'settings.csv.name': 'Visualizador de CSV',
    'settings.csv.desc': 'Abre arquivos .csv no visualizador de tabela interativo.',
    'settings.log.name': 'Visualizador de log',
    'settings.log.desc': 'Abre arquivos .log no visualizador de log com filtros.',
    'settings.vtt.name': 'Visualizador de transcrição .vtt',
    'settings.vtt.desc': 'Abre arquivos .vtt no visualizador de transcrição.',
    'settings.srt.name': 'Visualizador de transcrição .srt',
    'settings.srt.desc': 'Abre arquivos .srt no visualizador de transcrição.',
    'settings.json.name': 'Visualizador de JSON',
    'settings.json.desc': 'Abre arquivos .json em um visualizador de JSON editável, com validação e controles de formatação.',
    'settings.feedback.name': 'Feedback',
    'settings.feedback.desc': 'Relate um erro ou sugira um recurso no GitHub.',
    'settings.feedback.button': 'Abrir issues'
};

export type Language = 'en' | 'pt-BR';

export const TRANSLATIONS: Record<Language, Translations> = {
    en,
    'pt-BR': ptBR
};

export const DEFAULT_LANGUAGE: Language = 'en';

export type TranslationParams = Record<string, string | number>;

/**
 * Maps a raw locale code (from Obsidian or moment) to a supported language.
 * Accepts `pt-BR`, `pt-br`, `pt_BR`, and also plain `pt` and any other `pt-*`
 * (only Brazilian Portuguese is available, which is closer than English for
 * every Portuguese reader). Anything else falls back to English.
 */
export function resolveLanguage(raw: string | null | undefined): Language {
    const code = (raw ?? '').trim().toLowerCase().replace(/_/g, '-');
    if (code === 'pt' || code.startsWith('pt-')) {
        return 'pt-BR';
    }
    return DEFAULT_LANGUAGE;
}

export interface LanguageSources {
    /** Obsidian's `getLanguage` (API 1.8.7+); leave undefined on older versions. */
    getLanguage?: () => string;
    /** Returns `moment.locale()`, which Obsidian sets to the app language. */
    momentLocale?: () => string;
}

/** Prefers `getLanguage()` when it exists, otherwise `moment.locale()`, otherwise English. */
export function detectLanguage(sources: LanguageSources): Language {
    if (typeof sources.getLanguage === 'function') {
        return resolveLanguage(sources.getLanguage());
    }
    if (typeof sources.momentLocale === 'function') {
        return resolveLanguage(sources.momentLocale());
    }
    return DEFAULT_LANGUAGE;
}

let currentLanguage: Language = DEFAULT_LANGUAGE;

export function setLanguage(language: Language): void {
    currentLanguage = language;
}

export function getCurrentLanguage(): Language {
    return currentLanguage;
}

/** Translates `key` into the current language, filling `{name}` placeholders. */
export function t(key: TranslationKey, params: TranslationParams = {}): string {
    const entry = TRANSLATIONS[currentLanguage][key];
    let template: string;
    if (typeof entry === 'string') {
        template = entry;
    } else {
        template = params.count === 1 ? entry.one : entry.other;
    }

    return template.replace(/\{(\w+)\}/g, (placeholder: string, name: string) => {
        const value = params[name];
        if (value === undefined) {
            return placeholder;
        }
        return typeof value === 'number' ? value.toLocaleString(currentLanguage) : value;
    });
}
