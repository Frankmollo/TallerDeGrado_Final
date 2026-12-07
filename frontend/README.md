# NexusApp Frontend (React 19 + TypeScript + Vite PWA)

## Desarrollo local

```bash
npm install
npm run dev
```

Disponible en `http://localhost:5173` (proxy automático de `/api`, `/uploads` y WebSockets hacia `http://localhost:8000`).

## Scripts

* `npm run dev` — servidor de desarrollo Vite.
* `npm run lint` — análisis estático con ESLint.
* `npm run build` — verificación estricta `tsc -b` + compilación de producción + Service Worker PWA.
* `npm run preview` — vista previa local del bundle de producción.
