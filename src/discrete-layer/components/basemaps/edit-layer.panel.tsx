import React from 'react';
import { observer } from 'mobx-react';
import { BasemapLayerSourceUnion } from '../../models/BasemapLayerSourceModelSelector';
import { isExternalSource } from '../helpers/basemapLayerUtils';
import { CatalogLayerPanel, CatalogLayerPanelProps } from './catalog/catalog-layer.panel';
import { ExternalLayerPanel } from './external/external-layer.panel';

export type EditLayerPanelProps = CatalogLayerPanelProps;

/**
 * Editing of a basemap layer. A layer is edited in the panel its kind is authored in, which owns its own fields,
 * validation and actions, so the only thing decided here is which of them the layer belongs to.
 */
export const EditLayerPanel: React.FC<EditLayerPanelProps> = observer(
  ({ layer, onLayerUpdated, onClose }) => {
    const source = layer.source as BasemapLayerSourceUnion | undefined;

    return isExternalSource(source) ? (
      <ExternalLayerPanel layer={layer} onClick={onLayerUpdated} onClose={onClose} />
    ) : (
      <CatalogLayerPanel layer={layer} onLayerUpdated={onLayerUpdated} onClose={onClose} />
    );
  }
);
