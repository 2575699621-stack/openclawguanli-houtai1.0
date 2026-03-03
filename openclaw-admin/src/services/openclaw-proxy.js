const { exec } = require('child_process');
const { promisify } = require('util');
const execAsync = promisify(exec);

/**
 * OpenClaw Proxy - 通过 sessions_send 直接与主 OpenClaw AI 对话
 */
class OpenClawProxy {
  constructor() {
    this.sessionLabel = 'openclaw-remote-control';
  }

  /**
   * 与主 OpenClaw AI 对话
   * @param {Object} sshConfig - SSH 配置（学员设备信息）
   * @param {string} message - 用户消息
   * @returns {Promise<{success: boolean, reply?: string, error?: string}>}
   */
  async chat(sshConfig, message) {
    try {
      // 构建上下文信息
      const context = `
当前正在远程控制学员设备：
- IP: ${sshConfig.host}
- 用户: ${sshConfig.username}
- 系统: ${this.detectOS(sshConfig)}

用户请求: ${message}

请帮助用户完成这个任务。如果需要执行命令，请在回复中包含 [COMMAND: 命令内容]。
`;

      // 使用 sessions_send 发送到主 OpenClaw AI
      const response = await this.sendToMainAI(context);
      
      // 解析响应
      const parsed = this.parseResponse(response);
      
      // 如果需要执行命令，执行它
      if (parsed.needsCommand) {
        const cmdResult = await this.executeCommand(sshConfig, parsed.command);
        
        // 将命令结果添加到回复中
        if (cmdResult.success) {
          parsed.reply += '\n\n```\n' + cmdResult.output + '\n```';
        } else {
          parsed.reply += '\n\n❌ 执行失败: ' + cmdResult.error;
        }
      }
      
      return {
        success: true,
        reply: parsed.reply
      };
    } catch (error) {
      console.error('OpenClaw Proxy 错误:', error);
      return {
        success: false,
        error: error.message
      };
    }
  }

  /**
   * 发送消息到主 OpenClaw AI
   */
  async sendToMainAI(message) {
    try {
      // 使用 openclaw CLI 发送消息
      const { stdout } = await execAsync(
        `openclaw sessions send --label "${this.sessionLabel}" --message "${message.replace(/"/g, '\\"')}" --timeout 30`,
        { timeout: 35000 }
      );
      
      return stdout.trim();
    } catch (error) {
      // 如果 sessions_send 不可用，使用 ask
      try {
        const { stdout } = await execAsync(
          `openclaw ask "${message.replace(/"/g, '\\"')}"`,
          { timeout: 30000 }
        );
        return stdout.trim();
      } catch (askError) {
        throw new Error('无法连接到 OpenClaw AI: ' + askError.message);
      }
    }
  }

  /**
   * 解析 AI 响应
   */
  parseResponse(response) {
    // 检查是否包含命令
    const commandMatch = response.match(/\[COMMAND:\s*(.+?)\]/);
    
    if (commandMatch) {
      const command = commandMatch[1].trim();
      const reply = response.replace(/\[COMMAND:.+?\]/, '').trim();
      
      return {
        reply,
        needsCommand: true,
        command
      };
    }
    
    return {
      reply: response,
      needsCommand: false
    };
  }

  /**
   * 执行命令
   */
  async executeCommand(sshConfig, command) {
    const SSHExecutor = require('./ssh-executor');
    const sshExecutor = new SSHExecutor();
    
    try {
      const result = await sshExecutor.execute(sshConfig, command);
      return result;
    } catch (error) {
      return {
        success: false,
        error: error.message
      };
    }
  }

  /**
   * 检测操作系统
   */
  detectOS(sshConfig) {
    // 可以通过 username 或其他信息推断
    // 这里简化处理
    return 'Unknown';
  }
}

module.exports = OpenClawProxy;
