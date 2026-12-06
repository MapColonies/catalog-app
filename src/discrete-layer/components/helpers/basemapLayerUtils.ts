import { IBaseMaps, IRasterLayer } from '@map-colonies/react-components';
import { ProtocolType } from '../../../common/models/protocol-type.enum';
import { LinkType } from '../../../common/models/link-type.enum';
import { LayerRasterRecordModelType, LinkModelType, SourceType } from '../../models';
import { BasemapModelType } from '../../models/BasemapModel';
import { BasemapLayerSourceUnion } from '../../models/BasemapLayerSourceModelSelector';
import { CatalogResourceSourceModelType } from '../../models/CatalogResourceSourceModel';
import { ExternalLayerDetailsModelType } from '../../models/ExternalLayerDetailsModel';
import { ExternalLayerSourceModelType } from '../../models/ExternalLayerSourceModel';
import { ResourceResolutionStatus } from '../../models/ResourceResolutionStatusEnum';
import { Domain } from '../../../common/models/domain';
import { CapabilityModelType } from '../../models/CapabilityModel';
import { CatalogResourceSourceProps } from '../../models/CatalogResourceSourceModelBase.props';
import { LayerMetadataMixedUnion } from '../../models/LayerMetadataMixedModelSelector';
import { RecordType } from '../../models/RecordTypeEnum';
import { buildRasterLayerFromRecord, getLinksArrWithTokens, getTokenParam } from './layersUtils';
import { WmtsOptionsInput, XyzOptionsInput } from '@map-colonies/react-components/dist/schemas';
import { omitDeep } from '../../../common/helpers/object';
import { BasemapLayerProps } from '../../models/BasemapLayerModelBase.props';

const UNRESOLVED_PLACEHOLDER_URL = 'about:blank?{z}/{x}/{y}';

export const isCatalogSource = (
  source?: BasemapLayerSourceUnion
): source is CatalogResourceSourceModelType => source?.type === SourceType.CATALOG_RESOURCE;

export const isResolvedCatalogSource = (
  source?: BasemapLayerSourceUnion
): source is CatalogResourceSourceModelType & { layer: LayerRasterRecordModelType } =>
  isCatalogSource(source) &&
  source.status === ResourceResolutionStatus.RESOLVED &&
  source.layer != null;

export const isUnresolvedLayer = ({ source }: BasemapLayerProps): boolean => {
  return isCatalogSource(source) && !isResolvedCatalogSource(source);
};

export const isExternalSource = (
  source?: BasemapLayerSourceUnion
): source is ExternalLayerSourceModelType => source?.type === SourceType.EXTERNAL;

export const getBasemapLayerName = (source?: BasemapLayerSourceUnion): string | undefined => {
  if (isExternalSource(source)) {
    return source.details?.name;
  }
  if (!isCatalogSource(source)) {
    return undefined;
  }
  return source.layer?.productName ?? source.uniqueness?.productId;
};

