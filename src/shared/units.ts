/** Display and input of lengths. The model is always in metres. */
export type Units = 'metric' | 'imperial';

const FOOT = 0.3048;
const INCH = 0.0254;

export function formatLength(metres: number, units: Units): string {
  if (units === 'metric') return `${metres.toFixed(2)} m`;
  const inches = Math.round(metres / INCH);
  return `${Math.floor(inches / 12)}′ ${inches % 12}″`;
}

export function formatArea(squareMetres: number, units: Units): string {
  return units === 'metric'
    ? `${squareMetres.toFixed(2)} m²`
    : `${(squareMetres / (FOOT * FOOT)).toFixed(1)} ft²`;
}

/**
 * Reads what a person types: "3.5", "350cm", "3500 mm" in metric (bare numbers are metres);
 * "12'6\"", "12 ft 6 in", "8\"" in imperial (bare numbers are feet). Null when unreadable.
 */
export function parseLength(text: string, units: Units): number | null {
  const value = text.trim().toLowerCase().replaceAll('′', "'").replaceAll('″', '"');
  const metric = /^(\d+(?:\.\d+)?|\.\d+)\s*(mm|cm|m)$/.exec(value);
  if (metric) {
    const scale = { mm: 0.001, cm: 0.01, m: 1 }[metric[2] as 'mm' | 'cm' | 'm'];
    return Number(metric[1]) * scale;
  }
  if (/^(\d+(?:\.\d+)?|\.\d+)$/.test(value)) {
    return Number(value) * (units === 'metric' ? 1 : FOOT);
  }
  const imperial = /^(?:(\d+(?:\.\d+)?)\s*(?:'|ft))?\s*(?:(\d+(?:\.\d+)?)\s*(?:"|in)?)?$/.exec(
    value,
  );
  if (imperial && (imperial[1] || /("|in)$/.test(value))) {
    return Number(imperial[1] ?? 0) * FOOT + Number(imperial[2] ?? 0) * INCH;
  }
  return null;
}
