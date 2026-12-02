// ══════════════════════════════════════════════════════════════════════════
// Color seguro de marca (`marcaSegura` v2) · Veli · Dirección «Aire»
//
// Implementación pura en OKLCH sin dependencias externas (DESIGN.md §2.5):
// - Garantiza contraste legible ('#FFFFFF' o '#191919') sobre cualquier color
//   elegido por el estudio (>= 7:1 preferido, >= 4.5:1 AA garantizado).
// - Oscurece en OKLCH los colores en zona muerta hasta alcanzar >= 4.5:1 con blanco.
// - Calcula `trazo` (>= 3:1 contra blanco) e indica `bordeVisible` cuando el
//   relleno claro mide < 3:1 contra el lienzo.
// ══════════════════════════════════════════════════════════════════════════

const TINTA = '#191919';
const BLANCO = '#FFFFFF';
const HEX_6_REGEX = /^#[0-9A-Fa-f]{6}$/;

const lin = (c: number) => {
  const n = c / 255;
  return n <= 0.04045 ? n / 12.92 : ((n + 0.055) / 1.055) ** 2.4;
};

const delin = (c: number) => {
  const v = c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055;
  return Math.round(v * 255);
};

const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));

const luminancia = (hex: string) => {
  const [r, g, b] = rgb(hex).map(lin);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

export const contraste = (a: string, b: string) => {
  const [x, y] = [luminancia(a), luminancia(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
};

function aOklch(hex: string) {
  const [r, g, b] = rgb(hex).map(lin);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return { L, C: Math.hypot(A, B), H: Math.atan2(B, A) };
}

// OKLCH → HEX. Si el color cae fuera de sRGB, baja el croma hasta que entre.
function deOklch(L: number, C: number, H: number): string {
  for (let k = 1; k > 0; k -= 0.02) {
    const a = C * k * Math.cos(H);
    const b = C * k * Math.sin(H);
    const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
    const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
    const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
    const o = [
      4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
      -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
      -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
    ];
    if (o.every((c) => c >= -0.001 && c <= 1.001)) {
      return (
        '#' +
        o
          .map((c) => delin(Math.min(1, Math.max(0, c))).toString(16).padStart(2, '0'))
          .join('')
          .toUpperCase()
      );
    }
  }
  return L > 0.5 ? BLANCO : TINTA;
}

function oscurecerHasta(hex: string, cumple: (h: string) => boolean, paso: number): string {
  const { L, C, H } = aOklch(hex);
  let l = L;
  let h = hex;
  while (!cumple(h) && l > 0) {
    l -= paso;
    h = deOklch(l, C, H);
  }
  return h;
}

export type MarcaSegura = {
  relleno: string; // fondo del CTA, del botón de búsqueda y del chip activo
  texto: '#FFFFFF' | '#191919'; // '#FFFFFF' o '#191919'
  trazo: string; // >= 3:1 contra blanco: subrayado activo, borde de relleno claro, ícono activo
  bordeVisible: boolean; // el relleno mide < 3:1 contra el lienzo: lleva borde de 1 px en `trazo`
  sirveComoTexto: boolean; // el relleno da >= 4,5:1 contra blanco
};

export function marcaSegura(hex: string): MarcaSegura {
  const limpio = typeof hex === 'string' ? hex.trim().toUpperCase() : '';
  let relleno = HEX_6_REGEX.test(limpio) ? limpio : TINTA;
  const cb = contraste(BLANCO, relleno);
  const ct = contraste(TINTA, relleno);
  let texto: '#FFFFFF' | '#191919';
  if (cb >= 7) texto = BLANCO;
  else if (ct >= 7) texto = TINTA;
  else if (Math.max(cb, ct) >= 4.5) texto = cb >= ct ? BLANCO : TINTA;
  else {
    relleno = oscurecerHasta(relleno, (h) => contraste(BLANCO, h) >= 4.5, 0.01);
    texto = BLANCO;
  }
  const forma = contraste(relleno, BLANCO);
  const trazo =
    forma >= 3 ? relleno : oscurecerHasta(relleno, (h) => contraste(h, BLANCO) >= 3, 0.005);
  return {
    relleno,
    texto,
    trazo,
    bordeVisible: forma < 3,
    sirveComoTexto: forma >= 4.5,
  };
}
