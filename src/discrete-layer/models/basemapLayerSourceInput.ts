import { BasemapLayerSourceInput } from './RootStore.base';
import { BasemapLayerSourceUnion } from './BasemapLayerSourceModelSelector';
import { CatalogResourceSourceModelType } from './CatalogResourceSourceModel';
import { ExternalLayerSourceModelType } from './ExternalLayerSourceModel';
import { SourceType } from './SourceTypeEnum';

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
