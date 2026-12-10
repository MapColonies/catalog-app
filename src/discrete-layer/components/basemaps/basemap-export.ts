import CONFIG from '../../../common/config';

const RFC_5987_FILENAME = /filename\*\s*=\s*UTF-8''([^;]+)/i;
const QUOTED_FILENAME = /filename\s*=\s*"([^"]+)"/i;
const BARE_FILENAME = /filename\s*=\s*([^;"]+)/i;
const PATH_SEPARATORS = /[/\\]/g;
const DEFAULT_EXPORT_FILE_NAME = 'basemap.zip';
const ZIP_EXTENSION = '.zip';

export interface BasemapExportDownload {
  blob: Blob;
  fileName: string;
}

export const basemapExportUrl = (basemapId: string): string =>
  `${CONFIG.SERVICE_PROTOCOL}${CONFIG.SERVICE_NAME}/api/basemaps/${encodeURIComponent(
    basemapId
  )}/export`;

const decodeFileNameStar = (encoded: string): string | undefined => {
  try {
    return decodeURIComponent(encoded.trim());
  } catch {
    return undefined;
  }
};

const fromContentDisposition = (contentDisposition: string | null): string | undefined => {
  if (contentDisposition === null) return undefined;
  const encoded = RFC_5987_FILENAME.exec(contentDisposition)?.[1];
  const candidate =
    (encoded !== undefined ? decodeFileNameStar(encoded) : undefined) ??
    QUOTED_FILENAME.exec(contentDisposition)?.[1] ??
    BARE_FILENAME.exec(contentDisposition)?.[1];
  return candidate?.trim();
};

export const resolveExportFileName = (
  contentDisposition: string | null,
  basemapName?: string
): string => {
  const fromHeader = fromContentDisposition(contentDisposition);
  const fromName =
    basemapName !== undefined && basemapName.trim().length > 0
      ? `${basemapName.trim()}${ZIP_EXTENSION}`
      : undefined;
  const fileName = (fromHeader ?? fromName ?? DEFAULT_EXPORT_FILE_NAME).replace(
    PATH_SEPARATORS,
    '_'
  );
  return fileName.length > 0 ? fileName : DEFAULT_EXPORT_FILE_NAME;
};

const readErrorMessage = async (response: Response): Promise<string> => {
  try {
    const text = await response.text();
    const parsed = JSON.parse(text) as { message?: string };
    return parsed.message ?? text;
  } catch {
    return `${response.status} ${response.statusText}`;
  }
};

export const fetchBasemapExport = async (
  basemapId: string,
  basemapName?: string
): Promise<BasemapExportDownload> => {
  const response = await fetch(basemapExportUrl(basemapId));
  if (!response.ok) {
    throw new Error(await readErrorMessage(response));
  }
  return {
    blob: await response.blob(),
    fileName: resolveExportFileName(response.headers.get('content-disposition'), basemapName),
  };
};
