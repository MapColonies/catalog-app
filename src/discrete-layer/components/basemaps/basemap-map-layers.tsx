import React from 'react';
import { observer } from 'mobx-react';
import { useStore } from '../../models';
import { BasemapLayerProps } from '../../models/BasemapLayerModelBase.props';
import { useBasemapMapLayers } from './basemap-map-layers.hook';

const NO_LAYERS: BasemapLayerProps[] = [];

/** The map's side of basemap management: it shows the composed basemap, or else the one viewed from the list. */
export const BasemapMapLayers: React.FC = observer(() => {
  const { draft, shownBasemap } = useStore().basemapsStore;
  const layers = draft?.layers ?? shownBasemap?.layers ?? NO_LAYERS;
  useBasemapMapLayers(layers, draft === undefined ? shownBasemap?.id ?? '' : '');
  return null;
});
