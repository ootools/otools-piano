// Use Vite's preview server for correct module and MP3 MIME types and range requests.
import { preview } from 'vite';
import { root } from './package-format.mjs';
const server = await preview({ root, preview: {
  host: '127.0.0.1', port: Number(process.argv[2] ?? 6686), strictPort: true, open: false,
} });
server.printUrls();
