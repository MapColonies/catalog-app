/**
 * Bridge between what a schema states about its fields (`common/schemas/zod/zod.proxy.types`) and the entity
 * descriptors the app renders forms from (`LayersDetailsComponent`): a field a schema declares becomes a
 * `UiDescriptors` field, labelled and constrained from that same schema, so a schema that gains a field, a default
 * or a constraint needs no change at the call site. Nothing here knows which schema, or which feature, it is for.
 */
import type { ValidationConfigModelType } from '../../../discrete-layer/models';
import { DateGranularityType } from '../../../discrete-layer/models/DateGranularityTypeEnum';
import { ValidationValueType } from '../../../discrete-layer/models/ValidationValueTypeEnum';
import { SchemaDateKind, SchemaFieldKind, SchemaFieldSpec } from '../zod/zod.proxy.types';
import { UiFieldConfig, UiFieldType, createUiField } from '../../ui-descriptors/field';

const toUiFieldType = (kind: SchemaFieldKind): UiFieldType | undefined => {
  if (kind === 'string') {
    return 'string';
  }
  const uiType = kind === 'number' ? 'number' : undefined;
  return uiType;
};

const toDateGranularity = (dateKind: SchemaDateKind | null): DateGranularityType | null => {
  if (dateKind === null) {
    return null;
  }
  const granularity =
    dateKind === 'datetime' ? DateGranularityType.DATE_AND_TIME : DateGranularityType.DATE;
  return granularity;
};

/**
 * Keys of `ValidationConfig` that carry a constraint, in the order `getValidationType` reads them.
 * `isRequired` is not among them: being required is a property of the field, not one of its constraints,
 * so it is stated once, flat on the field (see `toUiFieldProperties`).
 */
const CONSTRAINT_KEYS = ['pattern', 'min', 'max', 'minLength', 'maxLength'] as const;

type ConstraintKey = (typeof CONSTRAINT_KEYS)[number];

function toFieldValidationConfigs(spec: SchemaFieldSpec): ValidationConfigModelType[] {
  const configs = CONSTRAINT_KEYS.filter((key: ConstraintKey) => {
    return spec[key] !== undefined;
  }).map((key: ConstraintKey) => {
    const unset = Object.fromEntries(
      CONSTRAINT_KEYS.map((other: ConstraintKey) => {
        return [other, null];
      })
    );
    return {
      __typename: 'ValidationConfig',
      ...unset,
      [key]: spec[key],
      valueType: ValidationValueType.VALUE,
      errorMsgTranslation: null,
      json: null,
    };
  });
  // Plain objects, as everywhere a `UiDescriptors` descriptor is built by hand: never mounted as model instances.
  return configs as unknown as ValidationConfigModelType[];
}

function toUiFieldProperties(spec: SchemaFieldSpec): Partial<UiFieldConfig> {
  const validation = toFieldValidationConfigs(spec);
  return {
    isRequired: spec.isRequired,
    dateGranularity: toDateGranularity(spec.dateKind),
    default: spec.default,
    validation: validation.length > 0 ? validation : null,
  };
}

export const toUiFields = (
  specs: Array<[string, SchemaFieldSpec]>,
  labelOf: (key: string) => string,
  startOrder = 0
): UiFieldConfig[] => {
  const fields = specs.flatMap(([key, spec]) => {
    const uiType = toUiFieldType(spec.kind);
    if (uiType === undefined) {
      return [];
    }
    return [{ key, spec, uiType }];
  });
  return fields.map(({ key, spec, uiType }, index) => {
    return createUiField(key, uiType, startOrder + index, labelOf(key), toUiFieldProperties(spec));
  });
};
