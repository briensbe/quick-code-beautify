import { Injectable } from '@angular/core';

export interface FormatResult {
  formatted: string;
  type: 'json' | 'xml' | 'html' | 'unknown';
  error: string | null;
}

@Injectable({
  providedIn: 'root',
})
export class BeautifierService {
  private readonly voidElements = new Set([
    'area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input',
    'link', 'meta', 'param', 'source', 'track', 'wbr'
  ]);

  /**
   * Automatically detects the format and beautifies the code.
   */
  public beautify(input: string): FormatResult {
    const trimmed = input.trim();
    if (!trimmed) {
      return { formatted: '', type: 'unknown', error: null };
    }

    const type = this.detectType(trimmed);

    if (type === 'json') {
      try {
        const parsed = JSON.parse(trimmed);
        return {
          formatted: JSON.stringify(parsed, null, 2),
          type: 'json',
          error: null,
        };
      } catch (e: any) {
        return {
          formatted: trimmed,
          type: 'json',
          error: `Invalid JSON: ${e.message}`,
        };
      }
    }

    if (type === 'xml' || type === 'html') {
      try {
        const formatted = this.formatXmlHtml(trimmed, type === 'html');
        return {
          formatted,
          type,
          error: null,
        };
      } catch (e: any) {
        return {
          formatted: trimmed,
          type,
          error: `Error formatting ${type.toUpperCase()}: ${e.message}`,
        };
      }
    }

    return {
      formatted: trimmed,
      type: 'unknown',
      error: 'Unsupported format. Please provide HTML, XML, or JSON.',
    };
  }

  /**
   * Generates HTML with CSS classes for syntax highlighting.
   */  public highlight(code: string, type: 'json' | 'xml' | 'html' | 'unknown'): string {
    if (!code) return '';

    if (type === 'json') {
      let escaped = code
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
      
      return escaped.replace(
        /("(\\u[a-zA-Z0-9]{4}|\\[^u]|[^\\"])*"(\s*:)?|\b(true|false|null)\b|-?\d+(?:\.\d*)?(?:[eE][+\-]?\d+)?)/g,
        (match) => {
          let cls = 'json-number';
          if (/^"/.test(match)) {
            if (/:$/.test(match)) {
              cls = 'json-key';
            } else {
              cls = 'json-string';
            }
          } else if (/true|false/.test(match)) {
            cls = 'json-boolean';
          } else if (/null/.test(match)) {
            cls = 'json-null';
          }
          return `<span class="${cls}">${match}</span>`;
        }
      );
    }

    if (type === 'xml' || type === 'html') {
      const tokenRegex = /(<[^>]+>|[^<]+)/g;
      const tokens = code.match(tokenRegex) || [];
      let highlighted = '';
      for (const token of tokens) {
        if (token.startsWith('<')) {
          highlighted += this.highlightTag(token);
        } else {
          highlighted += `<span class="node-text">${this.escapeHtml(token)}</span>`;
        }
      }
      return highlighted;
    }

