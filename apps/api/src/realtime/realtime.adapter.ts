import { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { IoAdapter } from '@nestjs/platform-socket.io';
import { ServerOptions } from 'socket.io';
import { webOrigins } from '../common/web-origins.js';

/** Gateway decorators run before .env loads, so CORS is set here instead. */
export class RealtimeAdapter extends IoAdapter {
  private readonly origins: string[];

  constructor(app: INestApplication) {
    super(app);
    this.origins = webOrigins(app.get(ConfigService));
  }

  override createIOServer(port: number, options?: ServerOptions) {
    return super.createIOServer(port, {
      ...options,
      cors: { origin: this.origins, credentials: true },
      // WebSockets skip CORS, and the browser sends the login cookie, so other sites' pages are refused here.
      allowRequest: (request, callback) => {
        const origin = request.headers.origin;
        callback(null, !origin || this.origins.includes(origin));
      },
    } as ServerOptions);
  }
}
