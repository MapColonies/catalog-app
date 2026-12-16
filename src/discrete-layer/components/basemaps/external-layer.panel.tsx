import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useFormik } from 'formik';
import { useIntl } from 'react-intl';
import { v4 as uuidv4 } from 'uuid';
import * as Yup from 'yup';
import { CollapsibleList, FormattedOption, Select, SimpleListItem } from '@map-colonies/react-core';
import { Box } from '@map-colonies/react-components';
import { FieldLabelComponent } from '../../../common/components/form/field-label';
import { MonacoJSONEditor } from '../../../common/components/monaco';
import { PanelActions } from '../../../common/components/panel-actions/panel-actions';
import CONFIG from '../../../common/config';
import { Mode } from '../../../common/models/mode.enum';
import {
  ExternalLayerType,
  ExtrasPolicy,
  ALL_EXTERNAL_LAYER_TYPES,
  SUPPORTED_EXTERNAL_LAYER_TYPES,
  getMonacoSchemaEntry,
  pickExtrasByMode,
} from '../../../common/schemas/external-layer-extras';
import {
  defaultLabelResolver,
  getMandatoryUiFields,
} from '../../../common/schemas/external-layer-descriptors';
import {
  validateOptionalExtras,
  validateExtras,
} from '../../../common/schemas/external-layer-validation';
import type {
  ExtrasValidationResult,
  ExtrasIssue,
} from '../../../common/schemas/external-layer-validation';
import {
  UiFieldConfig,
  createUiField,
  toEntityDescriptors,
} from '../../../common/ui-descriptors/field';
import { getYupFieldConfig } from '../layer-details/utils';
import { UiDescriptorsTypeName } from '../../../common/ui-descriptors/type';
import { BasemapLayerProps } from '../../models/BasemapLayerModelBase.props';
import { BasemapLayerSourceUnion } from '../../models/BasemapLayerSourceModelSelector';
import { isExternalSource, toExternalLayerSource } from '../helpers/basemapLayerUtils';
import { formatErrors, IError } from '../helpers/errorUtils';
import { EntityFormikHandlers } from '../layer-details/layer-datails-form';
import { LayersDetailsComponent } from '../layer-details/layer-details';
import { BasemapLayerSettings, BasemapLayerSettingsValues } from './basemap-layer-settings';
import { ErrorPresentor } from '../error/error-presentor';

import './external-layer.panel.css';

/**
 * The form is flat: every field is addressed by its own name, whether it is an extra of the protocol, generated
 * from its schema, or one of the layer's own fields, which no protocol declares. What the extras schema calls
 * mandatory is what gets validated as extras - the layer's own values are dropped before that validation - so the
 * layer's own fields must not be named after an extra of any supported protocol.
 */
const NAME_FIELD = 'name';
const NAME_LABEL_ID = 'basemap.external-layer.name';
const TYPE_LABEL_ID = 'basemap.external-layer.type';
const ADVANCED_OPTIONS_LABEL_ID = 'basemap.external-layer.advanced-options';

const EMPTY_OPTIONAL_TEXT = '{}';
const JSON_INDENT = 2;
const DEFAULT_OPACITY = 1;

/** This panel is the only place external layers are authored, and an external layer may carry its credentials in its URL. */
const EXTRAS_POLICY: ExtrasPolicy = { allowUrlCredentials: false };

const TYPE_OPTIONS: FormattedOption[] = ALL_EXTERNAL_LAYER_TYPES.map((protocol) => {
  const isSupported = SUPPORTED_EXTERNAL_LAYER_TYPES.includes(protocol);
  return { label: protocol, value: protocol, disabled: !isSupported };
});

/** Fields of the form that are the layer's own, not extras of a protocol; they come first in the form. */
const OWN_UI_FIELDS: UiFieldConfig[] = [createUiField(NAME_FIELD, 'string', 0, NAME_LABEL_ID)];

/** The form behind the panel: one entry per field, each a string, since every input of it is a text input. */
type ExternalLayerFormValues = Record<string, string>;

interface ExternalLayerPanelProps {
  onClick: (basemapLayer: BasemapLayerProps) => void;
  onClose: () => void;
  layer?: BasemapLayerProps;
}

/**
 * What the layer already holds, flat, as the form addresses it: its extras are one flat object, and `url` is one
 * of them, next to the layer's own fields.
 */
const getLayerValues = (layer?: BasemapLayerProps): Record<string, unknown> => {
  const source = layer?.source as BasemapLayerSourceUnion | undefined;
  const details = isExternalSource(source) ? source.details : undefined;
  const { name, url, extras } = details ?? {};
  return { ...((extras ?? {}) as Record<string, unknown>), url, [NAME_FIELD]: name };
};

