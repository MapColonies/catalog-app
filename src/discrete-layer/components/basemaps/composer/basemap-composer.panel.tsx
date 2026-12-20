import React, { useEffect, useMemo, useRef, useState } from 'react';
import { observer } from 'mobx-react';
import { useFormik } from 'formik';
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
import { withThumbnailCacheBuster } from '../../../../common/helpers/thumbnail-cache-buster';
import { isRtl } from '../../../../common/i18n/helpers';
import { BasemapLayerProps } from '../../../models/BasemapLayerModelBase.props';
import { CatalogResourceSourceModelType } from '../../../models/CatalogResourceSourceModel';
import { RasterUniquenessProps } from '../../../models/RasterUniquenessModelBase.props';
import { useStore } from '../../../models/RootStore';
import { SourceType } from '../../../models/SourceTypeEnum';
import { IError, formatError } from '../../helpers/errorUtils';
import { blobToDataUrl } from '../../layer-details/links-management/links-management.utils';
import { useMapViewer } from '../../map-container/cesium-map-viewer.bridge';
import {
  MAX_OPACITY_PERCENT,
  MIN_OPACITY_PERCENT,
  getBasemapLayerName,
  isCatalogSource,
  isUnresolvedLayer,
} from '../../helpers/basemapLayerUtils';
import type { BasemapsPanelProps } from '../basemaps-router';
import { BasemapAddLayerHeader } from './basemap-add-layer.header';
import { BasemapTopLevelDetails, useBasemapManager } from './basemap-composition.hook';

import './basemap-composer.panel.css';

const SOURCE_TYPE_LABEL_IDS: Record<SourceType, string> = {
  [SourceType.CATALOG_RESOURCE]: 'basemap.composer.layers.source.catalog-resolved',
  [SourceType.EXTERNAL]: 'basemap.composer.layers.source.external',
};

