const API_BASE = (window.EME_CONFIG && window.EME_CONFIG.API_BASE) || 'http://localhost:4000';

const state = {
  token: localStorage.getItem('eme_token') || null,
  user: JSON.parse(localStorage.getItem('eme_user') || 'null')
};

const productList = document.getElementById('product-list');
const contactList = document.getElementById('contact-list');
const warrantyBox = document.getElementById('warranty');
const resourceList = document.getElementById('resource-list');
const incidentList = document.getElementById('incident-list');
const incidentProduct = document.getElementById('incident-product');
const loginInfo = document.getElementById('login-info');
const adminSection = document.getElementById('admin');
const resourceForm = document.getElementById('resource-form');
const contactAdminList = document.getElementById('contact-admin-list');
const userAdminList = document.getElementById('user-admin-list');
const warrantyForm = document.getElementById('warranty-form');


function setAuth(token, user) {
  state.token = token;
  state.user = user;
  if (token) {
    localStorage.setItem('eme_token', token);
    localStorage.setItem('eme_user', JSON.stringify(user));
  } else {
    localStorage.removeItem('eme_token');
    localStorage.removeItem('eme_user');
  }
  renderAuthState();
}

function renderAuthState() {
  if (state.user) {
    loginInfo.textContent = `Sesion activa: ${state.user.name} (${state.user.role})`;
    adminSection.classList.toggle('hidden', state.user.role !== 'admin');
    resourceForm.classList.toggle('hidden', state.user.role !== 'admin');
  } else {
    loginInfo.textContent = 'Sesion no iniciada.';
    adminSection.classList.add('hidden');
    resourceForm.classList.add('hidden');
  }
}

async function api(path, options = {}) {
  const headers = options.headers || {};
  if (!(options.body instanceof FormData)) {
    headers['Content-Type'] = 'application/json';
  }
  if (state.token) {
    headers.Authorization = `Bearer ${state.token}`;
  }
  const response = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers
  });
  if (!response.ok) {
    const message = await response.json().catch(() => ({}));
    throw new Error(message.error || 'Error en la solicitud');
  }
  return response.json();
}

async function loadProducts() {
  try {
    const data = await api('/api/products', { headers: {} });
    productList.innerHTML = data.products
      .map(
        (product) => `
          <article class="card">
            <h3>${product.name}</h3>
            <p>${product.description}</p>
            <a class="btn ghost" href="mailto:${product.email}?subject=Consulta%20${encodeURIComponent(
              product.code
            )}">Contactar ${product.code}</a>
          </article>
        `
      )
      .join('');

    incidentProduct.innerHTML = data.products
      .map((product) => `<option value="${product.id}">${product.name}</option>`)
      .join('');
  } catch (err) {
    productList.innerHTML = `<p>No se pudo cargar el catalogo. ${err.message}</p>`;
  }
}

async function loadWarranty() {
  try {
    const data = await api('/api/warranty', { headers: {} });
    warrantyBox.innerHTML = `
      <h3>${data.warranty.title}</h3>
      <p>${data.warranty.body}</p>
    `;
    warrantyForm.title.value = data.warranty.title;
    warrantyForm.body.value = data.warranty.body;
  } catch (err) {
    warrantyBox.textContent = 'No se pudo cargar la garantia.';
  }
}

async function loadContacts() {
  try {
    const data = await api('/api/contacts', { headers: {} });
    contactList.innerHTML = data.contacts
      .map(
        (contact) => `
          <article class="card">
            <h3>${contact.name}</h3>
            <p>${contact.role}</p>
            <p><strong>Email:</strong> ${contact.email}</p>
            <p><strong>Telefono:</strong> ${contact.phone}</p>
          </article>
        `
      )
      .join('');

    if (state.user?.role === 'admin') {
      contactAdminList.innerHTML = data.contacts
        .map(
          (contact) => `
            <div class="card">
              <h3>${contact.name}</h3>
              <p class="small">${contact.role}</p>
              <p class="small">${contact.email}</p>
              <p class="small">${contact.phone}</p>
              <div class="inline-actions">
                <button class="btn ghost" data-contact-edit="${contact.id}">Editar</button>
                <button class="btn ghost" data-contact-delete="${contact.id}">Borrar</button>
              </div>
            </div>
          `
        )
        .join('');

      contactAdminList.querySelectorAll('[data-contact-edit]').forEach((button) => {
        button.addEventListener('click', () => editContact(button.dataset.contactEdit, data.contacts));
      });
      contactAdminList.querySelectorAll('[data-contact-delete]').forEach((button) => {
        button.addEventListener('click', () => deleteContact(button.dataset.contactDelete));
      });
    }
  } catch (err) {
    contactList.innerHTML = '<p>No se pudieron cargar los contactos.</p>';
  }
}

