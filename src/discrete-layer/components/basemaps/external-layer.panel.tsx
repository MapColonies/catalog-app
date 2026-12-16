import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useFormik } from 'formik';
import { useIntl } from 'react-intl';
import { omit } from 'lodash';
import { v4 as uuidv4 } from 'uuid';
import * as Yup from 'yup';
import { CollapsibleList, Select, SimpleListItem } from '@map-colonies/react-core';
import { Box } from '@map-colonies/react-components';
import { FieldLabelComponent } from '../../../common/components/form/field-label';
import { MonacoJSONEditor } from '../../../common/components/monaco';
import { PanelActions } from '../../../common/components/panel-actions/panel-actions';
import CONFIG from '../../../common/config';
import { Mode } from '../../../common/models/mode.enum';
import {
  ExternalLayerType,
  OptionsPolicy,
  SUPPORTED_EXTERNAL_LAYER_TYPES,
  getMonacoSchemaEntry,
  pickOptionsByMode,
} from '../../../common/schemas/external-layer-options';
import {
  defaultLabelResolver,
  getMandatoryUiFields,
} from '../../../common/schemas/external-layer-descriptors';
import {
  getMandatoryInitialValues,
  validateOptionalOptions,
  validateOptionsForm,
} from '../../../common/schemas/external-layer-validation';
import type {
  OptionsFormResult,
  OptionsIssue,
} from '../../../common/schemas/external-layer-validation';
import { createUiField, toEntityDescriptors } from '../../../common/ui-descriptors/field';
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

/** The layer's own name, not an option: kept under a key no options schema can declare, so the two never collide. */
const NAME_FIELD = 'basemapLayerName';
const NAME_LABEL_ID = 'basemap.external-layer.name';
const TYPE_LABEL_ID = 'basemap.external-layer.type';
const ADVANCED_OPTIONS_LABEL_ID = 'basemap.external-layer.advanced-options';

const EMPTY_OPTIONAL_TEXT = '{}';
const JSON_INDENT = 2;
const DEFAULT_OPACITY = 1;
const FIRST_OPTION_ORDER = 1;

/** This panel is the only place external layers are authored, and an external layer may carry its credentials in its URL. */
const OPTIONS_POLICY: OptionsPolicy = { allowUrlCredentials: false };

interface ExternalLayerPanelProps {
  onClick: (basemapLayer: BasemapLayerProps) => void;
  onClose: () => void;
  layer?: BasemapLayerProps;
}

