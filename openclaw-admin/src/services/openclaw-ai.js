const { exec } = require('child_process');
const { promisify } = require('util');
const execAsync = promisify(exec);

/**
 * OpenClaw AI 助手 - 通过 OpenClaw CLI 调用真正的 AI
 */
class OpenClawAI {
  constructor() {
    this.conversationHistory = new Map(); // 每个学员一个对话历史
  }

  /**
   * 与 AI 对话
   * @param {string} studentId - 学员 ID
   * @param {string} message - 用户消息
   * @param {Object} context - 上下文信息（学员设备信息等）
   * @returns {Promise<{reply: string, needsCommand: boolean, command?: string}>}
   */
  async chat(studentId, message, context = {}) {
    try {
      // 构建系统提示
      const systemPrompt = this.buildSystemPrompt(context);
      
      // 获取对话历史
      const history = this.conversationHistory.get(studentId) || [];
      
      // 构建完整的提示
      const fullPrompt = this.buildPrompt(systemPrompt, history, message);
      
      // 调用 OpenClaw AI
      const aiResponse = await this.callOpenClawAI(fullPrompt);
      
      // 解析响应
      const parsed = this.parseResponse(aiResponse);
      
      // 更新对话历史
      history.push({ role: 'user', content: message });
      history.push({ role: 'assistant', content: parsed.reply });
      
      // 保留最近 10 轮对话
      if (history.length > 20) {
        history.splice(0, history.length - 20);
      }
      
      this.conversationHistory.set(studentId, history);
      
      return parsed;
    } catch (error) {
      console.error('AI 对话失败:', error);
      return {
        reply: '抱歉，AI 服务暂时不可用。错误: ' + error.message,
        needsCommand: false
      };
    }
  }

  /**
   * 构建系统提示
   */
  buildSystemPrompt(context) {
    const { studentId, ip, username, system, openclawVersion } = context;
    
    return `你是 OpenClaw 远程管理助手。你正在帮助管理员远程控制学员设备。

**当前学员设备信息：**
- 学员 ID: ${studentId || '未知'}
- IP 地址: ${ip || '未知'}
- 用户名: ${username || '未知'}
- 系统: ${system || '未知'}
- OpenClaw 版本: ${openclawVersion || '未知'}

**你的能力：**
1. 回答关于 OpenClaw 的问题
2. 诊断学员设备问题
3. 执行远程命令（通过 SSH）
4. 提供技术支持和建议

**重要规则：**
- 如果需要执行命令，在回复末尾添加 [COMMAND: 命令内容]
- 命令必须是可以在学员设备上执行的 shell 命令
- Windows 设备使用 PowerShell 命令，macOS/Linux 使用 bash 命令
- 始终考虑安全性，不要执行危险命令
- 用友好、专业的语气交流

**示例：**
用户: "帮我看看 OpenClaw 是否在运行"
你: "好的，我来检查一下 OpenClaw 的运行状态。[COMMAND: openclaw status]"

用户: "磁盘空间还剩多少"
你: "让我查看一下磁盘使用情况。[COMMAND: df -h]"

现在开始对话。`;
  }

  /**
   * 构建完整提示
   */
  buildPrompt(systemPrompt, history, message) {
    let prompt = systemPrompt + '\n\n';
    
    // 添加对话历史
    for (const msg of history) {
      if (msg.role === 'user') {
        prompt += `用户: ${msg.content}\n`;
      } else {
        prompt += `助手: ${msg.content}\n`;
      }
    }
    
    // 添加当前消息
    prompt += `用户: ${message}\n助手: `;
    
    return prompt;
  }

