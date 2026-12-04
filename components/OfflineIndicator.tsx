import React from 'react';
import { WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../src/hooks/useOnlineStatus';

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div className="fixed bottom-20 md:bottom-4 left-4 z-50 flex items-center gap-2 rounded-xl bg-amber-600 px-3.5 py-2 text-xs font-semibold text-white shadow-lg">
      <WifiOff className="w-3.5 h-3.5" />
      <span>Modo sin conexión — Datos en caché activos</span>
    </div>
  );
};

export default OfflineIndicator;
