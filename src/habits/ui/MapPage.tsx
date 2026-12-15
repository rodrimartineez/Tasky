import { Map } from 'lucide-react';

/** Pestaña Mapa: llegará en la fase 5 del roadmap (los pasos avanzan por el mapa y abren zonas con jefe). */
export function MapPage() {
  return (
    <div style={{ display: 'grid', gap: 10, justifyItems: 'center', textAlign: 'center', padding: '48px 16px', opacity: 0.85 }}>
      <Map size={40} />
      <h2 style={{ margin: 0 }}>El mapa está en la niebla</h2>
      <p style={{ margin: 0, maxWidth: '40ch' }}>
        Pronto tus pasos moverán a tu bestia por el mapa y descubrirán zonas nuevas, cada una con su jefe.
      </p>
    </div>
  );
}
