import { useCallback, useEffect, useState } from 'react';
import { cloneDeep } from 'lodash';
import { v4 as uuidv4 } from 'uuid';
import type { ICesiumImageryLayer } from '@map-colonies/react-components';
import { Domain } from '../../../../common/models/domain';
import { BasemapLayerModelType } from '../../../models/BasemapLayerModel';
import { BasemapLayerInput } from '../../../models/RootStore.base';
import { CapabilityModelType } from '../../../models/CapabilityModel';
import { CatalogResourceSourceModelType } from '../../../models/CatalogResourceSourceModel';
import { ExternalLayerDetailsModelType } from '../../../models/ExternalLayerDetailsModel';
import { ExternalLayerSourceModelType } from '../../../models/ExternalLayerSourceModel';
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
  ComposerLayerSource,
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

const getComposerLayers = (
  layersManager: LayersManager | undefined,
  composerId: string | undefined
): ICesiumImageryLayer[] => {
  if (layersManager === undefined || composerId === undefined) {
    return [];
  }
  return layersManager.layerList.filter((layer) => {
    return getComposerMeta(layer)?.id === composerId;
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
): Partial<CatalogResourceSourceModelType> | undefined => {
  switch (layer.type) {
    case RecordType.RECORD_RASTER: {
      const rasterLayer = layer as LayerRasterRecordModelType;
      return {
        __typename: 'CatalogResourceSource',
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
): Partial<ExternalLayerSourceModelType> => {
  return {
    __typename: 'ExternalLayerSource',
    type: SourceType.EXTERNAL,
    status: ResourceResolutionStatus.RESOLVED,
    details,
  };
};

// A new layer on top of the others: `order` is the number of layers on the map.
const toBasemapLayer = (
  source: Partial<CatalogResourceSourceModelType | ExternalLayerSourceModelType>,
  order: number | undefined
): BasemapLayerModelType => {
  return { id: uuidv4(), order, opacity: 1, source } as unknown as BasemapLayerModelType;
};

export const useBasemapManager = (): {
  layers: ComposerLayer[];
  refreshLayers: () => void;
  addBasemapLayers: (basemapLayers: BasemapLayerModelType[]) => void;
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
  const [layers, setLayers] = useState<ComposerLayer[]>([]);

  // Re-reads the composer layers from the map. Call it after every change made to them.
  const refreshLayers = useCallback((): void => {
    setLayers(getComposerLayers(layersManager, composingBasemapId).map(toComposerLayer));
  }, [layersManager, composingBasemapId]);

  useEffect(() => {
    refreshLayers();
  }, [refreshLayers]);

  const getTopOrder = useCallback((): number => {
    return layersManager?.layerList.length ?? 0;
  }, [layersManager]);

  // Adds the layers as they are (their `order` is kept), then refreshes the layers once.
  const addBasemapLayers = useCallback(
    (basemapLayers: BasemapLayerModelType[]): void => {
      if (layersManager === undefined || composingBasemapId === undefined) {
        return;
      }
      basemapLayers.forEach((basemapLayer) => {
        addBasemapLayerToMap(layersManager, basemapLayer, { composerId: composingBasemapId });
      });
      refreshLayers();
    },
    [layersManager, composingBasemapId, refreshLayers]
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
        .filter((source): source is Partial<CatalogResourceSourceModelType> => {
          return source !== undefined;
        });
      // the layers are not on the map yet, so each one is placed above the previous one
      addBasemapLayers(
        sources.map((source, index) => {
          return toBasemapLayer(source, getTopOrder() + index);
        })
      );
    },
    [store.catalogTreeStore, getTopOrder, addBasemapLayers]
  );

  const addExternalLayers = useCallback(
    (layers: ExternalLayerDetailsModelType[]): void => {
      addBasemapLayers(
        layers.map((details, index) => {
          return toBasemapLayer(toExternalLayerSource(details), getTopOrder() + index);
        })
      );
    },
    [getTopOrder, addBasemapLayers]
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
    return getComposerLayers(layersManager, composingBasemapId).map((layer, index) => {
      return {
        id: layer.meta?.id as string,
        order: index,
        opacity: layer.alpha,
        shouldBeUsedInModelDraping: layer.meta?.shouldBeUsedInModelDraping,
        source: getComposerMeta(layer)?.source as ComposerLayerSource,
      } as BasemapLayerInput;
    });
  };

  const clear = useCallback((): void => {
    getComposerLayers(layersManager, composingBasemapId).forEach((layer) => {
      layersManager?.removeLayer(layer.meta?.id as string);
    });
    refreshLayers();
  }, [layersManager, composingBasemapId, refreshLayers]);

  return {
    layers,
    refreshLayers,
    addBasemapLayers,
    addCatalogLayers,
    addExternalLayers,
    removeLayer,
    setOpacity,
    setLayersOrder,
    buildInput,
    clear,
  };
};
