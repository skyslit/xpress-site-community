/**
 * Text runs for pdfmake: picks a font per script, and lays out right-to-left
 * text (Arabic, Thaana) word by word.
 *
 * pdfmake has no per-glyph font fallback and no bidi support. The font engine
 * shapes and orders the letters inside one word correctly, so right-to-left
 * text is split into words that are placed in reverse order. This is right for
 * names, addresses and other single-line values; a right-to-left value that
 * wraps over several lines comes out with its lines in the wrong order.
 */

export type Weight = 'normal' | 'semibold' | 'bold' | 'black';

type Script = 'latin' | 'arabic' | 'thaana' | 'khmer';

export type TextRun = { text: string; font: string; bold?: boolean };

const ARABIC = /[؀-ۿݐ-ݿࡰ-ࣿﭐ-﷿ﹰ-﻿]/;
const THAANA = /[ހ-޿]/;
const KHMER = /[ក-៿᧠-᧿]/;
const LETTER = /\p{L}/u;

function scriptOf(ch: string): Script {
    if (ARABIC.test(ch)) return 'arabic';
    if (THAANA.test(ch)) return 'thaana';
    if (KHMER.test(ch)) return 'khmer';
    return 'latin';
}

function isRtlScript(script: Script): boolean {
    return script === 'arabic' || script === 'thaana';
}

function fontFor(script: Script, weight: Weight): { font: string; bold?: boolean } {
    if (script === 'latin') {
        if (weight === 'semibold') return { font: 'NotoSansSemiBold' };
        if (weight === 'black') return { font: 'NotoSansBlack' };
        return { font: 'NotoSans', bold: weight === 'bold' };
    }
    const family = script === 'arabic' ? 'NotoSansArabic' : script === 'thaana' ? 'NotoSansThaana' : 'NotoSansKhmer';
    return { font: family, bold: weight !== 'normal' };
}

/** Consecutive characters of one script, each in its font. */
function segments(text: string, weight: Weight): TextRun[] {
    const runs: TextRun[] = [];
    let current = '';
    let currentScript: Script | null = null;
    for (const ch of Array.from(text)) {
        const script = scriptOf(ch);
        if (currentScript !== null && script !== currentScript) {
            runs.push({ text: current, ...fontFor(currentScript, weight) });
            current = '';
        }
        current += ch;
        currentScript = script;
    }
    if (currentScript !== null && current) runs.push({ text: current, ...fontFor(currentScript, weight) });
    return runs;
}

type Dir = 'L' | 'R' | 'N';

function directionOf(word: string): Dir {
    let sawLetter = false;
    for (const ch of Array.from(word)) {
        if (isRtlScript(scriptOf(ch))) return 'R';
        if (LETTER.test(ch)) sawLetter = true;
    }
    return sawLetter ? 'L' : 'N';
}

/** Text runs for one value, ready to use as a pdfmake `text` array. */
export function textRuns(value: unknown, weight: Weight = 'normal'): TextRun[] {
    const text = value == null ? '' : String(value);
    if (!text) return [];

    const words = text.split(/\s+/).filter(Boolean);
    const dirs = words.map(directionOf);
    if (!dirs.includes('R')) return segments(text, weight);

    const base: Dir = dirs.find((d) => d !== 'N') ?? 'L';
    // Neutral words (numbers, punctuation) take the direction of the words around
    // them when both sides agree, otherwise the paragraph's direction.
    const resolved = dirs.map((d, i) => {
        if (d !== 'N') return d;
        const before = dirs.slice(0, i).reverse().find((x) => x !== 'N') ?? base;
        const after = dirs.slice(i + 1).find((x) => x !== 'N') ?? base;
        return before === after ? before : base;
    });

    const groups: { dir: Dir; words: string[] }[] = [];
    words.forEach((word, i) => {
        const last = groups[groups.length - 1];
        if (last && last.dir === resolved[i]) last.words.push(word);
        else groups.push({ dir: resolved[i], words: [word] });
    });
    if (base === 'R') groups.reverse();

    const runs: TextRun[] = [];
    const space = (): TextRun => ({ text: ' ', ...fontFor('latin', weight) });
    groups.forEach((group, gi) => {
        const ordered = group.dir === 'R' ? [...group.words].reverse() : group.words;
        ordered.forEach((word, wi) => {
            if (gi > 0 || wi > 0) runs.push(space());
            const parts = segments(word, weight);
            // Inside a right-to-left word, mixed parts (e.g. trailing digits) also
            // run right to left; each part keeps its own internal order.
            runs.push(...(group.dir === 'R' ? parts.reverse() : parts));
        });
    });
    return runs;
}
