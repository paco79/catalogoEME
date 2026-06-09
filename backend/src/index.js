require('dotenv').config();

const express = require('express');
const cors = require('cors');
const path = require('path');
const fs = require('fs');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const multer = require('multer');
const QRCode = require('qrcode');

const { db, initDb, seedDb } = require('./db');

const app = express();
const port = process.env.PORT || 4000;
const jwtSecret = process.env.JWT_SECRET || 'change_this_secret';
const frontendOrigin = process.env.FRONTEND_ORIGIN || 'http://localhost:5173';

initDb();
seedDb();

app.use(cors({
  origin: frontendOrigin === '*' ? true : frontendOrigin,
  credentials: true
}));
app.use(express.json({ limit: '2mb' }));

const privateDir = path.join(__dirname, '..', 'private_uploads');
if (!fs.existsSync(privateDir)) {
  fs.mkdirSync(privateDir, { recursive: true });
}

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, privateDir);
  },
  filename: (req, file, cb) => {
    const safeName = `${Date.now()}-${file.originalname.replace(/[^a-zA-Z0-9_.-]/g, '_')}`;
    cb(null, safeName);
  }
});

const upload = multer({ storage });

function signToken(user) {
  return jwt.sign(
    { id: user.id, role: user.role, email: user.email, name: user.name },
    jwtSecret,
    { expiresIn: '8h' }
  );
}

function authRequired(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) {
    return res.status(401).json({ error: 'No autenticado' });
  }
  try {
    req.user = jwt.verify(token, jwtSecret);
    return next();
  } catch (err) {
    return res.status(401).json({ error: 'Token invalido' });
  }
}

const roleRank = {
  client: 1,
  sales: 2,
  support: 3,
  admin: 4
};

const allowedRoles = Object.keys(roleRank);

function adminRequired(req, res, next) {
  if (req.user?.role !== 'admin') {
    return res.status(403).json({ error: 'Permisos insuficientes' });
  }
  return next();
}

function supportOrAdminRequired(req, res, next) {
  if (!['admin', 'support'].includes(req.user?.role)) {
    return res.status(403).json({ error: 'Permisos insuficientes' });
  }
  return next();
}

function hasAccess(userRole, resourceRole) {
  return (roleRank[userRole] || 0) >= (roleRank[resourceRole] || 0);
}

app.get('/api/health', (req, res) => {
  res.json({ ok: true });
});

app.get('/api/qr', async (req, res) => {
  const url = (req.query.url || '').toString().trim();
  if (!url) {
    return res.status(400).json({ error: 'URL requerida' });
  }
  if (url.length > 2048) {
    return res.status(400).json({ error: 'URL demasiado larga' });
  }
  try {
    const dataUrl = await QRCode.toDataURL(url, { width: 200, margin: 1 });
    res.json({ dataUrl });
  } catch (err) {
    res.status(500).json({ error: 'No se pudo generar el QR' });
  }
});

app.post('/api/auth/login', (req, res) => {
  const { email, password } = req.body || {};
  if (!email || !password) {
    return res.status(400).json({ error: 'Email y password son obligatorios' });
  }
  const user = db.prepare('SELECT * FROM users WHERE email = ?').get(email);
  if (!user) {
    return res.status(401).json({ error: 'Credenciales invalidas' });
  }
  const valid = bcrypt.compareSync(password, user.password_hash);
  if (!valid) {
    return res.status(401).json({ error: 'Credenciales invalidas' });
  }
  const token = signToken(user);
  res.json({
    token,
    user: { id: user.id, name: user.name, email: user.email, role: user.role }
  });
});

app.get('/api/me', authRequired, (req, res) => {
  res.json({ user: req.user });
});

app.get('/api/products', (req, res) => {
  const products = db
    .prepare('SELECT id, code, name, description, email, active FROM products WHERE active = 1 ORDER BY name')
    .all();
  res.json({ products });
});

app.post('/api/products', authRequired, adminRequired, (req, res) => {
  const { code, name, description, email, active } = req.body || {};
  if (!code || !name || !description || !email) {
    return res.status(400).json({ error: 'Campos incompletos' });
  }
  try {
    const result = db.prepare(
      'INSERT INTO products (code, name, description, email, active) VALUES (?, ?, ?, ?, ?)'
    ).run(code, name, description, email, active ? 1 : 0);
    res.status(201).json({ id: result.lastInsertRowid });
  } catch (err) {
    res.status(400).json({ error: 'No se pudo crear el producto' });
  }
});

