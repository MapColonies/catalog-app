import { ImageryProtocolType } from '../models/protocol-type.enum';
import {
  getMandatoryInitialValues,
  mandatoryValuesToOptions,
  validateOptionsForm,
} from './external-layer-validation';

const WMTS = ImageryProtocolType.WMTS;
const valid = {
  url: 'https://example.com/wmts',
  layer: 'ortho',
  style: 'default',
  tileMatrixSetID: 'EPSG:4326',
};

describe('external layer options form validation', () => {
  it('gives empty initial values and drops empty inputs', () => {
    expect(getMandatoryInitialValues(WMTS)).toEqual({
      url: '',
      layer: '',
      style: '',
      tileMatrixSetID: '',
    });
    expect(mandatoryValuesToOptions(WMTS, { ...valid, style: ' ' })).not.toHaveProperty('style');
  });

  it('merges inputs and optional JSON, and accepts a valid combination', () => {
    const result = validateOptionsForm(WMTS, valid, '{"maximumLevel": 12}');
    expect(result.valid).toBe(true);
    expect(result.options).toMatchObject({ ...valid, maximumLevel: 12 });
  });

  it('routes issues to the input or to the editor', () => {
    const result = validateOptionsForm(WMTS, { ...valid, url: '' }, '{"maximumLevel": "x"}');
    expect(result.valid).toBe(false);
    expect(Object.keys(result.fieldIssues)).toContain('url');
    expect(result.editorIssues.some((i) => i.path === 'maximumLevel')).toBe(true);
  });

  it('rejects mandatory keys typed into the optional editor and invalid JSON', () => {
    const misplaced = validateOptionsForm(WMTS, valid, '{"layer": "other"}');
    expect(misplaced.valid).toBe(false);
    expect(misplaced.editorIssues[0].path).toBe('layer');
    expect(validateOptionsForm(WMTS, valid, '{').editorIssues[0].message).toMatch(/Invalid JSON/);
  });
});
