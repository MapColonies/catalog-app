import { ImageryProtocolType } from '../models/protocol-type.enum';
import { toEntityDescriptors } from '../ui-descriptors/field';
import { getMandatoryUiFields } from './external-layer-descriptors';

const WMTS = ImageryProtocolType.WMTS;

describe('schema -> entity descriptor bridge', () => {
  it('builds UiDescriptors fields from the mandatory options only', () => {
    const [descriptor] = toEntityDescriptors(getMandatoryUiFields(WMTS)) as any[];
    expect(descriptor.type).toBe('UiDescriptors');
    const fields = descriptor.categories[0].fields;
    expect(fields.map((f: any) => f.fieldName).sort()).toEqual(
      ['layer', 'style', 'tileMatrixSetID', 'url'].sort()
    );
    expect(fields.every((f: any) => f.isRequired && f.uiDescriptorFieldType === 'string')).toBe(
      true
    );
    expect(fields.every((f: any) => f.__typename === 'UiDescriptors')).toBe(true);
    expect(fields.find((f: any) => f.fieldName === 'url').label).toBe('basemaps.options.field.url');
  });

  it('carries the constraints of each option, one ValidationConfig per constraint', () => {
    const fields = getMandatoryUiFields(WMTS);
    const validationOf = (fieldName: string): unknown => {
      return fields.find((field) => field.fieldName === fieldName)?.validation;
    };
    // `url` is only required; `layer` is required and `.min(1)` in the schema, so it gets an entry for each.
    expect(validationOf('url')).toEqual([
      expect.objectContaining({ required: true, minLength: null, valueType: 'VALUE' }),
    ]);
    expect(validationOf('layer')).toEqual([
      expect.objectContaining({ required: true, minLength: null }),
      expect.objectContaining({ required: null, minLength: 1 }),
    ]);
  });
});
