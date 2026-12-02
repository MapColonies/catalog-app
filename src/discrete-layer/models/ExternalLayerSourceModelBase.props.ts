import { ModelInstanceTypeProps } from 'mobx-state-tree';
import { ExternalLayerSourceModelBase } from './ExternalLayerSourceModel.base';

/** The properties of an external layer source, without being a model instance (no `__typename`). */
export type ExternalLayerSourceProps = Omit<
  ModelInstanceTypeProps<typeof ExternalLayerSourceModelBase.properties>,
  '__typename'
>;
