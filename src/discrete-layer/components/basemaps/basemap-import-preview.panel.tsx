import React, { useMemo } from 'react';
import { observer } from 'mobx-react';
import { useIntl } from 'react-intl';
import { Box } from '@map-colonies/react-components';
import { Icon, Typography } from '@map-colonies/react-core';
import { useStore } from '../../models';
import { BasemapLayerProps } from '../../models/BasemapLayerModelBase.props';
import { SourceType } from '../../models/SourceTypeEnum';
import { PanelActions } from '../../../common/components/panel-actions/panel-actions';
import { getBasemapLayerName, isUnresolvedLayer } from '../helpers/basemapLayerUtils';
import type { BasemapsPanelProps } from './basemaps-router';

import './basemap-import-preview.panel.css';

const SOURCE_TYPE_LABEL_IDS: Record<SourceType, string> = {
  [SourceType.CATALOG_RESOURCE]: 'basemap.composer.layers.source.catalog-resolved',
  [SourceType.EXTERNAL]: 'basemap.composer.layers.source.external',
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

const PreviewLayerRow: React.FC<{ layer: BasemapLayerProps; position: number }> = ({
  layer,
  position,
}) => {
  const intl = useIntl();
  const { source } = layer;
  const name = getBasemapLayerName(source);
  const isUnresolved = isUnresolvedLayer(layer);
  const unresolvedClass = isUnresolved ? 'basemapImportPreviewRowUnresolved' : undefined;

  return (
    <>
      <tr className={unresolvedClass}>
        <td className="basemapImportPreviewCellIndex">{position}</td>
        <td className="basemapImportPreviewCellName">
          <span title={name}>{name ?? layer.id}</span>
        </td>
        <td>{intl.formatMessage({ id: SOURCE_TYPE_LABEL_IDS[source?.type as SourceType] })}</td>
      </tr>
      {isUnresolved && (
        <tr className={`basemapImportPreviewDetailsRow ${unresolvedClass as string}`}>
          <td />
          <td colSpan={2}>
            {intl.formatMessage({ id: 'basemap.import-preview.layer.unresolved' })}
          </td>
        </tr>
      )}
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

    const hasRoleAssignment =
      importedBasemap.isCurrent === true || importedBasemap.isForPreview === true;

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
              {hasRoleAssignment && (
                <Box className="basemapImportPreviewRolesWarning warning">
                  <Icon className="mc-icon-Status-Warnings" />
                  <Typography tag="span">
                    {intl.formatMessage({ id: 'basemap.import-preview.roles-warning' })}
                  </Typography>
                </Box>
              )}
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
              {hasUnresolvedLayers && (
                <Typography tag="span" className="basemapImportPreviewUnresolvedNotice">
                  {intl.formatMessage(
                    { id: 'basemap.import-preview.unresolved-notice' },
                    { count: unresolvedCount }
                  )}
                </Typography>
              )}
            </Box>
            <Box className="basemapImportPreviewGrid">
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
                    </tr>
                  </thead>
                  <tbody>
                    {layers.map((layer, index) => (
                      <PreviewLayerRow key={layer.id} layer={layer} position={index + 1} />
                    ))}
                  </tbody>
                </table>
              )}
            </Box>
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