const getLayerType = (layer?: BasemapLayerProps): ExternalLayerType => {
  const source = layer?.source as BasemapLayerSourceUnion | undefined;
  const protocol = isExternalSource(source)
    ? (source.details?.protocol as ExternalLayerType)
    : undefined;
  const type = SUPPORTED_EXTERNAL_LAYER_TYPES.includes(protocol as ExternalLayerType)
    ? (protocol as ExternalLayerType)
    : SUPPORTED_EXTERNAL_LAYER_TYPES[0];
  return type;
};

/** Every field of the form for a protocol: the layer's own, then the mandatory extras of the protocol. */
const getFormFields = (type: ExternalLayerType): UiFieldConfig[] => {
  const extrasFields = getMandatoryUiFields(
    type,
    EXTRAS_POLICY,
    defaultLabelResolver,
    OWN_UI_FIELDS.length
  );
  return [...OWN_UI_FIELDS, ...extrasFields];
};

/**
 * Values of the form: what `values` already holds for a field, else what the field itself defaults to. The fields
 * are the form, so they are the only list of it this needs, and a value that no field of them carries is dropped
 * (inputs are controlled, hence a value for every field, never `undefined`).
 */
const toFormValues = (
  fields: UiFieldConfig[],
  values: Record<string, unknown> = {}
): ExternalLayerFormValues => {
  const formValues = Object.fromEntries(
    fields.map((field) => {
      const key = field.fieldName as string;
      const value = values[key] ?? field.default;
      return [key, value === undefined || value === null ? '' : String(value)];
    })
  );
  return formValues;
};

/** The values the extras schema knows: the mandatory extras of the protocol, without the layer's own fields. */
const toMandatoryExtrasValues = (
  type: ExternalLayerType,
  values: ExternalLayerFormValues
): Record<string, unknown> => {
  const extrasValues = pickExtrasByMode(type, values, 'mandatory');
  return extrasValues;
};

const toOptionalText = (type: ExternalLayerType, extras: Record<string, unknown>): string => {
  const optional = pickExtrasByMode(type, extras, 'optional');
  const text = JSON.stringify(optional, null, JSON_INDENT);
  return text;
};

/**
 * Authoring panel of an EXTERNAL basemap layer, for both a new layer and an existing one (`layer`):
 * its protocol and name, the mandatory extras of the protocol as input components (generated from the extras schema
 * through an entity descriptor), the remaining extras as JSON in a collapsible Monaco editor restricted to the
 * `optional` schema mode, and the layer's display settings.
 * Every field issue is reported in `PanelActions`; the issues of the JSON editor stay next to the editor.
 */
