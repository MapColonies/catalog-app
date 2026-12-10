import CONFIG from '../../../common/config';

export const basemapsApiUrl = (path: string): string =>
  `${CONFIG.SERVICE_PROTOCOL}${CONFIG.SERVICE_NAME}/api/basemaps/${path}`;

export const readErrorMessage = async (response: Response): Promise<string> => {
  try {
    const text = await response.text();
    const parsed = JSON.parse(text) as { message?: string };
    return parsed.message ?? text;
  } catch {
    return `${response.status} ${response.statusText}`;
  }
};
