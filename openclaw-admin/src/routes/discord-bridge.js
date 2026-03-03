const express = require('express');
const router = express.Router();

// 存储当前活跃的远程控制会话
const activeSessions = new Map();

/**
 * Discord 远程控制桥接
 * 让用户可以在 Discord 中直接和 OpenClaw AI 对话来控制学员设备
 */

// 创建远程控制会话
router.post('/create-session', (req, res) => {
  const { student_id, discord_channel_id, discord_user_id } = req.body;
  
  const sessionId = `${discord_user_id}_${student_id}`;
  
  activeSessions.set(sessionId, {
    studentId: student_id,
    discordChannelId: discord_channel_id,
    discordUserId: discord_user_id,
    createdAt: new Date(),
    messageCount: 0
  });
  
  res.json({
    success: true,
    sessionId,
    message: `已创建远程控制会话，现在可以在 Discord 中直接对话控制设备 ${student_id}`
  });
});

// 获取活跃会话
router.get('/active-sessions', (req, res) => {
  const sessions = Array.from(activeSessions.entries()).map(([id, data]) => ({
    sessionId: id,
    ...data
  }));
  
  res.json({ sessions });
});

// 关闭会话
router.post('/close-session', (req, res) => {
  const { session_id } = req.body;
  
  if (activeSessions.has(session_id)) {
    activeSessions.delete(session_id);
    res.json({ success: true, message: '会话已关闭' });
  } else {
    res.json({ success: false, error: '会话不存在' });
  }
});

module.exports = { router, activeSessions };
