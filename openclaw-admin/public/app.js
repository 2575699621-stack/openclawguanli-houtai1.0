let currentStudentId = null;

// 加载学员列表
async function loadStudents() {
  try {
    const response = await fetch('/api/students');
    const students = await response.json();

    const onlineStudents = students.filter(s => s.status === 'online');
    const offlineStudents = students.filter(s => s.status === 'offline');

    document.getElementById('onlineCount').textContent = onlineStudents.length;
    document.getElementById('offlineCount').textContent = offlineStudents.length;
    document.getElementById('totalCount').textContent = students.length;

    const grid = document.getElementById('studentsGrid');
    grid.innerHTML = '';

    students.forEach(student => {
      const card = createStudentCard(student);
      grid.appendChild(card);
    });
  } catch (error) {
    console.error('加载学员失败:', error);
  }
}

// 创建学员卡片
function createStudentCard(student) {
  const card = document.createElement('div');
  card.className = 'student-card';

  const statusClass = student.status === 'online' ? 'status-online' : 'status-offline';
  const statusText = student.status === 'online' ? '在线' : '离线';

  // 基础信息
  let basicInfo = `
    <div><span>姓名</span><span>${student.name || 'N/A'}</span></div>
    <div><span>IP 地址</span><span>${student.ip || 'N/A'}</span></div>
    <div><span>用户名</span><span>${student.username || 'N/A'}</span></div>
    <div><span>系统</span><span>${student.system || 'N/A'}</span></div>
    <div><span>OpenClaw</span><span>${student.openclaw_version || 'N/A'}</span></div>
  `;

  // 硬件信息（如果有）
  let hardwareInfo = '';
  if (student.model || student.cpu || student.gpu || student.memory || student.storage) {
    hardwareInfo = '<div class="info-section"><div class="info-section-title">硬件配置</div>';
    
    if (student.model) {
      hardwareInfo += `<div><span>型号</span><span>${student.model}</span></div>`;
    }
    if (student.cpu) {
      hardwareInfo += `<div><span>处理器</span><span>${student.cpu}</span></div>`;
    }
    if (student.gpu) {
      hardwareInfo += `<div><span>显卡</span><span>${student.gpu}</span></div>`;
    }
    if (student.memory) {
      hardwareInfo += `<div><span>内存</span><span>${student.memory}</span></div>`;
    }
    if (student.storage) {
      hardwareInfo += `<div><span>存储</span><span>${student.storage}</span></div>`;
    }
    
    hardwareInfo += '</div>';
  }

  // 连接信息
  let connectionInfo = `
    <div class="info-section">
      <div class="info-section-title">连接信息</div>
      <div><span>SSH 端口</span><span>${student.ssh_port || 22}</span></div>
      <div><span>frp 端口</span><span>${student.frp_port || 'N/A'}</span></div>
      <div><span>最后在线</span><span>${student.last_seen || 'N/A'}</span></div>
    </div>
  `;

  card.innerHTML = `
    <div class="student-header">
      <div class="student-id">${student.student_id}</div>
      <span class="status-badge ${statusClass}">${statusText}</span>
    </div>
    <div class="student-info">
      ${basicInfo}
      ${hardwareInfo}
      ${connectionInfo}
    </div>
    <div class="student-actions">
      <button class="btn btn-primary" onclick="openDiagnoseModal('${student.student_id}')" 
        ${student.status !== 'online' ? 'disabled' : ''}>
        🔧 一键修复
      </button>
      <button class="btn btn-secondary" onclick="openEditModal('${student.student_id}', '${student.name || ''}')">
        ✏️ 编辑
      </button>
      <button class="btn btn-secondary" onclick="deleteDevice('${student.student_id}')" 
        style="background: #ef4444; color: white;">
        🗑️ 删除
      </button>
    </div>
  `;

  return card;
}

// 打开一键修复模态框
async function openDiagnoseModal(studentId) {
  currentStudentId = studentId;
  document.getElementById('chatStudentId').textContent = studentId;
  document.getElementById('chatModal').style.display = 'block';

  const resultDiv = document.getElementById('diagnoseResult');
  resultDiv.innerHTML = '<div style="text-align: center; padding: 40px; color: #999;">点击下方按钮开始诊断</div>';
  
  document.getElementById('diagnoseBtn').disabled = false;
  document.getElementById('diagnoseBtn').textContent = '🔧 开始一键修复';
}