/** The options of an external layer as one flat object: `url` is a field of the details, the rest live in `extras`. */
const getLayerOptions = (layer?: BasemapLayerProps): Record<string, unknown> => {
  const source = layer?.source as BasemapLayerSourceUnion | undefined;
  if (!isExternalSource(source)) {
    return {};
  }
  const { url, extras } = source.details ?? {};
  const options = { ...((extras ?? {}) as Record<string, unknown>), url };
  return options;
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

const getLayerName = (layer?: BasemapLayerProps): string => {
  const source = layer?.source as BasemapLayerSourceUnion | undefined;
  const name = isExternalSource(source) ? source.details?.name ?? '' : '';
  return name;
};

/** Form values of the mandatory options of `type`, taken from `options` where it has them (inputs are controlled, so no `undefined`). */
const toFormValues = (
  type: ExternalLayerType,
  name: string,
  options: Record<string, unknown>
): Record<string, unknown> => {
  const values: Record<string, unknown> = getMandatoryInitialValues(type, OPTIONS_POLICY);
  Object.entries(pickOptionsByMode(type, options, 'mandatory')).forEach(([key, value]) => {
    if (key in values) {
      values[key] = value === undefined || value === null ? '' : String(value);
    }
  });
  return { ...values, [NAME_FIELD]: name };
};

const toOptionalText = (type: ExternalLayerType, options: Record<string, unknown>): string => {
  const optional = pickOptionsByMode(type, options, 'optional');
  const text = JSON.stringify(optional, null, JSON_INDENT);
  return text;
};

/**
 * Authoring panel of an EXTERNAL basemap layer, for both a new layer and an existing one (`layer`):
 * its protocol and name, the mandatory options of the protocol as input components (generated from the options schema
 * through an entity descriptor), the remaining options as JSON in a collapsible Monaco editor restricted to the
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
      : toOptionalText(getLayerType(layer), getLayerOptions(layer));
  });
  const [settings, setSettings] = useState<BasemapLayerSettingsValues>({
    opacity: layer?.opacity ?? DEFAULT_OPACITY,
    shouldBeUsedInModelDraping: layer?.shouldBeUsedInModelDraping ?? false,
  });
  const [settingsErrors, setSettingsErrors] = useState<IError[]>([]);

  const optionUiFields = useMemo(() => {
    return getMandatoryUiFields(type, OPTIONS_POLICY, defaultLabelResolver, FIRST_OPTION_ORDER);
  }, [type]);
  const nameUiField = useMemo(() => {
    return createUiField(NAME_FIELD, 'string', 0, NAME_LABEL_ID);
  }, []);
  const descriptors = useMemo(() => {
    return toEntityDescriptors([nameUiField, ...optionUiFields]);
  }, [nameUiField, optionUiFields]);

  const monacoSchema = useMemo(() => {
    return getMonacoSchemaEntry(type, OPTIONS_POLICY, 'optional');
  }, [type]);

  const yupValidationSchema = useMemo(() => {
    const schema: Record<string, any> = {};

    [nameUiField, ...optionUiFields].forEach((field) => {
      const fieldName = field.fieldName as string;
      schema[fieldName] = getYupFieldConfig(field as any, intl);
    });

    return Yup.object().shape(schema);
  }, [nameUiField, optionUiFields, intl]);

  const validateLayerOnSave = useCallback(
    (values: Record<string, unknown>): OptionsFormResult => {
      const result = validateOptionsForm(
        type,
        omit(values, NAME_FIELD),
        optionalText,
        OPTIONS_POLICY
      );

      return result;
    },
    [optionalText, type]
  );

  const formik = useFormik<Record<string, unknown>>({
    initialValues: toFormValues(getLayerType(layer), getLayerName(layer), getLayerOptions(layer)),
    validationSchema: yupValidationSchema,
    validateOnBlur: true,
    onSubmit: (): void => undefined,
  });

  const [saveValidation, setSaveValidation] = useState<OptionsFormResult | null>(null);
  const [editorIssues, setEditorIssues] = useState<OptionsIssue[]>([]);

  // A save validation only describes the values it ran on, so any edit to either half of the form makes it stale.
  useEffect(() => {
    setSaveValidation(null);
  }, [formik.values, optionalText]);

  const handleEditorBlur = useCallback((): void => {
    const result = validateOptionalOptions(type, optionalText, OPTIONS_POLICY);
    setEditorIssues(result.editorIssues);
  }, [type, optionalText]);

  const displayedFieldIssues = useMemo(() => {
    const errorMessages: string[] = [];

    Object.entries(formik.errors).forEach(([key, message]) => {
      const isTouched = formik.touched[key] === true;
      if (!isTouched || !message) {
        return;
      }
      errorMessages.push(message);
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
    const options = omit(formik.values, NAME_FIELD);
    setType(nextType);
    setOptionalText(EMPTY_OPTIONAL_TEXT);
    setEditorIssues([]);
    void formik.setValues(toFormValues(nextType, String(formik.values[NAME_FIELD] ?? ''), options));
  };

  const handleSave = (): void => {
    // Run phase 2 validation (zod schema) before saving
    const finalValidation = validateLayerOnSave(formik.values);
    setSaveValidation(finalValidation);

    if (!finalValidation.valid) {
      return;
    }

    onClick({
      id: layer?.id ?? uuidv4(),
      order: layer?.order,
      ...settings,
      source: toExternalLayerSource(
        type,
        String(formik.values[NAME_FIELD] ?? '').trim(),
        finalValidation.options
      ),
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
            name={TYPE_LABEL_ID}
            options={SUPPORTED_EXTERNAL_LAYER_TYPES}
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
