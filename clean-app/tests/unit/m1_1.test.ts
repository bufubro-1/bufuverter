import { describe, expect, it } from 'vitest';
import { resolveAssetUrl } from '../../src/utils/assets';

describe('asset URLs', () => {
  it('resolves against BASE_URL', () => {
    expect(resolveAssetUrl('/icon.svg')).toBe('/icon.svg');
    expect(resolveAssetUrl('pdfjs/pdf.worker.min.mjs')).toBe('/pdfjs/pdf.worker.min.mjs');
  });
});
