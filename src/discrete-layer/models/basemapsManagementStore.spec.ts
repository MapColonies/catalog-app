import '../../__mocks__/confEnvShim';
import { runInAction } from 'mobx';
import { types, unprotect } from 'mobx-state-tree';
import { basemapsManagementStore } from './basemapsManagementStore';
import { ResponseState } from '../../common/models/response-state.enum';
import { BasemapModelType } from './BasemapModel';
import { fetchBasemapExport } from '../components/basemaps/basemap-export';
import { fetchBasemapImportValidation } from '../components/basemaps/basemap-import';
import { downloadBlobToClient } from '../components/layer-details/utils';
import { rootStore } from './RootStore';

jest.mock('../components/basemaps/basemap-export', () => ({
  fetchBasemapExport: jest.fn(),
}));
jest.mock('../components/basemaps/basemap-import', () => ({
  fetchBasemapImportValidation: jest.fn(),
}));
jest.mock('../components/layer-details/utils', () => ({
  downloadBlobToClient: jest.fn(),
}));

const mockedFetchBasemapExport = fetchBasemapExport as jest.MockedFunction<
  typeof fetchBasemapExport
>;
const mockedDownload = downloadBlobToClient as jest.MockedFunction<typeof downloadBlobToClient>;
const mockedValidateImport = fetchBasemapImportValidation as jest.MockedFunction<
  typeof fetchBasemapImportValidation
>;

const BASEMAP = { id: 'b1', name: 'World Imagery' } as unknown as BasemapModelType;
const ZIP = new Blob(['PK\u0003\u0004'], { type: 'application/zip' });

function createStore(): ReturnType<typeof basemapsManagementStore.create> {
  return basemapsManagementStore.create({ state: ResponseState.IDLE, basemaps: [BASEMAP] });
}

describe('basemapsManagementStore.exportBasemap', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('downloads the package the BFF returned, under the name it came with', async () => {
    mockedFetchBasemapExport.mockResolvedValueOnce({ blob: ZIP, fileName: 'World Imagery.zip' });
    const store = createStore();

    await store.exportBasemap('b1');

    expect(mockedFetchBasemapExport).toHaveBeenCalledWith('b1', 'World Imagery');
    expect(mockedDownload).toHaveBeenCalledWith(ZIP, 'World Imagery.zip');
  });

  it('reports the export as in progress only while it is running', async () => {
    let settle: (value: { blob: Blob; fileName: string }) => void = () => undefined;
    mockedFetchBasemapExport.mockReturnValueOnce(
      new Promise((resolve) => {
        settle = resolve;
      })
    );
    const store = createStore();

    const inFlight = store.exportBasemap('b1');
    expect(store.isBusy).toBe(true);
    expect(store.busyBasemapId).toBe('b1');

    settle({ blob: ZIP, fileName: 'World Imagery.zip' });
    await inFlight;

    expect(store.isBusy).toBe(false);
    expect(store.busyBasemapId).toBeUndefined();
  });

  it('turns down a second action, on any basemap, while one is still running', async () => {
    let settle: (value: { blob: Blob; fileName: string }) => void = () => undefined;
    mockedFetchBasemapExport.mockReturnValueOnce(
      new Promise((resolve) => {
        settle = resolve;
      })
    );
    const store = createStore();

    const first = store.exportBasemap('b1');
    await store.exportBasemap('other');

    expect(mockedFetchBasemapExport).toHaveBeenCalledTimes(1);

    settle({ blob: ZIP, fileName: 'World Imagery.zip' });
    await first;
  });

  it('ignores a repeated click while the same basemap is still exporting', async () => {
    let settle: (value: { blob: Blob; fileName: string }) => void = () => undefined;
    mockedFetchBasemapExport.mockReturnValueOnce(
      new Promise((resolve) => {
        settle = resolve;
      })
    );
    const store = createStore();

    const first = store.exportBasemap('b1');
    await store.exportBasemap('b1');

    expect(mockedFetchBasemapExport).toHaveBeenCalledTimes(1);
    expect(mockedDownload).not.toHaveBeenCalled();

    settle({ blob: ZIP, fileName: 'World Imagery.zip' });
    await first;

    expect(mockedDownload).toHaveBeenCalledTimes(1);
  });

  it('rethrows a failure and clears the in-progress state, so the export can be retried', async () => {
    mockedFetchBasemapExport.mockRejectedValueOnce(new Error('basemap "b1" was not found'));
    const store = createStore();

    await expect(store.exportBasemap('b1')).rejects.toThrow('basemap "b1" was not found');
    expect(store.isBusy).toBe(false);
    expect(mockedDownload).not.toHaveBeenCalled();
  });
});

