const http = require('http');
const express = require('express');
const socketio = require('socket.io');
const cors = require('cors');

const { addUser, removeUser, getUser, getUsersInRoom } = require('./users');

const router = require('./router');

const app = express();
const server = http.createServer(app);
// Keep the existing Socket.IO 2 client compatible during the upgrade.
const io = socketio(server, {
  allowEIO3: true,
  cors: { origin: process.env.CLIENT_ORIGIN || 'http://localhost:3000' }
});

app.use(cors());
app.use(router);

io.on('connect', (socket) => {
  socket.on('join', (input, callback) => {
    const { name, room } = input || {};
    if (typeof callback !== 'function') return;
    if (typeof name !== 'string' || typeof room !== 'string' || !name.trim() || !room.trim()) {
      return callback('Name and room are required');
    }
    const { error, user } = addUser({ id: socket.id, name, room });

    if(error) return callback(error);

    socket.join(user.room);

    socket.emit('message', { user: 'admin', text: `${user.name}, welcome to room ${user.room}.`});
    socket.broadcast.to(user.room).emit('message', { user: 'admin', text: `${user.name} has joined!` });

    io.to(user.room).emit('roomData', { room: user.room, users: getUsersInRoom(user.room) });

    if (typeof callback === "function") callback();
  });

  socket.on('sendMessage', (message, callback) => {
    const user = getUser(socket.id);
    if (!user || typeof message !== 'string' || message.length > 4096) return;

    io.to(user.room).emit('message', { user: user.name, text: message });

    if (typeof callback === "function") callback();
  });

  socket.on('disconnect', () => {
    const user = removeUser(socket.id);

    if(user) {
      io.to(user.room).emit('message', { user: 'Admin', text: `${user.name} has left.` });
      io.to(user.room).emit('roomData', { room: user.room, users: getUsersInRoom(user.room)});
    }
  })
});

server.listen(process.env.PORT || 5000, () => console.log(`Server has started.`));