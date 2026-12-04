const API = '/api';

// ---------- TABS ----------
document.querySelectorAll('.tab-btn').forEach(btn => {
    btn.addEventListener('click', () => {
        document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
        document.querySelectorAll('.tab-panel').forEach(p => p.classList.remove('active'));
        btn.classList.add('active');
        document.getElementById(`tab-${btn.dataset.tab}`).classList.add('active');

        if (btn.dataset.tab === 'clientes') {
            cargarClientes();
        }
        if (btn.dataset.tab === 'backups') {
            cargarBackups();
        }
    });
});

// ---------- HELPERS ----------
function formatearPrecio(valor) {
    return `$${Number(valor).toFixed(2)}`;
}

function formatearFecha(fecha) {
    return new Date(fecha).toLocaleDateString('es-AR');
}

function fechaLocalISO(fechaISO) {
    const d = new Date(fechaISO);
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
}

// ---------- PAGINACIÓN ----------
const TAM_PAGINA = 10;
const TAM_PAGINA_GASTOS = 5;

function paginar(items, paginaActual, tamano = TAM_PAGINA) {
    const totalPaginas = Math.max(1, Math.ceil(items.length / tamano));
    const paginaValida = Math.min(Math.max(1, paginaActual), totalPaginas);
    const inicio = (paginaValida - 1) * tamano;
    return {
        pagina: paginaValida,
        totalPaginas,
        itemsPagina: items.slice(inicio, inicio + tamano),
    };
}

function renderizarControlesPaginacion(contenedorId, pagina, totalPaginas, nombreFuncionCambio) {
    const contenedor = document.getElementById(contenedorId);
    if (totalPaginas <= 1) {
        contenedor.innerHTML = '';
        return;
    }

    contenedor.innerHTML = `
    <button type="button" class="btn-secundario" ${pagina <= 1 ? 'disabled' : ''} onclick="${nombreFuncionCambio}(${pagina - 1})">‹ Anterior</button>
    <span class="paginacion-info">Página ${pagina} de ${totalPaginas}</span>
    <button type="button" class="btn-secundario" ${pagina >= totalPaginas ? 'disabled' : ''} onclick="${nombreFuncionCambio}(${pagina + 1})">Siguiente ›</button>
  `;
}

// ---------- CARGA INICIAL ----------
window.addEventListener('DOMContentLoaded', () => {
    cargarProductos();
    cargarPedidos();
    cargarSets();
    cargarClientes();
});

// ---------- PRODUCTOS ----------
let productosCache = [];
let lotesDetalleCache = [];
let lotesHistorialCache = [];
let paginaProductos = 1;
let busquedaProductoActiva = '';
let filtroDisponibilidadActivo = '';

document.getElementById('filtro-seccion').addEventListener('change', () => {
    paginaProductos = 1;
    renderizarProductos();
});

document.getElementById('filtro-producto-busqueda').addEventListener('input', (e) => {
    busquedaProductoActiva = e.target.value.trim().toLowerCase();
    paginaProductos = 1;
    renderizarProductos();
});

document.querySelectorAll('.subtab-btn-stock').forEach(btn => {
    btn.addEventListener('click', () => {
        document.querySelectorAll('.subtab-btn-stock').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        filtroDisponibilidadActivo = btn.dataset.disponibilidad;
        paginaProductos = 1;
        renderizarProductos();
    });
});

document.querySelectorAll('.subtab-btn-set').forEach(btn => {
    btn.addEventListener('click', () => {
        document.querySelectorAll('.subtab-btn-set').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        filtroDisponibilidadSetActivo = btn.dataset.disponibilidadSet;
        paginaSets = 1;
        renderizarSets();
    });
});

let rotacionCache = {};
const DIAS_ROTACION = 30;

async function cargarProductos() {
    const res = await fetch(`${API}/productos`);
    productosCache = await res.json();
    await cargarLotesDetalle();
    await cargarRotacion();
    actualizarFiltroSecciones();
    actualizarResumenStock();
    cargarProductosMasVendidos();
    renderizarProductos();
}

async function cargarRotacion() {
    try {
        const res = await fetch(`${API}/productos/rotacion`);
        if (!res.ok) { rotacionCache = {}; return; }
        const { dias, ventas } = await res.json();
        rotacionCache = {};
        ventas.forEach(v => {
            rotacionCache[v.producto_id] = v.total_vendido / dias;
        });
    } catch (err) {
        console.error('Error al cargar rotación:', err);
        rotacionCache = {};
    }
}

async function cargarLotesDetalle() {
    const res = await fetch(`${API}/productos-detalle`);
    lotesDetalleCache = res.ok ? await res.json() : [];

    const resHistorial = await fetch(`${API}/productos-detalle/historial`);
    lotesHistorialCache = resHistorial.ok ? await resHistorial.json() : [];
}

async function cargarProductosMasVendidos() {
    const lista = document.getElementById('top-vendidos-lista');

    try {
        const res = await fetch(`${API}/productos/mas-vendidos`);
        if (!res.ok) throw new Error('No se pudieron cargar las estadísticas');

        const masVendidos = await res.json();

        if (masVendidos.length === 0) {
            lista.innerHTML = '<li>No hay ventas registradas todavía.</li>';
            return;
        }

        lista.innerHTML = masVendidos
            .map(p => `
                <li>
                    <span>${p.nombre}</span>
                    <strong>${p.total_vendido} unidades</strong>
                </li>
            `)
            .join('');

    } catch (err) {
        console.error('Error al cargar productos más vendidos:', err);
        lista.innerHTML = '<li>No se pudieron cargar las estadísticas.</li>';
    }
}

function actualizarResumenStock() {
    const unidadesProductos = productosCache.reduce((acc, p) => acc + Number(p.stock_actual), 0);
    const invertidoProductos = productosCache.reduce(
        (acc, p) => acc + Number(p.precio_compra) * Number(p.stock_actual),
        0
    );

    const unidadesDetalle = lotesDetalleCache.reduce((acc, l) => acc + Number(l.cantidad), 0);
    const invertidoDetalle = lotesDetalleCache.reduce(
        (acc, l) => acc + Number(l.precio_venta) * Number(l.cantidad),
        0
    );

    const perdidaTotal = lotesDetalleCache.reduce((acc, l) => {
        const perdidaUnitaria = Number(l.precio_compra_unitario) - Number(l.precio_venta);
        return acc + Math.max(0, perdidaUnitaria) * Number(l.cantidad);
    }, 0);

    const perdidaHistorica = lotesHistorialCache.reduce((acc, l) => {
        const perdidaUnitaria = Math.max(0, Number(l.precio_compra_unitario) - Number(l.precio_venta));
        const cantidadQueNuncaVolvioAlStock = l.estado === 'cancelado'
            ? Math.max(0, Number(l.cantidad_original) - Number(l.cantidad))
            : Number(l.cantidad_original);
        return acc + perdidaUnitaria * cantidadQueNuncaVolvioAlStock;
    }, 0);

    const unidadesTotales = unidadesProductos + unidadesDetalle;
    const invertidoTotal = invertidoProductos + invertidoDetalle;

    document.getElementById('resumen-unidades').textContent = unidadesTotales;
    document.getElementById('resumen-invertido').textContent = formatearPrecio(invertidoTotal);
    document.getElementById('resumen-perdida').textContent = formatearPrecio(perdidaTotal);
    document.getElementById('resumen-perdida-historica').textContent = formatearPrecio(perdidaHistorica);
}

function actualizarFiltroSecciones() {
    const select = document.getElementById('filtro-seccion');
    const seccionActual = select.value;
    const secciones = [...new Set(productosCache.map(p => p.seccion).filter(Boolean))];

    select.innerHTML = '<option value="">Todas</option>' +
        secciones.map(s => `<option value="${s}">${s}</option>`).join('');

    select.value = seccionActual;
}
function renderizarProductos() {
    const contenedor = document.getElementById('tabla-productos');
    contenedor.innerHTML = '';

    const seccionElegida = document.getElementById('filtro-seccion').value;

    // --- VISTA: CON DETALLE ---
    if (filtroDisponibilidadActivo === 'con_detalle') {
        const lotesFiltrados = lotesDetalleCache
            .filter(l => l.cantidad > 0)
            .filter(l => !seccionElegida || l.producto_seccion === seccionElegida)
            .filter(l => !busquedaProductoActiva ||
                (l.producto_nombre && l.producto_nombre.toLowerCase().includes(busquedaProductoActiva)) ||
                (l.nombre_personalizado && l.nombre_personalizado.toLowerCase().includes(busquedaProductoActiva)) ||
                (l.nota_dano && l.nota_dano.toLowerCase().includes(busquedaProductoActiva))
            );

        const { pagina, totalPaginas, itemsPagina } = paginar(lotesFiltrados, paginaProductos);
        paginaProductos = pagina;

        if (itemsPagina.length === 0) {
            contenedor.innerHTML = '<p class="inventario-vacio">No hay productos con detalle para mostrar.</p>';
        }

        for (const l of itemsPagina) {
            const productoOriginal = productosCache.find(p => p.id === l.producto_id);
            const nombreOriginal = productoOriginal ? productoOriginal.nombre : (l.producto_nombre || '-');

            const tarjeta = document.createElement('article');
            tarjeta.className = 'producto-card producto-card-detalle';

            tarjeta.innerHTML = `
                <div class="producto-card-header">
                    <div>
                        <span class="producto-card-etiqueta">PRODUCTO ORIGINAL</span>
                        <h3>${nombreOriginal}</h3>
                        <p class="producto-card-subtitulo">${l.nombre_personalizado || 'Producto con detalle'}</p>
                    </div>
                    <span class="producto-estado estado-detalle">Con detalle</span>
                </div>

                <div class="producto-card-datos">
                    <div>
                        <span>Stock</span>
                        <strong>${l.cantidad} un.</strong>
                    </div>
                    <div>
                        <span>Precio remate</span>
                        <strong>${formatearPrecio(l.precio_venta)}</strong>
                    </div>
                </div>

                <div class="producto-card-nota">
                    <span>Nota / falla</span>
                    <p>${l.nota_dano || 'Sin descripción'}</p>
                </div>

                <div class="producto-card-acciones">
                    <button type="button" class="btn-secundario" onclick="editarLoteDetalle(${l.id})">Editar detalle</button>
                    <button type="button" class="btn-peligro" onclick="cancelarLoteDetalle(${l.id}, ${l.producto_id})">Devolver al stock</button>
                </div>
            `;

            contenedor.appendChild(tarjeta);
        }

        renderizarControlesPaginacion('paginacion-productos', pagina, totalPaginas, 'cambiarPaginaProductos');
        return;
    }

    // --- VISTA: PRODUCTOS NORMALES ---
    const productosFiltrados = productosCache
        .filter(p => !seccionElegida || p.seccion === seccionElegida)
        .filter(p => !busquedaProductoActiva || p.nombre.toLowerCase().includes(busquedaProductoActiva))
        .filter(p => {
            if (!filtroDisponibilidadActivo) return true;
            const disponible = p.stock_actual > 0;
            return filtroDisponibilidadActivo === 'disponible' ? disponible : !disponible;
        });

    const { pagina, totalPaginas, itemsPagina } = paginar(productosFiltrados, paginaProductos);
    paginaProductos = pagina;

    if (itemsPagina.length === 0) {
        contenedor.innerHTML = '<p class="inventario-vacio">No se encontraron productos.</p>';
    }

    for (const p of itemsPagina) {
        const disponible = p.stock_actual > 0;
        const ritmoDiario = rotacionCache[p.id];

        let rotacionTexto = 'Sin ventas recientes';
        let claseRotacion = 'rotacion-sin-datos';

        if (ritmoDiario) {
            const diasRestantes = p.stock_actual / ritmoDiario;
            rotacionTexto = `${Math.floor(diasRestantes)} días`;
            claseRotacion = diasRestantes <= 7
                ? 'rotacion-critica'
                : (diasRestantes <= 15 ? 'rotacion-alerta' : 'rotacion-ok');
        }

        const tarjeta = document.createElement('article');
        tarjeta.className = 'producto-card';

        tarjeta.innerHTML = `
            <div class="producto-card-header">
                <div>
                    <span class="producto-card-etiqueta">${p.seccion || 'SIN SECCIÓN'}</span>
                    <h3>${p.nombre}</h3>
                </div>
                <span class="producto-estado ${disponible ? 'estado-disponible' : 'estado-agotado'}">
                    ${disponible ? 'Disponible' : 'Sin stock'}
                </span>
            </div>

            <div class="producto-card-datos">
                <div>
                    <span>Stock actual</span>
                    <strong>${p.stock_actual} un.</strong>
                </div>
                <div>
                    <span>Precio de venta</span>
                    <strong>${formatearPrecio(p.precio_venta)}</strong>
                </div>
                <div>
                    <span>Precio mayorista</span>
                    <strong>${p.precio_venta_mayor ? formatearPrecio(p.precio_venta_mayor) : '-'}</strong>
                </div>
            </div>

            <div class="producto-card-pie">
                <span class="${claseRotacion}">
                    <span class="producto-card-etiqueta">ROTACIÓN</span>
                    ${rotacionTexto}
                </span>
                <button type="button" class="btn-secundario" onclick="abrirFichaProducto(${p.id})">
                    Gestionar producto
                </button>
            </div>
        `;

        contenedor.appendChild(tarjeta);
    }

    renderizarControlesPaginacion('paginacion-productos', pagina, totalPaginas, 'cambiarPaginaProductos');
}

