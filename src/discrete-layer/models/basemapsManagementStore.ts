import { types, getParent, flow } from 'mobx-state-tree';
import { cloneDeep } from 'lodash';
import { omitDeep } from '../../common/helpers/object';
import { fetchBasemapExport, BasemapExportDownload } from '../components/basemaps/basemap-export';
import { fetchBasemapImportValidation } from '../components/basemaps/basemap-import';
import { downloadBlobToClient } from '../components/layer-details/utils';
import { BasemapModelType } from './BasemapModel';
import { BasemapLayerProps } from './BasemapLayerModelBase.props';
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

export type BasemapTopLevelDetails = Pick<
  BasemapInput,
  'name' | 'isCurrent' | 'isForPreview' | 'thumbnail'
>;

/** The basemap being composed. `layers` are ordered bottom to top, `order` being the index. */
export interface BasemapDraft extends BasemapTopLevelDetails {
  // Set only when an existing basemap is edited
  id?: string;
  layers: BasemapLayerProps[];
}

// The draft is frozen, so it takes plain data only (a picked layer may carry model instances)
const toPlain = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

const toOrderedLayers = (layers: BasemapLayerProps[]): BasemapLayerProps[] =>
  layers.map((layer, order) => ({ ...layer, order }));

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
/** Translation keys of the message covering the app while an operation is running */
export const BUSY_REASON = {
  UPDATE: 'basemaps.action.cover',
  EXPORT: 'basemaps.action.cover.export',
  IMPORT: 'basemaps.action.cover.import',
} as const;

export type PendingOperation = {
  reasonCode: typeof BUSY_REASON[keyof typeof BUSY_REASON];
};

// Changes to a drawn layer, shown on the map before they are applied. Only settings the map applies to the drawn
// layer in place belong here: a changed source rebuilds the layer.
export type LayerPreview = {
  layerId: string;
  changes: Partial<Pick<BasemapLayerProps, 'opacity' | 'shouldBeUsedInModelDraping'>>;
};

