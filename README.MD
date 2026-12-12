# BudgetBlade Reports 📊

Panel web de análisis y reportes para [BudgetBlade](https://github.com/acristhian1411/BudgetBlade), la app móvil de gestión financiera personal. Permite importar los backups cifrados generados por la app e inspeccionar toda la información desde un navegador con gráficos, proyecciones y tablas detalladas.

## Relación con BudgetBlade Mobile

Esta aplicación web es el complemento de escritorio de [BudgetBlade](https://github.com/acristhian1411/BudgetBlade). El flujo de uso típico es:

1. Registrar transacciones y compromisos en la app móvil.
2. Exportar un backup cifrado (`.nbb`) desde la app.
3. Importarlo en este panel para visualizar reportes avanzados.

## ✨ Características

### 📥 Importación de Backups

- **Formato `.nbb`**: Descifra y carga el backup propietario (AES-256-GCM + PBKDF2-SHA256) generado por la app móvil.
- **Validación con Zod**: Verifica la integridad del esquema antes de persistir los datos.
- **Restauración atómica**: Usa transacciones SQL para garantizar consistencia referencial.

### 📊 Dashboard

- **Balance total**: Suma de ingresos menos egresos en todas las cajas.
- **Saldo por caja**: Balance individual de cada cuenta con indicador banco / efectivo.
- **Top categorías de gasto**: Barras proporcionales con los 8 rubros de mayor egreso.
- **Próximos pagos**: Compromisos pendientes o vencidos más cercanos.
- **Transacciones recientes**: Últimas 10 operaciones con categoría, caja, monto y fecha.

### 📅 Proyecciones

- **Línea de tiempo de compromisos**: Todos los vencimientos programados ordenados por fecha.
- **Previsión de liquidez a 180 días**: Proyección diaria del flujo de caja futuro basada en los planes recurrentes.

### 🏢 Entidades

- Visualización de clientes y proveedores vinculados a planes y transacciones.

### 🔐 Autenticación

- Login mediante OAuth2 delegado a un servidor Laravel externo.
- Sesión protegida con middleware en todas las rutas de la API.
- **Multi-usuario**: cada movimiento, caja, entidad, tarjeta y categoría pertenece al usuario autenticado que lo creó. Las consultas, escrituras, la sincronización y la importación de backups están aisladas por usuario.
- Las categorías por defecto se crean para cada usuario en su primer login.

## 🚀 Cómo Empezar

### Requisitos

- Docker y Docker Compose
- Una instancia del servidor de autenticación Laravel (configurable)

### Comandos con `make`

Hay un `Makefile` con los atajos de uso frecuente. `make help` los lista todos.

```bash
make help        # lista los comandos disponibles
make env         # crea .env a partir de .env.example
make dev         # levanta el stack de desarrollo (hot reload, Ctrl+C para salir)
make dev-start   # lo mismo, pero en segundo plano
make dev-logs    # logs del stack de desarrollo
make dev-down    # detiene el stack (conserva los datos)

make prod        # build + start del stack de producción
make prod-logs   # logs de producción
make prod-down   # detiene el stack de producción

make test        # corre los tests del backend y del frontend
make lint        # linter del backend
make backup      # backup SQL de la base de producción (backups/)
make restore FILE=backups/backup-....sql.gz
make psql        # consola SQL contra la base de producción
make seed        # carga datos de demo (borra los datos de negocio del usuario demo)
make clean       # elimina imágenes sin usar (no toca los datos)
```

### Desarrollo

1. Copia el archivo de entorno y configura las variables:

   ```bash
   cp .env.example .env
   # o: make env
   ```

2. Levanta el stack completo:

   ```bash
   docker compose up --build
   # o: make dev
   ```

3. Accede a la aplicación:
   - **Frontend**: http://localhost:5173
   - **API Backend**: http://localhost:3000/api
   - **Base de datos**: localhost:5432

### Datos de demo

Para poblar una base con datos de ejemplo:

```bash
docker compose exec backend npm run seed:demo
```

El comando borra los datos de negocio del usuario demo (conserva usuarios y categorías) y siembra cajas, entidades, tarjetas, transacciones, compromisos y pagos con fechas relativas a hoy. Por defecto usa el usuario `demo`; se puede cambiar con `SEED_USER_ID=<id>`. No lo ejecutes sobre una base con datos reales.

### Aplicación instalable (PWA)

En navegadores compatibles, instala BudgetBlade Reports desde el menú del navegador para abrirla en una ventana independiente. En producción, sirve el frontend desde la raíz del dominio y mediante HTTPS; `localhost` está permitido para desarrollo.

La PWA cachea recursos estáticos de la aplicación, pero no páginas ni respuestas de la API. Consultar o modificar información financiera requiere conexión; no se guardan datos financieros para uso sin conexión.

### Producción

Hay un stack de producción en `docker-compose.prod.yml`: builds las imágenes
multi-stage, corre como usuario sin privilegios, publica la API y la base de
datos sólo en `127.0.0.1`, y deja el TLS a cargo del proxy inverso (Traefik,
nginx, etc.) en el host.

El frontend se publica por defecto en `127.0.0.1:8081` (el puerto `3000`
permanece interno al contenedor). Si cambiás `FRONTEND_PORT`, actualizá también
el upstream de frontend en la configuración del proxy inverso.

El backend necesita la red Docker externa `auth_auth_network` para resolver
`auth_nginx` y comunicarse con el servicio de autenticación. Esa red debe existir
antes de iniciar el stack de producción.

```bash
cp .env.example .env      # completá las variables obligatorias
docker compose -f docker-compose.prod.yml up -d --build
```

El proxy de `/api` **vive dentro del frontend**: `frontend/src/hooks.server.js`
reenvía cada request `/api/*` al backend por la red interna de Docker. El
navegador siempre habla con un solo origen, así que no hace falta CORS ni
reglas de path en el proxy inverso.

Después configurá el proxy inverso siguiendo los pasos de
**`deploy/README.md`**, que incluye configuración de Traefik, verificación,
backups y actualizaciones.

La URL de la API se resuelve **en tiempo de ejecución** (`PUBLIC_API_URL`), así
que la misma imagen sirve para distintos dominios sin recompilar. Si la API
queda en otro origen, definí `PUBLIC_API_URL`; si no, queda en `/api` (mismo
origen detrás del proxy, sin CORS).

> `ORIGIN` es obligatoria en producción: sin ella SvelteKit asume
> `https://<host>` y el chequeo CSRF rechaza los uploads de statements.

##### `ORIGIN` con DNS real

`ORIGIN` debe coincidir **exactamente** con la URL del navegador (esquema +
host + puerto). SvelteKit bloquea con `403 Cross-site POST form submissions are
forbidden` cualquier POST `multipart/form-data` (el upload del extracto
bancario) cuyo header `Origin` difiera de ese valor.

| Entorno | `ORIGIN` |
|---|---|
| Producción con DNS | `https://budgetblade.example.com` |
| Producción con subdominio de API | `https://budget.daemon-lab.duckdns.org` |
| Desarrollo local (stack prod) | `http://localhost:8081` |
| Desarrollo local (stack dev, Vite) | `http://localhost:5173` |

En desarrollo, `localhost` y `127.0.0.1` son origins distintos: ambos están
aceptados por `csrf.trustedOrigins` en `frontend/svelte.config.js`, así que el
upload funciona con cualquiera de las dos formas de escribir la URL.

En producción **no** agregues `localhost` ni `127.0.0.1` a `trustedOrigins`:
`ORIGIN` con el dominio real es lo que corresponde, y el proxy inverso debe
reenviar `Host` y `X-Forwarded-Proto` (ver `deploy/nginx.conf`).

Para publicar las imágenes en un registry en lugar de construirlas localmente:

```bash
docker build -t your-registry/budgetblade-backend:latest ./backend
docker build -t your-registry/budgetblade-frontend:latest ./frontend
docker push your-registry/budgetblade-backend:latest
docker push your-registry/budgetblade-frontend:latest
```

## 📦 Stack Tecnológico

### Frontend

- **SvelteKit**: Framework web con SSR y routing basado en archivos
- **Tailwind CSS**: Styling utility-first
- **Vite**: Bundler y servidor de desarrollo

### Backend

- **Express.js**: API REST
- **PostgreSQL**: Base de datos relacional
- **node-postgres (pg)**: Cliente de base de datos
- **Zod**: Validación de esquemas

### Seguridad

- **AES-256-GCM**: Descifrado de backups `.nbb`
- **PBKDF2-SHA256**: Derivación de clave maestra
- **OAuth2 (Laravel)**: Autenticación de usuarios

## 🗄️ Estructura de Datos

Las tablas replican el esquema de la app móvil:

| Tabla                   | Descripción                                    |
| ----------------------- | ---------------------------------------------- |
| `users`                 | Credenciales de usuario                        |
| `tills`                 | Cuentas / cajas (banco o efectivo)             |
| `transactions`          | Todas las operaciones registradas              |
| `categories`            | Rubros de ingresos y egresos                   |
| `entities`              | Clientes y proveedores                         |
| `scheduled_plans`       | Planes de pago recurrentes                     |
| `scheduled_occurrences` | Cuotas individuales con estado de cumplimiento |

## 🛡️ Notas de Seguridad

- La clave de descifrado del backup nunca se persiste; se usa en memoria únicamente durante la importación.
- Todas las rutas de la API requieren autenticación OAuth2 válida.
- Las consultas a la base de datos usan parámetros preparados para prevenir inyección SQL.

## 📱 App Móvil

El origen de los datos de este panel es la aplicación móvil **BudgetBlade**:

- Repositorio: [https://github.com/acristhian1411/BudgetBlade](https://github.com/acristhian1411/BudgetBlade)
- Plataformas: iOS y Android (Expo / React Native)
- Exporta backups cifrados `.nbb` compatibles con este panel
