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

    const keptLines: string[] = [];
    const removedLines: string[] = [];

    let inFencedCodeBlock = false;
    let fenceChar = '';
    let lastLineWasRemoved = false;

    for (const line of lines) {
      const trimmed = line.trim();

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
        keptLines.push(line);
        lastLineWasRemoved = false;
        continue;
      }

      if (!inFencedCodeBlock && trimmed !== '' && this.isAgentTraceLine(trimmed)) {
        removedLines.push(trimmed);
        lastLineWasRemoved = true;
        continue;
      }

      // Skip blank lines immediately following removed traces if we haven't kept any content yet,
      // or avoid stacking multiple consecutive blank lines around removed blocks.
      if (trimmed === '' && lastLineWasRemoved) {
        if (keptLines.length === 0 || keptLines[keptLines.length - 1].trim() === '') {
          continue;
        }
      }

      keptLines.push(line);
      if (trimmed !== '') {
        lastLineWasRemoved = false;
      }
    }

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
