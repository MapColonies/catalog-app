import { types, getParent, flow } from 'mobx-state-tree';
import { cloneDeep } from 'lodash';
import { v4 as uuidv4 } from 'uuid';
import { ResponseState } from '../../common/models/response-state.enum';
import { ModelBase } from './ModelBase';
import { BasemapModelType } from './BasemapModel';
import { BasemapInput, BasemapLayerInput } from './RootStore.base';
import { blobToDataUrl } from '../components/layer-details/links-management/links-management.utils';
import { downloadBlobToClient } from '../components/layer-details/utils';
import { fetchBasemapExport, BasemapExportDownload } from '../components/basemaps/basemap-export';
import { IRootStore, RootStoreType } from './RootStore';

// Requests the full basemap entity against `catalog-web-app-bff`'s `basemaps` query, including both
// `BasemapLayerSource` union branches - a plain string selector, since the union's inline fragments
// aren't worth building through the generated selector classes here.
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
    exportingBasemapIds: types.array(types.string),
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
      isExporting(id: string): boolean {
        return self.exportingBasemapIds.includes(id);
      },
    };
  })
  .actions((self) => {
    const getBasemaps: () => Promise<void> = flow(
      function* getBasemaps() {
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
      if (self.exportingBasemapIds.includes(id)) {
        return;
      }
      self.exportingBasemapIds.push(id);
      try {
        const basemapName = self.basemaps?.find((basemap) => basemap.id === id)?.name;
        const exported: BasemapExportDownload = yield fetchBasemapExport(id, basemapName);
        downloadBlobToClient(exported.blob, exported.fileName);
      } finally {
        self.exportingBasemapIds.remove(id);
      }
    });

    const validateBasemapImport: (file: File) => Promise<void> = flow(
      function* validateBasemapImport(file: File) {
        self.importedBasemap = undefined;
        self.isImporting = true;
        try {
          const dataUrl: string = yield blobToDataUrl(file);
          const fileBase64 = dataUrl.slice(dataUrl.indexOf(',') + 1);
          const response: { validateBasemapImport: BasemapModelType } = yield self.root
            .mutateValidateBasemapImport({ filename: file.name, fileBase64 }, BASEMAPS_QUERY_SELECTOR)
            .currentPromise();
          const imported = cloneDeep(response.validateBasemapImport);
          self.importedBasemap = { ...imported, layers: [...(imported.layers ?? [])] };
        } finally {
          self.isImporting = false;
        }
      }
    );

    const clearImportedBasemap = (): void => {
      self.importedBasemap = undefined;
    };

    const makeDefaultBasemap = (id: string): void => {
      console.log(`MAKE DEFAULT basemap ${id}`);
    };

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
      details: Pick<BasemapInput, 'name' | 'isCurrent' | 'isForPreview'>,
      layers: BasemapLayerInput[],
      thumbnail?: Blob
    ): Promise<void> => {
      const composingBasemapId = self.composingBasemapId;
      if (composingBasemapId === undefined) {
        throw new Error('Cannot save a basemap that is not being composed');
      }
      const persistedBasemap = self.persistedComposingBasemap;
      let thumbnailUrl = self.composingBasemap?.thumbnail?.url ?? '';
      if (thumbnail !== undefined) {
        const dataUrl = await blobToDataUrl(thumbnail);
        const base64 = dataUrl.slice(dataUrl.indexOf(',') + 1);
        const { uploadBasemapThumbnail } = await self.root.mutateUploadBasemapThumbnail({ base64 });
        thumbnailUrl = uploadBasemapThumbnail.url;
      }
      const data: BasemapInput = { ...details, thumbnail: { url: thumbnailUrl }, layers };
      if (persistedBasemap === undefined) {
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
    };
  });
