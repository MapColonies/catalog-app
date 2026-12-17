/**
 * What the external layer panel needs of an imagery protocol, in its own terms: the policy its extras are judged
 * under, the labels of those extras, the fields of the mandatory ones, the schema its JSON editor is restricted to,
 * and the protocols it offers. Everything protocol-generic is in `common/schemas/protocols`.
 */
import { FormattedOption } from '@map-colonies/react-core';
import { ImageryProtocolType } from '../../../../common/models/protocol-type.enum';
import {
  ALL_PROTOCOL_TYPES,
  ProtocolSchemaPolicy,
  SUPPORTED_PROTOCOL_TYPES,
} from '../../../../common/schemas/protocols/protocols.schemas';
import {
  SchemaMode,
  getMandatoryFieldSpecs,
  getProtocolSchemaByMode,
} from '../../../../common/schemas/protocols/utils';
import { toJsonSchema } from '../../../../common/schemas/zod/utils';
import { UiFieldConfig } from '../../../../common/ui-descriptors/field';
import {
  LabelResolver,
  toUiFields,
} from '../../../../common/schemas/bridge/entity-descriptors.utils';

/** This panel is the only place external layers are authored, and an external layer may carry its credentials in its URL. */
export const EXTRAS_POLICY: ProtocolSchemaPolicy = { allowUrlCredentials: false };

/** i18n id of the label of an extra; messages live under `basemaps.extras.field.*`. */
export const defaultLabelResolver: LabelResolver = (key) => {
  return `basemaps.extras.field.${key}`;
};

/** The fields of the mandatory extras of a protocol, each stating what its own schema says about it. */
export const getMandatoryUiFields = (
  type: ImageryProtocolType,
  startOrder = 0,
  policy: ProtocolSchemaPolicy = EXTRAS_POLICY,
  labelOf: LabelResolver = defaultLabelResolver
): UiFieldConfig[] => {
  const fields = toUiFields(getMandatoryFieldSpecs(type, policy), labelOf, startOrder);
  return fields;
};

/**
 * The entry Monaco's language service consumes for the extras of a protocol in the given mode: the schema itself,
 * and the uri of the model it applies to. The editor converts a schema of its own, but it cannot know which half
 * of the extras it is editing, nor under which uri.
 */
export const getMonacoSchemaEntry = (
  type: ImageryProtocolType,
  policy?: ProtocolSchemaPolicy,
  mode: SchemaMode = 'full'
) => ({
  uri: `inmemory://schemas/external-layer/${type}.${mode}.schema.json`,
  fileMatch: [`inmemory://models/external-layer/${type}.${mode}.json`],
  schema: toJsonSchema(getProtocolSchemaByMode(type, mode, policy)),
});

/**
 * Options of the protocol select: every imagery protocol is offered, and one whose schema is not available yet is
 * shown but cannot be picked.
 */
export const TYPE_OPTIONS: FormattedOption[] = ALL_PROTOCOL_TYPES.map((protocol) => {
  const isSupported = SUPPORTED_PROTOCOL_TYPES.includes(protocol);
  return { label: protocol, value: protocol, disabled: !isSupported };
});
