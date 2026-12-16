import { ImageryProtocolType, ProtocolType } from '../models/protocol-type.enum';
import {
  getExtrasSchema,
  SUPPORTED_EXTERNAL_LAYER_TYPES,
  getMandatoryKeys,
  getModeKeys,
  pickExtrasByMode,
  getMonacoSchemaEntry,
} from './external-layer-extras';

const wmts = {
  url: 'https://example.com/wmts/{TileMatrix}/{TileRow}/{TileCol}.png',
  layer: 'ortho',
  style: 'default',
  tileMatrixSetID: 'WGS84',
};

describe('external layer extras schemas', () => {
  it('validates extras and applies defaults', () => {
    const result = getExtrasSchema('WMTS').safeParse(wmts);
    expect(result).toEqual(
      expect.objectContaining({
        success: true,
        data: expect.objectContaining({ format: 'image/jpeg', tileWidth: 256 }),
      })
    );
  });

  it('reports issues with their paths', () => {
    const result = getExtrasSchema('WMTS').safeParse({
      ...wmts,
      layer: '',
      typo: 1,
      rectangle: { west: -999, south: 0, east: 0, north: 0 },
    });
    expect(result.success).toBe(false);
    const paths = result.success ? [] : result.error.issues.map((i) => i.path.join('.'));
    expect(paths).toEqual(expect.arrayContaining(['layer', 'rectangle.west']));
  });

  it('rejects credentials in url unless explicitly allowed', () => {
    const withToken = { ...wmts, url: 'https://example.com/wmts?token=abc' };
    expect(getExtrasSchema('WMTS').safeParse(withToken).success).toBe(false);
    expect(
      getExtrasSchema('WMTS', { allowUrlCredentials: true }).safeParse(withToken).success
    ).toBe(true);
  });

  it('produces a strict JSON Schema and a Monaco entry', () => {
    expect(getMonacoSchemaEntry('WMTS').schema).toEqual(
      expect.objectContaining({
        additionalProperties: false,
        required: expect.arrayContaining(['url', 'layer']),
      })
    );
    const entry = getMonacoSchemaEntry('WMTS');
    expect(entry.fileMatch).toEqual(['inmemory://models/external-layer/WMTS.full.json']);
    expect(entry.schema).toBeDefined();
  });

  describe('optional (non-mandatory) mode', () => {
    it('derives mandatory keys from the schema', () => {
      expect(getMandatoryKeys('WMTS').sort()).toEqual(['layer', 'style', 'tileMatrixSetID', 'url']);
    });

    it('exposes only non-mandatory fields, still strict', () => {
      const full = getMonacoSchemaEntry('WMTS').schema as any;
      const optional = getMonacoSchemaEntry('WMTS', undefined, 'optional').schema as any;
      expect(Object.keys(optional.properties)).not.toEqual(expect.arrayContaining(['url']));
      expect(Object.keys(optional.properties)).toEqual(
        expect.arrayContaining(['format', 'rectangle', 'maximumLevel'])
      );
      expect(optional.required).toBeUndefined();
      expect(optional.additionalProperties).toBe(false);
      expect(Object.keys(optional.properties).length).toBe(Object.keys(full.properties).length - 4);
    });

    it('registers full and optional entries under different URIs', () => {
      expect(getMonacoSchemaEntry('WMTS').uri).not.toBe(
        getMonacoSchemaEntry('WMTS', undefined, 'optional').uri
      );
    });
  });

  describe('mandatory mode', () => {
    const optionalPart = { format: 'image/png', maximumLevel: 12 };

    it('exposes only mandatory fields, all required, still strict', () => {
      const schema = getMonacoSchemaEntry('WMTS', undefined, 'mandatory').schema as any;
      expect(Object.keys(schema.properties).sort()).toEqual([
        'layer',
        'style',
        'tileMatrixSetID',
        'url',
      ]);
      expect(schema.required.sort()).toEqual(['layer', 'style', 'tileMatrixSetID', 'url']);
      expect(schema.additionalProperties).toBe(false);
    });

    it('the three modes partition the fields', () => {
      const full = getModeKeys('WMTS', 'full').sort();
      const parts = [
        ...getModeKeys('WMTS', 'mandatory'),
        ...getModeKeys('WMTS', 'optional'),
      ].sort();
      expect(parts).toEqual(full);
    });

    it('picks and merges a mode without losing the other group', () => {
      const all = { ...wmts, ...optionalPart };
      expect(pickExtrasByMode('WMTS', all, 'mandatory')).toEqual(wmts);
      expect(pickExtrasByMode('WMTS', all, 'optional')).toEqual(optionalPart);
    });
  });

  describe('imagery protocol types', () => {
    it('is the imagery subset of ProtocolType', () => {
      expect(Object.keys(ImageryProtocolType).sort()).toEqual([
        'BING_MAPS',
        'MAPBOX_STYLE',
        'OSM',
        // 'WCS',
        'WMS',
        'WMTS',
        'XYZ',
      ]);
      Object.values(ImageryProtocolType).forEach((value) =>
        expect(Object.values(ProtocolType)).toContain(value)
      );
    });

    it('has schemas for WMTS, WMS and XYZ so far, and fails clearly for the rest', () => {
      expect([...SUPPORTED_EXTERNAL_LAYER_TYPES].sort()).toEqual(['WMS', 'WMTS', 'XYZ']);
      expect(SUPPORTED_EXTERNAL_LAYER_TYPES.includes(ImageryProtocolType.WMS)).toBe(true);
      expect(SUPPORTED_EXTERNAL_LAYER_TYPES.includes(ImageryProtocolType.OSM)).toBe(false);
      expect(() => getExtrasSchema(ImageryProtocolType.OSM)).toThrow(/No extras schema/);
    });
  });

  describe.each([
    [ImageryProtocolType.WMS, { url: 'https://example.com/wms?', layers: 'a' }, ['layers', 'url']],
    [ImageryProtocolType.XYZ, { url: 'https://example.com/{z}/{x}/{y}.png' }, ['url']],
  ] as const)('%s through the registry', (type, mandatoryValues, mandatoryKeys) => {
    it('validates, derives mandatory keys and exposes all three modes', () => {
      expect(getExtrasSchema(type).safeParse(mandatoryValues).success).toBe(true);
      expect(getExtrasSchema(type).safeParse({ ...mandatoryValues, typo: 1 }).success).toBe(false);
      expect([...getMandatoryKeys(type)].sort()).toEqual([...mandatoryKeys]);
      const full = getModeKeys(type, 'full').sort();
      expect([...getModeKeys(type, 'mandatory'), ...getModeKeys(type, 'optional')].sort()).toEqual(
        full
      );
      expect(getMonacoSchemaEntry(type, undefined, 'optional').fileMatch).toEqual([
        `inmemory://models/external-layer/${type}.optional.json`,
      ]);
    });

    it('honours the credentials opt-in', () => {
      const withToken = {
        ...mandatoryValues,
        url: 'https://example.com/{z}/{x}/{y}.png?token=abc',
      };
      expect(getExtrasSchema(type).safeParse(withToken).success).toBe(false);
      expect(
        getExtrasSchema(type, { allowUrlCredentials: true }).safeParse(withToken).success
      ).toBe(true);
    });
  });
});
