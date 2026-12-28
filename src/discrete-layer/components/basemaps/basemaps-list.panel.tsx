import React, { useEffect, useRef, useState } from 'react';
import { observer } from 'mobx-react';
import { useIntl } from 'react-intl';
import { Box, BaseMapStatusThumb } from '@map-colonies/react-components';
import type { BasemapsPanelProps } from './basemaps-router';
import {
  Button,
  IconButton,
  List,
  ListDivider,
  ListItem,
  ListItemGraphic,
  ListItemMeta,
  ListItemPrimaryText,
  ListItemSecondaryText,
  ListItemText,
  Menu,
  MenuItem,
  MenuSurfaceAnchor,
  Tooltip,
  Typography,
} from '@map-colonies/react-core';
import {
  BASEMAP_ENTITY,
  BasemapAction,
  CRUDAction,
  GeneralAction,
  IAction,
  IActionGroup,
} from '../../../common/actions/entity.actions';
import { shouldRenderSeparator } from '../../../common/helpers/actionsHelper';
import { ThumbnailImage } from '../../../common/components/thumbnail-image/thumbnail-image';
import { useStore } from '../../models';
import { BasemapModelType } from '../../models/BasemapModel';
import { ErrorPresentor } from '../error/error-presentor';
import { IError } from '../helpers/errorUtils';
import { isUnresolvedLayer } from '../helpers/basemapLayerUtils';
import { formatBasemapActionFailure } from './basemap-action-failure';
import { BasemapDeleteDialog } from './basemap-delete.dialog';
import { BASEMAP_STATUS_SYMBOLOGY } from './basemap-status-symbology';

import './basemaps-list.panel.css';

const IMPORT_FILE_ACCEPT = '.zip';

interface BasemapRowProps {
  basemap: BasemapModelType;
  isShown: boolean;
  onToggleShow: (id: string) => void;
  actions: IActionGroup[];
  onAction: (action: IAction['action'], id: string) => void;
  scrollTick: number;
  isBusy: boolean;
}

const BasemapRow: React.FC<BasemapRowProps> = ({
  basemap,
  isShown,
  onToggleShow,
  actions,
  onAction,
  scrollTick,
  isBusy,
}) => {
  const intl = useIntl();
  const [isMenuOpen, setIsMenuOpen] = useState<boolean>(false);

  useEffect(() => {
    setIsMenuOpen(false);
  }, [scrollTick]);

  const isBroken = (basemap.layers ?? []).some((layer) => isUnresolvedLayer(layer));

  const frequentActions = actions.flatMap((actionGroup) =>
    actionGroup.group.filter((action) => action.frequent)
  );
  const menuActions = actions
    .map((actionGroup) => ({
      ...actionGroup,
      group: actionGroup.group.filter((action) => !action.frequent),
    }))
    .filter((actionGroup) => actionGroup.group.length > 0);

  return (
    <>
      <ListItem className="basemapListItem">
        <ListItemGraphic
          icon={
            <BaseMapStatusThumb
              className="basemapThumbnailIndications"
              symbology={BASEMAP_STATUS_SYMBOLOGY}
              isDefault={basemap.isCurrent}
              isPreview={basemap.isForPreview}
              isBroken={isBroken}
              titles={{
                default: intl.formatMessage({ id: 'basemaps.list.current-map' }),
                preview: intl.formatMessage({ id: 'basemaps.list.preview-map' }),
                broken: intl.formatMessage({ id: 'basemaps.list.broken-map' }),
              }}
            >
              <ThumbnailImage
                className="basemapThumbnail"
                src={basemap.thumbnail.url}
                alt={basemap.name}
              />
            </BaseMapStatusThumb>
          }
        />
        <ListItemText className="basemapListItemText">
          <ListItemPrimaryText>{basemap.name}</ListItemPrimaryText>
          {basemap.isCurrent && (
            <ListItemSecondaryText className="basemapBadge">
              {intl.formatMessage({ id: 'basemaps.list.current-map' })}
            </ListItemSecondaryText>
          )}
          {basemap.isForPreview && (
            <ListItemSecondaryText className="basemapBadge">
              {intl.formatMessage({ id: 'basemaps.list.preview-map' })}
            </ListItemSecondaryText>
          )}
          {isBroken && (
            <ListItemSecondaryText className="basemapBadge basemapBroken">
              {intl.formatMessage({ id: 'basemaps.list.broken-map' })}
            </ListItemSecondaryText>
          )}
        </ListItemText>
        <ListItemMeta className="basemapListItemActions">
          <IconButton
            className={isShown ? 'mc-icon-Show' : 'mc-icon-Hide'}
            disabled={isBusy}
            onClick={(): void => onToggleShow(basemap.id)}
          />
          {frequentActions.map((action) => (
            <IconButton
              key={action.action}
              className={action.symbol.class}
              disabled={isBusy}
              onClick={(): void => onAction(action.action, basemap.id)}
            />
          ))}
          {menuActions.length > 0 && (
            <MenuSurfaceAnchor>
              <Menu
                renderToPortal=".app-container"
                fixed
                open={isMenuOpen}
                focusOnOpen={false}
                onClose={(): void => setIsMenuOpen(false)}
              >
                {menuActions.map((actionGroup, groupIdx) => (
                  <React.Fragment key={actionGroup.id}>
                    {shouldRenderSeparator(actionGroup, groupIdx) && (
                      <Box className="menuSeparator" />
                    )}
                    {actionGroup.group.map((action) => {
                      const isActionDisabled =
                        isBusy ||
                        ((action.action === BasemapAction.makeDefault ||
                          action.action === CRUDAction.delete) &&
                          basemap.isCurrent);
                      return (
                        <MenuItem
                          key={action.action}
                          disabled={isActionDisabled}
                          onClick={(): void => {
                            if (isActionDisabled) return;
                            onAction(action.action, basemap.id);
                            setIsMenuOpen(false);
                          }}
                        >
                          <Box className="basemapMenuItem">
                            {(action.symbol.class || action.symbol.icon) && (
                              <IconButton
                                className={action.symbol.class}
                                icon={action.symbol.icon}
                              />
                            )}
                            <Typography tag="span" className={action.title.class}>
                              {intl.formatMessage({ id: action.title.translationId })}
                            </Typography>
                          </Box>
                        </MenuItem>
                      );
                    })}
                  </React.Fragment>
                ))}
              </Menu>
              <IconButton
                className="mc-icon-More"
                disabled={isBusy}
                onClick={(): void => setIsMenuOpen(!isMenuOpen)}
              />
            </MenuSurfaceAnchor>
          )}
        </ListItemMeta>
      </ListItem>
      <ListDivider />
    </>
  );
};