interface RootLikeMocks {
  mutateCreateBasemap: jest.Mock;
  mutateUpdateBasemap: jest.Mock;
  mutateDeleteBasemap: jest.Mock;
  removeBasemapEntity: jest.Mock;
  mutateUploadBasemapThumbnail: jest.Mock;
  queryBasemaps: jest.Mock;
}

const asQuery = <T>(result: Promise<T>): { currentPromise: () => Promise<T> } => ({
  currentPromise: () => result,
});

const IMPORTED_THUMBNAIL_DATA_URL = 'data:image/png;base64,aW1wb3J0ZWQ=';

const importedBasemap = (overrides: Partial<BasemapModelType> = {}): BasemapModelType =>
  ({
    id: 'DUMMY',
    name: 'Imported basemap',
    isCurrent: false,
    isForPreview: false,
    thumbnail: { url: IMPORTED_THUMBNAIL_DATA_URL },
    layers: [{ id: 'l1', order: 0, opacity: 1 }],
    ...overrides,
  } as unknown as BasemapModelType);

function createStoreUnderRoot(basemaps: BasemapModelType[] = [BASEMAP]): {
  store: ReturnType<typeof basemapsManagementStore.create>;
  root: RootLikeMocks;
} {
  const mocks: RootLikeMocks = {
    mutateCreateBasemap: jest.fn(() => asQuery(Promise.resolve({}))),
    mutateUpdateBasemap: jest.fn(() => asQuery(Promise.resolve({}))),
    mutateDeleteBasemap: jest.fn(() => asQuery(Promise.resolve({ deleteBasemap: 'OK' }))),
    removeBasemapEntity: jest.fn(),
    mutateUploadBasemapThumbnail: jest.fn(() =>
      Promise.resolve({ uploadBasemapThumbnail: { url: 'http://data/captured.png' } })
    ),
    queryBasemaps: jest.fn(() => ({ refetch: () => Promise.resolve({ basemaps: [] }) })),
  };
  const rootLike = types
    .model('RootLike', { basemapsStore: basemapsManagementStore })
    .volatile(() => mocks);
  const instance = rootLike.create({
    basemapsStore: { state: ResponseState.IDLE, basemaps },
  });
  return { store: instance.basemapsStore, root: mocks };
}

const zipFile = (name = 'World Imagery.zip', content = 'PK\u0003\u0004'): File =>
  new File([content], name, { type: 'application/zip' });

