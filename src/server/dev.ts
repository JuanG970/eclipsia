// Local development only: rooms without the time lock. Never part of a release (build.mjs only bundles index.ts).
import { createServer } from 'node:http';
import { WebSocketServer } from 'ws';
import { Rooms } from './rooms';
const http = createServer((_q, s) => s.end('dev')), rooms = new Rooms(process.env.DATA_DIR || 'data'); new WebSocketServer({ server: http, path: '/ws', maxPayload: 16384 }).on('connection', ws => rooms.connect(ws));
http.listen(+(process.env.PORT || 3210), process.env.HOST || '127.0.0.1', () => console.log('rooms ready'));
