import { createHash, randomBytes, randomUUID, scryptSync } from 'node:crypto';
import pg from 'pg';

export const PASSWORD = 'mat-khau-e2e-123';
export const CUSTOMER = { email: 'khach@e2e.test', name: 'Khách E2E' };
export const DESIGNER = { email: 'designer@e2e.test', name: 'Designer E2E' };
export const ADMIN = { email: 'quanli@e2e.test', name: 'Quản Lí E2E' };

/** The API's format: "salt:hash" in hex, scrypt with a 64-byte key. */
function passwordHash(password: string) {
  const salt = randomBytes(16).toString('hex');
  return `${salt}:${scryptSync(password, salt, 64).toString('hex')}`;
}

async function withDatabase<T>(run: (client: pg.Client) => Promise<T>) {
  process.loadEnvFile('.env');
  const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
  await client.connect();
  try {
    return await run(client);
  } finally {
    await client.end();
  }
}

/** Tests share the dev database, so everything here hangs off the two e2e accounts. */
export const removeTestData = () =>
  withDatabase(async (client) => {
    const owned = `(select id from "User" where email like '%@e2e.test')`;
    const sessions = `(select id from "DesignSession" where "customerId" in ${owned})`;
    const tasks = `(select id from "Task" where "customerId" in ${owned})`;
    const designers = `(select id from "DesignerProfile" where "userId" in ${owned})`;

    for (const statement of [
      `delete from "TaskMessage" where "taskId" in ${tasks}`,
      `delete from "Task" where id in ${tasks}`,
      `delete from "Order" where "customerId" in ${owned}`,
      `delete from "LockedProduct" where "sessionId" in ${sessions}`,
      `delete from "AiJob" where "sessionId" in ${sessions}`,
      `delete from "ProductView" where "sessionId" in ${sessions}`,
      `delete from "DesignVersion" where "sessionId" in ${sessions}`,
      `delete from "DesignSession" where id in ${sessions}`,
      // Templates a test manager added hang off its uploaded picture.
      `delete from "DesignTemplate" where "imageFileId" in (select id from "FileObject" where "ownerId" in ${owned})`,
      `delete from "AuditLog" where "actorId" in ${owned}`,
      `delete from "FileObject" where "ownerId" in ${owned}`,
      `delete from "DesignerProfile" where id in ${designers}`,
      `delete from "User" where email like '%@e2e.test'`,
    ]) {
      await client.query(statement);
    }
  });

export const createTestUsers = () =>
  withDatabase(async (client) => {
    const insertUser = `insert into "User" (id, email, name, role, "passwordHash") values ($1, $2, $3, $4, $5)`;
    const hash = passwordHash(PASSWORD);
    await client.query(insertUser, [randomUUID(), CUSTOMER.email, CUSTOMER.name, 'CUSTOMER', hash]);
    await client.query(insertUser, [randomUUID(), ADMIN.email, ADMIN.name, 'ADMIN', hash]);

    const designerId = randomUUID();
    await client.query(insertUser, [designerId, DESIGNER.email, DESIGNER.name, 'DESIGNER', hash]);
    await client.query(
      `insert into "DesignerProfile" (id, "userId", "updatedAt") values ($1, $2, now())`,
      [randomUUID(), designerId],
    );
  });

/** One more customer with the shared test password, for a test that changes the account itself. */
export const createCustomer = (email: string, name: string) =>
  withDatabase(async (client) => {
    await client.query(
      `insert into "User" (id, email, name, role, "passwordHash") values ($1, $2, $3, 'CUSTOMER', $4)`,
      [randomUUID(), email, name, passwordHash(PASSWORD)],
    );
  });

/** A reset link's token, stored as the API stores it, because the test API sends no email. */
export const createResetToken = (email: string) =>
  withDatabase(async (client) => {
    const token = randomBytes(32).toString('hex');
    const { rowCount } = await client.query(
      `insert into "PasswordReset" (hash, "userId", "expiresAt")
       select $1, id, now() at time zone 'utc' + interval '30 minutes' from "User" where email = $2`,
      [createHash('sha256').update(token).digest('hex'), email],
    );
    if (rowCount !== 1) throw new Error(`No account ${email}`);
    return token;
  });
