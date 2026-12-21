import { ImageryProtocolType } from '../../../../common/models/protocol-type.enum';
import { validateExtras, validateOptionalExtras } from './external-layer.validation';

const WMTS = ImageryProtocolType.WMTS;
const valid = {
  url: 'https://example.com/wmts',
  layer: 'ortho',
  style: 'default',
  tileMatrixSetID: 'EPSG:4326',
};

describe('external layer extras form validation', () => {
  it('reports an empty mandatory input under its own field, and nothing in the editor', () => {
    const result = validateExtras(WMTS, { ...valid, style: '' }, '{}');
    expect(result.valid).toBe(false);
    expect(Object.keys(result.fieldIssues)).toEqual(['style']);
    expect(result.editorIssues).toEqual({});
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
    expect(Object.keys(result.editorIssues)).toEqual(['maximumLevel']);
  });

  it('rejects invalid JSON', () => {
    expect(validateExtras(WMTS, valid, '{').editorIssues['']).toMatch(/Invalid JSON/);
  });

  it('reports an extra no schema declares once, under its own name', () => {
    const unknown = validateExtras(WMTS, valid, '{"nope": 1}');
    expect(unknown.valid).toBe(false);
    expect(unknown.editorIssues).toEqual({ '': expect.stringContaining('nope') });
  });

  // The editor is where a mandatory extra typed into it is rejected: by the time the extras are merged, the input
  // of that extra has already won, so the merged extras are a valid object and say nothing about the text.
  it('rejects a mandatory extra typed into the optional editor, once, as the editor is edited', () => {
    const misplaced = validateOptionalExtras(WMTS, '{"layer": "other"}');
    expect(misplaced.editorIssues).toEqual({ '': expect.stringContaining('layer') });
  });

  it('reports a rule over the optional extras in both validations, once per validation', () => {
    const text = '{"minimumLevel": 10, "maximumLevel": 2}';
    const levelIssues = { maximumLevel: expect.stringContaining('minimumLevel') };

    expect(validateOptionalExtras(WMTS, text).editorIssues).toEqual(levelIssues);

    const result = validateExtras(WMTS, valid, text);
    expect(result.valid).toBe(false);
    expect(result.editorIssues).toEqual(levelIssues);
  });
});
