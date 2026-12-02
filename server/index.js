import { createServer } from 'http';
import { Server } from 'socket.io';

const httpServer = createServer();
const io = new Server(httpServer, { 
  cors: { origin: '*', methods: ["GET", "POST"] },
  transports: ['polling', 'websocket'] 
});

const rooms = new Map();

function makeCode() {
  return Math.random().toString(36).slice(2, 6).toUpperCase();
}

io.on('connection', (socket) => {
  socket.on('createRoom', ({ role }, cb) => {
    const code = makeCode();
    rooms.set(code, {
      code,
      players: [{ id: socket.id, role }],
      started: false,
      state: null,
    });
    socket.join(code);
    socket.data.room = code;
    cb({ code });
  });

  socket.on('joinRoom', ({ code, role }, cb) => {
    const room = rooms.get(code.toUpperCase());
    if (!room) return cb({ error: 'Комната не найдена' });
    if (room.players.length >= 2) return cb({ error: 'Комната заполнена' });
    
    // ПРОВЕРКА: занята ли уже эта роль?
    const roleTaken = room.players.some(p => p.role === role);
    if (roleTaken) {
      return cb({ error: `Роль "${role === 'cop' ? 'Полиция' : 'Преступник'}" уже занята! Выберите другую.` });
    }

    room.players.push({ id: socket.id, role });
    socket.join(code);
    socket.data.room = code;
    cb({ ok: true, players: room.players });
    
    if (room.players.length === 2) {
      room.started = true;
      io.to(code).emit('start', { players: room.players });
    }
  });

  socket.on('playBot', ({ role }, cb) => {
    const code = makeCode();
    rooms.set(code, {
      code,
      players: [{ id: socket.id, role }, { id: 'BOT', role: role === 'cop' ? 'criminal' : 'cop' }],
      started: true,
      state: null,
    });
    socket.join(code);
    socket.data.room = code;
    cb({ code });
    socket.emit('start', { players: rooms.get(code).players });
  });

  socket.on('state', (state) => {
    const room = rooms.get(socket.data.room);
    if (!room) return;
    socket.to(room.code).emit('state', { id: socket.id, ...state });
  });

  socket.on('disconnect', () => {
    const code = socket.data.room;
    if (!code) return;
    const room = rooms.get(code);
    if (!room) return;
    room.players = room.players.filter(p => p.id !== socket.id);
    io.to(code).emit('playerLeft');
    if (room.players.length === 0) rooms.delete(code);
  });
});

const PORT = 3000;
const HOST = '127.0.0.1';

httpServer.listen(PORT, HOST, () => {
  console.log(`Socket.IO сервер запущен на http://${HOST}:${PORT}`);
});