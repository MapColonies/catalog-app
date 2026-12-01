import { ModelInstanceTypeProps } from 'mobx-state-tree';
import { BasemapLayerModelBase } from './BasemapLayerModel.base';

/** The properties of a basemap layer, without being a model instance (no `__typename`). */
export type BasemapLayerProps = Omit<
  ModelInstanceTypeProps<typeof BasemapLayerModelBase.properties>,
  '__typename'
>;
