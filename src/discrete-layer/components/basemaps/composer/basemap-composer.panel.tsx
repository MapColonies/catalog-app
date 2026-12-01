import React, { useEffect, useMemo, useRef, useState } from 'react';
import { observer } from 'mobx-react';
import { useFormik } from 'formik';
import { useIntl } from 'react-intl';
import { Box, CesiumViewer } from '@map-colonies/react-components';
import {
  Button,
  Checkbox,
  IconButton,
  MenuItem,
  Select,
  TextField,
  Typography,
} from '@map-colonies/react-core';
import type { ColDef, ICellRendererParams, RowDoubleClickedEvent } from 'ag-grid-community';
import {
  GridComponent,
  GridComponentOptions,
  GridRowDragEndEvent,
  GridRowDragLeaveEvent,
} from '../../../../common/components/grid';
import {
  THUMBNAIL_128_DIMENSIONS,
  ThumbnailCapture,
  useThumbnailCapture,
} from '../../../../common/components/thumbnail-capture';
import CONFIG from '../../../../common/config';
import { isRtl } from '../../../../common/i18n/helpers';
import { useStore } from '../../../models/RootStore';
import { CatalogResourceSourceModelType } from '../../../models/CatalogResourceSourceModel';
import { LayerMetadataMixedUnion } from '../../../models/LayerMetadataMixedModelSelector';
import { SourceType } from '../../../models/SourceTypeEnum';
import { useMapViewer } from '../../map-container/cesium-map-viewer.bridge';
import type { BasemapsPanelProps } from '../basemaps-router';
import { BasemapLayerProps } from '../../../models/BasemapLayerModelBase.props';
import {
  getBasemapLayerName,
  isCatalogSource,
  isResolvedCatalogSource,
} from '../../helpers/basemapLayerUtils';
import {
  BasemapLayerSettings,
  DEFAULT_LAYER_SETTINGS,
  useBasemapManager,
} from './basemap-composition.hook';

import './basemap-composer.panel.css';

const SOURCE_TYPE_LABEL_IDS: Record<SourceType, string> = {
  [SourceType.CATALOG_RESOURCE]: 'basemap.composer.layers.source.catalog-resolved',
  [SourceType.EXTERNAL]: 'basemap.composer.layers.source.external',
};
const UNRESOLVED_LABEL_ID = 'basemap.composer.layers.source.catalog-unresolved';

// A catalog layer whose record was not found, it stays as a placeholder
const isUnresolvedLayer = ({ source }: BasemapLayerProps): boolean => {
  return isCatalogSource(source) && !isResolvedCatalogSource(source);
};

const getExistingLayersUniqueness = (
  layers: BasemapLayerProps[],
  excludedLayerId?: string
): Record<string, unknown>[] => {
  return layers
    .filter((layer) => {
      return isCatalogSource(layer.source) && layer.id !== excludedLayerId;
    })
    .map((layer) => {
      return (layer.source as CatalogResourceSourceModelType).uniqueness as Record<string, unknown>;
    });
};

const BasemapThumbnail: React.FC<{
  mapViewer: CesiumViewer;
  thumbnailBlob?: Blob;
  defaultUrl?: string;
  onCaptured: (blob: Blob) => void;
}> = ({ mapViewer, thumbnailBlob, defaultUrl, onCaptured }) => {
  const [thumbnailUrl, setThumbnailUrl] = useState<string>();

  useEffect(() => {
    if (!thumbnailBlob) {
      setThumbnailUrl(undefined);
      return;
    }
    const url = URL.createObjectURL(thumbnailBlob);
    setThumbnailUrl(url);
    return (): void => URL.revokeObjectURL(url);
  }, [thumbnailBlob]);

  const capture = useThumbnailCapture({
    mapViewer,
    dimensions: THUMBNAIL_128_DIMENSIONS,
    onCaptured,
  });
  return (
    <ThumbnailCapture thumbnailUrl={thumbnailUrl ?? (defaultUrl || undefined)} capture={capture} />
  );
};