    return this.escapeHtml(code);
  }
  /**
   * Helper to format tag tokens for syntax coloring.
   */
  private highlightTag(tag: string): string {
    if (tag.startsWith('<!--')) {
      return `<span class="code-comment">${this.escapeHtml(tag)}</span>`;
    }

    if (tag.startsWith('</')) {
      const tagName = tag.substring(2, tag.length - 1);
      return `<span class="tag-bracket">&lt;/</span><span class="tag-name">${this.escapeHtml(tagName)}</span><span class="tag-bracket">&gt;</span>`;
    }

    const isDecl = tag.startsWith('<?');
    const prefix = isDecl ? '&lt;?' : '&lt;';
    const tagContent = tag.substring(isDecl ? 2 : 1, tag.endsWith('/>') ? tag.length - 2 : tag.endsWith('?>') ? tag.length - 2 : tag.length - 1);
    const suffix = tag.endsWith('/>') ? '/&gt;' : tag.endsWith('?>') ? '?&gt;' : '&gt;';

    const tagNameMatch = tagContent.match(/^[-_\w:]+/);
    const tagName = tagNameMatch ? tagNameMatch[0] : '';
    let attrsContent = tagContent.substring(tagName.length);

    const attrRegex = /([-_\w:]+)(?:\s*=\s*("[^"]*"|'[^']*'|[^>\s]+))?/g;
    let highlightedAttrs = attrsContent.replace(attrRegex, (match, name, value) => {
      if (value) {
        return ` <span class="attr-name">${this.escapeHtml(name)}</span>=<span class="attr-value">${this.escapeHtml(value)}</span>`;
      }
      return ` <span class="attr-name">${this.escapeHtml(name)}</span>`;
    });

    return `<span class="tag-bracket">${prefix}</span><span class="tag-name">${this.escapeHtml(tagName)}</span>${highlightedAttrs}<span class="tag-bracket">${suffix}</span>`;
  }

  private escapeHtml(text: string): string {
    return text
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }

  /**
   * Detects whether the input is JSON, XML, or HTML.
   */
  private detectType(input: string): 'json' | 'xml' | 'html' | 'unknown' {
    if (input.startsWith('{') || input.startsWith('[')) {
      return 'json';
    }

    if (input.startsWith('<')) {
      if (input.toLowerCase().startsWith('<?xml') || /<\?xml/i.test(input)) {
        return 'xml';
      }
      
      // Look for standard HTML/XML indicators
      // Check if there are common HTML tags
      const htmlTags = /\b(html|head|body|div|span|p|a|br|hr|img|input|button|style|script|link|meta|title)\b/i;
      if (htmlTags.test(input)) {
        return 'html';
      }
      
      // Default to XML if it has xml namespace or doesn't match standard HTML
      if (input.includes('xmlns') || /<[a-zA-Z0-9_\-:]+:[a-zA-Z0-9_\-:]+/.test(input)) {
        return 'xml';
      }

      // If it has tags, fallback to html (HTML parser is more permissive)
      return 'html';
    }

    return 'unknown';
  }

  /**
   * Formats HTML or XML content using indentation.
   */
  private formatXmlHtml(source: string, isHtml: boolean): string {
    const tokenRegex = /(<[^>]+>|[^<]+)/g;
    const rawTokens = source.match(tokenRegex) || [];
    
    const tokens: string[] = [];
    for (let t of rawTokens) {
      const trimmed = t.trim();
      if (trimmed) {
        tokens.push(trimmed);
      }
    }

    let formatted = '';
    let depth = 0;
    const indentChar = '  ';

    let i = 0;
    while (i < tokens.length) {
      const token = tokens[i];

      const isStartTag = token.startsWith('<') && !token.startsWith('</') && !token.startsWith('<!') && !token.startsWith('<?') && !token.endsWith('/>');
      
      if (isStartTag && i + 2 < tokens.length) {
        const nextToken = tokens[i + 1];
        const nextNextToken = tokens[i + 2];
        
        const tagMatch = token.match(/^<([-_\w:]+)/);
        const tagName = tagMatch ? tagMatch[1] : '';
        
        const isClosingOfSameTag = nextNextToken === `</${tagName}>`;
        const isNextTokenText = !nextToken.startsWith('<');

        if (isClosingOfSameTag && isNextTokenText) {
          const padding = indentChar.repeat(depth);
          formatted += (formatted ? '\n' : '') + padding + token + nextToken + nextNextToken;
          i += 3;
          continue;
        }
      }

      const isCloseTag = token.startsWith('</');
      const isDocType = token.startsWith('<!') || token.startsWith('<?');
      const tagMatch = token.match(/^<([-_\w:]+)/);
      const tagName = tagMatch ? tagMatch[1].toLowerCase() : '';
      const isVoidHtml = isHtml && this.voidElements.has(tagName);
      const isSelfClosingXml = token.endsWith('/>') || token.endsWith('?>');
      const isSelfClosing = isVoidHtml || isSelfClosingXml;

      if (isCloseTag) {
        depth = Math.max(0, depth - 1);
      }

      const padding = indentChar.repeat(depth);
      formatted += (formatted ? '\n' : '') + padding + token;

      if (token.startsWith('<') && !isCloseTag && !isSelfClosing && !isDocType) {
        depth++;
      }

      i++;
    }

    return formatted;
  }
}
