/** Errores de negocio. Sin dependencias: los importan también módulos que llegan al cliente (permisos). */
export class ErrorNegocio extends Error {
  constructor(mensaje: string) {
    super(mensaje);
    this.name = "ErrorNegocio";
  }
}
export class SinPermiso extends ErrorNegocio {
  constructor(mensaje: string) {
    super(mensaje);
    this.name = "SinPermiso";
  }
}
export class NoEncontrado extends ErrorNegocio {
  constructor(mensaje: string) {
    super(mensaje);
    this.name = "NoEncontrado";
  }
}