describe('basemapsManagementStore.deleteBasemap', () => {
  beforeEach(() => jest.clearAllMocks());

  it('removes only the requested basemap after success and does not reassign either role', async () => {
    const remaining = importedBasemap({ id: 'b2' });
    const { store, root } = createStoreUnderRoot([
      importedBasemap({ id: 'b1', isCurrent: true, isForPreview: true }),
      remaining,
    ]);
    store.toggleBasemap('b1');
    const previousList = store.basemaps;

    await store.deleteBasemap('b1');

    expect(root.mutateDeleteBasemap).toHaveBeenCalledWith({ id: 'b1' });
    expect(root.removeBasemapEntity).toHaveBeenCalledWith('b1');
    expect(store.basemaps).toEqual([remaining]);
    expect(store.basemaps).not.toBe(previousList);
    expect(previousList).toHaveLength(2);
    expect(store.shownBasemapId).toBeUndefined();
    expect(store.isBusy).toBe(false);
    expect(root.mutateUpdateBasemap).not.toHaveBeenCalled();
    expect(root.queryBasemaps).not.toHaveBeenCalled();
  });

  it('retains the shown basemap when another basemap is deleted', async () => {
    const { store } = createStoreUnderRoot([BASEMAP, importedBasemap({ id: 'b2' })]);
    store.toggleBasemap('b2');
    await store.deleteBasemap('b1');
    expect(store.shownBasemapId).toBe('b2');
  });

  it('supports deleting the last basemap', async () => {
    const { store } = createStoreUnderRoot();
    await store.deleteBasemap('b1');
    expect(store.basemaps).toEqual([]);
  });

  it('keeps both collections and the shown ID untouched on failure, and allows retry', async () => {
    const { store, root } = createStoreUnderRoot();
    store.toggleBasemap('b1');
    const previousList = store.basemaps;
    root.mutateDeleteBasemap.mockReturnValueOnce(asQuery(Promise.reject(new Error('BFF is down'))));

    await expect(store.deleteBasemap('b1')).rejects.toThrow('BFF is down');

    expect(store.basemaps).toBe(previousList);
    expect(store.shownBasemapId).toBe('b1');
    expect(root.removeBasemapEntity).not.toHaveBeenCalled();
    expect(store.isBusy).toBe(false);
    expect(store.busyBasemapId).toBeUndefined();
    await store.deleteBasemap('b1');
    expect(store.basemaps).toEqual([]);
  });

  it('blocks duplicate deletion and other actions until the mutation settles', async () => {
    let settle: (value: unknown) => void = () => undefined;
    const { store, root } = createStoreUnderRoot([BASEMAP, importedBasemap({ id: 'b2' })]);
    const previousList = store.basemaps;
    root.mutateDeleteBasemap.mockReturnValueOnce(
      asQuery(new Promise((resolve) => { settle = resolve; }))
    );
    const inFlight = store.deleteBasemap('b1');
    expect(store.isBusy).toBe(true);
    expect(store.busyBasemapId).toBe('b1');
    expect(store.basemaps).toBe(previousList);
    expect(root.removeBasemapEntity).not.toHaveBeenCalled();

    await store.deleteBasemap('b1');
    await store.deleteBasemap('b2');
    await store.exportBasemap('b2');
    await store.makeDefaultBasemap('b2');
    await store.validateBasemapImport(zipFile());
    expect(root.mutateDeleteBasemap).toHaveBeenCalledTimes(1);
    expect(root.mutateUpdateBasemap).not.toHaveBeenCalled();
    expect(mockedFetchBasemapExport).not.toHaveBeenCalled();
    expect(mockedValidateImport).not.toHaveBeenCalled();
    settle({ deleteBasemap: 'OK' });
    await inFlight;
    expect(store.isBusy).toBe(false);
  });

  it('blocks deletion, export and make-default during import validation', async () => {
    let settle: (value: BasemapModelType) => void = () => undefined;
    mockedValidateImport.mockReturnValueOnce(new Promise((resolve) => { settle = resolve; }));
    const { store, root } = createStoreUnderRoot();
    const inFlight = store.validateBasemapImport(zipFile());
    await store.deleteBasemap('b1');
    await store.exportBasemap('b1');
    await store.makeDefaultBasemap('b1');
    expect(root.mutateDeleteBasemap).not.toHaveBeenCalled();
    expect(root.mutateUpdateBasemap).not.toHaveBeenCalled();
    expect(mockedFetchBasemapExport).not.toHaveBeenCalled();
    settle(importedBasemap());
    await inFlight;
  });

  it('ignores unknown or already-deleted IDs', async () => {
    const { store, root } = createStoreUnderRoot();
    await store.deleteBasemap('unknown');
    expect(root.mutateDeleteBasemap).not.toHaveBeenCalled();
    await store.deleteBasemap('b1');
    await store.deleteBasemap('b1');
    expect(root.mutateDeleteBasemap).toHaveBeenCalledTimes(1);
  });

  it('removes a normalized entity through a root-owned action with MST protection enabled', async () => {
    const basemap = {
      id: 'b1',
      __typename: 'Basemap' as const,
      name: 'World Imagery',
      thumbnail: { url: 'thumbnail.png' },
      isCurrent: false,
      isForPreview: false,
      layers: [],
    } as unknown as BasemapModelType;
    const root = rootStore.create({
      basemapsStore: { state: ResponseState.IDLE, basemaps: [basemap] },
    }, {
      gqlHttpClient: { request: jest.fn().mockResolvedValue({ deleteBasemap: 'OK' }) },
    });
    unprotect(root);
    runInAction(() => {
      root.basemaps.set('b1', basemap);
    });

    await root.basemapsStore.deleteBasemap('b1');

    expect(root.basemaps.has('b1')).toBe(false);
    expect(root.basemapsStore.basemaps).toEqual([]);
  });
});

