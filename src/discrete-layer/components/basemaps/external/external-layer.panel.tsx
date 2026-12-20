import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useFormik } from 'formik';
import { isEqual } from 'lodash';
import { useIntl } from 'react-intl';
import { v4 as uuidv4 } from 'uuid';
import * as Yup from 'yup';
import { CollapsibleList, Select, SimpleListItem } from '@map-colonies/react-core';
import { Box } from '@map-colonies/react-components';
import { FieldLabelComponent } from '../../../../common/components/form/field-label';
import { MonacoJSONEditor } from '../../../../common/components/monaco';
import { PanelActions } from '../../../../common/components/panel-actions/panel-actions';
import CONFIG from '../../../../common/config';
import { Mode } from '../../../../common/models/mode.enum';
import { ImageryProtocolType } from '../../../../common/models/protocol-type.enum';
import { SUPPORTED_PROTOCOL_TYPES } from '../../../../common/schemas/protocols/protocols.schemas';
import * as protocolSchemaUtils from '../../../../common/schemas/protocols/utils';
import { SchemaIssue } from '../../../../common/schemas/zod/zod.proxy.types';
import { toEntityDescriptors } from '../../../../common/ui-descriptors/field';
import { UiDescriptorsTypeName } from '../../../../common/ui-descriptors/type';
import { BasemapLayerProps } from '../../../models/BasemapLayerModelBase.props';
import { toExternalLayerSource } from '../../helpers/basemapLayerUtils';
import { formatErrors, IError } from '../../helpers/errorUtils';
import { ErrorPresentor } from '../../error/error-presentor';
import { EntityFormikHandlers } from '../../layer-details/layer-datails-form';
import { LayersDetailsComponent } from '../../layer-details/layer-details';
import { getYupFieldConfig } from '../../layer-details/utils';
import { BasemapLayerSettings, BasemapLayerSettingsValues } from '../basemap-layer-settings';
import {
  EMPTY_OPTIONAL_TEXT,
  EXTRAS_POLICY,
  NAME_FIELD,
  TYPE_OPTIONS,
  getExtrasFields,
  getFormFields,
  getLayerType,
  getLayerValues,
  getMonacoSchemaEntry,
  getOwnFields,
  toFormValues,
  toOptionalText,
} from './external-layer.utils';
import { validateExtras, validateOptionalExtras } from './external-layer.validation';
import type { ExtrasValidationResult } from './external-layer.validation';

import './external-layer.panel.css';

const TYPE_LABEL_ID = 'basemap.external-layer.type';
const ADVANCED_OPTIONS_LABEL_ID = 'basemap.external-layer.advanced-options';

const DEFAULT_OPACITY = 1;

interface ExternalLayerPanelProps {
  onSave: (basemapLayer: BasemapLayerProps) => void;
  onClose: () => void;
  layer?: BasemapLayerProps;
}

