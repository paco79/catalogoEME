# EM&E Catalogo y Soporte

Proyecto full-stack minimo para:
- Catalogo de productos con email por producto
- Condiciones de garantia
- Contactos EM&E
- Videos/manuales privados
- Usuarios con incidencias y log por cliente
- Panel admin completo
- Permisos de acceso a recursos por rol (client/sales/support/admin)

## Estructura
- `backend/` API + SQLite + autenticacion JWT + uploads privados
- `frontend/` pagina estatica que consume la API

## Puesta en marcha (local)

## Arranque rapido (todo con 1 comando)
```
npm run dev
```

1) Backend
```
cd backend
copy .env.example .env
npm install
npm run dev
```

2) Frontend
- Opcion A: servir con backend
  - En `.env` del backend: `SERVE_FRONTEND=true`
  - Copia el contenido de `frontend/` en la raiz del servidor estatico.
- Opcion B: servir con un servidor simple
```
cd frontend
python -m http.server 5173
```

3) Acceso demo
- Admin: `admin@eme.example`
- Clientes: `cliente1@eme.example`, `cliente2@eme.example`
- Password por defecto: `ChangeMe123!` (cambia en `.env`)

## Datos a personalizar
- Productos y emails: tabla `products`
- Contactos: tabla `contacts`
- Garantia: tabla `warranty`
- Usuarios reales: endpoint `POST /api/users`
- Recursos: tabla `resources` (campo `access_role`)

## Archivos privados
- Se guardan en `backend/private_uploads`
- Solo disponibles para usuarios autenticados
- Acceso controlado por rol (`client` o `admin`)

## QR
- En la home, introduce la URL publica y genera el QR automaticamente.
- El QR se genera desde el backend con la libreria `qrcode` (sin servicios externos).

## Hosting basico
- Para servir todo con backend:
  - En `.env` establece `SERVE_FRONTEND=true` y copia el contenido de `frontend/` a la carpeta `frontend`.
  - Inicia el backend y expone el puerto 4000 en tu servidor.
- Para hosting separado:
  - Sube `frontend/` a un hosting estatico y cambia `frontend/config.js` con la URL del backend.