describe('basemapsManagementStore.validateBasemapImport', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('posts the selected File itself to the BFF REST endpoint, with no base64 conversion', async () => {
    const { store, root } = createStoreUnderRoot();
    mockedValidateImport.mockResolvedValueOnce(importedBasemap());
    const file = zipFile();

    await store.validateBasemapImport(file);

    expect(mockedValidateImport).toHaveBeenCalledWith(file);
    expect(mockedValidateImport.mock.calls[0][0]).toBeInstanceOf(File);
    expect(root.mutateCreateBasemap).not.toHaveBeenCalled();
  });

  it('keeps the validated basemap for the composer without persisting it in the list', async () => {
    const { store, root } = createStoreUnderRoot();
    mockedValidateImport.mockResolvedValueOnce(importedBasemap());

    await store.validateBasemapImport(zipFile());

    expect(store.importedBasemap?.name).toBe('Imported basemap');
    expect(store.importedBasemap?.thumbnail?.url).toBe(IMPORTED_THUMBNAIL_DATA_URL);
    expect(store.basemaps).toEqual([BASEMAP]);
    expect(root.mutateCreateBasemap).not.toHaveBeenCalled();
    expect(root.mutateUpdateBasemap).not.toHaveBeenCalled();
  });

  it('reports the import as in progress only while it is running', async () => {
    const { store } = createStoreUnderRoot();
    let settle: (value: BasemapModelType) => void = () => undefined;
    mockedValidateImport.mockReturnValueOnce(
      new Promise<BasemapModelType>((resolve) => {
        settle = resolve;
      })
    );

    const inFlight = store.validateBasemapImport(zipFile());
    await Promise.resolve();
    expect(store.isImporting).toBe(true);

    settle(importedBasemap());
    await inFlight;

    expect(store.isImporting).toBe(false);
  });

  it('rethrows a validation failure, clears the loading state and leaves nothing to compose', async () => {
    const { store } = createStoreUnderRoot();
    mockedValidateImport.mockRejectedValueOnce(
      new Error('the uploaded file is not a valid ZIP archive')
    );

    await expect(store.validateBasemapImport(zipFile())).rejects.toThrow(
      'the uploaded file is not a valid ZIP archive'
    );
    expect(store.isImporting).toBe(false);
    expect(store.importedBasemap).toBeUndefined();
  });

  it('drops the previous import before the next one, so a failure cannot compose stale content', async () => {
    const { store } = createStoreUnderRoot();
    mockedValidateImport.mockResolvedValueOnce(
      importedBasemap({ name: 'First' } as Partial<BasemapModelType>)
    );
    await store.validateBasemapImport(zipFile());
    expect(store.importedBasemap?.name).toBe('First');

    mockedValidateImport.mockRejectedValueOnce(new Error('the archive is missing basemap.json'));
    await expect(store.validateBasemapImport(zipFile())).rejects.toThrow(
      'the archive is missing basemap.json'
    );

    expect(store.importedBasemap).toBeUndefined();
  });

  it('replaces the previous import with the next one, inheriting nothing from it', async () => {
    const { store } = createStoreUnderRoot();
    mockedValidateImport.mockResolvedValueOnce(
      importedBasemap({ name: 'First', isCurrent: true } as Partial<BasemapModelType>)
    );
    await store.validateBasemapImport(zipFile());

    mockedValidateImport.mockResolvedValueOnce({
      id: 'DUMMY',
      name: 'Second',
      layers: [],
    } as unknown as BasemapModelType);
    await store.validateBasemapImport(zipFile());

    expect(store.importedBasemap?.name).toBe('Second');
    expect(store.importedBasemap?.isCurrent).toBeUndefined();
    expect(store.importedBasemap?.thumbnail).toBeUndefined();
    expect(store.importedBasemap?.layers).toEqual([]);
  });
});

