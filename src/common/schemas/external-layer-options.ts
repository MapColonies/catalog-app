import {
  createWmtsOptionsSchema,
  createWmsOptionsSchema,
  createXyzOptionsSchema,
} from '@map-colonies/react-components/schemas';
import type { ZodEffects, ZodObject, ZodRawShape, ZodTypeAny } from 'zod';
import { zodToJsonSchema } from 'zod-to-json-schema';
import { ImageryProtocolType } from '../models/protocol-type.enum';

/**
 * Options schemas of EXTERNAL imagery layers, keyed by imagery protocol type.
 * Source of truth is `@map-colonies/react-components/schemas`.
 */
export type ExternalLayerType = ImageryProtocolType;

const buildRegistry = (
  allowUrlCredentials: boolean
): Partial<Record<ExternalLayerType, ZodTypeAny>> => ({
  [ImageryProtocolType.WMTS]: createWmtsOptionsSchema({ allowUrlCredentials }),
  [ImageryProtocolType.WMS]: createWmsOptionsSchema({ allowUrlCredentials }),
  [ImageryProtocolType.XYZ]: createXyzOptionsSchema({ allowUrlCredentials }),
});

/** Imagery protocols whose options schema is already available; the rest are added one by one. */
export const SUPPORTED_EXTERNAL_LAYER_TYPES: ExternalLayerType[] = Object.keys(
  buildRegistry(false)
) as ExternalLayerType[];

export interface OptionsPolicy {
  /** Explicit opt-in (e.g. for an admin role): permit credentials/tokens embedded in layer URLs. */
  allowUrlCredentials?: boolean;
}

export const getOptionsSchema = (
  type: ExternalLayerType,
  { allowUrlCredentials = false }: OptionsPolicy = {}
): ZodTypeAny => {
  const schema = buildRegistry(allowUrlCredentials)[type];
  if (schema === undefined) {
    throw new Error(`No options schema for imagery protocol "${type}" yet`);
  }
  return schema;
};

/**
 * `full`: every option, mandatory ones required.
 * `optional`: only the non-mandatory options (the mandatory ones, e.g. url/layer, are managed outside the editor and rejected inside it).
 * `mandatory`: only the mandatory options (all required); the optional ones are managed outside the editor and rejected inside it.
 */
type SchemaMode = 'full' | 'optional' | 'mandatory';

type JsonSchemaObject = { properties?: Record<string, unknown>; required?: string[] } & Record<
  string,
  unknown
>;

const fullJsonSchema = (type: ExternalLayerType, policy?: OptionsPolicy): JsonSchemaObject =>
  zodToJsonSchema(getOptionsSchema(type, policy), {
    target: 'jsonSchema7',
    $refStrategy: 'none',
  }) as JsonSchemaObject;

/** JSON Schema (full mode) of the options of the given link type; the source for form generation. */
export const getFullOptionsJsonSchema = (
  type: ExternalLayerType,
  policy?: OptionsPolicy
): JsonSchemaObject => fullJsonSchema(type, policy);

/** Names of the mandatory options, derived from the schema (never hand-maintained). */
export const getMandatoryKeys = (type: ExternalLayerType): string[] =>
  fullJsonSchema(type).required ?? [];

/** Names of the options an editor in the given mode shows. */
export const getModeKeys = (type: ExternalLayerType, mode: SchemaMode): string[] => {
  const properties = Object.keys(fullJsonSchema(type).properties ?? {});
  const mandatory = new Set(getMandatoryKeys(type));
  return mode === 'full'
    ? properties
    : properties.filter((key) => (mode === 'mandatory' ? mandatory.has(key) : !mandatory.has(key)));
};

/**
 * Zod schema of only the options of the given mode's group, on their own: every registered schema wraps its
 * cross-field refinements in `ZodEffects`, which this unwraps and `pick`s from, so a half can be validated
 * without requiring the other half's keys or running refinements that span both groups.
 */
export const getOptionsSchemaByMode = (
  type: ExternalLayerType,
  mode: Exclude<SchemaMode, 'full'>,
  policy?: OptionsPolicy
): ZodTypeAny => {
  const fullSchema = getOptionsSchema(type, policy) as ZodEffects<ZodObject<ZodRawShape>>;
  const mask = Object.fromEntries(getModeKeys(type, mode).map((key) => [key, true] as const));
  return fullSchema.innerType().pick(mask);
};

/**
 * Plain JSON Schema (draft-07) of the options of the given link type, in the requested mode.
 * `mandatory`/`optional` are derived from `getOptionsSchemaByMode`, so each is "required"/"additionalProperties"
 * correctly on its own (no separate mandatory-keys bookkeeping here): whatever `pick` keeps required, is required.
 */
export const getOptionsJsonSchema = (
  type: ExternalLayerType,
  policy?: OptionsPolicy,
  mode: SchemaMode = 'full'
): Record<string, unknown> => {
  if (mode === 'full') {
    return fullJsonSchema(type, policy);
  }
  return zodToJsonSchema(getOptionsSchemaByMode(type, mode, policy), {
    target: 'jsonSchema7',
    $refStrategy: 'none',
  }) as Record<string, unknown>;
};

/** The part of `options` an editor in the given mode shows. */
export const pickOptionsByMode = (
  type: ExternalLayerType,
  options: Record<string, unknown>,
  mode: SchemaMode
): Record<string, unknown> => {
  const keys = new Set(getModeKeys(type, mode));
  return Object.fromEntries(Object.entries(options).filter(([key]) => keys.has(key)));
};

export const getMonacoSchemaEntry = (
  type: ExternalLayerType,
  policy?: OptionsPolicy,
  mode: SchemaMode = 'full'
) => ({
  uri: `inmemory://schemas/external-layer/${type}.${mode}.schema.json`,
  fileMatch: [`inmemory://models/external-layer/${type}.${mode}.json`],
  schema: getOptionsJsonSchema(type, policy, mode),
});
