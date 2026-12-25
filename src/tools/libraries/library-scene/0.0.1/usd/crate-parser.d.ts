/* The reader of binary USD layers that three.js brings (MIT): it has no types of its own, so what this library uses of
   it is said here. It reads a crate file into its specs by their paths: '/' for the layer, '/World/Pump' for a prim and
   '/World/Pump.radius' for a property. */
declare module 'three/addons/loaders/usd/USDCParser.js' {
  export interface CrateSpec {
    readonly specType: number;
    readonly fields: Readonly<Record<string, unknown>>;
  }
  export class USDCParser {
    parseData(buffer: ArrayBuffer): { readonly specsByPath: Readonly<Record<string, CrateSpec>> };
  }
}
