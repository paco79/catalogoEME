const fs = require('fs');
const path = require('path');
const bcrypt = require('bcryptjs');
const Database = require('better-sqlite3');

const dataDir = path.join(__dirname, '..', 'data');
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

const dbPath = path.join(dataDir, 'app.db');
const db = new Database(dbPath);
db.pragma('journal_mode = WAL');

function initDb() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'client',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS products (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      code TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      description TEXT NOT NULL,
      email TEXT NOT NULL,
      active INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS warranty (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      title TEXT NOT NULL,
      body TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS contacts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      role TEXT NOT NULL,
      email TEXT NOT NULL,
      phone TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS resources (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      type TEXT NOT NULL,
      filename TEXT NOT NULL,
      original_name TEXT NOT NULL,
      mime_type TEXT NOT NULL,
      size INTEGER NOT NULL,
      access_role TEXT NOT NULL DEFAULT 'client',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS incidents (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      product_id INTEGER NOT NULL,
      subject TEXT NOT NULL,
      description TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'abierta',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id),
      FOREIGN KEY (product_id) REFERENCES products(id)
    );
  `);

  // migrate: ensure resources.access_role exists
  const columns = db.prepare("PRAGMA table_info(resources)").all();
  const hasAccessRole = columns.some((column) => column.name === 'access_role');
  if (!hasAccessRole) {
    db.exec("ALTER TABLE resources ADD COLUMN access_role TEXT NOT NULL DEFAULT 'client'");
  }
}

function seedDb() {
  const productCount = db.prepare('SELECT COUNT(*) as count FROM products').get().count;
  if (productCount === 0) {
    const products = [
      {
        code: 'F15',
        name: 'F15',
        description: 'Sistema F15 para automatizacion industrial con alta precision.',
        email: 'soporte-f15@eme.example'
      },
      {
        code: 'G2',
        name: 'G2',
        description: 'Equipo G2 para control de procesos y telemetria.',
        email: 'soporte-g2@eme.example'
      },
      {
        code: 'S30',
        name: 'S30',
        description: 'Solucion S30 para operaciones continuas y entornos exigentes.',
        email: 'soporte-s30@eme.example'
      },
      {
        code: 'W30',
        name: 'W30',
        description: 'Modulo W30 de eficiencia energetica y monitoreo remoto.',
        email: 'soporte-w30@eme.example'
      },
      {
        code: 'ROBOTS',
        name: 'Robots',
        description: 'Linea de robots colaborativos para lineas de produccion.',
        email: 'soporte-robots@eme.example'
      }
    ];

    const insertProduct = db.prepare(
      'INSERT INTO products (code, name, description, email, active) VALUES (@code, @name, @description, @email, 1)'
    );
    const insertMany = db.transaction((rows) => {
      rows.forEach((row) => insertProduct.run(row));
    });
    insertMany(products);
  }

  const warrantyRow = db.prepare('SELECT COUNT(*) as count FROM warranty').get().count;
  if (warrantyRow === 0) {
    db.prepare('INSERT INTO warranty (id, title, body) VALUES (1, ?, ?)').run(
      'Condiciones generales de garantia',
      'La garantia cubre defectos de fabricacion por 12 meses desde la fecha de compra. El cliente debe conservar comprobante de compra y numero de serie. La garantia no cubre danos por mal uso, modificaciones no autorizadas, instalacion incorrecta o desgaste normal. Para gestionar una incidencia, registre su solicitud con el numero de serie, fecha de compra y descripcion del problema. EM&E evaluara la incidencia y determinara reparacion, reemplazo o solucion equivalente.'
    );
  }

  const contactsCount = db.prepare('SELECT COUNT(*) as count FROM contacts').get().count;
  if (contactsCount === 0) {
    const contacts = [
      {
        name: 'Maria Lopez',
        role: 'Ventas Industriales',
        email: 'ventas@eme.example',
        phone: '+34 900 111 222'
      },
      {
        name: 'Javier Ruiz',
        role: 'Soporte Tecnico',
        email: 'soporte@eme.example',
        phone: '+34 900 333 444'
      },
      {
        name: 'Ana Torres',
        role: 'Postventa',
        email: 'postventa@eme.example',
        phone: '+34 900 555 666'
      }
    ];

    const insertContact = db.prepare(
      'INSERT INTO contacts (name, role, email, phone) VALUES (@name, @role, @email, @phone)'
    );
    const insertMany = db.transaction((rows) => {
      rows.forEach((row) => insertContact.run(row));
    });
    insertMany(contacts);
  }

  const userCount = db.prepare('SELECT COUNT(*) as count FROM users').get().count;
  if (userCount === 0) {
    const defaultPassword = process.env.DEFAULT_PASSWORD || 'ChangeMe123!';
    const passwordHash = bcrypt.hashSync(defaultPassword, 10);

    const adminEmail = process.env.ADMIN_EMAIL || 'admin@eme.example';
    const adminName = process.env.ADMIN_NAME || 'Admin EM&E';

    const users = [
      { name: adminName, email: adminEmail, password_hash: passwordHash, role: 'admin' },
      { name: 'Soporte Demo', email: 'soporte@eme.example', password_hash: passwordHash, role: 'support' },
      { name: 'Ventas Demo', email: 'ventas@eme.example', password_hash: passwordHash, role: 'sales' },
      { name: 'Cliente Demo 1', email: 'cliente1@eme.example', password_hash: passwordHash, role: 'client' },
      { name: 'Cliente Demo 2', email: 'cliente2@eme.example', password_hash: passwordHash, role: 'client' }
    ];

    const insertUser = db.prepare(
      'INSERT INTO users (name, email, password_hash, role) VALUES (@name, @email, @password_hash, @role)'
    );
    const insertMany = db.transaction((rows) => {
      rows.forEach((row) => insertUser.run(row));
    });
    insertMany(users);
  }
}

module.exports = {
  db,
  initDb,
  seedDb
};
