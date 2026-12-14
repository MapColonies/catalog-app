import { BasemapLayerSourceInput } from './RootStore.base';
import { BasemapLayerSourceUnion } from './BasemapLayerSourceModelSelector';
import { CatalogResourceSourceModelType } from './CatalogResourceSourceModel';
import { ExternalLayerSourceModelType } from './ExternalLayerSourceModel';
import { SourceType } from './SourceTypeEnum';

/**
 * The persisted shape of a layer source turned into the shape the create and update mutations take:
 * only the branch's own identifying fields, never the resolved catalog layer or its capabilities.
 * It lives next to the models, and not with the map helpers that use it too, so that the basemaps
 * store can reach it without importing the component layer.
 */
export const toInputLayerSource = (
  source: BasemapLayerSourceUnion | undefined
): BasemapLayerSourceInput => {
  if (source?.type === SourceType.EXTERNAL) {
    const { details } = source as ExternalLayerSourceModelType;
    return { type: source.type, details } as BasemapLayerSourceInput;
  }
  const { domain, uniqueness } = (source ?? {}) as CatalogResourceSourceModelType;
  return { type: source?.type, domain, uniqueness } as BasemapLayerSourceInput;
};
