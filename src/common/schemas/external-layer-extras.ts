import {
  createWmtsOptionsSchema,
  createWmsOptionsSchema,
  createXyzOptionsSchema,
} from '@map-colonies/react-components/schemas';
import z from 'zod';
import { zodToJsonSchema } from 'zod-to-json-schema';
import { ImageryProtocolType } from '../models/protocol-type.enum';

/**
 * Extras schemas of EXTERNAL imagery layers, keyed by imagery protocol type.
 * Source of truth is `@map-colonies/react-components/schemas`.
 */
export type ExternalLayerType = ImageryProtocolType;

const buildRegistry = (
  allowUrlCredentials: boolean
): Partial<Record<ExternalLayerType, z.ZodTypeAny>> => ({
  [ImageryProtocolType.WMTS]: createWmtsOptionsSchema({ allowUrlCredentials }),
  [ImageryProtocolType.WMS]: createWmsOptionsSchema({ allowUrlCredentials }),
  [ImageryProtocolType.XYZ]: createXyzOptionsSchema({ allowUrlCredentials }),
});

/** Imagery protocols whose extras schema is already available; the rest are added one by one. */
export const SUPPORTED_EXTERNAL_LAYER_TYPES: ExternalLayerType[] = Object.keys(
  buildRegistry(false)
) as ExternalLayerType[];

export const ALL_EXTERNAL_LAYER_TYPES: ExternalLayerType[] = Object.values(ImageryProtocolType);

export interface ExtrasPolicy {
  allowUrlCredentials?: boolean;
}

export const getExtrasSchema = (
  type: ExternalLayerType,
  { allowUrlCredentials = false }: ExtrasPolicy = {}
): z.ZodTypeAny => {
  const schema = buildRegistry(allowUrlCredentials)[type];
  if (schema === undefined) {
    throw new Error(`No extras schema for imagery protocol "${type}" yet`);
  }
  return schema;
};

/**
 * `full`: every extra, mandatory ones required.
 * `optional`: only the non-mandatory extras (the mandatory ones, e.g. url/layer, are managed outside the editor and rejected inside it).
 * `mandatory`: only the mandatory extras (all required); the optional ones are managed outside the editor and rejected inside it.
 */
type SchemaMode = 'full' | 'optional' | 'mandatory';

const fullShape = (type: ExternalLayerType, policy?: ExtrasPolicy): z.ZodRawShape => {
  const schema = getExtrasSchema(type, policy) as z.ZodEffects<z.ZodObject<z.ZodRawShape>>;
  return schema.innerType().shape;
};

const isMandatoryField = (schema: z.ZodTypeAny): boolean => {
  const isMandatory = !(schema instanceof z.ZodOptional || schema instanceof z.ZodDefault);
  return isMandatory;
};

export const getModeKeys = (type: ExternalLayerType, mode: SchemaMode): string[] => {
  const entries = Object.entries(fullShape(type));
  const ofMode =
    mode === 'full'
      ? entries
      : entries.filter(([, schema]) => {
          return isMandatoryField(schema) === (mode === 'mandatory');
        });
  return ofMode.map(([key]) => {
    return key;
  });
};

export const getMandatoryKeys = (type: ExternalLayerType): string[] => {
  const keys = getModeKeys(type, 'mandatory');
  return keys;
};

/**
 * Zod schema of the extras of the given mode's group. `full` is the registered schema itself, refinements and all.
 * A half is `pick`ed from the object those refinements wrap, so it can be validated without requiring the other
 * half's keys or running the rules that span both groups.
 */
export const getExtrasSchemaByMode = (
  type: ExternalLayerType,
  mode: SchemaMode,
  policy?: ExtrasPolicy
): z.ZodTypeAny => {
  const fullSchema = getExtrasSchema(type, policy);
  if (mode === 'full') {
    return fullSchema;
  }
  const mask = Object.fromEntries(getModeKeys(type, mode).map((key) => [key, true] as const));
  return (fullSchema as z.ZodEffects<z.ZodObject<z.ZodRawShape>>).innerType().pick(mask);
};

/**
 * Plain JSON Schema (draft-07) of the extras of the given link type, in the requested mode - what Monaco's language
 * service consumes. Every mode comes from `getExtrasSchemaByMode`, so whatever that keeps required, is required.
 */
const getExtrasJsonSchema = (
  type: ExternalLayerType,
  policy?: ExtrasPolicy,
  mode: SchemaMode = 'full'
): Record<string, unknown> => {
  return zodToJsonSchema(getExtrasSchemaByMode(type, mode, policy), {
    target: 'jsonSchema7',
    $refStrategy: 'none',
  }) as Record<string, unknown>;
};

/** The part of `extras` an editor in the given mode shows. */
export const pickExtrasByMode = (
  type: ExternalLayerType,
  extras: Record<string, unknown>,
  mode: SchemaMode
): Record<string, unknown> => {
  const keys = new Set(getModeKeys(type, mode));
  return Object.fromEntries(Object.entries(extras).filter(([key]) => keys.has(key)));
};

export const getMonacoSchemaEntry = (
  type: ExternalLayerType,
  policy?: ExtrasPolicy,
  mode: SchemaMode = 'full'
) => ({
  uri: `inmemory://schemas/external-layer/${type}.${mode}.schema.json`,
  fileMatch: [`inmemory://models/external-layer/${type}.${mode}.json`],
  schema: getExtrasJsonSchema(type, policy, mode),
});
