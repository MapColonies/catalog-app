import { ProtocolType } from '@map-colonies/types/dist/enums/common/metadata/protocolType';

export { ProtocolType };

/** Protocols of imagery (raster) layers that Cesium can consume: a subset of `ProtocolType`. */
export { BasemapSupportedImageryProtocolsType as ImageryProtocolType } from '@map-colonies/app-shared/basemap';

export const toProtocol = (val: string | undefined): ProtocolType => val as ProtocolType;
