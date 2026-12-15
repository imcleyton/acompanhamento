// Escala redonda e rótulos curtos para o eixo dos gráficos.

/** Limites e marcas "redondas" para o eixo: 4 ou 5 faixas com passo de 1, 2, 2,5 ou 5 vezes uma potência de 10. */
export function niceScale(min: number, max: number) {
  const span = Math.max(max - min, Math.abs(max) * 0.02, 1);
  const raw = span / 4;
  const mag = Math.pow(10, Math.floor(Math.log10(raw)));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw) ?? 10 * mag;
  const lo = Math.floor((min - span * 0.08) / step) * step;
  const hi = Math.ceil((max + span * 0.08) / step) * step;
  const ticks: number[] = [];
  for (let v = lo; v <= hi + step / 2; v += step) ticks.push(Math.round(v * 100) / 100);
  return { lo, hi, ticks, step };
}

export const compact = (reais: number, step: number) => {
  if (Math.abs(reais) >= 1_000_000) return `${(reais / 1_000_000).toFixed(step < 100_000 ? 2 : 1).replace(".", ",")} mi`;
  if (Math.abs(reais) >= 1000) return `${Math.round(reais / 1000)} mil`;
  return String(Math.round(reais));
};