export const ExternalLayerPanel: React.FC<ExternalLayerPanelProps> = ({
  onClick,
  onClose,
  layer,
}) => {
  const intl = useIntl();
  const [type, setType] = useState<ExternalLayerType>(() => {
    return getLayerType(layer);
  });
  const [optionalText, setOptionalText] = useState<string>(() => {
    return layer === undefined
      ? EMPTY_OPTIONAL_TEXT
      : toOptionalText(getLayerType(layer), getLayerValues(layer));
  });
  const [settings, setSettings] = useState<BasemapLayerSettingsValues>({
    opacity: layer?.opacity ?? DEFAULT_OPACITY,
    shouldBeUsedInModelDraping: layer?.shouldBeUsedInModelDraping ?? false,
  });
  const [settingsErrors, setSettingsErrors] = useState<IError[]>([]);

  const formFields = useMemo(() => {
    return getFormFields(type);
  }, [type]);
  const descriptors = useMemo(() => {
    return toEntityDescriptors(formFields);
  }, [formFields]);

  const monacoSchema = useMemo(() => {
    return getMonacoSchemaEntry(type, EXTRAS_POLICY, 'optional');
  }, [type]);

  const yupValidationSchema = useMemo(() => {
    const shape: Record<string, any> = {};
    formFields.forEach((field) => {
      shape[field.fieldName as string] = getYupFieldConfig(field as any, intl);
    });
    return Yup.object().shape(shape);
  }, [formFields, intl]);

  const formik = useFormik<ExternalLayerFormValues>({
    initialValues: toFormValues(formFields, getLayerValues(layer)),
    validationSchema: yupValidationSchema,
    validateOnBlur: true,
    onSubmit: (): void => undefined,
  });

  const [saveValidation, setSaveValidation] = useState<ExtrasValidationResult | null>(null);
  const [editorIssues, setEditorIssues] = useState<ExtrasIssue[]>([]);

  // A save validation only describes the values it ran on, so any edit to either half of the form makes it stale.
  useEffect(() => {
    setSaveValidation(null);
  }, [formik.values, optionalText]);

  const handleEditorBlur = useCallback((): void => {
    const result = validateOptionalExtras(type, optionalText, EXTRAS_POLICY);
    setEditorIssues(result.editorIssues);
  }, [type, optionalText]);

  const displayedFieldIssues = useMemo(() => {
    const errorMessages = Object.entries(formik.errors).flatMap(([fieldName, message]) => {
      const isShown =
        formik.touched[fieldName] === true && typeof message === 'string' && message !== '';
      return isShown ? [message as string] : [];
    });

    return formatErrors(intl, errorMessages);
  }, [formik.errors, formik.touched, intl]);

  const displayedPhase2FieldIssues = useMemo(() => {
    if (!saveValidation?.fieldIssues || Object.keys(saveValidation.fieldIssues).length === 0) {
      return [];
    }

    const errorMessages: string[] = Object.entries(saveValidation.fieldIssues).map(
      ([key, message]) => {
        return message;
      }
    );

    return formatErrors(intl, errorMessages);
  }, [saveValidation?.fieldIssues, intl]);

  const displayedEditorIssues = useMemo(() => {
    if (editorIssues.length === 0) {
      return [];
    }

    const errorMessages = editorIssues.map(({ path, message }) => {
      return message;
    });

    return formatErrors(intl, errorMessages);
  }, [editorIssues, intl]);

  const handleTypeChange = (nextType: ExternalLayerType): void => {
    if (!SUPPORTED_EXTERNAL_LAYER_TYPES.includes(nextType)) {
      return;
    }
    setType(nextType);
    setOptionalText(EMPTY_OPTIONAL_TEXT);
    setEditorIssues([]);
    void formik.setValues(toFormValues(getFormFields(nextType), formik.values));
  };

  const handleSave = (): void => {
    const finalValidation = validateExtras(
      type,
      toMandatoryExtrasValues(type, formik.values),
      optionalText,
      EXTRAS_POLICY
    );
    setSaveValidation(finalValidation);
    setEditorIssues(finalValidation.editorIssues);

    if (!finalValidation.valid) {
      return;
    }

    onClick({
      id: layer?.id ?? uuidv4(),
      order: layer?.order,
      ...settings,
      source: toExternalLayerSource(type, formik.values[NAME_FIELD].trim(), finalValidation.extras),
    });
    onClose();
  };

  const hasEditorIssues = editorIssues.length > 0;
  const labelLengthStyle = (
    CONFIG.NUMBER_OF_CHARACTERS_LIMIT
      ? { '--field-label-max-length': `${CONFIG.NUMBER_OF_CHARACTERS_LIMIT}ch` }
      : {}
  ) as React.CSSProperties;

  return (
    <Box id="externalLayerPanel" style={labelLengthStyle}>
      <Box className="externalLayerFields">
        <Box className="externalLayerType">
          <FieldLabelComponent value={TYPE_LABEL_ID} isRequired />
          <Select
            value={type}
            id={TYPE_LABEL_ID}
            options={TYPE_OPTIONS}
            onChange={(e: React.FormEvent<HTMLSelectElement>): void => {
              handleTypeChange(e.currentTarget.value as ExternalLayerType);
            }}
            outlined
            enhanced
            className="externalLayerTypeSelect"
          />
        </Box>
        <LayersDetailsComponent
          entityDescriptors={descriptors}
          layerRecord={{ __typename: UiDescriptorsTypeName }}
          mode={Mode.NEW}
          formik={formik as unknown as EntityFormikHandlers}
          enableMapPreview={false}
          showFiedlsCategory={false}
          intl={intl}
        />
        <CollapsibleList
          className={`externalLayerEditor ${hasEditorIssues ? 'externalLayerEditorInvalid' : ''}`}
          handle={
            <SimpleListItem
              text={intl.formatMessage({ id: ADVANCED_OPTIONS_LABEL_ID })}
              metaIcon="chevron_right"
            />
          }
        >
          <Box className="externalLayerEditorBody">
            <MonacoJSONEditor
              schema={monacoSchema.schema}
              modelPath={monacoSchema.fileMatch[0]}
              codeText={optionalText}
              onChange={(value): void => setOptionalText(value)}
              onBlur={handleEditorBlur}
              options={{ automaticLayout: true, minimap: { enabled: false } }}
            />
          </Box>
          <Box className="externalLayerEditorIssuesContainer">
            {hasEditorIssues && <ErrorPresentor errors={displayedEditorIssues} />}
          </Box>
        </CollapsibleList>
      </Box>
      <BasemapLayerSettings values={settings} onChange={setSettings} onErrors={setSettingsErrors} />
      <PanelActions
        errors={[...displayedFieldIssues, ...displayedPhase2FieldIssues, ...settingsErrors]}
        preserveErrorsPlace
        primaryLabelId="general.ok-btn.text"
        isPrimaryDisabled={
          !formik.dirty || Object.keys(formik.errors).length > 0 || editorIssues.length > 0
        }
        onPrimary={handleSave}
        onCancel={onClose}
      />
    </Box>
  );
};
