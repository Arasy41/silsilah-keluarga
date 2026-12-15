import type { IncomingMessage, ServerResponse } from 'http';

// Load compiled NestJS output from dist/ so emitDecoratorMetadata is preserved.
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { getServerlessHandler } = require('../dist/main');

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  const appHandler = await getServerlessHandler();
  return appHandler(req, res);
}
