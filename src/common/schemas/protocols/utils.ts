/**
 * What a protocol's schema says, in the neutral terms of `schemas/zod/zod.proxy.types`: which keys it declares,
 * which of them must be filled, and the schema of one half of them alone.
 */
import { ImageryProtocolType } from '../../models/protocol-type.enum';
import { SchemaFieldSpec, SchemaType } from '../zod/zod.proxy.types';
import { getFieldSpec, getShape, isFieldOptional, pickKeys } from '../zod/utils';
import { ProtocolSchemaPolicy, getProtocolSchema } from './protocols.schemas';

/**
 * `full`: every key, the mandatory ones required.
 * `mandatory`: only the keys that must be filled.
 * `optional`: only the rest.
 */
export type SchemaMode = 'full' | 'optional' | 'mandatory';

/** The keys of the given mode's group. */
export const getModeKeys = (type: ImageryProtocolType, mode: SchemaMode): string[] => {
  const entries = Object.entries(getShape(getProtocolSchema(type)));
  const ofMode =
    mode === 'full'
      ? entries
      : entries.filter(([, schema]) => {
          return isFieldOptional(schema as SchemaType) === (mode === 'optional');
        });
  return ofMode.map(([key]) => {
    return key;
  });
};

export const getMandatoryKeys = (type: ImageryProtocolType): string[] => {
  const keys = getModeKeys(type, 'mandatory');
  return keys;
};

/**
 * The schema of the given mode's group. `full` is the registered schema itself, rules and all; a half is picked
 * off the object those rules wrap, so it can be parsed without requiring the other half's keys or running the
 * rules that span both halves.
 */
export const getProtocolSchemaByMode = (
  type: ImageryProtocolType,
  mode: SchemaMode,
  policy?: ProtocolSchemaPolicy
): SchemaType => {
  const fullSchema = getProtocolSchema(type, policy);
  if (mode === 'full') {
    return fullSchema;
  }
  return pickKeys(fullSchema, getModeKeys(type, mode));
};

/** The part of `values` that belongs to the given mode's group. */
export const pickValuesByMode = (
  type: ImageryProtocolType,
  values: Record<string, unknown>,
  mode: SchemaMode
): Record<string, unknown> => {
  const keys = new Set(getModeKeys(type, mode));
  return Object.fromEntries(
    Object.entries(values).filter(([key]) => {
      return keys.has(key);
    })
  );
};

/** What the schema states about each mandatory key, in the order the schema declares them. */
export const getMandatoryFieldSpecs = (
  type: ImageryProtocolType,
  policy?: ProtocolSchemaPolicy
): Array<[string, SchemaFieldSpec]> => {
  const shape = getShape(getProtocolSchema(type, policy));
  return getMandatoryKeys(type).map((key) => {
    return [key, getFieldSpec(shape[key] as SchemaType)] as [string, SchemaFieldSpec];
  });
};
