const runtime = (window as Window & { __RUNTIME__?: { VITE_API_BASE?: string } }).__RUNTIME__;

export const adminApiBase = runtime?.VITE_API_BASE
  || import.meta.env.VITE_API_BASE
  || 'http://localhost:3111';
