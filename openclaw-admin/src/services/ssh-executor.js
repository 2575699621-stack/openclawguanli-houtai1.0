const { Client } = require('ssh2');

class SSHExecutor {
  constructor(config = {}) {
    this.timeout = config.timeout || parseInt(process.env.SSH_TIMEOUT) || 30000;
    this.keepaliveInterval = config.keepaliveInterval || 
      parseInt(process.env.SSH_KEEPALIVE_INTERVAL) || 10000;
  }

  /**
   * 执行 SSH 命令
   * @param {Object} options - 连接选项
   * @param {string} options.host - 主机地址
   * @param {number} options.port - SSH 端口
   * @param {string} options.username - 用户名
   * @param {string} options.password - 密码（可选）
   * @param {string} options.privateKey - 私钥（可选）
   * @param {string} command - 要执行的命令
   * @returns {Promise<{success: boolean, output?: string, error?: string}>}
   */
  async execute(options, command) {
    return new Promise((resolve) => {
      const conn = new Client();
      let output = '';
      let errorOutput = '';
      let isResolved = false;

      const timeout = setTimeout(() => {
        if (!isResolved) {
          isResolved = true;
          conn.end();
          resolve({
            success: false,
            error: '命令执行超时'
          });
        }
      }, this.timeout);

      conn.on('ready', () => {
        conn.exec(command, (err, stream) => {
          if (err) {
            clearTimeout(timeout);
            if (!isResolved) {
              isResolved = true;
              resolve({
                success: false,
                error: err.message
              });
            }
            conn.end();
            return;
          }

          stream.on('close', (code) => {
            clearTimeout(timeout);
            conn.end();
            if (!isResolved) {
              isResolved = true;
              resolve({
                success: code === 0,
                output: output.trim(),
                error: errorOutput.trim() || undefined
              });
            }
          });

          stream.on('data', (data) => {
            output += data.toString();
          });

          stream.stderr.on('data', (data) => {
            errorOutput += data.toString();
          });
        });
      });

      conn.on('error', (err) => {
        clearTimeout(timeout);
        if (!isResolved) {
          isResolved = true;
          resolve({
            success: false,
            error: `SSH 连接失败: ${err.message}`
          });
        }
      });

      // 连接配置
      const connectConfig = {
        host: options.host,
        port: options.port || 22,
        username: options.username,
        readyTimeout: this.timeout,
        keepaliveInterval: this.keepaliveInterval
      };

      if (options.password) {
        connectConfig.password = options.password;
      } else if (options.privateKey) {
        connectConfig.privateKey = options.privateKey;
      }

      conn.connect(connectConfig);
    });
  }
}

module.exports = SSHExecutor;
