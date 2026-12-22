'use strict';

var crypto = require('crypto');
var fs = require('fs');
var http = require('http');
var path = require('path');
var { WebSocketServer } = require('ws');
var { createRoomManager } = require('./roomManager.js');

var DEFAULT_HOST = '127.0.0.1';
var DEFAULT_PORT = 3027;
var HEARTBEAT_INTERVAL_MS = 30 * 1000;
var MAX_PAYLOAD_BYTES = 64 * 1024;
var DEFAULT_STATIC_DIR = path.resolve(__dirname, '..', 'public');

var MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
};

function parsePathname(rawUrl) {
  try {
    return new URL(rawUrl || '/', 'http://127.0.0.1').pathname;
  } catch (_err) {
    return '/';
  }
}

function sendNotFound(res) {
  res.writeHead(404, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  res.end(JSON.stringify({ ok: false, error: 'Not Found' }));
}

function serveStaticFile(req, res, pathname, staticDir) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    sendNotFound(res);
    return;
  }

  if (pathname === '/' || pathname === '/harmonies') {
    res.writeHead(302, { Location: '/harmonies/' });
    res.end();
    return;
  }

  if (pathname.indexOf('/harmonies/') !== 0) {
    sendNotFound(res);
    return;
  }

  var relRaw = pathname.slice('/harmonies/'.length) || 'index.html';
  var relDecoded;
  try {
    relDecoded = decodeURIComponent(relRaw);
  } catch (_err) {
    sendNotFound(res);
    return;
  }

  if (relDecoded.indexOf('\0') !== -1) {
    sendNotFound(res);
    return;
  }

  var rootDir = path.resolve(staticDir);
  var filePath = path.resolve(rootDir, relDecoded);
  if (filePath !== rootDir && filePath.indexOf(rootDir + path.sep) !== 0) {
    sendNotFound(res);
    return;
  }

  fs.stat(filePath, function (statErr, stat) {
    if (statErr || !stat.isFile()) {
      sendNotFound(res);
      return;
    }

    var ext = path.extname(filePath).toLowerCase();
    var contentType = MIME_TYPES[ext] || 'application/octet-stream';
    var cacheControl =
      relDecoded.indexOf('cards/') === 0
        ? 'private, max-age=604800'
        : 'no-cache, must-revalidate';

    res.writeHead(200, {
      'Content-Type': contentType,
      'Content-Length': stat.size,
      'Cache-Control': cacheControl,
    });

    if (req.method === 'HEAD') {
      res.end();
      return;
    }

    var stream = fs.createReadStream(filePath);
    stream.on('error', function () {
      if (!res.headersSent) {
        sendNotFound(res);
      } else {
        res.destroy();
      }
    });
    stream.pipe(res);
  });
}

function safeDecodeHeader(val) {
  if (typeof val !== 'string' || !val) return '';
  try {
    return decodeURIComponent(val);
  } catch (_err) {
    return val;
  }
}

function extractProxyAuth(req) {
  if (!req || !req.headers) return null;
  var rawUserId = req.headers['x-opy-user-id'];
  var userId = typeof rawUserId === 'string' ? rawUserId.trim() : '';
  if (!userId || userId.length > 64) return null;

  var rawUsername = req.headers['x-opy-username'];
  var username = typeof rawUsername === 'string' ? rawUsername.trim().slice(0, 64) : '';
  var rawNickname = req.headers['x-opy-nickname'];
  var nickname = safeDecodeHeader(typeof rawNickname === 'string' ? rawNickname.trim() : '');
  var rawRole = req.headers['x-opy-role'];
  var role = typeof rawRole === 'string' ? rawRole.trim().slice(0, 32) : 'player';

  var clientId = crypto
    .createHash('sha256')
    .update('opy:' + userId)
    .digest('hex')
    .slice(0, 32);

  return {
    provider: 'openplayyard',
    userId: userId,
    username: username,
    nickname: nickname || username || '旅人',
    role: role || 'player',
    clientId: clientId,
  };
}

