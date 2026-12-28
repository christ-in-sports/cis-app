export function startModel(onProgress: (percent: number) => void) {
  const worker = new Worker(new URL('./model.worker.ts', import.meta.url), { type: 'module' });
  let cancel: (() => void) | undefined;

  // The UI serializes requests. Terminate the worker on close to release GPU
  // memory and discard the model's conversation state, including in-flight work.
  function request(message: { input?: string; previous?: string }, timeout: number) {
    return new Promise<string | null>((resolve, reject) => {
      const timer = setTimeout(fail, timeout);
      function finish() {
        clearTimeout(timer);
        cancel = undefined;
      }
      function fail() {
        finish();
        worker.terminate();
        reject(new Error('Local model unavailable'));
      }
      cancel = fail;
      worker.onerror = fail;
      worker.onmessageerror = fail;
      worker.onmessage = ({ data }) => {
        if (data.failed) return fail();
        if (typeof data.progress === 'number') {
          onProgress(Math.round(data.progress * 100));
          return;
        }
        finish();
        resolve(data.query ?? null);
      };
      worker.postMessage(message);
    });
  }

  return {
    ready: request({}, 300_000),
    interpret: (input: string, previous?: string) => request({ input, previous }, 45_000),
    close() {
      cancel?.();
      worker.terminate();
    },
  };
}