app.put('/api/products/:id', authRequired, adminRequired, (req, res) => {
  const { id } = req.params;
  const { code, name, description, email, active } = req.body || {};
  db.prepare(
    'UPDATE products SET code = ?, name = ?, description = ?, email = ?, active = ? WHERE id = ?'
  ).run(code, name, description, email, active ? 1 : 0, id);
  res.json({ ok: true });
});

app.delete('/api/products/:id', authRequired, adminRequired, (req, res) => {
  const { id } = req.params;
  db.prepare('UPDATE products SET active = 0 WHERE id = ?').run(id);
  res.json({ ok: true });
});

app.get('/api/warranty', (req, res) => {
  const warranty = db.prepare('SELECT id, title, body FROM warranty WHERE id = 1').get();
  res.json({ warranty });
});

app.put('/api/warranty', authRequired, adminRequired, (req, res) => {
  const { title, body } = req.body || {};
  if (!title || !body) {
    return res.status(400).json({ error: 'Campos incompletos' });
  }
  db.prepare('UPDATE warranty SET title = ?, body = ? WHERE id = 1').run(title, body);
  res.json({ ok: true });
});

app.get('/api/contacts', (req, res) => {
  const contacts = db.prepare('SELECT id, name, role, email, phone FROM contacts ORDER BY name').all();
  res.json({ contacts });
});

app.post('/api/contacts', authRequired, adminRequired, (req, res) => {
  const { name, role, email, phone } = req.body || {};
  if (!name || !role || !email || !phone) {
    return res.status(400).json({ error: 'Campos incompletos' });
  }
  const result = db.prepare(
    'INSERT INTO contacts (name, role, email, phone) VALUES (?, ?, ?, ?)'
  ).run(name, role, email, phone);
  res.status(201).json({ id: result.lastInsertRowid });
});

app.put('/api/contacts/:id', authRequired, adminRequired, (req, res) => {
  const { id } = req.params;
  const { name, role, email, phone } = req.body || {};
  if (!name || !role || !email || !phone) {
    return res.status(400).json({ error: 'Campos incompletos' });
  }
  db.prepare(
    'UPDATE contacts SET name = ?, role = ?, email = ?, phone = ? WHERE id = ?'
  ).run(name, role, email, phone, id);
  res.json({ ok: true });
});

app.delete('/api/contacts/:id', authRequired, adminRequired, (req, res) => {
  const { id } = req.params;
  db.prepare('DELETE FROM contacts WHERE id = ?').run(id);
  res.json({ ok: true });
});

app.get('/api/resources', authRequired, (req, res) => {
  const resources = db.prepare(
    'SELECT id, title, type, original_name, mime_type, size, access_role, created_at FROM resources ORDER BY created_at DESC'
  ).all();
  const filtered = resources.filter((resource) => hasAccess(req.user.role, resource.access_role));
  res.json({ resources: filtered });
});

app.post('/api/resources', authRequired, adminRequired, upload.single('file'), (req, res) => {
  const { title, type, access_role } = req.body || {};
  if (!title || !type || !req.file) {
    return res.status(400).json({ error: 'Campos incompletos' });
  }
  const file = req.file;
  const role = allowedRoles.includes(access_role) ? access_role : 'client';
  const result = db.prepare(
    'INSERT INTO resources (title, type, filename, original_name, mime_type, size, access_role) VALUES (?, ?, ?, ?, ?, ?, ?)'
  ).run(title, type, file.filename, file.originalname, file.mimetype, file.size, role);

  res.status(201).json({ id: result.lastInsertRowid });
});

app.delete('/api/resources/:id', authRequired, adminRequired, (req, res) => {
  const { id } = req.params;
  const resource = db.prepare('SELECT * FROM resources WHERE id = ?').get(id);
  if (!resource) {
    return res.status(404).json({ error: 'Recurso no encontrado' });
  }
  const filePath = path.join(privateDir, resource.filename);
  if (fs.existsSync(filePath)) {
    fs.unlinkSync(filePath);
  }
  db.prepare('DELETE FROM resources WHERE id = ?').run(id);
  res.json({ ok: true });
});

