import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useFormik } from 'formik';
import { useIntl } from 'react-intl';
import { omit } from 'lodash';
import { v4 as uuidv4 } from 'uuid';
import { CollapsibleList, Select, SimpleListItem } from '@map-colonies/react-core';
import { Box } from '@map-colonies/react-components';
import { FieldLabelComponent } from '../../../common/components/form/field-label';
import { MonacoJSONEditor } from '../../../common/components/monaco';
import { PanelActions } from '../../../common/components/panel-actions/panel-actions';
import CONFIG from '../../../common/config';
import { emphasizeByHTML } from '../../../common/helpers/formatters';
import { Mode } from '../../../common/models/mode.enum';
import {
  ExternalLayerType,
  OptionsPolicy,
  SUPPORTED_EXTERNAL_LAYER_TYPES,
  getMonacoSchemaEntry,
  getOptionsJsonSchema,
  pickOptionsByMode,
} from '../../../common/schemas/external-layer-options';
import {
  createUiField,
  defaultLabelResolver,
  getMandatoryInitialValues,
  getMandatoryUiFields,
  toEntityDescriptors,
  validateOptionsForm,
} from '../../../common/schemas/schema-entity-descriptor';
import type { OptionsFormResult } from '../../../common/schemas/schema-entity-descriptor';
import { UiDescriptorsTypeName } from '../../../common/ui-descriptors/type';
import { BasemapLayerProps } from '../../models/BasemapLayerModelBase.props';
import { BasemapLayerSourceUnion } from '../../models/BasemapLayerSourceModelSelector';
import { isExternalSource, toExternalLayerSource } from '../helpers/basemapLayerUtils';
import { IError } from '../helpers/errorUtils';
import { EntityFormikHandlers } from '../layer-details/layer-datails-form';
import { LayersDetailsComponent } from '../layer-details/layer-details';
import { BasemapLayerSettings, BasemapLayerSettingsValues } from './basemap-layer-settings';

import './external-layer.panel.css';

/** The layer's own name, not an option: kept under a key no options schema can declare, so the two never collide. */
const NAME_FIELD = 'basemapLayerName';
const NAME_REQUIRED_ISSUE = 'required';
const NAME_LABEL_ID = 'basemap.external-layer.name';
const TYPE_LABEL_ID = 'basemap.external-layer.type';
const ADVANCED_OPTIONS_LABEL_ID = 'basemap.external-layer.advanced-options';
const REQUIRED_MESSAGE_ID = 'validation-general.required';

const EMPTY_OPTIONAL_TEXT = '{}';
const JSON_INDENT = 2;
const DEFAULT_OPACITY = 1;
const FIRST_OPTION_ORDER = 1;

/** This panel is the only place external layers are authored, and an external layer may carry its credentials in its URL. */
const OPTIONS_POLICY: OptionsPolicy = { allowUrlCredentials: true };

