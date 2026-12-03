'use client';

import React, { useId, useRef, useState } from 'react';
import { CircleAlert, ImagePlus, Loader2, Trash2, Upload } from 'lucide-react';
import {
  CLASE_BOTON_DESTRUCTIVO,
  CLASE_BOTON_SECUNDARIO_COMPACTO,
  CLASE_ERROR_CAMPO,
} from '@/components/aire/clases';
import {
  ALLOWED_VITRINA_MIMES,
  extraerRutaVitrinaMediaDesdeUrl,
  formatearTamanoImagenLegible,
  validarArchivoImagenVitrina,
  type VitrinaMediaFolder,
} from '@/lib/storage/vitrinaMedia';
import { showToast } from '@/lib/toast';

export interface VelvetImageUploaderProps {
  organizationId: string;
  folder: VitrinaMediaFolder;
  value: string | null;
  onChange: (nextUrl: string | null) => void;
  label?: string;
  helperText?: string;
  shape?: 'square' | 'landscape';
  disabled?: boolean;
}

export default function VelvetImageUploader({
  organizationId,
  folder,
  value,
  onChange,
  label = 'Imagen',
  helperText = 'JPG, PNG o WebP · máx. 3 MB',
  shape = 'landscape',
  disabled = false,
}: VelvetImageUploaderProps) {
  const inputId = useId();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [subiendo, setSubiendo] = useState(false);
  const [eliminando, setEliminando] = useState(false);
  const [errorLocal, setErrorLocal] = useState<string | null>(null);
  const [previewTemporal, setPreviewTemporal] = useState<string | null>(null);

  const imagenVisible = previewTemporal ?? (value?.trim() ? value.trim() : null);
  const ocupado = subiendo || eliminando || disabled;

  const abrirSelector = () => {
    if (ocupado) return;
    fileInputRef.current?.click();
  };

  const manejarSeleccionArchivo = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || ocupado) return;

    setErrorLocal(null);

    const checkCliente = validarArchivoImagenVitrina({
      mimeType: file.type,
      sizeBytes: file.size,
    });
    if (!checkCliente.ok) {
      setErrorLocal(checkCliente.error);
      showToast(checkCliente.error, 'error');
      return;
    }

    const blobPreviewUrl = URL.createObjectURL(file);
    setPreviewTemporal(blobPreviewUrl);
    setSubiendo(true);

    try {
      const formData = new FormData();
      formData.append('organizationId', organizationId);
      formData.append('folder', folder);
      formData.append('file', file);
      if (value?.trim()) {
        formData.append('previousUrl', value.trim());
      }

      const res = await fetch('/api/storage/vitrina', {
        method: 'POST',
        body: formData,
      });

      const payload = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        url?: string;
        error?: string;
      };

      if (!res.ok || !payload.ok || !payload.url) {
        const msg = payload.error || 'No se pudo subir la imagen';
        setErrorLocal(msg);
        showToast(msg, 'error');
        return;
      }

      onChange(payload.url);
      showToast(
        `Imagen cargada (${formatearTamanoImagenLegible(file.size)})`,
        'success'
      );
    } catch (err) {
      console.error('[VelvetImageUploader.upload]', err);
      const msg = 'Error de conexión al subir la imagen';
      setErrorLocal(msg);
      showToast(msg, 'error');
    } finally {
      URL.revokeObjectURL(blobPreviewUrl);
      setPreviewTemporal(null);
      setSubiendo(false);
    }
  };

  const eliminarImagenActual = async () => {
    if (!value || ocupado) return;
    setErrorLocal(null);
    const rutaStorage = extraerRutaVitrinaMediaDesdeUrl(value);

    if (!rutaStorage) {
      onChange(null);
      return;
    }

    setEliminando(true);
    try {
      const res = await fetch('/api/storage/vitrina', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          organizationId,
          path: rutaStorage,
        }),
      });

      if (!res.ok) {
        const payload = (await res.json().catch(() => ({}))) as { error?: string };
        showToast(payload.error || 'No se pudo eliminar del almacenamiento', 'error');
        return;
      }

      onChange(null);
      showToast('Imagen eliminada', 'success');
    } catch (err) {
      console.error('[VelvetImageUploader.delete]', err);
      showToast('No se pudo eliminar la imagen', 'error');
    } finally {
      setEliminando(false);
    }
  };

  return (
    <div className="space-y-2">
      <label
        htmlFor={inputId}
        className="block text-secundario text-tinta"
      >
        {label}
      </label>

      <div className="p-3.5 rounded-tarjeta bg-bento border border-borde flex flex-col sm:flex-row sm:items-center gap-3.5">
        <button
          type="button"
          onClick={abrirSelector}
          disabled={ocupado}
          aria-label={imagenVisible ? 'Cambiar imagen' : 'Seleccionar imagen'}
          className={`relative overflow-hidden rounded-control border border-dashed border-borde-control bg-lienzo hover:border-tinta transition-colors flex items-center justify-center shrink-0 cursor-pointer disabled:bg-bento disabled:text-tinta-2 disabled:border-borde disabled:cursor-not-allowed ${
            shape === 'square' ? 'w-20 h-20' : 'w-full sm:w-28 h-24'
          }`}
        >
          {imagenVisible ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={imagenVisible}
              alt="Previsualización"
              className="w-full h-full object-cover"
            />
          ) : (
            <ImagePlus size={22} className="text-tinta-2" aria-hidden="true" />
          )}

          {(subiendo || eliminando) && (
            <div className="absolute inset-0 bg-bento flex items-center justify-center">
              <Loader2 size={18} className="text-tinta animate-spin" aria-hidden="true" />
            </div>
          )}
        </button>

        <div className="flex-1 min-w-0 space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={abrirSelector}
              disabled={ocupado}
              className={CLASE_BOTON_SECUNDARIO_COMPACTO}
            >
              <Upload size={16} aria-hidden="true" />
              <span>
                {subiendo
                  ? 'Subiendo…'
                  : imagenVisible
                    ? 'Cambiar imagen'
                    : 'Subir imagen'}
              </span>
            </button>

            {value && (
              <button
                type="button"
                onClick={eliminarImagenActual}
                disabled={ocupado}
                className={CLASE_BOTON_DESTRUCTIVO}
              >
                <Trash2 size={16} aria-hidden="true" />
                <span>{eliminando ? 'Quitando…' : 'Eliminar'}</span>
              </button>
            )}
          </div>

          <p className="m-0 text-secundario text-tinta-2">{helperText}</p>

          {errorLocal && (
            <p role="alert" className={CLASE_ERROR_CAMPO}>
              <CircleAlert size={16} aria-hidden="true" className="shrink-0" />
              <span>{errorLocal}</span>
            </p>
          )}
        </div>

        <input
          id={inputId}
          ref={fileInputRef}
          type="file"
          accept={ALLOWED_VITRINA_MIMES.join(',')}
          onChange={manejarSeleccionArchivo}
          disabled={ocupado}
          className="hidden"
        />
      </div>
    </div>
  );
}
