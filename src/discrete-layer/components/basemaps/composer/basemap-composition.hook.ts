import { useCallback, useEffect, useState } from 'react';
import { cloneDeep } from 'lodash';
import { v4 as uuidv4 } from 'uuid';
import type { ICesiumImageryLayer } from '@map-colonies/react-components';
import { Domain } from '../../../../common/models/domain';
import { Mode } from '../../../../common/models/mode.enum';
import { BasemapModelType } from '../../../models/BasemapModel';
import { BasemapLayerProps } from '../../../models/BasemapLayerModelBase.props';
import { CatalogResourceSourceProps } from '../../../models/CatalogResourceSourceModelBase.props';
import { ExternalLayerSourceProps } from '../../../models/ExternalLayerSourceModelBase.props';
import { BasemapLayerInput } from '../../../models/RootStore.base';
import { CapabilityModelType } from '../../../models/CapabilityModel';
import { ExternalLayerDetailsModelType } from '../../../models/ExternalLayerDetailsModel';
import { LayerRasterRecordModelType } from '../../../models/LayerRasterRecordModel';
import { LayerMetadataMixedUnion } from '../../../models/LayerMetadataMixedModelSelector';
import { RecordType } from '../../../models/RecordTypeEnum';
import { ResourceResolutionStatus } from '../../../models/ResourceResolutionStatusEnum';
import { useStore } from '../../../models/RootStore';
import { SourceType } from '../../../models/SourceTypeEnum';
import { getLayerLink } from '../../helpers/layersUtils';
import {
  COMPOSER_META_KEY,
  IComposerMeta,
  LayersManager,
  toInputLayerSource,
} from '../basemap-map-layers.utils';
import { useMapViewer } from '../../map-container/cesium-map-viewer.bridge';
import { useBasemapMapLayers } from '../basemap-map-layers.hook';

export type BasemapLayerSettings = Pick<
  BasemapLayerProps,
  'opacity' | 'shouldBeUsedInModelDraping'
>;

export const DEFAULT_LAYER_SETTINGS = {
  opacity: 1,
  shouldBeUsedInModelDraping: false,
} satisfies BasemapLayerSettings;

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

// A failed request leaves the layers without capabilities, they are added as they are.
const getLayersCapabilities = async (
  catalogTreeStore: ReturnType<typeof useStore>['catalogTreeStore'],
  layers: LayerMetadataMixedUnion[]
): Promise<CapabilityModelType[]> => {
  try {
    return cloneDeep(
      (await catalogTreeStore.fetchLayersCapabilities(layers)) as CapabilityModelType[]
    );
  } catch (error) {
    console.error(error);
    return [];
  }
};

const toBasemapCatalogLayerSource = (
  layer: LayerMetadataMixedUnion,
  capabilities: CapabilityModelType[]
): CatalogResourceSourceProps | undefined => {
  switch (layer.type) {
    case RecordType.RECORD_RASTER: {
      const rasterLayer = layer as LayerRasterRecordModelType;
      return {
        type: SourceType.CATALOG_RESOURCE,
        domain: Domain.RASTER,
        status: ResourceResolutionStatus.RESOLVED,
        uniqueness: {
          productId: rasterLayer.productId,
          productType: rasterLayer.productType,
        },
        capabilities:
          capabilities.find((capability) => {
            return capability.id === getLayerLink(rasterLayer)?.name;
          }) ?? null,
        layer: JSON.parse(JSON.stringify(rasterLayer)) as LayerRasterRecordModelType,
      };
    }
    default:
      return undefined;
  }
};

const toExternalLayerSource = (
  details: ExternalLayerDetailsModelType
): ExternalLayerSourceProps => {
  return {
    type: SourceType.EXTERNAL,
    status: ResourceResolutionStatus.RESOLVED,
    details,
  };
};

const toBasemapLayer = (
  source: CatalogResourceSourceProps | ExternalLayerSourceProps,
  order: number | undefined,
  settings: BasemapLayerSettings = DEFAULT_LAYER_SETTINGS,
  id: string = uuidv4()
): BasemapLayerProps => {
  return {
    id,
    order,
    opacity: settings.opacity,
    shouldBeUsedInModelDraping: settings.shouldBeUsedInModelDraping,
    source,
  };
};

