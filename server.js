const express = require('express');
const mysql   = require('mysql2/promise');
const cors    = require('cors');
const path    = require('path');

const app = express();
app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// ── Conexión MySQL ────────────────────────────────────────────────────────────
// Railway inyecta estas variables automáticamente si usas su MySQL plugin.
// Si usas tu propio MySQL, cámbilas en el panel de variables de entorno.
const pool = mysql.createPool({
  host:     process.env.MYSQLHOST     || process.env.DB_HOST     || 'localhost',
  port:     process.env.MYSQLPORT     || process.env.DB_PORT     || 3306,
  user:     process.env.MYSQLUSER     || process.env.DB_USER     || 'root',
  password: process.env.MYSQLPASSWORD || process.env.DB_PASSWORD || '',
  database: process.env.MYSQLDATABASE || process.env.DB_NAME     || 'servicio_tecnico',
  waitForConnections: true,
  connectionLimit: 10,
});

// ── Crear tabla si no existe ──────────────────────────────────────────────────
async function initDB() {
  const conn = await pool.getConnection();
  await conn.execute(`
    CREATE TABLE IF NOT EXISTS ordenes (
      id            INT AUTO_INCREMENT PRIMARY KEY,
      no_orden      VARCHAR(10)  NOT NULL UNIQUE,
      fecha         VARCHAR(20),
      nombre        VARCHAR(150) NOT NULL,
      cedula        VARCHAR(30),
      telefono      VARCHAR(30),
      ciudad        VARCHAR(80),
      departamento  VARCHAR(80),
      equipo        VARCHAR(50),
      marca         VARCHAR(80),
      modelo        VARCHAR(80),
      serial        VARCHAR(100),
      cpu           VARCHAR(80),
      ram           VARCHAR(40),
      hdd           VARCHAR(40),
      ssd           VARCHAR(40),
      accesorios    TEXT,
      diagnostico   TEXT,
      solucion      TEXT,
      observaciones TEXT,
      entrega       VARCHAR(20),
      costo         VARCHAR(30),
      estado        VARCHAR(30) DEFAULT 'Pendiente',
      creado_en     TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      actualizado_en TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
    )
  `);
  conn.release();
  console.log('✓ Tabla "ordenes" lista.');
}

// ── Rutas API ─────────────────────────────────────────────────────────────────

// GET /api/ordenes — listar todas
app.get('/api/ordenes', async (req, res) => {
  try {
    const [rows] = await pool.execute(
      'SELECT * FROM ordenes ORDER BY id DESC'
    );
    res.json(rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Error al obtener órdenes.' });
  }
});

// POST /api/ordenes — crear nueva
app.post('/api/ordenes', async (req, res) => {
  try {
    const o = req.body;

    // Calcular próximo número de orden
    const [[{ max_no }]] = await pool.execute(
      'SELECT COALESCE(MAX(CAST(no_orden AS UNSIGNED)), 0) AS max_no FROM ordenes'
    );
    const no_orden = String(Number(max_no) + 1).padStart(4, '0');

    const fecha = new Date().toLocaleDateString('es-CO', {
      day: '2-digit', month: '2-digit', year: 'numeric'
    });

    await pool.execute(`
      INSERT INTO ordenes
        (no_orden, fecha, nombre, cedula, telefono, ciudad, departamento,
         equipo, marca, modelo, serial, cpu, ram, hdd, ssd,
         accesorios, diagnostico, solucion, observaciones, entrega, costo, estado)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      [
        no_orden, fecha,
        o.nombre||'', o.cedula||'', o.telefono||'', o.ciudad||'', o.departamento||'',
        o.equipo||'', o.marca||'', o.modelo||'', o.serial||'',
        o.cpu||'', o.ram||'', o.hdd||'', o.ssd||'',
        o.accesorios||'', o.diagnostico||'', o.solucion||'',
        o.observaciones||'', o.entrega||'', o.costo||'',
        o.estado||'Pendiente'
      ]
    );

    const [[nueva]] = await pool.execute(
      'SELECT * FROM ordenes WHERE no_orden = ?', [no_orden]
    );
    res.status(201).json(nueva);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Error al crear la orden.' });
  }
});

// PUT /api/ordenes/:id — actualizar
app.put('/api/ordenes/:id', async (req, res) => {
  try {
    const o = req.body;
    await pool.execute(`
      UPDATE ordenes SET
        estado=?, costo=?, diagnostico=?, solucion=?, observaciones=?, entrega=?
      WHERE id=?`,
      [o.estado||'Pendiente', o.costo||'', o.diagnostico||'',
       o.solucion||'', o.observaciones||'', o.entrega||'',
       req.params.id]
    );
    const [[updated]] = await pool.execute(
      'SELECT * FROM ordenes WHERE id = ?', [req.params.id]
    );
    res.json(updated);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Error al actualizar la orden.' });
  }
});

// DELETE /api/ordenes/:id — eliminar
app.delete('/api/ordenes/:id', async (req, res) => {
  try {
    await pool.execute('DELETE FROM ordenes WHERE id = ?', [req.params.id]);
    res.json({ ok: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Error al eliminar la orden.' });
  }
});

// ── Arrancar ──────────────────────────────────────────────────────────────────
const PORT = process.env.PORT || 3000;
initDB()
  .then(() => {
    app.listen(PORT, () => console.log(`✓ Servidor corriendo en puerto ${PORT}`));
  })
  .catch(err => {
    console.error('✗ No se pudo conectar a MySQL:', err.message);
    process.exit(1);
  });
