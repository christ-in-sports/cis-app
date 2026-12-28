import { CreateMLCEngine, type MLCEngine } from '@mlc-ai/web-llm';
import { instructions, interpret, schema } from './interpret';

let engine: MLCEngine | undefined;

self.onmessage = async ({ data }: MessageEvent<{ input?: string; previous?: string }>) => {
  try {
    if (!engine) {
      engine = await CreateMLCEngine('Qwen2.5-0.5B-Instruct-q4f32_1-MLC', {
        logLevel: 'ERROR',
        initProgressCallback: ({ progress }) => self.postMessage({ progress }),
      });
      self.postMessage({ ready: true });
      return;
    }
    if (!data.input) return;
    const completion = await engine.chat.completions.create({
      messages: [
        { role: 'system', content: instructions },
        { role: 'user', content: JSON.stringify({ previous: data.previous, latest: data.input }) },
      ],
      response_format: { type: 'json_object', schema },
      temperature: 0,
      max_tokens: 120,
    });
    const raw = completion.choices[0]?.message.content ?? '';
    await engine.resetChat();
    self.postMessage({ query: interpret(raw, data.input, data.previous) });
  } catch {
    self.postMessage({ failed: true });
  }
};
