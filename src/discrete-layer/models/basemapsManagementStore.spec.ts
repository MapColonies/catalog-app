import '../../__mocks__/confEnvShim';
import { types } from 'mobx-state-tree';
import { basemapsManagementStore } from './basemapsManagementStore';
import { ResponseState } from '../../common/models/response-state.enum';
import { BasemapModelType } from './BasemapModel';
import { fetchBasemapExport } from '../components/basemaps/basemap-export';
import { downloadBlobToClient } from '../components/layer-details/utils';

jest.mock('../components/basemaps/basemap-export', () => ({
  fetchBasemapExport: jest.fn(),
}));
jest.mock('../components/layer-details/utils', () => ({
  downloadBlobToClient: jest.fn(),
}));

const mockedFetchBasemapExport = fetchBasemapExport as jest.MockedFunction<
  typeof fetchBasemapExport
>;
const mockedDownload = downloadBlobToClient as jest.MockedFunction<typeof downloadBlobToClient>;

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
    expect(store.isExporting('b1')).toBe(true);
    expect(store.isExporting('other')).toBe(false);

    settle({ blob: ZIP, fileName: 'World Imagery.zip' });
    await inFlight;

    expect(store.isExporting('b1')).toBe(false);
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
    expect(store.isExporting('b1')).toBe(false);
    expect(mockedDownload).not.toHaveBeenCalled();
  });
});

interface RootLikeMocks {
  mutateValidateBasemapImport: jest.Mock;
  mutateCreateBasemap: jest.Mock;
  mutateUpdateBasemap: jest.Mock;
  mutateUploadBasemapThumbnail: jest.Mock;
}

const asQuery = <T>(result: Promise<T>): { currentPromise: () => Promise<T> } => ({
  currentPromise: () => result,
});

const asFailingQuery = (error: Error): { currentPromise: () => Promise<never> } => ({
  currentPromise: () => Promise.reject(error),
});

const IMPORTED_THUMBNAIL_DATA_URL = 'data:image/png;base64,aW1wb3J0ZWQ=';

const importedBasemapResponse = (
  overrides: Partial<BasemapModelType> = {}
): { validateBasemapImport: BasemapModelType } => ({
  validateBasemapImport: {
    id: 'DUMMY',
    name: 'Imported basemap',
    isCurrent: false,
    isForPreview: false,
    thumbnail: { url: IMPORTED_THUMBNAIL_DATA_URL },
    layers: [{ id: 'l1', order: 0, opacity: 1 }],
    ...overrides,
  } as unknown as BasemapModelType,
});

function createStoreUnderRoot(): {
  store: ReturnType<typeof basemapsManagementStore.create>;
  root: RootLikeMocks;
} {
  const mocks: RootLikeMocks = {
    mutateValidateBasemapImport: jest.fn(),
    mutateCreateBasemap: jest.fn(() => asQuery(Promise.resolve({}))),
    mutateUpdateBasemap: jest.fn(() => asQuery(Promise.resolve({}))),
    mutateUploadBasemapThumbnail: jest.fn(() =>
      Promise.resolve({ uploadBasemapThumbnail: { url: 'http://data/captured.png' } })
    ),
  };
  const rootLike = types
    .model('RootLike', { basemapsStore: basemapsManagementStore })
    .volatile(() => mocks);
  const instance = rootLike.create({
    basemapsStore: { state: ResponseState.IDLE, basemaps: [BASEMAP] },
  });
  return { store: instance.basemapsStore, root: mocks };
}

const zipFile = (name = 'World Imagery.zip', content = 'PK\u0003\u0004'): File =>
  new File([content], name, { type: 'application/zip' });

