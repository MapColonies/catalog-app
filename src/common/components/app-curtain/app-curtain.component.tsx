import { Box } from '@map-colonies/react-components';
import { CircularProgress, Typography } from '@map-colonies/react-core';

import './app-curtain.component.css';

interface CurtainLoaderProps {
  message?: string;
}

const CurtainLoader: React.FC<CurtainLoaderProps> = ({ message }) => {
  return (
    <Box className="curtainLoader" role="status" aria-live="polite">
      {message && (
        <Typography tag="span" className="curtainLoaderMessage">
          {message}
        </Typography>
      )}
      <CircularProgress className="circularProgress" size="xlarge" />
    </Box>
  );
};

interface AppCurtainProps {
  cover?: boolean;
  showProgress?: boolean;
  message?: string;
}

export const AppCurtain: React.FC<AppCurtainProps> = ({
  cover = true,
  showProgress = true,
  message,
}) => {
  if (!cover) {
    return null;
  }

  return <Box className="appCurtain">{showProgress && <CurtainLoader message={message} />}</Box>;
};
