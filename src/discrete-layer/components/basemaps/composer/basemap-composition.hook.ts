import { useCallback, useEffect, useState } from 'react';
import { cloneDeep } from 'lodash';
import { v4 as uuidv4 } from 'uuid';
import type { ICesiumImageryLayer } from '@map-colonies/react-components';
import { Domain } from '../../../../common/models/domain';
import { BasemapLayerModelType } from '../../../models/BasemapLayerModel';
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
  addBasemapLayerToMap,
  COMPOSER_META_KEY,
  ComposerLayerSource,
  IComposerMeta,
  LayersManager,
} from '../basemap-map-layers.utils';
import { useMapViewer } from '../../map-container/cesium-map-viewer.bridge';

// What an external layer needs to be added: its protocol, display name and url, and the rest of its options as they are.
export type ExternalLayerOptions = ExternalLayerDetailsModelType & Record<string, unknown>;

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

export const useBasemapManager = (): {
  layers: ComposerLayer[];
  refreshLayers: () => void;
  addCatalogLayers: (layers: LayerMetadataMixedUnion[]) => Promise<void>;
  addExternalLayers: (layers: ExternalLayerOptions[]) => void;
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

  // Adds the sources on top of the composer layers, one new basemap layer for each.
  const addSourcesToMap = useCallback(
    (sources: unknown[]): void => {
      if (layersManager === undefined || composingBasemapId === undefined) {
        return;
      }
      sources.forEach((source) => {
        const basemapLayer = {
          id: uuidv4(),
          order: layersManager.layerList.length,
          opacity: 1,
          source,
        } as unknown as BasemapLayerModelType;
        addBasemapLayerToMap(layersManager, basemapLayer, { composerId: composingBasemapId });
      });
      refreshLayers();
    },
    [layersManager, composingBasemapId, refreshLayers]
  );

  const addCatalogLayers = useCallback(
    async (layers: LayerMetadataMixedUnion[]): Promise<void> => {
      const rasterLayers = layers.filter((layer) => {
        return layer.type === RecordType.RECORD_RASTER;
      }) as LayerRasterRecordModelType[];
      if (rasterLayers.length === 0) {
        return;
      }
      let capabilities: CapabilityModelType[] = [];
      try {
        capabilities = cloneDeep(
          (await store.catalogTreeStore.fetchLayersCapabilities(
            rasterLayers
          )) as CapabilityModelType[]
        );
      } catch (error) {
        console.error(error);
      }
      addSourcesToMap(
        rasterLayers.map((layer) => {
          return {
            __typename: 'CatalogResourceSource',
            type: SourceType.CATALOG_RESOURCE,
            domain: Domain.RASTER,
            status: ResourceResolutionStatus.RESOLVED,
            uniqueness: {
              productId: layer.productId,
              productType: layer.productType,
            },
            capabilities:
              capabilities.find((capability) => {
                return capability.id === getLayerLink(layer)?.name;
              }) ?? null,
            layer: JSON.parse(JSON.stringify(layer)) as LayerRasterRecordModelType,
          };
        })
      );
    },
    [store.catalogTreeStore, addSourcesToMap]
  );

  const addExternalLayers = useCallback(
    (layers: ExternalLayerOptions[]): void => {
      addSourcesToMap(
        layers.map((details) => {
          return {
            __typename: 'ExternalLayerSource',
            type: SourceType.EXTERNAL,
            status: ResourceResolutionStatus.RESOLVED,
            details,
          };
        })
      );
    },
    [addSourcesToMap]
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
      // [A, B]
      // [X, A, B, Y, W]
      // [X, B, Y, W, A]
      // [X, Y, W, A, B]
    },
    [layersManager, refreshLayers]
  );

  // `layerIds` are the composer layers ordered bottom to top.
  const setLayersOrder = (layerIds: string[]): void => {
    layersManager?.setLayersOrder(layerIds);
    refreshLayers();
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
    addCatalogLayers,
    addExternalLayers,
    removeLayer,
    setOpacity,
    setLayersOrder,
    buildInput,
    clear,
  };
};
