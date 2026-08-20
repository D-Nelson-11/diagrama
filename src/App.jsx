import { useState, useCallback } from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import KeyGate from './components/KeyGate';
import HomePage from './components/HomePage';
import FlowsPage from './components/FlowsPage';
import TimelinePage from './components/TimelinePage';
import { API_KEY_STORAGE } from './lib/api';

// Rutas (HashRouter: la URL real es #/as-is, #/tiempo, etc.)
//   #/            → inicio con los cards AS IS / TO BE
//   #/as-is       → flujos actuales, todas las tabs
//   #/unificados  → flujos actuales, solo las tabs unificadas (pantalla de otro monitor)
//   #/to-be       → flujos propuestos (spreadsheet aparte del AS IS)
//   #/tiempo      → línea de tiempo (estática, no pide clave)
function App() {
  const [apiKey, setApiKey]   = useState(() => localStorage.getItem(API_KEY_STORAGE) || '');
  const [keyError, setKeyError] = useState(null);

  const saveKey = useCallback((v) => {
    localStorage.setItem(API_KEY_STORAGE, v);
    setKeyError(null);
    setApiKey(v);
  }, []);

  // Clave rechazada por el backend (401) → se borra y se vuelve a pedir
  const invalidateKey = useCallback(() => {
    localStorage.removeItem(API_KEY_STORAGE);
    setApiKey('');
    setKeyError('Clave incorrecta');
  }, []);

  // Las pantallas que leen del backend muestran el login mientras no haya clave
  const conClave = (el) => (apiKey ? el : <KeyGate onKey={saveKey} error={keyError} />);

  return (
    <Routes>
      <Route path="/tiempo" element={<TimelinePage />} />
      <Route path="/" element={conClave(<HomePage apiKey={apiKey} onInvalidKey={invalidateKey} />)} />
      <Route path="/as-is" element={conClave(<FlowsPage apiKey={apiKey} onInvalidKey={invalidateKey} />)} />
      <Route
        path="/unificados"
        element={conClave(<FlowsPage apiKey={apiKey} onInvalidKey={invalidateKey} view="unificados" />)}
      />
      <Route path="/to-be" element={conClave(<FlowsPage apiKey={apiKey} onInvalidKey={invalidateKey} scope="to-be" />)} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export default App;
