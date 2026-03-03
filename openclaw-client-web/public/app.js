let isConnected = false;
let deviceInfo = null;
let statusCheckInterval = null;

// 页面加载时获取设备信息并开始检查状态
window.addEventListener('DOMContentLoaded', async () => {
  await loadDeviceInfo();
  startStatusCheck();
});

// 加载设备信息
async function loadDeviceInfo() {
  try {
    const response = await fetch('/api/device-info');
    deviceInfo = await response.json();

    document.getElementById('studentId').textContent = deviceInfo.studentId;
    document.getElementById('localIp').textContent = deviceInfo.ip;
    document.getElementById('username').textContent = deviceInfo.username;
    document.getElementById('system').textContent = deviceInfo.system;
    document.getElementById('openclawVersion').textContent = deviceInfo.openclawVersion;

    // 显示硬件信息
    const hardwareCard = document.getElementById('hardwareCard');
    const modelRow = document.getElementById('modelRow');
    
    // 如果有任何硬件信息，显示硬件卡片
    if (deviceInfo.model || deviceInfo.cpu || deviceInfo.gpu || deviceInfo.memory || deviceInfo.storage) {
      hardwareCard.style.display = 'block';
      
      // Mac 电脑显示型号
      if (deviceInfo.model) {
        modelRow.style.display = 'flex';
        document.getElementById('model').textContent = deviceInfo.model;
      } else {
        modelRow.style.display = 'none';
      }
      
      document.getElementById('cpu').textContent = deviceInfo.cpu || '-';
      document.getElementById('gpu').textContent = deviceInfo.gpu || '-';
      document.getElementById('memory').textContent = deviceInfo.memory || '-';
      document.getElementById('storage').textContent = deviceInfo.storage || '-';
    }
  } catch (error) {
    console.error('获取设备信息失败:', error);
  }
}

// 开始状态检查（每 5 秒检查一次）
function startStatusCheck() {
  // 立即检查一次
  checkApprovalStatus();
  
  // 每 5 秒检查一次
  statusCheckInterval = setInterval(checkApprovalStatus, 5000);
}

// 检查审批状态
async function checkApprovalStatus() {
  if (!deviceInfo) return;
  
  try {
    const response = await fetch('/api/check-status', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ student_id: deviceInfo.student_id })
    });
    
    const result = await response.json();
    
    if (result.approved) {
      // 已批准，显示为"已批准"状态（而不是"已连接"）
      updateStatus('approved');
      console.log('✅ 设备已被批准接入');
    } else if (result.pending) {
      // 仍在等待审批
      updateStatus('pending');
    } else {
      // 未申请或被拒绝
      updateStatus('disconnected');
    }
  } catch (error) {
    console.error('检查状态失败:', error);
  }
}

// 刷新设备信息
async function refreshDeviceInfo() {
  const btn = event.target;
  btn.textContent = '刷新中...';
  btn.disabled = true;
  
  await loadDeviceInfo();
  
  btn.textContent = '🔄 刷新';
  btn.disabled = false;
  
  // 显示提示
  const originalText = btn.textContent;
  btn.textContent = '✓ 已刷新';
  setTimeout(() => {
    btn.textContent = originalText;
  }, 1500);
}

// 切换连接状态
async function toggleConnection() {
  const btn = document.getElementById('connectBtn');
  const indicator = document.getElementById('statusIndicator');
  const currentStatus = indicator.classList.contains('status-connected') && 
                       document.getElementById('statusText').textContent === '已批准' ? 'approved' : 
                       isConnected ? 'connected' : 'disconnected';
  
  if (isConnected) {
    // 断开连接
    btn.disabled = true;
    btn.textContent = '断开中...';
    
    try {
      const response = await fetch('/api/disconnect', { 
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(deviceInfo)
      });
      const result = await response.json();
      
      if (result.success) {
        updateStatus('approved'); // 断开后回到"已批准"状态
        alert('✅ 已断开连接');
      }
    } catch (error) {
      alert('断开失败: ' + error.message);
    }
    
    btn.disabled = false;
  } else if (currentStatus === 'approved') {
    // 已批准，点击连接
    btn.disabled = true;
    btn.textContent = '连接中...';
    
    try {
      const response = await fetch('/api/connect', { 
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(deviceInfo)
      });
      
      const result = await response.json();
      
      if (result.success) {
        updateStatus('connected');
        alert('✅ 连接成功！管理端现在可以远程控制此设备');
      } else {
        alert('❌ 连接失败: ' + result.error);
        updateStatus('approved');
      }
    } catch (error) {
      alert('❌ 连接失败: ' + error.message);
      updateStatus('approved');
    }
    
    btn.disabled = false;
  } else {
    // 未批准，申请连接
    updateStatus('connecting');
    btn.disabled = true;
    btn.textContent = '申请中...';
    
    try {
      const response = await fetch('/api/request-connection', { 
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(deviceInfo)
      });
      
      const result = await response.json();
      
      if (result.success) {
        alert('✅ ' + result.message);
        updateStatus('pending');
      } else {
        updateStatus('disconnected');
        alert('❌ 申请失败: ' + result.error);
      }
    } catch (error) {
      updateStatus('disconnected');
      alert('❌ 申请失败: ' + error.message);
    }
    
    btn.disabled = false;
  }
}

// 更新状态显示
function updateStatus(status) {
  const indicator = document.getElementById('statusIndicator');
  const statusText = document.getElementById('statusText');
  const btn = document.getElementById('connectBtn');
  
  indicator.className = 'status-indicator';
  
  switch (status) {
    case 'approved':
      indicator.classList.add('status-connected');
      statusText.textContent = '已批准';
      btn.textContent = '连接到管理端';
      btn.className = 'btn btn-primary';
      btn.disabled = false;
      isConnected = false;
      break;
    case 'connected':
      indicator.classList.add('status-connected');
      statusText.textContent = '已连接';
      btn.textContent = '断开连接';
      btn.className = 'btn btn-danger';
      isConnected = true;
      break;
    case 'connecting':
      indicator.classList.add('status-connecting');
      statusText.textContent = '申请中...';
      break;
    case 'pending':
      indicator.classList.add('status-connecting');
      statusText.textContent = '等待审批';
      btn.textContent = '等待管理员审批';
      btn.disabled = true;
      break;
    case 'disconnected':
      indicator.classList.add('status-disconnected');
      statusText.textContent = '未连接';
      btn.textContent = '申请连接';
      btn.className = 'btn btn-primary';
      btn.disabled = false;
      isConnected = false;
      break;
  }
}

// 显示端口信息
function showPortInfo(port) {
  const portInfo = document.getElementById('portInfo');
  const sshCommand = document.getElementById('sshCommand');
  
  sshCommand.textContent = `ssh -p ${port} ${deviceInfo.username}@your-server.com`;
  portInfo.style.display = 'block';
}
