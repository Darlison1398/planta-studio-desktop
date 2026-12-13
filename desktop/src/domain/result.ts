/** Resultado de uma operação que pode falhar de forma esperada (entrada inválida etc.). */
export type Result<T> = { ok: true; value: T } | { ok: false; error: string };
