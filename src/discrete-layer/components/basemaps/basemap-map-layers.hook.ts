import { useCallback } from 'react';
import { Mode } from '../../../common/models/mode.enum';
import { BasemapLayerProps } from '../../models/BasemapLayerModelBase.props';
import { useMapViewer } from '../map-container/cesium-map-viewer.bridge';
import { addBasemapLayerToMap } from './basemap-map-layers.utils';

export const useBasemapMapLayers = (): {
  addLayers: (basemapLayers: BasemapLayerProps[], mode: Mode, parentBasemapId?: string) => string[];
  removeLayer: (layerId: string) => void;
} => {
  const mapViewer = useMapViewer();

  // Returns the ids of the layers that were added to the map.
  const addLayers = useCallback(
    (basemapLayers: BasemapLayerProps[], mode: Mode, parentBasemapId?: string): string[] => {
      const layersManager = mapViewer?.layersManager;
      if (layersManager === undefined) {
        return [];
      }
      return [...basemapLayers]
        .sort((l1, l2) => (l1.order ?? 0) - (l2.order ?? 0))
        .map((basemapLayer) => {
          return addBasemapLayerToMap(layersManager, basemapLayer, mode, parentBasemapId);
        })
        .filter((layerId): layerId is string => {
          return layerId !== undefined;
        });
    },
    [mapViewer]
  );

  const removeLayer = useCallback(
    (layerId: string): void => {
      mapViewer?.layersManager?.removeLayer(layerId);
    },
    [mapViewer]
  );

  return { addLayers, removeLayer };
};
