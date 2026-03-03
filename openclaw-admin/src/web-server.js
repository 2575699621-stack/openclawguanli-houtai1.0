const express = require('express');
const path = require('path');
const { query, get, run } = require('./database/init');
const SSHExecutor = require('./services/ssh-executor');
const OpenClawProxy = require('./services/openclaw-proxy');
const OpenClawAI = require('./services/openclaw-ai');
const OpenClawDiagnostics = require('./services/openclaw-diagnostics');

const app = express();
const port = process.env.WEB_PORT || 3000;
const openclawAI = new OpenClawAI();
const openclawProxy = new OpenClawProxy();
const diagnostics = new OpenClawDiagnostics();

app.use(express.json());

// 添加 CORS 支持
app.use((req, res, next) => {
  res.header('Access-Control-Allow-Origin', '*');
  res.header('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
  res.header('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') {
    return res.sendStatus(200);
  }
  next();
});

app.use(express.static(path.join(__dirname, '../public')));

// API: 获取所有学员
app.get('/api/students', (req, res) => {
  const students = query(`
    SELECT * FROM students
    ORDER BY status DESC, last_seen DESC
  `);
  res.json(students);
});

// API: 添加学员
app.post('/api/students', (req, res) => {
  const { student_id, name, ip, username, ssh_port, system } = req.body;

  if (!student_id) {
    return res.json({ success: false, error: '学员 ID 不能为空' });
  }

  try {
    run(`
      INSERT INTO students (student_id, name, ip, username, ssh_port, system, status)
      VALUES (?, ?, ?, ?, ?, ?, 'offline')
    `, [student_id, name, ip, username, ssh_port || 22, system]);

    res.json({ success: true });
  } catch (error) {
    res.json({ success: false, error: error.message });
  }
});

// API: 更新学员信息
app.put('/api/students/:id', (req, res) => {
  const studentId = req.params.id;
  const { name } = req.body;

  try {
    run(`
      UPDATE students
      SET name = ?, updated_at = datetime('now')
      WHERE student_id = ?
    `, [name, studentId]);

    res.json({ success: true });
  } catch (error) {
    res.json({ success: false, error: error.message });
  }
});

// API: 删除学员
app.delete('/api/students/:id', (req, res) => {
  const studentId = req.params.id;

  try {
    // 删除学员记录
    run(`DELETE FROM students WHERE student_id = ?`, [studentId]);
    
    // 删除相关的聊天记录
    run(`DELETE FROM chat_messages WHERE student_id = ?`, [studentId]);
    
    // 删除相关的命令历史
    run(`DELETE FROM commands WHERE student_id = ?`, [studentId]);
    
    // 删除相关的连接日志
    run(`DELETE FROM connection_logs WHERE student_id = ?`, [studentId]);
    
    // 删除相关的问题记录
    run(`DELETE FROM issues WHERE student_id = ?`, [studentId]);

    res.json({ success: true });
  } catch (error) {
    res.json({ success: false, error: error.message });
  }
});

// API: 获取待审批列表
app.get('/api/pending-approvals', (req, res) => {
  const pending = query(`
    SELECT * FROM pending_approvals
    WHERE status = 'pending'
    ORDER BY created_at DESC
  `);
  res.json(pending);
});

// API: 学员上线
app.post('/api/student-online', (req, res) => {
  const { student_id, ip, ssh_port } = req.body;
  
  console.log('📡 学员上线:', student_id);
  
  try {
    // 更新学员状态为在线
    run(`
      UPDATE students
      SET status = 'online', last_seen = datetime('now'), ip = ?, ssh_port = ?
      WHERE student_id = ?
    `, [ip, ssh_port || 22, student_id]);
    
    // 记录连接日志
    run(`
      INSERT INTO connection_logs (student_id, event_type, details)
      VALUES (?, 'connect', ?)
    `, [student_id, `学员从 ${ip} 连接`]);
    
    console.log('✅ 学员已上线');
    res.json({ success: true });
  } catch (error) {
    console.error('❌ 更新状态失败:', error);
    res.json({ success: false, error: error.message });
  }
});

// API: 学员下线
app.post('/api/student-offline', (req, res) => {
  const { student_id } = req.body;
  
  console.log('📡 学员下线:', student_id);
  
  try {
    // 更新学员状态为离线
    run(`
      UPDATE students
      SET status = 'offline', last_seen = datetime('now')
      WHERE student_id = ?
    `, [student_id]);
    
    // 记录连接日志
    run(`
      INSERT INTO connection_logs (student_id, event_type, details)
      VALUES (?, 'disconnect', '学员断开连接')
    `, [student_id]);
    
    console.log('✅ 学员已下线');
    res.json({ success: true });
  } catch (error) {
    console.error('❌ 更新状态失败:', error);
    res.json({ success: false, error: error.message });
  }
});

// API: 检查学员状态
app.post('/api/check-student-status', (req, res) => {
  const { student_id } = req.body;
  
  try {
    // 检查是否在学员列表中（已批准）
    const student = get(`SELECT * FROM students WHERE student_id = ?`, [student_id]);
    if (student) {
      return res.json({ approved: true, pending: false, status: student.status });
    }
    
    // 检查是否在待审批列表中
    const pending = get(`SELECT * FROM pending_approvals WHERE student_id = ? AND status = 'pending'`, [student_id]);
    if (pending) {
      return res.json({ approved: false, pending: true });
    }
    
    // 未申请
    res.json({ approved: false, pending: false });
  } catch (error) {
    res.json({ approved: false, pending: false, error: error.message });
  }
});

// API: 学员申请连接
app.post('/api/request-connection', (req, res) => {
  const { student_id, name, ip, username, ssh_port, system, openclaw_version, openclawVersion, model, cpu, gpu, memory, storage } = req.body;

  console.log('📥 收到连接申请:', { student_id, ip, username, system, model, cpu });

  try {
    // 检查是否已经是学员
    const existing = get(`SELECT * FROM students WHERE student_id = ?`, [student_id]);
    if (existing) {
      console.log('⚠️ 设备已接入');
      return res.json({ success: false, error: '该设备已接入' });
    }

    // 检查是否已经在待审批列表
    const pendingExist = get(`SELECT * FROM pending_approvals WHERE student_id = ?`, [student_id]);
    if (pendingExist) {
      console.log('⚠️ 申请已存在');
      return res.json({ success: true, message: '申请已提交，等待审批' });
    }

    // 兼容两种字段名
    const finalOpenclawVersion = openclaw_version || openclawVersion || 'unknown';
    const finalName = name || username || 'unknown';

    // 添加到待审批列表（包含硬件信息）
    run(`
      INSERT INTO pending_approvals (student_id, name, ip, username, ssh_port, system, openclaw_version, model, cpu, gpu, memory, storage)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `, [student_id, finalName, ip, username, ssh_port || 22, system, finalOpenclawVersion, model || '', cpu || '', gpu || '', memory || '', storage || '']);

    console.log('✅ 申请已添加到待审批列表');
    res.json({ success: true, message: '申请已提交，等待管理员审批' });
  } catch (error) {
    console.error('❌ 处理申请失败:', error);
    res.json({ success: false, error: error.message });
  }
});

// API: 审批连接申请
app.post('/api/approve-connection/:id', (req, res) => {
  const approvalId = req.params.id;
  const { action } = req.body; // 'approve' or 'reject'

  try {
    const approval = get(`SELECT * FROM pending_approvals WHERE id = ?`, [approvalId]);
    
    if (!approval) {
      return res.json({ success: false, error: '申请不存在' });
    }

    if (action === 'approve') {
      // 添加到学员列表（包含硬件信息）
      run(`
        INSERT INTO students (student_id, name, ip, username, ssh_port, system, openclaw_version, model, cpu, gpu, memory, storage, status)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'offline')
      `, [
        approval.student_id,
        approval.name,
        approval.ip,
        approval.username,
        approval.ssh_port,
        approval.system,
        approval.openclaw_version,
        approval.model || '',
        approval.cpu || '',
        approval.gpu || '',
        approval.memory || '',
        approval.storage || ''
      ]);

      // 删除待审批记录
      run(`DELETE FROM pending_approvals WHERE id = ?`, [approvalId]);

      res.json({ success: true, message: '已同意连接' });
    } else {
      // 拒绝 - 删除待审批记录
      run(`DELETE FROM pending_approvals WHERE id = ?`, [approvalId]);
      res.json({ success: true, message: '已拒绝连接' });
    }
  } catch (error) {
    res.json({ success: false, error: error.message });
  }
});

// API: 获取单个学员详情
app.get('/api/students/:id', (req, res) => {
  const student = get(`
    SELECT * FROM students WHERE student_id = ?
  `, [req.params.id]);
  
  if (!student) {
    return res.status(404).json({ error: '学员不存在' });
  }

  const logs = query(`
    SELECT * FROM connection_logs
    WHERE student_id = ?
    ORDER BY created_at DESC
    LIMIT 10
  `, [req.params.id]);

  const commands = query(`
    SELECT * FROM commands
    WHERE student_id = ?
    ORDER BY executed_at DESC
    LIMIT 10
  `, [req.params.id]);

  res.json({ student, logs, commands });
});

// API: 执行命令（局域网直连模式）
app.post('/api/exec', async (req, res) => {
  const { student_id, command } = req.body;

  const student = get(`
    SELECT * FROM students WHERE student_id = ? AND status = 'online'
  `, [student_id]);

  if (!student) {
    return res.status(400).json({ error: '学员不在线或不存在' });
  }

  if (!student.ip) {
    return res.status(400).json({ error: '学员 IP 地址未知' });
  }

  const sshExecutor = new SSHExecutor();
  const fs = require('fs');
  const privateKeyPath = process.env.SSH_PRIVATE_KEY || 'C:\\Users\\4\\.ssh\\openclaw_rsa';
  let privateKey = null;
  
  try {
    if (fs.existsSync(privateKeyPath)) {
      privateKey = fs.readFileSync(privateKeyPath, 'utf8');
    }
  } catch (e) {
    console.error('读取私钥失败:', e.message);
  }

  try {
    const result = await sshExecutor.execute({
      host: student.ip,
      port: student.ssh_port || 22,
      username: student.username || 'root',
      privateKey: privateKey
    }, command);

    run(`
      INSERT INTO commands (student_id, command, executor, status, output, error)
      VALUES (?, ?, 'web', ?, ?, ?)
    `, [
      student_id,
      command,
      result.success ? 'success' : 'failed',
      result.output || null,
      result.error || null
    ]);

    res.json(result);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// API: 一键诊断修复
app.post('/api/diagnose', async (req, res) => {
  const { student_id } = req.body;

  console.log('🔍 开始诊断学员设备:', student_id);

  const student = get(`
    SELECT * FROM students WHERE student_id = ?
  `, [student_id]);

  if (!student) {
    return res.status(400).json({ error: '学员不存在' });
  }

  if (student.status !== 'online' || !student.ip) {
    return res.status(400).json({ error: '学员不在线或 IP 地址未知' });
  }

  const fs = require('fs');
  const privateKeyPath = process.env.SSH_PRIVATE_KEY || 'C:\\Users\\4\\.ssh\\openclaw_rsa';
  let privateKey = null;
  
  try {
    if (fs.existsSync(privateKeyPath)) {
      privateKey = fs.readFileSync(privateKeyPath, 'utf8');
    }
  } catch (e) {
    console.error('读取私钥失败:', e.message);
  }

  try {
    const report = await diagnostics.diagnose({
      host: student.ip,
      port: student.ssh_port || 22,
      username: student.username || 'root',
      privateKey: privateKey
    });

    // 保存诊断报告到数据库
    run(`
      INSERT INTO issues (student_id, title, description, status, priority)
      VALUES (?, ?, ?, ?, ?)
    `, [
      student_id,
      '一键诊断报告',
      JSON.stringify(report),
      report.summary.failed > 0 ? 'open' : 'resolved',
      report.summary.failed > 0 ? 'high' : 'low'
    ]);

    res.json({
      success: true,
      report
    });
  } catch (error) {
    console.error('诊断失败:', error);
    res.status(500).json({ error: error.message });
  }
});

// API: 获取连接日志
app.get('/api/logs', (req, res) => {
  const limit = parseInt(req.query.limit) || 20;
  const studentId = req.query.student_id;

  let logs;
  if (studentId) {
    logs = query(`
      SELECT * FROM connection_logs
      WHERE student_id = ?
      ORDER BY created_at DESC
      LIMIT ?
    `, [studentId, limit]);
  } else {
    logs = query(`
      SELECT * FROM connection_logs
      ORDER BY created_at DESC
      LIMIT ?
    `, [limit]);
  }

  res.json(logs);
});

// API: 获取聊天历史
app.get('/api/chat/history/:student_id', (req, res) => {
  const studentId = req.params.student_id;
  const limit = parseInt(req.query.limit) || 50;

  const messages = query(`
    SELECT * FROM chat_messages
    WHERE student_id = ?
    ORDER BY created_at ASC
    LIMIT ?
  `, [studentId, limit]);

  res.json(messages);
});

// API: AI 聊天（优先使用 OpenClaw Proxy 连接到主 AI）
app.post('/api/chat', async (req, res) => {
  const { student_id, message, use_proxy } = req.body;

  // 保存用户消息
  run(`
    INSERT INTO chat_messages (student_id, role, message)
    VALUES (?, 'user', ?)
  `, [student_id, message]);

  // 获取学员信息
  const student = get(`
    SELECT * FROM students WHERE student_id = ?
  `, [student_id]);

  if (!student) {
    const errorReply = '抱歉，找不到该学员设备。';
    
    run(`
      INSERT INTO chat_messages (student_id, role, message)
      VALUES (?, 'assistant', ?)
    `, [student_id, errorReply]);
    
    return res.json({
      reply: errorReply,
      command: null,
      output: null
    });
  }

  // 读取 SSH 私钥
  const fs = require('fs');
  const privateKeyPath = process.env.SSH_PRIVATE_KEY || 'C:\\Users\\4\\.ssh\\openclaw_rsa';
  let privateKey = null;
  
  try {
    if (fs.existsSync(privateKeyPath)) {
      privateKey = fs.readFileSync(privateKeyPath, 'utf8');
    }
  } catch (e) {
    console.error('读取私钥失败:', e.message);
  }

  // 默认使用 OpenClaw Proxy（连接到主 AI）
  if (use_proxy !== false && student.status === 'online' && student.ip) {
    try {
      console.log('🦞 使用 OpenClaw Proxy（主 AI）');
      
      const result = await openclawProxy.chat({
        host: student.ip,
        port: student.ssh_port || 22,
        username: student.username || 'root',
        privateKey: privateKey
      }, message);

      if (result.success) {
        // 保存回复
        run(`
          INSERT INTO chat_messages (student_id, role, message)
          VALUES (?, 'assistant', ?)
        `, [student_id, result.reply]);

        return res.json({
          reply: result.reply,
          mode: 'openclaw-proxy',
          success: true
        });
      } else {
        console.warn('⚠️ OpenClaw Proxy 失败，使用 fallback:', result.error);
        // 继续使用 fallback
      }
    } catch (error) {
      console.warn('⚠️ OpenClaw Proxy 异常，使用 fallback:', error.message);
      // 继续使用 fallback
    }
  }

  // Fallback: 使用本地 OpenClaw AI
  const aiResponse = await openclawAI.chat(student_id, message, {
    studentId: student.student_id,
    ip: student.ip,
    username: student.username,
    system: student.system,
    openclawVersion: student.openclaw_version
  });

  // 如果需要执行命令
  if (aiResponse.needsCommand && student.status === 'online' && student.ip) {
    const sshExecutor = new SSHExecutor();
    const fs = require('fs');
    const privateKeyPath = process.env.SSH_PRIVATE_KEY || 'C:\\Users\\4\\.ssh\\openclaw_rsa';
    let privateKey = null;
    
    try {
      if (fs.existsSync(privateKeyPath)) {
        privateKey = fs.readFileSync(privateKeyPath, 'utf8');
      }
    } catch (e) {
      console.error('读取私钥失败:', e.message);
    }

    try {
      const result = await sshExecutor.execute({
        host: student.ip,
        port: student.ssh_port || 22,
        username: student.username || 'root',
        privateKey: privateKey
      }, aiResponse.command);

      // 记录到命令历史
      run(`
        INSERT INTO commands (student_id, command, executor, status, output, error)
        VALUES (?, ?, 'ai-chat', ?, ?, ?)
      `, [
        student_id,
        aiResponse.command,
        result.success ? 'success' : 'failed',
        result.output || null,
        result.error || null
      ]);

      // 构建完整回复（AI 回复 + 命令输出）
      let fullReply = aiResponse.reply;
      if (result.success && result.output) {
        fullReply += '\n\n```\n' + result.output + '\n```';
      } else if (result.error) {
        fullReply += '\n\n❌ 执行失败: ' + result.error;
      }

      // 保存助手回复
      run(`
        INSERT INTO chat_messages (student_id, role, message)
        VALUES (?, 'assistant', ?)
      `, [student_id, fullReply]);

      res.json({
        reply: fullReply,
        command: aiResponse.command,
        output: result.output,
        success: result.success
      });
    } catch (error) {
      const errorReply = aiResponse.reply + '\n\n❌ SSH 执行失败: ' + error.message;
      
      run(`
        INSERT INTO chat_messages (student_id, role, message)
        VALUES (?, 'assistant', ?)
      `, [student_id, errorReply]);
      
      res.json({
        reply: errorReply,
        command: aiResponse.command,
        error: error.message
      });
    }
  } else {
    // 不需要执行命令，直接返回 AI 回复
    if (!student.ip || student.status !== 'online') {
      aiResponse.reply += '\n\n⚠️ 注意：该设备当前不在线，无法执行命令。';
    }
    
    run(`
      INSERT INTO chat_messages (student_id, role, message)
      VALUES (?, 'assistant', ?)
    `, [student_id, aiResponse.reply]);
    
    res.json({
      reply: aiResponse.reply,
      command: null,
      output: null
    });
  }
});

// API: OpenClaw 完整对话（直接与远程 OpenClaw 通信）
app.post('/api/openclaw-chat', async (req, res) => {
  const { student_id, message } = req.body;

  console.log('🦞 OpenClaw 对话请求:', { student_id, message });

  // 保存用户消息
  run(`
    INSERT INTO chat_messages (student_id, role, message)
    VALUES (?, 'user', ?)
  `, [student_id, message]);

  // 获取学员信息
  const student = get(`
    SELECT * FROM students WHERE student_id = ? AND status = 'online'
  `, [student_id]);

  if (!student || !student.ip) {
    const errorReply = '抱歉，该学员不在线或 IP 地址未知，无法连接到 OpenClaw。';
    
    run(`
      INSERT INTO chat_messages (student_id, role, message)
      VALUES (?, 'assistant', ?)
    `, [student_id, errorReply]);
    
    return res.json({
      success: false,
      reply: errorReply
    });
  }

  // 读取 SSH 私钥
  const fs = require('fs');
  const privateKeyPath = process.env.SSH_PRIVATE_KEY || 'C:\\Users\\4\\.ssh\\openclaw_rsa';
  let privateKey = null;
  
  try {
    if (fs.existsSync(privateKeyPath)) {
      privateKey = fs.readFileSync(privateKeyPath, 'utf8');
    }
  } catch (e) {
    console.error('读取私钥失败:', e.message);
  }

  try {
    // 通过 OpenClaw Proxy 发送消息
    const result = await openclawProxy.chat({
      host: student.ip,
      port: student.ssh_port || 22,
      username: student.username || 'root',
      privateKey: privateKey
    }, message);

    if (result.success) {
      console.log('✅ OpenClaw 响应成功');
      
      // 保存 OpenClaw 的回复
      run(`
        INSERT INTO chat_messages (student_id, role, message)
        VALUES (?, 'assistant', ?)
      `, [student_id, result.reply]);

      res.json({
        success: true,
        reply: result.reply,
        mode: 'openclaw'
      });
    } else {
      console.error('❌ OpenClaw 响应失败:', result.error);
      
      const errorReply = `OpenClaw 响应失败: ${result.error}`;
      
      run(`
        INSERT INTO chat_messages (student_id, role, message)
        VALUES (?, 'assistant', ?)
      `, [student_id, errorReply]);
      
      res.json({
        success: false,
        reply: errorReply
      });
    }
  } catch (error) {
    console.error('❌ OpenClaw 对话异常:', error);
    
    const errorReply = `OpenClaw 对话异常: ${error.message}`;
    
    run(`
      INSERT INTO chat_messages (student_id, role, message)
      VALUES (?, 'assistant', ?)
    `, [student_id, errorReply]);
    
    res.json({
      success: false,
      reply: errorReply
    });
  }
});

function startWebServer() {
  const server = app.listen(port, () => {
    console.log(`🌐 Web 管理界面: http://localhost:${port}`);
  });
  return server;
}

module.exports = { startWebServer };
