import type { Flight } from './types.ts';

/** 路線ごとの既定色(旧アプリと同じ)。新潟発着の便は相手の空港で決める。 */
const ROUTE_COLORS: Record<string, string> = { OKD: '#5373af', NGO: '#e4c13b', UKB: '#739b35' };
const CHARTER_COLOR = '#8058a5';

/** 便のバーの色。手動で選んだ色、保存された色、路線の既定色の順に決める。 */
export function flightColor(flight: Flight): string {
  if (flight.color) return flight.color;
  if (flight.kind === 'charter') return CHARTER_COLOR;
  return ROUTE_COLORS[flight.from === 'KIJ' ? flight.to : flight.from] ?? '#5373af';
}

/** 背景色に対して読みやすい文字色(旧アプリと同じ規則)。 */
export function textColorOn(background: string): string {
  if (background.toLowerCase() === '#b3558b') return '#ffffff';
  const [r, g, b] = (background.slice(1).match(/../g) ?? ['00', '00', '00']).map((x) => {
    const v = parseInt(x, 16) / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return r * 0.2126 + g * 0.7152 + b * 0.0722 > 0.179 ? '#142033' : '#ffffff';
}
