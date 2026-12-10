import React, { useMemo } from 'react';
import { observer } from 'mobx-react';
import { useIntl } from 'react-intl';
import { Box } from '@map-colonies/react-components';
import { Icon, Typography } from '@map-colonies/react-core';
import { useStore } from '../../models';
import { BasemapLayerProps } from '../../models/BasemapLayerModelBase.props';
import { SourceType } from '../../models/SourceTypeEnum';
import { PanelActions } from '../../../common/components/panel-actions/panel-actions';
import {
  getBasemapLayerName,
  isCatalogSource,
  isExternalSource,
  isUnresolvedLayer,
} from '../helpers/basemapLayerUtils';
import type { BasemapsPanelProps } from './basemaps-router';

import './basemap-import-preview.panel.css';

const SOURCE_TYPE_LABEL_IDS: Record<SourceType, string> = {
  [SourceType.CATALOG_RESOURCE]: 'basemap.composer.layers.source.catalog-resolved',
  [SourceType.EXTERNAL]: 'basemap.composer.layers.source.external',
};

const PreviewField: React.FC<{ labelId: string; children: React.ReactNode }> = ({
  labelId,
  children,
}) => {
  const intl = useIntl();
  return (
    <Box className="basemapImportPreviewField">
      <Typography tag="span" className="basemapImportPreviewFieldLabel">
        {intl.formatMessage({ id: labelId })}
      </Typography>
      <Typography tag="span" className="basemapImportPreviewFieldValue">
        {children}
      </Typography>
    </Box>
  );
};

const PreviewRole: React.FC<{ labelId: string; isOn: boolean }> = ({ labelId, isOn }) => {
  const intl = useIntl();
  return (
    <Box
      className={
        isOn ? 'basemapImportPreviewRole basemapImportPreviewRoleOn' : 'basemapImportPreviewRole'
      }
    >
      <Icon icon={isOn ? 'check_box' : 'check_box_outline_blank'} />
      <Typography tag="span">{intl.formatMessage({ id: labelId })}</Typography>
    </Box>
  );
};

const LayerResource: React.FC<{ layer: BasemapLayerProps }> = ({ layer }) => {
  const { source } = layer;
  if (isCatalogSource(source)) {
    return (
      <>
        <PreviewField labelId="field-names.raster.productId">
          {source.uniqueness?.productId}
        </PreviewField>
        <PreviewField labelId="field-names.raster.productType">
          {source.uniqueness?.productType}
        </PreviewField>
      </>
    );
  }
  if (isExternalSource(source)) {
    return <PreviewField labelId="basemaps.options.field.url">{source.details?.url}</PreviewField>;
  }
  return null;
};

const PreviewLayerRows: React.FC<{ layer: BasemapLayerProps; position: number }> = ({
  layer,
  position,
}) => {
  const intl = useIntl();
  const { source } = layer;
  const isUnresolved = isUnresolvedLayer(layer);
  const unresolvedClass = isUnresolved ? ' basemapImportPreviewRowUnresolved' : '';
  const name = getBasemapLayerName(source);

  return (
    <>
      <tr className={isUnresolved ? 'basemapImportPreviewRowUnresolved' : undefined}>
        <td className="basemapImportPreviewCellIndex basemapImportPreviewCellTop">{position}</td>
        <td className="basemapImportPreviewCellName basemapImportPreviewCellTop">
          <span title={name}>{name ?? layer.id}</span>
        </td>
        <td className="basemapImportPreviewCellTop">
          {intl.formatMessage({ id: SOURCE_TYPE_LABEL_IDS[source?.type as SourceType] })}
        </td>
        <td className="basemapImportPreviewCellOpacity basemapImportPreviewCellTop">
          {`${Math.round((layer.opacity ?? 0) * 100)}%`}
        </td>
      </tr>
      <tr className={`basemapImportPreviewDetailsRow${unresolvedClass}`}>
        <td />
        <td colSpan={3}>
          <Box className="basemapImportPreviewDetails">
            <LayerResource layer={layer} />
            {layer.shouldBeUsedInModelDraping === true && (
              <Typography tag="span" className="basemapImportPreviewChip">
                {intl.formatMessage({ id: 'basemap.composer.layers.model-draping' })}
              </Typography>
            )}
          </Box>
        </td>
      </tr>
    </>
  );
};