function createServer(options) {
  var opts = options || {};
  var heartbeatMs =
    typeof opts.heartbeatIntervalMs === 'number'
      ? opts.heartbeatIntervalMs
      : HEARTBEAT_INTERVAL_MS;
  var serveStatic = Boolean(opts.serveStatic);
  var staticDir = opts.staticDir || DEFAULT_STATIC_DIR;
  var trustProxyAuth = Boolean(opts.trustProxyAuth);

  var roomManager = createRoomManager(opts.roomManagerOptions);
  var wss = new WebSocketServer({
    noServer: true,
    maxPayload: MAX_PAYLOAD_BYTES,
  });

  var httpServer = http.createServer(function (req, res) {
    var pathname = parsePathname(req.url);
    if (
      req.method === 'GET' &&
      (pathname === '/api/health' || pathname === '/harmonies/api/health')
    ) {
      var body = JSON.stringify({
        ok: true,
        service: 'harmonies-web',
        rooms: roomManager.getPublicRoomCount(),
        clients: wss.clients.size,
      });
      res.writeHead(200, {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
      });
      res.end(body);
      return;
    }

    if (
      req.method === 'GET' &&
      (pathname === '/api/me' || pathname === '/harmonies/api/me')
    ) {
      var auth = trustProxyAuth ? extractProxyAuth(req) : null;
      var meBody = JSON.stringify(
        auth
          ? {
              ok: true,
              authenticated: true,
              provider: auth.provider,
              user: {
                id: auth.userId,
                username: auth.username,
                nickname: auth.nickname,
                role: auth.role,
              },
            }
          : { ok: true, authenticated: false, user: null }
      );
      res.writeHead(200, {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
      });
      res.end(meBody);
      return;
    }

    if (serveStatic) {
      serveStaticFile(req, res, pathname, staticDir);
      return;
    }

    sendNotFound(res);
  });

  httpServer.on('upgrade', function (req, socket, head) {
    var pathname = parsePathname(req.url);
    if (pathname !== '/ws' && pathname !== '/harmonies/ws') {
      socket.write('HTTP/1.1 404 Not Found\r\nConnection: close\r\n\r\n');
      socket.destroy();
      return;
    }

    var proxyAuth = trustProxyAuth ? extractProxyAuth(req) : null;
    wss.handleUpgrade(req, socket, head, function (ws) {
      if (proxyAuth) {
        ws.proxyAuth = proxyAuth;
      }
      wss.emit('connection', ws, req);
    });
  });

  wss.on('connection', function (ws) {
    ws.isAlive = true;

    ws.on('pong', function () {
      ws.isAlive = true;
    });

    ws.on('message', function (data) {
      roomManager.handleMessage(ws, data);
    });

    ws.on('close', function () {
      roomManager.handleDisconnect(ws);
    });

    ws.on('error', function () {
      // Errors are followed by close or cleanup
    });
  });

  var heartbeatTimer = null;
  if (heartbeatMs > 0) {
    heartbeatTimer = setInterval(function () {
      wss.clients.forEach(function (ws) {
        if (ws.isAlive === false) {
          ws.terminate();
          return;
        }
        ws.isAlive = false;
        try {
          ws.ping();
        } catch (_err) {
          ws.terminate();
        }
      });
    }, heartbeatMs);
    if (typeof heartbeatTimer.unref === 'function') {
      heartbeatTimer.unref();
    }
  }

  function start(port, host) {
    var listenPort = port !== undefined ? port : Number(process.env.PORT) || DEFAULT_PORT;
    var listenHost = host !== undefined ? host : process.env.HOST || DEFAULT_HOST;
    return new Promise(function (resolve, reject) {
      function onError(err) {
        httpServer.removeListener('listening', onListening);
        reject(err);
      }
      function onListening() {
        httpServer.removeListener('error', onError);
        resolve(httpServer.address());
      }
      httpServer.once('error', onError);
      httpServer.once('listening', onListening);
      httpServer.listen(listenPort, listenHost);
    });
  }

  function close() {
    if (heartbeatTimer) {
      clearInterval(heartbeatTimer);
      heartbeatTimer = null;
    }
    roomManager.destroy();
    wss.clients.forEach(function (ws) {
      try {
        ws.terminate();
      } catch (_err) {
        // ignore
      }
    });
    return new Promise(function (resolve) {
      wss.close(function () {
        if (httpServer.listening) {
          httpServer.close(function () {
            resolve();
          });
        } else {
          resolve();
        }
      });
    });
  }

  return {
    httpServer: httpServer,
    wss: wss,
    roomManager: roomManager,
    start: start,
    close: close,
  };
}

if (require.main === module) {
  var serveStatic =
    process.env.SERVE_STATIC === '1' ||
    process.env.SERVE_STATIC === 'true' ||
    process.argv.indexOf('--static') !== -1;
  var trustProxyAuth =
    process.env.TRUST_PROXY_AUTH === '1' ||
    process.env.TRUST_PROXY_AUTH === 'true' ||
    process.argv.indexOf('--trust-proxy-auth') !== -1;

  var srv = createServer({
    serveStatic: serveStatic,
    trustProxyAuth: trustProxyAuth,
    roomManagerOptions: { stateDir: process.env.HARMONIES_STATE_DIR || process.env.STATE_DIRECTORY },
  });
  srv.start().then(function (addr) {
    var base = 'http://' + addr.address + ':' + addr.port;
    console.log(
      '[harmonies-server] listening on ' +
        base +
        (serveStatic ? ' (game UI at ' + base + '/harmonies/)' : ' (WS + health API)') +
        (trustProxyAuth ? ' [proxy-auth enabled]' : '')
    );
  });

  function shutdown() {
    srv.close().then(function () {
      process.exit(0);
    });
  }
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

module.exports = {
  createServer: createServer,
  DEFAULT_HOST: DEFAULT_HOST,
  DEFAULT_PORT: DEFAULT_PORT,
};
