const express = require('express');
const os = require('os');
const { exec } = require('child_process');
const path = require('path');
const fetch = require('node-fetch');

const app = express();
const port = process.env.PORT || 3032;  // Mac Mini 使用 3032

// 管理端地址（局域网）
const ADMIN_SERVER = 'http://192.168.9.13:3000';

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// 模拟 frpc 进程
let frpcProcess = null;
let assignedPort = null;

// 获取硬件信息（异步）
async function getHardwareInfo() {
  const osType = os.type();
  const hardware = {
    model: '',
    cpu: '',
    gpu: '',
    memory: '',
    storage: ''
  };

  return new Promise((resolve) => {
    if (osType === 'Darwin') {
      // macOS: 使用 system_profiler
      exec('system_profiler SPHardwareDataType SPDisplaysDataType SPStorageDataType', (error, stdout) => {
        if (error) {
          console.error('❌ 获取 macOS 硬件信息失败:', error.message);
          resolve(hardware);
          return;
        }

        const lines = stdout.split('\n');
        
        // 解析型号
        const modelLine = lines.find(l => l.includes('Model Name:') || l.includes('Model Identifier:'));
        if (modelLine) {
          hardware.model = modelLine.split(':')[1].trim();
        }

        // 解析 CPU
        const cpuLine = lines.find(l => l.includes('Chip:') || l.includes('Processor Name:'));
        if (cpuLine) {
          hardware.cpu = cpuLine.split(':')[1].trim();
        }

        // 解析内存
        const memLine = lines.find(l => l.includes('Memory:'));
        if (memLine) {
          hardware.memory = memLine.split(':')[1].trim();
        }

        // 解析显卡
        const gpuLine = lines.find(l => l.includes('Chipset Model:'));
        if (gpuLine) {
          hardware.gpu = gpuLine.split(':')[1].trim();
        }

        // 解析存储（取第一个磁盘）
        const storageLine = lines.find(l => l.includes('Capacity:'));
        if (storageLine) {
          hardware.storage = storageLine.split(':')[1].trim();
        }

        resolve(hardware);
      });
    } else if (osType === 'Windows_NT') {
      // Windows: 使用 wmic
      const commands = [
        'wmic cpu get name',
        'wmic path win32_VideoController get name',
        'wmic ComputerSystem get TotalPhysicalMemory',
        'wmic diskdrive get size'
      ];

      let completed = 0;
      const results = {};

      commands.forEach((cmd, index) => {
        exec(cmd, { encoding: 'buffer' }, (error, stdout) => {
          completed++;
          
          if (!error) {
            // Windows 命令输出是 GBK 编码，需要转换
            const output = stdout.toString('utf8').trim();
            const lines = output.split('\n').filter(l => l.trim() && !l.includes('Name') && !l.includes('TotalPhysicalMemory') && !l.includes('Size'));
            
            if (lines.length > 0) {
              const value = lines[0].trim();
              
              if (index === 0) {
                // CPU
                hardware.cpu = value;
              } else if (index === 1) {
                // GPU
                hardware.gpu = value;
              } else if (index === 2) {
                // Memory (转换为 GB)
                const bytes = parseInt(value);
                if (!isNaN(bytes)) {
                  hardware.memory = `${Math.round(bytes / 1024 / 1024 / 1024)} GB`;
                }
              } else if (index === 3) {
                // Storage (转换为 GB)
                const bytes = parseInt(value);
                if (!isNaN(bytes)) {
                  hardware.storage = `${Math.round(bytes / 1024 / 1024 / 1024)} GB`;
                }
              }
            }
          }

          if (completed === commands.length) {
            resolve(hardware);
          }
        });
      });
    } else {
      // Linux 或其他系统
      resolve(hardware);
    }
  });
}

