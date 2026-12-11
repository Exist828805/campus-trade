const http = require('http');
const fs = require('fs');
const path = require('path');
const { execFile } = require('child_process');

const root = path.join(__dirname, 'frontend');
const port = 5500;

const contentTypes = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml'
};

const server = http.createServer((req, res) => {
  let urlPath;
  try {
    urlPath = decodeURIComponent(req.url.split('?')[0]);
  } catch {
    res.writeHead(400);
    res.end('Bad request');
    return;
  }

  // Keep the original /frontend/ URLs and serve only static frontend files.
  urlPath = urlPath.replace(/^\/frontend(?=\/|$)/, '') || '/';
  const filePath = path.resolve(root, '.' + (urlPath === '/' ? '/index.html' : urlPath));
  const relative = path.relative(root, filePath);
  if (relative === '..' || relative.startsWith('..' + path.sep) || path.isAbsolute(relative)) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }

  fs.readFile(filePath, (error, data) => {
    if (error) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Not found');
      return;
    }

    res.writeHead(200, {
      'Content-Type': contentTypes[path.extname(filePath)] || 'application/octet-stream'
    });
    res.end(data);
  });
});

server.listen(port, '127.0.0.1', () => {
  const url = `http://localhost:${port}/frontend/index.html`;
  console.log(`Campus Trade frontend: ${url}`);

  if (process.argv.includes('--open')) {
    execFile('cmd.exe', ['/d', '/c', 'start', '', url], (error) => {
      if (error) {
        console.error(`Open this address in your browser: ${url}`);
      }
    });
  }
});