export const ExternalLayerPanel: React.FC<ExternalLayerPanelProps> = ({
  onSave,
  onClose,
  layer,
}) => {
  const intl = useIntl();
  const initialState = useMemo(() => {
    const layerType = getLayerType(layer);
    return {
      type: layerType,
      optionalText:
        layer === undefined
          ? EMPTY_OPTIONAL_TEXT
          : toOptionalText(layerType, getLayerValues(layer)),
      settings: {
        opacity: layer?.opacity ?? DEFAULT_OPACITY,
        shouldBeUsedInModelDraping: layer?.shouldBeUsedInModelDraping ?? false,
      },
    };
  }, [layer]);

  const [type, setType] = useState<ImageryProtocolType>(initialState.type);
  const [optionalText, setOptionalText] = useState<string>(initialState.optionalText);
  const [settings, setSettings] = useState<BasemapLayerSettingsValues>(initialState.settings);
  const [settingsErrors, setSettingsErrors] = useState<IError[]>([]);
  const [saveValidation, setSaveValidation] = useState<ExtrasValidationResult | null>(null);
  const [editorIssues, setEditorIssues] = useState<SchemaIssue[]>([]);

  const formFields = useMemo(() => {
    return getFormFields(type);
  }, [type]);
  const ownDescriptors = useMemo(() => {
    return toEntityDescriptors(getOwnFields());
  }, []);
  const extrasDescriptors = useMemo(() => {
    return toEntityDescriptors(getExtrasFields(type));
  }, [type]);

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

  const formik = useFormik({
    initialValues: toFormValues(formFields, getLayerValues(layer)),
    validationSchema: yupValidationSchema,
    validateOnBlur: true,
    onSubmit: (): void => undefined,
  });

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
    const errorMessages = Object.values(saveValidation?.fieldIssues ?? {});

    return formatErrors(intl, errorMessages);
  }, [saveValidation?.fieldIssues, intl]);

  const displayedEditorIssues = useMemo(() => {
    const errorMessages = editorIssues.map(({ path, message }) => {
      return message;
    });

    return formatErrors(intl, errorMessages);
  }, [editorIssues, intl]);

  const handleTypeChange = (nextType: ImageryProtocolType): void => {
    if (!SUPPORTED_PROTOCOL_TYPES.includes(nextType)) {
      return;
    }
    setType(nextType);
    setOptionalText(EMPTY_OPTIONAL_TEXT);
    setEditorIssues([]);
    formik.resetForm({ values: toFormValues(getFormFields(nextType)) });
  };

  const handleSave = (): void => {
    const finalValidation = validateExtras(
      type,
      protocolSchemaUtils.pickValuesByMode(type, formik.values, 'mandatory'),
      optionalText,
      EXTRAS_POLICY
    );
    setSaveValidation(finalValidation);
    setEditorIssues(finalValidation.editorIssues);

    if (!finalValidation.valid) {
      return;
    }

    onSave({
      id: layer?.id ?? uuidv4(),
      order: layer?.order,
      ...settings,
      source: toExternalLayerSource(type, formik.values[NAME_FIELD].trim(), finalValidation.extras),
    });
    onClose();
  };

  const isFormDirty = (): boolean => {
    const hasChanges =
      formik.dirty ||
      type !== initialState.type ||
      optionalText !== initialState.optionalText ||
      !isEqual(settings, initialState.settings);
    return hasChanges;
  };

  const hasEditorIssues = editorIssues.length > 0;

  const hasFormErrors = (): boolean => {
    const hasErrors = Object.keys(formik.errors).length > 0 || hasEditorIssues;
    return hasErrors;
  };

  const labelLengthStyle = (
    CONFIG.NUMBER_OF_CHARACTERS_LIMIT
      ? { '--field-label-max-length': `${CONFIG.NUMBER_OF_CHARACTERS_LIMIT}ch` }
      : {}
  ) as React.CSSProperties;

  return (
    <Box id="externalLayerPanel" style={labelLengthStyle}>
      <Box className="externalLayerFields">
        <LayersDetailsComponent
          entityDescriptors={ownDescriptors}
          className="detailsFields"
          layerRecord={{ __typename: UiDescriptorsTypeName }}
          mode={Mode.NEW}
          formik={formik as unknown as EntityFormikHandlers}
          enableMapPreview={false}
          showFiedlsCategory={false}
          intl={intl}
        />
        <Box className="externalLayerType">
          <FieldLabelComponent
            value={TYPE_LABEL_ID}
            isRequired
            customClassName="externalLayerTypeLabel"
          />
          <Box className="externalLayerTypeValue">
            <Select
              value={type}
              id={TYPE_LABEL_ID}
              options={TYPE_OPTIONS}
              onChange={(e: React.FormEvent<HTMLSelectElement>): void => {
                handleTypeChange(e.currentTarget.value as ImageryProtocolType);
              }}
              outlined
              enhanced
              className="externalLayerTypeSelect"
            />
          </Box>
        </Box>
        <LayersDetailsComponent
          entityDescriptors={extrasDescriptors}
          className="detailsFields externalLayerExtras"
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
        <BasemapLayerSettings
          values={settings}
          onChange={setSettings}
          onErrors={setSettingsErrors}
        />
      </Box>
      <PanelActions
        errors={[...displayedFieldIssues, ...displayedPhase2FieldIssues, ...settingsErrors]}
        preserveErrorsPlace
        primaryLabelId="general.ok-btn.text"
        isPrimaryDisabled={!isFormDirty() || hasFormErrors()}
        onPrimary={handleSave}
        onCancel={onClose}
      />
    </Box>
  );
};
