import { useEffect, useRef } from 'react';
import { isEqual } from 'lodash';
import { NO_BASEMAP_ID } from '@map-colonies/react-components';
import { sortBasemapLayersByOrder } from '@map-colonies/app-shared/basemap';
import type { ICesiumImageryLayer } from '@map-colonies/react-components';
import { BasemapLayerProps } from '../../models/BasemapLayerModelBase.props';
import { useMapViewer } from '../map-container/cesium-map-viewer.bridge';
import { addBasemapLayerToMap, isSameLayerSource } from './basemap-map-layers.utils';

interface IDrawnLayer {
  layer: BasemapLayerProps;
  parentBasemapId: string;
}

/**
 * Draws basemap management on the map: no base map, only `layers`. The map is never read back for the layers'
 * data, on every change only the difference from what is drawn is applied to it.
 *
 * `parentBasemapId` is the viewed basemap, or empty for the composed one, see `addBasemapLayerToMap`.
 */
export const useBasemapMapLayers = (layers: BasemapLayerProps[], parentBasemapId: string): void => {
  const layersManager = useMapViewer()?.layersManager;
  const drawnRef = useRef(new Map<string, IDrawnLayer>());

  // Declared first, so the base map is removed before anything is drawn
  useEffect(() => {
    const drawn = drawnRef.current;
    const removeBaseMap = (): void => {
      layersManager?.setBaseMapById(NO_BASEMAP_ID);
    };
    removeBaseMap();
    return (): void => {
      drawn.forEach((_, layerId) => layersManager?.removeLayer(layerId));
      drawn.clear();
      removeBaseMap();
    };
  }, [layersManager]);

  useEffect(() => {
    if (layersManager === undefined) {
      return;
    }
    const drawn = drawnRef.current;
    const wanted = sortBasemapLayersByOrder(layers);
    const wantedIds = wanted.map((layer) => layer.id as string);

    drawn.forEach((drawnLayer, layerId) => {
      if (!wantedIds.includes(layerId) || drawnLayer.parentBasemapId !== parentBasemapId) {
        layersManager.removeLayer(layerId);
        drawn.delete(layerId);
      }
    });

    wanted.forEach((layer) => {
      const layerId = layer.id as string;
      const previous = drawn.get(layerId)?.layer;
      // A layer of the map is its imagery provider, which is built from a source: a changed source means a rebuild
      if (previous === undefined || !isSameLayerSource(previous.source, layer.source)) {
        if (previous !== undefined) {
          layersManager.removeLayer(layerId);
          drawn.delete(layerId);
        }
        if (addBasemapLayerToMap(layersManager, layer, parentBasemapId) !== undefined) {
          drawn.set(layerId, { layer, parentBasemapId });
        }
        return;
      }
      if (layer.opacity !== undefined && layer.opacity !== previous.opacity) {
        layersManager.setLayerOpacity(layerId, layer.opacity);
      }
      if (layer.shouldBeUsedInModelDraping !== previous.shouldBeUsedInModelDraping) {
        layersManager.addMetaToLayer(
          { shouldBeUsedInModelDraping: layer.shouldBeUsedInModelDraping },
          (cesiumLayer: ICesiumImageryLayer): boolean => cesiumLayer.meta?.id === layerId
        );
      }
      drawn.set(layerId, { layer, parentBasemapId });
    });

    // Viewed layers are only ever added in order, composed ones may be reordered or rebuilt on top
    if (parentBasemapId === '') {
      const order = wantedIds.filter((layerId) => drawn.has(layerId));
      const mapOrder = layersManager.layerList
        .map((cesiumLayer) => cesiumLayer.meta?.id as string)
        .filter((layerId) => drawn.has(layerId));
      if (!isEqual(order, mapOrder)) {
        try {
          layersManager.setLayersOrder(order);
        } catch (error) {
          console.error(error);
        }
      }
    }
  }, [layersManager, layers, parentBasemapId]);
};
