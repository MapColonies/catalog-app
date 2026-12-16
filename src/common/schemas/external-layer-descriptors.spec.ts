import { ImageryProtocolType } from '../models/protocol-type.enum';
import { toEntityDescriptors } from '../ui-descriptors/field';
import { getMandatoryUiFields } from './external-layer-descriptors';

const WMTS = ImageryProtocolType.WMTS;

describe('schema -> entity descriptor bridge', () => {
  it('builds UiDescriptors fields from the mandatory extras only', () => {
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
    expect(fields.find((f: any) => f.fieldName === 'url').label).toBe('basemaps.extras.field.url');
  });

  it('states what the schema says: plain properties flat, constraints in `validation`', () => {
    const fields = getMandatoryUiFields(WMTS);
    const fieldOf = (fieldName: string) => {
      return fields.find((field) => field.fieldName === fieldName);
    };
    // Required is a property of the field, so it is stated once, flat - never as a validation entry.
    expect(fields.every((field) => field.isRequired === true)).toBe(true);
    expect(fieldOf('url')?.dateGranularity).toBeNull();
    expect(fieldOf('url')?.default).toBeNull();
    // `layer` is `.min(1)` in the schema, so it carries that one constraint and nothing else.
    expect(fieldOf('layer')?.validation).toEqual([
      expect.objectContaining({ minLength: 1, pattern: null, valueType: 'VALUE' }),
    ]);
  });
});
