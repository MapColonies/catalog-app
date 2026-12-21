import React from 'react';
import { withThumbnailCacheBuster } from '../../helpers/thumbnail-cache-buster';

export const ThumbnailImage: React.FC<
  React.ImgHTMLAttributes<HTMLImageElement> & {
    src: string;
  }
> = ({ src, alt, ...props }): JSX.Element => {
  return <img src={withThumbnailCacheBuster(src)} alt={alt} {...props} />;
};
