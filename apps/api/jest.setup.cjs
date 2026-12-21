// Keeps test jobs away from a dev worker running on the same Redis.
// Runs side by side need a prefix each, or one run's worker takes another's jobs.
process.env.QUEUE_PREFIX = process.env.TEST_QUEUE_PREFIX ?? 'test';
// No key, so a test that forgets its stand-in fails instead of paying Google.
process.env.GEMINI_API_KEY = '';
process.env.MAIL_PROVIDER = 'log';
process.env.AI_RETRY_DELAY_MS = '10';
process.env.TASK_CHECKS_ENABLED = 'false';
