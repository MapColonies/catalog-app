import { useEffect } from 'react';
import { preloadMonaco } from './monaco.loader';

/** Renders nothing; preloads Monaco so that editors opened later show up immediately. */
export const MonacoInitializer: React.FC = () => {
  useEffect(() => {
    preloadMonaco();
  }, []);

  return null;
};
