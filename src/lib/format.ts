export function usd(n: number, opts: { signed?: boolean } = {}): string {
  const sign = opts.signed && n > 0 ? "+" : n < 0 ? "−" : "";
  const a = Math.abs(n);
  let body: string;
  if (a >= 1e9) body = `$${(a / 1e9).toFixed(2)}B`;
  else if (a >= 1e6) body = `$${(a / 1e6).toFixed(2)}M`;
  else if (a >= 1e4) body = `$${(a / 1e3).toFixed(1)}K`;
  else if (a >= 1) body = `$${a.toLocaleString("en-US", { maximumFractionDigits: 2, minimumFractionDigits: 2 })}`;
  else if (a === 0) body = "$0";
  else body = `$${a.toPrecision(2)}`;
  return sign + body;
}

export function pct(fraction: number, digits = 1): string {
  return `${(fraction * 100).toFixed(digits)}%`;
}

export function amount(n: number): string {
  if (n >= 1e9) return `${(n / 1e9).toFixed(2)}B`;
  if (n >= 1e6) return `${(n / 1e6).toFixed(2)}M`;
  if (n >= 1e3) return `${(n / 1e3).toFixed(1)}K`;
  return n.toLocaleString("en-US", { maximumSignificantDigits: 4 });
}

export const short = (a: string) => `${a.slice(0, 4)}…${a.slice(-4)}`;
