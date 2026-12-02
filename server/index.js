import { createServer } from 'node:http';
import { readFile, rename, writeFile } from 'node:fs/promises';
import { randomBytes, scrypt as scryptCallback, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { Server } from 'socket.io';

const scrypt = promisify(scryptCallback);
const PORT = Number(process.env.PORT || 3000);
const HOST = process.env.HOST || '0.0.0.0';
const DATA_FILE = new URL('./game-data.json', import.meta.url);
const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 30;
const STARTING_COINS = 150;
const catalog = {
  engine: { price: 100, max: 5 },
  turbo: { price: 140, max: 5 },
  handling: { price: 90, max: 5 },
};

let accounts = {};
let writeQueue = Promise.resolve();
const sessions = new Map();
const rooms = new Map();

try {
  accounts = JSON.parse(await readFile(DATA_FILE, 'utf8'));
} catch (error) {
  if (error.code !== 'ENOENT') console.error('Could not read account database:', error);
}

function publicProfile(account) {
  return {
    username: account.username,
    coins: account.coins,
    wins: account.wins,
    upgrades: { ...account.upgrades },
  };
}

function persistAccounts() {
  writeQueue = writeQueue.then(async () => {
    const temp = new URL('./game-data.tmp', import.meta.url);
    await writeFile(temp, JSON.stringify(accounts, null, 2), { mode: 0o600 });
    await rename(temp, DATA_FILE);
  });
  return writeQueue;
}

function sendJson(res, status, value) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
  });
  res.end(JSON.stringify(value));
}

async function readJson(req) {
  let data = '';
  for await (const chunk of req) {
    data += chunk;
    if (data.length > 10_000) throw new Error('Слишком большой запрос');
  }
  return JSON.parse(data || '{}');
}

function tokenFrom(req) {
  const value = req.headers.authorization || '';
  return value.startsWith('Bearer ') ? value.slice(7) : '';
}

function accountForToken(token) {
  const session = sessions.get(token);
  if (!session || session.expiresAt < Date.now()) {
    if (session) sessions.delete(token);
    return null;
  }
  return accounts[session.username] || null;
}

async function createSession(username) {
  const token = randomBytes(32).toString('base64url');
  sessions.set(token, { username, expiresAt: Date.now() + SESSION_TTL_MS });
  return token;
}

async function hashPassword(password, salt = randomBytes(16).toString('hex')) {
  const hash = await scrypt(password, salt, 64);
  return { salt, hash: Buffer.from(hash).toString('hex') };
}

