/**
 * Bridge between the options schemas (Zod, from `@map-colonies/react-components/schemas`) and the entity descriptors
 * the app renders forms from (`LayersDetailsComponent`): the mandatory options of a protocol become `UiDescriptors`
 * fields, labelled and constrained from the same schema, so a new mandatory option appears in the form without any
 * hand-written field. The remaining options are not fields at all - they are edited as JSON.
 */
import z from 'zod';
import type { ValidationConfigModelType } from '../../discrete-layer/models';
// Straight from the enum module: the models barrel pulls in the root store, and with it `window._env_`.
import { ValidationValueType } from '../../discrete-layer/models/ValidationValueTypeEnum';
import { UiFieldConfig, UiFieldType, createUiField } from '../ui-descriptors/field';
import {
  ExternalLayerType,
  OptionsPolicy,
  getFullOptionsJsonSchema,
  getMandatoryKeys,
  getOptionsSchemaByMode,
} from './external-layer-options';

interface JsonSchemaProperty {
  type?: string | string[];
  description?: string;
}

export type LabelResolver = (optionKey: string) => string;

/** i18n id of the label of an option; messages live under `basemaps.options.field.*`. */
export const defaultLabelResolver: LabelResolver = (key) => `basemaps.options.field.${key}`;

const toUiFieldType = (property: JsonSchemaProperty | undefined): UiFieldType | undefined => {
  const type = Array.isArray(property?.type) ? property?.type[0] : property?.type;
  switch (type) {
    case 'string':
      return 'string';
    case 'number':
    case 'integer':
      return 'number';
    default:
      // boolean/enum/object options are not part of the mandatory inputs so far: they stay in the JSON editor
      return undefined;
  }
};

/** Zod schema of each mandatory option, by option name: what its constraints are derived from. */
const getMandatoryShape = (type: ExternalLayerType, policy?: OptionsPolicy): z.ZodRawShape => {
  const schema = getOptionsSchemaByMode(type, 'mandatory', policy) as z.ZodObject<z.ZodRawShape>;
  return schema.shape;
};

/** Types of the mandatory options that have an input component, by option name. */
export const getMandatoryFieldTypes = (
  type: ExternalLayerType,
  policy?: OptionsPolicy
): Array<[string, UiFieldType]> => {
  const properties = (getFullOptionsJsonSchema(type, policy).properties ?? {}) as Record<
    string,
    JsonSchemaProperty
  >;
  return getMandatoryKeys(type).flatMap((key) => {
    const uiType = toUiFieldType(properties[key]);
    return uiType ? [[key, uiType] as [string, UiFieldType]] : [];
  });
};

/**
 * Fields of the mandatory options of the link type. Every field carries the i18n id of its option as its `label`,
 * so a form built from them, and any error reported for one of them, can be shown translated, and the constraints
 * of its option (`validation`), derived from the same Zod schema, so an input can enforce and explain them.
 */
export const getMandatoryUiFields = (
  type: ExternalLayerType,
  policy?: OptionsPolicy,
  labelOf: LabelResolver = defaultLabelResolver,
  startOrder = 0
): UiFieldConfig[] => {
  const shape = getMandatoryShape(type, policy);
  const fields = getMandatoryFieldTypes(type, policy).map(([key, uiType], index) => {
    const schema = shape[key];
    const validation = schema === undefined ? [] : toFieldValidationConfigs(schema);
    return createUiField(
      key,
      uiType,
      startOrder + index,
      labelOf(key),
      validation.length > 0 ? validation : null
    );
  });
  return fields;
};

function unwrap(schema: z.ZodTypeAny): z.ZodTypeAny {
  let current = schema;
  while (
    current instanceof z.ZodOptional ||
    current instanceof z.ZodNullable ||
    current instanceof z.ZodDefault ||
    current instanceof z.ZodEffects
  ) {
    current =
      current instanceof z.ZodEffects
        ? (current._def.schema as z.ZodTypeAny)
        : (current._def.innerType as z.ZodTypeAny);
  }
  return current;
}

export function isZodFieldRequired(schema: z.ZodTypeAny): boolean {
  if (
    schema instanceof z.ZodOptional ||
    schema instanceof z.ZodNullable ||
    schema instanceof z.ZodDefault
  ) {
    return false;
  }
  if (schema instanceof z.ZodEffects) {
    return isZodFieldRequired(schema._def.schema as z.ZodTypeAny);
  }
  return true;
}

export function deriveZodFieldValidationConstraints(
  schema: z.ZodTypeAny
): Partial<ValidationConfigModelType> {
  const constraints: Partial<ValidationConfigModelType> = {};
  if (isZodFieldRequired(schema)) {
    constraints.required = true;
  }

  const unwrapped = unwrap(schema);
  if (unwrapped instanceof z.ZodNumber) {
    for (const check of unwrapped._def.checks) {
      if (check.kind === 'min') {
        constraints.min = String(check.value);
      } else if (check.kind === 'max') {
        constraints.max = String(check.value);
      }
    }
  } else if (unwrapped instanceof z.ZodString) {
    for (const check of unwrapped._def.checks) {
      if (check.kind === 'min') {
        constraints.minLength = check.value;
      } else if (check.kind === 'max') {
        constraints.maxLength = check.value;
      } else if (check.kind === 'regex') {
        constraints.pattern = check.regex.source;
      }
    }
  }

  return constraints;
}

/** Keys of `ValidationConfig` that carry a constraint, in the order `getValidationType` reads them. */
const CONSTRAINT_KEYS = ['required', 'pattern', 'min', 'max', 'minLength', 'maxLength'] as const;

type ConstraintKey = (typeof CONSTRAINT_KEYS)[number];

/**
 * The constraints of one field as an entity descriptor carries them: one `ValidationConfig` per constraint, because
 * `getValidationType` reads the first key of an entry that is not null. Every other constraint key is set to `null`
 * rather than left out, since the consumers test against `null` (`FormInputTextFieldComponent` reads `min`/`max`,
 * the info tooltip reads the rest). No `errorMsgCode` is invented here: these fields are validated by their own
 * schema, not by the vest rules that would read it.
 */
export function toFieldValidationConfigs(schema: z.ZodTypeAny): ValidationConfigModelType[] {
  const constraints = deriveZodFieldValidationConstraints(schema);
  const configs = CONSTRAINT_KEYS.filter((key: ConstraintKey) => {
    return constraints[key] !== undefined;
  }).map((key: ConstraintKey) => {
    const unset = Object.fromEntries(
      CONSTRAINT_KEYS.map((other: ConstraintKey) => {
        return [other, null];
      })
    );
    return {
      __typename: 'ValidationConfig',
      ...unset,
      [key]: constraints[key],
      valueType: ValidationValueType.VALUE,
      errorMsgTranslation: null,
      json: null,
    };
  });
  // Plain objects, as everywhere a `UiDescriptors` descriptor is built by hand: never mounted as model instances.
  return configs as unknown as ValidationConfigModelType[];
}