describe('basemapsManagementStore composing imported content', () => {
  const importInto = async (
    store: ReturnType<typeof basemapsManagementStore.create>
  ): Promise<void> => {
    mockedValidateImport.mockResolvedValueOnce(importedBasemap());
    await store.validateBasemapImport(zipFile());
  };

  it('composes the imported content, under an id of its own rather than the exported basemap\'s', async () => {
    const { store } = createStoreUnderRoot();
    await importInto(store);

    store.startComposing(undefined, { imported: true });

    expect(store.composingBasemap?.name).toBe('Imported basemap');
    expect(store.composingBasemapId).not.toBe('DUMMY');
    expect(store.persistedComposingBasemap).toBeUndefined();
  });

  it('drops the validated import when the preview is cancelled', async () => {
    const { store, root } = createStoreUnderRoot();
    await importInto(store);

    store.clearImportedBasemap();

    expect(store.importedBasemap).toBeUndefined();
    expect(store.composingBasemap).toBeUndefined();
    expect(root.mutateCreateBasemap).not.toHaveBeenCalled();
    expect(root.mutateUploadBasemapThumbnail).not.toHaveBeenCalled();
  });

  it('starts a plain new basemap from an empty form, even right after an import', async () => {
    const { store } = createStoreUnderRoot();
    await importInto(store);

    store.startComposing();

    expect(store.importedBasemap).toBeUndefined();
    expect(store.composingBasemap).toBeUndefined();
  });

  it('edits an existing basemap from its own content, even right after an import', async () => {
    const { store } = createStoreUnderRoot();
    await importInto(store);

    store.startComposing('b1');

    expect(store.importedBasemap).toBeUndefined();
    expect(store.composingBasemap).toBe(BASEMAP);
    expect(store.persistedComposingBasemap).toBe(BASEMAP);
  });

  it('keeps the imported content across a remount of the composer', async () => {
    const { store } = createStoreUnderRoot();
    await importInto(store);

    store.startComposing(undefined, { imported: true });
    store.stopComposing();
    store.startComposing(undefined, { imported: true });

    expect(store.composingBasemap?.name).toBe('Imported basemap');
  });

  it('creates the imported basemap on save, handing the thumbnail over as the data url it came as', async () => {
    const { store, root } = createStoreUnderRoot();
    await importInto(store);
    store.startComposing(undefined, { imported: true });

    await store.saveBasemap(
      {
        name: 'Imported basemap',
        isCurrent: false,
        isForPreview: false,
        thumbnail: { url: IMPORTED_THUMBNAIL_DATA_URL },
      },
      [{ id: 'l1', order: 0, opacity: 1 }] as unknown as Parameters<typeof store.saveBasemap>[1]
    );

    expect(root.mutateUpdateBasemap).not.toHaveBeenCalled();
    expect(root.mutateUploadBasemapThumbnail).not.toHaveBeenCalled();
    const [variables] = root.mutateCreateBasemap.mock.calls[0] as [{ data: { thumbnail: { url: string } } }];
    expect(variables.data.thumbnail.url).toBe(IMPORTED_THUMBNAIL_DATA_URL);
  });

  it('updates, rather than creates, when the composed basemap is a persisted one', async () => {
    const { store, root } = createStoreUnderRoot();
    store.startComposing('b1');

    await store.saveBasemap(
      {
        name: 'World Imagery',
        isCurrent: false,
        isForPreview: false,
        thumbnail: { url: 'https://example.com/thumbnail.png' },
      },
      [] as unknown as Parameters<typeof store.saveBasemap>[1]
    );

    expect(root.mutateUpdateBasemap).toHaveBeenCalledTimes(1);
    expect(root.mutateCreateBasemap).not.toHaveBeenCalled();
  });
});

const PERSISTED_THUMBNAIL_URL = 'http://data/thumbnails/b1.png?v=3';

const persistedBasemap = (overrides: Partial<BasemapModelType> = {}): BasemapModelType =>
  ({
    id: 'b1',
    name: 'World Imagery',
    isCurrent: false,
    isForPreview: true,
    thumbnail: { url: PERSISTED_THUMBNAIL_URL },
    layers: [
      {
        id: 'l1',
        order: 0,
        opacity: 0.8,
        shouldBeUsedInModelDraping: true,
        source: {
          __typename: 'ExternalLayerSource',
          type: 'EXTERNAL',
          status: 'RESOLVED',
          details: {
            __typename: 'ExternalLayerDetails',
            protocol: 'XYZ',
            name: 'OpenStreetMap',
            url: 'https://tile/{z}/{x}/{y}.png',
          },
        },
      },
    ],
    ...overrides,
  } as unknown as BasemapModelType);