function cambiarPaginaProductos(nuevaPagina) {
    paginaProductos = nuevaPagina;
    renderizarProductos();
}

let fichaProductoAbiertaId = null;
async function abrirFichaProducto(id) {
    const p = productosCache.find(x => x.id === id);
    if (!p) return;

    const res = await fetch(`${API}/productos-detalle/producto/${id}`);
    const lotes = res.ok ? await res.json() : [];
    const lotesActivos = lotes.filter(l => l.cantidad > 0);

    const ritmoDiario = rotacionCache[p.id];
    let rotacionTexto = 'Sin ventas recientes';

    if (ritmoDiario) {
        rotacionTexto = `${Math.floor(p.stock_actual / ritmoDiario)} días de stock`;
    }

    fichaProductoAbiertaId = id;

    document.getElementById('ficha-producto-titulo').textContent = p.nombre;

    document.getElementById('ficha-producto-cuerpo').innerHTML = `
        <p class="detalle-descripcion">${p.descripcion || 'Sin descripción'}</p>

        <div class="ficha-producto-datos">
            <div>
                <span>Sección</span>
                <strong>${p.seccion || '-'}</strong>
            </div>
            <div>
                <span>Stock actual</span>
                <strong>${p.stock_actual} unidades</strong>
            </div>
            <div>
                <span>Precio de venta</span>
                <strong>${formatearPrecio(p.precio_venta)}</strong>
            </div>
            <div>
                <span>Precio mayorista</span>
                <strong>${p.precio_venta_mayor ? formatearPrecio(p.precio_venta_mayor) : '-'}</strong>
            </div>
            <div>
                <span>Rotación</span>
                <strong>${rotacionTexto}</strong>
            </div>
        </div>

        <div class="ficha-producto-acciones">
            <h4>Acciones del producto</h4>
            <div>
                <button type="button" class="btn-secundario" onclick="document.getElementById('modal-ficha-producto').classList.add('hidden'); abrirEditarProducto(${p.id})">Editar producto</button>
                <button type="button" class="btn-secundario" onclick="document.getElementById('modal-ficha-producto').classList.add('hidden'); reponerStock(${p.id})">Reponer stock</button>
                <button type="button" class="btn-secundario" onclick="document.getElementById('modal-ficha-producto').classList.add('hidden'); marcarComoDetalle(${p.id})">Marcar como detalle</button>
                <button type="button" class="btn-peligro" onclick="document.getElementById('modal-ficha-producto').classList.add('hidden'); eliminarProducto(${p.id})">Eliminar producto</button>
            </div>
        </div>

        ${lotesActivos.length > 0 ? `
            <div class="ficha-producto-lotes">
                <h4>Lotes en detalle</h4>
                <ul class="lista-lotes-detalle">
                    ${lotesActivos.map(l => `
                        <li>
                            <div>
                                <strong>${l.nombre_personalizado || l.producto_nombre}</strong>
                                <span>${l.cantidad} unidades · ${formatearPrecio(l.precio_venta)}</span>
                                <small>${l.nota_dano || 'Sin descripción'}</small>
                            </div>
                            <div>
                                <button class="btn-secundario" onclick="editarLoteDetalle(${l.id})">Editar</button>
                                <button class="btn-peligro" onclick="cancelarLoteDetalle(${l.id}, ${id})">Devolver</button>
                            </div>
                        </li>
                    `).join('')}
                </ul>
            </div>
        ` : ''}
    `;

    document.getElementById('modal-ficha-producto').classList.remove('hidden');
}

document.getElementById('btn-cerrar-ficha-producto').addEventListener('click', () => {
    document.getElementById('modal-ficha-producto').classList.add('hidden');
    fichaProductoAbiertaId = null;
});

const modalProveedores = document.getElementById('modal-proveedores');

const modalEstadisticas = document.getElementById('modal-estadisticas');

document.getElementById('btn-ver-estadisticas').addEventListener('click', async () => {
    await cargarProductosMasVendidos();
    modalEstadisticas.classList.remove('hidden');
});

document.getElementById('btn-cerrar-estadisticas').addEventListener('click', () => {
    modalEstadisticas.classList.add('hidden');
});

document.getElementById('btn-ver-proveedores').addEventListener('click', () => {
    renderizarProveedores();
    modalProveedores.classList.remove('hidden');
});

document.getElementById('btn-cerrar-proveedores').addEventListener('click', () => {
    modalProveedores.classList.add('hidden');
});

let gastosCache = [];
let filtroFechaGastos = null;
let paginaGastos = 1;
const modalGastos = document.getElementById('modal-gastos');

document.getElementById('btn-ver-gastos').addEventListener('click', async () => {
    filtroFechaGastos = null;
    paginaGastos = 1;
    document.getElementById('filtro-fecha-gastos').value = '';
    await cargarGastos();
    modalGastos.classList.remove('hidden');
});

document.getElementById('btn-cerrar-gastos').addEventListener('click', () => {
    modalGastos.classList.add('hidden');
});

document.getElementById('filtro-fecha-gastos').addEventListener('change', (e) => {
    filtroFechaGastos = e.target.value || null;
    paginaGastos = 1;
    renderizarGastos();
});

document.getElementById('btn-limpiar-fecha-gastos').addEventListener('click', () => {
    filtroFechaGastos = null;
    paginaGastos = 1;
    document.getElementById('filtro-fecha-gastos').value = '';
    renderizarGastos();
});

function cambiarPaginaGastos(nuevaPagina) {
    paginaGastos = nuevaPagina;
    renderizarGastos();
}

async function cargarGastos() {
    const res = await fetch(`${API}/gastos`);
    gastosCache = res.ok ? await res.json() : [];
    renderizarGastos();
}

function renderizarGastos() {
    const contenedor = document.getElementById('lista-gastos');
    const totalGeneral = gastosCache.reduce(
        (acc, g) => acc + Number(g.monto), 0
    );

    document.getElementById('gastos-total-resumen').textContent =
        formatearPrecio(totalGeneral);

    document.getElementById('gastos-cantidad-resumen').textContent =
        gastosCache.length;

    const gastosAMostrar = filtroFechaGastos
        ? gastosCache.filter(g => fechaLocalISO(g.fecha) === filtroFechaGastos)
        : gastosCache;

    if (gastosAMostrar.length === 0) {
        contenedor.innerHTML = filtroFechaGastos
            ? '<p>No hay gastos cargados en esa fecha.</p>'
            : '<p>Todavía no cargaste ningún gasto.</p>';
        document.getElementById('paginacion-gastos').innerHTML = '';
        return;
    }


    const { pagina, totalPaginas, itemsPagina } = paginar(gastosAMostrar, paginaGastos, TAM_PAGINA_GASTOS);
    paginaGastos = pagina;

    // itemsPagina ya viene ordenado por fecha DESC desde el backend;
    // agrupamos por día (manteniendo ese orden) para mostrar el subtotal de cada fecha.
    const grupos = new Map();
    itemsPagina.forEach(g => {
        const clave = fechaLocalISO(g.fecha);
        if (!grupos.has(clave)) grupos.set(clave, []);
        grupos.get(clave).push(g);
    });

    let filas = '';
    grupos.forEach((gastosDelDia) => {
        const totalDia = gastosDelDia.reduce((acc, g) => acc + Number(g.monto), 0);
        filas += `
          <tr class="fila-subtotal-gasto">
            <td colspan="2">${formatearFecha(gastosDelDia[0].fecha)}</td>
            <td>${formatearPrecio(totalDia)}</td>
            <td></td>
          </tr>
        `;
        filas += gastosDelDia.map(g => `
          <tr>
            <td>${formatearFecha(g.fecha)}</td>
            <td>${g.descripcion}</td>
            <td>${formatearPrecio(g.monto)}</td>
            <td><button type="button" class="btn-eliminar-gasto" data-id="${g.id}">✕</button></td>
          </tr>
        `).join('');
    });

    contenedor.innerHTML = `
    <table class="detalle-ganancia-items">
      <thead><tr><th>Fecha</th><th>Descripción</th><th>Monto</th><th></th></tr></thead>
      <tbody>
        ${filas}
      </tbody>
    </table>
  `;

    renderizarControlesPaginacion('paginacion-gastos', pagina, totalPaginas, 'cambiarPaginaGastos');

    contenedor.querySelectorAll('.btn-eliminar-gasto').forEach(btn => {
        btn.addEventListener('click', async () => {
            if (!confirm('¿Eliminar este gasto?')) return;
            await fetch(`${API}/gastos/${btn.dataset.id}`, { method: 'DELETE' });
            await cargarGastos();
        });
    });
}

