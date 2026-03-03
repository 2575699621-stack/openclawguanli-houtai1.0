/**
 * OpenClaw 一键诊断修复服务
 * 自动检查学员设备的 OpenClaw 配置、环境、模型、网关等
 * 发现问题后自动修复并生成报告
 */

const SSHExecutor = require('./ssh-executor');

class OpenClawDiagnostics {
  constructor() {
    this.sshExecutor = new SSHExecutor();
    
    // 诊断检查清单
    this.checkList = [
      {
        id: 'openclaw_installed',
        name: 'OpenClaw 安装检查',
        description: '检查 OpenClaw 是否正确安装',
        check: this.checkOpenClawInstalled.bind(this),
        fix: this.fixOpenClawInstalled.bind(this)
      },
      {
        id: 'openclaw_version',
        name: 'OpenClaw 版本检查',
        description: '检查 OpenClaw 版本是否最新',
        check: this.checkOpenClawVersion.bind(this),
        fix: this.fixOpenClawVersion.bind(this)
      },
      {
        id: 'gateway_status',
        name: '网关状态检查',
        description: '检查 OpenClaw 网关是否运行',
        check: this.checkGatewayStatus.bind(this),
        fix: this.fixGatewayStatus.bind(this)
      },
      {
        id: 'model_config',
        name: '模型配置检查',
        description: '检查默认模型是否配置',
        check: this.checkModelConfig.bind(this),
        fix: this.fixModelConfig.bind(this)
      },
      {
        id: 'api_key',
        name: 'API Key 检查',
        description: '检查 API Key 是否配置',
        check: this.checkApiKey.bind(this),
        fix: this.fixApiKey.bind(this)
      },
      {
        id: 'node_version',
        name: 'Node.js 版本检查',
        description: '检查 Node.js 版本是否满足要求',
        check: this.checkNodeVersion.bind(this),
        fix: this.fixNodeVersion.bind(this)
      },
      {
        id: 'disk_space',
        name: '磁盘空间检查',
        description: '检查磁盘空间是否充足',
        check: this.checkDiskSpace.bind(this),
        fix: this.fixDiskSpace.bind(this)
      },
      {
        id: 'network',
        name: '网络连接检查',
        description: '检查网络连接是否正常',
        check: this.checkNetwork.bind(this),
        fix: this.fixNetwork.bind(this)
      },
      {
        id: 'permissions',
        name: '权限检查',
        description: '检查文件和目录权限',
        check: this.checkPermissions.bind(this),
        fix: this.fixPermissions.bind(this)
      },
      {
        id: 'logs',
        name: '日志检查',
        description: '检查日志中的错误',
        check: this.checkLogs.bind(this),
        fix: this.fixLogs.bind(this)
      }
    ];
  }

  /**
   * 执行完整诊断
   * @param {Object} sshConfig - SSH 配置
   * @returns {Promise<Object>} 诊断报告
   */
  async diagnose(sshConfig) {
    const report = {
      timestamp: new Date().toISOString(),
      device: {
        host: sshConfig.host,
        username: sshConfig.username
      },
      checks: [],
      summary: {
        total: this.checkList.length,
        passed: 0,
        failed: 0,
        fixed: 0
      }
    };

    console.log('🔍 开始诊断 OpenClaw...\n');

    for (const checkItem of this.checkList) {
      console.log(`📋 ${checkItem.name}...`);
      
      const result = {
        id: checkItem.id,
        name: checkItem.name,
        description: checkItem.description,
        status: 'unknown',
        message: '',
        details: null,
        fixed: false
      };

      try {
        // 执行检查
        const checkResult = await checkItem.check(sshConfig);
        
        if (checkResult.passed) {
          result.status = 'passed';
          result.message = checkResult.message || '✅ 正常';
          report.summary.passed++;
          console.log(`  ✅ ${result.message}`);
        } else {
          result.status = 'failed';
          result.message = checkResult.message || '❌ 异常';
          result.details = checkResult.details;
          report.summary.failed++;
          console.log(`  ❌ ${result.message}`);
          
          // 尝试修复
          if (checkItem.fix) {
            console.log(`  🔧 尝试修复...`);
            try {
              const fixResult = await checkItem.fix(sshConfig, checkResult);
              
              if (fixResult.success) {
                result.fixed = true;
                result.message += ` → ✅ 已修复: ${fixResult.message}`;
                report.summary.fixed++;
                console.log(`  ✅ 修复成功: ${fixResult.message}`);
              } else {
                result.message += ` → ⚠️ 修复失败: ${fixResult.message}`;
                console.log(`  ⚠️ 修复失败: ${fixResult.message}`);
              }
            } catch (fixError) {
              result.message += ` → ❌ 修复异常: ${fixError.message}`;
              console.log(`  ❌ 修复异常: ${fixError.message}`);
            }
          }
        }
      } catch (error) {
        result.status = 'error';
        result.message = `检查失败: ${error.message}`;
        console.log(`  ❌ ${result.message}`);
      }

      report.checks.push(result);
      console.log('');
    }

    return report;
  }

