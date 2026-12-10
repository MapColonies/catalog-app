import '../../../__mocks__/confEnvShim';
import {
  basemapImportValidateUrl,
  fetchBasemapImportValidation,
  IMPORT_PACKAGE_FIELD_NAME,
} from './basemap-import';

const REVIEWED_BASEMAP = {
  id: 'DUMMY',
  name: 'Imported basemap',
  isCurrent: false,
  isForPreview: false,
  thumbnail: { url: 'data:image/png;base64,aW1n' },
  layers: [{ id: 'l1', order: 0, opacity: 1 }],
};

function response(init: {
  ok?: boolean;
  status?: number;
  statusText?: string;
  json?: unknown;
  text?: string;
}): Response {
  return {
    ok: init.ok ?? true,
    status: init.status ?? 200,
    statusText: init.statusText ?? 'OK',
    json: async (): Promise<unknown> => Promise.resolve(init.json ?? REVIEWED_BASEMAP),
    text: async (): Promise<string> => Promise.resolve(init.text ?? ''),
  } as unknown as Response;
}

const zipFile = (name = 'World Imagery.zip'): File =>
  new File(['PK\u0003\u0004'], name, { type: 'application/zip' });

describe('basemapImportValidateUrl', () => {
  it('points at the BFF REST endpoint, alongside the export route', () => {
    expect(basemapImportValidateUrl()).toBe(
      'SERVICE_PROTOCOLSERVICE_NAME/api/basemaps/import/validate'
    );
  });
});

describe('fetchBasemapImportValidation', () => {
  const fetchMock = jest.fn();

  beforeEach(() => {
    jest.clearAllMocks();
    global.fetch = fetchMock as unknown as typeof fetch;
  });

  it('POSTs the File as multipart form data, leaving the content type to the browser', async () => {
    fetchMock.mockResolvedValueOnce(response({}));
    const file = zipFile();

    await fetchBasemapImportValidation(file);

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('SERVICE_PROTOCOLSERVICE_NAME/api/basemaps/import/validate');
    expect(init.method).toBe('POST');
    expect(init.body).toBeInstanceOf(FormData);
    const sent = (init.body as FormData).get(IMPORT_PACKAGE_FIELD_NAME) as File;
    expect(sent).toBeInstanceOf(File);
    expect(sent.name).toBe(file.name);
    expect(sent.type).toBe(file.type);
    expect(sent.size).toBe(file.size);
    expect(init.headers).toBeUndefined();
  });

  it('returns the reviewed basemap as plain data', async () => {
    fetchMock.mockResolvedValueOnce(response({}));

    await expect(fetchBasemapImportValidation(zipFile())).resolves.toEqual(REVIEWED_BASEMAP);
  });

  it('throws the message the BFF reported, so the panel can show what went wrong', async () => {
    fetchMock.mockResolvedValueOnce(
      response({
        ok: false,
        status: 400,
        text: JSON.stringify({ message: 'the package is not a valid ZIP archive' }),
      })
    );

    await expect(fetchBasemapImportValidation(zipFile())).rejects.toThrow(
      'the package is not a valid ZIP archive'
    );
  });

  it('falls back to the status line when the error body carries no message', async () => {
    fetchMock.mockResolvedValueOnce(
      response({ ok: false, status: 413, statusText: 'Payload Too Large', text: '' })
    );

    await expect(fetchBasemapImportValidation(zipFile())).rejects.toThrow('413 Payload Too Large');
  });
});