document.getElementById('form-gasto').addEventListener('submit', async (e) => {
    e.preventDefault();
    const descripcion = document.getElementById('gasto-descripcion').value.trim();
    const monto = document.getElementById('gasto-monto').value;
    const fecha = document.getElementById('gasto-fecha').value || null;

    await fetch(`${API}/gastos`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ descripcion, monto, fecha })
    });

    e.target.reset();
    await cargarGastos();
});
function renderizarProveedores() {
    const contenedor = document.getElementById('lista-proveedores');

    const proveedores = {};

    for (const p of productosCache) {
        if (!p.proveedor) continue;

        if (!proveedores[p.proveedor]) {
            proveedores[p.proveedor] = [];
        }

        proveedores[p.proveedor].push(p.nombre);
    }

    const nombres = Object.keys(proveedores).sort();

    if (nombres.length === 0) {
        contenedor.innerHTML = `
            <div class="proveedores-vacio">
                <p>Todavía no cargaste ningún proveedor.</p>
            </div>
        `;
        return;
    }

    contenedor.innerHTML = nombres.map(nombre => `
        <div class="proveedor-item">
            <div class="proveedor-header">
                <h4>${nombre}</h4>
                <span class="proveedor-cantidad">
                    ${proveedores[nombre].length}
                    ${proveedores[nombre].length === 1 ? 'producto' : 'productos'}
                </span>
            </div>

            <div class="proveedor-productos">
                ${proveedores[nombre].map(prod => `
                    <span class="proveedor-producto">${prod}</span>
                `).join('')}
            </div>
        </div>
    `).join('');
}

async function reponerStock(id) {
    const cantidad = prompt('¿Cuántas unidades querés agregar al stock?');
    if (cantidad === null) return;

    const numero = Number(cantidad);
    if (!numero || numero <= 0) {
        alert('Ingresá un número mayor a 0');
        return;
    }

    await fetch(`${API}/productos/${id}/stock`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ cantidad: numero }),
    });
    cargarProductos();
}

async function eliminarProducto(id) {
    if (!confirm('¿Eliminar este producto? Esta acción no se puede deshacer.')) return;
    await fetch(`${API}/productos/${id}`, { method: 'DELETE' });
    cargarProductos();
}

const modalDetalle = document.getElementById('modal-detalle');
const formDetalle = document.getElementById('form-detalle');

function marcarComoDetalle(id) {
    formDetalle.reset();
    document.getElementById('detalle-nombre-personalizado').value = '';
    const producto = productosCache.find(p => p.id === id);
    document.getElementById('modal-detalle-titulo').textContent = producto ? `Marcar "${producto.nombre}" como detalle` : 'Marcar producto como detalle';
    document.getElementById('detalle-producto-id').value = id;
    document.getElementById('detalle-lote-id').value = '';
    modalDetalle.classList.remove('hidden');
}

function editarLoteDetalle(loteId) {
    const lote = lotesDetalleCache.find(l => l.id === loteId);
    if (!lote) return;

    formDetalle.reset();
    const productoOriginal = productosCache.find(p => p.id === lote.producto_id);
    document.getElementById('modal-detalle-titulo').textContent = `Editar detalle de "${productoOriginal ? productoOriginal.nombre : lote.producto_nombre}"`;
    document.getElementById('detalle-producto-id').value = '';
    document.getElementById('detalle-lote-id').value = lote.id;
    document.getElementById('detalle-nombre-personalizado').value = lote.nombre_personalizado || '';
    document.getElementById('detalle-cantidad').value = lote.cantidad;
    document.getElementById('detalle-precio-venta').value = lote.precio_venta;
    document.getElementById('detalle-nota-dano').value = lote.nota_dano || '';
    modalDetalle.classList.remove('hidden');
}

document.getElementById('btn-cancelar-detalle').addEventListener('click', () => {
    modalDetalle.classList.add('hidden');
});

formDetalle.addEventListener('submit', async (e) => {
    e.preventDefault();

    const productoIdValue = document.getElementById('detalle-producto-id').value;
    const loteIdValue = document.getElementById('detalle-lote-id').value;

    const productoId = productoIdValue ? Number(productoIdValue) : null;
    const loteId = loteIdValue ? Number(loteIdValue) : null;

    const nombre_personalizado = document.getElementById('detalle-nombre-personalizado').value.trim();
    const cantidad = Number(document.getElementById('detalle-cantidad').value);
    const precio_venta = Number(document.getElementById('detalle-precio-venta').value);
    const nota_dano = document.getElementById('detalle-nota-dano').value.trim();

    const url = loteId
        ? `${API}/productos-detalle/${loteId}`
        : `${API}/productos-detalle/producto/${productoId}`;

    const method = loteId ? 'PUT' : 'POST';

    const bodyData = {
        nombre_personalizado,
        cantidad,
        precio_venta,
        nota_dano
    };

    const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(bodyData),
    });

    if (!res.ok) {
        const error = await res.json();
        alert(`Error: ${error.error}`);
        return;
    }

    modalDetalle.classList.add('hidden');
    await cargarProductos();
    if (fichaProductoAbiertaId) abrirFichaProducto(fichaProductoAbiertaId);
});

async function cancelarLoteDetalle(loteId, productoId) {
    if (!confirm('¿Cancelar este lote de detalle? Las unidades vuelven al stock normal.')) return;

    const res = await fetch(`${API}/productos-detalle/${loteId}`, { method: 'DELETE' });
    if (!res.ok) {
        const error = await res.json();
        alert(`Error: ${error.error}`);
        return;
    }

    await cargarProductos();
    abrirFichaProducto(productoId);
}

// ---------- MODAL PRODUCTO ----------
const modalProducto = document.getElementById('modal-producto');
const formProducto = document.getElementById('form-producto');

document.getElementById('btn-nuevo-producto').addEventListener('click', () => {
    formProducto.reset();
    document.getElementById('producto-id').value = '';
    document.getElementById('modal-producto-titulo').textContent = 'Nuevo producto';
    modalProducto.classList.remove('hidden');
});

document.getElementById('btn-cancelar-producto').addEventListener('click', () => {
    modalProducto.classList.add('hidden');
});

function abrirEditarProducto(id) {
    const p = productosCache.find(x => x.id === id);
    if (!p) return;

    document.getElementById('producto-id').value = p.id;
    document.getElementById('producto-nombre').value = p.nombre;
    document.getElementById('producto-descripcion').value = p.descripcion || '';
    document.getElementById('producto-stock').value = p.stock_actual;
    document.getElementById('producto-precio-compra').value = p.precio_compra;
    document.getElementById('producto-precio-venta').value = p.precio_venta;
    document.getElementById('producto-precio-venta-mayor').value = p.precio_venta_mayor || '';
    document.getElementById('producto-proveedor').value = p.proveedor || '';
    document.getElementById('producto-seccion').value = p.seccion || '';
    document.getElementById('modal-producto-titulo').textContent = 'Editar producto';
    modalProducto.classList.remove('hidden');
}

