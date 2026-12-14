import React, { useEffect, useRef, useState } from 'react';
import { observer } from 'mobx-react';
import { useIntl } from 'react-intl';
import { Box } from '@map-colonies/react-components';
import type { BasemapsPanelProps } from './basemaps-router';
import {
  Button,
  CircularProgress,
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
import { Error as ErrorNotification } from '../../../common/components/tree/statuses/error';
import { queue } from '../snackbar/notification-queue';
import { shouldRenderSeparator } from '../../../common/helpers/actionsHelper';
import {
  BASEMAP_ENTITY,
  BasemapAction,
  CRUDAction,
  GeneralAction,
  IAction,
  IActionGroup,
} from '../../../common/actions/entity.actions';
import { ErrorPresentor } from '../error/error-presentor';
import { useStore } from '../../models';
import { BasemapModelType } from '../../models/BasemapModel';
import { Mode } from '../../../common/models/mode.enum';
import { useBasemapMapLayers } from './basemap-map-layers.hook';
import { IError, formatErrors } from '../helpers/errorUtils';

import './basemaps-list.panel.css';

const IMPORT_FILE_ACCEPT = '.zip';

interface BasemapRowProps {
  basemap: BasemapModelType;
  isShown: boolean;
  onToggleShow: (id: string) => void;
  actions: IActionGroup[];
  onAction: (action: IAction['action'], id: string) => void;
  scrollTick: number;
  isExporting: boolean;
  isMakingDefault: boolean;
}

const BasemapRow: React.FC<BasemapRowProps> = ({
  basemap,
  isShown,
  onToggleShow,
  actions,
  onAction,
  scrollTick,
  isExporting,
  isMakingDefault,
}) => {
  const intl = useIntl();
  const [isMenuOpen, setIsMenuOpen] = useState<boolean>(false);

  useEffect(() => {
    setIsMenuOpen(false);
  }, [scrollTick]);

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
          icon={<img className="basemapThumbnail" src={basemap.thumbnail.url} alt={basemap.name} />}
        />
        <ListItemText className="basemapListItemText">
          <ListItemPrimaryText>{basemap.name}</ListItemPrimaryText>
          {basemap.isCurrent && (
            <ListItemSecondaryText className="basemapBadge basemapBadgeCurrent">
              {intl.formatMessage({ id: 'basemaps.list.current-map' })}
            </ListItemSecondaryText>
          )}
          {basemap.isForPreview && (
            <ListItemSecondaryText className="basemapBadge basemapBadgePreview">
              {intl.formatMessage({ id: 'basemaps.list.preview-map' })}
            </ListItemSecondaryText>
          )}
        </ListItemText>
        <ListItemMeta className="basemapListItemActions">
          {isExporting && (
            <Tooltip
              content={intl.formatMessage({ id: 'basemaps.list.actions.export.in-progress' })}
            >
              <CircularProgress className="basemapExportProgress" size="small" />
            </Tooltip>
          )}
          {isMakingDefault && (
            <Tooltip
              content={intl.formatMessage({
                id: 'basemaps.list.actions.make-default.in-progress',
              })}
            >
              <CircularProgress className="basemapExportProgress" size="small" />
            </Tooltip>
          )}
          <IconButton
            className={isShown ? 'mc-icon-Show' : 'mc-icon-Hide'}
            onClick={(): void => onToggleShow(basemap.id)}
          />
          {frequentActions.map((action) => (
            <IconButton
              key={action.action}
              className={action.symbol.class}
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
                      const isMakeDefault = action.action === BasemapAction.makeDefault;
                      const isActionBusy =
                        (action.action === GeneralAction.export && isExporting) ||
                        (isMakeDefault && isMakingDefault);
                      const isActionDisabled = isActionBusy || (isMakeDefault && basemap.isCurrent);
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
                            {isActionBusy ? (
                              <CircularProgress className="basemapMenuItemProgress" size="small" />
                            ) : (
                              (action.symbol.class || action.symbol.icon) && (
                                <IconButton
                                  className={action.symbol.class}
                                  icon={action.symbol.icon}
                                />
                              )
                            )}
                            <Typography tag="span">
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
    const { addLayers, removeLayer } = useBasemapMapLayers();
    const basemapActions = store.actionDispatcherStore.getEntityActionGroups(BASEMAP_ENTITY);
    const [scrollTick, setScrollTick] = useState<number>(0);
    const [importErrors, setImportErrors] = useState<IError[]>();
    const importInputRef = useRef<HTMLInputElement>(null);

    const basemaps = basemapsStore.basemaps ?? [];

    const reportImportFailure = (errors: IError[]): void => {
      setImportErrors(
        errors.map((error) => ({ ...error, code: 'basemaps.list.import.failed', level: 'error' }))
      );
    };

    const handleImportFileSelected = (evt: React.ChangeEvent<HTMLInputElement>): void => {
      const file = evt.target.files?.[0];
      evt.target.value = '';
      if (!file || basemapsStore.isImporting) {
        return;
      }
      setImportErrors(undefined);
      void basemapsStore
        .validateBasemapImport(file)
        .then(() => {
          navigation.navigate('BasemapImportPreview');
        })
        .catch((error: Error) => {
          reportImportFailure(formatErrors(intl, [error]));
        });
    };

    useEffect(() => {
      const { shownBasemap } = basemapsStore;
      const layerIds =
        shownBasemap === undefined
          ? []
          : addLayers(shownBasemap.layers ?? [], Mode.VIEW, shownBasemap.id);
      return (): void => {
        layerIds.forEach(removeLayer);
      };
    }, [addLayers, removeLayer, basemapsStore.shownBasemap]);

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
            <Tooltip
              content={intl.formatMessage({
                id: basemapsStore.isImporting
                  ? 'basemaps.list.import.in-progress'
                  : 'basemaps.list.import.tooltip',
              })}
            >
              <Button
                type="button"
                className={`actionButton basemapImportButton${
                  basemapsStore.isImporting ? ' basemapImportButtonBusy' : ''
                }`}
                outlined
                disabled={basemapsStore.isImporting}
                onClick={(): void => {
                  if (!basemapsStore.isImporting) {
                    importInputRef.current?.click();
                  }
                }}
              >
                <span className="basemapImportButtonLabel">
                  {intl.formatMessage({ id: 'basemaps.list.import' })}
                </span>
                {basemapsStore.isImporting && (
                  <CircularProgress className="basemapImportProgress" size="small" />
                )}
              </Button>
            </Tooltip>
            <Tooltip content={intl.formatMessage({ id: 'basemaps.list.new.tooltip' })}>
              <Button
                type="button"
                className="actionButton"
                raised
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
              isExporting={basemapsStore.isExporting(basemap.id)}
              isMakingDefault={basemapsStore.isMakingDefault(basemap.id)}
              onToggleShow={(id): void => basemapsStore.toggleBasemap(id)}
              onAction={(action, id): void => {
                switch (action) {
                  case CRUDAction.edit:
                    navigation.navigate('BasemapComposer', { id });
                    basemapsStore.toggleBasemap(undefined);
                    break;
                  case GeneralAction.export:
                    void basemapsStore.exportBasemap(id).catch((error: Error) => {
                      queue.notify({
                        body: (
                          <ErrorNotification
                            className="errorNotification"
                            message={intl.formatMessage({
                              id: 'basemaps.list.actions.export.failed',
                            })}
                            details={error.message}
                          />
                        ),
                      });
                    });
                    break;
                  case BasemapAction.makeDefault:
                    void basemapsStore.makeDefaultBasemap(id).catch((error: Error) => {
                      queue.notify({
                        body: (
                          <ErrorNotification
                            className="errorNotification"
                            message={intl.formatMessage({
                              id: 'basemaps.list.actions.make-default.failed',
                            })}
                            details={formatErrors(intl, [error])
                              .map((formatted) => formatted.errText)
                              .join(' ')
                              .replace(/<[^>]*>/g, ' ')}
                          />
                        ),
                      });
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
          <ErrorPresentor errors={importErrors} />
        </Box>
      </Box>
    );
  }
);
