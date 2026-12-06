import React, { useEffect, useState } from 'react';
import { cloneDeep } from 'lodash';
import { FormattedMessage, useIntl } from 'react-intl';
import { observer } from 'mobx-react';
import { ExtendedNodeData, find } from 'react-sortable-tree';
import { Button, Icon, Tooltip, useTheme } from '@map-colonies/react-core';
import { Box } from '@map-colonies/react-components';
import { TreeComponent, TreeItem } from '../../../common/components/tree';
import { toggleTreeSelection } from '../../../common/components/tree/selection';
import { ProductTypeRenderer } from '../../../common/components/tree/icon-renderers/product-type.icon-renderer';
import { Error } from '../../../common/components/tree/statuses/error';
import { Loading } from '../../../common/components/tree/statuses/loading';
import { getTextStyle } from '../../../common/helpers/style';
import { LinkType } from '../../../common/models/link-type.enum';
import { Mode } from '../../../common/models/mode.enum';
import { EntityDescriptorModelType, LayerMetadataMixedUnion } from '../../models';
import { CapabilityModelType } from '../../models/CapabilityModel';
import { keyFromTreeIndex, TreeRootSection } from '../../models/catalogTreeStore';
import { ILayerImage } from '../../models/layerImage';
import { RecordType } from '../../models/RecordTypeEnum';
import { useStore } from '../../models/RootStore';
import { FilterField } from '../../models/RootStore.base';
import { ErrorPresentor } from '../error/error-presentor';
import { getResponseErrorMesssage, getResponseErrorURL, IError } from '../helpers/errorUtils';
import { getLayerLink, getLinkUrlWithToken } from '../helpers/layersUtils';
import { LayersDetailsComponent } from '../layer-details/layer-details';

import '../catalog-tree/catalog-tree.css';
import './catalog-picker.css';

const catalogFilter = (recordType: RecordType): FilterField[] => [
  {
    field: 'mc:type',
    eq: recordType,
  },
];

export interface CatalogPickerSelection {
  layer: LayerMetadataMixedUnion;
  capabilities: CapabilityModelType | null;
}

interface CatalogPickerProps {
  catalogsToFetch: RecordType[];
  treeRootSections: TreeRootSection[];
  disableLayerPredicate: (layer: LayerMetadataMixedUnion) => boolean;
  /** A layer to preselect, used to edit an already picked layer. */
  layer?: LayerMetadataMixedUnion;
  children?: React.ReactNode;
  errors?: IError[];
  handleSelection: (selections: CatalogPickerSelection[]) => void;
  onClose: () => void;
}

// Selects the layer and expands its ancestors, the rest of the tree stays as it is.
const selectTreeNode = (nodes: TreeItem[], id: string): TreeItem[] =>
  nodes.map((node) => {
    if (!node.isGroup) {
      return node.id === id ? { ...node, isSelected: true } : node;
    }
    const children = Array.isArray(node.children) ? selectTreeNode(node.children, id) : [];
    const hasSelected = children.some(
      (child) => child.isSelected === true || child.expanded === true
    );
    return { ...node, children, expanded: node.expanded === true || hasSelected };
  });

