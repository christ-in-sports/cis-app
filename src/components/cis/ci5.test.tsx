import { fireEvent, render, screen } from '@testing-library/react';

import { askCi5 } from '@/app/(app)/ci5-action';
import { startModel } from '@/lib/ci5/local-model';
import { Ci5 } from './ci5';

jest.mock('@/app/(app)/ci5-action', () => ({ askCi5: jest.fn() }));
jest.mock('@/lib/ci5/local-model', () => ({ startModel: jest.fn() }));

beforeEach(() => {
  jest.clearAllMocks();
  HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  HTMLDialogElement.prototype.close = function () {
    this.open = false;
    this.dispatchEvent(new Event('close'));
  };
  jest.mocked(askCi5).mockResolvedValue({ text: 'Answer from CIS' });
  render(<Ci5 />);
  fireEvent.click(screen.getByLabelText('Open C.I.5'));
});

function ask(question: string) {
  fireEvent.change(screen.getByLabelText('Your question'), { target: { value: question } });
  fireEvent.click(screen.getByText('Ask'));
}

it('keeps basic questions available without WebGPU', async () => {
  fireEvent.click(screen.getByText('Enable on-device AI'));
  expect(screen.getByText(/needs WebGPU/)).toBeInTheDocument();
  expect(startModel).not.toHaveBeenCalled();
  ask('Who won on February 7?');
  expect(await screen.findByText('Answer from CIS')).toBeInTheDocument();
});

it('uses the previous query for local interpretation and discards the session on close', async () => {
  const interpret = jest.fn().mockResolvedValue('How are Eagles doing in basketball?');
  const close = jest.fn();
  jest.mocked(startModel).mockReturnValue({ ready: Promise.resolve(null), interpret, close });
  const worker = global.Worker;
  Object.defineProperty(navigator, 'gpu', { configurable: true, value: {} });
  global.Worker = jest.fn();
  try {
    fireEvent.click(screen.getByText('Enable on-device AI'));
    await screen.findByText(/AI is ready/);
    ask('When do Eagles play next?');
    await screen.findByText('Answer from CIS');
    ask('What about basketball?');
    await screen.findByText('What about basketball?');
    expect(interpret).toHaveBeenCalledWith('What about basketball?', 'When do Eagles play next?');
    expect(askCi5).toHaveBeenLastCalledWith('How are Eagles doing in basketball?');
    fireEvent.click(screen.getByText('Close'));
    expect(close).toHaveBeenCalled();
    expect(screen.queryByText('What about basketball?')).toBeNull();
  } finally {
    Reflect.deleteProperty(navigator, 'gpu');
    global.Worker = worker;
  }
});