// 获取设备信息
app.get('/api/device-info', async (req, res) => {
  // 始终获取服务器自己的局域网 IP（不使用客户端 IP）
  const networkInterfaces = os.networkInterfaces();
  let candidateIps = [];
  
  // 获取所有非内网 IP
  for (const name of Object.keys(networkInterfaces)) {
    for (const net of networkInterfaces[name]) {
      if (net.family === 'IPv4' && !net.internal) {
        candidateIps.push(net.address);
      }
    }
  }
  
  // 优先选择 192.168.9.x 网段（局域网）
  let localIp = candidateIps.find(ip => ip.startsWith('192.168.9.'));
  if (!localIp && candidateIps.length > 0) {
    // 否则选择第一个非 192.168.x.1 的 IP（避免虚拟网卡）
    localIp = candidateIps.find(ip => !ip.endsWith('.1')) || candidateIps[0];
  }
  if (!localIp) {
    localIp = '127.0.0.1'; // 兜底
  }

  // 获取系统信息
  const osType = os.type();
  const osRelease = os.release();
  let systemInfo = '';
  
  if (osType === 'Darwin') {
    // macOS
    const version = osRelease.split('.')[0];
    const macOSVersions = {
      '23': 'macOS Sonoma 14',
      '22': 'macOS Ventura 13',
      '21': 'macOS Monterey 12',
      '20': 'macOS Big Sur 11',
      '19': 'macOS Catalina 10.15'
    };
    systemInfo = macOSVersions[version] || `macOS ${osRelease}`;
  } else if (osType === 'Windows_NT') {
    systemInfo = `Windows ${osRelease}`;
  } else if (osType === 'Linux') {
    systemInfo = `Linux ${osRelease}`;
  } else {
    systemInfo = `${osType} ${osRelease}`;
  }

  // 获取 OpenClaw 版本（模拟）
  const openclawVersion = '2026.2.25';

  // 获取硬件信息
  const hardware = await getHardwareInfo();

  const deviceData = {
    // 前端使用的驼峰命名
    studentId: `student-${os.hostname()}`,
    ip: localIp,  // 使用检测到的 IP（客户端或服务器）
    username: os.userInfo().username,
    system: systemInfo,
    openclawVersion: openclawVersion,
    sshPort: 22,
    // 硬件信息
    model: hardware.model,
    cpu: hardware.cpu,
    gpu: hardware.gpu,
    memory: hardware.memory,
    storage: hardware.storage,
    // 后端使用的下划线命名（兼容）
    student_id: `student-${os.hostname()}`,
    ssh_port: 22
  };

  res.json(deviceData);
});

// 检查审批状态
app.post('/api/check-status', async (req, res) => {
  const { student_id } = req.body;
  
  try {
    // 向管理端查询状态
    const response = await fetch(`${ADMIN_SERVER}/api/check-student-status`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ student_id })
    });
    
    const result = await response.json();
    res.json(result);
  } catch (error) {
    console.error('❌ 检查状态失败:', error.message);
    res.json({ approved: false, pending: false, error: error.message });
  }
});

// 申请连接到管理端
app.post('/api/request-connection', async (req, res) => {
  console.log('📤 发送连接申请到管理端:', ADMIN_SERVER);
  console.log('📋 设备信息:', req.body);
  
  try {
    const response = await fetch(`${ADMIN_SERVER}/api/request-connection`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(req.body)
    });

    const result = await response.json();
    console.log('✅ 管理端响应:', result);
    res.json(result);
  } catch (error) {
    console.error('❌ 连接管理端失败:', error.message);
    res.json({ 
      success: false, 
      error: '无法连接到管理端: ' + error.message + '\n管理端地址: ' + ADMIN_SERVER 
    });
  }
});

// 连接到管理端（局域网直连模式）
app.post('/api/connect', async (req, res) => {
  console.log('📡 建立连接（局域网直连）');
  
  try {
    // 获取服务器自己的局域网 IP（不使用前端传来的 IP）
    const networkInterfaces = os.networkInterfaces();
    let candidateIps = [];
    
    for (const name of Object.keys(networkInterfaces)) {
      for (const net of networkInterfaces[name]) {
        if (net.family === 'IPv4' && !net.internal) {
          candidateIps.push(net.address);
        }
      }
    }
    
    // 优先选择 192.168.9.x 网段
    let serverIp = candidateIps.find(ip => ip.startsWith('192.168.9.'));
    if (!serverIp && candidateIps.length > 0) {
      serverIp = candidateIps.find(ip => !ip.endsWith('.1')) || candidateIps[0];
    }
    if (!serverIp) {
      serverIp = '127.0.0.1';
    }
    
    // 向管理端报告上线（使用服务器自己的 IP）
    const response = await fetch(`${ADMIN_SERVER}/api/student-online`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        student_id: req.body.student_id,
        ip: serverIp,  // 使用服务器自己检测的 IP
        ssh_port: 22
      })
    });
    
    const result = await response.json();
    
    if (result.success) {
      console.log('✅ 已上线，IP:', serverIp);
      res.json({ success: true, message: '连接成功' });
    } else {
      console.error('❌ 上线失败:', result.error);
      res.json({ success: false, error: result.error });
    }
  } catch (error) {
    console.error('❌ 连接失败:', error.message);
    res.json({ success: false, error: error.message });
  }
});

// 断开连接
app.post('/api/disconnect', async (req, res) => {
  console.log('📡 断开连接');
  
  try {
    // 向管理端报告下线
    const response = await fetch(`${ADMIN_SERVER}/api/student-offline`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        student_id: req.body.student_id
      })
    });
    
    const result = await response.json();
    
    if (result.success) {
      console.log('✅ 已下线');
      res.json({ success: true });
    } else {
      console.error('❌ 下线失败:', result.error);
      res.json({ success: false, error: result.error });
    }
  } catch (error) {
    console.error('❌ 断开失败:', error.message);
    res.json({ success: false, error: error.message });
  }
});

app.listen(port, () => {
  console.log(`🌐 OpenClaw 学员端: http://localhost:${port}`);
  console.log('📱 请在浏览器中打开上述地址');
});
