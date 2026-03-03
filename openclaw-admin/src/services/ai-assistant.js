// AI 助手 - 将自然语言转换为命令
class AIAssistant {
  constructor() {
    // 命令模板库
    this.commandPatterns = [
      {
        keywords: ['检查', '查看', '状态', 'openclaw', '龙虾'],
        command: 'openclaw status',
        description: '检查 OpenClaw 运行状态'
      },
      {
        keywords: ['网关', 'gateway'],
        command: 'openclaw gateway status',
        description: '检查网关状态'
      },
      {
        keywords: ['重启', '重新启动', 'restart'],
        command: 'openclaw gateway restart',
        description: '重启网关服务'
      },
      {
        keywords: ['系统', '信息', 'system'],
        command: process.platform === 'win32' ? 'systeminfo' : 'uname -a',
        description: '查看系统信息'
      },
      {
        keywords: ['磁盘', '空间', 'disk'],
        command: process.platform === 'win32' ? 'wmic logicaldisk get size,freespace,caption' : 'df -h',
        description: '查看磁盘空间'
      },
      {
        keywords: ['进程', 'process'],
        command: process.platform === 'win32' ? 'tasklist | findstr openclaw' : 'ps aux | grep openclaw',
        description: '查看 OpenClaw 进程'
      },
      {
        keywords: ['日志', 'log'],
        command: process.platform === 'win32' 
          ? 'type %USERPROFILE%\\.openclaw\\logs\\gateway.log | more' 
          : 'tail -n 50 ~/.openclaw/logs/gateway.log',
        description: '查看最近日志'
      },
      {
        keywords: ['版本', 'version'],
        command: 'openclaw --version',
        description: '查看 OpenClaw 版本'
      }
    ];
  }

  /**
   * 分析用户消息，返回建议的命令
   */
  analyzeMessage(message) {
    const lowerMessage = message.toLowerCase();
    
    // 匹配命令模式
    for (const pattern of this.commandPatterns) {
      const matched = pattern.keywords.some(keyword => 
        lowerMessage.includes(keyword.toLowerCase())
      );
      
      if (matched) {
        return {
          command: pattern.command,
          description: pattern.description,
          confidence: 'high'
        };
      }
    }

    // 如果没有匹配，返回帮助信息
    return null;
  }

  /**
   * 生成友好的回复
   */
  generateReply(message, commandResult) {
    if (!commandResult) {
      return {
        reply: '抱歉，我不太理解你的意思。你可以试试：\n\n' +
               '• "检查 OpenClaw 状态"\n' +
               '• "查看系统信息"\n' +
               '• "重启网关"\n' +
               '• "查看磁盘空间"\n' +
               '• "查看日志"',
        command: null,
        output: null
      };
    }

    const { command, description } = commandResult;
    
    return {
      reply: `好的，我来${description}`,
      command: command,
      needsExecution: true
    };
  }

  /**
   * 分析命令输出，生成友好的解释
   */
  explainOutput(command, output, success) {
    if (!success) {
      return `执行失败了。可能的原因：\n• OpenClaw 未安装或未在 PATH 中\n• 权限不足\n• 服务未运行`;
    }

    // 根据命令类型分析输出
    if (command.includes('status')) {
      if (output.includes('running') || output.includes('online')) {
        return '✅ 一切正常！OpenClaw 正在运行。';
      } else if (output.includes('stopped') || output.includes('offline')) {
        return '⚠️ OpenClaw 未运行。建议执行 `openclaw gateway start` 启动服务。';
      }
    }

    if (command.includes('disk') || command.includes('df')) {
      // 简单的磁盘空间分析
      return '磁盘空间信息如上。如果剩余空间不足 10%，建议清理。';
    }

    return '命令执行完成，结果如上。';
  }
}

module.exports = AIAssistant;