async function handleApi(req, res) {
  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type,Authorization',
    });
    return res.end();
  }

  const url = new URL(req.url, 'http://localhost');
  try {
    if (url.pathname === '/api/register' && req.method === 'POST') {
      const { username, password } = await readJson(req);
      const name = typeof username === 'string' ? username.trim() : '';
      const key = name.toLowerCase();
      if (!/^[\p{L}\p{N}_-]{3,20}$/u.test(name)) {
        return sendJson(res, 400, { error: 'Имя: 3–20 букв, цифр, _ или -.' });
      }
      if (typeof password !== 'string' || password.length < 8 || password.length > 128) {
        return sendJson(res, 400, { error: 'Пароль должен содержать от 8 до 128 символов.' });
      }
      if (accounts[key]) return sendJson(res, 409, { error: 'Это имя уже занято.' });
      const credentials = await hashPassword(password);
      accounts[key] = {
        username: name,
        ...credentials,
        coins: STARTING_COINS,
        wins: 0,
        upgrades: { engine: 0, turbo: 0, handling: 0 },
      };
      await persistAccounts();
      const token = await createSession(key);
      return sendJson(res, 201, { token, profile: publicProfile(accounts[key]) });
    }

    if (url.pathname === '/api/login' && req.method === 'POST') {
      const { username, password } = await readJson(req);
      const key = typeof username === 'string' ? username.trim().toLowerCase() : '';
      const account = accounts[key];
      if (!account || typeof password !== 'string') {
        return sendJson(res, 401, { error: 'Имя или пароль неверны.' });
      }
      const supplied = Buffer.from((await hashPassword(password, account.salt)).hash, 'hex');
      const saved = Buffer.from(account.hash, 'hex');
      if (supplied.length !== saved.length || !timingSafeEqual(supplied, saved)) {
        return sendJson(res, 401, { error: 'Имя или пароль неверны.' });
      }
      const token = await createSession(key);
      return sendJson(res, 200, { token, profile: publicProfile(account) });
    }

    if (url.pathname === '/api/me' && req.method === 'GET') {
      const account = accountForToken(tokenFrom(req));
      return account
        ? sendJson(res, 200, { profile: publicProfile(account) })
        : sendJson(res, 401, { error: 'Сессия истекла. Войдите снова.' });
    }

    if (url.pathname === '/api/logout' && req.method === 'POST') {
      sessions.delete(tokenFrom(req));
      return sendJson(res, 200, { ok: true });
    }

    if (url.pathname === '/api/upgrade' && req.method === 'POST') {
      const account = accountForToken(tokenFrom(req));
      if (!account) return sendJson(res, 401, { error: 'Войдите в аккаунт.' });
      const { id } = await readJson(req);
      const item = catalog[id];
      if (!item) return sendJson(res, 400, { error: 'Такого улучшения нет.' });
      const level = account.upgrades[id] || 0;
      if (level >= item.max) return sendJson(res, 400, { error: 'Улучшение уже максимального уровня.' });
      const price = item.price + level * 60;
      if (account.coins < price) return sendJson(res, 400, { error: 'Недостаточно монет.' });
      account.coins -= price;
      account.upgrades[id] = level + 1;
      await persistAccounts();
      return sendJson(res, 200, { profile: publicProfile(account) });
    }

    return sendJson(res, 404, { error: 'Маршрут не найден.' });
  } catch (error) {
    console.error('API error:', error);
    return sendJson(res, 400, { error: 'Некорректный запрос.' });
  }
}

const httpServer = createServer((req, res) => {
  if (req.url.startsWith('/api/')) return void handleApi(req, res);
  res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
  res.end('Not found');
});

const io = new Server(httpServer, {
  cors: { origin: process.env.CORS_ORIGIN || true },
  maxHttpBufferSize: 1e5,
});

function safeRole(role) {
  return role === 'cop' || role === 'criminal';
}

function makeCode() {
  let code;
  do { code = randomBytes(3).toString('hex').slice(0, 4).toUpperCase(); } while (rooms.has(code));
  return code;
}

function finishRoom(room, winnerRole) {
  if (!room || room.finished) return;
  room.finished = true;
  clearTimeout(room.timer);
  const winner = room.players.find(player => player.role === winnerRole);
  let reward = 0;
  let profile = null;
  if (winner?.username) {
    const account = accounts[winner.username];
    if (account) {
      reward = room.mode === 'bot' ? 35 : 60;
      account.coins += reward;
      account.wins += 1;
      profile = publicProfile(account);
      void persistAccounts().catch(error => console.error('Could not save match reward:', error));
    }
  }
  io.to(room.code).emit('matchEnd', { winnerRole, reward, profile });
  setTimeout(() => rooms.delete(room.code), 30_000);
}

io.use((socket, next) => {
  const account = accountForToken(socket.handshake.auth?.token || '');
  if (!account) return next(new Error('Требуется вход в аккаунт.'));
  socket.data.username = account.username.toLowerCase();
  next();
});

