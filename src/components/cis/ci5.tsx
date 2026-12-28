'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import Link from 'next/link';

import { askCi5 } from '@/app/(app)/ci5-action';
import { startModel } from '@/lib/ci5/local-model';
import { parseQuestion, type Answer } from '@/lib/ci5/questions';

import styles from './ci5.module.css';

export function Ci5() {
  const dialog = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        className={styles.launcher}
        aria-label="Open C.I.5"
        aria-haspopup="dialog"
        onClick={() => {
          dialog.current?.showModal();
          setOpen(true);
        }}
      >
        C.I.5
      </button>
      <dialog
        ref={dialog}
        className={`${styles.panel} cis-focus-scope`}
        aria-labelledby="ci5-title"
        onClose={() => setOpen(false)}
      >
        <header className={styles.header}>
          <h2 id="ci5-title">C.I.5</h2>
          <button type="button" onClick={() => dialog.current?.close()}>Close</button>
        </header>
        {open && <Ci5Question close={() => dialog.current?.close()} />}
      </dialog>
    </>
  );
}

function Ci5Question({ close }: { close: () => void }) {
  const [question, setQuestion] = useState('');
  const [history, setHistory] = useState<Array<{ question: string; answer: Answer }>>([]);
  const [pending, setPending] = useState(false);
  const [mode, setMode] = useState<'basic' | 'loading' | 'ready' | 'failed' | 'unsupported'>('basic');
  const [progress, setProgress] = useState(0);
  const model = useRef<ReturnType<typeof startModel> | null>(null);
  const previous = useRef<string | undefined>(undefined);
  const messages = useRef<HTMLDivElement>(null);

  useEffect(() => () => {
    model.current?.close();
    model.current = null;
  }, []);

  useEffect(() => {
    const box = messages.current;
    if (box) box.scrollTop = box.scrollHeight;
  }, [history, pending]);

  async function enable() {
    if (!navigator.gpu || typeof Worker === 'undefined') {
      setMode('unsupported');
      return;
    }
    setProgress(0);
    setMode('loading');
    try {
      const session = startModel(setProgress);
      model.current = session;
      await session.ready;
      if (session === model.current) setMode('ready');
    } catch {
      setMode('failed');
    }
  }

  function addAnswer(question: string, answer: Answer) {
    setHistory((entries) => [...entries.slice(-5), { question, answer }]);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const submitted = question.trim();
    if (!submitted || pending) return;
    setPending(true);
    try {
      let query = submitted;
      const session = model.current;
      if (mode === 'ready' && session && !parseQuestion(submitted)) {
        try {
          const interpreted = await session.interpret(submitted, previous.current);
          if (!interpreted) {
            addAnswer(submitted, { text: 'I can help with CIS sports, attendance, team assignments and registration. Try including a full name, team or game date.' });
            setQuestion('');
            return;
          }
          query = interpreted;
        } catch {
          if (session !== model.current) return;
          setMode('failed');
        }
      }
      const answer = await askCi5(query);
      previous.current = parseQuestion(query) ? query : undefined;
      addAnswer(submitted, answer);
      setQuestion('');
    } catch {
      addAnswer(submitted, { text: 'C.I.5 couldn’t load an answer. Try again.' });
    } finally {
      setPending(false);
    }
  }

  return (
    <>
      <div className={styles.model} aria-live="polite">
        {mode === 'ready' && 'On-device AI is ready. You can ask follow-up questions.'}
        {mode === 'loading' && `Loading on-device AI · ${progress}%`}
        {mode === 'unsupported' && 'This browser needs WebGPU for AI. Basic questions still work.'}
        {(mode === 'basic' || mode === 'failed') && (
          <>
            {mode === 'failed' && <p>AI couldn’t run here. Basic questions still work.</p>}
            <button type="button" onClick={enable} disabled={pending}>
              {mode === 'failed' ? 'Retry on-device AI' : 'Enable on-device AI'}
            </button>
            <p>For natural language and follow-ups. First download is about 300 MB. Wi-Fi recommended.</p>
          </>
        )}
      </div>
      <div ref={messages} className={styles.messages} role="log" aria-label="C.I.5 conversation">
        {!history.length && !pending && (
          <p>Ask about CIS. Try “Who won on February 7?” or “What team is my kid on?”</p>
        )}
        {history.map(({ question, answer }, index) => (
          <div key={index}>
            <p className={styles.question}>{question}</p>
            <p className={styles.answer}>{answer.text}</p>
            {answer.link && <Link href={answer.link.href} onClick={close}>{answer.link.label}</Link>}
          </div>
        ))}
        {pending && <p>Checking CIS…</p>}
      </div>
      <form className={styles.form} onSubmit={submit}>
        <label htmlFor="ci5-question">Your question</label>
        <div className={styles.inputRow}>
          <input
            id="ci5-question"
            value={question}
            onChange={(event) => setQuestion(event.target.value)}
            maxLength={200}
            autoComplete="off"
            disabled={pending}
            required
          />
          <button type="submit" disabled={pending || !question.trim()}>Ask</button>
        </div>
      </form>
    </>
  );
}
