// Los avisos no llevan datos privados. Cada cliente vuelve a consultar con su sesión.
const host = globalThis as typeof globalThis & {
  microSignals?: Set<() => void>;
};
export const listeners = (host.microSignals ??= new Set<() => void>());
export function publish() {
  for (const notify of listeners) notify();
}
