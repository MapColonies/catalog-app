import { SchemaFieldSpec } from '../zod/zod.proxy.types';
import { toEntityDescriptors } from '../../ui-descriptors/field';
import { toUiFieldProperties, toUiFields } from './entity-descriptors.utils';

const spec = (properties: Partial<SchemaFieldSpec> = {}): SchemaFieldSpec => {
  return { kind: 'string', isRequired: true, default: null, dateKind: null, ...properties };
};

const labelOf = (key: string): string => {
  return `label.${key}`;
};

describe('schema field spec -> entity descriptor', () => {
  it('builds a UiDescriptors field per spec, in order, labelled by its key', () => {
    const fields = toUiFields(
      [
        ['url', spec()],
        ['level', spec({ kind: 'number' })],
      ],
      labelOf,
      2
    );
    expect(fields.map((field) => field.fieldName)).toEqual(['url', 'level']);
    expect(fields.map((field) => field.order)).toEqual([2, 3]);
    expect(fields.map((field) => field.uiDescriptorFieldType)).toEqual(['string', 'number']);
    expect(fields[0].label).toBe('label.url');
    expect(fields.every((field) => field.__typename === 'UiDescriptors')).toBe(true);
  });

  it('leaves out a kind no input covers, since it is edited with the rest of the values', () => {
    const fields = toUiFields(
      [
        ['url', spec()],
        ['rectangle', spec({ kind: 'object' })],
        ['enabled', spec({ kind: 'boolean' })],
      ],
      labelOf
    );
    expect(fields.map((field) => field.fieldName)).toEqual(['url']);
  });

  it('states plain properties flat on the field and constraints in `validation`', () => {
    // Required is a property of the field, so it is stated once, flat - never as a validation entry.
    expect(toUiFieldProperties(spec({ isRequired: false, default: 'image/png' }))).toEqual(
      expect.objectContaining({ isRequired: false, default: 'image/png', validation: null })
    );
    expect(toUiFieldProperties(spec({ minLength: 1 })).validation).toEqual([
      expect.objectContaining({ minLength: 1, pattern: null, valueType: 'VALUE' }),
    ]);
  });

  it('carries a date field`s granularity', () => {
    expect(toUiFieldProperties(spec({ dateKind: 'datetime' })).dateGranularity).toBe(
      'DATE_AND_TIME'
    );
    expect(toUiFieldProperties(spec({ dateKind: 'date' })).dateGranularity).toBe('DATE');
    expect(toUiFieldProperties(spec()).dateGranularity).toBeNull();
  });

  it('is rendered through one entity descriptor', () => {
    const [descriptor] = toEntityDescriptors(toUiFields([['url', spec()]], labelOf)) as any[];
    expect(descriptor.type).toBe('UiDescriptors');
    expect(descriptor.categories[0].fields[0].fieldName).toBe('url');
  });
});