export const basemapsManagementStore = ModelBase
  .props({
    basemaps: types.maybe(types.frozen<BasemapModelType[]>([])),
    shownBasemapId: types.maybe(types.string),
    // Set while the composer is open
    draft: types.maybe(types.frozen<BasemapDraft>()),
    importedBasemap: types.maybe(types.frozen<BasemapModelType>()),
    // Set while an operation is running; no other one can start until it settles
    pendingOperation: types.maybe(types.frozen<PendingOperation>()),
    // Set while a layer's settings are being changed, it overrides them on the map
    layerPreview: types.maybe(types.frozen<LayerPreview>()),
  })
  .views((self) => {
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
      get isBusy(): boolean {
        return self.pendingOperation !== undefined;
      },
    };
  })
  .actions((self) => {
    const getBasemaps: () => Promise<void> = flow(
      function* getBasemaps() {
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
      self.pendingOperation = { reasonCode: BUSY_REASON.EXPORT };
      try {
        const basemapName = self.basemaps?.find((basemap) => basemap.id === id)?.name;
        const exported: BasemapExportDownload = yield fetchBasemapExport(id, basemapName);
        downloadBlobToClient(exported.blob, exported.fileName);
      } finally {
        self.pendingOperation = undefined;
      }
    });

    const validateBasemapImport: (file: File) => Promise<void> = flow(
      function* validateBasemapImport(file: File) {
        if (self.isBusy) {
          return;
        }
        self.importedBasemap = undefined;
        self.pendingOperation = { reasonCode: BUSY_REASON.IMPORT };
        try {
          const imported: BasemapModelType = yield fetchBasemapImportValidation(file);
          self.importedBasemap = { ...imported, layers: [...(imported.layers ?? [])] };
        } finally {
          self.pendingOperation = undefined;
        }
      }
    );

    const clearImportedBasemap = (): void => {
      self.importedBasemap = undefined;
    };

    const toBasemapInput = (basemap: BasemapModelType | BasemapDraft): BasemapInput => ({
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
      self.pendingOperation = { reasonCode: BUSY_REASON.UPDATE };
      try {
        yield self.root
          .mutateUpdateBasemap({ id, data: { ...toBasemapInput(basemap), isCurrent: true } }, 'id')
          .currentPromise();
        yield getBasemaps();
      } finally {
        self.pendingOperation = undefined;
      }
    });

    const deleteBasemap: (id: string) => Promise<void> = flow(function* deleteBasemap(id: string) {
      if (self.isBusy || !self.basemaps?.some((basemap) => basemap.id === id)) {
        return;
      }
      self.pendingOperation = { reasonCode: BUSY_REASON.UPDATE };
      try {
        yield self.root.mutateDeleteBasemap({ id }).currentPromise();
        self.root.removeBasemapEntity(id);
        self.basemaps = self.basemaps?.filter((basemap) => basemap.id !== id);
        if (self.shownBasemapId === id) {
          self.shownBasemapId = undefined;
        }
      } finally {
        self.pendingOperation = undefined;
      }
    });

    // Starts the draft of an existing basemap (`id`), of the imported content, or of a new basemap. The
    // imported one is new: it keeps the content `validateBasemapImport` produced, but none of the identity of
    // the basemap it was exported from.
    const startComposing = (id?: string, options?: { imported?: boolean }): void => {
      const existing = self.basemaps?.find((basemap) => basemap.id === id);
      if (id !== undefined && existing === undefined) {
        throw new Error(`Cannot start composing: basemap ${id} was not found`);
      }
      if (options?.imported !== true) {
        self.importedBasemap = undefined;
      }
      const source = self.importedBasemap ?? existing;
      const layers = [...(source?.layers ?? [])].sort((l1, l2) => (l1.order ?? 0) - (l2.order ?? 0));
      // the draft is drawn on the map, so the shown basemap must not stay on it
      self.shownBasemapId = undefined;
      self.draft = toPlain<BasemapDraft>({
        id: existing?.id,
        name: source?.name ?? '',
        isCurrent: source?.isCurrent ?? false,
        isForPreview: source?.isForPreview ?? false,
        thumbnail: { url: source?.thumbnail?.url ?? '' },
        layers: toOrderedLayers(layers),
      });
    };

    // Leaving the composer (cancel or save) leaves no basemap on the map.
    const stopComposing = (): void => {
      self.draft = undefined;
      self.shownBasemapId = undefined;
    };

    const updateDraftDetails = (details: Partial<BasemapTopLevelDetails>): void => {
      if (self.draft !== undefined) {
        self.draft = { ...self.draft, ...details };
      }
    };

    // The thumbnail pictures the layers, so changing them clears it
    const setDraftLayers = (layers: BasemapLayerProps[]): void => {
      if (self.draft !== undefined) {
        self.draft = { ...self.draft, thumbnail: { url: '' }, layers: toOrderedLayers(layers) };
      }
    };

    // Only adds, above the existing layers. A layer whose id is already there is reported and skipped.
    const addDraftLayers = (basemapLayers: BasemapLayerProps[]): void => {
      const layers = [...(self.draft?.layers ?? [])];
      const currentCount = layers.length;
      toPlain(basemapLayers).forEach((basemapLayer) => {
        if (layers.some((layer) => layer.id === basemapLayer.id)) {
          console.error(`Cannot add basemap layer, layer ${basemapLayer.id} already exists`);
          return;
        }
        layers.push(basemapLayer);
      });
      if (layers.length > currentCount) {
        setDraftLayers(layers);
      }
    };

    const updateDraftLayer = (basemapLayer: BasemapLayerProps): void => {
      const layers = self.draft?.layers ?? [];
      if (!layers.some((layer) => layer.id === basemapLayer.id)) {
        console.error(`Cannot update basemap layer, layer ${basemapLayer.id} does not exist`);
        return;
      }
      setDraftLayers(
        layers.map((layer) =>
          layer.id === basemapLayer.id ? { ...layer, ...toPlain(basemapLayer) } : layer
        )
      );
    };

    const setDraftLayerOpacity = (layerId: string, opacity: number): void => {
      setDraftLayers(
        (self.draft?.layers ?? []).map((layer) =>
          layer.id === layerId ? { ...layer, opacity } : layer
        )
      );
    };

    const setLayerPreview = (preview: LayerPreview | undefined): void => {
      self.layerPreview = preview;
    };

    const removeDraftLayer = (layerId: string): void => {
      setDraftLayers((self.draft?.layers ?? []).filter((layer) => layer.id !== layerId));
    };

    // `layerIds` are all the draft layers, ordered bottom to top
    const setDraftLayersOrder = (layerIds: string[]): void => {
      const layers = self.draft?.layers ?? [];
      const ordered = layerIds
        .map((layerId) => layers.find((layer) => layer.id === layerId))
        .filter((layer): layer is BasemapLayerProps => layer !== undefined);
      if (ordered.length !== layers.length || new Set(layerIds).size !== layers.length) {
        console.error('Cannot reorder basemap layers, the ids do not match the layers');
        return;
      }
      setDraftLayers(ordered);
    };

    const saveBasemap: () => Promise<void> = flow(function* saveBasemap() {
      const { draft } = self;
      if (draft === undefined) {
        throw new Error('Cannot save a basemap that is not being composed');
      }
      // Failing, unlike the other operations' silent return: the composer closes on success.
      if (self.isBusy) {
        throw new Error('Cannot save a basemap while another operation is in progress');
      }
      const data = toBasemapInput(draft);
      self.pendingOperation = { reasonCode: BUSY_REASON.UPDATE };
      try {
        const mutation =
          draft.id === undefined
            ? self.root.mutateCreateBasemap({ data }, 'id')
            : self.root.mutateUpdateBasemap({ id: draft.id, data }, 'id');
        yield mutation.currentPromise();
        yield getBasemaps();
      } finally {
        self.pendingOperation = undefined;
      }
    });

    return {
      startComposing,
      stopComposing,
      updateDraftDetails,
      addDraftLayers,
      updateDraftLayer,
      setDraftLayerOpacity,
      setLayerPreview,
      removeDraftLayer,
      setDraftLayersOrder,
      saveBasemap,
      getBasemaps,
      toggleBasemap,
      exportBasemap,
      validateBasemapImport,
      clearImportedBasemap,
      makeDefaultBasemap,
      deleteBasemap,
    };
  });