export const buildRasterLayerFromBasemapLayer = (
  basemapLayer: BasemapLayerProps
): IRasterLayer | undefined => {
  // `id`/`order`/`opacity` are non-nullable in the GraphQL schema, and `shouldBeUsedInModelDraping` is
  // selected explicitly - mst-gql still types every field as possibly-undefined (its generic generated
  // defensive typing), so these are narrowed once here rather than cast at every return below.
  const source = basemapLayer.source as BasemapLayerSourceUnion | undefined;
  const id = basemapLayer.id as string;
  const order = basemapLayer.order as number;
  const opacity = basemapLayer.opacity as number;
  const shouldBeUsedInModelDraping = basemapLayer.shouldBeUsedInModelDraping ?? undefined;

  if (isExternalSource(source)) {
    const rawDetails: Partial<ExternalLayerDetailsModelType> = source.details ?? {};
    const details = omitDeep(rawDetails, ['__typename']) as Pick<
      ExternalLayerDetailsModelType,
      'protocol' | 'name' | 'url' | 'extras'
    >;
    const { protocol, name, url, extras } = details;
    const rest = (extras ?? {}) as Record<string, unknown>;

    if (protocol === LinkType.XYZ) {
      return {
        id,
        type: ProtocolType.XYZ,
        opacity,
        zIndex: order,
        show: true,
        shouldBeUsedInModelDraping,
        noAuth: true,
        layerRecord: { productName: name },
        options: {
          ...rest,
          url: url as string,
        } satisfies XyzOptionsInput,
      };
    }

    if (protocol === LinkType.WMTS) {
      return {
        id,
        type: ProtocolType.WMTS,
        opacity,
        zIndex: order,
        show: true,
        shouldBeUsedInModelDraping,
        noAuth: true,
        layerRecord: { productName: name },
        options: {
          ...rest,
          url: url as string,
          layer: (rest.layer as string | undefined) ?? 'XXX_DEFAULT_layer_XXX',
          style: (rest.style as string | undefined) ?? 'default',
          format: (rest.format as string | undefined) ?? 'image/png',
          tileMatrixSetID:
            (rest.tileMatrixSetID as string | undefined) ?? 'XXX_DEFAULT_tileMatrixSetID_XXX',
        } satisfies WmtsOptionsInput,
      };
    }

    return undefined;
  }

  if (!isResolvedCatalogSource(source)) {
    // An unresolved catalog layer cannot be drawn, but must survive editing and saving: it stays as a hidden
    // placeholder (never requests tiles) that only carries the data, so the map remains the single source.
    return isCatalogSource(source)
      ? {
          id,
          type: ProtocolType.XYZ,
          opacity,
          zIndex: order,
          show: false,
          skipRelevancyCheck: true,
          shouldBeUsedInModelDraping,
          noAuth: true,
          options: { url: UNRESOLVED_PLACEHOLDER_URL } satisfies XyzOptionsInput,
        }
      : undefined;
  }

  // `buildRasterLayerFromRecord` strips `__typename` recursively from `record` itself; `source.layer` is passed through as-is.
  const rasterLayer = buildRasterLayerFromRecord(source.layer, source.capabilities, {
    opacity,
    zIndex: order,
    shouldBeUsedInModelDraping,
  });

  // The map layer id must be the basemap layer id (as for external layers), not the catalog record id:
  // the record id is not unique per basemap layer and does not match the ids used by the store and the composer.
  // `layerRecord` is what the map reads the layer's name (Active Layers), legend and links from.
  return (
    rasterLayer && {
      ...rasterLayer,
      id,
      layerRecord: {
        ...source.layer,
        links: getLinksArrWithTokens([...(source.layer.links as LinkModelType[])]),
      },
    }
  );
};

const withTokenParam = (url: string): string =>
  url.startsWith('data:') ? url : `${url}${getTokenParam()}`;

/** The only place `IBaseMaps` is built: it is the shape the Cesium/OL map components take, the app itself works with `BasemapModelType`. */
export const toIBaseMaps = (basemaps: BasemapModelType[] | undefined): IBaseMaps => ({
  maps: (basemaps ?? []).map((basemap) => ({
    id: basemap.id,
    title: basemap.name,
    thumbnail: basemap.thumbnail?.url ? withTokenParam(basemap.thumbnail.url) : undefined,
    isCurrent: basemap.isCurrent,
    isForPreview: basemap.isForPreview,
    baseRasterLayers: (basemap.layers ?? [])
      .map((layer) => buildRasterLayerFromBasemapLayer(layer))
      .filter((layer): layer is IRasterLayer => layer !== undefined),
  })),
});

export const toCatalogResourceSource = (
  layer: LayerMetadataMixedUnion,
  capabilities: CapabilityModelType | null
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
          productType: rasterLayer.productType,
        },
        capabilities,
        layer: JSON.parse(JSON.stringify(rasterLayer)) as LayerRasterRecordModelType,
      };
    }
    default:
      return undefined;
  }
};
