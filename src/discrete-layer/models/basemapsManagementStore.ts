import { types, getParent, flow } from 'mobx-state-tree';
import { cloneDeep } from 'lodash';
import { v4 as uuidv4 } from 'uuid';
import { omitDeep } from '../../common/helpers/object';
import { refreshThumbnailCacheBuster } from '../../common/helpers/thumbnail-cache-buster';
import { ResponseState } from '../../common/models/response-state.enum';
import { fetchBasemapExport, BasemapExportDownload } from '../components/basemaps/basemap-export';
import { fetchBasemapImportValidation } from '../components/basemaps/basemap-import';
import type { BasemapTopLevelDetails } from '../components/basemaps/composer/basemap-composition.hook';
import { downloadBlobToClient } from '../components/layer-details/utils';
import { BasemapModelType } from './BasemapModel';
import { ModelBase } from './ModelBase';
import { BasemapLayerSourceUnion } from './BasemapLayerSourceModelSelector';
import { CatalogResourceSourceModelType } from './CatalogResourceSourceModel';
import { ExternalLayerSourceModelType } from './ExternalLayerSourceModel';
import { BasemapInput, BasemapLayerInput, BasemapLayerSourceInput } from './RootStore.base';
import { SourceType } from './SourceTypeEnum';
import { IRootStore, RootStoreType } from './RootStore';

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

