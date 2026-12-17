import { ImageryProtocolType, ProtocolType } from '../../models/protocol-type.enum';
import {
  ALL_PROTOCOL_TYPES,
  SUPPORTED_PROTOCOL_TYPES,
  getProtocolSchema,
} from './protocols.schemas';

const wmts = {
  url: 'https://example.com/wmts/{TileMatrix}/{TileRow}/{TileCol}.png',
  layer: 'ortho',
  style: 'default',
  tileMatrixSetID: 'WGS84',
};

describe('protocol schemas', () => {
  it('validates values and applies defaults', () => {
    const result = getProtocolSchema('WMTS').safeParse(wmts);
    expect(result).toEqual(
      expect.objectContaining({
        success: true,
        data: expect.objectContaining({ format: 'image/jpeg', tileWidth: 256 }),
      })
    );
  });

  it('reports issues with their paths', () => {
    const result = getProtocolSchema('WMTS').safeParse({
      ...wmts,
      layer: '',
      typo: 1,
      rectangle: { west: -999, south: 0, east: 0, north: 0 },
    });
    expect(result.success).toBe(false);
    const paths = result.success ? [] : result.error.issues.map((i: any) => i.path.join('.'));
    expect(paths).toEqual(expect.arrayContaining(['layer', 'rectangle.west']));
  });

  it('rejects credentials in url unless explicitly allowed', () => {
    const withToken = { ...wmts, url: 'https://example.com/wmts?token=abc' };
    expect(getProtocolSchema('WMTS').safeParse(withToken).success).toBe(false);
    expect(
      getProtocolSchema('WMTS', { allowUrlCredentials: true }).safeParse(withToken).success
    ).toBe(true);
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

    it('offers every imagery protocol, and has schemas for three of them so far', () => {
      expect([...ALL_PROTOCOL_TYPES].sort()).toEqual(Object.values(ImageryProtocolType).sort());
      expect([...SUPPORTED_PROTOCOL_TYPES].sort()).toEqual(['WMS', 'WMTS', 'XYZ']);
      expect(SUPPORTED_PROTOCOL_TYPES.includes(ImageryProtocolType.WMS)).toBe(true);
      expect(SUPPORTED_PROTOCOL_TYPES.includes(ImageryProtocolType.OSM)).toBe(false);
      expect(() => getProtocolSchema(ImageryProtocolType.OSM)).toThrow(/No schema/);
    });
  });

  describe.each([
    [ImageryProtocolType.WMS, { url: 'https://example.com/wms?', layers: 'a' }],
    [ImageryProtocolType.XYZ, { url: 'https://example.com/{z}/{x}/{y}.png' }],
  ] as const)('%s through the registry', (type, mandatoryValues) => {
    it('validates its own values, and rejects a key it does not declare', () => {
      expect(getProtocolSchema(type).safeParse(mandatoryValues).success).toBe(true);
      expect(getProtocolSchema(type).safeParse({ ...mandatoryValues, typo: 1 }).success).toBe(
        false
      );
    });

    it('honours the credentials opt-in', () => {
      const withToken = {
        ...mandatoryValues,
        url: 'https://example.com/{z}/{x}/{y}.png?token=abc',
      };
      expect(getProtocolSchema(type).safeParse(withToken).success).toBe(false);
      expect(
        getProtocolSchema(type, { allowUrlCredentials: true }).safeParse(withToken).success
      ).toBe(true);
    });
  });
});