const getExistingLayersUniqueness = (layers: BasemapLayerProps[]): RasterUniquenessProps[] => {
  const existingLayer = layers
    .filter((layer) => {
      return isCatalogSource(layer.source);
    })
    .map((layer) => {
      return (layer.source as CatalogResourceSourceModelType).uniqueness as RasterUniquenessProps;
    });
  return existingLayer;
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

    const basemapManager = useBasemapManager();
    // `gridOptions` are applied by the grid once, so its callbacks read the latest composition from here
    const compositionRef = useRef(basemapManager);
    compositionRef.current = basemapManager;
    const navigationRef = useRef(navigation);
    navigationRef.current = navigation;
    const originalBasemap = basemapsStore.composingBasemap;

    useEffect(() => {
      basemapsStore.startComposing(basemapId, { imported: isImported });
      return (): void => {
        compositionRef.current.clear();
        basemapsStore.stopComposing();
      };
    }, [basemapsStore, basemapId, isImported]);

    const initialBasemapLayers = (): void => {
      basemapManager.addBasemap(originalBasemap);
    };

    useEffect(() => {
      initialBasemapLayers();
      return (): void => {
        compositionRef.current.clear();
      };
    }, [mapViewer?.layersManager, basemapsStore.composingBasemapId, originalBasemap]);

    const formik = useFormik<BasemapTopLevelDetails>({
      enableReinitialize: true,
      initialValues: {
        name: originalBasemap?.name ?? '',
        isCurrent: originalBasemap?.isCurrent ?? false,
        isForPreview: originalBasemap?.isForPreview ?? false,
        thumbnail: { url: originalBasemap?.thumbnail?.url ?? '' },
      },
      validate: basemapManager.validateBasemap,
      onSubmit: async (values): Promise<void> => {
        setSaveErrors(undefined);
        try {
          await basemapsStore.saveBasemap(values, basemapManager.convertToInputLayers());
        } catch (error) {
          setSaveErrors(formatError(intl, error as Error));
          return;
        }
        basemapsStore.clearImportedBasemap();
        navigation.goBack();
        await basemapsStore.getBasemaps();
      },
    });
    const formikRef = useRef(formik);
    formikRef.current = formik;

    const resetThumbnail = (): void => {
      void formikRef.current.setFieldValue('thumbnail.url', '');
    };

    // Used by the grid header, so it reads the latest composition from the refs
    const addLayer = (sourceType: SourceType): void => {
      navigationRef.current.navigate('AddLayer', {
        sourceType,
        existingLayersUniqueness: getExistingLayersUniqueness(compositionRef.current.layers),
        onBasemapLayerSelected: (layers): void => {
          compositionRef.current.addBasemapLayer(layers);
          resetThumbnail();
        },
      });
    };

    const editLayer = (layer: BasemapLayerProps): void => {
      const composition = compositionRef.current;
      navigationRef.current.navigate('UpdateLayer', {
        layer,
        onLayerUpdated: (updatedLayer): void => {
          composition.updateBasemapLayer([updatedLayer]);
          resetThumbnail();
        },
      });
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
            compositionRef.current.setOpacity(data.id as string, opacity);
            resetThumbnail();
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
                  editLayer(data);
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
                  compositionRef.current.removeLayer(data.id as string);
                  resetThumbnail();
                }
              }}
            />
          ),
        },
      ];
    }, [intl]);

    const syncLayersOrder = ({ api }: GridRowDragEndEvent | GridRowDragLeaveEvent): void => {
      const layerIds: string[] = [];
      api.forEachNode((node) => {
        layerIds.push((node.data as BasemapLayerProps).id as string);
      });
      compositionRef.current.setLayersOrder(layerIds);
      resetThumbnail();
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
        // where it moved to, so the map takes the order the grid ended up with.
        onRowDragLeave: syncLayersOrder,
      };
    }, [columnDefs]);

    // Only the fields the user has left show their error. The layers are not a formik field, so they show none.
    const fieldErrors = ((): IError[] => {
      const errorItems: IError[] = [];
      (Object.keys(formik.errors) as (keyof BasemapTopLevelDetails)[]).forEach((fieldName) => {
        const isTouched =
          fieldName === 'thumbnail' ? formik.touched.thumbnail?.url : formik.touched[fieldName];
        if (isTouched) {
          errorItems.push(
            ...(formatError(intl, formik.errors[fieldName] as unknown as string) ?? [])
          );
        }
      });
      return errorItems;
    })();

    const getFieldSetProps = (fieldName: string): { label?: string; isRequired: boolean } => {
      const field = basemapManager.getBasemapFieldConfig(fieldName);
      return {
        label: field?.label ? intl.formatMessage({ id: field.label }) : undefined,
        isRequired: field?.isRequired === true,
      };
    };

    if (basemapsStore.composingBasemapId === undefined) {
      return null;
    }

    return (
      <Box className="basemapComposerPanel">
        <Box className="basemapComposerBody">
          <TextField
            className="basemapComposerNameField"
            required
            placeholder={intl.formatMessage({ id: 'basemap.composer.new-basemap-name' })}
            name="name"
            value={formik.values.name}
            onChange={formik.handleChange}
            onBlur={formik.handleBlur}
            invalid={formik.touched.name && formik.errors.name !== undefined}
          />

          <FieldSet {...getFieldSetProps('layers')}>
            <GridComponent
              gridOptions={gridOptions}
              rowData={basemapManager.layers}
              style={{ width: '100%' }}
            />
          </FieldSet>

          {mapViewer && (
            <FieldSet {...getFieldSetProps('thumbnail')}>
              <BasemapThumbnail
                mapViewer={mapViewer}
                thumbnailUrl={withThumbnailCacheBuster(formik.values.thumbnail.url)}
                onCaptured={(blob): void => {
                  void blobToDataUrl(blob).then((dataUrl) => {
                    return formik.setFieldValue('thumbnail.url', dataUrl);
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
                checked={formik.values.isCurrent}
                onChange={formik.handleChange}
              />
              <Checkbox
                label={intl.formatMessage({
                  id: 'basemap.composer.comprehensive-change.preview',
                })}
                name="isForPreview"
                checked={formik.values.isForPreview}
                onChange={formik.handleChange}
              />
            </Box>
          </CollapsibleList>
        </Box>

        <PanelActions
          errors={[...fieldErrors, ...(saveErrors ?? [])]}
          primaryLabelId="general.save-btn.text"
          isPrimaryDisabled={
            formik.isSubmitting || !isEmpty(basemapManager.validateBasemap(formik.values))
          }
          onPrimary={(): void => {
            void formik.submitForm();
          }}
          onCancel={(): void => navigation.goBack()}
        />
      </Box>
    );
  }
);
