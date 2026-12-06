import { t } from './i18n';

export type JsonValidationResult = {
    valid: true;
    value: unknown;
    summary: string;
} | {
    valid: false;
    error: string;
};

export type JsonTransformResult = {
    success: true;
    text: string;
} | {
    success: false;
    error: string;
};

export function validateJson(text: string): JsonValidationResult {
    try {
        const value = JSON.parse(text) as unknown;
        return {
            valid: true,
            value,
            summary: getJsonSummary(value)
        };
    } catch (error) {
        return {
            valid: false,
            error: getJsonParseErrorMessage(text, error)
        };
    }
}

export function formatJson(text: string, indent: number): JsonTransformResult {
    const parsed = validateJson(text);

    if (!parsed.valid) {
        return {
            success: false,
            error: parsed.error
        };
    }

    return {
        success: true,
        text: JSON.stringify(parsed.value, null, indent)
    };
}

export function minifyJson(text: string): JsonTransformResult {
    const parsed = validateJson(text);

    if (!parsed.valid) {
        return {
            success: false,
            error: parsed.error
        };
    }

    return {
        success: true,
        text: JSON.stringify(parsed.value)
    };
}

export function getJsonSummary(value: unknown): string {
    if (Array.isArray(value)) {
        return t('json.summary.array', { count: value.length });
    }

    if (value && typeof value === 'object') {
        return t('json.summary.object', { count: Object.keys(value).length });
    }

    if (value === null) {
        return t('json.summary.null');
    }

    switch (typeof value) {
        case 'string':
            return t('json.summary.string');
        case 'number':
            return t('json.summary.number');
        default:
            return t('json.summary.boolean');
    }
}

function getJsonParseErrorMessage(text: string, error: unknown): string {
    const message = error instanceof Error ? error.message : t('json.invalid');
    const position = getErrorPosition(message, text);

    if (position === null) {
        return message;
    }

    const { line, column } = getLineColumn(text, position);
    return t('json.errorAt', { message: message.replace(/\s*\(line \d+ column \d+\)$/, ''), line: String(line), column: String(column) });
}

function getErrorPosition(message: string, text: string): number | null {
    const positionMatch = message.match(/position\s+(\d+)/i);
    if (positionMatch) {
        return Number(positionMatch[1]);
    }

    if (/unexpected end/i.test(message)) {
        return text.length;
    }

    const tokenMatch = message.match(/unexpected token '(.+?)'/i);
    if (tokenMatch) {
        const tokenPosition = text.indexOf(tokenMatch[1] || '');
        return tokenPosition >= 0 ? tokenPosition : null;
    }

    return null;
}

function getLineColumn(text: string, position: number): { line: number; column: number } {
    const beforeError = text.slice(0, position);
    const lines = beforeError.split(/\r\n|\r|\n/);

    return {
        line: lines.length,
        column: (lines[lines.length - 1]?.length || 0) + 1
    };
}
