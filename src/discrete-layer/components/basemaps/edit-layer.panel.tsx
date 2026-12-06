import React, { useState } from 'react';
import { useFormik } from 'formik';
import { FormattedMessage, useIntl } from 'react-intl';
import { observer } from 'mobx-react';
import { Button, useTheme } from '@map-colonies/react-core';
import { Box } from '@map-colonies/react-components';
import { Mode } from '../../../common/models/mode.enum';
import { EntityDescriptorModelType } from '../../models';
import { BasemapLayerProps } from '../../models/BasemapLayerModelBase.props';
import { ILayerImage } from '../../models/layerImage';
import { useStore } from '../../models/RootStore';
import { SourceType } from '../../models/SourceTypeEnum';
import { isResolvedCatalogSource } from '../helpers/basemapLayerUtils';
import { IError } from '../helpers/errorUtils';
import { ErrorPresentor } from '../error/error-presentor';
import { LayersDetailsComponent } from '../layer-details/layer-details';
import { BasemapLayerSettings, BasemapLayerSettingsValues } from './basemap-layer-settings';

import './edit-layer.panel.css';

interface EditLayerPanelProps {
  layer: BasemapLayerProps;
  onLayerUpdated: (layer: BasemapLayerProps) => void;
  onClose: () => void;
}

export const EditLayerPanel: React.FC<EditLayerPanelProps> = observer(
  ({ layer, onLayerUpdated, onClose }) => {
    const store = useStore();
    const intl = useIntl();
    const theme = useTheme();
    const [settingsErrors, setSettingsErrors] = useState<IError[]>([]);
    const formik = useFormik<BasemapLayerSettingsValues>({
      initialValues: {
        opacity: layer.opacity ?? 1,
        shouldBeUsedInModelDraping: layer.shouldBeUsedInModelDraping ?? false,
      },
      onSubmit: (values): void => {
        onLayerUpdated({ ...layer, ...values });
        onClose();
      },
    });

    const layerRecord = isResolvedCatalogSource(layer.source)
      ? (layer.source.layer as ILayerImage)
      : undefined;

    const getDetailsErrorCode = (): string | undefined => {
      if (layer.source?.type !== SourceType.CATALOG_RESOURCE) {
        return 'XXX-not-supported-yet-XXX';
      }
      return layerRecord === undefined ? 'basemap.edit-layer.error.layer-not-found' : undefined;
    };
    const detailsErrorCode = getDetailsErrorCode();
    const detailsErrors: IError[] =
      detailsErrorCode === undefined ? [] : [{ level: 'error', code: detailsErrorCode }];
    const errors: IError[] = [...detailsErrors, ...settingsErrors];

    return (
      <Box id="editLayerPanel">
        {detailsErrorCode === undefined && (
          <Box
            className="editLayerDetails"
            style={{ backgroundColor: theme.custom?.GC_ALTERNATIVE_SURFACE as string }}
          >
            <LayersDetailsComponent
              isSearchTab={true}
              className="detailsPanelProductView"
              entityDescriptors={
                store.discreteLayersStore.entityDescriptors as EntityDescriptorModelType[]
              }
              layerRecord={layerRecord}
              isBrief={true}
              mode={Mode.VIEW}
              intl={intl}
            />
          </Box>
        )}
        <Box className="editLayerSettings">
          <BasemapLayerSettings
            values={formik.values}
            onChange={(values): void => {
              void formik.setValues(values);
            }}
            onErrors={setSettingsErrors}
          />
        </Box>
        <Box className="editLayerErrors">
          <ErrorPresentor errors={errors} />
        </Box>
        <Box className="editLayerActions">
          <Button
            raised
            type="button"
            disabled={detailsErrorCode !== undefined || !formik.dirty}
            onClick={(): void => {
              void formik.submitForm();
            }}
          >
            <FormattedMessage id="general.ok-btn.text" />
          </Button>
          <Button type="button" onClick={onClose}>
            <FormattedMessage id="general.cancel-btn.text" />
          </Button>
        </Box>
      </Box>
    );
  }
);