formProducto.addEventListener('submit', async (e) => {
    e.preventDefault();

    const id = document.getElementById('producto-id').value;
    const datos = {
        nombre: document.getElementById('producto-nombre').value.trim(),
        descripcion: document.getElementById('producto-descripcion').value.trim() || null,
        stock_actual: Number(document.getElementById('producto-stock').value),
        precio_compra: Number(document.getElementById('producto-precio-compra').value),
        precio_venta: Number(document.getElementById('producto-precio-venta').value),
        precio_venta_mayor: document.getElementById('producto-precio-venta-mayor').value
            ? Number(document.getElementById('producto-precio-venta-mayor').value)
            : null,
        proveedor: document.getElementById('producto-proveedor').value.trim() || null,
        seccion: document.getElementById('producto-seccion').value.trim() || null,
    };

    if (id) {
        await fetch(`${API}/productos/${id}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(datos),
        });
    } else {
        await fetch(`${API}/productos`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(datos),
        });
    }

    modalProducto.classList.add('hidden');
    cargarProductos();
});

// ---------- PEDIDOS ----------
let pedidosCache = [];
let subEstadoPedidosActivo = 'pendiente';
let fechaFiltroActiva = '';
let granularidadActiva = 'dia';
let paginaPedidos = 1;
let busquedaPedidoActiva = '';

async function cargarPedidos() {
    const res = await fetch(`${API}/pedidos`);
    pedidosCache = await res.json();
    renderizarPedidos();
}

function calcularRangoFecha(fechaISO, granularidad) {
    const fecha = new Date(fechaISO + 'T00:00:00');

    if (granularidad === 'semana') {
        const dia = fecha.getDay(); // 0 = domingo
        const diff = dia === 0 ? 6 : dia - 1; // arranca el lunes
        const desde = new Date(fecha);
        desde.setDate(fecha.getDate() - diff);
        const hasta = new Date(desde);
        hasta.setDate(desde.getDate() + 6);
        return { desde: fechaLocalISO(desde), hasta: fechaLocalISO(hasta) };
    }

    if (granularidad === 'mes') {
        const desde = new Date(fecha.getFullYear(), fecha.getMonth(), 1);
        const hasta = new Date(fecha.getFullYear(), fecha.getMonth() + 1, 0);
        return { desde: fechaLocalISO(desde), hasta: fechaLocalISO(hasta) };
    }

    return { desde: fechaISO, hasta: fechaISO };
}

function calcularRangoPeriodoAnterior(fechaISO, granularidad) {
    const fecha = new Date(fechaISO + 'T00:00:00');

    if (granularidad === 'semana') {
        const fechaAnterior = new Date(fecha);
        fechaAnterior.setDate(fecha.getDate() - 7);
        return calcularRangoFecha(fechaLocalISO(fechaAnterior), 'semana');
    }

    if (granularidad === 'mes') {
        const fechaAnterior = new Date(fecha.getFullYear(), fecha.getMonth() - 1, 1);
        return calcularRangoFecha(fechaLocalISO(fechaAnterior), 'mes');
    }

    const fechaAnterior = new Date(fecha);
    fechaAnterior.setDate(fecha.getDate() - 1);
    return calcularRangoFecha(fechaLocalISO(fechaAnterior), 'dia');
}

function fechaEnRango(fechaPedidoISO, desde, hasta) {
    const f = fechaLocalISO(fechaPedidoISO);
    return f >= desde && f <= hasta;
}

function renderizarPedidos() {
    const tbody = document.getElementById('tabla-pedidos');
    tbody.innerHTML = '';

    const pedidosFiltrados = pedidosCache.filter(p => {
        const coincideEstado = subEstadoPedidosActivo === 'realizado'
            ? (p.estado === 'confirmado' || p.estado === 'vendido')
            : p.estado === subEstadoPedidosActivo;

        const coincideFecha = fechaFiltroActiva
            ? (() => {
                const { desde, hasta } = calcularRangoFecha(fechaFiltroActiva, granularidadActiva);
                return fechaEnRango(p.fecha, desde, hasta);
            })()
            : true;

        const coincideBusqueda = busquedaPedidoActiva
            ? (p.nombre_cliente || '').toLowerCase().includes(busquedaPedidoActiva) ||
            (p.dni || '').toLowerCase().includes(busquedaPedidoActiva)
            : true;

        return coincideEstado && coincideFecha && coincideBusqueda;
    });

    const { pagina, totalPaginas, itemsPagina } = paginar(pedidosFiltrados, paginaPedidos);
    paginaPedidos = pagina;

    for (const p of itemsPagina) {
        const tr = document.createElement('tr');
        const esPendiente = p.estado === 'pendiente';

        const iniciales = p.metodo_pago === 'transferencia'
            ? `Transf. (${p.destinatario === 'elias' ? 'E' : 'L'})`
            : 'Efectivo';

        const esRealizado = p.estado === 'confirmado' || p.estado === 'vendido';
        const esCancelado = p.estado === 'cancelado';
        tr.dataset.pedidoId = p.id;

        tr.innerHTML = `
      <td>${esPendiente ? `<input type="checkbox" onchange="marcarComoRealizado(${p.id})">` : ''}</td>
      <td>${p.nombre_cliente}</td>
      <td>${formatearFecha(p.fecha)}</td>
      <td>${formatearPrecio(p.total)}</td>
      <td>${iniciales}</td>
      <td class="estado-${p.estado}">${p.estado}</td>
      <td class="acciones-cell">
       <a href="${API}/pedidos/${p.id}/boleta" target="_blank">
        <button class="btn-secundario" type="button">Boleta</button>
       </a>
        ${esPendiente ? `<button class="btn-secundario" onclick="editarPedido(${p.id})">Editar</button>` : ''}
        ${esPendiente ? `<button class="btn-peligro" onclick="cancelarPedido(${p.id})">Cancelar</button>` : ''}
        ${(esRealizado || esCancelado) ? `<button class="btn-secundario" onclick="toggleDetallePedido(${p.id})">⋮</button>` : ''}
      </td>
    `;
        tbody.appendChild(tr);
    }

    renderizarControlesPaginacion('paginacion-pedidos', pagina, totalPaginas, 'cambiarPaginaPedidos');
    actualizarGananciaDia();
}

function cambiarPaginaPedidos(nuevaPagina) {
    paginaPedidos = nuevaPagina;
    renderizarPedidos();
}

async function toggleDetallePedido(id) {
    const filaExistente = document.getElementById(`detalle-pedido-${id}`);
    if (filaExistente) {
        filaExistente.remove();
        return;
    }

    document.querySelectorAll('.fila-detalle-pedido').forEach(f => f.remove());

    const filaPedido = document.querySelector(`tr[data-pedido-id="${id}"]`);
    if (!filaPedido) return;

    const res = await fetch(`${API}/pedidos/${id}`);
    const pedido = await res.json();
    const esCancelado = pedido.estado === 'cancelado';

    const filasItems = pedido.items.map(item => {
        const etiqueta = item.set_id ? `${item.set_nombre} (set)` : item.producto_nombre;
        const notaHtml = item.producto_detalle_nota ? `<br><small class="nota-item-detalle">${item.producto_detalle_nota}</small>` : '';

        if (esCancelado) {
            return `<tr>
        <td>${etiqueta}${notaHtml}</td>
        <td>${item.cantidad}</td>
      </tr>`;
        }

        const ganancia = (Number(item.precio_unitario) - Number(item.precio_compra_unitario)) * item.cantidad;
        return `<tr>
      <td>${etiqueta}${notaHtml}</td>
      <td>${item.cantidad}</td>
      <td>${formatearPrecio(ganancia)}</td>
    </tr>`;
    }).join('');

    const encabezado = esCancelado
        ? '<tr><th>Producto</th><th>Cantidad</th></tr>'
        : '<tr><th>Producto</th><th>Cantidad</th><th>Ganancia</th></tr>';

    const filaDetalle = document.createElement('tr');
    filaDetalle.id = `detalle-pedido-${id}`;
    filaDetalle.className = 'fila-detalle-pedido';
    filaDetalle.innerHTML = `
    <td colspan="7">
      <table class="detalle-ganancia-items">
        <thead>${encabezado}</thead>
        <tbody>${filasItems}</tbody>
      </table>
    </td>
  `;

    filaPedido.insertAdjacentElement('afterend', filaDetalle);
}

async function actualizarGananciaDia() {
    const tarjeta = document.getElementById('tarjeta-ganancia');
    const textoRango = document.getElementById('rango-ganancia-texto');

    if (!fechaFiltroActiva) {
        tarjeta.classList.add('hidden');
        textoRango.textContent = '';
        return;
    }

    const { desde, hasta } = calcularRangoFecha(fechaFiltroActiva, granularidadActiva);

    textoRango.textContent = granularidadActiva === 'dia'
        ? ''
        : `${formatearFecha(desde + 'T12:00:00')} al ${formatearFecha(hasta + 'T12:00:00')}`;

    const pedidosDelRango = pedidosCache.filter(p =>
        fechaEnRango(p.fecha, desde, hasta) &&
        (p.estado === 'confirmado' || p.estado === 'vendido')
    );

    const total = pedidosDelRango.reduce((acc, p) => acc + Number(p.total), 0);
    const gananciaReal = pedidosDelRango.reduce((acc, p) => acc + Number(p.ganancia_real), 0);

    const totalElias = pedidosDelRango
        .filter(p => p.destinatario === 'elias')
        .reduce((acc, p) => acc + Number(p.total), 0);

    const totalLudmila = pedidosDelRango
        .filter(p => p.destinatario === 'ludmila')
        .reduce((acc, p) => acc + Number(p.total), 0);

    const margen = total > 0 ? (gananciaReal / total) * 100 : 0;

    document.getElementById('ganancia-total-valor').textContent = formatearPrecio(total);
    document.getElementById('ganancia-real-valor').textContent = formatearPrecio(gananciaReal);
    document.getElementById('ganancia-elias-valor').textContent = formatearPrecio(totalElias);
    document.getElementById('ganancia-ludmila-valor').textContent = formatearPrecio(totalLudmila);
    document.getElementById('ganancia-margen-valor').textContent = `${margen.toFixed(1)}%`;

    const { desde: desdeAnterior, hasta: hastaAnterior } = calcularRangoPeriodoAnterior(fechaFiltroActiva, granularidadActiva);
    const totalAnterior = pedidosCache
        .filter(p => fechaEnRango(p.fecha, desdeAnterior, hastaAnterior) && (p.estado === 'confirmado' || p.estado === 'vendido'))
        .reduce((acc, p) => acc + Number(p.total), 0);

    const comparativoEl = document.getElementById('ganancia-comparativo');
    if (totalAnterior === 0) {
        comparativoEl.textContent = total > 0 ? 'sin datos del período anterior' : '';
        comparativoEl.className = 'ganancia-comparativo neutro';
    } else {
        const variacion = ((total - totalAnterior) / totalAnterior) * 100;
        const flecha = variacion >= 0 ? '▲' : '▼';
        comparativoEl.textContent = `${flecha} ${Math.abs(variacion).toFixed(0)}% vs. período anterior`;
        comparativoEl.className = `ganancia-comparativo ${variacion >= 0 ? 'positivo' : 'negativo'}`;
    }

    let totalGastos = 0;
    try {
        const resGastos = await fetch(`${API}/gastos/total?desde=${desde}&hasta=${hasta}`);
        if (resGastos.ok) {
            const data = await resGastos.json();
            totalGastos = Number(data.total) || 0;
        }
    } catch (err) {
        console.error('Error al cargar gastos del período:', err);
    }

    const gananciaNeta = gananciaReal - totalGastos;

    document.getElementById('ganancia-gastos-valor').textContent = formatearPrecio(totalGastos);
    document.getElementById('ganancia-neta-valor').textContent = formatearPrecio(gananciaNeta);

    tarjeta.classList.remove('hidden');
}

async function cancelarPedido(id) {
    if (!confirm('¿Cancelar este pedido? Se devolverá el stock.')) return;
    await fetch(`${API}/pedidos/${id}/estado`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ estado: 'cancelado' }),
    });
    cargarPedidos();
    cargarSets();
    cargarProductos();
}

async function marcarComoRealizado(id) {
    await fetch(`${API}/pedidos/${id}/estado`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ estado: 'vendido' }),
    });
    cargarPedidos();
}

// ---------- MODAL PEDIDO ----------
const modalPedido = document.getElementById('modal-pedido');
const formPedido = document.getElementById('form-pedido');
const itemsContainer = document.getElementById('pedido-items');
const itemsComboContainer = document.getElementById('pedido-items-combos');

let dniEsRevendedorActual = false;
let pedidoEditandoId = null;

async function editarPedido(id) {
    const res = await fetch(`${API}/pedidos/${id}`);
    const pedido = await res.json();

    formPedido.reset();
    itemsContainer.innerHTML = '';
    itemsComboContainer.innerHTML = '';

    document.getElementById('pedido-dni').value = pedido.dni || '';
    document.getElementById('pedido-cliente').value = pedido.nombre_cliente || '';
    document.getElementById('pedido-direccion').value = pedido.direccion || '';
    document.getElementById('pedido-contacto').value = pedido.contacto || '';
    document.getElementById('pedido-metodo-pago').value = pedido.metodo_pago || '';
    document.getElementById('pedido-registrar-revendedor').checked = !!pedido.registrar_revendedor;
    document.getElementById('label-registrar-revendedor').classList.remove('hidden');
    document.getElementById('pedido-registrar-revendedor').checked = !!pedido.registrar_revendedor;

    const labelDestinatario = document.getElementById('label-destinatario');
    if (pedido.metodo_pago === 'transferencia') {
        labelDestinatario.classList.remove('hidden');
        document.getElementById('pedido-destinatario').value = pedido.destinatario || '';
    } else {
        labelDestinatario.classList.add('hidden');
    }

    dniEsRevendedorActual = false;
    document.getElementById('aviso-revendedor').classList.add('hidden');

    for (const item of pedido.items) {
        if (item.set_id) {
            agregarItemCombo();
            const divCombo = itemsComboContainer.lastElementChild;
            divCombo.querySelector('.item-combo-set').value = item.set_id;
            divCombo.querySelector('.item-combo-cantidad').value = item.cantidad;
            divCombo.querySelector('.item-combo-es-mayor').checked = item.es_mayor;
        } else if (item.producto_detalle_id) {
            if (!lotesDetalleCache.some(l => l.id === item.producto_detalle_id)) {
                const resLote = await fetch(`${API}/productos-detalle/${item.producto_detalle_id}`);
                if (resLote.ok) {
                    const lote = await resLote.json();
                    lotesDetalleCache.push(lote);
                }
            }
            agregarItemDetalle();
            const divProducto = itemsContainer.lastElementChild;
            divProducto.querySelector('.item-producto').value = `d-${item.producto_detalle_id}`;
            divProducto.querySelector('.item-producto').dispatchEvent(new Event('change'));
            divProducto.querySelector('.item-cantidad').value = item.cantidad;
        } else {
            agregarItemPedido();
            const divProducto = itemsContainer.lastElementChild;
            divProducto.querySelector('.item-producto').value = item.producto_id;
            divProducto.querySelector('.item-cantidad').value = item.cantidad;
            divProducto.querySelector('.item-es-mayor').checked = item.es_mayor;
        }
    }

    pedidoEditandoId = id;
    document.querySelector('#modal-pedido h3').textContent = 'Editar pedido';
    document.querySelector('#modal-pedido button[type="submit"]').textContent = 'Guardar cambios';
    actualizarTotalPedido();
    modalPedido.classList.remove('hidden');
}

document.getElementById('btn-nuevo-pedido').addEventListener('click', () => {
    formPedido.reset();
    itemsContainer.innerHTML = '';
    itemsComboContainer.innerHTML = '';
    document.getElementById('label-destinatario').classList.add('hidden');
    document.getElementById('label-registrar-revendedor').classList.remove('hidden');
    dniEsRevendedorActual = false;
    document.getElementById('aviso-revendedor').classList.add('hidden');
    pedidoEditandoId = null;
    document.querySelector('#modal-pedido h3').textContent = 'Nuevo pedido';
    document.querySelector('#modal-pedido button[type="submit"]').textContent = 'Crear pedido';
    modalPedido.classList.remove('hidden');
});

document.getElementById('btn-cancelar-pedido').addEventListener('click', () => {
    modalPedido.classList.add('hidden');
});

document.getElementById('btn-agregar-item').addEventListener('click', agregarItemPedido);
document.getElementById('btn-agregar-item-detalle').addEventListener('click', agregarItemDetalle);


document.getElementById('btn-agregar-item-combo').addEventListener('click', agregarItemCombo);


function opcionesSeccionesPedido() {
    const secciones = [...new Set(productosCache.map(p => p.seccion).filter(Boolean))];
    return '<option value="">Todas las secciones</option>' +
        secciones.map(s => `<option value="${s}">${s}</option>`).join('');
}

function opcionesProductoFiltradas(seccion, busqueda) {
    const texto = (busqueda || '').trim().toLowerCase();

    return productosCache
        .filter(p => !seccion || p.seccion === seccion)
        .filter(p => !texto || p.nombre.toLowerCase().includes(texto))
        .map(p => {
            const noDisponible = p.stock_actual <= 0;
            const etiquetaStock = noDisponible ? '(sin stock)' : `(stock: ${p.stock_actual})`;
            return `<option value="${p.id}" ${noDisponible ? 'disabled' : ''}>
        ${p.nombre} ${formatearPrecio(p.precio_venta)} ${etiquetaStock}
      </option>`;
        })
        .join('');
}

function opcionesDetalleFiltradas(busqueda) {
    const texto = (busqueda || '').trim().toLowerCase();

    return lotesDetalleCache
        .filter(l => !texto || l.producto_nombre.toLowerCase().includes(texto) || (l.nota_dano || '').toLowerCase().includes(texto))
        .map(l => {
            const sinStock = l.cantidad <= 0;
            const nombreMostrar = l.nombre_personalizado || l.producto_nombre;
            return `<option value="d-${l.id}" ${sinStock ? 'disabled' : ''}>
        ${nombreMostrar} ${formatearPrecio(l.precio_venta)} (stock: ${l.cantidad})
      </option>`;
        })
        .join('');
}

function actualizarBotonCrearPedido() {
    const btnSubmit = document.querySelector('#modal-pedido button[type="submit"]');
    const hayStockInsuficiente = document.querySelectorAll('.aviso-stock-item:not(.oculto)').length > 0;
    btnSubmit.disabled = hayStockInsuficiente;
}


function agregarItemPedido() {
    const div = document.createElement('div');
    div.className = 'item-pedido';

    div.innerHTML = `
    <div class="fila-item-principal">
      <select class="item-seccion">${opcionesSeccionesPedido()}</select>
      <input type="text" class="item-busqueda" placeholder="Buscar producto...">
      <select class="item-producto">${opcionesProductoFiltradas('', '')}</select>
      <input type="number" class="item-cantidad" min="1" value="1">
    </div>
    <div class="fila-item-acciones">
    <button type="button" class="btn-peligro" onclick="this.parentElement.parentElement.remove(); actualizarBotonCrearPedido();">×</button>
      <label class="checkbox-mayor"><input type="checkbox" class="item-es-mayor" ${dniEsRevendedorActual ? 'checked' : ''}> ¿Mayor?</label>
    <div class="aviso-stock-item oculto"></div>
  `;

    const selectSeccion = div.querySelector('.item-seccion');
    const inputBusqueda = div.querySelector('.item-busqueda');
    const selectProducto = div.querySelector('.item-producto');
    const inputCantidad = div.querySelector('.item-cantidad');
    const avisoStock = div.querySelector('.aviso-stock-item');

    const refiltrar = () => {
        selectProducto.innerHTML = opcionesProductoFiltradas(selectSeccion.value, inputBusqueda.value);
        chequearStockItem();
    };

    const chequearStockItem = () => {
        const producto = productosCache.find(p => p.id === Number(selectProducto.value));
        const cantidad = Number(inputCantidad.value);

        if (producto && cantidad > producto.stock_actual) {
            avisoStock.textContent = `Stock insuficiente (disponible: ${producto.stock_actual})`;
            avisoStock.classList.remove('oculto');
        } else {
            avisoStock.textContent = '';
            avisoStock.classList.add('oculto');
        }
        actualizarBotonCrearPedido();
    };

    selectSeccion.addEventListener('change', refiltrar);
    inputBusqueda.addEventListener('input', refiltrar);
    selectProducto.addEventListener('change', chequearStockItem);
    inputCantidad.addEventListener('input', chequearStockItem);

    itemsContainer.appendChild(div);
}

function agregarItemDetalle() {
    if (lotesDetalleCache.length === 0) {
        alert('Todavía no tenés productos marcados como detalle');
        return;
    }

    const div = document.createElement('div');
    div.className = 'item-pedido item-detalle';

    div.innerHTML = `
    <div class="fila-item-principal">
      <input type="text" class="item-busqueda item-detalle-busqueda" placeholder="Buscar dañado...">
      <select class="item-producto">${opcionesDetalleFiltradas('')}</select>
      <input type="number" class="item-cantidad" min="1" value="1">
    </div>
    <div class="fila-item-acciones">
    <button type="button" class="btn-peligro" onclick="this.parentElement.parentElement.remove(); actualizarBotonCrearPedido();">×</button>
    <div class="aviso-stock-item oculto"></div>
    <div class="nota-detalle-item oculto"></div>
  `;

    const inputBusqueda = div.querySelector('.item-detalle-busqueda');
    const selectProducto = div.querySelector('.item-producto');
    const inputCantidad = div.querySelector('.item-cantidad');
    const avisoStock = div.querySelector('.aviso-stock-item');
    const notaDetalle = div.querySelector('.nota-detalle-item');

    const refiltrar = () => {
        selectProducto.innerHTML = opcionesDetalleFiltradas(inputBusqueda.value);
        chequearStockDetalle();
    };

    const chequearStockDetalle = () => {
        const lote = lotesDetalleCache.find(l => l.id === Number(selectProducto.value.slice(2)));
        const cantidad = Number(inputCantidad.value);

        if (lote && lote.nota_dano) {
            notaDetalle.textContent = lote.nota_dano;
            notaDetalle.classList.remove('oculto');
        } else {
            notaDetalle.textContent = '';
            notaDetalle.classList.add('oculto');
        }

        if (lote && cantidad > lote.cantidad) {
            avisoStock.textContent = `Stock insuficiente (disponible: ${lote.cantidad})`;
            avisoStock.classList.remove('oculto');
        } else {
            avisoStock.textContent = '';
            avisoStock.classList.add('oculto');
        }
        actualizarBotonCrearPedido();
    };

    inputBusqueda.addEventListener('input', refiltrar);
    selectProducto.addEventListener('change', chequearStockDetalle);
    inputCantidad.addEventListener('input', chequearStockDetalle);

    itemsContainer.appendChild(div);
    chequearStockDetalle();
}

function opcionesCombosFiltrados(busqueda) {
    const texto = (busqueda || '').trim().toLowerCase();

    return setsCache
        .filter(s => s.activo)
        .filter(s => !texto || s.nombre.toLowerCase().includes(texto))
        .map(s => {
            const noDisponible = s.stock_actual <= 0;
            const etiquetaStock = noDisponible ? '(sin stock)' : `(stock: ${s.stock_actual})`;
            return `<option value="${s.id}" ${noDisponible ? 'disabled' : ''}>
        ${s.nombre} ${etiquetaStock}
      </option>`;
        })
        .join('');
}


function agregarItemCombo() {
    const combosDisponibles = setsCache.filter(s => s.activo);

    if (combosDisponibles.length === 0) {
        alert('Todavía no tenés sets armados');
        return;
    }

    const div = document.createElement('div');
    div.className = 'item-pedido item-combo';

    div.innerHTML = `
    <input type="text" class="item-busqueda item-combo-busqueda" placeholder="Buscar set...">
    <input type="number" class="item-combo-cantidad" min="1" value="1">
    <select class="item-combo-set">${opcionesCombosFiltrados('')}</select>
    <button type="button" class="btn-peligro" onclick="this.parentElement.remove(); actualizarBotonCrearPedido();">×</button>
    <label class="checkbox-mayor"><input type="checkbox" class="item-combo-es-mayor" ${dniEsRevendedorActual ? 'checked' : ''}> ¿Mayor?</label>
    <div class="aviso-stock-item oculto"></div>
  `;

    const inputBusqueda = div.querySelector('.item-combo-busqueda');
    const selectCombo = div.querySelector('.item-combo-set');
    const inputCantidad = div.querySelector('.item-combo-cantidad');
    const avisoStock = div.querySelector('.aviso-stock-item');

    const chequearStockCombo = () => {
        const set = setsCache.find(s => s.id === Number(selectCombo.value));
        const cantidad = Number(inputCantidad.value);

        if (set && cantidad > set.stock_actual) {
            avisoStock.textContent = `⚠ Stock insuficiente (disponible: ${set.stock_actual})`;
            avisoStock.classList.remove('oculto');
        } else {
            avisoStock.textContent = '';
            avisoStock.classList.add('oculto');
        }
        actualizarBotonCrearPedido();
    };

    inputBusqueda.addEventListener('input', () => {
        selectCombo.innerHTML = opcionesCombosFiltrados(inputBusqueda.value);
        chequearStockCombo();
    });
    selectCombo.addEventListener('change', chequearStockCombo);
    inputCantidad.addEventListener('input', chequearStockCombo);

    itemsComboContainer.appendChild(div);
}

// ---------- TOTAL DEL PEDIDO (vista previa) ----------
function actualizarTotalPedido() {
    let total = 0;

    itemsContainer.querySelectorAll('.item-pedido').forEach(div => {
        const seleccion = div.querySelector('.item-producto').value;
        const cantidad = Number(div.querySelector('.item-cantidad').value) || 0;
        if (!seleccion) return;

        if (seleccion.startsWith('d-')) {
            const lote = lotesDetalleCache.find(l => l.id === Number(seleccion.slice(2)));
            if (lote) total += Number(lote.precio_venta) * cantidad;
        } else {
            const prod = productosCache.find(p => p.id === Number(seleccion));
            if (!prod) return;
            const esMayor = div.querySelector('.item-es-mayor').checked;
            const precio = esMayor
                ? (Number(prod.precio_venta_mayor) || Number(prod.precio_venta))
                : Number(prod.precio_venta);
            total += precio * cantidad;
        }
    });

    itemsComboContainer.querySelectorAll('.item-combo').forEach(div => {
        const set = setsCache.find(s => s.id === Number(div.querySelector('.item-combo-set').value));
        const cantidad = Number(div.querySelector('.item-combo-cantidad').value) || 0;
        if (!set) return;

        const esMayor = div.querySelector('.item-combo-es-mayor').checked;
        const precio = esMayor
            ? (Number(set.precio_venta_mayor) || Number(set.precio_venta))
            : Number(set.precio_venta);
        total += precio * cantidad;
    });

    document.getElementById('pedido-total').textContent = formatearPrecio(total);
}

formPedido.addEventListener('input', actualizarTotalPedido);
formPedido.addEventListener('change', actualizarTotalPedido);
new MutationObserver(actualizarTotalPedido).observe(itemsContainer, { childList: true, subtree: true });
new MutationObserver(actualizarTotalPedido).observe(itemsComboContainer, { childList: true, subtree: true });

formPedido.addEventListener('submit', async (e) => {
    e.preventDefault();

    const metodo_pago = document.getElementById('pedido-metodo-pago').value;
    const destinatario = document.getElementById('pedido-destinatario').value;

    if (!metodo_pago) {
        alert('Elegí un método de pago');
        return;
    }
    if (metodo_pago === 'transferencia' && !destinatario) {
        alert('Elegí el destinatario de la transferencia');
        return;
    }

    const itemsProductos = Array.from(itemsContainer.querySelectorAll('.item-pedido')).map(div => {
        const seleccion = div.querySelector('.item-producto').value;
        const esDetalle = seleccion.startsWith('d-');

        return {
            producto_id: esDetalle ? null : Number(seleccion),
            producto_detalle_id: esDetalle ? Number(seleccion.slice(2)) : null,
            cantidad: Number(div.querySelector('.item-cantidad').value),
            es_mayor: esDetalle ? false : div.querySelector('.item-es-mayor').checked,
        };
    });

    const itemsCombos = Array.from(itemsComboContainer.querySelectorAll('.item-combo')).map(div => ({
        set_id: Number(div.querySelector('.item-combo-set').value),
        cantidad: Number(div.querySelector('.item-combo-cantidad').value),
        es_mayor: div.querySelector('.item-combo-es-mayor').checked,
    }));

    const items = [...itemsProductos, ...itemsCombos];

    if (items.length === 0) {
        alert('Agregá al menos un producto o un combo');
        return;
    }

    const datos = {
        dni: document.getElementById('pedido-dni').value.trim(),
        nombre_cliente: document.getElementById('pedido-cliente').value.trim(),
        direccion: document.getElementById('pedido-direccion').value.trim() || null,
        contacto: document.getElementById('pedido-contacto').value.trim() || null,
        metodo_pago,
        destinatario: destinatario || null,
        registrar_revendedor: document.getElementById('pedido-registrar-revendedor').checked,
        items,
    };

    const url = pedidoEditandoId ? `${API}/pedidos/${pedidoEditandoId}` : `${API}/pedidos`;
    const metodo = pedidoEditandoId ? 'PUT' : 'POST';

    const res = await fetch(url, {
        method: metodo,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(datos),
    });

    if (!res.ok) {
        const error = await res.json();
        alert(`Error: ${error.error}`);
        return;
    }

    pedidoEditandoId = null;
    document.querySelector('#modal-pedido h3').textContent = 'Nuevo pedido';
    document.querySelector('#modal-pedido button[type="submit"]').textContent = 'Crear pedido';

    modalPedido.classList.add('hidden');
    cargarPedidos();
    cargarSets();
    cargarProductos();
});

document.querySelectorAll('.subtab-btn').forEach(btn => {
    btn.addEventListener('click', () => {
        document.querySelectorAll('.subtab-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        subEstadoPedidosActivo = btn.dataset.substate;
        paginaPedidos = 1;
        renderizarPedidos();
    });
});

document.getElementById('filtro-fecha').addEventListener('change', (e) => {
    fechaFiltroActiva = e.target.value;
    paginaPedidos = 1;
    renderizarPedidos();
});

document.getElementById('filtro-pedido-busqueda').addEventListener('input', (e) => {
    busquedaPedidoActiva = e.target.value.trim().toLowerCase();
    paginaPedidos = 1;
    renderizarPedidos();
});

document.getElementById('filtro-granularidad').addEventListener('change', () => {
    granularidadActiva = document.getElementById('filtro-granularidad').value;
    paginaPedidos = 1;
    renderizarPedidos();
});

document.getElementById('btn-limpiar-fecha').addEventListener('click', () => {
    fechaFiltroActiva = '';
    document.getElementById('filtro-fecha').value = '';
    paginaPedidos = 1;
    renderizarPedidos();
});

document.getElementById('pedido-metodo-pago').addEventListener('change', (e) => {
    const labelDestinatario = document.getElementById('label-destinatario');
    if (e.target.value === 'transferencia') {
        labelDestinatario.classList.remove('hidden');
    } else {
        labelDestinatario.classList.add('hidden');
        document.getElementById('pedido-destinatario').value = '';
    }
});

// ---------- COMBOS ----------
let setsCache = [];
let paginaSets = 1;
let filtroDisponibilidadSetActivo = '';

async function cargarSets() {
    const res = await fetch(`${API}/sets`);
    setsCache = await res.json();
    renderizarSets();
}

function renderizarSets() {
    const tbody = document.getElementById('tabla-sets');
    tbody.innerHTML = '';

    const texto = (document.getElementById('filtro-set-busqueda').value || '').trim().toLowerCase();

    const setsActivos = setsCache
        .filter(s => s.activo)
        .filter(s => !texto || s.nombre.toLowerCase().includes(texto))
        .filter(s => {
            if (!filtroDisponibilidadSetActivo) return true;
            const disponible = s.stock_actual > 0;
            return filtroDisponibilidadSetActivo === 'disponible' ? disponible : !disponible;
        });

    const { pagina, totalPaginas, itemsPagina } = paginar(setsActivos, paginaSets);
    paginaSets = pagina;

    for (const s of itemsPagina) {
        const tr = document.createElement('tr');
        tr.dataset.setId = s.id;
        const disponible = s.stock_actual > 0;
        const etiqueta = disponible ? 'disponible' : 'sin stock';
        const claseEstado = disponible ? 'estado-activo' : 'estado-sin_stock';

        tr.innerHTML = `
      <td>${s.nombre}</td>
      <td>${s.stock_actual}</td>
      <td>${formatearPrecio(s.precio_venta)}</td>
      <td>${s.precio_venta_mayor ? formatearPrecio(s.precio_venta_mayor) : '-'}</td>
      <td class="${claseEstado}">${etiqueta}</td>
      <td class="acciones-cell">
        <button class="btn-secundario" onclick="abrirEditarSet(${s.id})">Editar</button>
        <button class="btn-secundario" onclick="reponerStockSet(${s.id})">+ Reponer</button>
        <button class="btn-peligro" onclick="cancelarSet(${s.id})">Eliminar</button>
        <button class="btn-secundario" onclick="toggleDetalleSet(${s.id})">⋮</button>
      </td>
    `;
        tbody.appendChild(tr);
    }

    renderizarControlesPaginacion('paginacion-sets', pagina, totalPaginas, 'cambiarPaginaSets');
}

function cambiarPaginaSets(nuevaPagina) {
    paginaSets = nuevaPagina;
    renderizarSets();
}

async function toggleDetalleSet(id) {
    const filaExistente = document.getElementById(`detalle-set-${id}`);
    if (filaExistente) {
        filaExistente.remove();
        return;
    }

    document.querySelectorAll('.fila-detalle-set').forEach(f => f.remove());

    const filaSet = document.querySelector(`tr[data-set-id="${id}"]`);
    if (!filaSet) return;

    const res = await fetch(`${API}/sets/${id}`);
    const set = await res.json();

    const filasComponentes = (set.items || []).map(item => `
        <tr>
          <td>${item.producto_nombre}</td>
          <td>${item.cantidad}</td>
        </tr>
      `).join('');

    const filaDetalle = document.createElement('tr');
    filaDetalle.id = `detalle-set-${id}`;
    filaDetalle.className = 'fila-detalle-set';
    filaDetalle.innerHTML = `
    <td colspan="6">
      <p class="detalle-descripcion">${set.descripcion || 'Sin descripción'}</p>
      <table class="detalle-ganancia-items">
        <thead><tr><th>Producto</th><th>Cantidad</th></tr></thead>
        <tbody>${filasComponentes}</tbody>
      </table>
    </td>
  `;

    filaSet.insertAdjacentElement('afterend', filaDetalle);
}

async function cancelarSet(id) {
    if (!confirm('¿Cancelar este set? El stock sin vender vuelve a los productos que lo componen.')) return;

    const res = await fetch(`${API}/sets/${id}/cancelar`, { method: 'PATCH' });
    if (!res.ok) {
        const error = await res.json();
        alert(`Error: ${error.error}`);
        return;
    }

    cargarSets();
    cargarProductos();
}

async function reponerStockSet(id) {
    const cantidad = prompt('¿Cuántas unidades querés agregar al stock del set?');
    if (cantidad === null) return;

    const numero = Number(cantidad);
    if (!numero || numero <= 0) {
        alert('Ingresá un número mayor a 0');
        return;
    }

    const res = await fetch(`${API}/sets/${id}/stock`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ cantidad: numero }),
    });

    if (!res.ok) {
        const error = await res.json();
        alert(`Error: ${error.error}`);
        return;
    }

    cargarSets();
    cargarProductos();
}

// ---------- MODAL COMBO ----------
const modalSet = document.getElementById('modal-set');
const formSet = document.getElementById('form-set');
const setItemsContainer = document.getElementById('set-items');

document.getElementById('btn-nuevo-set').addEventListener('click', () => {
    formSet.reset();
    document.getElementById('set-id').value = '';
    document.getElementById('modal-set-titulo').textContent = 'Nuevo set';
    document.getElementById('label-set-cantidad-armar').classList.remove('hidden');
    document.getElementById('bloque-set-items').classList.remove('hidden');
    setItemsContainer.innerHTML = '';
    modalSet.classList.remove('hidden');
});

document.getElementById('btn-cancelar-set').addEventListener('click', () => {
    modalSet.classList.add('hidden');
});

document.getElementById('btn-agregar-set-item').addEventListener('click', agregarSetItem);

function agregarSetItem() {
    const div = document.createElement('div');
    div.className = 'item-pedido';

    div.innerHTML = `
    <div class="fila-item-principal">
      <select class="item-seccion">${opcionesSeccionesPedido()}</select>
      <input type="text" class="item-busqueda" placeholder="Buscar producto...">
      <select class="set-item-producto">${opcionesProductoFiltradas('', '')}</select>
      <input type="number" class="set-item-cantidad" min="1" value="1">
      <button type="button" class="btn-peligro" onclick="this.parentElement.parentElement.remove()">×</button>
    </div>
  `;

    const selectSeccion = div.querySelector('.item-seccion');
    const inputBusqueda = div.querySelector('.item-busqueda');
    const selectProducto = div.querySelector('.set-item-producto');

    const refiltrar = () => {
        selectProducto.innerHTML = opcionesProductoFiltradas(selectSeccion.value, inputBusqueda.value);
    };

    selectSeccion.addEventListener('change', refiltrar);
    inputBusqueda.addEventListener('input', refiltrar);

    setItemsContainer.appendChild(div);
}

function abrirEditarSet(id) {
    const s = setsCache.find(x => x.id === id);
    if (!s) return;

    document.getElementById('set-id').value = s.id;
    document.getElementById('set-nombre').value = s.nombre;
    document.getElementById('set-descripcion').value = s.descripcion || '';
    document.getElementById('set-precio-venta').value = s.precio_venta;
    document.getElementById('set-precio-venta-mayor').value = s.precio_venta_mayor || '';
    document.getElementById('modal-set-titulo').textContent = 'Editar set';

    document.getElementById('label-set-cantidad-armar').classList.add('hidden');
    document.getElementById('bloque-set-items').classList.add('hidden');

    modalSet.classList.remove('hidden');
}

formSet.addEventListener('submit', async (e) => {
    e.preventDefault();

    const id = document.getElementById('set-id').value;
    const precio_venta_mayor = document.getElementById('set-precio-venta-mayor').value
        ? Number(document.getElementById('set-precio-venta-mayor').value)
        : null;

    if (id) {
        const datos = {
            nombre: document.getElementById('set-nombre').value.trim(),
            descripcion: document.getElementById('set-descripcion').value.trim() || null,
            precio_venta: Number(document.getElementById('set-precio-venta').value),
            precio_venta_mayor,
        };

        const res = await fetch(`${API}/sets/${id}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(datos),
        });

        if (!res.ok) {
            const error = await res.json();
            alert(`Error: ${error.error}`);
            return;
        }
    } else {
        const items = Array.from(setItemsContainer.querySelectorAll('.item-pedido')).map(div => ({

            producto_id: Number(div.querySelector('.set-item-producto').value),
            cantidad: Number(div.querySelector('.set-item-cantidad').value),
        }));

        const datos = {
            nombre: document.getElementById('set-nombre').value.trim(),
            descripcion: document.getElementById('set-descripcion').value.trim() || null,
            precio_venta: Number(document.getElementById('set-precio-venta').value),
            precio_venta_mayor,
            cantidad_armar: Number(document.getElementById('set-cantidad-armar').value),
            items,
        };

        const res = await fetch(`${API}/sets`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(datos),
        });

        if (!res.ok) {
            const error = await res.json();
            alert(`Error: ${error.error}`);
            return;
        }
    }

    modalSet.classList.add('hidden');
    cargarSets();
    cargarProductos();
});

