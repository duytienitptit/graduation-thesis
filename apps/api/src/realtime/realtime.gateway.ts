import { OnGatewayInit, WebSocketGateway, WebSocketServer } from '@nestjs/websockets';
import { Server } from 'socket.io';
import { Role } from '../generated/prisma/enums.js';
import { AuthPort } from '../integrations/auth/auth.port.js';
import { sessionToken } from '../integrations/auth/session-token.js';

const userRoom = (userId: string) => `user:${userId}`;
const roleRoom = (role: Role) => `role:${role}`;

/** The shared gateway. Modules push to one user with emitToUser, or to a role with emitToRole. */
@WebSocketGateway()
export class RealtimeGateway implements OnGatewayInit {
  @WebSocketServer()
  private readonly server!: Server;

  constructor(private readonly auth: AuthPort) {}

  afterInit(server: Server) {
    server.use((socket, next) => {
      void (async () => {
        // The browser sends its login cookie; tests send the token in auth.token.
        const given: unknown = socket.handshake.auth.token;
        const token = typeof given === 'string' ? given : sessionToken(socket.handshake.headers);
        const user = token ? await this.auth.verifyToken(token) : null;
        if (!user) return next(new Error('unauthorized'));

        socket.data.user = user;
        // Joined here, not on connection, so nothing sent right after connect is missed.
        await socket.join([userRoom(user.id), roleRoom(user.role)]);
        next();
      })().catch(() => next(new Error('unauthorized')));
    });
  }

  emitToUser(userId: string, event: string, payload: unknown) {
    this.server.to(userRoom(userId)).emit(event, payload);
  }

  /** Closes every connection of a user, after their account changed or their sessions ended. */
  disconnectUser(userId: string) {
    this.server.in(userRoom(userId)).disconnectSockets(true);
  }

  /** The role is the one at connect time; a role change takes effect on the next connection. */
  emitToRole(role: Role, event: string, payload: unknown) {
    this.server.to(roleRoom(role)).emit(event, payload);
  }
}
