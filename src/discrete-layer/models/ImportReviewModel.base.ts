/* This is a mst-gql generated file, don't modify it manually */
/* eslint-disable */
/* tslint:disable */

import { types } from "mobx-state-tree"
import { QueryBuilder } from "mst-gql"
import { ModelBase } from "./ModelBase"
import { BasemapLayerModel, BasemapLayerModelType } from "./BasemapLayerModel"
import { BasemapLayerModelSelector } from "./BasemapLayerModel.base"
import { BasemapThumbnailModel, BasemapThumbnailModelType } from "./BasemapThumbnailModel"
import { BasemapThumbnailModelSelector } from "./BasemapThumbnailModel.base"
import { RootStoreType } from "./index"


/**
 * ImportReviewBase
 * auto generated base class for the model ImportReviewModel.
 */
export const ImportReviewModelBase = ModelBase
  .named('ImportReview')
  .props({
    __typename: types.optional(types.literal("ImportReview"), "ImportReview"),
    name: types.union(types.undefined, types.string),
    isCurrent: types.union(types.undefined, types.boolean),
    isForPreview: types.union(types.undefined, types.boolean),
    thumbnail: types.union(types.undefined, types.null, types.late((): any => BasemapThumbnailModel)),
    layers: types.union(types.undefined, types.array(types.late((): any => BasemapLayerModel))),
  })
  .views(self => ({
    get store() {
      return self.__getStore<RootStoreType>()
    }
  }))

export class ImportReviewModelSelector extends QueryBuilder {
  get name() { return this.__attr(`name`) }
  get isCurrent() { return this.__attr(`isCurrent`) }
  get isForPreview() { return this.__attr(`isForPreview`) }
  thumbnail(builder: string | BasemapThumbnailModelSelector | ((selector: BasemapThumbnailModelSelector) => BasemapThumbnailModelSelector) | undefined) { return this.__child(`thumbnail`, BasemapThumbnailModelSelector, builder) }
  layers(builder: string | BasemapLayerModelSelector | ((selector: BasemapLayerModelSelector) => BasemapLayerModelSelector) | undefined) { return this.__child(`layers`, BasemapLayerModelSelector, builder) }
}
export function selectFromImportReview() {
  return new ImportReviewModelSelector()
}

export const importReviewModelPrimitives = selectFromImportReview().name.isCurrent.isForPreview
