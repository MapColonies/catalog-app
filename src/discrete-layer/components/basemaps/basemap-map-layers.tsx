import React, { useMemo } from 'react';
import { observer } from 'mobx-react';
import { useStore } from '../../models';
import { BasemapLayerProps } from '../../models/BasemapLayerModelBase.props';
import { useBasemapMapLayers } from './basemap-map-layers.hook';

const NO_LAYERS: BasemapLayerProps[] = [];

/** The map's side of basemap management: it shows the composed basemap, or else the one viewed from the list. */
export const BasemapMapLayers: React.FC = observer(() => {
  const { draft, shownBasemap, layerPreview } = useStore().basemapsStore;
  const storedLayers = draft?.layers ?? shownBasemap?.layers ?? NO_LAYERS;
  // The settings being chosen for a layer are drawn live, before they are applied to it
  const layers = useMemo(
    () =>
      layerPreview === undefined
        ? storedLayers
        : storedLayers.map((layer) =>
            layer.id === layerPreview.layerId ? { ...layer, ...layerPreview.changes } : layer
          ),
    [storedLayers, layerPreview]
  );
  useBasemapMapLayers(layers, draft === undefined ? shownBasemap?.id ?? '' : '');
  return null;
});
