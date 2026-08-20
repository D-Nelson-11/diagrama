import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { SHEETS_API, TOBE_SHEET_ID } from '../lib/api';

const rotulo = (n) =>
  n === null ? 'Cargando…' : `${n} ${n === 1 ? 'flujo' : 'flujos'}`;

// Pantalla de inicio: escoger entre los flujos actuales (AS IS) y los propuestos (TO BE).
function HomePage({ apiKey, onInvalidKey }) {
  const [count, setCount] = useState({ asIs: null, toBe: null });

  // Solo para los contadores; cada pantalla vuelve a pedir sus propias tabs.
  useEffect(() => {
    let vivo = true;
    (async () => {
      try {
        const res = await fetch(`${SHEETS_API}/tabs`, { headers: { 'x-api-key': apiKey } });
        if (res.status === 401) { onInvalidKey(); return; }
        if (!res.ok) return;
        const data = await res.json();
        const tabs = data.tabs || [];
        // Mismo criterio que FlowsPage: el spreadsheet decide a qué pantalla va
        if (vivo) setCount({
          asIs: tabs.filter(t => t.id !== TOBE_SHEET_ID).length,
          toBe: tabs.filter(t => t.id === TOBE_SHEET_ID).length,
        });
      } catch {
        // Sin contador no se rompe nada: el card sigue funcionando
      }
    })();
    return () => { vivo = false; };
  }, [apiKey, onInvalidKey]);

  return (
    <div className="home-page">
      <header>
        <div className="logo">VESTA</div>
        <span className="header-tag">Flujo operativo · Importaciones</span>
      </header>

      <div className="home-body">
        <h1 className="home-title">Mapa de procesos</h1>
        <p className="home-subtitle">
          Escoja qué versión del proceso quiere ver.
        </p>

        <div className="home-cards">
          <Link to="/as-is" className="home-card">
            <div className="home-card-badge as-is">AS IS</div>
            <div className="home-card-title">Flujos actuales</div>
            <p className="home-card-desc">
              Los procesos tal como se ejecutan hoy, levantados con las áreas
              operativas.
            </p>
            <div className="home-card-foot">
              {rotulo(count.asIs)}
              <span className="home-card-go">Ver →</span>
            </div>
          </Link>

          <Link to="/to-be" className={`home-card${count.toBe ? '' : ' muted'}`}>
            <div className="home-card-badge to-be">TO BE</div>
            <div className="home-card-title">Flujos propuestos</div>
            <p className="home-card-desc">
              El rediseño de los procesos: cómo deberían quedar después de las
              mejoras y la automatización.
            </p>
            <div className="home-card-foot">
              {count.toBe === 0 ? 'Próximamente' : rotulo(count.toBe)}
              <span className="home-card-go">Ver →</span>
            </div>
          </Link>
        </div>
      </div>
    </div>
  );
}

export default HomePage;
