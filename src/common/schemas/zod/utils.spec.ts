import { getProtocolSchema } from '../protocols/protocols.schemas';
import { SchemaType } from './zod.proxy.types';
import { getFieldSpec, getShape, isFieldOptional, pickKeys, toIssues, toJsonSchema } from './utils';

const shape = (): Record<string, SchemaType> => {
  return getShape(getProtocolSchema('WMTS')) as Record<string, SchemaType>;
};

describe('reading a schema', () => {
  it('reads the fields of a schema through whatever rules wrap it', () => {
    expect(Object.keys(shape())).toEqual(expect.arrayContaining(['url', 'layer', 'format']));
  });

  it('tells a field that may be left out from one that must be filled', () => {
    expect(isFieldOptional(shape().url)).toBe(false);
    // `format` states a fallback, so it never has to be filled.
    expect(isFieldOptional(shape().format)).toBe(true);
    expect(isFieldOptional(shape().maximumLevel)).toBe(true);
  });

  it('states what a field holds, whether it is required, and what it falls back to', () => {
    expect(getFieldSpec(shape().url)).toEqual({
      kind: 'string',
      isRequired: true,
      default: null,
      dateKind: null,
    });
    expect(getFieldSpec(shape().format)).toEqual(
      expect.objectContaining({ kind: 'string', isRequired: false, default: 'image/jpeg' })
    );
    expect(getFieldSpec(shape().maximumLevel)).toEqual(
      expect.objectContaining({ kind: 'number', isRequired: false })
    );
    expect(getFieldSpec(shape().rectangle).kind).toBe('object');
  });

  it('states the constraints of a field', () => {
    expect(getFieldSpec(shape().layer).minLength).toBe(1);
    // A minimum of zero is still a constraint, and is carried as the string every constraint is carried as.
    expect(getFieldSpec(shape().tileWidth).min).toBe('0');
  });

  it('picks the schema of some keys alone, without the rules spanning the rest', () => {
    const picked = pickKeys(getProtocolSchema('WMTS'), ['url', 'layer']);
    const json = toJsonSchema(picked) as any;
    expect(Object.keys(json.properties).sort()).toEqual(['layer', 'url']);
    expect(json.additionalProperties).toBe(false);
  });

  it('words every issue as the schema does, at the path of the value it is about', () => {
    const result = getProtocolSchema('WMTS').safeParse({ url: '', layer: 'a', nope: 1 });
    const issues = result.success ? [] : toIssues(result.error);
    expect(issues).toEqual(expect.arrayContaining([expect.objectContaining({ path: 'url' })]));
    // A key the schema does not declare is reported about the object that holds it, and named in its message.
    const undeclared = issues.filter((issue) => issue.message.includes('nope'));
    expect(undeclared).toHaveLength(1);
    expect(undeclared[0].path).toBe('');
  });
});
