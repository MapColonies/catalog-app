/**
 * What the external layer panel needs of an imagery protocol, in its own terms: the policy its extras are judged
 * under, the labels of those extras, the fields of the mandatory ones, the schema its JSON editor is restricted to,
 * and the protocols it offers. Everything protocol-generic is in `common/schemas/protocols`.
 */
import { FormattedOption } from '@map-colonies/react-core';
import { BasemapLayerProps } from '../../../models/BasemapLayerModelBase.props';
import { BasemapLayerSourceUnion } from '../../../models/BasemapLayerSourceModelSelector';
import { isExternalSource } from '../../helpers/basemapLayerUtils';
import { formatJson } from '../../../../common/components/monaco/monaco.utils';
import { ImageryProtocolType } from '../../../../common/models/protocol-type.enum';
import {
  ALL_PROTOCOL_TYPES,
  ProtocolSchemaPolicy,
  SUPPORTED_PROTOCOL_TYPES,
} from '../../../../common/schemas/protocols/protocols.schemas';
import * as protocolSchemaUtils from '../../../../common/schemas/protocols/utils';
import * as zodSchemaUtils from '../../../../common/schemas/zod/utils';
import { UiFieldConfig, createUiField } from '../../../../common/ui-descriptors/field';
import { toUiFields } from '../../../../common/schemas/bridge/entity-descriptors.utils';

/** This panel is the only place external layers are authored, and an external layer may carry its credentials in its URL. */
export const EXTRAS_POLICY: ProtocolSchemaPolicy = { allowUrlCredentials: true };

const defaultLabelResolver = (key: string) => {
  return `basemaps.extras.field.${key}`;
};

const getMandatoryUiFields = (
  type: ImageryProtocolType,
  startOrder = 0,
  policy: ProtocolSchemaPolicy = EXTRAS_POLICY,
  labelOf = defaultLabelResolver
): UiFieldConfig[] => {
  const fields = toUiFields(
    protocolSchemaUtils.getMandatoryFieldSpecs(type, policy),
    labelOf,
    startOrder
  );
  return fields;
};

export const getMonacoSchemaEntry = (
  type: ImageryProtocolType,
  policy?: ProtocolSchemaPolicy,
  mode: protocolSchemaUtils.SchemaMode = 'full'
) => ({
  uri: `inmemory://schemas/external-layer/${type}.${mode}.schema.json`,
  fileMatch: [`inmemory://models/external-layer/${type}.${mode}.json`],
  schema: zodSchemaUtils.toJsonSchema(
    protocolSchemaUtils.getProtocolSchemaByMode(type, mode, policy)
  ),
});

export const TYPE_OPTIONS: FormattedOption[] = ALL_PROTOCOL_TYPES.map((protocol) => {
  const isSupported = SUPPORTED_PROTOCOL_TYPES.includes(protocol);
  return { label: protocol, value: protocol, disabled: !isSupported };
});

export const toOptionalText = (
  type: ImageryProtocolType,
  extras: Record<string, unknown>
): string => {
  const optional = protocolSchemaUtils.pickValuesByMode(type, extras, 'optional');
  const text = formatJson(optional);
  return text;
};

export const NAME_FIELD = 'name';
const NAME_LABEL_ID = `basemap.external-layer.${NAME_FIELD}`;

export const EMPTY_OPTIONAL_TEXT = '{}';

export const getLayerValues = (layer?: BasemapLayerProps): Record<string, unknown> => {
  const source = layer?.source as BasemapLayerSourceUnion | undefined;
  const details = isExternalSource(source) ? source.details : undefined;
  const { name, url, extras } = details ?? {};
  return { ...((extras ?? {}) as Record<string, unknown>), url, [NAME_FIELD]: name };
};

export const getLayerType = (layer?: BasemapLayerProps): ImageryProtocolType => {
  const source = layer?.source as BasemapLayerSourceUnion | undefined;
  const protocol = isExternalSource(source)
    ? (source.details?.protocol as ImageryProtocolType)
    : undefined;
  const type = SUPPORTED_PROTOCOL_TYPES.includes(protocol as ImageryProtocolType)
    ? (protocol as ImageryProtocolType)
    : SUPPORTED_PROTOCOL_TYPES[0];
  return type;
};

export const getOwnFields = (): UiFieldConfig[] => {
  return [createUiField(NAME_FIELD, 'string', 0, NAME_LABEL_ID)];
};

export const getExtrasFields = (type: ImageryProtocolType): UiFieldConfig[] => {
  const protocolOrder = getOwnFields().length;
  return getMandatoryUiFields(type, protocolOrder + 1);
};

export const getFormFields = (type: ImageryProtocolType): UiFieldConfig[] => {
  return [...getOwnFields(), ...getExtrasFields(type)];
};

export const toFormValues = (
  fields: UiFieldConfig[],
  values: Record<string, unknown> = {}
): Record<string, string> => {
  const formValues = Object.fromEntries(
    fields.map((field) => {
      const key = field.fieldName as string;
      const value = values[key] ?? field.default;
      return [key, value === undefined || value === null ? '' : String(value)];
    })
  );
  return formValues;
};
