/** Робота з періодами у форматі "YYYY-MM" (лексичне порівняння = хронологічне). */

export function currentMonth(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export function isValidPeriod(month: string): boolean {
  return /^\d{4}-\d{2}$/.test(month);
}

export function prevMonth(month: string): string {
  let year = Number(month.slice(0, 4));
  let m = Number(month.slice(5, 7)) - 1;
  if (m === 0) {
    m = 12;
    year--;
  }
  return `${year}-${String(m).padStart(2, '0')}`;
}

export function nextMonth(month: string): string {
  let year = Number(month.slice(0, 4));
  let m = Number(month.slice(5, 7)) + 1;
  if (m === 13) {
    m = 1;
    year++;
  }
  return `${year}-${String(m).padStart(2, '0')}`;
}

/** true, якщо month у [validFrom, validTo]; validTo === null = відкритий період. */
export function isActiveAt(validFrom: string, validTo: string | null, month: string): boolean {
  return validFrom <= month && (validTo === null || validTo >= month);
}
