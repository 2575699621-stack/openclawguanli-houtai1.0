/**
 * OpenClaw 一键诊断修复服务
 * 自动检查学员设备的 OpenClaw 配置、环境、模型、网关等
 * 发现问题后自动修复并生成报告
 */

const SSHExecutor = require('./ssh-executor');

class OpenClawDiagnostics {
  constructor() {
    this.sshExecutor = new SSHExecutor();
  }

  /**
   * 在目标机器上执行命令（自动加前缀处理 PATH 等）
   */
  async exec(sshConfig, command) {
    const prefix = sshConfig.cmdPrefix || '';
    return this.sshExecutor.execute(sshConfig, prefix + command);
  }

  /**
   * 执行完整诊断
   */
  async diagnose(sshConfig) {
    const checkList = [
      { name: 'SSH 连接检查', check: () => this.checkSSH(sshConfig) },
      { name: 'Node.js 版本检查', check: () => this.checkNode(sshConfig), fix: () => this.fixNode(sshConfig) },
      { name: 'OpenClaw 安装检查', check: () => this.checkInstalled(sshConfig), fix: () => this.fixInstalled(sshConfig) },
      { name: 'OpenClaw 版本检查', check: () => this.checkVersion(sshConfig), fix: () => this.fixVersion(sshConfig) },
      { name: '网关状态检查', check: () => this.checkGateway(sshConfig), fix: () => this.fixGateway(sshConfig) },
      { name: '模型配置检查', check: () => this.checkModel(sshConfig) },
      { name: 'API Key 检查', check: () => this.checkApiKey(sshConfig) },
      { name: '磁盘空间检查', check: () => this.checkDisk(sshConfig) },
      { name: '网络连接检查', check: () => this.checkNetwork(sshConfig) },
      { name: '日志错误检查', check: () => this.checkLogs(sshConfig), fix: () => this.fixLogs(sshConfig) },
    ];

    const report = {
      timestamp: new Date().toISOString(),
      device: { host: sshConfig.host, username: sshConfig.username },
      checks: [],
      summary: { total: checkList.length, passed: 0, failed: 0, fixed: 0 }
    };

    console.log(`🔍 开始诊断 ${sshConfig.host} (${sshConfig.isMac ? 'macOS' : sshConfig.isWindows ? 'Windows' : 'Unknown'})...\n`);

    for (const item of checkList) {
      console.log(`📋 ${item.name}...`);
      const result = { name: item.name, status: 'unknown', message: '', fixed: false };

      try {
        const checkResult = await item.check();

        if (checkResult.passed) {
          result.status = 'passed';
          result.message = checkResult.message;
          report.summary.passed++;
          console.log(`  ✅ ${result.message}`);
        } else {
          result.status = 'failed';
          result.message = checkResult.message;
          report.summary.failed++;
          console.log(`  ❌ ${result.message}`);

          // 尝试修复
          if (item.fix) {
            console.log(`  🔧 尝试修复...`);
            try {
              const fixResult = await item.fix();
              if (fixResult.success) {
                result.fixed = true;
                result.status = 'fixed';
                result.message += ` → ✅ ${fixResult.message}`;
                report.summary.fixed++;
                report.summary.failed--;
                console.log(`  ✅ ${fixResult.message}`);
              } else {
                result.message += ` → ⚠️ ${fixResult.message}`;
                console.log(`  ⚠️ ${fixResult.message}`);
              }
            } catch (e) {
              result.message += ` → ❌ 修复异常: ${e.message}`;
            }
          }
        }
      } catch (error) {
        result.status = 'error';
        result.message = `检查失败: ${error.message}`;
        report.summary.failed++;
        console.log(`  ❌ ${result.message}`);
      }

      report.checks.push(result);
    }

    return report;
  }

  // ==================== 检查方法 ====================

  async checkSSH(config) {
    const result = await this.exec(config, 'echo "ok"');
    if (result.success) {
      return { passed: true, message: 'SSH 连接正常' };
    }
    return { passed: false, message: `SSH 连接失败: ${result.error}` };
  }

  async checkNode(config) {
    const result = await this.exec(config, 'node --version');
    if (result.success && result.output) {
      const version = result.output.trim();
      const major = parseInt(version.replace('v', '').split('.')[0]);
      if (major >= 18) {
        return { passed: true, message: `Node.js ${version}` };
      }
      return { passed: false, message: `Node.js 版本过低: ${version} (需要 >= 18)` };
    }
    return { passed: false, message: 'Node.js 未安装' };
  }

  async fixNode(config) {
    // 尝试通过 nvm 安装
    const result = await this.exec(config, 'export NVM_DIR="$HOME/.nvm"; [ -s "$NVM_DIR/nvm.sh" ] && . "$NVM_DIR/nvm.sh"; nvm install --lts 2>&1');
    if (result.success) {
      return { success: true, message: '已通过 nvm 安装最新 LTS 版本' };
    }
    return { success: false, message: '请手动安装 Node.js >= 18' };
  }