export const CatalogPicker: React.FC<CatalogPickerProps> = observer(
  ({
    catalogsToFetch,
    treeRootSections,
    disableLayerPredicate,
    layer: initialLayer,
    children,
    errors,
    handleSelection,
    onClose,
  }) => {
    const store = useStore();
    const intl = useIntl();
    const theme = useTheme();
    const [isLoading, setIsLoading] = useState<boolean>(true);
    const [error, setError] = useState<any>();
    const [records, setRecords] = useState<ILayerImage[]>([]);
    const [capabilities, setCapabilities] = useState<CapabilityModelType[]>([]);
    const [treeData, setTreeData] = useState<TreeItem[]>([]);
    const [activeLayer, setActiveLayer] = useState<ILayerImage>();
    const [scrollToIndex, setScrollToIndex] = useState<number>();

    useEffect(() => {
      let isCancelled = false;

      const fetchCatalog = async (): Promise<void> => {
        setIsLoading(true);
        setError(undefined);
        try {
          const fetchedLayers = (await store.discreteLayersStore.fetchCatalogs(
            catalogFilter,
            catalogsToFetch
          )) as ILayerImage[];
          const layersCapabilities = await store.catalogTreeStore.fetchLayersCapabilities(
            fetchedLayers
          );
          if (isCancelled) {
            return;
          }
          const layers = store.discreteLayersStore
            .getPreparedLayersImages(fetchedLayers, true, layersCapabilities)
            .map((layer) => ({
              ...layer,
              isDisabled: disableLayerPredicate(layer),
            })) as ILayerImage[];

          const tree = store.catalogTreeStore.createCatalogTree(layers, treeRootSections);
          const preselected = initialLayer
            ? layers.find((layer) => layer.id === (initialLayer as ILayerImage).id)
            : undefined;

          setRecords(layers);
          setCapabilities(cloneDeep(layersCapabilities) as CapabilityModelType[]);
          const newTree = preselected ? selectTreeNode(tree, preselected.id) : tree;
          setTreeData(newTree);
          setScrollToIndex(
            preselected
              ? find({
                  treeData: newTree,
                  getNodeKey: keyFromTreeIndex,
                  searchMethod: ({ node }) => node.id === preselected.id,
                }).matches[0]?.treeIndex
              : undefined
          );
          setActiveLayer(preselected);
        } catch (err) {
          if (!isCancelled) {
            setError(err);
          }
        } finally {
          if (!isCancelled) {
            setIsLoading(false);
          }
        }
      };

      void fetchCatalog();

      return (): void => {
        isCancelled = true;
      };
    }, [catalogsToFetch, treeRootSections, disableLayerPredicate]);

    const selectedIds = new Set(
      find({
        treeData,
        getNodeKey: keyFromTreeIndex,
        searchMethod: ({ node }) => node.isSelected,
      }).matches.map(({ node }) => node.id)
    );

    const handleRowClick = (event: MouseEvent, rowInfo: ExtendedNodeData): void => {
      if (rowInfo.node.isGroup || rowInfo.node.isDisabled) {
        return;
      }

      setTreeData(toggleTreeSelection(treeData, rowInfo, false));
      setActiveLayer(records.find((record) => record.id === rowInfo.node.id));
    };

    const handleSelect = (): void => {
      if (selectedIds.size > 0) {
        handleSelection(
          records
            .filter((record) => selectedIds.has(record.id))
            .map((record) => ({
              layer: record,
              capabilities:
                capabilities.find((capability) => capability.id === getLayerLink(record)?.name) ??
                null,
            }))
        );
        onClose();
      }
    };

    if (error) {
      return (
        <Error
          className="errorMessage"
          message={error.response ? getResponseErrorMesssage(error.response) : error.message}
          details={error.response ? getResponseErrorURL(error.response) : undefined}
        />
      );
    }

    return (
      <Box id="catalogPicker">
        <Box className="catalogPickerBody">
          <Box className="catalogContainer catalogPickerTree">
            {isLoading ? (
              <Loading />
            ) : (
              <TreeComponent
                treeData={treeData}
                onChange={(newTreeData): void => setTreeData(newTreeData)}
                reactVirtualizedListProps={{ scrollToIndex }}
                canDrag={(): boolean => false}
                canDrop={(): boolean => false}
                generateNodeProps={(rowInfo) => ({
                  onClick: (event: MouseEvent): void => handleRowClick(event, rowInfo),
                  className: rowInfo.node.isDisabled ? 'disabled' : undefined,
                  style: rowInfo.node.isGroup ? {} : getTextStyle(rowInfo.node, 'color'),
                  icons: rowInfo.node.isGroup
                    ? []
                    : [
                        <ProductTypeRenderer
                          key="productType"
                          data={rowInfo.node as ILayerImage}
                          thumbnailUrl={getLinkUrlWithToken(
                            rowInfo.node.links,
                            LinkType.THUMBNAIL_S
                          )}
                        />,
                        ...(rowInfo.node.isDisabled
                          ? [
                              <Tooltip
                                key="alreadyAdded"
                                content={intl.formatMessage({
                                  id: 'catalog-picker.layer-already-added',
                                })}
                              >
                                <Box>
                                  <Icon
                                    className="catalogPickerDisabledIcon"
                                    style={{ color: 'var(--mdc-theme-gc-success)' }}
                                  />
                                </Box>
                              </Tooltip>,
                            ]
                          : []),
                      ],
                })}
              />
            )}
          </Box>
          <Box className="catalogPickerSeparator" />
          <Box
            className="catalogPickerDetails"
            style={{ backgroundColor: theme.custom?.GC_ALTERNATIVE_SURFACE as string }}
          >
            <LayersDetailsComponent
              isSearchTab={true}
              className="detailsPanelProductView"
              entityDescriptors={
                store.discreteLayersStore.entityDescriptors as EntityDescriptorModelType[]
              }
              layerRecord={activeLayer}
              isBrief={true}
              mode={Mode.VIEW}
              intl={intl}
            />
          </Box>
        </Box>
        {children !== undefined && <Box className="catalogPickerChildren">{children}</Box>}
        {errors !== undefined && (
          <Box className="catalogPickerErrors">
            <ErrorPresentor errors={errors} />
          </Box>
        )}
        <Box className="catalogPickerActions">
          <Button raised type="button" disabled={selectedIds.size === 0} onClick={handleSelect}>
            <FormattedMessage id="general.ok-btn.text" />
          </Button>
          <Button type="button" onClick={onClose}>
            <FormattedMessage id="general.cancel-btn.text" />
          </Button>
        </Box>
      </Box>
    );
  }
);
