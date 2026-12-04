
import React, { useState, useMemo } from 'react';
import { CatalogItem } from '../types';
import { CATALOG as DEFAULT_CATALOG } from '../constants';
import { formatCurrency } from '../utils';
import { ArrowRight, Search, Share2, X, Check } from 'lucide-react';

interface ServiceCatalogProps {
  onSelectService: (serviceId: string) => void;
  catalog: Record<string, CatalogItem>;
}

const ServiceCatalog: React.FC<ServiceCatalogProps> = ({ onSelectService, catalog }) => {
  const [loadedImages, setLoadedImages] = useState<Record<string, boolean>>({});
  const [searchTerm, setSearchTerm] = useState('');
  const [sharedId, setSharedId] = useState<string | null>(null);

  const handleImageError = (id: string, e: React.SyntheticEvent<HTMLImageElement, Event>) => {
    const fallback = DEFAULT_CATALOG[id]?.image || Object.values(DEFAULT_CATALOG)[0]?.image || '';
    if (fallback && e.currentTarget.src !== fallback) {
      e.currentTarget.src = fallback;
    }
    setLoadedImages((prev) => ({ ...prev, [id]: true }));
  };

  const handleImageLoad = (id: string) => {
    setLoadedImages((prev) => ({ ...prev, [id]: true }));
  };

  const filteredServices = useMemo(() => {
    const services = (Object.values(catalog) as CatalogItem[])
      .filter((s) => s.active !== false)
      .sort((a, b) => (a.sortOrder ?? 99) - (b.sortOrder ?? 99));

    if (!searchTerm.trim()) return services;

    const term = searchTerm.toLowerCase();
    return services.filter(
      (s) =>
        s.title.toLowerCase().includes(term) ||
        s.description.toLowerCase().includes(term) ||
        s.id.toLowerCase().includes(term)
    );
  }, [catalog, searchTerm]);

  const handleShare = async (e: React.MouseEvent, item: CatalogItem) => {
    e.stopPropagation();
    const shareData = {
      title: `Nails by Diva - ${item.title}`,
      text: `${item.title}: ${item.description}\n¡Reserva tu turno ahora!`,
      url: window.location.href
    };

    if (navigator.share) {
      try {
        await navigator.share(shareData);
      } catch (err) {
        console.error('Error al compartir:', err);
      }
    } else {
      try {
        await navigator.clipboard.writeText(
          `${shareData.title}\n${shareData.text}\n${shareData.url}`
        );
        setSharedId(item.id);
        setTimeout(() => setSharedId(null), 2000);
      } catch (err) {
        console.error('Error al copiar enlace:', err);
      }
    }
  };

  return (
    <section className="w-full max-w-7xl mx-auto px-2 sm:px-4 mb-16">
      <div className="text-center mb-12">
        <p className="text-xs font-semibold tracking-[0.28em] uppercase text-brand-800/75 mb-3">
          Estilo y Elegancia
        </p>

        <h3 className="font-serif text-3xl sm:text-4xl md:text-5xl text-brand-900 mb-6 text-balance">
          Nuestra Carta de Servicios
        </h3>

        <div className="max-w-md mx-auto relative group">
          <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
            <Search className="w-4 h-4 text-brand-300 group-focus-within:text-gold-500 transition-colors" />
          </div>
          <input
            type="text"
            placeholder="Buscar servicio o tratamiento..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full bg-white border border-brand-200 rounded-2xl pl-11 pr-10 py-3.5 focus:outline-none focus:border-gold-400 focus:ring-4 focus:ring-gold-500/10 transition-all text-sm font-sans shadow-sm"
          />
          {searchTerm && (
            <button
              type="button"
              onClick={() => setSearchTerm('')}
              className="absolute inset-y-0 right-0 pr-4 flex items-center text-brand-300 hover:text-brand-900 transition-colors min-w-[44px] justify-center"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {filteredServices.length === 0 ? (
        <div className="text-center py-20 bg-white rounded-3xl border border-brand-200">
          <p className="text-brand-400 font-sans italic text-base">
            No encontramos el servicio solicitado. Prueba con otra palabra clave.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 lg:gap-7">
          {filteredServices.map((item) => (
            <article
              key={item.id}
              onClick={() => onSelectService(item.id)}
              className="group flex flex-col h-full bg-white rounded-3xl overflow-hidden border border-brand-200 shadow-sm hover:shadow-xl hover:border-gold-500/50 cursor-pointer premium-card"
            >
              {/* Imagen uniforme 4:3 */}
              <div className="relative aspect-[4/3] w-full overflow-hidden bg-brand-100">
                <img
                  src={item.image}
                  alt={item.title}
                  loading="lazy"
                  referrerPolicy="no-referrer"
                  onLoad={() => handleImageLoad(item.id)}
                  onError={(e) => handleImageError(item.id, e)}
                  className={`w-full h-full object-cover transform group-hover:scale-105 transition-transform duration-700 ease-out ${
                    loadedImages[item.id] ? 'opacity-100' : 'opacity-0'
                  }`}
                />

                <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-black/15 to-transparent" />

                <button
                  type="button"
                  onClick={(e) => handleShare(e, item)}
                  className="absolute top-3.5 right-3.5 z-20 min-w-[40px] min-h-[40px] flex items-center justify-center bg-black/25 backdrop-blur-md rounded-full text-white hover:bg-white hover:text-brand-900 transition-colors border border-white/25"
                  title="Compartir servicio"
                >
                  {sharedId === item.id ? (
                    <Check className="w-4 h-4" />
                  ) : (
                    <Share2 className="w-4 h-4" />
                  )}
                </button>

                <div className="absolute bottom-3.5 inset-x-0 flex justify-center z-20">
                  <span className="bg-white/95 backdrop-blur-md text-brand-900 px-4 py-1.5 rounded-xl font-mono tabular-nums font-bold text-base shadow-md border border-brand-100 group-hover:bg-gold-500 group-hover:text-white group-hover:border-gold-500 transition-colors">
                    {formatCurrency(item.price)}
                  </span>
                </div>
              </div>

              {/* Contenido centrado y simétrico */}
              <div className="flex-1 flex flex-col items-center text-center px-6 py-6 bg-white">
                <h4 className="font-serif text-xl sm:text-2xl leading-snug text-brand-900 group-hover:text-gold-600 transition-colors min-h-[3.5rem] flex items-center justify-center line-clamp-2 text-balance">
                  {item.title}
                </h4>

                <p className="text-xs font-medium text-brand-400 tracking-wide mt-1">
                  Duración estimada · {item.durationMinutes || 90} min
                </p>

                <div className="w-10 h-0.5 bg-brand-200 my-4 group-hover:w-20 group-hover:bg-gold-500 transition-all duration-300" />

                <p className="text-brand-800 text-sm font-sans leading-relaxed line-clamp-2 min-h-[2.75rem] mb-6">
                  {item.description}
                </p>

                <div className="mt-auto w-full pt-4 border-t border-brand-100 flex items-center justify-center gap-2 text-xs font-semibold uppercase tracking-widest text-brand-900 group-hover:text-gold-600 min-h-[44px]">
                  <span>Elegir Servicio</span>
                  <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1" />
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
};

export default ServiceCatalog;
