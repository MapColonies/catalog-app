import { ImageryProtocolType } from '../../models/protocol-type.enum';
import { toJsonSchema } from '../zod/utils';
import {
  getMandatoryFieldSpecs,
  getMandatoryKeys,
  getModeKeys,
  getProtocolSchemaByMode,
  pickValuesByMode,
} from './utils';

const wmts = {
  url: 'https://example.com/wmts/{TileMatrix}/{TileRow}/{TileCol}.png',
  layer: 'ortho',
  style: 'default',
  tileMatrixSetID: 'WGS84',
};

const jsonSchemaOf = (type: ImageryProtocolType, mode: 'full' | 'optional' | 'mandatory'): any => {
  return toJsonSchema(getProtocolSchemaByMode(type, mode));
};

describe('protocol schema modes', () => {
  it('derives mandatory keys from the schema', () => {
    expect(getMandatoryKeys('WMTS').sort()).toEqual(['layer', 'style', 'tileMatrixSetID', 'url']);
  });

  it('the three modes partition the keys', () => {
    const full = getModeKeys('WMTS', 'full').sort();
    const parts = [...getModeKeys('WMTS', 'mandatory'), ...getModeKeys('WMTS', 'optional')].sort();
    expect(parts).toEqual(full);
  });

  it('exposes only non-mandatory fields in optional mode, still strict', () => {
    const full = jsonSchemaOf('WMTS', 'full');
    const optional = jsonSchemaOf('WMTS', 'optional');
    expect(Object.keys(optional.properties)).not.toEqual(expect.arrayContaining(['url']));
    expect(Object.keys(optional.properties)).toEqual(
      expect.arrayContaining(['format', 'rectangle', 'maximumLevel'])
    );
    expect(optional.required).toBeUndefined();
    expect(optional.additionalProperties).toBe(false);
    expect(Object.keys(optional.properties).length).toBe(Object.keys(full.properties).length - 4);
  });

  it('exposes only mandatory fields in mandatory mode, all required, still strict', () => {
    const schema = jsonSchemaOf('WMTS', 'mandatory');
    expect(Object.keys(schema.properties).sort()).toEqual([
      'layer',
      'style',
      'tileMatrixSetID',
      'url',
    ]);
    expect(schema.required.sort()).toEqual(['layer', 'style', 'tileMatrixSetID', 'url']);
    expect(schema.additionalProperties).toBe(false);
  });

  it('picks the values of a mode without losing the other group', () => {
    const optionalPart = { format: 'image/png', maximumLevel: 12 };
    const all = { ...wmts, ...optionalPart };
    expect(pickValuesByMode('WMTS', all, 'mandatory')).toEqual(wmts);
    expect(pickValuesByMode('WMTS', all, 'optional')).toEqual(optionalPart);
  });

  it('states what the schema says about each mandatory key', () => {
    const specs = Object.fromEntries(getMandatoryFieldSpecs('WMTS'));
    expect(Object.keys(specs).sort()).toEqual(['layer', 'style', 'tileMatrixSetID', 'url']);
    expect(specs.url).toEqual(
      expect.objectContaining({ kind: 'string', isRequired: true, default: null, dateKind: null })
    );
    expect(specs.layer.minLength).toBe(1);
  });

  describe.each([
    [ImageryProtocolType.WMS, ['layers', 'url']],
    [ImageryProtocolType.XYZ, ['url']],
  ] as const)('%s', (type, mandatoryKeys) => {
    it('derives its mandatory keys and partitions its modes', () => {
      expect([...getMandatoryKeys(type)].sort()).toEqual([...mandatoryKeys]);
      const full = getModeKeys(type, 'full').sort();
      expect([...getModeKeys(type, 'mandatory'), ...getModeKeys(type, 'optional')].sort()).toEqual(
        full
      );
    });
  });
});
