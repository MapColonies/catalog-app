import '../../../../__mocks__/confEnvShim';
import { ImageryProtocolType } from '../../../../common/models/protocol-type.enum';
import {
  TYPE_OPTIONS,
  getExtrasFields,
  getFormFields,
  getMonacoSchemaEntry,
} from './external-layer.utils';

const WMTS = ImageryProtocolType.WMTS;

describe('external layer panel helpers', () => {
  it('builds a field per mandatory extra, labelled from the extras messages', () => {
    const fields = getExtrasFields(WMTS);
    expect(fields.map((field) => field.fieldName).sort()).toEqual(
      ['layer', 'style', 'tileMatrixSetID', 'url'].sort()
    );
    expect(fields.every((field) => field.isRequired === true)).toBe(true);
    expect(fields.every((field) => field.uiDescriptorFieldType === 'string')).toBe(true);
    expect(fields.find((field) => field.fieldName === 'url')?.label).toBe(
      'basemaps.extras.field.url'
    );
  });

  it('orders the extras after the layer`s own fields and the protocol', () => {
    expect(getFormFields(WMTS)[0].fieldName).toBe('name');
    expect(getExtrasFields(WMTS).map((field) => field.order)).toEqual([2, 3, 4, 5]);
  });

  it('produces a strict JSON Schema for Monaco, one model uri per mode', () => {
    const full = getMonacoSchemaEntry(WMTS);
    expect(full.schema).toEqual(
      expect.objectContaining({
        additionalProperties: false,
        required: expect.arrayContaining(['url', 'layer']),
      })
    );
    expect(full.fileMatch).toEqual(['inmemory://models/external-layer/WMTS.full.json']);
    expect(getMonacoSchemaEntry(WMTS, undefined, 'optional').fileMatch).toEqual([
      'inmemory://models/external-layer/WMTS.optional.json',
    ]);
    expect(full.uri).not.toBe(getMonacoSchemaEntry(WMTS, undefined, 'optional').uri);
  });

  it('offers every protocol, and lets only the ones with a schema be picked', () => {
    expect(TYPE_OPTIONS.map((option) => option.value).sort()).toEqual(
      Object.values(ImageryProtocolType).sort()
    );
    const pickable = TYPE_OPTIONS.filter((option) => option.disabled !== true);
    expect(pickable.map((option) => option.value).sort()).toEqual(['WMS', 'WMTS', 'XYZ']);
  });
});
