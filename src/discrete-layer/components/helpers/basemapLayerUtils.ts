import { IBaseMaps, IRasterLayer } from '@map-colonies/react-components';
import {
  buildRasterLayerFromBasemapLayer as buildSharedRasterLayer,
  toIBaseMaps as toSharedIBaseMaps,
} from '@map-colonies/react-components/bridge';
import {
  getBasemapLayerName,
  isCatalogResourceSource,
  isExternalLayerSource,
  isResolvedCatalogResourceSource,
  isUnresolvedCatalogResourceSource,
} from '@map-colonies/app-shared/basemap';
import { ImageryProtocolType, ProtocolType } from '../../../common/models/protocol-type.enum';
import { IEnumsMapType } from '../../../common/contexts/enumsMap.context';
import { Domain } from '../../../common/models/domain';
import { LayerRasterRecordModelType, LinkModelType, SourceType } from '../../models';
import { BasemapModelType } from '../../models/BasemapModel';
import { BasemapLayerProps } from '../../models/BasemapLayerModelBase.props';
import { BasemapLayerSourceUnion } from '../../models/BasemapLayerSourceModelSelector';
import { CapabilityModelType } from '../../models/CapabilityModel';
import { CatalogResourceSourceModelType } from '../../models/CatalogResourceSourceModel';
import { CatalogResourceSourceProps } from '../../models/CatalogResourceSourceModelBase.props';
import { ExternalLayerSourceModelType } from '../../models/ExternalLayerSourceModel';
import { ExternalLayerSourceProps } from '../../models/ExternalLayerSourceModelBase.props';
import { LayerMetadataMixedUnion } from '../../models/LayerMetadataMixedModelSelector';
import { RecordType } from '../../models/RecordTypeEnum';
import { ResourceResolutionStatus } from '../../models/ResourceResolutionStatusEnum';
import { DEFAULT_LAYER_MANAGER_META_MAPPING } from './generateLayerComponent';
import { getLinksArrWithTokens, withTokenParam } from './layersUtils';

export const MIN_OPACITY_PERCENT = 0;
export const MAX_OPACITY_PERCENT = 100;

const UNRESOLVED_PLACEHOLDER_URL = 'about:blank?{z}/{x}/{y}';

export const isCatalogSource = (
  source?: BasemapLayerSourceUnion
): source is CatalogResourceSourceModelType => {
  const isCatalog = isCatalogResourceSource(source);
  return isCatalog;
};

export const isResolvedCatalogSource = (
  source?: BasemapLayerSourceUnion
): source is CatalogResourceSourceModelType & { layer: LayerRasterRecordModelType } => {
  const isResolved = isResolvedCatalogResourceSource(source);
  return isResolved;
};

export const isUnresolvedLayer = ({ source }: BasemapLayerProps): boolean => {
  const isUnresolved = isUnresolvedCatalogResourceSource(source);
  return isUnresolved;
};

export const isExternalSource = (
  source?: BasemapLayerSourceUnion
): source is ExternalLayerSourceModelType => {
  const isExternal = isExternalLayerSource(source);
  return isExternal;
};

export const buildRasterLayerFromBasemapLayer = (
  basemapLayer: BasemapLayerProps
): IRasterLayer | undefined => {
  if (isUnresolvedLayer(basemapLayer)) {
    // An unresolved catalog layer cannot be drawn, but must survive editing and saving: it stays as a hidden
    // placeholder that never requests tiles.
    const placeholder: IRasterLayer = {
      id: basemapLayer.id as string,
      type: ProtocolType.XYZ,
      opacity: basemapLayer.opacity as number,
      zIndex: basemapLayer.order as number,
      show: false,
      isBroken: true,
      skipRelevancyCheck: true,
      shouldBeUsedInModelDraping: basemapLayer.shouldBeUsedInModelDraping ?? undefined,
      noAuth: true,
      // Name only, for Active Layers: there is no record to take links or legends from
      layerRecord: { productName: getBasemapLayerName(basemapLayer.source) },
      options: { url: UNRESOLVED_PLACEHOLDER_URL },
    };
    return placeholder;
  }

  const source = basemapLayer.source as BasemapLayerSourceUnion | undefined;
  const rasterLayer = buildSharedRasterLayer(
    // Same fields as app-shared's BasemapLayerOutput, but mst-gql types every field of the GraphQL model as optional
    // (and shouldBeUsedInModelDraping as nullable), so it doesn't type-check against the real type
    //@ts-ignore
    basemapLayer,
    DEFAULT_LAYER_MANAGER_META_MAPPING
  );
  if (rasterLayer === undefined || !isResolvedCatalogSource(source)) {
    return rasterLayer;
  }

  // `layerRecord` is what the map reads the layer's name (Active Layers), legend and links from: it stays the record
  // model itself (layer details read its `__typename`), with links carrying the access token.
  const catalogLayer: IRasterLayer = {
    ...rasterLayer,
    layerRecord: {
      ...source.layer,
      links: getLinksArrWithTokens([...(source.layer.links as LinkModelType[])]),
    },
  };
  return catalogLayer;
};

/** The only place `IBaseMaps` is built: it is the shape the Cesium/OL map components take, the app itself works with `BasemapModelType`. */
export const toIBaseMaps = (basemaps: BasemapModelType[] | undefined): IBaseMaps => {
  const { maps } = toSharedIBaseMaps(
    // Same fields as app-shared's Basemap, but mst-gql types every field of the GraphQL models as optional, so they
    // don't type-check against the real type
    //@ts-ignore
    basemaps ?? [],
    DEFAULT_LAYER_MANAGER_META_MAPPING,
    {
      resolveThumbnailUrl: withTokenParam,
      buildRasterLayer: (basemapLayer): IRasterLayer | undefined => {
        const rasterLayer = buildRasterLayerFromBasemapLayer(basemapLayer as BasemapLayerProps);
        return rasterLayer;
      },
    }
  );
  const baseMaps: IBaseMaps = {
    maps: maps.map((map) => {
      const isBroken = map.baseRasterLayers.some((layer) => {
        const isBrokenLayer = layer.isBroken === true;
        return isBrokenLayer;
      });
      const mapWithStatus = { ...map, isBroken };
      return mapWithStatus;
    }),
  };
  return baseMaps;
};

/**
 * Source of an EXTERNAL layer, built from what the external layer panel edits: the protocol, the layer's name and the
 * validated options. `url` is a field of its own on the details, the remaining options are carried in `extras`.
 */
export const toExternalLayerSource = (
  protocol: ImageryProtocolType,
  name: string,
  options: Record<string, unknown>
): ExternalLayerSourceProps => {
  const { url, ...extras } = options;
  return {
    type: SourceType.EXTERNAL,
    status: ResourceResolutionStatus.RESOLVED,
    details: { protocol, name, url: url as string, extras },
  };
};

export const toCatalogResourceSource = (
  layer: LayerMetadataMixedUnion,
  capabilities: CapabilityModelType | null,
  enums: IEnumsMapType
): CatalogResourceSourceProps | undefined => {
  switch (layer.type) {
    case RecordType.RECORD_RASTER: {
      const rasterLayer = layer as LayerRasterRecordModelType;
      return {
        type: SourceType.CATALOG_RESOURCE,
        domain: Domain.RASTER,
        status: ResourceResolutionStatus.RESOLVED,
        uniqueness: {
          productId: rasterLayer.productId,
          productType: enums[rasterLayer.productType as string]?.realValue,
        },
        capabilities,
        layer: JSON.parse(JSON.stringify(rasterLayer)) as LayerRasterRecordModelType,
      };
    }
    default:
      return undefined;
  }
};
