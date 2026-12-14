import { Injectable } from '@angular/core';

export interface MarkdownCleanResult {
  cleaned: string;
  removedCount: number;
  removedLines: string[];
}

@Injectable({
  providedIn: 'root',
})
export class MarkdownCleanerService {
  /**
   * Patterns matching Antigravity agent reflection / tool-call trace lines.
   */
  private readonly exactTracePatterns: readonly RegExp[] = [
    /^Thought for \d+(?:\.\d+)?\s*(?:ms|s|sec|secs|second|seconds|m|min|mins|minute|minutes)\.?$/i,
    /^Thinking(?:\.\.\.|…)?$/i,
    /^Ran\s+.+\s+·\s+Exited with code\s+\d+$/i,
  ];

  /**
   * GitHub Copilot trace markers. Strong ones enable GHCP mode for the whole
   * input; weak ones are too generic and only apply once GHCP mode is on.
   */
  private readonly ghcpStrongPatterns: readonly RegExp[] = [
    /^Completed with input:/,
    /^Tool execution failed\b/,
    /^<shellId:[^>]*>$/,
    /^Search for\s+`/,
    /^Find files matching\b/,
    /^Ran terminal command:/,
    /^Read\s*,\s*lines?\s+\d+\s+to\s+\d+$/,
  ];

  private readonly ghcpWeakPatterns: readonly RegExp[] = [/^(?:Edit|Read)$/];

  private readonly fileActionPattern =
    /^(?:Analyzed|Viewed|Read|Edited|Created|Wrote|Updated|Deleted|Removed)\s+(\S+)(.*)$/;

  private readonly commandActionPattern =
    /^(?:Ran|Searched|Listed|Browsed|Fetched|Checked|Inspected|Called|Invoked)\s+(.+)$/;

  private readonly fileReferenceHint =
    /(?:[./\\]|:[Ll]\d+|#[Ll]\d+|\+\d+\s+-\d+)/;

  /**
   * Removes Antigravity agent trace lines from copied Markdown while preserving
   * fenced code blocks and actual response content.
   */
  public clean(input: string): MarkdownCleanResult {
    if (!input.trim()) {
      return {
        cleaned: '',
        removedCount: 0,
        removedLines: [],
      };
    }

    const normalized = input.replace(/\r\n?/g, '\n');
    const lines = normalized.split('\n');

    const ghcpMode = lines.some((line) =>
      this.ghcpStrongPatterns.some((pattern) => pattern.test(line.trim()))
    );
    const removedFlags = this.flagTraceLines(lines, ghcpMode);
    if (ghcpMode) {
      this.keepOnlyFinalAnswer(lines, removedFlags);
    }

    const keptLines: string[] = [];
    const removedLines: string[] = [];
    let lastLineWasRemoved = false;

    lines.forEach((line, index) => {
      const trimmed = line.trim();

      if (removedFlags[index]) {
        if (trimmed !== '') {
          removedLines.push(trimmed);
        }
        lastLineWasRemoved = true;
        return;
      }

      // Avoid stacking blank lines around removed blocks or at the start of the output.
      if (trimmed === '' && lastLineWasRemoved) {
        if (keptLines.length === 0 || keptLines[keptLines.length - 1].trim() === '') {
          return;
        }
      }

      keptLines.push(line);
      if (trimmed !== '') {
        lastLineWasRemoved = false;
      }
    });

    // Trim leading and trailing blank lines left over after trace removal
    while (keptLines.length > 0 && keptLines[0].trim() === '') {
      keptLines.shift();
    }
    while (keptLines.length > 0 && keptLines[keptLines.length - 1].trim() === '') {
      keptLines.pop();
    }

    return {
      cleaned: keptLines.join('\n'),
      removedCount: removedLines.length,
      removedLines,
    };
  }

  /**
   * Flags every line that belongs to a trace. Multi-line GitHub Copilot blocks
   * (JSON "Completed with input" payloads and PowerShell here-strings) are
   * consumed as a whole. Fenced code blocks are never flagged.
   */
  private flagTraceLines(lines: string[], ghcpMode: boolean): boolean[] {
    const flags: boolean[] = new Array(lines.length).fill(false);

    let inFencedCodeBlock = false;
    let fenceChar = '';
    let jsonDepth = 0;
    let inHereString = false;

    lines.forEach((line, index) => {
      const trimmed = line.trim();

      if (jsonDepth > 0) {
        flags[index] = true;
        jsonDepth += this.braceBalance(trimmed);
        return;
      }

      if (inHereString) {
        flags[index] = true;
        if (/^['"]@/.test(trimmed)) {
          inHereString = false;
        }
        return;
      }

      // Track fenced code blocks (``` or ~~~) so we never strip inside code snippets
      const fenceMatch = trimmed.match(/^(`{3,}|~{3,})/);
      if (fenceMatch) {
        const currentChar = fenceMatch[1][0];
        if (!inFencedCodeBlock) {
          inFencedCodeBlock = true;
          fenceChar = currentChar;
        } else if (currentChar === fenceChar) {
          inFencedCodeBlock = false;
          fenceChar = '';
        }
        return;
      }

      if (inFencedCodeBlock || trimmed === '') {
        return;
      }

      if (ghcpMode && this.isGhcpTraceLine(trimmed)) {
        flags[index] = true;
        if (/^Completed with input:/.test(trimmed)) {
          jsonDepth = Math.max(0, this.braceBalance(trimmed.replace(/^Completed with input:/, '')));
        } else if (/@['"]$/.test(trimmed)) {
          inHereString = true;
        }
        return;
      }

      if (this.isAgentTraceLine(trimmed)) {
        flags[index] = true;
      }
    });

    return flags;
  }

  /**
   * GitHub Copilot interleaves traces with short reasoning sentences. Only the
   * last block of non-trace text (the final answer) is kept; the rest is flagged.
   */
  private keepOnlyFinalAnswer(lines: string[], flags: boolean[]): void {
    let end = lines.length - 1;
    while (end >= 0 && (flags[end] || lines[end].trim() === '')) {
      end--;
    }
    if (end < 0) {
      return;
    }

    let start = end;
    while (start > 0 && !flags[start - 1]) {
      start--;
    }

    for (let index = 0; index < start; index++) {
      flags[index] = true;
    }
  }

  private isGhcpTraceLine(trimmedLine: string): boolean {
    return (
      this.ghcpStrongPatterns.some((pattern) => pattern.test(trimmedLine)) ||
      this.ghcpWeakPatterns.some((pattern) => pattern.test(trimmedLine))
    );
  }

  private braceBalance(text: string): number {
    const withoutStrings = text.replace(/"(?:\\.|[^"\\])*"/g, '""');
    let balance = 0;
    for (const char of withoutStrings) {
      if (char === '{') balance++;
      else if (char === '}') balance--;
    }
    return balance;
  }

  /**
   * Determines whether a single trimmed line is an Antigravity agent trace line.
   */
  public isAgentTraceLine(trimmedLine: string): boolean {
    if (trimmedLine.length > 220) {
      return false;
    }

    for (const pattern of this.exactTracePatterns) {
      if (pattern.test(trimmedLine)) {
        return true;
      }
    }

    // Avoid stripping real prose sentences (multiple sentences or ending with ? / !)
    if (/\.\s+[A-ZÀ-ÖØ-Þ]/.test(trimmedLine) || /[?!]$/.test(trimmedLine)) {
      return false;
    }

    const fileActionMatch = trimmedLine.match(this.fileActionPattern);
    if (fileActionMatch) {
      const targetToken = fileActionMatch[1];
      const remainder = fileActionMatch[2] ?? '';
      if (this.fileReferenceHint.test(targetToken) || this.fileReferenceHint.test(remainder)) {
        return true;
      }
    }

    const commandActionMatch = trimmedLine.match(this.commandActionPattern);
    if (commandActionMatch) {
      const rest = commandActionMatch[1].trim();
      // Exclude sentences ending with a period unless it's a file extension (e.g. .ts) or code status
      const endsWithSentencePeriod = /\s[a-zA-ZÀ-ÿ]{2,}\.$/.test(rest);
      if (!endsWithSentencePeriod) {
        return true;
      }
    }

    return false;
  }
}
