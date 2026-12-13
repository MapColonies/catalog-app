import { BasemapModelType } from '../../models/BasemapModel';
import { basemapsApiUrl, readErrorMessage } from './basemap-rest';

export const IMPORT_PACKAGE_FIELD_NAME = 'package';

const PACKAGE_TOO_LARGE_STATUS = 413;

export class ImportPackageTooLargeError extends Error {
  public constructor(message: string) {
    super(message);
    this.name = 'ImportPackageTooLargeError';
  }
}

export const basemapImportValidateUrl = (): string => basemapsApiUrl('import/validate');

export const fetchBasemapImportValidation = async (file: File): Promise<BasemapModelType> => {
  const body = new FormData();
  body.append(IMPORT_PACKAGE_FIELD_NAME, file, file.name);

  const response = await fetch(basemapImportValidateUrl(), { method: 'POST', body });
  if (!response.ok) {
    const message = await readErrorMessage(response);
    throw response.status === PACKAGE_TOO_LARGE_STATUS
      ? new ImportPackageTooLargeError(message)
      : new Error(message);
  }
  return (await response.json()) as BasemapModelType;
};
