import { ModelInstanceTypeProps } from 'mobx-state-tree';
import { RasterUniquenessModelBase } from './RasterUniquenessModel.base';

/** The properties of a raster uniqueness, without being a model instance (no `__typename`). */
export type RasterUniquenessProps = Omit<
  ModelInstanceTypeProps<typeof RasterUniquenessModelBase.properties>,
  '__typename'
>;
