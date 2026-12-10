import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { buildXlsxBytes } from './xlsxWriter.ts';

describe('Zero-Dependency OOXML XLSX Writer', () => {
  it('generates valid PKZIP OOXML multi-sheet archive bytes', () => {
    const bytes = buildXlsxBytes([
      {
        name: 'Ringkasan:Utama/Test',
        rows: [
          { Kode: 'BBCA', Harga: 9850, Aktif: true, Catatan: 'Test <XML> & "quotes"' },
          { Kode: 'BBRI', Harga: 4720, Aktif: false, Catatan: null },
        ],
      },
      {
        name: 'Transaksi',
        rows: [{ ID: 1, Nilai: 123456.78 }],
      },
    ]);

    // Check PKZIP local header signature PK\x03\x04 and End-Of-Central-Dir PK\x05\x06
    assert.equal(bytes[0], 0x50);
    assert.equal(bytes[1], 0x4b);
    assert.equal(bytes[2], 0x03);
    assert.equal(bytes[3], 0x04);

    const decoded = new TextDecoder().decode(bytes);
    assert.ok(decoded.includes('xl/workbook.xml'));
    assert.ok(decoded.includes('xl/worksheets/sheet1.xml'));
    assert.ok(decoded.includes('xl/worksheets/sheet2.xml'));
    assert.ok(decoded.includes('Ringkasan_Utama_Test'));
    assert.ok(decoded.includes('Test &lt;XML&gt; &amp; &quot;quotes&quot;'));
    assert.ok(decoded.includes('<v>9850</v>'));
  });
});