  async checkInstalled(config) {
    const result = await this.exec(config, 'which openclaw 2>/dev/null || where openclaw 2>nul');
    if (result.success && result.output.trim()) {
      return { passed: true, message: `已安装: ${result.output.trim()}` };
    }
    return { passed: false, message: 'OpenClaw 未安装' };
  }

  async fixInstalled(config) {
    const result = await this.exec(config, 'npm install -g openclaw 2>&1');
    if (result.success) {
      return { success: true, message: 'OpenClaw 已安装' };
    }
    return { success: false, message: `安装失败: ${result.error || result.output}` };
  }

  async checkVersion(config) {
    const result = await this.exec(config, 'openclaw --version');
    if (result.success && result.output) {
      const version = result.output.trim();
      return { passed: true, message: `版本: ${version}`, version };
    }
    return { passed: false, message: '无法获取版本信息' };
  }

  async fixVersion(config) {
    const result = await this.exec(config, 'npm update -g openclaw 2>&1');
    if (result.success) {
      return { success: true, message: '已更新到最新版本' };
    }
    return { success: false, message: `更新失败: ${result.error}` };
  }

  async checkGateway(config) {
    const result = await this.exec(config, 'openclaw gateway status 2>&1');
    if (result.success && result.output) {
      const output = result.output.toLowerCase();
      if (output.includes('running') || output.includes('online') || output.includes('pid')) {
        return { passed: true, message: '网关运行中' };
      }
    }
    return { passed: false, message: '网关未运行' };
  }

  async fixGateway(config) {
    // 先尝试 install（macOS 需要注册 launchd 服务）
    await this.exec(config, 'openclaw gateway install 2>&1');
    await new Promise(r => setTimeout(r, 2000));
    // 再启动
    const result = await this.exec(config, 'openclaw gateway start 2>&1');
    await new Promise(r => setTimeout(r, 3000));
    const check = await this.exec(config, 'openclaw gateway status 2>&1');
    if (check.success && (check.output.toLowerCase().includes('running') || check.output.toLowerCase().includes('pid'))) {
      return { success: true, message: '网关已安装并启动' };
    }
    return { success: false, message: `启动失败: ${check.output || check.error || result.output || result.error}` };
  }

  async checkModel(config) {
    // 读取配置文件检查模型
    const result = await this.exec(config, 'cat ~/.openclaw/gateway.yaml 2>/dev/null || type %USERPROFILE%\\.openclaw\\gateway.yaml 2>nul');
    if (result.success && result.output) {
      if (result.output.includes('model') || result.output.includes('default')) {
        return { passed: true, message: '模型已配置' };
      }
    }
    return { passed: false, message: '未找到模型配置' };
  }

  async checkApiKey(config) {
    // 检查环境变量或配置中是否有 API key
    const result = await this.exec(config, 'cat ~/.openclaw/gateway.yaml 2>/dev/null | grep -i "key\\|api" || echo "not_found"');
    if (result.success && result.output && !result.output.includes('not_found')) {
      return { passed: true, message: 'API Key 已配置' };
    }
    return { passed: false, message: '未配置 API Key' };
  }

  async checkDisk(config) {
    const cmd = config.isWindows
      ? 'wmic logicaldisk where "DeviceID=\'C:\'" get FreeSpace /value'
      : 'df -h / | tail -1';
    const result = await this.exec(config, cmd);
    if (result.success && result.output) {
      // macOS/Linux: 检查使用率
      const match = result.output.match(/(\d+)%/);
      if (match) {
        const usage = parseInt(match[1]);
        if (usage < 90) {
          return { passed: true, message: `磁盘使用率 ${usage}%` };
        }
        return { passed: false, message: `磁盘使用率过高: ${usage}%` };
      }
      return { passed: true, message: '磁盘空间正常' };
    }
    return { passed: false, message: '无法检查磁盘空间' };
  }

  async checkNetwork(config) {
    const cmd = config.isWindows ? 'ping -n 1 8.8.8.8' : 'ping -c 1 -W 5 8.8.8.8';
    const result = await this.exec(config, cmd);
    if (result.success) {
      return { passed: true, message: '网络连接正常' };
    }
    return { passed: false, message: '网络连接异常' };
  }

  async checkLogs(config) {
    const cmd = config.isWindows
      ? 'type %USERPROFILE%\\.openclaw\\logs\\gateway.log 2>nul | findstr /i "error fatal"'
      : 'tail -200 ~/.openclaw/logs/gateway.log 2>/dev/null | grep -i "error\\|fatal" | tail -5';
    const result = await this.exec(config, cmd);
    if (!result.output || result.output.trim() === '') {
      return { passed: true, message: '日志中无错误' };
    }
    return { passed: false, message: '日志中发现错误', details: result.output.trim() };
  }

  async fixLogs(config) {
    const cmd = config.isWindows
      ? 'del /q %USERPROFILE%\\.openclaw\\logs\\*.log 2>nul'
      : 'rm -f ~/.openclaw/logs/*.log 2>/dev/null';
    await this.exec(config, cmd);
    return { success: true, message: '已清理日志文件' };
  }
}

module.exports = OpenClawDiagnostics;
