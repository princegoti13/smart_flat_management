import http from 'http';
import { io as ioClient } from 'socket.io-client';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../app.js';
import { Conversation } from '../models/Conversation.js';
import { Flat } from '../models/Flat.js';
import { Floor } from '../models/Floor.js';
import { Society } from '../models/Society.js';
import { User } from '../models/User.js';
import { Wing } from '../models/Wing.js';
import { Worker } from '../models/Worker.js';
import { runSeed } from '../seeds/seed.js';
import { initSocketServer } from '../sockets/socketServer.js';

describe('Idempotent Seeding & Socket.IO Room Security', () => {
  it('seeds 1 society, 4 wings, 20 floors, 80 flats, 20 workers idempotently', async () => {
    const first = await runSeed();
    expect(first.skipped).toBe(false);

    const second = await runSeed();
    expect(second.skipped).toBe(true);

    expect(await Society.countDocuments({ code: 'GVR-DEMO' })).toBe(1);
    expect(await Wing.countDocuments({ societyId: first.societyId })).toBe(4);
    expect(await Floor.countDocuments({ societyId: first.societyId })).toBe(20);
    expect(await Flat.countDocuments({ societyId: first.societyId })).toBe(80);
    expect(await Worker.countDocuments({ societyId: first.societyId })).toBe(20);
  });

  it('rejects unauthorized Socket.IO connections and unauthorized conversation room joins', async () => {
    const app = createApp();
    const server = http.createServer(app);
    initSocketServer(server);

    await new Promise<void>((resolve) => server.listen(0, resolve));
    const addr = server.address() as { port: number };
    const url = `http://127.0.0.1:${addr.port}`;

    // Unauthenticated socket rejected
    const unauthClient = ioClient(url, { transports: ['websocket'], autoConnect: true });
    const unauthErr = await new Promise<Error>((resolve) => {
      unauthClient.on('connect_error', (err) => resolve(err));
    });
    expect(unauthErr.message).toMatch(/Authentication required/i);
    unauthClient.close();

    // Authenticated member joins only authorized conversations
    const demoPass = process.env.MAIN_PRESIDENT_PASSWORD || 'DemoPass@2026!';
    const loginRes = await request(app).post('/api/auth/login').send({
      email: 'member.a101@greenvalley.demo',
      password: demoPass,
    });
    expect(loginRes.status).toBe(200);
    const token = loginRes.body.data.accessToken;

    // Create a conversation between two OTHER users
    const pres = await User.findOne({ email: 'president@greenvalley.demo' });
    const wp = await User.findOne({ email: 'winga@greenvalley.demo' });
    const soc = await Society.findOne({ code: 'GVR-DEMO' });
    const privateConvo = await Conversation.create({
      societyId: soc!._id,
      conversationType: 'DIRECT',
      participantIds: [pres!._id, wp!._id],
    });

    const authClient = ioClient(url, { auth: { token }, transports: ['websocket'] });
    await new Promise<void>((resolve) => authClient.on('connect', () => resolve()));

    const joinRes = await new Promise<{ ok: boolean; error?: string }>((resolve) => {
      authClient.emit('join:conversation', privateConvo._id.toString(), (res: { ok: boolean; error?: string }) => resolve(res));
    });
    expect(joinRes.ok).toBe(false);
    expect(joinRes.error).toMatch(/Unauthorized/i);

    authClient.close();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });
});
