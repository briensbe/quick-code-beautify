import { Component, computed, inject, signal } from '@angular/core';
import {
  MarkdownCleanerService,
  MarkdownCleanResult,
} from '../../services/markdown-cleaner.service';

@Component({
  selector: 'app-markdown-cleaner',
  imports: [],
  templateUrl: './markdown-cleaner.component.html',
  styleUrl: './markdown-cleaner.component.css',
})
export class MarkdownCleanerComponent {
  private readonly markdownCleanerService = inject(MarkdownCleanerService);

  public readonly inputMarkdown = signal<string>('');
  public readonly copied = signal<boolean>(false);
  public readonly showRemovedTraces = signal<boolean>(false);

  public readonly cleanResult = computed<MarkdownCleanResult>(() =>
    this.markdownCleanerService.clean(this.inputMarkdown())
  );

  public readonly outputMarkdown = computed<string>(() => this.cleanResult().cleaned);
  public readonly removedCount = computed<number>(() => this.cleanResult().removedCount);
  public readonly removedLines = computed<string[]>(() => this.cleanResult().removedLines);

  private readonly exampleMarkdown = `Analyzed SKILL.md:L1-355
Ran list OpenSpec changes
Ran list OpenSpec specs
Ran search for Site de la ressource in src
Ran search for siteRessource usages in src
Analyzed config.yaml:L1-30
Analyzed triskell-xlsm.parser.ts:L1-446
Analyzed source-merge.ts:L1-109
Analyzed timesheet.store.ts:L1-254
Ran show triskell-file-import spec
Ran show multi-year-sources spec
Ran find xlsm files in workspace · Exited with code 1
Analyzed synthese-ressource.aggregator.ts:L1-120
Analyzed analytics-dashboard.aggregator.ts:L1-80
Analyzed activity-explorer.aggregator.ts:L1-60

J'ai inspecté le parser Excel, la logique de fusion (mergeSources) et les usages de siteRessource dans l'application. Bonne nouvelle : comme le parser vérifie toutes les colonnes manquantes d'un coup, le fait que l'erreur ne cite que Site de la ressource confirme que les 23 autres colonnes sont bien présentes dans $$trk_Temps Passés V2023_2.`;

  public onMarkdownInput(event: Event): void {
    const value = (event.target as HTMLTextAreaElement).value;
    this.inputMarkdown.set(value);
  }

  public loadExample(): void {
    this.inputMarkdown.set(this.exampleMarkdown);
  }

  public clearAll(): void {
    this.inputMarkdown.set('');
    this.showRemovedTraces.set(false);
  }

  public toggleRemovedTraces(): void {
    this.showRemovedTraces.update((current) => !current);
  }

  public copyResult(): void {
    const textToCopy = this.outputMarkdown();
    if (!textToCopy) return;

    navigator.clipboard.writeText(textToCopy).then(() => {
      this.copied.set(true);
      setTimeout(() => {
        this.copied.set(false);
      }, 2000);
    });
  }
}
