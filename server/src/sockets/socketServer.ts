import { Server as HttpServer } from 'http';
import { Server as SocketIOServer, Socket } from 'socket.io';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { Membership } from '../models/Membership.js';
import { Conversation } from '../models/Conversation.js';
import { logger } from '../config/logger.js';

let ioInstance: SocketIOServer | null = null;

interface SocketAuthData {
  userId: string;
  societyIds: string[];
  wingIds: string[];
  flatIds: string[];
}

export function initSocketServer(httpServer: HttpServer): SocketIOServer {
  const io = new SocketIOServer(httpServer, {
    cors: {
      origin: env.CLIENT_URL,
      credentials: true,
    },
  });

  io.use(async (socket, next) => {
    try {
      const token =
        (socket.handshake.auth?.token as string | undefined) ||
        (socket.handshake.headers?.authorization?.replace('Bearer ', '') as string | undefined);

      if (!token) {
        return next(new Error('Authentication required for Socket.IO'));
      }

      const decoded = jwt.verify(token, env.JWT_SECRET) as { userId: string };
      const memberships = await Membership.find({
        userId: decoded.userId,
        status: 'ACTIVE',
      }).lean();

      if (!memberships.length) {
        return next(new Error('No active society membership'));
      }

      const authData: SocketAuthData = {
        userId: decoded.userId,
        societyIds: [...new Set(memberships.map((m) => m.societyId.toString()))],
        wingIds: [...new Set(memberships.filter((m) => m.wingId).map((m) => m.wingId!.toString()))],
        flatIds: [...new Set(memberships.filter((m) => m.flatId).map((m) => m.flatId!.toString()))],
      };

      (socket.data as { auth: SocketAuthData }).auth = authData;
      next();
    } catch {
      next(new Error('Invalid Socket.IO token'));
    }
  });

  io.on('connection', (socket: Socket) => {
    const auth = (socket.data as { auth: SocketAuthData }).auth;
    socket.join(`user:${auth.userId}`);
    for (const sId of auth.societyIds) socket.join(`society:${sId}`);
    for (const wId of auth.wingIds) socket.join(`wing:${wId}`);
    for (const fId of auth.flatIds) socket.join(`flat:${fId}`);

    socket.on('join:conversation', async (conversationId: string, cb?: (res: { ok: boolean; error?: string }) => void) => {
      try {
        const convo = await Conversation.findById(conversationId).lean();
        if (!convo) {
          cb?.({ ok: false, error: 'Conversation not found' });
          return;
        }
        const isParticipant = convo.participantIds.some((p) => p.toString() === auth.userId);
        if (!isParticipant) {
          cb?.({ ok: false, error: 'Unauthorized conversation access' });
          return;
        }
        socket.join(`conversation:${conversationId}`);
        cb?.({ ok: true });
      } catch {
        cb?.({ ok: false, error: 'Failed to join conversation' });
      }
    });

    socket.on('leave:conversation', (conversationId: string) => {
      socket.leave(`conversation:${conversationId}`);
    });

    socket.on('disconnect', () => {
      logger.debug(`Socket disconnected for user ${auth.userId}`);
    });
  });

  ioInstance = io;
  return io;
}

export function getIO(): SocketIOServer | null {
  return ioInstance;
}

export function emitToRoom(room: string, event: string, payload: unknown) {
  if (ioInstance) {
    ioInstance.to(room).emit(event, payload);
  }
}