const toCatalogSources = async (
  catalogTreeStore: ReturnType<typeof useStore>['catalogTreeStore'],
  layers: LayerMetadataMixedUnion[]
): Promise<CatalogResourceSourceProps[]> => {
  const capabilities = await getLayersCapabilities(catalogTreeStore, layers);
  return layers
    .map((layer) => {
      return toBasemapCatalogLayerSource(layer, capabilities);
    })
    .filter((source): source is CatalogResourceSourceProps => {
      return source !== undefined;
    });
};

export const useBasemapManager = (): {
  layers: BasemapLayerProps[];
  refreshLayers: () => void;
  addBasemap: (basemap: BasemapModelType | undefined) => void;
  addCatalogLayers: (
    layers: LayerMetadataMixedUnion[],
    settings?: BasemapLayerSettings
  ) => Promise<void>;
  replaceCatalogLayer: (
    layerId: string,
    layer: LayerMetadataMixedUnion,
    settings: BasemapLayerSettings
  ) => Promise<void>;
  updateLayerSettings: (layerId: string, settings: BasemapLayerSettings) => void;
  addExternalLayers: (layers: ExternalLayerDetailsModelType[]) => void;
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

  const addCatalogLayers = useCallback(
    async (
      layers: LayerMetadataMixedUnion[],
      settings: BasemapLayerSettings = DEFAULT_LAYER_SETTINGS
    ): Promise<void> => {
      if (layers.length === 0) {
        return;
      }
      const sources = await toCatalogSources(store.catalogTreeStore, layers);
      // the layers are not on the map yet, so each one is placed above the previous one
      addBasemapLayersToMap(
        sources.map((source, index) => {
          return toBasemapLayer(source, getTopOrder() + index, settings);
        })
      );
    },
    [store.catalogTreeStore, getTopOrder, addBasemapLayersToMap]
  );

  const addExternalLayers = useCallback(
    (layers: ExternalLayerDetailsModelType[]): void => {
      addBasemapLayersToMap(
        layers.map((details, index) => {
          return toBasemapLayer(toExternalLayerSource(details), getTopOrder() + index);
        })
      );
    },
    [getTopOrder, addBasemapLayersToMap]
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

  // `layerIds` are the composer layers ordered bottom to top. On the basemaps tab they are the only layers on the map.
  const setLayersOrder = (layerIds: string[]): void => {
    try {
      layersManager?.setLayersOrder(layerIds);
    } catch (error) {
      console.error(error);
    } finally {
      // the grid may already show the new order, so it is re-read from the map in any case
      refreshLayers();
    }
  };

  const updateLayerSettings = useCallback(
    (layerId: string, settings: BasemapLayerSettings): void => {
      layersManager?.setLayerOpacity(layerId, settings.opacity ?? DEFAULT_LAYER_SETTINGS.opacity);
      layersManager?.addMetaToLayer(
        { shouldBeUsedInModelDraping: settings.shouldBeUsedInModelDraping },
        (cesiumLayer: ICesiumImageryLayer): boolean => {
          return cesiumLayer.meta?.id === layerId;
        }
      );
      refreshLayers();
    },
    [layersManager, refreshLayers]
  );

  // The new layer takes the place of the replaced one, keeping its id and its position in the list.
  const replaceCatalogLayer = async (
    layerId: string,
    layer: LayerMetadataMixedUnion,
    settings: BasemapLayerSettings
  ): Promise<void> => {
    const [source] = await toCatalogSources(store.catalogTreeStore, [layer]);
    if (source === undefined) {
      return;
    }
    const layerIds = getComposerLayers(layersManager).map((composerLayer) => {
      return composerLayer.meta?.id as string;
    });
    removeLayerFromMap(layerId);
    addBasemapLayersToMap([toBasemapLayer(source, layerIds.indexOf(layerId), settings, layerId)]);
    setLayersOrder(layerIds);
  };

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
    addCatalogLayers,
    replaceCatalogLayer,
    updateLayerSettings,
    addExternalLayers,
    removeLayer,
    setOpacity,
    setLayersOrder,
    buildInput,
    clear,
  };
};