// ---------- CLIENTES (AGENDA) ----------
let paginaClientes = 1;
let tipoClienteFiltro = '';

async function cargarClientes() {
    const inputBusqueda = document.getElementById('filtro-cliente-busqueda');
    const busqueda = inputBusqueda ? inputBusqueda.value.trim() : '';

    try {
        const res = await fetch(`${API}/clientes?pagina=${paginaClientes}&limite=10&busqueda=${encodeURIComponent(busqueda)}&tipo=${tipoClienteFiltro}`);
        if (!res.ok) return;

        const { datos, paginacion } = await res.json();
        renderizarClientes(datos, paginacion);
    } catch (err) {
        console.error('Error al cargar clientes:', err);
    }
}

function renderizarClientes(clientes, paginacion) {
    const contenedor = document.getElementById('tabla-clientes');
    if (!contenedor) return;

    contenedor.innerHTML = '';

    if (clientes.length === 0) {
        contenedor.innerHTML = `
            <div class="clientes-vacio">
                <strong>No se encontraron clientes</strong>
                <p>Probá cambiar la búsqueda o los filtros.</p>
            </div>
        `;
    }

    for (const c of clientes) {
        const tarjeta = document.createElement('article');
        tarjeta.className = 'cliente-card';
        tarjeta.dataset.clienteId = c.id;
        tarjeta.dataset.clienteNombre = c.nombre || '-';

        const pedidosTexto = c.total_pedidos === 1
            ? '1 pedido'
            : `${c.total_pedidos || 0} pedidos`;

        const esRevendedor = c.es_revendedor === true;

        tarjeta.innerHTML = `
            <div class="cliente-card-header">
                <div class="cliente-identidad">
                    <button
                        type="button"
                        class="link-fila cliente-nombre"
                        onclick="abrirHistorialCliente(${c.id})"
                    >
                        ${c.nombre || 'Sin nombre'}
                    </button>
                    <span class="cliente-dni">DNI ${c.dni || '-'}</span>
                </div>

                <span class="cliente-tipo ${esRevendedor ? 'cliente-tipo-revendedor' : 'cliente-tipo-normal'}">
                    ${esRevendedor ? 'Revendedor' : 'Cliente'}
                </span>
            </div>

            <div class="cliente-card-contacto">
                <div class="cliente-dato">
                    <span>Dirección</span>
                    <strong>${c.direccion || 'Sin dirección registrada'}</strong>
                </div>

                <div class="cliente-dato">
                    <span>Contacto</span>
                    <strong>${c.telefono || 'Sin teléfono registrado'}</strong>
                </div>
            </div>

            <div class="cliente-card-resumen">
                <div>
                    <span>Total gastado</span>
                    <strong>${formatearPrecio(c.total_gastado)}</strong>
                </div>

                <div>
                    <span>Actividad</span>
                    <strong>${pedidosTexto}</strong>
                </div>
            </div>

            <div class="cliente-card-acciones">
                <button
                    type="button"
                    class="btn-secundario btn-pedido-cliente"
                    data-dni="${c.dni || ''}"
                    data-nombre="${c.nombre || ''}"
                    data-direccion="${c.direccion || ''}"
                    data-telefono="${c.telefono || ''}"
                    data-revendedor="${esRevendedor}"
                >
                    + Nuevo pedido
                </button>

                <button
                    type="button"
                    class="btn-secundario btn-toggle-revendedor"
                    data-id="${c.id}"
                    data-actual="${esRevendedor}"
                >
                    ${esRevendedor ? 'Quitar revendedor' : 'Marcar revendedor'}
                </button>
            </div>
        `;

        contenedor.appendChild(tarjeta);
    }

    renderizarControlesPaginacion(
        'paginacion-clientes',
        paginacion.pagina,
        paginacion.totalPaginas,
        'cambiarPaginaClientes'
    );
}

