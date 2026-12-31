import { describe, expect, it } from "vitest";
import { sanitizarSvg } from "./svg";

const lotes = (s: string) => [...s.matchAll(/\bid="([A-Z]+-\d+)"/g)].map((m) => m[1]);

describe("sanitizarSvg", () => {
  const sucio =
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" onload="alert(1)">' +
    '<script>alert(1)</script>' +
    '<foreignObject><div xmlns="http://www.w3.org/1999/xhtml"><img src=x onerror="alert(2)"></div></foreignObject>' +
    '<iframe src="https://evil.test"></iframe><object data="x"></object><embed src="x"/>' +
    '<style>@import url(https://evil.test/x.css); .a{fill:red}</style>' +
    '<a href="javascript:alert(3)"><rect id="A-01" x="1" y="1" width="5" height="5" onclick="alert(4)"/></a>' +
    '<use href="https://evil.test/x.svg#a"/><use xlink:href="javascript:alert(5)"/>' +
    '<path id="G-07" d="M0 0 L10 10" fill="red" onmouseover="alert(6)" style="fill:url(https://evil.test/a)"/>' +
    "</svg>";

  it("neutraliza scripts, handlers, foreignObject, javascript: y URLs externas", () => {
    const limpio = sanitizarSvg(sucio);
    for (const malo of [/<script/i, /foreignObject/i, /\son\w+\s*=/i, /javascript:/i, /<iframe/i, /<object/i, /<embed/i, /evil\.test/i,  /<img/i, /@import/i]) {
      expect(limpio, String(malo)).not.toMatch(malo);
    }
  });

  it("conserva los ids de lote y la geometría", () => {
    const limpio = sanitizarSvg(sucio);
    expect(lotes(limpio).sort()).toEqual(["A-01", "G-07"]);
    expect(limpio).toContain('d="M0 0 L10 10"');
    expect(limpio).toContain('viewBox="0 0 100 100"');
    expect(limpio).toContain('fill="red"');
  });

  it("conserva un plano legítimo (grupos, texto, estilos internos, degradados por fragmento)", () => {
    const ok =
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><defs><linearGradient id="g1"><stop offset="0" stop-color="#fff"/></linearGradient></defs>' +
      '<g id="M-1" class="l" transform="translate(1 1)"><rect id="M-01" style="fill:#abc;stroke-width:2" width="3" height="3" fill="url(#g1)"/><text x="1" y="1" font-size="3">1</text></g></svg>';
    const limpio = sanitizarSvg(ok);
    expect(lotes(limpio).sort()).toEqual(["M-01", "M-1"]);
    expect(limpio).toContain("url(#g1)");
        expect(limpio).toContain("<text");
  });

  it("elimina <style> por completo (image-set, remoto, restyling global)", () => {
    const l = sanitizarSvg('<svg><style>@import url(https://e/x.css); body{display:none} .a{background:-webkit-image-set("https://e/a" 1x)}</style><rect id="A-01" class="a"/></svg>');
    expect(l).not.toMatch(/style|image-set|display:none|https:/i);
    expect(l).toContain('id="A-01"');
    expect(l).toContain('class="a"');
  });

  it("en el atributo style solo deja propiedades y valores permitidos", () => {
    const l = sanitizarSvg('<svg><rect id="A-01" style="background:image-set(\x27https://e/a\x27 1x);fill:url(https://e/a);display:none;fill:#abc;stroke-width:2;stroke:rgb(1, 2, 3);opacity:url(x)"/></svg>');
    expect(l).not.toMatch(/image-set|https|display|background|url/i);
    expect(l).toContain("fill:#abc");
    expect(l).toContain("stroke-width:2");
    expect(l).toContain("stroke:rgb(1, 2, 3)");
  });

  it("permite href interno a un fragmento y bloquea el resto", () => {
    expect(sanitizarSvg('<svg><use href="#a"/></svg>')).toContain('href="#a"');
    expect(sanitizarSvg('<svg><use href="//evil.test/a.svg"/></svg>')).not.toContain("evil.test");
  });

  it("rechaza entradas que no son SVG", () => {
    expect(() => sanitizarSvg("<html><body>hola</body></html>")).toThrow(/SVG/);
    expect(() => sanitizarSvg("")).toThrow(/SVG/);
  });
});
