import { BasemapModelType } from '../../models/BasemapModel';
import { basemapsApiUrl, readErrorMessage } from './basemap-rest';

export const IMPORT_PACKAGE_FIELD_NAME = 'package';

export const basemapImportValidateUrl = (): string => basemapsApiUrl('import/validate');

export const fetchBasemapImportValidation = async (file: File): Promise<BasemapModelType> => {
  const body = new FormData();
  body.append(IMPORT_PACKAGE_FIELD_NAME, file, file.name);

  const response = await fetch(basemapImportValidateUrl(), { method: 'POST', body });
  if (!response.ok) {
    throw new Error(await readErrorMessage(response));
  }
  return (await response.json()) as BasemapModelType;
};
