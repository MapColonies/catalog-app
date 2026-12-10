import '../../../__mocks__/confEnvShim';
import { basemapExportUrl, fetchBasemapExport, resolveExportFileName } from './basemap-export';

const ZIP_BYTES = new Blob(['PK\u0003\u0004'], { type: 'application/zip' });

function response(init: {
  ok?: boolean;
  status?: number;
  statusText?: string;
  headers?: Record<string, string>;
  body?: Blob;
  text?: string;
}): Response {
  const headers = new Headers(init.headers ?? {});
  return {
    ok: init.ok ?? true,
    status: init.status ?? 200,
    statusText: init.statusText ?? 'OK',
    headers,
    blob: async (): Promise<Blob> => Promise.resolve(init.body ?? ZIP_BYTES),
    text: async (): Promise<string> => Promise.resolve(init.text ?? ''),
  } as unknown as Response;
}

describe('basemapExportUrl', () => {
  it('points at the BFF REST endpoint and encodes the basemap id', () => {
    expect(basemapExportUrl('a/b')).toBe('SERVICE_PROTOCOLSERVICE_NAME/api/basemaps/a%2Fb/export');
  });
});

describe('resolveExportFileName', () => {
  it('prefers the RFC 5987 filename*, which carries a non-ASCII name intact', () => {
    const header = `attachment; filename="___ ____.zip"; filename*=UTF-8''${encodeURIComponent(
      'מפת בסיס.zip'
    )}`;

    expect(resolveExportFileName(header, 'ignored')).toBe('מפת בסיס.zip');
  });

  it('falls back to the quoted filename when there is no filename*', () => {
    expect(resolveExportFileName('attachment; filename="World Imagery.zip"')).toBe(
      'World Imagery.zip'
    );
  });

  it('reads an unquoted filename', () => {
    expect(resolveExportFileName('attachment; filename=world.zip')).toBe('world.zip');
  });

  it('ignores a malformed filename* and uses the plain filename beside it', () => {
    expect(
      resolveExportFileName(`attachment; filename="world.zip"; filename*=UTF-8''%E0%A4%A`)
    ).toBe('world.zip');
  });

  it('falls back to the basemap name when the header did not survive the trip', () => {
    expect(resolveExportFileName(null, 'World Imagery')).toBe('World Imagery.zip');
  });

  it('falls back to a generic name when there is neither a header nor a usable basemap name', () => {
    expect(resolveExportFileName(null)).toBe('basemap.zip');
    expect(resolveExportFileName(null, '   ')).toBe('basemap.zip');
  });

  it('strips path separators out of whatever name it ends up with', () => {
    expect(resolveExportFileName('attachment; filename="../../etc/passwd.zip"')).toBe(
      '.._.._etc_passwd.zip'
    );
  });
});

describe('fetchBasemapExport', () => {
  const fetchMock = jest.fn<Promise<Response>, [string]>();

  beforeEach(() => {
    fetchMock.mockReset();
    global.fetch = fetchMock as unknown as typeof global.fetch;
  });

  it('returns the ZIP as a blob, named by the Content-Disposition', async () => {
    fetchMock.mockResolvedValueOnce(
      response({ headers: { 'content-disposition': 'attachment; filename="World Imagery.zip"' } })
    );

    const result = await fetchBasemapExport('b1', 'World Imagery');

    expect(fetchMock).toHaveBeenCalledWith('SERVICE_PROTOCOLSERVICE_NAME/api/basemaps/b1/export');
    expect(result.blob).toBe(ZIP_BYTES);
    expect(result.fileName).toBe('World Imagery.zip');
  });

  it('surfaces the message the BFF reported when the export failed', async () => {
    fetchMock.mockResolvedValueOnce(
      response({
        ok: false,
        status: 404,
        statusText: 'Not Found',
        text: JSON.stringify({ message: 'basemap "nope" was not found' }),
      })
    );

    await expect(fetchBasemapExport('nope')).rejects.toThrow('basemap "nope" was not found');
  });

  it('falls back to the status line when the error body is not JSON', async () => {
    fetchMock.mockResolvedValueOnce(
      response({ ok: false, status: 500, statusText: 'Internal Server Error', text: '' })
    );

    await expect(fetchBasemapExport('b1')).rejects.toThrow('500 Internal Server Error');
  });
});
