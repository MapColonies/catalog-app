import '../../__mocks__/confEnvShim';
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
