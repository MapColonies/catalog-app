import { useCallback, useEffect, useState } from 'react';
import type { ICesiumImageryLayer } from '@map-colonies/react-components';
import { Mode } from '../../../../common/models/mode.enum';
import { BasemapModelType } from '../../../models/BasemapModel';
import { BasemapLayerProps } from '../../../models/BasemapLayerModelBase.props';
import { BasemapLayerInput } from '../../../models/RootStore.base';
import { useStore } from '../../../models/RootStore';
import {
  COMPOSER_META_KEY,
  IComposerMeta,
  LayersManager,
  toInputLayerSource,
} from '../basemap-map-layers.utils';
import { useMapViewer } from '../../map-container/cesium-map-viewer.bridge';
import { useBasemapMapLayers } from '../basemap-map-layers.hook';

const getComposerMeta = (layer: ICesiumImageryLayer): IComposerMeta | undefined => {
  return layer.meta?.[COMPOSER_META_KEY] as IComposerMeta | undefined;
};

const getComposerLayers = (layersManager: LayersManager | undefined): ICesiumImageryLayer[] => {
  if (layersManager === undefined) {
    return [];
  }
  return layersManager.layerList.filter((layer) => {
    return getComposerMeta(layer) !== undefined;
  });
};

const toBasemapLayerRow = (layer: ICesiumImageryLayer, order: number): BasemapLayerProps => {
  return {
    id: layer.meta?.id as string,
    order,
    opacity: layer.alpha,
    shouldBeUsedInModelDraping: layer.meta?.shouldBeUsedInModelDraping as boolean | undefined,
    source: getComposerMeta(layer)?.source,
  };
};

export const useBasemapManager = (): {
  layers: BasemapLayerProps[];
  refreshLayers: () => void;
  addBasemap: (basemap: BasemapModelType | undefined) => void;
  addBasemapLayer: (basemapLayers: BasemapLayerProps[]) => void;
  updateBasemapLayer: (basemapLayers: BasemapLayerProps[]) => void;
  removeLayer: (layerId: string) => void;
  setOpacity: (layerId: string, opacity: number) => void;
  setLayersOrder: (layerIds: string[]) => void;
  buildInput: () => BasemapLayerInput[];
  clear: () => void;
} => {
  const store = useStore();
  const mapViewer = useMapViewer();
  const { addLayers, removeLayer: removeLayerFromMap } = useBasemapMapLayers();
  const layersManager = mapViewer?.layersManager;
  const composingBasemapId = store.basemapsStore.composingBasemapId;
  const mode = store.basemapsStore.composingBasemap === undefined ? Mode.NEW : Mode.EDIT;
  const [layers, setLayers] = useState<BasemapLayerProps[]>([]);

  // Re-reads the composer layers from the map. Call it after every change made to them.
  const refreshLayers = useCallback((): void => {
    setLayers(getComposerLayers(layersManager).map(toBasemapLayerRow));
  }, [layersManager, composingBasemapId]);

  useEffect(() => {
    refreshLayers();
  }, [refreshLayers]);

  const getTopOrder = useCallback((): number => {
    return layersManager?.layerList.length ?? 0;
  }, [layersManager]);

  const addBasemapLayersToMap = useCallback(
    (basemapLayers: BasemapLayerProps[]): void => {
      if (composingBasemapId === undefined) {
        return;
      }
      addLayers(basemapLayers, mode);
      refreshLayers();
    },
    [composingBasemapId, mode, addLayers, refreshLayers]
  );

  const addBasemap = useCallback(
    (basemap: BasemapModelType | undefined): void => {
      addBasemapLayersToMap(basemap?.layers ?? []);
    },
    [addBasemapLayersToMap]
  );

  // `layerIds` are the composer layers ordered bottom to top. On the basemaps tab they are the only layers on the map.
  const setLayersOrder = useCallback(
    (layerIds: string[]): void => {
      try {
        layersManager?.setLayersOrder(layerIds);
      } catch (error) {
        console.error(error);
      } finally {
        // the grid may already show the new order, so it is re-read from the map in any case
        refreshLayers();
      }
    },
    [layersManager, refreshLayers]
  );

  const getComposerLayerIds = useCallback((): string[] => {
    return getComposerLayers(layersManager).map((composerLayer) => {
      return composerLayer.meta?.id as string;
    });
  }, [layersManager]);

  // Only adds. A layer whose id is already in the composer is reported and skipped.
  // The added layers are placed above the existing ones.
  const addBasemapLayer = useCallback(
    (basemapLayers: BasemapLayerProps[]): void => {
      const currentIds = getComposerLayerIds();
      const topOrder = getTopOrder();
      const layersToAdd: BasemapLayerProps[] = [];
      basemapLayers.forEach((basemapLayer) => {
        if (
          currentIds.includes(basemapLayer.id as string) ||
          layersToAdd.some((layer) => layer.id === basemapLayer.id)
        ) {
          console.error(`Cannot add basemap layer, layer ${basemapLayer.id} already exists`);
          return;
        }
        layersToAdd.push({ ...basemapLayer, order: topOrder + layersToAdd.length });
      });
      if (layersToAdd.length > 0) {
        addBasemapLayersToMap(layersToAdd);
      }
    },
    [getComposerLayerIds, getTopOrder, addBasemapLayersToMap]
  );

  // Only updates. Each layer takes the place of the existing one, keeping its id and position.
  // A layer that is not in the composer is reported and not added.
  const updateBasemapLayer = useCallback(
    (basemapLayers: BasemapLayerProps[]): void => {
      const currentIds = getComposerLayerIds();
      const layersToUpdate: BasemapLayerProps[] = [];
      basemapLayers.forEach((basemapLayer) => {
        const currentIndex = currentIds.indexOf(basemapLayer.id as string);
        if (currentIndex < 0) {
          console.error(`Cannot update basemap layer, layer ${basemapLayer.id} does not exist`);
          return;
        }
        removeLayerFromMap(basemapLayer.id as string);
        layersToUpdate.push({ ...basemapLayer, order: currentIndex });
      });
      if (layersToUpdate.length > 0) {
        addBasemapLayersToMap(layersToUpdate);
        setLayersOrder(currentIds);
      }
    },
    [getComposerLayerIds, removeLayerFromMap, addBasemapLayersToMap, setLayersOrder]
  );

  const removeLayer = useCallback(
    (layerId: string): void => {
      removeLayerFromMap(layerId);
      refreshLayers();
    },
    [removeLayerFromMap, refreshLayers]
  );

  const setOpacity = useCallback(
    (layerId: string, opacity: number): void => {
      layersManager?.setLayerOpacity(layerId, opacity);
      refreshLayers();
    },
    [layersManager, refreshLayers]
  );

  const buildInput = (): BasemapLayerInput[] => {
    return getComposerLayers(layersManager).map((layer, index) => {
      const row = toBasemapLayerRow(layer, index);
      return { ...row, source: toInputLayerSource(row.source) } as BasemapLayerInput;
    });
  };

  const clear = useCallback((): void => {
    getComposerLayers(layersManager).forEach((layer) => {
      removeLayerFromMap(layer.meta?.id as string);
    });
    refreshLayers();
  }, [layersManager, removeLayerFromMap, refreshLayers]);

  return {
    layers,
    refreshLayers,
    addBasemap,
    addBasemapLayer,
    updateBasemapLayer,
    removeLayer,
    setOpacity,
    setLayersOrder,
    buildInput,
    clear,
  };
};
