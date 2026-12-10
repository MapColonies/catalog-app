import React from 'react';

import './fieldset.css';

interface FieldSetProps {
  label?: string;
  isRequired?: boolean;
  isInvalid?: boolean;
  className?: string;
  children: React.ReactNode;
}

export const FieldSetLabel: React.FC<{ label: string; isRequired?: boolean }> = ({
  label,
  isRequired = false,
}) => {
  return (
    <>
      {label}
      {isRequired && <span className="fieldSetRequiredAsterisk">{'*'}</span>}
    </>
  );
};

export const FieldSet: React.FC<FieldSetProps> = ({
  label,
  isRequired = false,
  isInvalid = false,
  className,
  children,
}) => {
  return (
    <fieldset className={`fieldSet ${isInvalid ? 'fieldSetInvalid' : ''} ${className ?? ''}`}>
      {label !== undefined && (
        <legend className="fieldSetLegend">
          <FieldSetLabel label={label} isRequired={isRequired} />
        </legend>
      )}
      {children}
    </fieldset>
  );
};
