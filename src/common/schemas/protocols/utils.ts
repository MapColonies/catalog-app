/**
 * What a protocol's schema says, in the neutral terms of `schemas/zod/zod.proxy.types`: which keys it declares,
 * which of them must be filled, and the schema of one half of them alone.
 */
import { ImageryProtocolType } from '../../models/protocol-type.enum';
import { SchemaFieldSpec, SchemaType } from '../zod/zod.proxy.types';
import * as zodSchemaUtils from '../zod/utils';
import { ProtocolSchemaPolicy, getProtocolSchema } from './protocols.schemas';

export type SchemaMode = 'full' | 'optional' | 'mandatory';

/** The keys of the given mode's group. */
const getModeKeys = (type: ImageryProtocolType, mode: SchemaMode): string[] => {
  const entries = Object.entries(zodSchemaUtils.getShape(getProtocolSchema(type)));
  const ofMode =
    mode === 'full'
      ? entries
      : entries.filter(([, schema]) => {
          return zodSchemaUtils.isFieldOptional(schema as SchemaType) === (mode === 'optional');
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
 * off the object those rules wrap, so it can be parsed without requiring the other half's keys. The optional half
 * keeps the rules (they only read optional keys, e.g. the levels), the mandatory half drops them.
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
  return zodSchemaUtils.pickKeys(fullSchema, getModeKeys(type, mode), {
    keepRules: true,
  });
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
  const shape = zodSchemaUtils.getShape(getProtocolSchema(type, policy));
  return getMandatoryKeys(type).map((key) => {
    return [key, zodSchemaUtils.getFieldSpec(shape[key] as SchemaType)] as [
      string,
      SchemaFieldSpec
    ];
  });
};
