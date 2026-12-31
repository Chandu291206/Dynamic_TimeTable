const path = require('node:path');
require('dotenv').config({ path: path.resolve(__dirname, '../../.env') });

const testDbUrl = process.env.TEST_DATABASE_URL;
const liveDbUrl = process.env.DATABASE_URL;

if (!testDbUrl) {
  throw new Error(
    'TEST_DATABASE_URL is not set. Refusing to run database-writing tests against the live DATABASE_URL.',
  );
}

if (liveDbUrl && testDbUrl === liveDbUrl) {
  throw new Error(
    'TEST_DATABASE_URL must not equal DATABASE_URL. Refusing to run tests against the live database.',
  );
}

process.env.DATABASE_URL = testDbUrl;

module.exports = { TEST_DATABASE_URL: testDbUrl };
