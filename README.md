# Mentelibre Stock

Sistema web para gestionar el stock y los pedidos de un mayorista: productos, precios minorista y mayorista, pedidos con descuento de stock, boletas en PDF, clientes, gastos y ganancia real. Lo usan varias personas en dos locales.

## Qué resuelve

El registro se llevaba en papeles y planillas. Este sistema contesta preguntas del negocio: qué hay en stock, qué se vende más, cuánto se ganó realmente y cuánto se gastó.

## Funcionalidades

La aplicación tiene cuatro pestañas y algunas funciones que atraviesan a todas.

### Stock

Los productos se agrupan por secciones y se filtran por disponibilidad, que se deduce del stock real. Cada uno guarda su proveedor y puede tener precio minorista y mayorista. Desde la misma pestaña se repone stock con un clic y se ven los productos más vendidos y la rotación de los últimos 30 días. Los lotes dañados se cargan aparte, con su propio costo y precio, y se venden como cualquier otro producto.

### Pedidos

Al crear un pedido, el sistema valida el stock disponible, lo descuenta y calcula el total en el servidor. El precio mayorista se elige ítem por ítem. Cada pedido registra el medio de pago (efectivo o transferencia), se puede editar mientras está pendiente y, si se cancela, devuelve el stock. Se filtran por fecha, cliente y estado, y cada uno genera su boleta en PDF con logo, número correlativo y detalle de ítems y sets.

### Sets

Paquetes de productos con precio propio, que se venden como un solo ítem.

### Clientes

La agenda se arma sola: cada cliente se guarda al registrar su primer pedido, con DNI único. Desde ahí se ve su historial y lo que más compró, y se lo puede marcar como revendedor.

### En todo el sistema

- Resumen de ventas con total vendido, ganancia real, margen y comparación entre períodos.
- Gastos operativos que se descuentan de la ganancia para llegar al balance real, con subtotal diario.
- Búsqueda global de productos, sets y clientes desde un solo cuadro.

## Cómo ejecutarlo

Requiere Docker.

```bash
git clone https://github.com/d-moral/mentelibre-stock.git
cd mentelibre-stock
docker compose up --build
```

La aplicación queda en <http://localhost:3000>.

## Base de datos y migraciones

`src/db/schema.sql` define todas las tablas con `CREATE TABLE IF NOT EXISTS`. Se aplica automáticamente al crear la base por primera vez. Para actualizar el esquema de una base que ya existe:

```bash
docker compose exec app npm run migrate
```

## Estructura

```text
src/
  app.js            # servidor Express y rutas
  routes/           # una ruta por recurso
  controllers/      # validación y respuesta HTTP
  models/           # consultas SQL y reglas de negocio
  db/               # conexión, esquema (schema.sql) y migración
  pdf/              # generación de la boleta
public/             # frontend (index.html, css, js)
```

## Copias de seguridad

**Actualización — 03/12/2026**

El sistema incorpora una pestaña **Copias** para administrar copias de seguridad de la base de datos PostgreSQL.

- **Copias automáticas:** al iniciar la aplicación se programa una revisión inicial y luego se comprueba cada 10 minutos si corresponde generar una copia. Por defecto, se crea una nueva cuando pasaron 20 horas desde la última.
- **Copias manuales:** desde la pestaña Copias se puede generar una copia en cualquier momento con el botón **Hacer copia ahora**.
- **Historial:** se muestra la fecha, hora y tamaño de cada archivo, junto con el estado de la última copia.
- **Descarga:** cada copia se puede descargar para conservarla fuera del equipo donde corre la aplicación.
- **Rotación:** se conservan las últimas 30 copias; al crear una nueva, las más antiguas que superen ese límite se eliminan automáticamente.
- **Restauración:** se puede elegir una copia anterior. Antes de restaurarla, el sistema crea otra copia del estado actual. Si la restauración falla, intenta recuperar ese estado anterior. La operación requiere escribir `RESTAURAR` para confirmar.

Los archivos se guardan en la carpeta `backups/` del proyecto, montada en el contenedor mediante Docker Compose. Los nombres incluyen fecha y hora, por ejemplo: `mentelibre_2026-12-03_10-24.dump`.
