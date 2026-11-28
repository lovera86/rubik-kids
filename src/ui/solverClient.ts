import type { SolveResult } from '../core/solver';

let worker: Worker | null = null;
let seq = 0;
const pending = new Map<number, (r: SolveResult) => void>();

function getWorker() {
  if (!worker) {
    worker = new Worker(new URL('../core/solver.worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = (e) => {
      const { id, result } = e.data;
      if (result) { pending.get(id)?.(result); pending.delete(id); }
    };
  }
  return worker;
}

/** Prepara las tablas del solver en segundo plano en cuanto se abre la app. */
export function warmUpSolver() { getWorker().postMessage({ id: ++seq, init: true }); }

export function solveInWorker(faceString: string): Promise<SolveResult> {
  return new Promise((resolve) => {
    const id = ++seq;
    pending.set(id, resolve);
    getWorker().postMessage({ id, faceString });
  });
}