// 开始诊断
async function startDiagnose() {
  const btn = document.getElementById('diagnoseBtn');
  const resultDiv = document.getElementById('diagnoseResult');
  
  btn.disabled = true;
  btn.textContent = '🔍 诊断中...';
  
  resultDiv.innerHTML = '<div style="text-align: center; padding: 40px;"><div class="typing-indicator"><span></span><span></span><span></span></div><div style="margin-top: 10px; color: #667eea;">正在检查学员设备...</div></div>';

  try {
    const response = await fetch('/api/diagnose', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ student_id: currentStudentId })
    });

    const result = await response.json();

    if (result.success) {
      displayDiagnoseReport(result.report);
      btn.textContent = '✅ 诊断完成';
    } else {
      resultDiv.innerHTML = `<div style="text-align: center; padding: 40px; color: #ef4444;">❌ 诊断失败: ${result.error}</div>`;
      btn.disabled = false;
      btn.textContent = '🔧 重新诊断';
    }
  } catch (error) {
    resultDiv.innerHTML = `<div style="text-align: center; padding: 40px; color: #ef4444;">❌ 诊断失败: ${error.message}</div>`;
    btn.disabled = false;
    btn.textContent = '🔧 重新诊断';
  }
}

// 显示诊断报告
function displayDiagnoseReport(report) {
  const resultDiv = document.getElementById('diagnoseResult');
  
  let html = `
    <div class="result-summary">
      <h3>📊 诊断报告</h3>
      <div class="summary-stats">
        <div class="summary-stat">
          <div class="summary-stat-value">${report.summary.total}</div>
          <div class="summary-stat-label">总检查项</div>
        </div>
        <div class="summary-stat">
          <div class="summary-stat-value">${report.summary.passed}</div>
          <div class="summary-stat-label">✅ 通过</div>
        </div>
        <div class="summary-stat">
          <div class="summary-stat-value">${report.summary.failed}</div>
          <div class="summary-stat-label">❌ 失败</div>
        </div>
        <div class="summary-stat">
          <div class="summary-stat-value">${report.summary.fixed}</div>
          <div class="summary-stat-label">🔧 已修复</div>
        </div>
      </div>
    </div>
    
    <div style="margin-top: 20px;">
      <h3 style="margin-bottom: 15px; color: #374151;">详细结果</h3>
  `;
  
  report.checks.forEach(check => {
    const statusClass = check.status === 'passed' ? 'passed' : 
                       check.fixed ? 'fixed' : 'failed';
    const statusText = check.status === 'passed' ? '✅ 通过' : 
                      check.fixed ? '🔧 已修复' : '❌ 失败';
    const statusBadgeClass = check.status === 'passed' ? 'status-passed' : 
                            check.fixed ? 'status-fixed' : 'status-failed';
    
    html += `
      <div class="result-item ${statusClass}">
        <div class="result-item-header">
          <div class="result-item-title">${check.name}</div>
          <span class="result-item-status ${statusBadgeClass}">${statusText}</span>
        </div>
        <div class="result-item-message">${check.message}</div>
      </div>
    `;
  });
  
  html += '</div>';
  
  resultDiv.innerHTML = html;
}

// 关闭模态框
function closeModal() {
  document.getElementById('chatModal').style.display = 'none';
  document.getElementById('addDeviceModal').style.display = 'none';
  document.getElementById('editModal').style.display = 'none';
  document.getElementById('pendingModal').style.display = 'none';
}

// 检查待审批数量
async function checkPendingApprovals() {
  try {
    const response = await fetch('/api/pending-approvals');
    const pending = await response.json();
    
    const badge = document.getElementById('pendingBadge');
    if (pending.length > 0) {
      badge.textContent = pending.length;
      badge.style.display = 'block';
    } else {
      badge.style.display = 'none';
    }
  } catch (error) {
    console.error('检查待审批失败:', error);
  }
}

