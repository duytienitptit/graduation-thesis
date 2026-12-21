export interface Mail {
  to: string;
  subject: string;
  text: string;
  /** Optional HTML with the same content; mail apps that show only text read `text`. */
  html?: string;
}

/** Sends one email: the forgotten-password link and the order check after the deposit. */
export abstract class MailPort {
  abstract send(mail: Mail): Promise<void>;
}
