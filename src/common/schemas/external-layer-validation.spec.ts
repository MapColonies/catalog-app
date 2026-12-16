import { ImageryProtocolType } from '../models/protocol-type.enum';
import {
  mandatoryValuesToExtras,
  validateExtras,
  validateOptionalExtras,
} from './external-layer-validation';

const WMTS = ImageryProtocolType.WMTS;
const valid = {
  url: 'https://example.com/wmts',
  layer: 'ortho',
  style: 'default',
  tileMatrixSetID: 'EPSG:4326',
};

describe('external layer extras form validation', () => {
  it('drops empty inputs when converting values to extras', () => {
    expect(mandatoryValuesToExtras(WMTS, { ...valid, style: ' ' })).not.toHaveProperty('style');
  });

  it('merges inputs and optional JSON, and accepts a valid combination', () => {
    const result = validateExtras(WMTS, valid, '{"maximumLevel": 12}');
    expect(result.valid).toBe(true);
    expect(result.extras).toMatchObject({ ...valid, maximumLevel: 12 });
  });

  it('routes issues to the input or to the editor', () => {
    const result = validateExtras(WMTS, { ...valid, url: '' }, '{"maximumLevel": "x"}');
    expect(result.valid).toBe(false);
    expect(Object.keys(result.fieldIssues)).toContain('url');
    expect(result.editorIssues.some((i) => i.path === 'maximumLevel')).toBe(true);
  });

  it('rejects invalid JSON', () => {
    expect(validateExtras(WMTS, valid, '{').editorIssues[0].message).toMatch(/Invalid JSON/);
  });

  it('reports an extra no schema declares once, under its own name', () => {
    const unknown = validateExtras(WMTS, valid, '{"nope": 1}');
    expect(unknown.valid).toBe(false);
    expect(unknown.editorIssues).toEqual([
      { path: 'nope', message: expect.stringContaining('not part of the extras') },
    ]);
  });

  // The editor is where a mandatory extra typed into it is rejected: by the time the extras are merged, the input
  // of that extra has already won, so the merged extras are a valid object and say nothing about the text.
  it('rejects a mandatory extra typed into the optional editor, once, as the editor is edited', () => {
    const misplaced = validateOptionalExtras(WMTS, '{"layer": "other"}');
    expect(misplaced.editorIssues).toEqual([
      { path: 'layer', message: expect.stringContaining('not part of the extras') },
    ]);
  });

  it('reports a rule spanning both halves of the extras, which only the merged extras can break', () => {
    const text = '{"minimumLevel": 10, "maximumLevel": 2}';
    expect(validateOptionalExtras(WMTS, text).editorIssues).toHaveLength(0);

    const result = validateExtras(WMTS, valid, text);
    expect(result.valid).toBe(false);
    expect(result.editorIssues).toEqual([
      { path: 'maximumLevel', message: expect.stringContaining('minimumLevel') },
    ]);
  });
});