type ExternalLayerFormValues = Record<string, unknown>;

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
): ExternalLayerFormValues => {
  const values: ExternalLayerFormValues = getMandatoryInitialValues(type, OPTIONS_POLICY);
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

const translateFieldIssues = (
  fieldIssues: Record<string, string>,
  values: ExternalLayerFormValues,
  optionLabels: Record<string, string>,
  translateLabel: (labelId: string) => string,
  requiredMessage: (labelId: string) => string
): Record<string, string> => {
  const translatedIssues: Record<string, string> = {};
  Object.entries(fieldIssues).forEach(([key, message]) => {
    if (key === NAME_FIELD) {
      translatedIssues[key] = requiredMessage(NAME_LABEL_ID);
      return;
    }

    const labelId = optionLabels[key];
    if (labelId === undefined) {
      translatedIssues[key] = `${key}: ${message}`;
      return;
    }

    translatedIssues[key] =
      String(values[key] ?? '').trim() === ''
        ? requiredMessage(labelId)
        : `${translateLabel(labelId)}: ${message}`;
  });
  return translatedIssues;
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

  const optionFields = useMemo(() => {
    return getMandatoryUiFields(type, OPTIONS_POLICY, defaultLabelResolver, FIRST_OPTION_ORDER);
  }, [type]);
  const descriptors = useMemo(() => {
    return toEntityDescriptors([
      createUiField(NAME_FIELD, 'string', 0, NAME_LABEL_ID),
      ...optionFields,
    ]);
  }, [optionFields]);

  const optionLabels = useMemo((): Record<string, string> => {
    return Object.fromEntries(
      optionFields.map((field) => {
        return [field.fieldName as string, field.label as string];
      })
    );
  }, [optionFields]);

  const requiredMessage = useCallback(
    (labelId: string): string => {
      const message = intl.formatMessage(
        { id: REQUIRED_MESSAGE_ID },
        { fieldName: emphasizeByHTML(intl.formatMessage({ id: labelId })) }
      );
      return message;
    },
    [intl]
  );

  // The panel validates itself (below), so formik holds the values and what the user has touched, and nothing else.
  const formik = useFormik<ExternalLayerFormValues>({
    initialValues: toFormValues(getLayerType(layer), getLayerName(layer), getLayerOptions(layer)),
    validateOnChange: false,
    validateOnBlur: false,
    onSubmit: (): void => undefined,
  });

  const optionalSchema = useMemo(() => {
    return getOptionsJsonSchema(type, OPTIONS_POLICY, 'optional');
  }, [type]);
  const modelPath = useMemo(() => {
    return getMonacoSchemaEntry(type, OPTIONS_POLICY, 'optional').fileMatch[0];
  }, [type]);

  /**
   * Both halves of the form go through the schema together. Field issues remain untranslated here; the display-level
   * formatter below translates them for Formik and `PanelActions`.
   */
  const validation = useMemo((): OptionsFormResult => {
    const name = String(formik.values[NAME_FIELD] ?? '').trim();
    const { options, valid, fieldIssues, editorIssues } = validateOptionsForm(
      type,
      omit(formik.values, NAME_FIELD),
      optionalText,
      OPTIONS_POLICY
    );

    const panelFieldIssues = { ...fieldIssues };
    if (name === '') {
      panelFieldIssues[NAME_FIELD] = NAME_REQUIRED_ISSUE;
    }

    return { options, fieldIssues: panelFieldIssues, editorIssues, valid: valid && name !== '' };
  }, [type, formik.values, optionalText]);

  const displayedFieldIssues = useMemo(() => {
    return translateFieldIssues(
      validation.fieldIssues,
      formik.values,
      optionLabels,
      (labelId) => {
        return intl.formatMessage({ id: labelId });
      },
      requiredMessage
    );
  }, [validation.fieldIssues, formik.values, optionLabels, intl, requiredMessage]);

  // The inputs mark themselves from formik's errors (see `uiShowError`), so the validation is mirrored into them.
  useEffect(() => {
    formik.setErrors(displayedFieldIssues);
  }, [displayedFieldIssues]);

  const handleTypeChange = (nextType: ExternalLayerType): void => {
    const options = omit(formik.values, NAME_FIELD);
    setType(nextType);
    setOptionalText(EMPTY_OPTIONAL_TEXT);
    void formik.setValues(toFormValues(nextType, String(formik.values[NAME_FIELD] ?? ''), options));
  };

  const handleSave = (): void => {
    onClick({
      id: layer?.id ?? uuidv4(),
      order: layer?.order,
      ...settings,
      source: toExternalLayerSource(
        type,
        String(formik.values[NAME_FIELD] ?? '').trim(),
        validation.options
      ),
    });
    onClose();
  };

  // Nothing is reported on a pristine form: a field reports once it was left (blur) or has a value.
  const reportedErrors: IError[] = Object.entries(displayedFieldIssues)
    .filter(([key]) => {
      const isReported =
        formik.touched[key] === true || String(formik.values[key] ?? '').trim() !== '';
      return isReported;
    })
    .map(([, message]) => {
      return { level: 'error', errText: message } as IError;
    });

  const hasEditorIssues = validation.editorIssues.length > 0;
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
      </Box>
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
            schema={optionalSchema}
            modelPath={modelPath}
            codeText={optionalText}
            onChange={(value): void => setOptionalText(value)}
            options={{ automaticLayout: true, minimap: { enabled: false } }}
          />
        </Box>
        {hasEditorIssues && (
          // Issues of the JSON editor are reported by the schema itself, in its own wording, and stay untranslated.
          <ul className="externalLayerEditorIssues">
            {validation.editorIssues.map(({ path, message }) => {
              return <li key={`${path}:${message}`}>{path ? `${path}: ${message}` : message}</li>;
            })}
          </ul>
        )}
      </CollapsibleList>
      <BasemapLayerSettings values={settings} onChange={setSettings} onErrors={setSettingsErrors} />
      <PanelActions
        errors={[...reportedErrors, ...settingsErrors]}
        preserveErrorsPlace
        primaryLabelId="general.ok-btn.text"
        isPrimaryDisabled={!validation.valid}
        onPrimary={handleSave}
        onCancel={onClose}
      />
    </Box>
  );
};
