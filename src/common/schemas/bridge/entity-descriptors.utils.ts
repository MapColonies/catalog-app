/**
 * Bridge between what a schema states about its fields (`common/schemas/zod/zod.proxy.types`) and the entity
 * descriptors the app renders forms from (`LayersDetailsComponent`): a field a schema declares becomes a
 * `UiDescriptors` field, labelled and constrained from that same schema, so a schema that gains a field, a default
 * or a constraint needs no change at the call site. Nothing here knows which schema, or which feature, it is for.
 */
import type { ValidationConfigModelType } from '../../../discrete-layer/models';
// Straight from the enum modules: the models barrel pulls in the root store, and with it `window._env_`.
import { DateGranularityType } from '../../../discrete-layer/models/DateGranularityTypeEnum';
import { ValidationValueType } from '../../../discrete-layer/models/ValidationValueTypeEnum';
import { SchemaDateKind, SchemaFieldKind, SchemaFieldSpec } from '../zod/zod.proxy.types';
import { UiFieldConfig, UiFieldType, createUiField } from '../../ui-descriptors/field';

/** The i18n id of a field's label, by the key the schema declares it under. */
export type LabelResolver = (key: string) => string;

/**
 * The input component a field of this kind asks for, or `undefined` for a kind no input covers: a boolean, an enum
 * or an object is not made into a field, it is edited wherever the rest of the values are.
 */
export const toUiFieldType = (kind: SchemaFieldKind): UiFieldType | undefined => {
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

/**
 * The constraints of one field as an entity descriptor carries them: one `ValidationConfig` per constraint, because
 * `getValidationType` reads the first key of an entry that is not null. Every other constraint key is set to `null`
 * rather than left out, since the consumers test against `null` (`FormInputTextFieldComponent` reads `min`/`max`,
 * the info tooltip reads the rest). No `errorMsgCode` is invented here: these fields are validated by their own
 * schema, not by the vest rules that would read it.
 */
export function toFieldValidationConfigs(spec: SchemaFieldSpec): ValidationConfigModelType[] {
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

/**
 * Everything one field's spec states about it: the plain properties flat on the field, the constraints in its
 * `validation`.
 */
export function toUiFieldProperties(spec: SchemaFieldSpec): Partial<UiFieldConfig> {
  const validation = toFieldValidationConfigs(spec);
  return {
    isRequired: spec.isRequired,
    dateGranularity: toDateGranularity(spec.dateKind),
    default: spec.default,
    validation: validation.length > 0 ? validation : null,
  };
}

/**
 * Fields of a form, from what the schema states about each one. Every field carries the i18n id of its key as its
 * `label`, so the form and any error reported for one of its fields can be shown translated, and the constraints
 * of its key, so an input can enforce and explain them. A key no input covers is left out.
 */
export const toUiFields = (
  specs: Array<[string, SchemaFieldSpec]>,
  labelOf: LabelResolver,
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
