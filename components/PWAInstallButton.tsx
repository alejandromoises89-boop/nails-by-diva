import React, { useState } from 'react';
import {
  Download,
  Smartphone,
  Share,
  PlusSquare,
  Monitor,
  X,
  CheckCircle
} from 'lucide-react';
import { usePWAInstall } from '../src/hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'header' | 'banner';
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  variant = 'header'
}) => {
  const { isInstallable, isInstalled, isIOS, isAndroid, isInAppBrowser, install } =
    usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);
  const [dismissedBanner, setDismissedBanner] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (variant === 'banner' && dismissedBanner) {
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      const accepted = await install();
      if (!accepted) {
        setShowGuide(true);
      }
      return;
    }
    setShowGuide(true);
  };

  const buttonLabel = isInstallable
    ? 'Instalar App'
    : isIOS
    ? 'Instalar en iPhone'
    : isAndroid
    ? 'Instalar en Android'
    : 'Instalar App';

  return (
    <>
      {variant === 'banner' ? (
        <div className="md:hidden bg-white border border-brand-200 rounded-2xl p-3.5 shadow-sm flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-brand-900 text-gold-400 flex items-center justify-center shrink-0">
              <Smartphone className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-bold text-brand-900 truncate">
                Instala Nails by Diva en tu teléfono
              </p>
              <p className="text-[11px] text-brand-400 truncate">
                {isIOS
                  ? 'Compatible con iPhone y iPad (Safari)'
                  : 'App directa para Android e iPhone'}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={handleClick}
              className="px-3.5 py-2 rounded-xl bg-brand-900 text-white text-[11px] font-bold hover:bg-black transition-colors flex items-center gap-1.5"
            >
              <Download className="w-3.5 h-3.5 text-gold-400" />
              Instalar
            </button>
            <button
              type="button"
              onClick={() => setDismissedBanner(true)}
              aria-label="Cerrar aviso de instalación"
              className="p-1.5 text-brand-400 hover:text-brand-900 rounded-lg"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          onClick={handleClick}
          className="flex items-center gap-2 rounded-xl bg-brand-900 px-3 sm:px-3.5 py-2 text-xs font-semibold text-white shadow-sm hover:bg-black transition-colors whitespace-nowrap shrink-0 min-h-[40px]"
          title="Instalar en Android, iPhone o PC"
        >
          <Download className="w-3.5 h-3.5 text-gold-400" />
          <span>{buttonLabel}</span>
        </button>
      )}

      {showGuide && (
        <div
          className="fixed inset-0 z-[120] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4"
          onClick={() => setShowGuide(false)}
        >
          <div
            className="w-full max-w-md rounded-3xl bg-white p-6 md:p-8 shadow-2xl border border-brand-200 space-y-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs font-semibold text-gold-600 uppercase tracking-wider">
                  Aplicación Móvil · Android e iPhone
                </p>
                <h3 className="font-serif text-2xl text-brand-900 mt-1">
                  Instalar Nails by Diva
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="p-2 rounded-full text-brand-400 hover:bg-brand-50 hover:text-brand-900"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {isInAppBrowser && (
              <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-200 text-xs text-amber-900 leading-relaxed">
                Estás abriendo la web desde un navegador interno (WhatsApp, Instagram o similar). Para instalarla como app en tu teléfono, ábrela en{' '}
                <strong>{isIOS ? 'Safari' : 'Google Chrome'}</strong>.
              </div>
            )}

            <div className="space-y-3">
              {(isIOS || !isAndroid) && (
                <div className="space-y-3 text-sm text-brand-800 bg-brand-50 p-4 rounded-2xl border border-brand-200">
                  <p className="font-semibold text-brand-900 flex items-center gap-2 text-xs uppercase tracking-wider">
                    <Smartphone className="w-4 h-4 text-gold-600" /> En iPhone / iPad (Safari):
                  </p>
                  <ol className="space-y-2.5 text-xs leading-relaxed">
                    <li className="flex items-start gap-2.5">
                      <span className="font-mono font-bold text-brand-900">1.</span>
                      <span>
                        Toca <Share className="inline w-4 h-4 text-brand-900 mx-0.5" />{' '}
                        <strong>Compartir</strong> en la barra de Safari.
                      </span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <span className="font-mono font-bold text-brand-900">2.</span>
                      <span>
                        Elige{' '}
                        <PlusSquare className="inline w-4 h-4 text-brand-900 mx-0.5" />{' '}
                        <strong>Agregar a pantalla de inicio</strong> y confirma{' '}
                        <strong>Agregar</strong>.
                      </span>
                    </li>
                  </ol>
                </div>
              )}

              {(!isIOS || isAndroid) && (
                <div className="space-y-3 text-sm text-brand-800 bg-brand-50 p-4 rounded-2xl border border-brand-200">
                  <p className="font-semibold text-brand-900 flex items-center gap-2 text-xs uppercase tracking-wider">
                    <Smartphone className="w-4 h-4 text-gold-600" /> En Android (Google Chrome):
                  </p>
                  {isInstallable ? (
                    <button
                      type="button"
                      onClick={async () => {
                        const ok = await install();
                        if (ok) setShowGuide(false);
                      }}
                      className="w-full py-3 rounded-xl bg-green-600 text-white text-xs font-bold flex items-center justify-center gap-2 hover:bg-green-700"
                    >
                      <CheckCircle className="w-4 h-4" /> Instalar Ahora en Android
                    </button>
                  ) : (
                    <p className="text-xs leading-relaxed">
                      Toca el menú <strong>⋮</strong> en Chrome (arriba a la derecha) y
                      selecciona <strong>Instalar aplicación</strong> o{' '}
                      <strong>Agregar a pantalla principal</strong>.
                    </p>
                  )}
                </div>
              )}

              {!isIOS && !isAndroid && (
                <div className="space-y-2 text-sm text-brand-800 bg-brand-50 p-4 rounded-2xl border border-brand-200">
                  <p className="font-semibold text-brand-900 flex items-center gap-2 text-xs uppercase tracking-wider">
                    <Monitor className="w-4 h-4 text-gold-600" /> En PC (Chrome / Edge):
                  </p>
                  <p className="text-xs leading-relaxed">
                    Haz clic en el ícono de <strong>Instalar</strong> en la barra de
                    direcciones o en el menú{' '}
                    <strong>Guardar y compartir → Instalar página como app</strong>.
                  </p>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="w-full py-3.5 rounded-2xl bg-brand-900 text-white text-xs font-bold uppercase tracking-wider hover:bg-black transition-colors"
            >
              Entendido
            </button>
          </div>
        </div>
      )}
    </>
  );
};

export default PWAInstallButton;