async function loadResources() {
  if (!state.token) {
    resourceList.innerHTML = '<p>Inicia sesion para ver recursos privados.</p>';
    return;
  }
  try {
    const data = await api('/api/resources');
    if (data.resources.length === 0) {
      resourceList.innerHTML = '<p>No hay recursos subidos.</p>';
      return;
    }
    resourceList.innerHTML = data.resources
      .map(
        (resource) => `
          <div class="card">
            <h3>${resource.title}</h3>
            <p>Tipo: ${resource.type}</p>
            <p>Acceso: ${resource.access_role}</p>
            <p>Archivo: ${resource.original_name}</p>
            <div class="inline-actions">
              <button class="btn ghost" data-download="${resource.id}">Descargar</button>
              ${state.user?.role === 'admin' ? `<button class="btn ghost" data-resource-delete="${resource.id}">Borrar</button>` : ''}
            </div>
          </div>
        `
      )
      .join('');
    resourceList.querySelectorAll('[data-download]').forEach((button) => {
      button.addEventListener('click', () => downloadResource(button.dataset.download));
    });
    resourceList.querySelectorAll('[data-resource-delete]').forEach((button) => {
      button.addEventListener('click', () => deleteResource(button.dataset.resourceDelete));
    });
  } catch (err) {
    resourceList.innerHTML = `<p>Error cargando recursos: ${err.message}</p>`;
  }
}

async function deleteResource(id) {
  if (!confirm('Eliminar recurso?')) {
    return;
  }
  try {
    await api(`/api/resources/${id}`, { method: 'DELETE' });
    loadResources();
  } catch (err) {
    alert(err.message);
  }
}

async function downloadResource(id) {
  const response = await fetch(`${API_BASE}/api/resources/${id}/download`, {
    headers: {
      Authorization: `Bearer ${state.token}`
    }
  });
  if (!response.ok) {
    alert('No se pudo descargar el recurso.');
    return;
  }
  const blob = await response.blob();
  const url = window.URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = '';
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.URL.revokeObjectURL(url);
}

async function loadIncidents() {
  if (!state.token) {
    incidentList.innerHTML = '<p>Inicia sesion para ver incidencias.</p>';
    return;
  }
  try {
    const data = await api('/api/incidents');
    if (data.incidents.length === 0) {
      incidentList.innerHTML = '<p>No hay incidencias registradas.</p>';
      return;
    }
    incidentList.innerHTML = data.incidents
      .map(
        (incident) => `
          <div class="card">
            <h3>${incident.subject}</h3>
            <p><strong>Producto:</strong> ${incident.product_code}</p>
            <p><strong>Cliente:</strong> ${incident.user_name}</p>
            <p><strong>Estado:</strong> ${incident.status}</p>
            <p>${incident.description}</p>
          </div>
        `
      )
      .join('');
  } catch (err) {
    incidentList.innerHTML = `<p>Error cargando incidencias: ${err.message}</p>`;
  }
}

async function loadUsers() {
  if (state.user?.role !== 'admin') {
    return;
  }
  try {
    const data = await api('/api/users');
    userAdminList.innerHTML = data.users
      .map(
        (user) => `
          <div class="card">
            <h3>${user.name}</h3>
            <p class="small">${user.email}</p>
            <p class="small">Rol: ${user.role}</p>
            <div class="inline-actions">
              <button class="btn ghost" data-user-role="${user.id}">Cambiar rol</button>
              <button class="btn ghost" data-user-reset="${user.id}">Reset password</button>
            </div>
          </div>
        `
      )
      .join('');

    userAdminList.querySelectorAll('[data-user-role]').forEach((button) => {
      button.addEventListener('click', () => toggleUserRole(button.dataset.userRole, data.users));
    });
    userAdminList.querySelectorAll('[data-user-reset]').forEach((button) => {
      button.addEventListener('click', () => resetUserPassword(button.dataset.userReset));
    });
  } catch (err) {
    userAdminList.innerHTML = `<p>Error cargando usuarios: ${err.message}</p>`;
  }
}

async function toggleUserRole(id, users) {
  const user = users.find((u) => String(u.id) === String(id));
  if (!user) {
    return;
  }
  const newRole = user.role === 'admin' ? 'client' : 'admin';
  if (!confirm(`Cambiar rol de ${user.email} a ${newRole}?`)) {
    return;
  }
  try {
    await api(`/api/users/${id}`, {
      method: 'PUT',
      body: JSON.stringify({ name: user.name, email: user.email, role: newRole })
    });
    loadUsers();
  } catch (err) {
    alert(err.message);
  }
}