function cambiarPaginaClientes(nuevaPagina) {
    paginaClientes = nuevaPagina;
    cargarClientes();
}

async function abrirHistorialCliente(id) {
    const tarjetaCliente = document.querySelector(`.cliente-card[data-cliente-id="${id}"]`);
    if (!tarjetaCliente) return;

    const res = await fetch(`${API}/clientes/${id}/historial`);
    const { pedidos, topProductos } = await res.json();

    const filasTop = topProductos.length > 0
        ? topProductos.map(p => `<tr><td>${p.nombre}</td><td>${p.total_comprado}</td></tr>`).join('')
        : '<tr><td colspan="2">Sin compras vendidas todavía</td></tr>';

    const filasPedidos = pedidos.length > 0
        ? pedidos.map(p => {
            const productosTexto = (p.items || [])
                .map(it => it.es_detalle ? `${it.nombre} (dañado)` : it.nombre)
                .join(', ');
            return `
        <tr>
          <td>${formatearFecha(p.fecha)}</td>
          <td>${productosTexto || '-'}</td>
          <td>${formatearPrecio(p.total)}</td>
          <td class="estado-${p.estado}">${p.estado}</td>
        </tr>`;
        }).join('')
        : '<tr><td colspan="4">Todavía no hizo pedidos</td></tr>';

    document.getElementById('historial-cliente-titulo').textContent = `Historial de ${tarjetaCliente.dataset.clienteNombre}`;
    document.getElementById('historial-cliente-cuerpo').innerHTML = `
      <h4>Más comprado</h4>
      <table class="detalle-ganancia-items">
        <thead><tr><th>Producto</th><th>Cantidad</th></tr></thead>
        <tbody>${filasTop}</tbody>
      </table>
      <h4>Historial de pedidos</h4>
      <table class="detalle-ganancia-items">
        <thead><tr><th>Fecha</th><th>Productos</th><th>Total</th><th>Estado</th></tr></thead>
        <tbody>${filasPedidos}</tbody>
      </table>
    `;
    document.getElementById('modal-historial-cliente').classList.remove('hidden');
}

