import React, { useState } from 'react';
import { useIntl } from 'react-intl';
import { observer } from 'mobx-react';
import { DialogContent } from '@material-ui/core';
import {
  Button,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogTitle,
} from '@map-colonies/react-core';
import { useStore } from '../../models';
import { BasemapModelType } from '../../models/BasemapModel';
import { ErrorPresentor } from '../error/error-presentor';
import { IError, formatErrors } from '../helpers/errorUtils';

import './basemap-delete.dialog.css';

const PREVIEW_EXAMPLE_IMAGE_URL = 'assets/img/app/basemap-preview-example.png';

interface BasemapDeleteDialogProps {
  basemap: BasemapModelType;
  onClose: () => void;
}

export const BasemapDeleteDialog: React.FC<BasemapDeleteDialogProps> = observer(
  ({ basemap, onClose }) => {
    const intl = useIntl();
    const { basemapsStore } = useStore();
    const [errors, setErrors] = useState<IError[]>();
    const { isBusy } = basemapsStore;

    const deleteBasemap = (): void => {
      if (isBusy) return;
      setErrors(undefined);
      void basemapsStore
        .deleteBasemap(basemap.id)
        .then(onClose)
        .catch((error: Error) => {
          setErrors(
            formatErrors(intl, [error]).map((formatted, index) => ({
              ...formatted,
              code: index === 0 ? 'basemaps.list.actions.delete.failed' : undefined,
              level: 'error',
            }))
          );
        });
    };

    return (
      <Dialog open preventOutsideDismiss renderToPortal=".app-container" onClose={onClose}>
        <DialogTitle>{intl.formatMessage({ id: 'basemaps.delete.title' })}</DialogTitle>
        <DialogContent
          className="basemapDeleteDialogBody"
          dir={intl.locale === 'he' ? 'rtl' : 'ltr'}
        >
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
          <Button raised disabled={isBusy} onClick={deleteBasemap}>
            {isBusy ? (
              <CircularProgress className="loading" />
            ) : (
              intl.formatMessage({ id: 'action.delete.tooltip' })
            )}
          </Button>
          <Button disabled={isBusy} onClick={onClose}>
            {intl.formatMessage({ id: 'general.cancel-btn.text' })}
          </Button>
        </DialogActions>
      </Dialog>
    );
  }
);
