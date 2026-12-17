import { isEqual } from 'lodash';
import { omitDeep } from '../../../common/helpers/object';
import { Mode } from '../../../common/models/mode.enum';
import type { CesiumViewer, ICesiumImageryLayer } from '@map-colonies/react-components';
import { BasemapLayerProps } from '../../models/BasemapLayerModelBase.props';
import { BasemapLayerSourceUnion } from '../../models/BasemapLayerSourceModelSelector';
import { buildRasterLayerFromBasemapLayer } from '../helpers/basemapLayerUtils';

// Marks a map layer as part of the basemap being composed. Deliberately not `parentBaseMapId`: the layers
// manager treats any layer carrying it as a base map layer (excluded from order events, removed by
// `removeBaseMapLayers`, ...), which composer layers must not be.
export const COMPOSER_META_KEY = 'basemapComposer';

export type LayersManager = NonNullable<CesiumViewer['layersManager']>;

export interface IComposerMeta {
  source: BasemapLayerSourceUnion;
}

/**
 * Whether two sources describe the same layer. `__typename` is left out of the comparison, since a source read
 * back from the map carries none while one just built by a panel may, and that difference says nothing about
 * what the layer is.
 */
export const isSameLayerSource = (
  source: BasemapLayerSourceUnion | undefined,
  other: BasemapLayerSourceUnion | undefined
): boolean => {
  const normalize = (value: BasemapLayerSourceUnion | undefined): unknown => {
    return omitDeep(value ?? {}, ['__typename']);
  };
  return isEqual(normalize(source), normalize(other));
};

const buildComposerMeta = (basemapLayer: BasemapLayerProps): IComposerMeta => {
  return {
    source: omitDeep(basemapLayer.source ?? {}, ['__typename']) as BasemapLayerSourceUnion,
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