// 打开待审批模态框
async function openPendingModal() {
  document.getElementById('pendingModal').style.display = 'block';
  
  const listDiv = document.getElementById('pendingList');
  listDiv.innerHTML = '<div style="text-align: center; padding: 20px; color: #999;">加载中...</div>';

  try {
    const response = await fetch('/api/pending-approvals');
    const pending = await response.json();

    if (pending.length === 0) {
      listDiv.innerHTML = '<div style="text-align: center; padding: 40px; color: #999;">暂无待审批设备</div>';
      return;
    }

    listDiv.innerHTML = pending.map(item => `
      <div style="background: #f9fafb; padding: 20px; border-radius: 8px; margin-bottom: 15px;">
        <div style="display: flex; justify-content: space-between; align-items: start; margin-bottom: 15px;">
          <div>
            <div style="font-size: 18px; font-weight: bold; color: #111827; margin-bottom: 10px;">
              ${item.student_id}
            </div>
            <div style="font-size: 14px; color: #6b7280; line-height: 1.6;">
              <div>IP: ${item.ip || 'N/A'}</div>
              <div>用户名: ${item.username || 'N/A'}</div>
              <div>系统: ${item.system || 'N/A'}</div>
              <div>申请时间: ${item.created_at}</div>
            </div>
          </div>
        </div>
        <div style="display: flex; gap: 10px;">
          <button class="btn btn-primary" onclick="approveConnection(${item.id}, 'approve')" style="flex: 1;">
            ✅ 同意
          </button>
          <button class="btn btn-secondary" onclick="approveConnection(${item.id}, 'reject')" style="flex: 1; background: #ef4444; color: white;">
            ❌ 拒绝
          </button>
        </div>
      </div>
    `).join('');
  } catch (error) {
    listDiv.innerHTML = '<div style="text-align: center; padding: 40px; color: #f87171;">加载失败</div>';
  }
}

// 审批连接申请
async function approveConnection(id, action) {
  try {
    const response = await fetch(`/api/approve-connection/${id}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: action })
    });

    const result = await response.json();

    if (result.success) {
      alert(action === 'approve' ? '✅ 已同意连接' : '❌ 已拒绝连接');
      openPendingModal(); // 刷新列表
      loadStudents(); // 刷新学员列表
      checkPendingApprovals(); // 更新徽章
    } else {
      alert('操作失败: ' + result.error);
    }
  } catch (error) {
    alert('操作失败: ' + error.message);
  }
}

// 打开添加设备模态框
function openAddDeviceModal() {
  document.getElementById('newStudentId').value = '';
  document.getElementById('newStudentName').value = '';
  document.getElementById('newStudentIp').value = '';
  document.getElementById('newStudentUsername').value = '';
  document.getElementById('newStudentSshPort').value = '22';
  document.getElementById('newStudentSystem').value = '';
  document.getElementById('addDeviceModal').style.display = 'block';
}

// 添加设备
async function addDevice() {
  const studentId = document.getElementById('newStudentId').value.trim();
  
  if (!studentId) {
    alert('请输入学员 ID');
    return;
  }

  const deviceData = {
    student_id: studentId,
    name: document.getElementById('newStudentName').value.trim() || null,
    ip: document.getElementById('newStudentIp').value.trim() || null,
    username: document.getElementById('newStudentUsername').value.trim() || null,
    ssh_port: parseInt(document.getElementById('newStudentSshPort').value) || 22,
    system: document.getElementById('newStudentSystem').value.trim() || null
  };

  try {
    const response = await fetch('/api/students', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(deviceData)
    });

    const result = await response.json();

    if (result.success) {
      alert('✅ 设备添加成功');
      closeModal();
      loadStudents();
    } else {
      alert('❌ 添加失败: ' + result.error);
    }
  } catch (error) {
    alert('❌ 添加失败: ' + error.message);
  }
}

// 打开编辑模态框
function openEditModal(studentId, currentName) {
  document.getElementById('editStudentId').value = studentId;
  document.getElementById('editStudentName').value = currentName;
  document.getElementById('editModal').style.display = 'block';
}

// 保存编辑
async function saveEdit() {
  const studentId = document.getElementById('editStudentId').value;
  const name = document.getElementById('editStudentName').value.trim();

  try {
    const response = await fetch(`/api/students/${studentId}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: name })
    });

    const result = await response.json();

    if (result.success) {
      alert('✅ 保存成功');
      closeModal();
      loadStudents();
    } else {
      alert('❌ 保存失败: ' + result.error);
    }
  } catch (error) {
    alert('❌ 保存失败: ' + error.message);
  }
}

