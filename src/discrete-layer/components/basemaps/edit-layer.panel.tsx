import React, { useState } from 'react';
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
import { LayersDetailsComponent } from '../layer-details/layer-details';
import { BasemapLayerSettings } from './basemap-layer-settings';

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
    const [opacity, setOpacity] = useState<number>(layer.opacity ?? 1);
    const [shouldBeUsedInModelDraping, setShouldBeUsedInModelDraping] = useState<boolean>(
      layer.shouldBeUsedInModelDraping ?? false
    );

    const layerRecord = isResolvedCatalogSource(layer.source)
      ? (layer.source.layer as ILayerImage)
      : undefined;

    const handleSave = (): void => {
      onLayerUpdated({ ...layer, opacity, shouldBeUsedInModelDraping });
      onClose();
    };

    return (
      <Box id="editLayerPanel">
        {layer.source?.type === SourceType.CATALOG_RESOURCE && (
          <Box
            className="editLayerDetails"
            style={{ backgroundColor: theme.custom?.GC_ALTERNATIVE_SURFACE as string }}
          >
            {layerRecord !== undefined && (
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
            )}
          </Box>
        )}
        <Box className="editLayerSettings">
          <BasemapLayerSettings
            opacity={opacity}
            shouldBeUsedInModelDraping={shouldBeUsedInModelDraping}
            onOpacityChange={setOpacity}
            onModelDrapingChange={setShouldBeUsedInModelDraping}
          />
        </Box>
        <Box className="editLayerActions">
          <Button raised type="button" onClick={handleSave}>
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