export const BasemapComposer: React.FC<BasemapsPanelProps<'BasemapComposer'>> = observer(
  ({ navigation, route }) => {
    const intl = useIntl();
    const { basemapsStore } = useStore();
    const [isComprehensiveChangeOpen, setIsComprehensiveChangeOpen] = useState(false);
    const [thumbnailBlob, setThumbnailBlob] = useState<Blob>();
    const mapViewer = useMapViewer();
    const basemapId = route.params?.id;

    const basemapManager = useBasemapManager();
    // `gridOptions` are applied by the grid once, so its callbacks read the latest composition from here
    const compositionRef = useRef(basemapManager);
    compositionRef.current = basemapManager;
    const navigationRef = useRef(navigation);
    navigationRef.current = navigation;
    const originalBasemap = basemapsStore.composingBasemap;

    useEffect(() => {
      setThumbnailBlob(undefined);
      basemapsStore.startComposing(basemapId);
      return (): void => {
        compositionRef.current.clear();
        basemapsStore.stopComposing();
      };
    }, [basemapsStore, basemapId]);

    const initialBasemapLayers = (): void => {
      basemapManager.addBasemap(originalBasemap);
    };

    useEffect(() => {
      initialBasemapLayers();
      return (): void => {
        compositionRef.current.clear();
      };
    }, [mapViewer?.layersManager, basemapsStore.composingBasemapId, originalBasemap]);

    const formik = useFormik({
      enableReinitialize: true,
      initialValues: {
        name: originalBasemap?.name ?? '',
        isCurrent: originalBasemap?.isCurrent ?? false,
        isForPreview: originalBasemap?.isForPreview ?? false,
      },
      onSubmit: async (values): Promise<void> => {
        try {
          await basemapsStore.saveBasemap(values, basemapManager.buildInput(), thumbnailBlob);
          basemapManager.clear();
          await basemapsStore.getBasemaps();
          basemapsStore.stopComposing();
          navigation.goBack();
        } catch (error) {
          console.error(error);
        }
      },
    });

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
        },
        {
          valueGetter: ({ data }): string | undefined => {
            return getBasemapLayerName(data?.source) ?? data?.id;
          },
          headerName: intl.formatMessage({ id: 'basemap.composer.layers.name' }),
          headerTooltip: intl.formatMessage({ id: 'basemap.composer.layers.name' }),
          flex: 1,
        },
        {
          valueGetter: ({ data }): string => {
            return intl.formatMessage({
              id:
                data && isUnresolvedLayer(data)
                  ? UNRESOLVED_LABEL_ID
                  : SOURCE_TYPE_LABEL_IDS[data?.source?.type as SourceType],
            });
          },
          headerName: intl.formatMessage({ id: 'basemap.composer.layers.source' }),
          width: 90,
          headerTooltip: intl.formatMessage({ id: 'basemap.composer.layers.source' }),
        },
        {
          valueGetter: ({ data }): number => Math.round((data?.opacity ?? 0) * 100),
          headerName: intl.formatMessage({ id: 'basemap.composer.layers.opacity' }),
          width: 90,
          headerTooltip: intl.formatMessage({ id: 'basemap.composer.layers.opacity' }),
          valueFormatter: ({ value }): string => `${String(value)}%`,
        },
        {
          width: 50,
          cellRenderer: ({ data }: ICellRendererParams<BasemapLayerProps>): React.ReactElement => (
            <IconButton
              className="mc-icon-Delete"
              title={intl.formatMessage({ id: 'basemap.composer.layers.remove' })}
              onClick={(): void => {
                if (data) {
                  compositionRef.current.removeLayer(data.id as string);
                }
              }}
            />
          ),
        },
      ];
    }, [intl]);

    // Opens the catalog picker on the layer of the row, to change it or its values
    const editLayer = ({ data }: RowDoubleClickedEvent<BasemapLayerProps>): void => {
      const composition = compositionRef.current;
      if (!isCatalogSource(data?.source)) {
        return;
      }
      navigationRef.current.navigate('AddLayer', {
        actionSelector: SourceType.CATALOG_RESOURCE,
        existingLayersUniqueness: getExistingLayersUniqueness(composition.layers, data.id),
        edit: {
          layerUniqueness: data.source.uniqueness as Record<string, unknown>,
          settings: {
            opacity: data.opacity ?? DEFAULT_LAYER_SETTINGS.opacity,
            shouldBeUsedInModelDraping:
              data.shouldBeUsedInModelDraping ?? DEFAULT_LAYER_SETTINGS.shouldBeUsedInModelDraping,
          },
        },
        onLayersSelected: (layers, settings): void => {
          const [layer] = layers;
          if (layer === undefined) {
            composition.updateLayerSettings(data.id as string, settings);
          } else {
            void composition.replaceCatalogLayer(data.id as string, layer, settings);
          }
        },
      });
    };

    const syncLayersOrder = ({ api }: GridRowDragEndEvent | GridRowDragLeaveEvent): void => {
      const layerIds: string[] = [];
      api.forEachNode((node) => {
        layerIds.push((node.data as BasemapLayerProps).id as string);
      });
      compositionRef.current.setLayersOrder(layerIds);
    };

    const gridOptions = useMemo((): GridComponentOptions => {
      return {
        enableRtl: isRtl(CONFIG.I18N.DEFAULT_LANGUAGE),
        domLayout: 'autoHeight',
        headerHeight: 28,
        rowHeight: 40,
        rowDragManaged: true,
        rowDragText: (params) => {
          return getBasemapLayerName(params.rowNode?.data?.source) ?? '';
        },
        suppressMovableColumns: true,
        suppressCellFocus: true,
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
        onRowDoubleClicked: editLayer,
        onRowDragEnd: syncLayersOrder,
        // Releasing the row outside the grid fires no `rowDragEnd`, only this, and the grid keeps the row
        // where it moved to, so the map takes the order the grid ended up with.
        onRowDragLeave: syncLayersOrder,
      };
    }, [columnDefs]);

    if (basemapsStore.composingBasemapId === undefined) {
      return null;
    }

    return (
      <Box className="basemapComposerPanel">
        <TextField
          outlined
          placeholder={intl.formatMessage({ id: 'basemap.composer.new-basemap-name' })}
          name="name"
          value={formik.values.name}
          onChange={formik.handleChange}
        />

        <GridComponent
          gridOptions={gridOptions}
          rowData={basemapManager.layers}
          style={{ width: '100%' }}
        />

        <Select
          id="basemap-action-selector"
          enhanced
          outlined
          onChange={(event: React.ChangeEvent<HTMLSelectElement>): void => {
            const selectedValue = event.currentTarget.value;
            if (selectedValue !== '') {
              navigation.navigate('AddLayer', {
                actionSelector: selectedValue as SourceType,
                existingLayersUniqueness: getExistingLayersUniqueness(basemapManager.layers),
                onLayersSelected: (
                  layers: LayerMetadataMixedUnion[],
                  settings: BasemapLayerSettings
                ): void => {
                  void basemapManager.addCatalogLayers(layers, settings);
                },
              });
            }
          }}
        >
          <MenuItem value="" disabled>
            {intl.formatMessage({ id: 'basemap.composer.add-layer' })}
          </MenuItem>
          <MenuItem value={SourceType.CATALOG_RESOURCE}>
            {intl.formatMessage({ id: 'basemap.composer.action-selector.catalog-resource' })}
          </MenuItem>
          <MenuItem value={SourceType.EXTERNAL}>
            {intl.formatMessage({ id: 'basemap.composer.action-selector.external' })}
          </MenuItem>
        </Select>

        <Typography tag="span" className="basemapComposerSectionTitle">
          {intl.formatMessage({ id: 'basemap.composer.thumbnail.title' })}
        </Typography>
        {mapViewer && (
          <BasemapThumbnail
            mapViewer={mapViewer}
            thumbnailBlob={thumbnailBlob}
            defaultUrl={originalBasemap?.thumbnail?.url}
            onCaptured={setThumbnailBlob}
          />
        )}

        <Box>
          <Button
            type="button"
            className="basemapComposerOpenComprehensiveDropdown"
            // className={`basemapComposerOpenComprehensiveDropdown ${isComprehensiveChangeOpen ? 'mc-icon-Collapce-Panel' : 'mc-icon-Expand-Panel'}`}
            icon={isComprehensiveChangeOpen ? 'expand_less' : 'expand_more'}
            onClick={(): void => setIsComprehensiveChangeOpen(!isComprehensiveChangeOpen)}
          >
            {intl.formatMessage({ id: 'basemap.composer.comprehensive-change.title' })}
          </Button>
          {isComprehensiveChangeOpen && (
            <Box className="basemapComposerComprehensiveChangeOpenBody">
              <Typography tag="h4" className="basemapComposerSectionTitle">
                {intl.formatMessage({ id: 'basemap.composer.comprehensive-change.title' })}
              </Typography>
              <Checkbox
                label={intl.formatMessage({ id: 'basemap.composer.comprehensive-change.current' })}
                name="isCurrent"
                checked={formik.values.isCurrent}
                onChange={formik.handleChange}
              />
              <Checkbox
                label={intl.formatMessage({ id: 'basemap.composer.comprehensive-change.preview' })}
                name="isForPreview"
                checked={formik.values.isForPreview}
                onChange={formik.handleChange}
              />
            </Box>
          )}
        </Box>

        <Box className="basemapComposerFooter">
          <Button
            type="button"
            outlined
            onClick={(): void => basemapsStore.exportComposedBasemap()}
          >
            {intl.formatMessage({ id: 'basemap.composer.export' })}
          </Button>
          <Button
            type="button"
            raised
            disabled={formik.values.name.trim() === '' || basemapManager.layers.length === 0}
            onClick={(): void => {
              void formik.submitForm();
            }}
          >
            {intl.formatMessage({ id: 'general.save-btn.text' })}
          </Button>
        </Box>
      </Box>
    );
  }
);