// 删除设备
async function deleteDevice(studentId) {
  if (!confirm(`确定要删除设备 ${studentId} 吗？\n\n此操作将删除该设备的所有数据（包括聊天记录、命令历史等），且无法恢复！`)) {
    return;
  }

  try {
    const response = await fetch(`/api/students/${studentId}`, {
      method: 'DELETE'
    });

    const result = await response.json();

    if (result.success) {
      alert('✅ 删除成功');
      loadStudents();
    } else {
      alert('❌ 删除失败: ' + result.error);
    }
  } catch (error) {
    alert('❌ 删除失败: ' + error.message);
  }
}

// 发送消息
async function sendMessage() {
  const input = document.getElementById('chatInput');
  const message = input.value.trim();
  
  if (!message) return;

  // 显示用户消息
  addChatMessage('user', message);
  input.value = '';

  // 显示输入中指示器
  showTypingIndicator();

  try {
    // 调用 AI 接口
    const response = await fetch('/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        student_id: currentStudentId,
        message: message
      })
    });

    const result = await response.json();

    // 移除输入中指示器
    removeTypingIndicator();

    // 显示 AI 回复
    addChatMessage('assistant', result.reply, result.command, result.output);

  } catch (error) {
    removeTypingIndicator();
    addChatMessage('assistant', '抱歉，出现了错误：' + error.message);
  }
}

// 添加聊天消息
function addChatMessage(role, text, command = null, output = null, scroll = true) {
  const messagesDiv = document.getElementById('chatMessages');
  const messageDiv = document.createElement('div');
  messageDiv.className = `chat-message ${role}`;

  const avatar = role === 'user' ? '👤' : '🦞';
  
  let content = `<div>${text}</div>`;
  
  if (command) {
    content += `<div style="margin-top: 8px; opacity: 0.8; font-size: 13px;">执行命令: <code>${command}</code></div>`;
  }
  
  if (output) {
    content += `<div class="command-output">${output}</div>`;
  }
  
  content += `<div class="timestamp">${new Date().toLocaleTimeString()}</div>`;

  messageDiv.innerHTML = `
    <div class="chat-avatar">${avatar}</div>
    <div class="chat-bubble">${content}</div>
  `;

  messagesDiv.appendChild(messageDiv);
  
  if (scroll) {
    messagesDiv.scrollTop = messagesDiv.scrollHeight;
  }
}

// 显示输入中指示器
function showTypingIndicator() {
  const messagesDiv = document.getElementById('chatMessages');
  const indicator = document.createElement('div');
  indicator.id = 'typingIndicator';
  indicator.className = 'chat-message';
  indicator.innerHTML = `
    <div class="chat-avatar">🦞</div>
    <div class="chat-bubble">
      <div class="typing-indicator">
        <span></span><span></span><span></span>
      </div>
    </div>
  `;
  messagesDiv.appendChild(indicator);
  messagesDiv.scrollTop = messagesDiv.scrollHeight;
}

// 移除输入中指示器
function removeTypingIndicator() {
  const indicator = document.getElementById('typingIndicator');
  if (indicator) {
    indicator.remove();
  }
}

// 回车发送
document.addEventListener('DOMContentLoaded', () => {
  const chatInput = document.getElementById('chatInput');
  if (chatInput) {
    chatInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        sendMessage();
      }
    });
  }
});

// 查看详情
function viewDetails(studentId) {
  alert(`查看学员详情: ${studentId}\n（功能开发中）`);
}

// 自动刷新
setInterval(loadStudents, 5000);
setInterval(checkPendingApprovals, 5000);

// 初始加载
loadStudents();
checkPendingApprovals();