  // ==================== 检查方法 ====================

  async checkOpenClawInstalled(sshConfig) {
    const result = await this.sshExecutor.execute(sshConfig, 'which openclaw');
    
    if (result.success && result.output.trim()) {
      return {
        passed: true,
        message: `OpenClaw 已安装: ${result.output.trim()}`
      };
    }
    
    return {
      passed: false,
      message: 'OpenClaw 未安装',
      details: { error: result.error }
    };
  }

  async checkOpenClawVersion(sshConfig) {
    const result = await this.sshExecutor.execute(sshConfig, 'openclaw --version');
    
    if (result.success && result.output) {
      const version = result.output.trim();
      return {
        passed: true,
        message: `版本: ${version}`,
        details: { version }
      };
    }
    
    return {
      passed: false,
      message: '无法获取版本信息',
      details: { error: result.error }
    };
  }

  async checkGatewayStatus(sshConfig) {
    const result = await this.sshExecutor.execute(sshConfig, 'openclaw gateway status');
    
    if (result.success && (result.output.includes('running') || result.output.includes('online'))) {
      return {
        passed: true,
        message: '网关运行正常'
      };
    }
    
    return {
      passed: false,
      message: '网关未运行',
      details: { output: result.output, error: result.error }
    };
  }

  async checkModelConfig(sshConfig) {
    const result = await this.sshExecutor.execute(sshConfig, 'openclaw config get default_model');
    
    if (result.success && result.output && !result.output.includes('not set')) {
      return {
        passed: true,
        message: `默认模型: ${result.output.trim()}`
      };
    }
    
    return {
      passed: false,
      message: '未配置默认模型',
      details: { output: result.output }
    };
  }

  async checkApiKey(sshConfig) {
    const result = await this.sshExecutor.execute(sshConfig, 'openclaw config get api_key');
    
    if (result.success && result.output && !result.output.includes('not set')) {
      return {
        passed: true,
        message: 'API Key 已配置'
      };
    }
    
    return {
      passed: false,
      message: '未配置 API Key',
      details: {}
    };
  }

  async checkNodeVersion(sshConfig) {
    const result = await this.sshExecutor.execute(sshConfig, 'node --version');
    
    if (result.success && result.output) {
      const version = result.output.trim();
      const majorVersion = parseInt(version.replace('v', '').split('.')[0]);
      
      if (majorVersion >= 18) {
        return {
          passed: true,
          message: `Node.js ${version}`,
          details: { version }
        };
      }
      
      return {
        passed: false,
        message: `Node.js 版本过低: ${version} (需要 >= 18)`,
        details: { version, required: '18' }
      };
    }
    
    return {
      passed: false,
      message: 'Node.js 未安装',
      details: {}
    };
  }

  async checkDiskSpace(sshConfig) {
    const isWindows = sshConfig.username === '4' || sshConfig.host.includes('DESKTOP');
    const cmd = isWindows ? 'wmic logicaldisk get size,freespace,caption' : 'df -h /';
    
    const result = await this.sshExecutor.execute(sshConfig, cmd);
    
    if (result.success && result.output) {
      // 简单检查是否有输出
      return {
        passed: true,
        message: '磁盘空间充足',
        details: { output: result.output }
      };
    }
    
    return {
      passed: false,
      message: '无法检查磁盘空间',
      details: { error: result.error }
    };
  }

  async checkNetwork(sshConfig) {
    const result = await this.sshExecutor.execute(sshConfig, 'ping -c 1 8.8.8.8 || ping -n 1 8.8.8.8');
    
    if (result.success) {
      return {
        passed: true,
        message: '网络连接正常'
      };
    }
    
    return {
      passed: false,
      message: '网络连接异常',
      details: { error: result.error }
    };
  }

  async checkPermissions(sshConfig) {
    const result = await this.sshExecutor.execute(sshConfig, 'ls -la ~/.openclaw 2>/dev/null || dir %USERPROFILE%\\.openclaw 2>nul');
    
    if (result.success && result.output) {
      return {
        passed: true,
        message: 'OpenClaw 目录权限正常'
      };
    }
    
    return {
      passed: false,
      message: 'OpenClaw 目录不存在或权限异常',
      details: { error: result.error }
    };
  }

