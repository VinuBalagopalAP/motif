import { LLMProvider, ChatEvent } from './types';
import { CircuitBreaker } from './CircuitBreaker';
import { ClaudeProvider } from './ClaudeProvider';
import { GeminiProvider } from './GeminiProvider';

export class LLMRouter {
  private claude: LLMProvider;
  private gemini: LLMProvider;

  constructor() {
    this.claude = new ClaudeProvider();
    this.gemini = new GeminiProvider();
  }

  async generateJson(prompt: string): Promise<any> {
    if (CircuitBreaker.isClaudeRevoked()) {
      return this.gemini.generateJson(prompt);
    }

    try {
      return await this.claude.generateJson(prompt);
    } catch (err: any) {
      CircuitBreaker.reportApiFailure(err.status);
      console.warn(`Claude failed generateJson with status ${err.status}, instantly falling back to Gemini. Error:`, err.message);
      return this.gemini.generateJson(prompt);
    }
  }

  async *streamChat(
    message: string,
    history: any[],
    attachments: any[],
    systemPrompt: string,
    userId?: string,
    token?: string,
    activeJobId?: string
  ): AsyncGenerator<ChatEvent, void, unknown> {

    if (CircuitBreaker.isClaudeRevoked()) {
      yield { type: 'status', message: 'Changing models to keep your request running...' };
      yield* this.gemini.streamChat(message, history, attachments, systemPrompt, userId, token, activeJobId);
      return;
    }

    try {
      yield* this.claude.streamChat(message, history, attachments, systemPrompt, userId, token, activeJobId);
    } catch (err: any) {
      CircuitBreaker.reportApiFailure(err.status);
      console.warn(`Claude failed streamChat with status ${err.status}, instantly falling back to Gemini. Error:`, err.message);
      yield { type: 'status', message: 'Switching model...' };
      yield* this.gemini.streamChat(message, history, attachments, systemPrompt, userId, token, activeJobId);
    }
  }
}

// Export a singleton instance
export const llmRouter = new LLMRouter();
