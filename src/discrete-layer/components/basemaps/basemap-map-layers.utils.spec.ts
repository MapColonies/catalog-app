import '../../../__mocks__/confEnvShim';
import { BasemapLayerSourceUnion } from '../../models/BasemapLayerSourceModelSelector';
import { isSameLayerSource } from './basemap-map-layers.utils';

const externalSource = (
  protocol: string,
  extras: Record<string, unknown>
): BasemapLayerSourceUnion => {
  return {
    type: 'EXTERNAL',
    status: 'RESOLVED',
    details: { protocol, name: 'a layer', url: 'https://example.com/service', extras },
  } as unknown as BasemapLayerSourceUnion;
};

const wms = externalSource('WMS', { layers: 'ortho' });

describe('isSameLayerSource', () => {
  it('is the same source when it says the same thing', () => {
    expect(isSameLayerSource(wms, externalSource('WMS', { layers: 'ortho' }))).toBe(true);
    expect(isSameLayerSource(undefined, undefined)).toBe(true);
  });

  it('ignores `__typename`, which only says where the source was read from', () => {
    const fromTheMap = JSON.parse(JSON.stringify(wms)) as Record<string, any>;
    fromTheMap.__typename = 'ExternalLayerSource';
    fromTheMap.details.__typename = 'ExternalLayerDetails';

    expect(isSameLayerSource(wms, fromTheMap as BasemapLayerSourceUnion)).toBe(true);
  });

  it('is a different source when the protocol changes, even with everything else untouched', () => {
    expect(isSameLayerSource(wms, externalSource('WMTS', { layers: 'ortho' }))).toBe(false);
  });

  it('is a different source when the extras change', () => {
    expect(isSameLayerSource(wms, externalSource('WMS', { layers: 'other' }))).toBe(false);
    expect(isSameLayerSource(wms, externalSource('WMS', {}))).toBe(false);
  });

  it('is a different source when there was none, or is none now', () => {
    expect(isSameLayerSource(wms, undefined)).toBe(false);
    expect(isSameLayerSource(undefined, wms)).toBe(false);
  });
});