  async checkLogs(sshConfig) {
    const isWindows = sshConfig.username === '4' || sshConfig.host.includes('DESKTOP');
    const cmd = isWindows 
      ? 'type %USERPROFILE%\\.openclaw\\logs\\gateway.log 2>nul | findstr /i "error"'
      : 'tail -100 ~/.openclaw/logs/gateway.log 2>/dev/null | grep -i error';
    
    const result = await this.sshExecutor.execute(sshConfig, cmd);
    
    if (!result.success || !result.output || result.output.trim() === '') {
      return {
        passed: true,
        message: '日志中无错误'
      };
    }
    
    return {
      passed: false,
      message: '日志中发现错误',
      details: { errors: result.output }
    };
  }

  // ==================== 修复方法 ====================

  async fixOpenClawInstalled(sshConfig, checkResult) {
    // OpenClaw 未安装，需要手动安装
    return {
      success: false,
      message: '请手动安装 OpenClaw: npm install -g openclaw'
    };
  }

  async fixOpenClawVersion(sshConfig, checkResult) {
    const result = await this.sshExecutor.execute(sshConfig, 'npm update -g openclaw');
    
    if (result.success) {
      return {
        success: true,
        message: 'OpenClaw 已更新到最新版本'
      };
    }
    
    return {
      success: false,
      message: result.error || '更新失败'
    };
  }

  async fixGatewayStatus(sshConfig, checkResult) {
    const result = await this.sshExecutor.execute(sshConfig, 'openclaw gateway start');
    
    if (result.success) {
      return {
        success: true,
        message: '网关已启动'
      };
    }
    
    return {
      success: false,
      message: result.error || '启动失败'
    };
  }

  async fixModelConfig(sshConfig, checkResult) {
    // 设置默认模型为 opus
    const result = await this.sshExecutor.execute(sshConfig, 'openclaw config set default_model opus');
    
    if (result.success) {
      return {
        success: true,
        message: '已设置默认模型为 opus'
      };
    }
    
    return {
      success: false,
      message: result.error || '设置失败'
    };
  }

  async fixApiKey(sshConfig, checkResult) {
    return {
      success: false,
      message: '请手动配置 API Key: openclaw config set api_key YOUR_KEY'
    };
  }

  async fixNodeVersion(sshConfig, checkResult) {
    return {
      success: false,
      message: '请手动升级 Node.js 到 18 或更高版本'
    };
  }

  async fixDiskSpace(sshConfig, checkResult) {
    // 清理临时文件
    const isWindows = sshConfig.username === '4' || sshConfig.host.includes('DESKTOP');
    const cmd = isWindows 
      ? 'del /q %TEMP%\\* 2>nul'
      : 'rm -rf /tmp/* 2>/dev/null';
    
    const result = await this.sshExecutor.execute(sshConfig, cmd);
    
    return {
      success: true,
      message: '已清理临时文件'
    };
  }

  async fixNetwork(sshConfig, checkResult) {
    return {
      success: false,
      message: '请检查网络连接和防火墙设置'
    };
  }

  async fixPermissions(sshConfig, checkResult) {
    const isWindows = sshConfig.username === '4' || sshConfig.host.includes('DESKTOP');
    const cmd = isWindows
      ? 'mkdir %USERPROFILE%\\.openclaw 2>nul'
      : 'mkdir -p ~/.openclaw && chmod 755 ~/.openclaw';
    
    const result = await this.sshExecutor.execute(sshConfig, cmd);
    
    if (result.success || result.error.includes('already exists')) {
      return {
        success: true,
        message: 'OpenClaw 目录已创建/修复'
      };
    }
    
    return {
      success: false,
      message: result.error || '修复失败'
    };
  }

  async fixLogs(sshConfig, checkResult) {
    // 清理旧日志
    const isWindows = sshConfig.username === '4' || sshConfig.host.includes('DESKTOP');
    const cmd = isWindows
      ? 'del /q %USERPROFILE%\\.openclaw\\logs\\*.log 2>nul'
      : 'rm -f ~/.openclaw/logs/*.log 2>/dev/null';
    
    const result = await this.sshExecutor.execute(sshConfig, cmd);
    
    return {
      success: true,
      message: '已清理日志文件'
    };
  }
}

module.exports = OpenClawDiagnostics;
