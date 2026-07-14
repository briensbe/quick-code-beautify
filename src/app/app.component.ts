import { Component, signal, inject, computed } from '@angular/core';
import { BeautifierService } from './beautifier.service';

@Component({
  selector: 'app-root',
  imports: [],
  templateUrl: './app.component.html',
  styleUrl: './app.component.css',
})
export class App {
  private readonly beautifierService = inject(BeautifierService);

  public readonly inputCode = signal<string>('');
  public readonly outputCode = signal<string>('');
  public readonly detectedType = signal<'json' | 'xml' | 'html' | 'unknown'>('unknown');
  public readonly error = signal<string | null>(null);
  public readonly copied = signal<boolean>(false);

  // Compute highlighted output reactively whenever outputCode or detectedType changes
  public readonly highlightedOutput = computed<string>(() => {
    const code = this.outputCode();
    const type = this.detectedType();
    return this.beautifierService.highlight(code, type);
  });

  // Short single-line examples requested by the user
  public readonly examples = {
    json: '{"name":"John","age":30,"city":"New York","skills":["Angular","TypeScript"]}',
    xml: '<?xml version="1.0" encoding="UTF-8"?><user id="1"><name>John Doe</name><role>Admin</role></user>',
    html: '<div class="card"><h1 class="title">Hello World</h1><p class="desc">Angular Beautifier</p></div>',
  };

  /**
   * Called when value changes in the textarea or is pasted.
   */
  public onCodeInput(event: Event): void {
    const value = (event.target as HTMLTextAreaElement).value;
    this.processCode(value);
  }

  /**
   * Processes the input code (detects format, beautifies, and sets output).
   */
  private processCode(value: string): void {
    this.inputCode.set(value);
    
    if (!value.trim()) {
      this.outputCode.set('');
      this.detectedType.set('unknown');
      this.error.set(null);
      return;
    }

    const result = this.beautifierService.beautify(value);
    this.outputCode.set(result.formatted);
    this.detectedType.set(result.type);
    this.error.set(result.error);
  }

  /**
   * Copies the output code to clipboard.
   */
  public copyResult(): void {
    const textToCopy = this.outputCode();
    if (!textToCopy) return;

    navigator.clipboard.writeText(textToCopy).then(() => {
      this.copied.set(true);
      setTimeout(() => {
        this.copied.set(false);
      }, 2000);
    });
  }

  /**
   * Loads a pre-defined single-line example into the beautifier.
   */
  public loadExample(type: 'json' | 'xml' | 'html'): void {
    const exampleValue = this.examples[type];
    this.processCode(exampleValue);
  }

  /**
   * Clears the input and output panels.
   */
  public clearAll(): void {
    this.processCode('');
  }
}
