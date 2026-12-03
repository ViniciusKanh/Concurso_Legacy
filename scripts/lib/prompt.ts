/** Leitura de linhas no terminal com digitação oculta opcional (uma única interface, robusta a entrada colada). */
import readline from 'node:readline';

const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout,
  terminal: process.stdin.isTTY,
});
let muted = false;
// Enquanto a senha é digitada, nada é ecoado na tela.
(rl as unknown as { _writeToOutput: (s: string) => void })._writeToOutput = (s: string) => {
  if (!muted) process.stdout.write(s);
};
const queue: string[] = [];
let waiter: ((line: string | null) => void) | null = null;
let closed = false;
rl.on('line', (line) => {
  if (waiter) {
    const w = waiter;
    waiter = null;
    w(line);
  } else queue.push(line);
});
rl.on('close', () => {
  closed = true;
  if (waiter) waiter(null);
});

export function ask(question: string, hidden = false): Promise<string> {
  process.stdout.write(question);
  muted = hidden;
  return new Promise((resolve) => {
    const done = (line: string | null) => {
      if (muted) process.stdout.write('\n');
      muted = false;
      if (line === null) {
        console.error('Entrada encerrada. Nada foi alterado.');
        process.exit(1);
      }
      resolve(line);
    };
    if (queue.length) done(queue.shift()!);
    else if (closed) done(null);
    else waiter = done;
  });
}

export function askHidden(question: string): Promise<string> {
  return ask(question, true);
}

export function closePrompt(): void {
  rl.close();
}
