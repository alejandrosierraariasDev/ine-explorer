export const DEFAULT_TTL_MS = 3_600_000;

export interface Loaded<T> {
  value: T;
  cacheable: boolean;
}

export interface Cache<T> {
  get: (load: () => Promise<Loaded<T>>) => Promise<T>;
  /** Da por caducado lo guardado: la siguiente visita vuelve a cargar, sin unirse a una carga empezada antes. */
  invalidate: () => void;
}

/** Caché de un único valor con vigencia `ttlMs`; las visitas simultáneas comparten una sola carga. */
export function createCache<T>(ttlMs: number = DEFAULT_TTL_MS, clock: () => number = Date.now): Cache<T> {
  let entry: { value: T; at: number } | undefined;
  let pending: Promise<T> | undefined;
  let generation: object = {};

  const refresh = async (load: () => Promise<Loaded<T>>): Promise<T> => {
    const mine = generation;
    try {
      const { value, cacheable } = await load();
      if (mine === generation) entry = cacheable ? { value, at: clock() } : undefined;
      return value;
    } finally {
      if (mine === generation) pending = undefined;
    }
  };

  return {
    get(load) {
      if (entry !== undefined && clock() - entry.at < ttlMs) return Promise.resolve(entry.value);
      pending ??= refresh(load);
      return pending;
    },
    invalidate() {
      generation = {};
      entry = undefined;
      pending = undefined;
    },
  };
}
