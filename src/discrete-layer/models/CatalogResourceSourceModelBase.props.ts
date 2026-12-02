import { ModelInstanceTypeProps } from 'mobx-state-tree';
import { CatalogResourceSourceModelType } from './CatalogResourceSourceModel';
import { CatalogResourceSourceModelBase } from './CatalogResourceSourceModel.base';

/**
 * The properties of a catalog resource source, without being a model instance (no `__typename`).
 * `layer` is a reference property, which `ModelInstanceTypeProps` drops, so it is taken from the model type.
 */
export type CatalogResourceSourceProps = Omit<
  ModelInstanceTypeProps<typeof CatalogResourceSourceModelBase.properties>,
  '__typename'
> &
  Pick<CatalogResourceSourceModelType, 'layer'>;
