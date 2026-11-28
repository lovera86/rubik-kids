/// <reference lib="webworker" />
import { initSolver, solveFaceString } from './solver';

// El cálculo de tablas de Kociemba tarda unos segundos: se hace aquí para no bloquear la interfaz.
self.onmessage = (e: MessageEvent<{ id: number; faceString?: string; init?: boolean }>) => {
  const { id, faceString, init } = e.data;
  if (init) { initSolver(); (self as unknown as Worker).postMessage({ id, ready: true }); return; }
  const result = solveFaceString(faceString!);
  (self as unknown as Worker).postMessage({ id, result });
};