app.get('/api/resources/:id/download', authRequired, (req, res) => {
  const { id } = req.params;
  const resource = db.prepare('SELECT * FROM resources WHERE id = ?').get(id);
  if (!resource) {
    return res.status(404).json({ error: 'Recurso no encontrado' });
  }
  if (!hasAccess(req.user.role, resource.access_role)) {
    return res.status(403).json({ error: 'Sin acceso a este recurso' });
  }
  const filePath = path.join(privateDir, resource.filename);
  if (!fs.existsSync(filePath)) {
    return res.status(404).json({ error: 'Archivo no disponible' });
  }
  res.download(filePath, resource.original_name);
});

app.post('/api/incidents', authRequired, (req, res) => {
  const { product_id, subject, description } = req.body || {};
  if (!product_id || !subject || !description) {
    return res.status(400).json({ error: 'Campos incompletos' });
  }
  const result = db.prepare(
    'INSERT INTO incidents (user_id, product_id, subject, description) VALUES (?, ?, ?, ?)'
  ).run(req.user.id, product_id, subject, description);
  res.status(201).json({ id: result.lastInsertRowid });
});

app.get('/api/incidents', authRequired, (req, res) => {
  const isManager = ['admin', 'support'].includes(req.user.role);
  const query = isManager
    ? 'SELECT incidents.*, users.name as user_name, products.code as product_code FROM incidents JOIN users ON incidents.user_id = users.id JOIN products ON incidents.product_id = products.id ORDER BY incidents.created_at DESC'
    : 'SELECT incidents.*, users.name as user_name, products.code as product_code FROM incidents JOIN users ON incidents.user_id = users.id JOIN products ON incidents.product_id = products.id WHERE incidents.user_id = ? ORDER BY incidents.created_at DESC';

  const incidents = isManager
    ? db.prepare(query).all()
    : db.prepare(query).all(req.user.id);

  res.json({ incidents });
});

app.patch('/api/incidents/:id', authRequired, supportOrAdminRequired, (req, res) => {
  const { id } = req.params;
  const { status } = req.body || {};
  if (!status) {
    return res.status(400).json({ error: 'Estado requerido' });
  }
  db.prepare('UPDATE incidents SET status = ? WHERE id = ?').run(status, id);
  res.json({ ok: true });
});

app.post('/api/users', authRequired, adminRequired, (req, res) => {
  const { name, email, password, role } = req.body || {};
  if (!name || !email || !password) {
    return res.status(400).json({ error: 'Campos incompletos' });
  }
  if (role && !allowedRoles.includes(role)) {
    return res.status(400).json({ error: 'Rol invalido' });
  }
  const passwordHash = bcrypt.hashSync(password, 10);
  try {
    const result = db.prepare(
      'INSERT INTO users (name, email, password_hash, role) VALUES (?, ?, ?, ?)'
    ).run(name, email, passwordHash, role || 'client');
    res.status(201).json({ id: result.lastInsertRowid });
  } catch (err) {
    res.status(400).json({ error: 'No se pudo crear el usuario' });
  }
});

app.get('/api/users', authRequired, adminRequired, (req, res) => {
  const users = db.prepare('SELECT id, name, email, role, created_at FROM users ORDER BY created_at DESC').all();
  res.json({ users });
});

app.put('/api/users/:id', authRequired, adminRequired, (req, res) => {
  const { id } = req.params;
  const { name, email, role } = req.body || {};
  if (!name || !email || !role) {
    return res.status(400).json({ error: 'Campos incompletos' });
  }
  if (!allowedRoles.includes(role)) {
    return res.status(400).json({ error: 'Rol invalido' });
  }
  db.prepare('UPDATE users SET name = ?, email = ?, role = ? WHERE id = ?').run(name, email, role, id);
  res.json({ ok: true });
});

app.post('/api/users/:id/reset-password', authRequired, adminRequired, (req, res) => {
  const { id } = req.params;
  const { password } = req.body || {};
  if (!password) {
    return res.status(400).json({ error: 'Password requerido' });
  }
  const passwordHash = bcrypt.hashSync(password, 10);
  db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(passwordHash, id);
  res.json({ ok: true });
});

if (process.env.SERVE_FRONTEND === 'true') {
  const frontendDir = path.join(__dirname, '..', '..', 'frontend');
  app.use(express.static(frontendDir));
  app.get('*', (req, res) => {
    res.sendFile(path.join(frontendDir, 'index.html'));
  });
}

app.listen(port, () => {
  console.log(`Backend escuchando en http://localhost:${port}`);
});