io.on('connection', socket => {
  socket.on('createRoom', (payload = {}, cb = () => {}) => {
    if (!safeRole(payload.role)) return cb({ error: 'Выбери корректную роль.' });
    const code = makeCode();
    const room = {
      code, mode: 'online',
      players: [{ id: socket.id, username: socket.data.username, role: payload.role }],
      started: false, finished: false, positions: new Map(),
    };
    rooms.set(code, room);
    socket.join(code);
    socket.data.room = code;
    cb({ code });
  });

  socket.on('joinRoom', (payload = {}, cb = () => {}) => {
    const code = typeof payload.code === 'string' ? payload.code.toUpperCase() : '';
    const room = rooms.get(code);
    if (!room) return cb({ error: 'Комната не найдена.' });
    if (room.started || room.players.length >= 2) return cb({ error: 'Комната уже заполнена.' });
    if (!safeRole(payload.role)) return cb({ error: 'Выбери корректную роль.' });
    if (room.players.some(player => player.role === payload.role)) return cb({ error: 'Эта роль уже занята. Выбери другую.' });
    room.players.push({ id: socket.id, username: socket.data.username, role: payload.role });
    room.started = true;
    room.startedAt = Date.now();
    socket.join(code);
    socket.data.room = code;
    cb({ ok: true });
    io.to(code).emit('start', { players: room.players.map(({ id, role }) => ({ id, role })) });
    room.timer = setTimeout(() => finishRoom(room, 'criminal'), 63_000);
  });

  socket.on('playBot', (payload = {}, cb = () => {}) => {
    if (!safeRole(payload.role)) return cb({ error: 'Выбери корректную роль.' });
    const account = accounts[socket.data.username];
    const botUpgrades = account?.upgrades || { engine: 0, turbo: 0, handling: 0 };
    const code = makeCode();
    const players = [
      { id: socket.id, username: socket.data.username, role: payload.role },
      { id: 'BOT', role: payload.role === 'cop' ? 'criminal' : 'cop' },
    ];
    const room = {
      code, mode: 'bot', players, started: true, startedAt: Date.now(),
      finished: false, positions: new Map(),
    };
    rooms.set(code, room);
    socket.join(code);
    socket.data.room = code;
    cb({ code, players: players.map(({ id, role }) => ({ id, role })), botUpgrades });
    room.timer = setTimeout(() => finishRoom(room, 'criminal'), 63_000);
  });

  socket.on('state', (payload = {}) => {
    const room = rooms.get(socket.data.room);
    if (!room || !room.started || room.finished || !room.players.some(player => player.id === socket.id)) return;
    const { x, z, ry } = payload;
    if (![x, z, ry].every(Number.isFinite) || Math.abs(x) > 200 || Math.abs(z) > 200 || Math.abs(ry) > 100) return;
    room.positions.set(socket.id, { x, z, ry });
    if (room.mode === 'bot') {
      const { botX, botZ } = payload;
      if (Number.isFinite(botX) && Number.isFinite(botZ) && Math.abs(botX) <= 200 && Math.abs(botZ) <= 200) {
        room.positions.set('BOT', { x: botX, z: botZ });
      }
    }
    socket.to(room.code).emit('state', { id: socket.id, x, z, ry });
    const cop = room.players.find(player => player.role === 'cop');
    const criminal = room.players.find(player => player.role === 'criminal');
    const copPos = room.positions.get(cop?.id);
    const criminalPos = room.positions.get(criminal?.id);
    if (copPos && criminalPos && Math.hypot(copPos.x - criminalPos.x, copPos.z - criminalPos.z) < 6 && Date.now() - room.startedAt > 5_000) {
      finishRoom(room, 'cop');
    }
  });

  socket.on('checkCapture', () => {
    const room = rooms.get(socket.data.room);
    if (!room || room.finished || Date.now() - room.startedAt < 5_000) return;
    const cop = room.players.find(player => player.role === 'cop');
    const criminal = room.players.find(player => player.role === 'criminal');
    const a = room.positions.get(cop?.id);
    const b = room.positions.get(criminal?.id);
    if (a && b && Math.hypot(a.x - b.x, a.z - b.z) < 6) finishRoom(room, 'cop');
  });

  socket.on('disconnect', () => {
    const room = rooms.get(socket.data.room);
    if (!room || room.finished) return;
    room.players = room.players.filter(player => player.id !== socket.id);
    io.to(room.code).emit('playerLeft');
    if (!room.players.length) { clearTimeout(room.timer); rooms.delete(room.code); }
  });
});

httpServer.listen(PORT, HOST, () => console.log(`Погоня 3D: сервер слушает ${HOST}:${PORT}`));