export const BasemapsListPanel: React.FC<BasemapsPanelProps<'BasemapsList'>> = observer(
  ({ navigation }) => {
    const intl = useIntl();
    const store = useStore();
    const { basemapsStore } = store;
    const basemapActions = store.actionDispatcherStore.getEntityActionGroups(BASEMAP_ENTITY);
    const [scrollTick, setScrollTick] = useState<number>(0);
    const [actionErrors, setActionErrors] = useState<IError[]>();
    const [deleteBasemapId, setDeleteBasemapId] = useState<string>();
    const importInputRef = useRef<HTMLInputElement>(null);

    const basemaps = basemapsStore.basemaps ?? [];
    const basemapToDelete = basemaps.find((basemap) => basemap.id === deleteBasemapId);

    const reportFailure = (code: string, error: Error, basemapName?: string): void => {
      setActionErrors(formatBasemapActionFailure(intl, code, error, basemapName));
    };

    const handleImportFileSelected = (evt: React.ChangeEvent<HTMLInputElement>): void => {
      const file = evt.target.files?.[0];
      evt.target.value = '';
      if (!file || basemapsStore.isBusy) {
        return;
      }
      setActionErrors(undefined);
      void basemapsStore
        .validateBasemapImport(file)
        .then(() => {
          navigation.navigate('BasemapImportPreview');
        })
        .catch((error: Error) => {
          reportFailure('basemaps.list.import.failed', error);
        });
    };

    return (
      <Box className="basemapsListPanel">
        <Box className="basemapsListPanelHeader">
          <Box className="basemapsListPanelHeaderActions">
            <input
              ref={importInputRef}
              type="file"
              accept={IMPORT_FILE_ACCEPT}
              className="basemapImportFileInput"
              onChange={handleImportFileSelected}
            />
            <Tooltip content={intl.formatMessage({ id: 'basemaps.list.import.tooltip' })}>
              <Button
                type="button"
                className="actionButton"
                outlined
                disabled={basemapsStore.isBusy}
                onClick={(): void => {
                  if (!basemapsStore.isBusy) {
                    importInputRef.current?.click();
                  }
                }}
              >
                {intl.formatMessage({ id: 'basemaps.list.import' })}
              </Button>
            </Tooltip>
            <Tooltip content={intl.formatMessage({ id: 'basemaps.list.new.tooltip' })}>
              <Button
                type="button"
                className="actionButton"
                raised
                disabled={basemapsStore.isBusy}
                onClick={(): void => navigation.navigate('BasemapComposer', { id: undefined })}
              >
                {intl.formatMessage({ id: 'basemaps.list.new' })}
              </Button>
            </Tooltip>
          </Box>
        </Box>
        <List className="basemapsList" onScroll={(): void => setScrollTick((tick) => tick + 1)}>
          {basemaps.map((basemap) => (
            <BasemapRow
              key={basemap.id}
              basemap={basemap}
              isShown={basemapsStore.shownBasemapId === basemap.id}
              actions={basemapActions}
              scrollTick={scrollTick}
              isBusy={basemapsStore.isBusy}
              onToggleShow={(id): void => basemapsStore.toggleBasemap(id)}
              onAction={(action, id): void => {
                if (basemapsStore.isBusy) return;
                switch (action) {
                  case CRUDAction.delete:
                    setDeleteBasemapId(id);
                    break;
                  case CRUDAction.edit:
                    navigation.navigate('BasemapComposer', { id });
                    basemapsStore.toggleBasemap(undefined);
                    break;
                  case GeneralAction.export:
                    setActionErrors(undefined);
                    void basemapsStore.exportBasemap(id).catch((error: Error) => {
                      reportFailure('basemaps.list.actions.export.failed', error, basemap.name);
                    });
                    break;
                  case BasemapAction.makeDefault:
                    setActionErrors(undefined);
                    void basemapsStore.makeDefaultBasemap(id).catch((error: Error) => {
                      reportFailure(
                        'basemaps.list.actions.make-default.failed',
                        error,
                        basemap.name
                      );
                    });
                    break;
                  default:
                    break;
                }
              }}
            />
          ))}
        </List>
        <Box className="basemapsListPanelErrors">
          <ErrorPresentor errors={actionErrors} />
        </Box>
        {basemapToDelete && (
          <BasemapDeleteDialog
            basemap={basemapToDelete}
            onClose={(): void => setDeleteBasemapId(undefined)}
          />
        )}
      </Box>
    );
  }
);
