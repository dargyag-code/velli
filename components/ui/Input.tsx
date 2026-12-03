'use client';
import React from 'react';
import { CircleAlert } from 'lucide-react';
import {
  CLASE_AYUDA_CAMPO,
  CLASE_CAMPO,
  CLASE_CAMPO_INVALIDO,
  CLASE_ERROR_CAMPO,
  CLASE_ETIQUETA_CAMPO,
} from '@/components/aire/clases';

interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string;
  hint?: string;
}

/**
 * Campo · Dirección «Aire» (DESIGN.md §5.3): etiqueta visible encima en
 * 14 px/500, texto de 16 px (iOS no hace zoom), 48 px en móvil y 44 px en
 * escritorio. El error suma borde `error`, mensaje con `CircleAlert`,
 * `aria-invalid` y `aria-describedby`.
 */
export default function Input({ label, error, hint, className = '', id, ...props }: InputProps) {
  const inputId = id || label?.toLowerCase().replace(/\s+/g, '-');
  const idMensaje = inputId ? `${inputId}-mensaje` : undefined;
  const tieneMensaje = Boolean(error || hint);
  return (
    <div className="flex flex-col font-sans">
      {label && (
        <label htmlFor={inputId} className={CLASE_ETIQUETA_CAMPO}>
          {label}
          {props.required && <span className="text-tinta-2 ml-1">*</span>}
        </label>
      )}
      <input
        id={inputId}
        aria-invalid={error ? true : undefined}
        aria-describedby={tieneMensaje ? idMensaje : undefined}
        className={`${error ? CLASE_CAMPO_INVALIDO : CLASE_CAMPO} ${className}`.trim()}
        {...props}
      />
      {error && (
        <p id={idMensaje} className={CLASE_ERROR_CAMPO}>
          <CircleAlert size={16} aria-hidden="true" className="shrink-0" />
          <span>{error}</span>
        </p>
      )}
      {hint && !error && (
        <p id={idMensaje} className={CLASE_AYUDA_CAMPO}>
          {hint}
        </p>
      )}
    </div>
  );
}
