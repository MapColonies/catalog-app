import React from 'react';

export const ThumbnailImage: React.FC<
  React.ImgHTMLAttributes<HTMLImageElement> & {
    src: string;
  }
> = ({ src, alt, ...props }): JSX.Element => {
  return <img src={src} alt={alt} {...props} />;
};
