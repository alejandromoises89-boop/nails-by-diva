import React, { useEffect, useState } from 'react';
import { ShieldCheck, Lock, KeyRound, Loader2, ArrowLeft } from 'lucide-react';

interface AdminGateProps {
  onAuthenticated: (token: string) => void;
  onCancel: () => void;
}

const LOCAL_ADMIN_HASH_KEY = 'nails_by_diva_static_admin_hash';

async function sha256Hex(text: string): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(buf))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

const AdminGate: React.FC<AdminGateProps> = ({ onAuthenticated, onCancel }) => {
  const [statusLoading, setStatusLoading] = useState(true);
  const [isConfigured, setIsConfigured] = useState<boolean>(true);
  const [staticMode, setStaticMode] = useState<boolean>(false);
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetch('/api/admin/status')
      .then(async (res) => {
        if (!res.ok) throw new Error('No backend');
        const contentType = res.headers.get('content-type') || '';
        if (!contentType.includes('application/json')) throw new Error('Non-JSON');
        return res.json();
      })
      .then((data) => {
        if (!active) return;
        setStaticMode(false);
        setIsConfigured(Boolean(data.configured));
      })
      .catch(() => {
        if (!active) return;
        setStaticMode(true);
        try {
          setIsConfigured(Boolean(localStorage.getItem(LOCAL_ADMIN_HASH_KEY)));
        } catch {
          setIsConfigured(false);
        }
      })
      .finally(() => {
        if (active) setStatusLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!isConfigured) {
      if (password.trim().length < 4) {
        setError('La clave debe tener al menos 4 caracteres.');
        return;
      }
      if (password !== confirmPassword) {
        setError('Las claves no coinciden.');
        return;
      }
    }

    setSubmitting(true);
    try {
      if (staticMode) {
        const digest = await sha256Hex(password.trim());
        if (!isConfigured) {
          localStorage.setItem(LOCAL_ADMIN_HASH_KEY, digest);
          onAuthenticated(`static.${digest.slice(0, 16)}`);
          return;
        }
        const saved = localStorage.getItem(LOCAL_ADMIN_HASH_KEY);
        if (!saved || saved !== digest) {
          throw new Error('Clave de administrador incorrecta.');
        }
        onAuthenticated(`static.${digest.slice(0, 16)}`);
        return;
      }

      const endpoint = isConfigured ? '/api/admin/login' : '/api/admin/claim';
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password })
      });
      const data = await res.json();
      if (!res.ok || !data.token) {
        throw new Error(data.error || 'No se pudo validar el acceso.');
      }
      onAuthenticated(data.token);
    } catch (err: any) {
      setError(err.message || 'Error al iniciar sesión.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-md mx-auto py-10 px-4 animate-in fade-in zoom-in duration-300">
      <div className="bg-white rounded-[2.5rem] p-8 md:p-10 shadow-2xl border border-brand-200 space-y-6">
        <div className="text-center space-y-3">
          <div className="w-16 h-16 rounded-3xl bg-brand-900 text-gold-400 flex items-center justify-center mx-auto shadow-lg">
            {isConfigured ? <ShieldCheck className="w-8 h-8" /> : <KeyRound className="w-8 h-8" />}
          </div>
          <h2 className="font-serif text-3xl text-brand-900">
            {isConfigured ? 'Panel Administrativo' : 'Configurar Clave Admin'}
          </h2>
          <p className="text-xs text-brand-800 leading-relaxed">
            {statusLoading
              ? 'Verificando estado del servidor...'
              : isConfigured
              ? 'Ingresa tu clave de administradora para editar servicios, fotos, precios y revisar los pagos en Supabase.'
              : 'Primera configuración: crea una clave segura para proteger tu panel administrativo.'}
          </p>
        </div>

        {statusLoading ? (
          <div className="py-8 flex justify-center">
            <Loader2 className="w-7 h-7 animate-spin text-gold-500" />
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <label className="text-[10px] font-black uppercase tracking-widest text-brand-400 ml-1">
                {isConfigured ? 'Clave de Acceso' : 'Nueva Clave Admin'}
              </label>
              <div className="relative">
                <Lock className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-brand-300" />
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full bg-brand-50 border border-brand-200 pl-11 pr-4 py-3.5 rounded-2xl outline-none focus:border-brand-900 font-bold"
                />
              </div>
            </div>

            {!isConfigured && (
              <div className="space-y-1.5">
                <label className="text-[10px] font-black uppercase tracking-widest text-brand-400 ml-1">
                  Confirmar Clave
                </label>
                <div className="relative">
                  <Lock className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-brand-300" />
                  <input
                    type="password"
                    required
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full bg-brand-50 border border-brand-200 pl-11 pr-4 py-3.5 rounded-2xl outline-none focus:border-brand-900 font-bold"
                  />
                </div>
              </div>
            )}

            {error && (
              <div className="p-3 bg-red-50 border border-red-200 text-red-700 rounded-xl text-xs font-semibold text-center">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-4 bg-brand-900 hover:bg-black text-white rounded-2xl font-black uppercase tracking-widest text-xs shadow-xl transition-all flex items-center justify-center gap-2 disabled:opacity-50"
            >
              {submitting ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : isConfigured ? (
                'Entrar al Panel'
              ) : (
                'Guardar Clave y Entrar'
              )}
            </button>
          </form>
        )}

        <button
          type="button"
          onClick={onCancel}
          className="w-full py-3 text-[10px] font-black uppercase tracking-widest text-brand-400 hover:text-brand-900 flex items-center justify-center gap-2 transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" /> Volver a la Web
        </button>
      </div>
    </div>
  );
};

export default AdminGate;
