/** Everything from other projects that the extension contains. See `modules/bundled-software.ts`. */
declare module 'virtual:bundled-software' {
  export interface Software {
    readonly name: string;
    readonly version: string;
    /** The SPDX identifier of the licence. */
    readonly licence: string;
    readonly licenceText: string;
    readonly link: string;
  }

  const software: readonly Software[];
  export default software;
}
