import React, { useEffect, useMemo, useRef, useState } from 'react';
import { observer } from 'mobx-react';
import { clamp, isEmpty } from 'lodash';
import { useIntl } from 'react-intl';
import { Box, CesiumViewer } from '@map-colonies/react-components';
import {
  Checkbox,
  CollapsibleList,
  IconButton,
  SimpleListItem,
  TextField,
} from '@map-colonies/react-core';
import type { ColDef, ICellRendererParams } from 'ag-grid-community';
import TooltippedValue from '../../../../common/components/form/tooltipped.value';
import CONFIG from '../../../../common/config';
import {
  GridComponent,
  GridComponentOptions,
  GridRowDragEndEvent,
  GridRowDragLeaveEvent,
} from '../../../../common/components/grid';
import { FieldSet } from '../../../../common/components/fieldset/fieldset';
import { PanelActions } from '../../../../common/components/panel-actions/panel-actions';
import {
  THUMBNAIL_128_DIMENSIONS,
  ThumbnailCapture,
  useThumbnailCapture,
} from '../../../../common/components/thumbnail-capture';
import { isRtl } from '../../../../common/i18n/helpers';
import { BasemapLayerProps } from '../../../models/BasemapLayerModelBase.props';
import { BasemapTopLevelDetails } from '../../../models/basemapsManagementStore';
import { useStore } from '../../../models/RootStore';
import { SourceType } from '../../../models/SourceTypeEnum';
import { IError, formatError } from '../../helpers/errorUtils';
import { blobToDataUrl } from '../../layer-details/links-management/links-management.utils';
import { useMapViewer } from '../../map-container/cesium-map-viewer.bridge';
import {
  MAX_OPACITY_PERCENT,
  MIN_OPACITY_PERCENT,
  getBasemapLayerName,
  isUnresolvedLayer,
} from '../../helpers/basemapLayerUtils';
import type { BasemapsPanelProps } from '../basemaps-router';
import { BasemapAddLayerHeader } from './basemap-add-layer.header';
import { useBasemapValidation } from './basemap-validation.hook';

import './basemap-composer.panel.css';

const SOURCE_TYPE_LABEL_IDS: Record<SourceType, string> = {
  [SourceType.CATALOG_RESOURCE]: 'basemap.composer.layers.source.catalog-resolved',
  [SourceType.EXTERNAL]: 'basemap.composer.layers.source.external',
};

const BasemapThumbnail: React.FC<{
  mapViewer: CesiumViewer;
  thumbnailUrl?: string;
  onCaptured: (blob: Blob) => void;
}> = ({ mapViewer, thumbnailUrl, onCaptured }) => {
  const capture = useThumbnailCapture({
    mapViewer,
    dimensions: THUMBNAIL_128_DIMENSIONS,
    onCaptured,
  });
  return (
    <ThumbnailCapture thumbnailUrl={thumbnailUrl} capture={capture} showDimensionsLabel={false} />
  );
};

