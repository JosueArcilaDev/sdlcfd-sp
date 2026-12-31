import sanitizeHtml from "sanitize-html";
import { ErrorNegocio } from "./errores";

/**
 * Sanea un SVG subido por el usuario antes de guardarlo (el plano se pinta con innerHTML en el navegador).
 * Lista blanca estricta de etiquetas y atributos: se descartan scripts, foreignObject, iframes, manejadores on*,
 * animaciones, imágenes, enlaces, elementos <style> (el SVG va inline: su CSS sería global) y cualquier URL que no sea un fragmento interno (#id). Los `id` de los lotes se conservan.
 */
const TAGS = [
  "svg", "g", "defs", "symbol", "use", "path", "rect", "circle", "ellipse", "line", "polyline", "polygon",
  "text", "tspan", "title", "desc", "linearGradient", "radialGradient", "stop", "clipPath", "mask", "pattern", "marker",
];

const ATRIBUTOS = [
  "id", "class", "style", "xmlns", "xmlns:xlink", "version", "viewBox", "preserveAspectRatio", "width", "height", "x", "y", "x1", "y1", "x2", "y2",
  "cx", "cy", "r", "rx", "ry", "d", "points", "transform", "fill", "fill-opacity", "fill-rule", "clip-rule", "stroke", "stroke-width",
  "stroke-opacity", "stroke-linecap", "stroke-linejoin", "stroke-dasharray", "stroke-dashoffset", "stroke-miterlimit", "opacity",
  "font-family", "font-size", "font-weight", "font-style", "text-anchor", "dominant-baseline", "letter-spacing", "dx", "dy", "rotate", "textLength",
  "offset", "stop-color", "stop-opacity", "gradientUnits", "gradientTransform", "spreadMethod", "fx", "fy", "patternUnits", "patternTransform",
  "clip-path", "mask", "markerWidth", "markerHeight", "refX", "refY", "orient", "markerUnits", "display", "visibility", "pointer-events",
  "vector-effect", "href", "xlink:href",
];

const N = String.raw`-?[\d.]+%?(?:deg)?`;
/** Valor simple (`[#\w.,%\s-]`) o rgb()/rgba()/hsl()/hsla() con argumentos numéricos o porcentajes. Nada de url(), image-set(), etc. */
const VALOR = new RegExp(String.raw`^(?:[#\w.,%\s-]+|(?:rgba?|hsla?)\(\s*${N}\s*(?:,\s*${N}\s*){2,3}\))$`, "i");
/** Solo estas propiedades sobreviven en el atributo `style`. */
const ESTILOS = Object.fromEntries(
  ["fill", "stroke", "stroke-width", "stroke-dasharray", "opacity", "fill-opacity", "stroke-opacity"].map((k) => [k, [VALOR]]),
);

const PELIGROSO = /javascript:|vbscript:|data:|expression\s*\(|-moz-binding|behavior\s*:/i;
const URL_EXTERNA = /url\s*\(\s*(?!['"]?#)/i;

/** Filtra el valor de cada atributo: sin esquemas peligrosos, sin url() externas y href solo a fragmentos internos. */
function limpiarAtributos(tagName: string, attribs: Record<string, string>) {
  const limpios: Record<string, string> = {};
  for (const [nombre, valor] of Object.entries(attribs)) {
    // `style` lo filtra declaración por declaración allowedStyles (abajo); el resto de atributos se descarta completo.
    if (nombre !== "style" && (PELIGROSO.test(valor) || URL_EXTERNA.test(valor))) continue;
    if ((nombre === "href" || nombre === "xlink:href") && !/^#[\w.-]+$/.test(valor.trim())) continue;
    limpios[nombre] = valor;
  }
  return { tagName, attribs: limpios };
}

export function sanitizarSvg(svg: string): string {
  const limpio = sanitizeHtml(svg, {
    allowedTags: TAGS,
    allowedAttributes: { "*": ATRIBUTOS },
    allowedStyles: { "*": ESTILOS },
    allowedSchemes: [],
    allowProtocolRelative: false,
    nonTextTags: ["script", "style", "textarea", "option", "foreignObject", "iframe", "object", "embed", "noscript"],
    selfClosing: ["path", "rect", "circle", "ellipse", "line", "polyline", "polygon", "stop", "use"],
    transformTags: { "*": limpiarAtributos },
    parser: { lowerCaseTags: false, lowerCaseAttributeNames: false, recognizeSelfClosing: true },
  }).trim();
  if (!/^<svg[\s>]/.test(limpio)) throw new ErrorNegocio("El archivo no es un SVG válido");
  return limpio;
}
