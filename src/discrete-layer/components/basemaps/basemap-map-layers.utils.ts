import { isEqual } from 'lodash';
import type { CesiumViewer } from '@map-colonies/react-components';
import { omitDeep } from '../../../common/helpers/object';
import { BasemapLayerProps } from '../../models/BasemapLayerModelBase.props';
import { buildRasterLayerFromBasemapLayer } from '../helpers/basemapLayerUtils';

export type LayersManager = NonNullable<CesiumViewer['layersManager']>;

export const isSameLayerSource = (
  source: BasemapLayerProps['source'],
  other: BasemapLayerProps['source']
): boolean => {
  return isEqual(omitDeep(source ?? {}, ['__typename']), omitDeep(other ?? {}, ['__typename']));
};

/**
 * Adds a basemap layer to the map, on top. With a `parentBasemapId` it is a base map layer of that basemap (the
 * viewed one). A layer of the composed basemap deliberately has none: the layers manager treats any layer carrying
 * it as a base map layer (excluded from order events, removed by `removeBaseMapLayers`, ...).
 */
export const addBasemapLayerToMap = (
  layersManager: LayersManager,
  basemapLayer: BasemapLayerProps,
  parentBasemapId = ''
): string | undefined => {
  const rasterLayer = buildRasterLayerFromBasemapLayer(basemapLayer);
  if (rasterLayer === undefined) {
    return undefined;
  }
  layersManager.addRasterLayer(rasterLayer, layersManager.layerList.length, parentBasemapId);
  return rasterLayer.id;
};