document.getElementById('btn-cerrar-historial-cliente').addEventListener('click', () => {
    document.getElementById('modal-historial-cliente').classList.add('hidden');
});

// Búsqueda en vivo
document.addEventListener('input', (e) => {
    if (e.target && e.target.id === 'filtro-cliente-busqueda') {
        paginaClientes = 1;
        cargarClientes();
    }
});

// Eventos de Subtabs (Todos / Por Mayor / Por Menor)
document.addEventListener('click', (e) => {
    if (e.target && e.target.classList.contains('subtab-btn-cliente')) {
        document.querySelectorAll('.subtab-btn-cliente').forEach(b => b.classList.remove('active'));
        e.target.classList.add('active');
        tipoClienteFiltro = e.target.dataset.subtipo;
        paginaClientes = 1;
        cargarClientes();
    }

    // Botón "+ Nuevo Pedido" desde la Agenda
    if (e.target && e.target.classList.contains('btn-pedido-cliente')) {
        const { dni, nombre, direccion, telefono, revendedor } = e.target.dataset;
        crearPedidoParaCliente(dni, nombre, direccion, telefono, revendedor === 'true');
    }

    // Botón "Marcar/Quitar revendedor" desde la Agenda
    if (e.target && e.target.classList.contains('btn-toggle-revendedor')) {
        const id = e.target.dataset.id;
        const actual = e.target.dataset.actual === 'true';

        fetch(`${API}/clientes/${id}/revendedor`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ es_revendedor: !actual }),
        }).then(() => cargarClientes());
    }
});

function crearPedidoParaCliente(dni, nombre, direccion, contacto, esRevendedor) {
    const modal = document.getElementById('modal-pedido');
    if (!modal) return;

    formPedido.reset();
    itemsContainer.innerHTML = '';
    itemsComboContainer.innerHTML = '';
    document.getElementById('label-destinatario').classList.add('hidden');
    document.getElementById('label-registrar-revendedor').classList.add('hidden');

    document.getElementById('pedido-dni').value = dni;
    document.getElementById('pedido-cliente').value = nombre;
    document.getElementById('pedido-direccion').value = direccion;
    document.getElementById('pedido-contacto').value = contacto;

    dniEsRevendedorActual = !!esRevendedor;
    document.getElementById('aviso-revendedor').classList.toggle('hidden', !dniEsRevendedorActual);

    modal.classList.remove('hidden');
}

// ---------- BÚSQUEDA GLOBAL ----------
let busquedaGlobalTimeout = null;

document.getElementById('busqueda-global').addEventListener('input', (e) => {
    clearTimeout(busquedaGlobalTimeout);
    const texto = e.target.value.trim();
    const resultados = document.getElementById('busqueda-global-resultados');

    if (texto.length < 2) {
        resultados.classList.add('hidden');
        resultados.innerHTML = '';
        return;
    }

    busquedaGlobalTimeout = setTimeout(async () => {
        try {
            const res = await fetch(`${API}/buscar?q=${encodeURIComponent(texto)}`);
            const { productos, clientes, sets, detalles } = await res.json();
            renderizarResultadosBusquedaGlobal(productos || [], clientes || [], sets || [], detalles || []);
        } catch (err) {
            console.error('Error en búsqueda global:', err);
        }
    }, 300);
});

