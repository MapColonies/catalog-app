import React, { useState } from 'react';
import { useFormik } from 'formik';
import { useIntl } from 'react-intl';
import { observer } from 'mobx-react';
import { useTheme } from '@map-colonies/react-core';
import { Box } from '@map-colonies/react-components';
import { PanelActions } from '../../../common/components/panel-actions/panel-actions';
import { Mode } from '../../../common/models/mode.enum';
import { EntityDescriptorModelType } from '../../models';
import { BasemapLayerProps } from '../../models/BasemapLayerModelBase.props';
import { BasemapLayerSourceUnion } from '../../models/BasemapLayerSourceModelSelector';
import { ILayerImage } from '../../models/layerImage';
import { useStore } from '../../models/RootStore';
import { isExternalSource, isResolvedCatalogSource } from '../helpers/basemapLayerUtils';
import { IError } from '../helpers/errorUtils';
import { LayersDetailsComponent } from '../layer-details/layer-details';
import { BasemapLayerSettings, BasemapLayerSettingsValues } from './basemap-layer-settings';
import { ExternalLayerPanel } from './external/external-layer.panel';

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

    const source = layer.source as BasemapLayerSourceUnion | undefined;
    const isExternalLayer = isExternalSource(source);
    const layerRecord = isResolvedCatalogSource(source) ? (source.layer as ILayerImage) : undefined;

    const getDetailsErrorCode = (): string | undefined => {
      return layerRecord === undefined ? 'basemap.edit-layer.error.layer-not-found' : undefined;
    };
    const detailsErrorCode = getDetailsErrorCode();
    const detailsErrors: IError[] =
      detailsErrorCode === undefined ? [] : [{ level: 'error', code: detailsErrorCode }];
    const errors: IError[] = [...detailsErrors, ...settingsErrors];

    // An external layer is edited in the panel it is created in, which owns its own fields and actions.
    return isExternalLayer ? (
      <ExternalLayerPanel layer={layer} onClick={onLayerUpdated} onClose={onClose} />
    ) : (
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
        <PanelActions
          errors={errors}
          preserveErrorsPlace
          primaryLabelId="general.ok-btn.text"
          isPrimaryDisabled={detailsErrorCode !== undefined || !formik.dirty}
          onPrimary={(): void => {
            void formik.submitForm();
          }}
          onCancel={onClose}
        />
      </Box>
    );
  }
);
