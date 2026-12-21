import React from 'react';
import { useIntl } from 'react-intl';
import { DialogContent } from '@material-ui/core';
import {
  Button,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogTitle,
} from '@map-colonies/react-core';
import { BasemapModelType } from '../../models/BasemapModel';
import { ErrorPresentor } from '../error/error-presentor';
import { IError } from '../helpers/errorUtils';

import './basemap-delete.dialog.css';

const PREVIEW_EXAMPLE_IMAGE_URL = 'assets/img/app/basemap-preview-example.png';

interface BasemapDeleteDialogProps {
  basemap: BasemapModelType;
  isBusy: boolean;
  errors?: IError[];
  onCancel: () => void;
  onConfirm: () => void;
}

export const BasemapDeleteDialog: React.FC<BasemapDeleteDialogProps> = ({
  basemap,
  isBusy,
  errors,
  onCancel,
  onConfirm,
}) => {
  const intl = useIntl();
  return (
    <Dialog open preventOutsideDismiss renderToPortal=".app-container" onClose={onCancel}>
      <DialogTitle>{intl.formatMessage({ id: 'basemaps.delete.title' })}</DialogTitle>
      <DialogContent className="basemapDeleteDialogBody" dir={intl.locale === 'he' ? 'rtl' : 'ltr'}>
        <p>{intl.formatMessage({ id: 'basemaps.delete.message' }, { name: basemap.name })}</p>
        {basemap.isForPreview && (
          <>
            <p>{intl.formatMessage({ id: 'basemaps.delete.preview-warning' })}</p>
            <img className="basemapDeletePreviewExample" src={PREVIEW_EXAMPLE_IMAGE_URL} alt="" />
          </>
        )}
        <ErrorPresentor errors={errors} />
      </DialogContent>
      <DialogActions>
        <Button raised disabled={isBusy} onClick={onConfirm}>
          {isBusy ? (
            <CircularProgress className="loading" />
          ) : (
            intl.formatMessage({ id: 'action.delete.tooltip' })
          )}
        </Button>
        <Button disabled={isBusy} onClick={onCancel}>
          {intl.formatMessage({ id: 'general.cancel-btn.text' })}
        </Button>
      </DialogActions>
    </Dialog>
  );
};