export const BasemapImportPreview: React.FC<BasemapsPanelProps<'BasemapImportPreview'>> = observer(
  ({ navigation }) => {
    const intl = useIntl();
    const { basemapsStore } = useStore();
    const importedBasemap = basemapsStore.importedBasemap;

    const layers = useMemo((): BasemapLayerProps[] => {
      return [...(importedBasemap?.layers ?? [])].sort(
        (l1, l2) => (l1.order ?? 0) - (l2.order ?? 0)
      );
    }, [importedBasemap]);

    const unresolvedCount = layers.filter((layer) => isUnresolvedLayer(layer)).length;
    const hasUnresolvedLayers = unresolvedCount > 0;

    if (importedBasemap === undefined) {
      return null;
    }

    return (
      <Box className="basemapImportPreviewPanel">
        <Box className="basemapImportPreviewBody">
          <Typography tag="h5" className="basemapImportPreviewName">
            {importedBasemap.name}
          </Typography>

          <Box className="basemapImportPreviewHeader">
            <Box className="basemapImportPreviewThumbnail">
              {importedBasemap.thumbnail?.url !== undefined &&
              importedBasemap.thumbnail.url !== '' ? (
                <img src={importedBasemap.thumbnail.url} alt={importedBasemap.name} />
              ) : (
                <Typography tag="span" className="basemapImportPreviewThumbnailEmpty">
                  {intl.formatMessage({ id: 'thumbnail-capture.empty' })}
                </Typography>
              )}
            </Box>
            <Box className="basemapImportPreviewRoles">
              <PreviewRole
                labelId="basemap.composer.comprehensive-change.current"
                isOn={importedBasemap.isCurrent === true}
              />
              <PreviewRole
                labelId="basemap.composer.comprehensive-change.preview"
                isOn={importedBasemap.isForPreview === true}
              />
            </Box>
          </Box>

          <Box className="basemapImportPreviewSection">
            <Box className="basemapImportPreviewSectionHeader">
              <Typography tag="span" className="basemapImportPreviewSectionTitle">
                {intl.formatMessage(
                  { id: 'basemap.import-preview.layers.title' },
                  { count: layers.length }
                )}
              </Typography>
              {unresolvedCount > 0 && (
                <Typography tag="span" className="basemapImportPreviewUnresolvedNotice">
                  {intl.formatMessage(
                    { id: 'basemap.import-preview.unresolved-notice' },
                    { count: unresolvedCount }
                  )}
                </Typography>
              )}
            </Box>
            {layers.length === 0 ? (
              <Typography tag="span" className="basemapImportPreviewEmptyLayers">
                {intl.formatMessage({ id: 'basemap.composer.no-layers' })}
              </Typography>
            ) : (
              <table className="basemapImportPreviewTable">
                <thead>
                  <tr>
                    <th className="basemapImportPreviewCellIndex" />
                    <th className="basemapImportPreviewCellName">
                      {intl.formatMessage({ id: 'basemap.composer.layers.name' })}
                    </th>
                    <th>{intl.formatMessage({ id: 'basemap.composer.layers.source' })}</th>
                    <th className="basemapImportPreviewCellOpacity">
                      {intl.formatMessage({ id: 'basemap.composer.layers.opacity' })}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {layers.map((layer, index) => (
                    <PreviewLayerRows key={layer.id} layer={layer} position={index + 1} />
                  ))}
                </tbody>
              </table>
            )}
          </Box>
        </Box>

        <PanelActions
          primaryLabelId="general.next-btn.text"
          errors={
            hasUnresolvedLayers
              ? [
                  {
                    errText: intl.formatMessage(
                      { id: 'basemap.import-preview.unresolved-blocks-next' },
                      { count: unresolvedCount }
                    ),
                    level: 'error',
                  },
                ]
              : undefined
          }
          isPrimaryDisabled={hasUnresolvedLayers}
          onPrimary={(): void =>
            navigation.replace('BasemapComposer', { id: undefined, imported: true })
          }
          onCancel={(): void => {
            basemapsStore.clearImportedBasemap();
            navigation.goBack();
          }}
        />
      </Box>
    );
  }
);