function renderizarResultadosBusquedaGlobal(productos, clientes, sets, detalles) {
    const contenedor = document.getElementById('busqueda-global-resultados');

    if (productos.length === 0 && clientes.length === 0 && sets.length === 0 && detalles.length === 0) {
        contenedor.innerHTML = '<div class="busqueda-global-vacio">Sin resultados</div>';
        contenedor.classList.remove('hidden');
        return;
    }

    let html = '';

    if (productos.length > 0) {
        html += '<div class="busqueda-global-seccion">Productos</div>';
        html += productos.map(p => `
      <div class="busqueda-global-item" onclick="irAProductoDesdeBusqueda('${p.nombre.replace(/'/g, "\\'")}')">
        ${p.nombre} <span class="busqueda-global-detalle">${p.seccion || 'Sin sección'} · stock: ${p.stock_actual}</span>
      </div>
    `).join('');
    }

    if (detalles.length > 0) {
        html += '<div class="busqueda-global-seccion">Dañados</div>';
        html += detalles.map(d => `
      <div class="busqueda-global-item" onclick="irADetalleDesdeBusqueda('${d.producto_nombre.replace(/'/g, "\\'")}')">
        ${d.producto_nombre} <span class="busqueda-global-detalle">stock: ${d.cantidad} · ${formatearPrecio(d.precio_venta)}</span>
      </div>
    `).join('');
    }

    if (sets.length > 0) {
        html += '<div class="busqueda-global-seccion">Sets</div>';
        html += sets.map(s => `
      <div class="busqueda-global-item" onclick="irASetDesdeBusqueda('${s.nombre.replace(/'/g, "\\'")}')">
        ${s.nombre} <span class="busqueda-global-detalle">stock: ${s.stock_actual}</span>
      </div>
    `).join('');
    }

    if (clientes.length > 0) {
        html += '<div class="busqueda-global-seccion">Clientes</div>';
        html += clientes.map(c => `
      <div class="busqueda-global-item" onclick="irAClienteDesdeBusqueda('${c.nombre.replace(/'/g, "\\'")}')">
        ${c.nombre} <span class="busqueda-global-detalle">DNI: ${c.dni}</span>
      </div>
    `).join('');
    }

    contenedor.innerHTML = html;
    contenedor.classList.remove('hidden');
}

function cerrarBusquedaGlobal() {
    document.getElementById('busqueda-global-resultados').classList.add('hidden');
    document.getElementById('busqueda-global').value = '';
}

function irAProductoDesdeBusqueda(nombre) {
    document.querySelector('.tab-btn[data-tab="stock"]').click();
    document.getElementById('filtro-producto-busqueda').value = nombre;
    busquedaProductoActiva = nombre.toLowerCase();
    paginaProductos = 1;
    renderizarProductos();
    cerrarBusquedaGlobal();
}

function irADetalleDesdeBusqueda(nombre) {
    document.querySelector('.tab-btn[data-tab="stock"]').click();
    document.querySelector('.subtab-btn-stock[data-disponibilidad="con_detalle"]').click();
    document.getElementById('filtro-producto-busqueda').value = nombre;
    busquedaProductoActiva = nombre.toLowerCase();
    paginaProductos = 1;
    renderizarProductos();
    cerrarBusquedaGlobal();
}

function irASetDesdeBusqueda(nombre) {
    document.querySelector('.tab-btn[data-tab="combos"]').click();

    const inputSet = document.getElementById('filtro-set-busqueda');
    if (inputSet) {
        inputSet.value = nombre;
    }

    paginaSets = 1;
    renderizarSets();
    cerrarBusquedaGlobal();
}

function irAClienteDesdeBusqueda(nombre) {
    document.getElementById('filtro-cliente-busqueda').value = nombre;
    paginaClientes = 1;
    document.querySelector('.tab-btn[data-tab="clientes"]').click();
    cargarClientes();
    cerrarBusquedaGlobal();
}

document.addEventListener('click', (e) => {
    const contenedor = document.querySelector('.busqueda-global-contenedor');
    if (contenedor && !contenedor.contains(e.target)) {
        document.getElementById('busqueda-global-resultados').classList.add('hidden');
    }
});

// ============================================================
// COPIAS DE SEGURIDAD
// ============================================================
function fechaBackup(iso) {
    const [anio, mes, dia] = iso.split('-');
    return `${dia}/${mes}/${anio}`;
}

function tamanoBackup(bytes) {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toLocaleString('es-AR', { maximumFractionDigits: 1 })} KB`;
    return `${(bytes / 1024 / 1024).toLocaleString('es-AR', { maximumFractionDigits: 1 })} MB`;
}

function textoHaceBackup(ms) {
    const horas = Math.floor(ms / 3600000);
    if (horas < 1) return 'hace menos de 1 hora';
    if (horas < 24) return `hace ${horas} ${horas === 1 ? 'hora' : 'horas'}`;
    const dias = Math.floor(horas / 24);
    return `hace ${dias} ${dias === 1 ? 'día' : 'días'}`;
}

function actualizarEstadoBackups(data) {
    const aviso = document.getElementById('backups-estado');

    if (data.backups.length === 0) {
        aviso.className = 'aviso-backup alerta';
        aviso.textContent = 'Todavía no hay ninguna copia de seguridad.';
        return;
    }

    const ultima = data.backups[0]; // la lista viene con la más nueva primero
    const edadMs = Date.now() - ultima.creado_ms;

    if (edadMs > 36 * 3600000) {
        aviso.className = 'aviso-backup alerta';
        aviso.textContent = `¡Atención! La última copia es ${textoHaceBackup(edadMs)}. Tocá "Hacer copia ahora".`;
    } else {
        aviso.className = 'aviso-backup';
        aviso.textContent = `Copias al día. Última copia ${textoHaceBackup(edadMs)} (${fechaBackup(ultima.fecha)} a las ${ultima.hora}).`;
    }
}

async function cargarBackups() {
    const tbody = document.getElementById('tabla-backups');
    try {
        const res = await fetch('/api/backups');
        if (!res.ok) throw new Error('Error al cargar');
        const data = await res.json();

        actualizarEstadoBackups(data);
        document.getElementById('backups-info').textContent =
            `Se hace una copia automática cuando pasan más de ${data.cada_horas} horas desde la última, y se guardan las últimas ${data.maximo}. ` +
            `Podés descargar cualquiera para guardarla aparte.`;

        if (data.backups.length === 0) {
            tbody.innerHTML = '<tr><td colspan="4">Todavía no hay copias. Tocá "Hacer copia ahora".</td></tr>';
            return;
        }

        tbody.innerHTML = data.backups.map(b => `
            <tr>
                <td>${fechaBackup(b.fecha)}</td>
                <td>${b.hora}</td>
                <td>${tamanoBackup(b.tamano_bytes)}</td>
                <td>
                    <div class="acciones-cell">
                        <button class="btn-secundario" data-accion="descargar" data-nombre="${b.nombre}">Descargar</button>
                        <button class="btn-peligro" data-accion="restaurar" data-nombre="${b.nombre}" data-fecha="${b.fecha}" data-hora="${b.hora}">Restaurar</button>
                    </div>
                </td>
            </tr>
        `).join('');
    } catch (error) {
        tbody.innerHTML = '<tr><td colspan="4">Error al cargar las copias</td></tr>';
    }
}

async function hacerBackup() {
    const boton = document.getElementById('btn-hacer-backup');
    boton.disabled = true;
    boton.textContent = 'Haciendo copia...';

    try {
        const res = await fetch('/api/backups', { method: 'POST' });
        const data = await res.json();
        if (!res.ok) {
            alert(data.error || 'No se pudo hacer la copia');
        }
        cargarBackups();
    } catch (error) {
        alert('Error de conexión con el servidor');
    } finally {
        boton.disabled = false;
        boton.textContent = 'Hacer copia ahora';
    }
}

document.getElementById('btn-hacer-backup').addEventListener('click', hacerBackup);

// ---------- Restauración ----------
let backupARestaurar = null;
let restaurando = false;

function abrirModalRestaurar(nombre, fecha, hora) {
    backupARestaurar = nombre;
    document.querySelector('#restaurar-detalle strong').textContent =
        `Copia del ${fechaBackup(fecha)} a las ${hora}`;
    document.getElementById('restaurar-confirmacion').value = '';
    document.getElementById('btn-confirmar-restaurar').disabled = true;

    const error = document.getElementById('restaurar-error');
    error.classList.add('hidden');
    error.textContent = '';

    document.getElementById('modal-restaurar').classList.remove('hidden');
    document.getElementById('restaurar-confirmacion').focus();
}

function cerrarModalRestaurar() {
    if (restaurando) return;
    document.getElementById('modal-restaurar').classList.add('hidden');
    backupARestaurar = null;
}

async function confirmarRestaurar() {
    if (!backupARestaurar || restaurando) return;

    const botonConfirmar = document.getElementById('btn-confirmar-restaurar');
    const botonCancelar = document.getElementById('btn-cancelar-restaurar');
    const error = document.getElementById('restaurar-error');

    restaurando = true;
    botonConfirmar.disabled = true;
    botonCancelar.disabled = true;
    botonConfirmar.textContent = 'Restaurando... no cierres esta ventana';
    error.classList.add('hidden');

    try {
        const res = await fetch(`/api/backups/${encodeURIComponent(backupARestaurar)}/restaurar`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ confirmacion: document.getElementById('restaurar-confirmacion').value.trim() })
        });
        const data = await res.json();

        if (!res.ok) {
            error.textContent = data.error || 'No se pudo restaurar la copia';
            error.classList.remove('hidden');
            return;
        }

        alert(`Restauración completa.\n\nAntes de restaurar se guardó una copia del estado anterior (${data.copia_previa}).`);
        location.reload();
    } catch (e) {
        error.textContent = 'Error de conexión con el servidor';
        error.classList.remove('hidden');
    } finally {
        restaurando = false;
        botonCancelar.disabled = false;
        botonConfirmar.textContent = 'Restaurar';
        botonConfirmar.disabled = document.getElementById('restaurar-confirmacion').value.trim() !== 'RESTAURAR';
    }
}

document.getElementById('tabla-backups').addEventListener('click', (e) => {
    const boton = e.target.closest('button[data-accion]');
    if (!boton) return;

    if (boton.dataset.accion === 'descargar') {
        window.location.href = `/api/backups/${encodeURIComponent(boton.dataset.nombre)}/descargar`;
    } else if (boton.dataset.accion === 'restaurar') {
        abrirModalRestaurar(boton.dataset.nombre, boton.dataset.fecha, boton.dataset.hora);
    }
});

document.getElementById('restaurar-confirmacion').addEventListener('input', (e) => {
    document.getElementById('btn-confirmar-restaurar').disabled = e.target.value.trim() !== 'RESTAURAR';
});

document.getElementById('btn-cancelar-restaurar').addEventListener('click', cerrarModalRestaurar);
document.getElementById('btn-confirmar-restaurar').addEventListener('click', confirmarRestaurar);