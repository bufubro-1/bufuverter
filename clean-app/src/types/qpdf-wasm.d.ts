// The package's own types leave out the options and calls used here.
declare module '@neslinesli93/qpdf-wasm' {
  export default function createQpdf(options: {
    locateFile: () => string;
  }): Promise<{
    callMain: (args: string[]) => number;
    FS: { writeFile: (path: string, data: Uint8Array) => void; readFile: (path: string) => Uint8Array };
  }>;
}