  /**
   * 调用 OpenClaw AI
   */
  async callOpenClawAI(prompt) {
    // 方案 1: 使用 openclaw ask 命令
    try {
      // 转义引号
      const escapedPrompt = prompt.replace(/"/g, '\\"').replace(/\n/g, '\\n');
      const { stdout } = await execAsync(`openclaw ask "${escapedPrompt}"`, {
        timeout: 30000,
        maxBuffer: 1024 * 1024
      });
      return stdout.trim();
    } catch (error) {
      // 如果 openclaw ask 不可用，使用增强的 fallback
      console.warn('openclaw ask 不可用，使用增强模式');
      return this.enhancedFallback(prompt);
    }
  }

  /**
   * 增强的 fallback - 更智能的命令生成
   */
  enhancedFallback(prompt) {
    const message = prompt.split('用户:').pop().trim();
    const lower = message.toLowerCase();
    
    // 检测系统类型
    const isMac = prompt.includes('macOS') || prompt.includes('Darwin');
    const isWindows = prompt.includes('Windows');
    
    // 安装软件
    if (lower.includes('安装') || lower.includes('install')) {
      if (lower.includes('uu') || lower.includes('远程')) {
        if (isMac) {
          return '好的，我来帮你在 Mac 上安装 UU 远程。首先检查是否已安装 Homebrew。[COMMAND: which brew || /bin/bash -c "$(curl -fsSL https://raw.githubusercontent.com/Homebrew/install/HEAD/install.sh)"]';
        } else {
          return '好的，我来帮你下载 UU 远程安装包。[COMMAND: curl -o uu_remote.exe https://uu.163.com/down/uu_remote_setup.exe]';
        }
      }
      
      // 通用安装命令
      const software = message.match(/安装\s*(.+)/)?.[1] || message.match(/install\s+(.+)/)?.[1];
      if (software) {
        if (isMac) {
          return `好的，我来安装 ${software}。[COMMAND: brew install ${software}]`;
        } else {
          return `好的，我来安装 ${software}。[COMMAND: winget install ${software}]`;
        }
      }
    }
    
    // 下载文件
    if (lower.includes('下载') || lower.includes('download')) {
      return '请提供下载链接，我来帮你下载。你可以说："下载 https://example.com/file.zip"';
    }
    
    // 配置/修改文件
    if (lower.includes('配置') || lower.includes('修改') || lower.includes('编辑')) {
      return '请告诉我具体要配置什么文件，以及要做什么修改。';
    }
    
    // 检查设备
    if (lower.includes('检查设备') || lower.includes('硬件信息')) {
      if (isMac) {
        return '让我检查设备硬件信息。[COMMAND: system_profiler SPHardwareDataType]';
      } else {
        return '让我检查设备硬件信息。[COMMAND: systeminfo | findstr /C:"System Model" /C:"Processor" /C:"Total Physical Memory"]';
      }
    }
    
    // 运行脚本
    if (lower.includes('运行脚本') || lower.includes('执行脚本')) {
      return '请提供脚本路径或脚本内容，我来帮你执行。';
    }
    
    // 查看进程
    if (lower.includes('进程') || lower.includes('process')) {
      const cmd = isWindows ? 'tasklist' : 'ps aux';
      return `查看运行中的进程。[COMMAND: ${cmd}]`;
    }
    
    // 网络相关
    if (lower.includes('网络') || lower.includes('ip') || lower.includes('network')) {
      const cmd = isWindows ? 'ipconfig' : 'ifconfig';
      return `查看网络配置。[COMMAND: ${cmd}]`;
    }
    
    // 如果包含明确的命令关键词，尝试直接执行
    if (lower.includes('执行') || lower.includes('运行')) {
      const cmdMatch = message.match(/[执行运行]\s*[：:]\s*(.+)/);
      if (cmdMatch) {
        return `好的，执行命令。[COMMAND: ${cmdMatch[1]}]`;
      }
    }
    
    // 调用原来的 fallback
    return this.fallbackResponse(prompt);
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
   * 备用响应（当 OpenClaw AI 不可用时）
   */
  fallbackResponse(prompt) {
    // 简单的关键词匹配
    const message = prompt.split('用户:').pop().trim();
    const lower = message.toLowerCase();
    
    // 检测系统类型
    const isMac = prompt.includes('macOS') || prompt.includes('Darwin');
    const isWindows = prompt.includes('Windows');
    
    if (lower.includes('状态') || lower.includes('运行')) {
      return '好的，我来检查 OpenClaw 的运行状态。[COMMAND: openclaw status]';
    }
    
    if (lower.includes('系统') || lower.includes('信息')) {
      const cmd = isWindows ? 'systeminfo' : 'uname -a';
      return `让我查看系统信息。[COMMAND: ${cmd}]`;
    }
    
    if (lower.includes('磁盘') || lower.includes('空间')) {
      const cmd = isWindows ? 'wmic logicaldisk get caption,size,freespace' : 'df -h';
      return `查看磁盘空间使用情况。[COMMAND: ${cmd}]`;
    }
    
    if (lower.includes('重启') || lower.includes('restart')) {
      return '好的，我来重启 OpenClaw 网关服务。[COMMAND: openclaw gateway restart]';
    }
    
    if (lower.includes('日志') || lower.includes('log')) {
      const cmd = isWindows 
        ? 'Get-Content $env:USERPROFILE\\.openclaw\\logs\\gateway.log -Tail 50'
        : 'tail -50 ~/.openclaw/logs/gateway.log';
      return `查看最近的日志记录。[COMMAND: ${cmd}]`;
    }
    
    if (lower.includes('进程') || lower.includes('process')) {
      const cmd = isWindows ? 'tasklist | findstr node' : 'ps aux | grep node';
      return `查看运行中的进程。[COMMAND: ${cmd}]`;
    }
    
    if (lower.includes('当前目录') || lower.includes('文件')) {
      const cmd = isWindows ? 'dir' : 'ls -la';
      return `查看当前目录的文件。[COMMAND: ${cmd}]`;
    }
    
    // 默认回复
    return '我可以帮你：\n' +
           '• 检查 OpenClaw 运行状态\n' +
           '• 查看系统信息和磁盘空间\n' +
           '• 重启服务\n' +
           '• 查看日志\n' +
           '• 执行其他命令\n\n' +
           '你想做什么？';
  }

  /**
   * 清除对话历史
   */
  clearHistory(studentId) {
    this.conversationHistory.delete(studentId);
  }
}

module.exports = OpenClawAI;
