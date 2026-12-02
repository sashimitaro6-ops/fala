// 日付は端末の現地時間の YYYY-MM-DD 文字列で扱う
export function toDateStr(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export function today(): string {
  return toDateStr(new Date());
}

function parse(s: string): Date {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function addDays(s: string, n: number): string {
  const d = parse(s);
  d.setDate(d.getDate() + n);
  return toDateStr(d);
}

/** b - a の日数 */
export function diffDays(a: string, b: string): number {
  return Math.round((parse(b).getTime() - parse(a).getTime()) / 86_400_000);
}

/** 1970-01-01 からの日数（日替わりのローテーション用） */
export function dayNumber(s: string): number {
  return diffDays('1970-01-01', s);
}
