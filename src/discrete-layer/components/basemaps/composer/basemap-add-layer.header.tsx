import React, { useState } from 'react';
import { useIntl } from 'react-intl';
import { IconButton, Menu, MenuItem, MenuSurfaceAnchor, Tooltip } from '@map-colonies/react-core';
import type { IHeaderParams } from 'ag-grid-community';
import { SourceType } from '../../../models/SourceTypeEnum';

export interface BasemapAddLayerHeaderParams extends IHeaderParams {
  onSourceSelected: (sourceType: SourceType) => void;
}

// Rendered in the header of the grid's first column, opens the choice of the new layer's source.
export const BasemapAddLayerHeader: React.FC<BasemapAddLayerHeaderParams> = ({
  onSourceSelected,
}) => {
  const intl = useIntl();
  const [isMenuOpen, setIsMenuOpen] = useState<boolean>(false);

  const selectSource = (sourceType: SourceType): void => {
    setIsMenuOpen(false);
    onSourceSelected(sourceType);
  };

  return (
    <MenuSurfaceAnchor className="basemapAddLayerHeader">
      {/* The grid header clips its content, so the menu is rendered outside of it */}
      <Menu
        renderToPortal=".app-container"
        fixed
        open={isMenuOpen}
        focusOnOpen={false}
        onClose={(): void => setIsMenuOpen(false)}
      >
        <MenuItem
          onClick={(): void => {
            selectSource(SourceType.CATALOG_RESOURCE);
          }}
        >
          {intl.formatMessage({ id: 'basemap.composer.source-selector.catalog-resource' })}
        </MenuItem>
        <MenuItem
          onClick={(): void => {
            selectSource(SourceType.EXTERNAL);
          }}
        >
          {intl.formatMessage({ id: 'basemap.composer.source-selector.external' })}
        </MenuItem>
      </Menu>
      <Tooltip content={intl.formatMessage({ id: 'basemap.composer.add-layer' })}>
        <IconButton
          className="basemapAddLayerButton mc-icon-Plus"
          onClick={(): void => setIsMenuOpen(!isMenuOpen)}
        />
      </Tooltip>
    </MenuSurfaceAnchor>
  );
};
