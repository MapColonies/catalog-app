import { Mode } from '../../../common/models/mode.enum';
import type { CesiumViewer, ICesiumImageryLayer } from '@map-colonies/react-components';
import { ModelInstanceTypeProps } from 'mobx-state-tree';
import { CatalogResourceSourceModelType } from '../../models/CatalogResourceSourceModel';
import { CatalogResourceSourceModelBase } from '../../models/CatalogResourceSourceModel.base';
import { ExternalLayerSourceModelBase } from '../../models/ExternalLayerSourceModel.base';
import { BasemapLayerModelBase } from '../../models/BasemapLayerModel.base';
import { BasemapLayerSourceUnion } from '../../models/BasemapLayerSourceModelSelector';
import { BasemapLayerSourceInput } from '../../models/RootStore.base';
import { buildRasterLayerFromBasemapLayer, isExternalSource } from '../helpers/basemapLayerUtils';

// Marks a map layer as part of the basemap being composed. Deliberately not `parentBaseMapId`: the layers
// manager treats any layer carrying it as a base map layer (excluded from order events, removed by
// `removeBaseMapLayers`, ...), which composer layers must not be.
export const COMPOSER_META_KEY = 'basemapComposer';

export type BasemapLayerProps = Omit<
  ModelInstanceTypeProps<typeof BasemapLayerModelBase.properties>,
  '__typename'
>;

export type CatalogResourceSourceProps = Omit<
  ModelInstanceTypeProps<typeof CatalogResourceSourceModelBase.properties>,
  '__typename'
> &
  Pick<CatalogResourceSourceModelType, 'layer'>;

export type ExternalLayerSourceProps = Omit<
  ModelInstanceTypeProps<typeof ExternalLayerSourceModelBase.properties>,
  '__typename'
>;

export type LayersManager = NonNullable<CesiumViewer['layersManager']>;

export interface IComposerMeta {
  source: BasemapLayerSourceInput;
}

const toInputLayerSource = (
  source: BasemapLayerSourceUnion | undefined
): BasemapLayerSourceInput => {
  if (isExternalSource(source)) {
    return { type: source.type, details: source.details } as BasemapLayerSourceInput;
  }
  return {
    type: source?.type,
    domain: source?.domain,
    uniqueness: source?.uniqueness,
  } as BasemapLayerSourceInput;
};

const buildComposerMeta = (basemapLayer: BasemapLayerProps): IComposerMeta => {
  return {
    source: toInputLayerSource(basemapLayer.source as BasemapLayerSourceUnion | undefined),
  };
};

/**
 * Adds a basemap layer to the map. In `Mode.VIEW` it is a plain base map layer of the viewed basemap
 * (`parentBasemapId`). In any other mode the layer belongs to the basemap being composed and also gets the
 * composer meta (context menu, reorder, and what is needed to save it). Composer layers deliberately are not
 * base map layers, see `COMPOSER_META_KEY`.
 */
export const addBasemapLayerToMap = (
  layersManager: LayersManager,
  basemapLayer: BasemapLayerProps,
  mode: Mode,
  parentBasemapId = ''
): string | undefined => {
  const rasterLayer = buildRasterLayerFromBasemapLayer(basemapLayer);
  if (rasterLayer === undefined) {
    return undefined;
  }
  layersManager.addRasterLayer(rasterLayer, layersManager.layerList.length, parentBasemapId);
  if (mode === Mode.EDIT || mode === Mode.NEW) {
    layersManager.addMetaToLayer(
      { [COMPOSER_META_KEY]: buildComposerMeta(basemapLayer) },
      (cesiumLayer: ICesiumImageryLayer): boolean => {
        return cesiumLayer.meta?.id === rasterLayer.id;
      }
    );
  }
  return rasterLayer.id;
};
