const { WebSocketServer } = require('ws');
const net = require('net');
const http = require('http');
const path = require('path');
const fs = require('fs');

class VNCProxy {
  constructor() {
    this.proxies = {}; // student_id -> { server, port }
    this.nextPort = 6080;
  }

  start(studentId, vncHost, vncPort = 5900) {
    // 如果已有代理在运行
    if (this.proxies[studentId]) {
      return { success: true, port: this.proxies[studentId].port };
    }

    const wsPort = this.nextPort++;
    const noVNCPath = path.join(__dirname, '../../../noVNC');

    // 创建 HTTP server 来服务 noVNC 静态文件
    const httpServer = http.createServer((req, res) => {
      let filePath = path.join(noVNCPath, req.url === '/' ? '/vnc.html' : req.url);
      // 去掉 query string
      filePath = filePath.split('?')[0];
      
      const extname = path.extname(filePath);
      const contentTypes = {
        '.html': 'text/html',
        '.js': 'application/javascript',
        '.css': 'text/css',
        '.png': 'image/png',
        '.svg': 'image/svg+xml',
        '.ico': 'image/x-icon',
      };
      
      fs.readFile(filePath, (err, content) => {
        if (err) {
          res.writeHead(404);
          res.end('Not found');
          return;
        }
        res.writeHead(200, { 
          'Content-Type': contentTypes[extname] || 'application/octet-stream',
          'Access-Control-Allow-Origin': '*'
        });
        res.end(content);
      });
    });

    // WebSocket 代理（带认证类型过滤）
    const wss = new WebSocketServer({ server: httpServer, path: '/websockify' });

    wss.on('connection', (ws) => {
      console.log(`[VNC] WebSocket 连接: ${studentId} -> ${vncHost}:${vncPort}`);
      
      const tcp = net.createConnection(vncPort, vncHost, () => {
        console.log(`[VNC] TCP 连接成功: ${vncHost}:${vncPort}`);
      });

      // 握手阶段标记
      let handshakeState = 0; // 0=等版本, 1=等认证类型, 2=透传

      tcp.on('data', (data) => {
        try {
          if (ws.readyState !== 1) return;

          // 状态0: 服务端发送版本号 (如 "RFB 003.008\n")
          if (handshakeState === 0) {
            ws.send(data);
            handshakeState = 1;
            return;
          }

          // 状态1: 服务端发送支持的认证类型列表
          // 格式: [numTypes(1byte)] [type1, type2, ...]
          if (handshakeState === 1) {
            const numTypes = data[0];
            const types = [];
            for (let i = 1; i <= numTypes; i++) {
              types.push(data[i]);
            }
            console.log(`[VNC] 原始认证类型: ${types.join(', ')} (2=VNC, 30=ARD)`);

            // 如果包含 VNC Auth (type 2)，只保留它
            if (types.includes(2)) {
              const filtered = Buffer.from([1, 2]); // 1个类型: VNC Auth
              console.log(`[VNC] 过滤后只保留 VNC Auth (type 2)`);
              ws.send(filtered);
            } else {
              // 没有VNC Auth，原样转发
              ws.send(data);
            }
            handshakeState = 2;
            return;
          }

          // 状态2: 正常透传
          ws.send(data);
        } catch (e) {
          console.error('[VNC] WS send error:', e.message);
        }
      });

      ws.on('message', (msg) => {
        try {
          tcp.write(Buffer.from(msg));
        } catch (e) {
          console.error('[VNC] TCP write error:', e.message);
        }
      });

      ws.on('close', () => {
        console.log(`[VNC] WebSocket 断开: ${studentId}`);
        tcp.end();
      });

      tcp.on('close', () => {
        console.log(`[VNC] TCP 断开: ${studentId}`);
        ws.close();
      });

      tcp.on('error', (err) => {
        console.error(`[VNC] TCP 错误: ${err.message}`);
        ws.close();
      });

      ws.on('error', (err) => {
        console.error(`[VNC] WS 错误: ${err.message}`);
        tcp.end();
      });
    });

    httpServer.listen(wsPort, () => {
      console.log(`[VNC] 代理启动: ws://localhost:${wsPort}/websockify -> ${vncHost}:${vncPort}`);
    });

    this.proxies[studentId] = { server: httpServer, port: wsPort };
    return { success: true, port: wsPort };
  }

  stop(studentId) {
    if (this.proxies[studentId]) {
      this.proxies[studentId].server.close();
      delete this.proxies[studentId];
    }
  }

  getStatus(studentId) {
    return this.proxies[studentId] || null;
  }
}

module.exports = VNCProxy;
