export function escapeHtml(input: string) {
    return String(input)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

/** Attribute-safe escaping (href, meta content, etc.) */
export function escapeHtmlAttr(input: string) {
    return escapeHtml(String(input)).replace(/`/g, '&#96;');
}


export function renderInlineMarkdown(raw: string) {
    // Escape first to avoid XSS via markdown content.
    let text = escapeHtml(raw);

    // Inline code: protect first so we don't format inside it.
    const codeTokens: string[] = [];
    text = text.replace(/`([^`]+)`/g, (_m, code: string) => {
        const token = `@@CODE_${codeTokens.length}@@`;
        codeTokens.push(code);
        return token;
    });

    // Links: [text](url)
    text = text.replace(/\[([^\]]+)\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g, (_m, label: string, url: string) => {
        const safeHref = escapeHtmlAttr(url);
        return `<a href="${safeHref}" target="_blank" rel="noopener noreferrer">${label}</a>`;
    });

    // Bold: **text**
    text = text.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
    // Italic: *text*
    text = text.replace(/\*([^*]+)\*/g, '<em>$1</em>');

    // Restore inline code tokens
    for (let i = 0; i < codeTokens.length; i++) {
        const token = `@@CODE_${i}@@`;
        const code = codeTokens[i] ?? '';
        text = text.replace(token, `<code>${code}</code>`);
    }

    return text;
}

export function markdownToHtmlLite(markdown: string) {
    const src = String(markdown || '').replace(/\r\n/g, '\n');
    const lines = src.split('\n');

    let html = '';
    let paragraph: string[] = [];
    let listType: 'ul' | 'ol' | null = null;
    let inFence = false;
    let fenceLang = '';
    let fenceLines: string[] = [];

    const flushParagraph = () => {
        if (paragraph.length === 0) return;
        const joined = paragraph.join('\n');
        const rendered = renderInlineMarkdown(joined).replace(/\n/g, '<br>');
        html += `<p>${rendered}</p>\n`;
        paragraph = [];
    };

    const closeList = () => {
        if (!listType) return;
        html += `</${listType}>\n`;
        listType = null;
    };

    const openList = (type: 'ul' | 'ol') => {
        if (listType === type) return;
        closeList();
        listType = type;
        html += `<${type}>\n`;
    };

    const flushFence = () => {
        if (!inFence) return;
        const code = escapeHtml(fenceLines.join('\n'));
        const langClass = fenceLang ? ` class="language-${escapeHtmlAttr(fenceLang)}"` : '';
        html += `<pre><code${langClass}>${code}</code></pre>\n`;
        inFence = false;
        fenceLang = '';
        fenceLines = [];
    };

    for (const rawLine of lines) {
        const line = String(rawLine ?? '');

        // Fenced code blocks
        const fenceMatch = line.match(/^```([a-zA-Z0-9_-]+)?\s*$/);
        if (fenceMatch) {
            if (inFence) {
                flushFence();
            } else {
                flushParagraph();
                closeList();
                inFence = true;
                fenceLang = fenceMatch[1] || '';
            }
            continue;
        }
        if (inFence) {
            fenceLines.push(line);
            continue;
        }

        // Blank line => paragraph/list separation
        if (line.trim() === '') {
            flushParagraph();
            closeList();
            continue;
        }

        // Headings (# .. ######)
        const headingMatch = line.match(/^(#{1,6})\s+(.*)$/);
        if (headingMatch) {
            flushParagraph();
            closeList();
            const level = headingMatch[1].length;
            const content = headingMatch[2] ?? '';
            html += `<h${level}>${renderInlineMarkdown(content)}</h${level}>\n`;
            continue;
        }

        // Blockquote (> )
        const quoteMatch = line.match(/^>\s?(.*)$/);
        if (quoteMatch) {
            flushParagraph();
            closeList();
            html += `<blockquote>${renderInlineMarkdown(quoteMatch[1] ?? '')}</blockquote>\n`;
            continue;
        }

        // Unordered list
        const ulMatch = line.match(/^\s*[-*]\s+(.*)$/);
        if (ulMatch) {
            flushParagraph();
            openList('ul');
            html += `<li>${renderInlineMarkdown(ulMatch[1] ?? '')}</li>\n`;
            continue;
        }

        // Ordered list
        const olMatch = line.match(/^\s*\d+\.\s+(.*)$/);
        if (olMatch) {
            flushParagraph();
            openList('ol');
            html += `<li>${renderInlineMarkdown(olMatch[1] ?? '')}</li>\n`;
            continue;
        }

        // Default: paragraph text
        paragraph.push(line);
    }

    flushFence();
    flushParagraph();
    closeList();

    return html.trim();
}
