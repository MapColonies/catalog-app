import React from 'react';
import { useIntl } from 'react-intl';
import { Box } from '@map-colonies/react-components';
import { Button } from '@map-colonies/react-core';
import { ErrorPresentor } from '../../../discrete-layer/components/error/error-presentor';
import { IError } from '../../../discrete-layer/components/helpers/errorUtils';

import './panel-actions.css';

interface PanelActionsProps {
  errors?: IError[];
  preserveErrorsPlace?: boolean;
  primaryLabelId: string;
  isPrimaryDisabled: boolean;
  onPrimary: () => void;
  onCancel: () => void;
}

export const PanelActions: React.FC<PanelActionsProps> = ({
  errors,
  preserveErrorsPlace = false,
  primaryLabelId,
  isPrimaryDisabled,
  onPrimary,
  onCancel,
}) => {
  const intl = useIntl();
  const hasErrors = (errors?.length ?? 0) > 0;
  const shouldPreservePlace = preserveErrorsPlace && !hasErrors;

  return (
    <Box className="panelActions">
      <Box className={shouldPreservePlace ? 'panelActionsErrorsPreserved' : undefined}>
        <ErrorPresentor errors={errors} />
      </Box>
      <Box className="panelActionsButtons">
        <Button
          raised
          className="panelActionsPrimary"
          type="button"
          disabled={isPrimaryDisabled}
          onClick={onPrimary}
        >
          {intl.formatMessage({ id: primaryLabelId })}
        </Button>
        <Button type="button" onClick={onCancel}>
          {intl.formatMessage({ id: 'general.cancel-btn.text' })}
        </Button>
      </Box>
    </Box>
  );
};
