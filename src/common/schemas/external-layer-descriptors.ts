/**
 * Bridge between the extras schemas (Zod, from `@map-colonies/react-components/schemas`) and the entity descriptors
 * the app renders forms from (`LayersDetailsComponent`): the mandatory extras of a protocol become `UiDescriptors`
 * fields, labelled and constrained from the same schema, so a new mandatory extra appears in the form without any
 * hand-written field. The remaining extras are not fields at all - they are edited as JSON.
 */
import z from 'zod';
import type { ValidationConfigModelType } from '../../discrete-layer/models';
// Straight from the enum module: the models barrel pulls in the root store, and with it `window._env_`.
import { DateGranularityType } from '../../discrete-layer/models/DateGranularityTypeEnum';
import { ValidationValueType } from '../../discrete-layer/models/ValidationValueTypeEnum';
import { UiFieldConfig, UiFieldType, createUiField } from '../ui-descriptors/field';
import {
  ExternalLayerType,
  ExtrasPolicy,
  getMandatoryKeys,
  getExtrasSchemaByMode,
} from './external-layer-extras';

export type LabelResolver = (extraKey: string) => string;

/** i18n id of the label of an extra; messages live under `basemaps.extras.field.*`. */
export const defaultLabelResolver: LabelResolver = (key) => `basemaps.extras.field.${key}`;

const toUiFieldType = (schema: z.ZodTypeAny | undefined): UiFieldType | undefined => {
  if (schema === undefined) {
    return undefined;
  }
  const unwrapped = unwrap(schema);
  if (unwrapped instanceof z.ZodString) {
    return 'string';
  }
  // boolean/enum/object extras are not part of the mandatory inputs so far: they stay in the JSON editor
  const uiType = unwrapped instanceof z.ZodNumber ? 'number' : undefined;
  return uiType;
};

/** Zod schema of each mandatory extra, by extra name: what its constraints are derived from. */
const getMandatoryShape = (type: ExternalLayerType, policy?: ExtrasPolicy): z.ZodRawShape => {
  const schema = getExtrasSchemaByMode(type, 'mandatory', policy) as z.ZodObject<z.ZodRawShape>;
  return schema.shape;
};

/** Types of the mandatory extras that have an input component, by extra name. */
export const getMandatoryFieldTypes = (
  type: ExternalLayerType,
  policy?: ExtrasPolicy
): Array<[string, UiFieldType]> => {
  const shape = getMandatoryShape(type, policy);
  return getMandatoryKeys(type).flatMap((key) => {
    const uiType = toUiFieldType(shape[key]);
    return uiType ? [[key, uiType] as [string, UiFieldType]] : [];
  });
};

/**
 * Fields of the mandatory extras of the link type. Every field carries the i18n id of its extra as its `label`,
 * so a form built from them, and any error reported for one of them, can be shown translated, and the constraints
 * of its extra (`validation`), derived from the same Zod schema, so an input can enforce and explain them.
 */
export const getMandatoryUiFields = (
  type: ExternalLayerType,
  policy?: ExtrasPolicy,
  labelOf: LabelResolver = defaultLabelResolver,
  startOrder = 0
): UiFieldConfig[] => {
  const shape = getMandatoryShape(type, policy);
  const fields = getMandatoryFieldTypes(type, policy).map(([key, uiType], index) => {
    const schema = shape[key];
    return createUiField(
      key,
      uiType,
      startOrder + index,
      labelOf(key),
      schema === undefined ? {} : toUiFieldProperties(schema)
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

/** `DATE_AND_TIME` for a datetime string, `DATE` for a date-only one; anything else is not a date field. */
const toDateGranularity = (schema: z.ZodTypeAny): DateGranularityType | null => {
  const unwrapped = unwrap(schema);
  if (!(unwrapped instanceof z.ZodString)) {
    return null;
  }
  const kinds = unwrapped._def.checks.map((check) => {
    return check.kind;
  });
  if (kinds.includes('datetime')) {
    return DateGranularityType.DATE_AND_TIME;
  }
  const granularity = kinds.includes('date') ? DateGranularityType.DATE : null;
  return granularity;
};

/** The value the schema falls back to, as the form carries it (a field config's `default` is a string). */
const toDefaultValue = (schema: z.ZodTypeAny): string | null => {
  if (!(schema instanceof z.ZodDefault)) {
    return null;
  }
  const value = (schema._def.defaultValue as () => unknown)();
  const fallback = value === undefined || value === null ? null : String(value);
  return fallback;
};

/**
 * Keys of `ValidationConfig` that carry a constraint, in the order `getValidationType` reads them.
 * `required` is not among them: being required is a property of the field, not one of its constraints,
 * so it is stated once, flat on the field (see `toUiFieldProperties`).
 */
const CONSTRAINT_KEYS = ['pattern', 'min', 'max', 'minLength', 'maxLength'] as const;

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

/**
 * Everything one extra's schema states about its field: the plain properties flat on the field, the constraints in
 * its `validation`. The whole bridge from a Zod type to a `UiDescriptors` field is here, so a schema that gains a
 * default, a date granularity or another constraint needs no change at the call site.
 */
export function toUiFieldProperties(schema: z.ZodTypeAny): Partial<UiFieldConfig> {
  const validation = toFieldValidationConfigs(schema);
  return {
    isRequired: isZodFieldRequired(schema),
    dateGranularity: toDateGranularity(schema),
    default: toDefaultValue(schema),
    validation: validation.length > 0 ? validation : null,
  };
}
