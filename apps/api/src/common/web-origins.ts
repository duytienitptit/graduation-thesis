import { ConfigService } from '@nestjs/config';

/**
 * The web app's origins: WEB_ORIGIN and, outside production, its loopback twin, so
 * localhost and 127.0.0.1 can hold two logins side by side (a customer and an admin).
 */
export function webOrigins(config: ConfigService) {
  const origin = new URL(config.getOrThrow<string>('WEB_ORIGIN')).origin;
  if (config.get('NODE_ENV') === 'production') return [origin];

  const twin = new URL(origin);
  if (twin.hostname === 'localhost') twin.hostname = '127.0.0.1';
  else if (twin.hostname === '127.0.0.1') twin.hostname = 'localhost';
  else return [origin];
  return [origin, twin.origin];
}
