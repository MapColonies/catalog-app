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
import { BasemapLayerInput, BasemapLayerSourceInput } from '../../../models/RootStore.base';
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
  addBasemapLayerToMap,
  COMPOSER_META_KEY,
  IComposerMeta,
  LayersManager,
} from '../basemap-map-layers.utils';
import { useMapViewer } from '../../map-container/cesium-map-viewer.bridge';

export interface ComposerLayer {
  id: string;
  name: string;
  sourceType: SourceType;
  opacity: number;
  isUnresolved: boolean;
}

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

const toComposerLayer = (layer: ICesiumImageryLayer): ComposerLayer => {
  const source = getComposerMeta(layer)?.source;
  const layerRecord = layer.meta?.layerRecord as LayerRasterRecordModelType | undefined;
  const id = layer.meta?.id as string;
  const isExternal = source?.type === SourceType.EXTERNAL;
  // a catalog layer without a record is the hidden placeholder of an unresolved one
  const isUnresolved = source?.type === SourceType.CATALOG_RESOURCE && layerRecord === undefined;
  const details = source?.details as { name?: string } | undefined;
  return {
    id,
    name:
      (isExternal ? details?.name : layerRecord?.productName ?? source?.uniqueness?.productId) ??
      id,
    sourceType: source?.type as SourceType,
    opacity: layer.alpha,
    isUnresolved,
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
  order: number | undefined
): BasemapLayerProps => {
  return {
    id: uuidv4(),
    order,
    opacity: 1,
    shouldBeUsedInModelDraping: false,
    source,
  };
};

export const useBasemapManager = (): {
  layers: ComposerLayer[];
  refreshLayers: () => void;
  addBasemap: (basemap: BasemapModelType | undefined) => void;
  addCatalogLayers: (layers: LayerMetadataMixedUnion[]) => Promise<void>;
  addExternalLayers: (layers: ExternalLayerDetailsModelType[]) => void;
  removeLayer: (layerId: string) => void;
  setOpacity: (layerId: string, opacity: number) => void;
  setLayersOrder: (layerIds: string[]) => void;
  buildInput: () => BasemapLayerInput[];
  clear: () => void;
} => {
  const store = useStore();
  const mapViewer = useMapViewer();
  const layersManager = mapViewer?.layersManager;
  const composingBasemapId = store.basemapsStore.composingBasemapId;
  const mode = store.basemapsStore.composingBasemap === undefined ? Mode.NEW : Mode.EDIT;
  const [layers, setLayers] = useState<ComposerLayer[]>([]);

  // Re-reads the composer layers from the map. Call it after every change made to them.
  const refreshLayers = useCallback((): void => {
    setLayers(getComposerLayers(layersManager).map(toComposerLayer));
  }, [layersManager, composingBasemapId]);

  useEffect(() => {
    refreshLayers();
  }, [refreshLayers]);

  const getTopOrder = useCallback((): number => {
    return layersManager?.layerList.length ?? 0;
  }, [layersManager]);

  const addBasemapLayersToMap = useCallback(
    (basemapLayers: BasemapLayerProps[]): void => {
      if (layersManager === undefined || composingBasemapId === undefined) {
        return;
      }
      basemapLayers.forEach((basemapLayer) => {
        addBasemapLayerToMap(layersManager, basemapLayer, mode, undefined);
      });
      refreshLayers();
    },
    [layersManager, composingBasemapId, mode, refreshLayers]
  );

  const addBasemap = useCallback(
    (basemap: BasemapModelType | undefined): void => {
      addBasemapLayersToMap(basemap?.layers ?? []);
    },
    [addBasemapLayersToMap]
  );

  const addCatalogLayers = useCallback(
    async (layers: LayerMetadataMixedUnion[]): Promise<void> => {
      if (layers.length === 0) {
        return;
      }
      const capabilities = await getLayersCapabilities(store.catalogTreeStore, layers);
      const sources = layers
        .map((layer) => {
          return toBasemapCatalogLayerSource(layer, capabilities);
        })
        .filter((source): source is CatalogResourceSourceProps => {
          return source !== undefined;
        });
      // the layers are not on the map yet, so each one is placed above the previous one
      addBasemapLayersToMap(
        sources.map((source, index) => {
          return toBasemapLayer(source, getTopOrder() + index);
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
      layersManager?.removeLayer(layerId);
      refreshLayers();
    },
    [layersManager, refreshLayers]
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

  const buildInput = (): BasemapLayerInput[] => {
    return getComposerLayers(layersManager).map((layer, index) => {
      return {
        id: layer.meta?.id as string,
        order: index,
        opacity: layer.alpha,
        shouldBeUsedInModelDraping: layer.meta?.shouldBeUsedInModelDraping,
        source: getComposerMeta(layer)?.source as BasemapLayerSourceInput,
      } as BasemapLayerInput;
    });
  };

  const clear = useCallback((): void => {
    getComposerLayers(layersManager).forEach((layer) => {
      layersManager?.removeLayer(layer.meta?.id as string);
    });
    refreshLayers();
  }, [layersManager, composingBasemapId, refreshLayers]);

  return {
    layers,
    refreshLayers,
    addBasemap,
    addCatalogLayers,
    addExternalLayers,
    removeLayer,
    setOpacity,
    setLayersOrder,
    buildInput,
    clear,
  };
};
