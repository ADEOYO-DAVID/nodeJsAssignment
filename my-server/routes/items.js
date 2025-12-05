const url = require('url');
const { readItems, writeItems } = require('../utils/storage');

function parseJSONBody(req) {
  return new Promise((resolve, reject) => {
    let body = '';
    req.on('data', chunk => {
      body += chunk;
      if (body.length > 1e6) {
        req.connection.destroy();
        reject(new Error('Payload too large'));
      }
    });
    req.on('end', () => {
      if (!body) return resolve({});
      try {
        const parsed = JSON.parse(body);
        resolve(parsed);
      } catch (err) {
        reject(new Error('Invalid JSON'));
      }
    });
    req.on('error', reject);
  });
}

function validateItemInput(input, partial = false) {
  const errors = [];
  if (!partial || input.hasOwnProperty('name')) {
    if (typeof input.name !== 'string' || input.name.trim() === '') {
      errors.push('name is required and must be a non-empty string');
    }
  }
  if (!partial || input.hasOwnProperty('price')) {
    if (typeof input.price !== 'number' || Number.isNaN(input.price) || input.price < 0) {
      errors.push('price is required and must be a non-negative number');
    }
  }
  if (!partial || input.hasOwnProperty('size')) {
    const allowed = ['s','m','l','small','medium','large'];
    if (typeof input.size !== 'string' || !allowed.includes(input.size.toLowerCase())) {
      errors.push('size is required and must be one of: s, m, l (or small, medium, large)');
    }
  }
  return errors;
}

function jsonResponse(res, statusCode, payload) {
  res.writeHead(statusCode, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(payload));
}

function generateId() {
  return `${Date.now().toString(36)}-${Math.floor(Math.random()*1e6).toString(36)}`;
}

async function handle(req, res) {
  const parsed = url.parse(req.url, true);
  const pathname = parsed.pathname;
  const method = req.method.toUpperCase();

  const base = '/api/items';
  if (!pathname.startsWith(base)) {
    jsonResponse(res, 404, { success: false, error: 'Not found' });
    return;
  }

  const pathAfter = pathname.slice(base.length);
  const id = pathAfter.startsWith('/') ? pathAfter.slice(1) : '';

  try {
    if (pathAfter === '' || pathAfter === '/') {
      if (method === 'GET') {
        const items = await readItems();
        jsonResponse(res, 200, { success: true, data: items });
        return;
      }
      if (method === 'POST') {
        const body = await parseJSONBody(req);
        const errors = validateItemInput(body, false);
        if (errors.length) {
          jsonResponse(res, 400, { success: false, error: errors.join('; ') });
          return;
        }

        let size = body.size.toLowerCase();
        if (size === 'small') size = 's';
        if (size === 'medium') size = 'm';
        if (size === 'large') size = 'l';

        const newItem = {
          id: generateId(),
          name: body.name.trim(),
          price: body.price,
          size
        };

        const items = await readItems();
        items.push(newItem);
        await writeItems(items);

        jsonResponse(res, 201, { success: true, data: newItem });
        return;
      }

      jsonResponse(res, 405, { success: false, error: 'Method not allowed' });
      return;
    } else {
      if (!id) {
        jsonResponse(res, 400, { success: false, error: 'Missing id' });
        return;
      }

      const items = await readItems();
      const idx = items.findIndex(it => it.id === id);

      if (method === 'GET') {
        if (idx === -1) {
          jsonResponse(res, 404, { success: false, error: 'Item not found' });
          return;
        }
        jsonResponse(res, 200, { success: true, data: items[idx] });
        return;
      }

      if (method === 'PUT' || method === 'PATCH') {
        if (idx === -1) {
          jsonResponse(res, 404, { success: false, error: 'Item not found' });
          return;
        }
        const body = await parseJSONBody(req);
        if (!body || Object.keys(body).length === 0) {
          jsonResponse(res, 400, { success: false, error: 'Empty request body' });
          return;
        }
        const errors = validateItemInput(body, true);
        if (errors.length) {
          jsonResponse(res, 400, { success: false, error: errors.join('; ') });
          return;
        }

        if (body.name) items[idx].name = body.name.trim();
        if (body.price !== undefined) items[idx].price = body.price;
        if (body.size) {
          let size = body.size.toLowerCase();
          if (size === 'small') size = 's';
          if (size === 'medium') size = 'm';
          if (size === 'large') size = 'l';
          items[idx].size = size;
        }

        await writeItems(items);
        jsonResponse(res, 200, { success: true, data: items[idx] });
        return;
      }

      if (method === 'DELETE') {
        if (idx === -1) {
          jsonResponse(res, 404, { success: false, error: 'Item not found' });
          return;
        }
        const removed = items.splice(idx,1)[0];
        await writeItems(items);
        jsonResponse(res, 200, { success: true, data: removed });
        return;
      }

      jsonResponse(res, 405, { success: false, error: 'Method not allowed' });
      return;
    }
  } catch (err) {
    console.error('Route error:', err);
    jsonResponse(res, 500, { success: false, error: 'Internal server error' });
    return;
  }
}

module.exports = { handle };