async function resetUserPassword(id) {
  const password = prompt('Nuevo password:');
  if (!password) {
    return;
  }
  try {
    await api(`/api/users/${id}/reset-password`, {
      method: 'POST',
      body: JSON.stringify({ password })
    });
    alert('Password actualizado.');
  } catch (err) {
    alert(err.message);
  }
}

async function editContact(id, contacts) {
  const contact = contacts.find((c) => String(c.id) === String(id));
  if (!contact) {
    return;
  }
  const name = prompt('Nombre:', contact.name);
  if (!name) {
    return;
  }
  const role = prompt('Rol:', contact.role);
  if (!role) {
    return;
  }
  const email = prompt('Email:', contact.email);
  if (!email) {
    return;
  }
  const phone = prompt('Telefono:', contact.phone);
  if (!phone) {
    return;
  }
  try {
    await api(`/api/contacts/${id}`, {
      method: 'PUT',
      body: JSON.stringify({ name, role, email, phone })
    });
    loadContacts();
  } catch (err) {
    alert(err.message);
  }
}

async function deleteContact(id) {
  if (!confirm('Eliminar contacto?')) {
    return;
  }
  try {
    await api(`/api/contacts/${id}`, { method: 'DELETE' });
    loadContacts();
  } catch (err) {
    alert(err.message);
  }
}


document.getElementById('login-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const form = event.target;
  const payload = {
    email: form.email.value.trim(),
    password: form.password.value.trim()
  };
  try {
    const data = await api('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload)
    });
    setAuth(data.token, data.user);
    await Promise.all([loadResources(), loadIncidents(), loadContacts(), loadUsers()]);
  } catch (err) {
    alert(err.message);
  }
});

document.getElementById('logout-btn').addEventListener('click', () => {
  setAuth(null, null);
  loadResources();
  loadIncidents();
});

resourceForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  const form = event.target;
  const formData = new FormData(form);
  try {
    await api('/api/resources', {
      method: 'POST',
      body: formData
    });
    form.reset();
    loadResources();
  } catch (err) {
    alert(err.message);
  }
});

document.getElementById('incident-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  if (!state.token) {
    alert('Debes iniciar sesion para enviar una incidencia.');
    return;
  }
  const form = event.target;
  const payload = {
    product_id: form.product_id.value,
    subject: form.subject.value.trim(),
    description: form.description.value.trim()
  };
  try {
    await api('/api/incidents', {
      method: 'POST',
      body: JSON.stringify(payload)
    });
    form.reset();
    loadIncidents();
  } catch (err) {
    alert(err.message);
  }
});

document.getElementById('product-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const form = event.target;
  const payload = {
    code: form.code.value.trim(),
    name: form.name.value.trim(),
    email: form.email.value.trim(),
    description: form.description.value.trim(),
    active: true
  };
  try {
    await api('/api/products', {
      method: 'POST',
      body: JSON.stringify(payload)
    });
    form.reset();
    loadProducts();
  } catch (err) {
    alert(err.message);
  }
});

document.getElementById('contact-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const form = event.target;
  const payload = {
    name: form.name.value.trim(),
    role: form.role.value.trim(),
    email: form.email.value.trim(),
    phone: form.phone.value.trim()
  };
  try {
    await api('/api/contacts', {
      method: 'POST',
      body: JSON.stringify(payload)
    });
    form.reset();
    loadContacts();
  } catch (err) {
    alert(err.message);
  }
});

warrantyForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  const payload = {
    title: warrantyForm.title.value.trim(),
    body: warrantyForm.body.value.trim()
  };
  try {
    await api('/api/warranty', {
      method: 'PUT',
      body: JSON.stringify(payload)
    });
    loadWarranty();
  } catch (err) {
    alert(err.message);
  }
});

document.getElementById('user-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const form = event.target;
  const payload = {
    name: form.name.value.trim(),
    email: form.email.value.trim(),
    password: form.password.value.trim(),
    role: form.role.value
  };
  try {
    await api('/api/users', {
      method: 'POST',
      body: JSON.stringify(payload)
    });
    form.reset();
    alert('Usuario creado.');
    loadUsers();
  } catch (err) {
    alert(err.message);
  }
});

renderAuthState();
loadProducts();
loadWarranty();
loadContacts();
loadResources();
loadIncidents();
loadUsers();
