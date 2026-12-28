'use client';

import { useRef, useState, type FormEvent } from 'react';
import Link from 'next/link';

import { askCi5 } from '@/app/(app)/ci5-action';
import type { Answer } from '@/lib/ci5/questions';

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
  const [exchange, setExchange] = useState<{ question: string; answer: Answer }>();
  const [pending, setPending] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const submitted = question.trim();
    if (!submitted || pending) return;
    setPending(true);
    setExchange(undefined);
    try {
      setExchange({ question: submitted, answer: await askCi5(submitted) });
      setQuestion('');
    } catch {
      setExchange({ question: submitted, answer: { text: 'C.I.5 couldn’t load an answer. Try again.' } });
    } finally {
      setPending(false);
    }
  }

  return (
    <>
      <div className={styles.messages} aria-live="polite">
        {exchange ? (
          <>
            <p className={styles.question}>{exchange.question}</p>
            <p className={styles.answer}>{exchange.answer.text}</p>
            {exchange.answer.link && (
              <Link href={exchange.answer.link.href} onClick={close}>
                {exchange.answer.link.label}
              </Link>
            )}
          </>
        ) : pending ? (
          <p>Checking CIS…</p>
        ) : (
          <p>Ask about CIS. Try “Who won on February 7?” or “What team is my kid on?”</p>
        )}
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