describe('basemapsManagementStore.makeDefaultBasemap', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('leaves out a layer flag the persisted basemap does not carry', async () => {
    const { store, root } = createStoreUnderRoot([
      persistedBasemap({
        layers: [
          { id: 'l1', order: 0, opacity: 1, shouldBeUsedInModelDraping: null, source: undefined },
        ],
      } as unknown as Partial<BasemapModelType>),
    ]);

    await store.makeDefaultBasemap('b1');

    const [variables] = root.mutateUpdateBasemap.mock.calls[0] as [
      { data: { layers: Record<string, unknown>[] } }
    ];
    expect(variables.data.layers[0]).not.toHaveProperty('shouldBeUsedInModelDraping');
  });

  it('updates the basemap with isCurrent, keeping everything else it was persisted with', async () => {
    const { store, root } = createStoreUnderRoot([persistedBasemap()]);

    await store.makeDefaultBasemap('b1');

    expect(root.mutateUpdateBasemap).toHaveBeenCalledTimes(1);
    const [variables] = root.mutateUpdateBasemap.mock.calls[0] as [
      { id: string; data: Record<string, unknown> }
    ];
    expect(variables.id).toBe('b1');
    expect(variables.data).toEqual({
      name: 'World Imagery',
      thumbnail: { url: PERSISTED_THUMBNAIL_URL },
      isCurrent: true,
      isForPreview: true,
      layers: [
        {
          id: 'l1',
          order: 0,
          opacity: 0.8,
          shouldBeUsedInModelDraping: true,
          source: {
            type: 'EXTERNAL',
            details: {
              protocol: 'XYZ',
              name: 'OpenStreetMap',
              url: 'https://tile/{z}/{x}/{y}.png',
            },
          },
        },
      ],
    });
  });

  it('re-reads the list, so the basemap that held the flag loses it', async () => {
    const { store, root } = createStoreUnderRoot([persistedBasemap()]);

    await store.makeDefaultBasemap('b1');

    expect(root.queryBasemaps).toHaveBeenCalledTimes(1);
  });

  it('sends nothing for a basemap that is already the default', async () => {
    const { store, root } = createStoreUnderRoot([persistedBasemap({ isCurrent: true })]);

    await store.makeDefaultBasemap('b1');

    expect(root.mutateUpdateBasemap).not.toHaveBeenCalled();
    expect(root.queryBasemaps).not.toHaveBeenCalled();
  });

  it('sends nothing for a basemap the list does not hold', async () => {
    const { store, root } = createStoreUnderRoot([persistedBasemap()]);

    await store.makeDefaultBasemap('other');

    expect(root.mutateUpdateBasemap).not.toHaveBeenCalled();
  });

  it('reports the basemap as busy only while the update runs, and ignores a repeated click', async () => {
    let settle: (value: unknown) => void = () => undefined;
    const { store, root } = createStoreUnderRoot([persistedBasemap()]);
    root.mutateUpdateBasemap.mockReturnValueOnce(
      asQuery(
        new Promise((resolve) => {
          settle = resolve;
        })
      )
    );

    const inFlight = store.makeDefaultBasemap('b1');
    expect(store.isBusy).toBe(true);
    expect(store.busyBasemapId).toBe('b1');

    await store.makeDefaultBasemap('b1');
    expect(root.mutateUpdateBasemap).toHaveBeenCalledTimes(1);

    settle({});
    await inFlight;

    expect(store.isBusy).toBe(false);
    expect(store.busyBasemapId).toBeUndefined();
  });

  it('clears the busy state and surfaces the error when the update fails', async () => {
    const { store, root } = createStoreUnderRoot([persistedBasemap()]);
    root.mutateUpdateBasemap.mockReturnValueOnce(asQuery(Promise.reject(new Error('BFF is down'))));

    await expect(store.makeDefaultBasemap('b1')).rejects.toThrow('BFF is down');

    expect(store.isBusy).toBe(false);
    expect(root.queryBasemaps).not.toHaveBeenCalled();
  });
});