describe('basemapsManagementStore.validateBasemapImport', () => {
  it('sends the selected package as base64 under its own file name', async () => {
    const { store, root } = createStoreUnderRoot();
    root.mutateValidateBasemapImport.mockReturnValueOnce(
      asQuery(Promise.resolve(importedBasemapResponse()))
    );

    await store.validateBasemapImport(zipFile());

    const [variables] = root.mutateValidateBasemapImport.mock.calls[0] as [
      { filename: string; fileBase64: string }
    ];
    expect(variables.filename).toBe('World Imagery.zip');
    expect(variables.fileBase64).toBe(Buffer.from('PK\u0003\u0004').toString('base64'));
    expect(variables.fileBase64).not.toContain('data:');
  });

  it('keeps the validated basemap for the composer without persisting it in the list', async () => {
    const { store, root } = createStoreUnderRoot();
    root.mutateValidateBasemapImport.mockReturnValueOnce(
      asQuery(Promise.resolve(importedBasemapResponse()))
    );

    await store.validateBasemapImport(zipFile());

    expect(store.importedBasemap?.name).toBe('Imported basemap');
    expect(store.importedBasemap?.thumbnail?.url).toBe(IMPORTED_THUMBNAIL_DATA_URL);
    expect(store.basemaps).toEqual([BASEMAP]);
    expect(root.mutateCreateBasemap).not.toHaveBeenCalled();
    expect(root.mutateUpdateBasemap).not.toHaveBeenCalled();
  });

  it('reports the import as in progress only while it is running', async () => {
    const { store, root } = createStoreUnderRoot();
    let settle: (value: { validateBasemapImport: BasemapModelType }) => void = () => undefined;
    root.mutateValidateBasemapImport.mockReturnValueOnce(
      asQuery(
        new Promise<{ validateBasemapImport: BasemapModelType }>((resolve) => {
          settle = resolve;
        })
      )
    );

    const inFlight = store.validateBasemapImport(zipFile());
    await Promise.resolve();
    expect(store.isImporting).toBe(true);

    settle(importedBasemapResponse());
    await inFlight;

    expect(store.isImporting).toBe(false);
  });

  it('rethrows a validation failure, clears the loading state and leaves nothing to compose', async () => {
    const { store, root } = createStoreUnderRoot();
    root.mutateValidateBasemapImport.mockReturnValueOnce(
      asFailingQuery(new Error('the uploaded file is not a valid ZIP archive'))
    );

    await expect(store.validateBasemapImport(zipFile())).rejects.toThrow(
      'the uploaded file is not a valid ZIP archive'
    );
    expect(store.isImporting).toBe(false);
    expect(store.importedBasemap).toBeUndefined();
  });

  it('drops the previous import before the next one, so a failure cannot compose stale content', async () => {
    const { store, root } = createStoreUnderRoot();
    root.mutateValidateBasemapImport.mockReturnValueOnce(
      asQuery(Promise.resolve(importedBasemapResponse({ name: 'First' } as Partial<BasemapModelType>)))
    );
    await store.validateBasemapImport(zipFile());
    expect(store.importedBasemap?.name).toBe('First');

    root.mutateValidateBasemapImport.mockReturnValueOnce(
      asFailingQuery(new Error('the archive is missing basemap.json'))
    );
    await expect(store.validateBasemapImport(zipFile())).rejects.toThrow(
      'the archive is missing basemap.json'
    );

    expect(store.importedBasemap).toBeUndefined();
  });

  it('replaces the previous import with the next one', async () => {
    const { store, root } = createStoreUnderRoot();
    root.mutateValidateBasemapImport.mockReturnValueOnce(
      asQuery(Promise.resolve(importedBasemapResponse({ name: 'First' } as Partial<BasemapModelType>)))
    );
    await store.validateBasemapImport(zipFile());

    root.mutateValidateBasemapImport.mockReturnValueOnce(
      asQuery(Promise.resolve(importedBasemapResponse({ name: 'Second' } as Partial<BasemapModelType>)))
    );
    await store.validateBasemapImport(zipFile());

    expect(store.importedBasemap?.name).toBe('Second');
  });
});

describe('basemapsManagementStore composing imported content', () => {
  const importInto = async (
    store: ReturnType<typeof basemapsManagementStore.create>,
    root: RootLikeMocks
  ): Promise<void> => {
    root.mutateValidateBasemapImport.mockReturnValueOnce(
      asQuery(Promise.resolve(importedBasemapResponse()))
    );
    await store.validateBasemapImport(zipFile());
  };

  it('composes the imported content, under an id of its own rather than the exported basemap\'s', async () => {
    const { store, root } = createStoreUnderRoot();
    await importInto(store, root);

    store.startComposing(undefined, { imported: true });

    expect(store.composingBasemap?.name).toBe('Imported basemap');
    expect(store.composingBasemapId).not.toBe('DUMMY');
    expect(store.persistedComposingBasemap).toBeUndefined();
  });

  it('drops the validated import when the preview is cancelled', async () => {
    const { store, root } = createStoreUnderRoot();
    await importInto(store, root);

    store.clearImportedBasemap();

    expect(store.importedBasemap).toBeUndefined();
    expect(store.composingBasemap).toBeUndefined();
    expect(root.mutateCreateBasemap).not.toHaveBeenCalled();
    expect(root.mutateUploadBasemapThumbnail).not.toHaveBeenCalled();
  });

  it('starts a plain new basemap from an empty form, even right after an import', async () => {
    const { store, root } = createStoreUnderRoot();
    await importInto(store, root);

    store.startComposing();

    expect(store.importedBasemap).toBeUndefined();
    expect(store.composingBasemap).toBeUndefined();
  });

  it('edits an existing basemap from its own content, even right after an import', async () => {
    const { store, root } = createStoreUnderRoot();
    await importInto(store, root);

    store.startComposing('b1');

    expect(store.importedBasemap).toBeUndefined();
    expect(store.composingBasemap).toBe(BASEMAP);
    expect(store.persistedComposingBasemap).toBe(BASEMAP);
  });

  it('keeps the imported content across a remount of the composer', async () => {
    const { store, root } = createStoreUnderRoot();
    await importInto(store, root);

    store.startComposing(undefined, { imported: true });
    store.stopComposing();
    store.startComposing(undefined, { imported: true });

    expect(store.composingBasemap?.name).toBe('Imported basemap');
  });

  it('creates the imported basemap on save, handing the thumbnail over as the data url it came as', async () => {
    const { store, root } = createStoreUnderRoot();
    await importInto(store, root);
    store.startComposing(undefined, { imported: true });

    await store.saveBasemap(
      { name: 'Imported basemap', isCurrent: false, isForPreview: false },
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
      { name: 'World Imagery', isCurrent: false, isForPreview: false },
      [] as unknown as Parameters<typeof store.saveBasemap>[1]
    );

    expect(root.mutateUpdateBasemap).toHaveBeenCalledTimes(1);
    expect(root.mutateCreateBasemap).not.toHaveBeenCalled();
  });
});
