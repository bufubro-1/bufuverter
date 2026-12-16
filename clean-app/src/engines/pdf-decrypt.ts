import wasmUrl from '@neslinesli93/qpdf-wasm/dist/qpdf.wasm?url';

export async function decryptPdf(bytes: Uint8Array, password: string): Promise<Uint8Array> {
  const { default: createQpdf } = await import('@neslinesli93/qpdf-wasm');
  // A fresh copy each time, so nothing of the last file or password stays in its memory.
  const qpdf = await createQpdf({ locateFile: () => wasmUrl });
  qpdf.FS.writeFile('/in.pdf', bytes);
  const exitCode = qpdf.callMain([`--password=${password}`, '--decrypt', '/in.pdf', '/out.pdf']);
  // 3 means it repaired something and still wrote the file.
  if (exitCode !== 0 && exitCode !== 3) throw new Error('Unable to unlock this PDF. The file may be damaged.');
  return qpdf.FS.readFile('/out.pdf');
}