const BASEMAPS_QUERY_SELECTOR = `
  id name isCurrent isForPreview
  thumbnail { url }
  layers {
    id order opacity shouldBeUsedInModelDraping
    source {
      __typename
      ... on CatalogResourceSource {
        type domain status
        uniqueness { productId productType }
        layer {
          __typename
          id productId productType productName description srs srsName classification producerName
          region sensors imagingTimeBeginUTC imagingTimeEndUTC updateDateUTC creationDateUTC ingestionDate
          minResolutionDeg maxResolutionDeg minResolutionMeter maxResolutionMeter
          minHorizontalAccuracyCE90 maxHorizontalAccuracyCE90 transparency productBoundingBox
          productSubType rms scale insertDate keywords footprint
          links { name description protocol url }
        }
        capabilities {
          id format
          style { value isDefault }
          tileMatrixSet { tileMatrixSetID tileMatrixLabels }
          url { format resourceType template }
        }
      }
      ... on ExternalLayerSource {
        type status
        details { protocol name url extras }
      }
    }
  }
`;
export const basemapsManagementStore = ModelBase
  .props({
    state: types.enumeration<ResponseState>(
      'State',
      Object.values(ResponseState)
    ),
    basemaps: types.maybe(types.frozen<BasemapModelType[]>([])),
    shownBasemapId: types.maybe(types.string),
    busyBasemapId: types.maybe(types.string),
    // Set while the composer is open. The layers being composed live on the map's `layersManager`, not here.
    composingBasemapId: types.maybe(types.string),
    importedBasemap: types.maybe(types.frozen<BasemapModelType>()),
    isImporting: types.optional(types.boolean, false),
  })
  .views((self) => {
    const findPersistedComposingBasemap = (): BasemapModelType | undefined =>
      self.basemaps?.find((basemap) => basemap.id === self.composingBasemapId);

    return {
      get store(): IRootStore {
        return self.__getStore<RootStoreType>();
      },
      get root(): IRootStore {
        return getParent(self);
      },
      get shownBasemap(): BasemapModelType | undefined {
        return self.basemaps?.find((basemap) => basemap.id === self.shownBasemapId);
      },
      get persistedComposingBasemap(): BasemapModelType | undefined {
        return findPersistedComposingBasemap();
      },
      get composingBasemap(): BasemapModelType | undefined {
        return self.importedBasemap ?? findPersistedComposingBasemap();
      },
      get isBusy(): boolean {
        return self.isImporting || self.busyBasemapId !== undefined;
      },
    };
  })
  .actions((self) => {
    const getBasemaps: () => Promise<void> = flow(
      function* getBasemaps() {
        refreshThumbnailCacheBuster();
        self.basemaps = [];
        try {
          const response: { basemaps: BasemapModelType[] } = yield self.root
            .queryBasemaps({}, BASEMAPS_QUERY_SELECTOR)
            .refetch();
          self.basemaps = cloneDeep(response.basemaps).map((basemap) => {
            return { ...basemap, layers: [...(basemap.layers ?? [])] };
          });
        } catch (error) {
          console.error(error);
        }
      }
    );

    const toggleBasemap = (id: string | undefined): void => {
      self.shownBasemapId = self.shownBasemapId === id ? undefined : id;
    };

    const exportBasemap: (id: string) => Promise<void> = flow(function* exportBasemap(id: string) {
      if (self.isBusy) {
        return;
      }
      self.busyBasemapId = id;
      try {
        const basemapName = self.basemaps?.find((basemap) => basemap.id === id)?.name;
        const exported: BasemapExportDownload = yield fetchBasemapExport(id, basemapName);
        downloadBlobToClient(exported.blob, exported.fileName);
      } finally {
        self.busyBasemapId = undefined;
      }
    });

    const validateBasemapImport: (file: File) => Promise<void> = flow(
      function* validateBasemapImport(file: File) {
        if (self.isBusy) {
          return;
        }
        self.importedBasemap = undefined;
        self.isImporting = true;
        try {
          const imported: BasemapModelType = yield fetchBasemapImportValidation(file);
          self.importedBasemap = { ...imported, layers: [...(imported.layers ?? [])] };
        } finally {
          self.isImporting = false;
        }
      }
    );

    const clearImportedBasemap = (): void => {
      self.importedBasemap = undefined;
    };

    const toBasemapInput = (basemap: BasemapModelType): BasemapInput => ({
      name: basemap.name ?? '',
      thumbnail: { url: basemap.thumbnail?.url ?? '' },
      isCurrent: basemap.isCurrent === true,
      isForPreview: basemap.isForPreview === true,
      layers: (basemap.layers ?? []).map((layer) => {
        const input = {
          id: layer.id,
          order: layer.order,
          opacity: layer.opacity,
          source: omitDeep(toInputLayerSource(layer.source), ['__typename']),
        } as BasemapLayerInput;
        return layer.shouldBeUsedInModelDraping == null
          ? input
          : { ...input, shouldBeUsedInModelDraping: layer.shouldBeUsedInModelDraping };
      }),
    });

    const makeDefaultBasemap: (id: string) => Promise<void> = flow(function* makeDefaultBasemap(
      id: string
    ) {
      const basemap = self.basemaps?.find((candidate) => candidate.id === id);
      if (basemap === undefined || basemap.isCurrent === true || self.isBusy) {
        return;
      }
      self.busyBasemapId = id;
      try {
        yield self.root
          .mutateUpdateBasemap({ id, data: { ...toBasemapInput(basemap), isCurrent: true } }, 'id')
          .currentPromise();
        yield getBasemaps();
      } finally {
        self.busyBasemapId = undefined;
      }
    });

    const deleteBasemap: (id: string) => Promise<void> = flow(function* deleteBasemap(id: string) {
      if (self.isBusy || !self.basemaps?.some((basemap) => basemap.id === id)) {
        return;
      }
      self.busyBasemapId = id;
      try {
        yield self.root.mutateDeleteBasemap({ id }).currentPromise();
        self.root.removeBasemapEntity(id);
        self.basemaps = self.basemaps?.filter((basemap) => basemap.id !== id);
        if (self.shownBasemapId === id) {
          self.shownBasemapId = undefined;
        }
      } finally {
        self.busyBasemapId = undefined;
      }
    });

    // A new basemap (no `id`) gets a fresh id. An imported one is new too: it keeps the content
    // `validateBasemapImport` produced, but none of the identity of the basemap it was exported from.
    const startComposing = (id?: string, options?: { imported?: boolean }): void => {
      if (id !== undefined && self.basemaps?.find((basemap) => basemap.id === id) === undefined) {
        throw new Error(`Cannot start composing: basemap ${id} was not found`);
      }
      if (options?.imported !== true) {
        self.importedBasemap = undefined;
      }
      // the composer puts its own layers on the map, so the shown basemap must not stay on it
      self.shownBasemapId = undefined;
      self.composingBasemapId = id ?? uuidv4();
    };

    // Leaving the composer (cancel or save) leaves no basemap on the map.
    const stopComposing = (): void => {
      self.composingBasemapId = undefined;
      self.shownBasemapId = undefined;
    };

    const saveBasemap = async (
      topLevelDetails: BasemapTopLevelDetails,
      layers: BasemapLayerInput[]
    ): Promise<void> => {
      const composingBasemapId = self.composingBasemapId;
      if (composingBasemapId === undefined) {
        throw new Error('Cannot save a basemap that is not being composed');
      }
      const thumbnailUrl = topLevelDetails.thumbnail.url;
      const data: BasemapInput = { ...topLevelDetails, thumbnail: { url: thumbnailUrl }, layers };
      if (self.persistedComposingBasemap === undefined) {
        await self.root.mutateCreateBasemap({ data }, 'id');
      } else {
        await self.root.mutateUpdateBasemap({ id: composingBasemapId, data }, 'id');
      }
    };

    const exportComposedBasemap = (): void => {
      console.log('EXPORT composed basemap', self.composingBasemapId);
    };

    return {
      startComposing,
      stopComposing,
      saveBasemap,
      exportComposedBasemap,
      getBasemaps,
      toggleBasemap,
      exportBasemap,
      validateBasemapImport,
      clearImportedBasemap,
      makeDefaultBasemap,
      deleteBasemap,
    };
  });
