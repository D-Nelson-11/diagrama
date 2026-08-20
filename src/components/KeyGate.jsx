import { useState } from 'react';

// Pantalla de clave de acceso. Se muestra en lugar de cualquier pantalla que lea
// del backend mientras no haya clave guardada (o cuando el backend devolvio 401).
function KeyGate({ onKey, error }) {
  const [value, setValue] = useState('');

  const submit = (e) => {
    e.preventDefault();
    const v = value.trim();
    if (!v) return;
    onKey(v);
  };

  return (
    <div style={{ height: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      <form
        onSubmit={submit}
        style={{ background: 'white', border: '1px solid #e2e5ec', borderRadius: 12, padding: '28px 32px', width: 320, boxShadow: '0 4px 16px rgba(0,0,0,0.08)', textAlign: 'center' }}
      >
        <div className="logo" style={{ marginBottom: 6 }}>VESTA</div>
        <div style={{ fontSize: 12, color: '#8b92a5', marginBottom: 16 }}>
          Ingrese la clave de acceso para ver los flujos
        </div>
        <input
          type="text"
          value={value}
          onChange={e => setValue(e.target.value)}
          placeholder="Clave de acceso"
          autoFocus
          style={{ width: '100%', padding: '8px 10px', fontSize: 13, border: '1px solid #d6dae3', borderRadius: 6, outline: 'none', fontFamily: 'inherit' }}
        />
        {error && <div style={{ color: '#b91c1c', fontSize: 11, marginTop: 8 }}>{error}</div>}
        <button
          type="submit"
          style={{ width: '100%', marginTop: 12, padding: '8px 0', fontSize: 13, fontWeight: 600, color: 'white', background: '#1a1e2e', border: 'none', borderRadius: 6, cursor: 'pointer', fontFamily: 'inherit' }}
        >
          Entrar
        </button>
      </form>
    </div>
  );
}

export default KeyGate;
