import { fileURLToPath } from 'node:url';
import { createApp } from './app.js';

const port = Number(process.env.PORT ?? 3000);
const isBuilt = import.meta.url.endsWith('.js');
const clientDirectory = isBuilt
  ? fileURLToPath(new URL('../client/', import.meta.url))
  : undefined;

createApp({ clientDirectory }).listen(port, '0.0.0.0', () => {
  console.log(JSON.stringify({ event: 'server.started', port }));
});