export const BasemapComposer: React.FC<BasemapsPanelProps<'BasemapComposer'>> = observer(
  ({ navigation, route }) => {
    const intl = useIntl();
    const store = useStore();
    const { basemapsStore } = store;
    const [saveErrors, setSaveErrors] = useState<IError[]>();
    const mapViewer = useMapViewer();
    const basemapId = route.params?.id;
    const isImported = route.params?.imported === true;

    const { validateBasemap, getBasemapFieldConfig } = useBasemapValidation();
    const [isNameTouched, setIsNameTouched] = useState<boolean>(false);
    const { draft } = basemapsStore;
    // The user may cancel while a save is still running, and there is then nothing left to close
    const isMountedRef = useRef(true);

    useEffect(() => {
      isMountedRef.current = true;
      return (): void => {
        isMountedRef.current = false;
      };
    }, []);

    useEffect(() => {
      basemapsStore.startComposing(basemapId, { imported: isImported });
      return (): void => {
        basemapsStore.stopComposing();
      };
    }, [basemapsStore, basemapId, isImported]);

    const save = async (): Promise<void> => {
      setSaveErrors(undefined);
      try {
        await basemapsStore.saveBasemap();
      } catch (error) {
        setSaveErrors(formatError(intl, error as Error));
        return;
      }
      basemapsStore.clearImportedBasemap();
      if (isMountedRef.current) {
        navigation.goBack();
      }
    };

    const addLayer = (sourceType: SourceType): void => {
      navigation.navigate('AddLayer', { sourceType });
    };

    const editLayer = (layerId: string): void => {
      navigation.navigate('UpdateLayer', { layerId });
    };

    // The grid gets new options, columns or rows on every change, which cancels a row drag in progress,
    // so they must keep their identity between renders that do not change the layers.
    const columnDefs = useMemo((): ColDef<BasemapLayerProps>[] => {
      return [
        {
          rowDrag: true,
          width: 50,
          maxWidth: 50,
          sortable: false,
          resizable: false,
          headerClass: 'basemapAddLayerHeaderCell',
          headerComponent: BasemapAddLayerHeader,
          headerComponentParams: { onSourceSelected: addLayer },
        },
        {
          valueGetter: ({ data }): string | undefined => {
            return getBasemapLayerName(data?.source) ?? data?.id;
          },
          headerName: intl.formatMessage({ id: 'basemap.composer.layers.name' }),
          headerTooltip: intl.formatMessage({ id: 'basemap.composer.layers.name' }),
          cellRenderer: ({
            value,
          }: ICellRendererParams<BasemapLayerProps, string>): JSX.Element => {
            return <TooltippedValue alwaysTooltip>{value}</TooltippedValue>;
          },
          flex: 1,
        },
        {
          valueGetter: ({ data }): string => {
            return intl.formatMessage({
              id: data && SOURCE_TYPE_LABEL_IDS[data?.source?.type as SourceType],
            });
          },
          headerName: intl.formatMessage({ id: 'basemap.composer.layers.source' }),
          width: 95,
          headerTooltip: intl.formatMessage({ id: 'basemap.composer.layers.source' }),
        },
        {
          valueGetter: ({ data }): number => Math.round((data?.opacity ?? 0) * 100),
          headerName: intl.formatMessage({ id: 'basemap.composer.layers.opacity' }),
          width: 90,
          headerTooltip: intl.formatMessage({ id: 'basemap.composer.layers.opacity' }),
          valueFormatter: ({ value }): string => `${String(value)}%`,
          editable: ({ data }): boolean => {
            return data !== undefined && !isUnresolvedLayer(data);
          },
          cellEditor: 'agNumberCellEditor',
          cellEditorParams: { min: MIN_OPACITY_PERCENT, max: MAX_OPACITY_PERCENT, precision: 0 },
          valueSetter: ({ data, newValue }): boolean => {
            const opacityPercent = Number(newValue);
            if (Number.isNaN(opacityPercent)) {
              return false;
            }
            const opacity = clamp(opacityPercent, MIN_OPACITY_PERCENT, MAX_OPACITY_PERCENT) / 100;
            basemapsStore.setDraftLayerOpacity(data.id as string, opacity);
            return false;
          },
        },
        {
          width: 60,
          cellClass: 'basemapLayerActionCell',
          cellRenderer: ({ data }: ICellRendererParams<BasemapLayerProps>): React.ReactElement => (
            <IconButton
              className="mc-icon-Edit1"
              disabled={data?.source === undefined || isUnresolvedLayer(data)}
              onClick={(): void => {
                if (data) {
                  editLayer(data.id as string);
                }
              }}
            />
          ),
        },
        {
          width: 50,
          cellClass: 'basemapLayerActionCell',
          cellRenderer: ({ data }: ICellRendererParams<BasemapLayerProps>): React.ReactElement => (
            <IconButton
              className="mc-icon-Delete"
              title={intl.formatMessage({ id: 'basemap.composer.layers.remove' })}
              onClick={(): void => {
                if (data) {
                  basemapsStore.removeDraftLayer(data.id as string);
                }
              }}
            />
          ),
        },
      ];
    }, [intl, basemapsStore]);

    const syncLayersOrder = ({ api }: GridRowDragEndEvent | GridRowDragLeaveEvent): void => {
      const layerIds: string[] = [];
      api.forEachNode((node) => {
        layerIds.push((node.data as BasemapLayerProps).id as string);
      });
      basemapsStore.setDraftLayersOrder(layerIds);
    };

    const gridOptions = useMemo((): GridComponentOptions => {
      return {
        enableRtl: isRtl(CONFIG.I18N.DEFAULT_LANGUAGE),
        domLayout: 'autoHeight',
        headerHeight: 40,
        rowHeight: 40,
        rowDragManaged: true,
        rowDragText: (params) => {
          return getBasemapLayerName(params.rowNode?.data?.source) ?? '';
        },
        overlayNoRowsTemplate: intl.formatMessage({
          id: 'basemap.composer.no-layers',
        }),
        suppressMovableColumns: true,
        suppressCellFocus: true,
        stopEditingWhenCellsLoseFocus: true,
        defaultColDef: {
          sortable: false,
          filter: false,
          resizable: false,
          suppressHeaderMenuButton: true,
        },
        rowClassRules: {
          basemapLayerUnresolved: ({ data }): boolean =>
            isUnresolvedLayer(data as BasemapLayerProps),
        },
        getRowId: ({ data }): string => (data as BasemapLayerProps).id as string,
        columnDefs,
        onRowDragEnd: syncLayersOrder,
        // Releasing the row outside the grid fires no `rowDragEnd`, only this, and the grid keeps the row
        // where it moved to, so the draft takes the order the grid ended up with.
        onRowDragLeave: syncLayersOrder,
      };
    }, [columnDefs]);

    if (draft === undefined) {
      return null;
    }

    const errors = validateBasemap(draft);
    // Only the name is a field the user can leave, so only it shows its error
    const fieldErrors: IError[] =
      isNameTouched && errors.name !== undefined ? formatError(intl, errors.name) ?? [] : [];

    const getFieldSetProps = (fieldName: string): { label?: string; isRequired: boolean } => {
      const field = getBasemapFieldConfig(fieldName);
      return {
        label: field?.label ? intl.formatMessage({ id: field.label }) : undefined,
        isRequired: field?.isRequired === true,
      };
    };

    return (
      <Box className="basemapComposerPanel">
        <Box className="basemapComposerBody">
          <TextField
            className="basemapComposerNameField"
            required
            placeholder={intl.formatMessage({ id: 'basemap.composer.new-basemap-name' })}
            name="name"
            value={draft.name}
            onChange={(event: React.FormEvent<HTMLInputElement>): void => {
              basemapsStore.updateDraftDetails({ name: event.currentTarget.value });
            }}
            onBlur={(): void => setIsNameTouched(true)}
            invalid={isNameTouched && errors.name !== undefined}
          />

          <FieldSet {...getFieldSetProps('layers')}>
            <GridComponent
              gridOptions={gridOptions}
              rowData={draft.layers}
              style={{ width: '100%' }}
            />
          </FieldSet>

          {mapViewer && (
            <FieldSet {...getFieldSetProps('thumbnail')}>
              <BasemapThumbnail
                mapViewer={mapViewer}
                thumbnailUrl={draft.thumbnail.url}
                onCaptured={(blob): void => {
                  void blobToDataUrl(blob).then((dataUrl) => {
                    basemapsStore.updateDraftDetails({ thumbnail: { url: dataUrl } });
                  });
                }}
              />
            </FieldSet>
          )}

          <CollapsibleList
            className="basemapComposerCollapsible"
            handle={
              <SimpleListItem
                text={intl.formatMessage({ id: 'basemap.composer.comprehensive-change.title' })}
                metaIcon="chevron_right"
              />
            }
          >
            <Box className="basemapComposerComprehensiveChangeOpenBody">
              <Checkbox
                label={intl.formatMessage({
                  id: 'basemap.composer.comprehensive-change.current',
                })}
                name="isCurrent"
                checked={draft.isCurrent}
                onChange={(event: React.ChangeEvent<HTMLInputElement>): void => {
                  basemapsStore.updateDraftDetails({ isCurrent: event.currentTarget.checked });
                }}
              />
              <Checkbox
                label={intl.formatMessage({
                  id: 'basemap.composer.comprehensive-change.preview',
                })}
                name="isForPreview"
                checked={draft.isForPreview}
                onChange={(event: React.ChangeEvent<HTMLInputElement>): void => {
                  basemapsStore.updateDraftDetails({ isForPreview: event.currentTarget.checked });
                }}
              />
            </Box>
          </CollapsibleList>
        </Box>

        <PanelActions
          errors={[...fieldErrors, ...(saveErrors ?? [])]}
          primaryLabelId="general.save-btn.text"
          isPrimaryDisabled={basemapsStore.isBusy || !isEmpty(errors)}
          onPrimary={(): void => {
            void save();
          }}
          onCancel={(): void => navigation.goBack()}
        />
      </Box>
    );
  }
);
