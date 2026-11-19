import sanitizeHtml from "sanitize-html";
import { ErrorNegocio } from "./errores";

/**
 * Sanea un SVG subido por el usuario antes de guardarlo (el plano se pinta con innerHTML en el navegador).
 * Lista blanca estricta de etiquetas y atributos: se descartan scripts, foreignObject, iframes, manejadores on*,
 * animaciones, imágenes, enlaces y cualquier URL que no sea un fragmento interno (#id). Los `id` de los lotes se conservan.
 */
const TAGS = [
  "svg", "g", "defs", "symbol", "use", "path", "rect", "circle", "ellipse", "line", "polyline", "polygon",
  "text", "tspan", "title", "desc", "style", "linearGradient", "radialGradient", "stop", "clipPath", "mask", "pattern", "marker",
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

const COLOR = /^(#[0-9a-f]{3,8}|[a-z]+|rgba?\([\d\s.,%/]+\)|url\(#[\w.-]+\))$/i;
const NUM = /^-?[\d.]+(px|pt|em|%)?$/;
const ESTILOS = {
  fill: [COLOR], stroke: [COLOR], "stroke-width": [NUM], opacity: [NUM], "fill-opacity": [NUM], "stroke-opacity": [NUM],
  "font-size": [NUM], "font-weight": [/^[\w]+$/], "stroke-linecap": [/^\w+$/], "stroke-linejoin": [/^\w+$/], "stroke-dasharray": [/^[\d\s.,]+$/],
  display: [/^\w+$/], visibility: [/^\w+$/], "pointer-events": [/^[\w-]+$/],
};

const PELIGROSO = /javascript:|vbscript:|data:|expression\s*\(|-moz-binding|behavior\s*:/i;
const URL_EXTERNA = /url\s*\(\s*(?!['"]?#)/i;

/** Filtra el valor de cada atributo: sin esquemas peligrosos, sin url() externas y href solo a fragmentos internos. */
function limpiarAtributos(tagName: string, attribs: Record<string, string>) {
  const limpios: Record<string, string> = {};
  for (const [nombre, valor] of Object.entries(attribs)) {
    if (PELIGROSO.test(valor) || URL_EXTERNA.test(valor)) continue;
    if ((nombre === "href" || nombre === "xlink:href") && !/^#[\w.-]+$/.test(valor.trim())) continue;
    limpios[nombre] = valor;
  }
  return { tagName, attribs: limpios };
}

/** Contenido de <style>: se descarta completo si importa recursos, usa url() externas o intenta ejecutar algo. */
function filtrarEstilo(texto: string): string {
  return /@import|expression\s*\(|javascript:|-moz-binding|behavior\s*:|[<\\]/i.test(texto) || URL_EXTERNA.test(texto) ? "" : texto;
}

export function sanitizarSvg(svg: string): string {
  const limpio = sanitizeHtml(svg, {
    allowedTags: TAGS,
    allowedAttributes: { "*": ATRIBUTOS },
    allowedStyles: { "*": ESTILOS },
    allowedSchemes: [],
    allowProtocolRelative: false,
    nonTextTags: ["script", "textarea", "option", "foreignObject", "iframe", "object", "embed", "noscript"],
    selfClosing: ["path", "rect", "circle", "ellipse", "line", "polyline", "polygon", "stop", "use"],
    allowVulnerableTags: true, // <style> se permite, pero su contenido se filtra abajo
    transformTags: { "*": limpiarAtributos },
    parser: { lowerCaseTags: false, lowerCaseAttributeNames: false, recognizeSelfClosing: true },
  })
    .trim()
    .replace(/(<style\b[^>]*>)([\s\S]*?)(<\/style>)/g, (_, abre: string, css: string, cierra: string) => abre + filtrarEstilo(css) + cierra);
  if (!/^<svg[\s>]/.test(limpio)) throw new ErrorNegocio("El archivo no es un SVG válido");
  return limpio;
}
