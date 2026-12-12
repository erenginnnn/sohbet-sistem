const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const geoip = require('geoip-lite');

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: process.env.FRONTEND_URL || '*',
    methods: ['GET', 'POST']
  }
});

app.use(express.static('public'));

function getClientIp(headers, fallbackIp) {
  const forwarded = headers['x-forwarded-for'];
  let ip = forwarded ? forwarded.split(',')[0].trim() : (fallbackIp || '');
  if (ip.startsWith('::ffff:')) {
    ip = ip.slice(7);
  }
  return ip;
}

function isTurkeyOrLocal(ip) {
  if (!ip || ip === '127.0.0.1' || ip === '::1') return true;
  const geo = geoip.lookup(ip);
  return Boolean(geo && geo.country === 'TR');
}

// Sohbet bağlantısında Türkiye IP kontrolü
io.use((socket, next) => {
  const ip = getClientIp(socket.handshake.headers, socket.handshake.address);
  if (!isTurkeyOrLocal(ip)) {
    return next(new Error('Sadece Türkiye içinden erişilebilir.'));
  }
  next();
});

let waitingUser = null;
const activePairs = new Map();

function broadcastOnlineCount() {
  io.emit('online_count', io.sockets.sockets.size);
}

io.on('connection', (socket) => {
  broadcastOnlineCount();

  socket.on('find_partner', () => {
    disconnectPartner(socket);

    if (waitingUser && waitingUser.id !== socket.id) {
      const partner = waitingUser;
      waitingUser = null;

      activePairs.set(socket.id, partner.id);
      activePairs.set(partner.id, socket.id);

      socket.emit('matched');
      partner.emit('matched');
    } else {
      waitingUser = socket;
      socket.emit('waiting');
    }
  });

  socket.on('message', (text) => {
    const partnerId = activePairs.get(socket.id);
    if (partnerId && typeof text === 'string' && text.trim().length > 0) {
      io.to(partnerId).emit('message', text.trim().slice(0, 1000));
    }
  });

  socket.on('typing', (isTyping) => {
    const partnerId = activePairs.get(socket.id);
    if (partnerId) {
      io.to(partnerId).emit('typing', Boolean(isTyping));
    }
  });

  socket.on('disconnect', () => {
    if (waitingUser && waitingUser.id === socket.id) {
      waitingUser = null;
    }
    disconnectPartner(socket);
    broadcastOnlineCount();
  });
});

function disconnectPartner(socket) {
  const partnerId = activePairs.get(socket.id);
  if (partnerId) {
    io.to(partnerId).emit('partner_disconnected');
    activePairs.delete(partnerId);
    activePairs.delete(socket.id);
  }
}

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
  console.log(`Sunucu ${PORT} portunda çalışıyor...`);
});
