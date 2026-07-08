export function apiErr(err: unknown): string {
  const e = err as { response?: { data?: { message?: string; error?: string } } };
  return e?.response?.data?.message ?? e?.response?.data?.error ?? 'Помилка запиту';
}
