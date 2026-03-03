const { run } = require('./init');

// 添加测试学员数据
async function addTestData() {
  console.log('添加测试数据...');

  // 在线学员
  run(`
    INSERT OR REPLACE INTO students 
    (student_id, name, ip, username, ssh_port, system, openclaw_version, frp_port, status, last_seen)
    VALUES 
    ('student-001', '张三', '192.168.1.100', 'zhangsan', 22, 'Windows 11 Pro', '2026.2.25', 10001, 'online', datetime('now')),
    ('student-002', '李四', '192.168.1.101', 'lisi', 22, 'macOS Sonoma 14.3', '2026.2.25', 10002, 'online', datetime('now')),
    ('student-003', '王五', '192.168.1.102', 'wangwu', 22, 'Ubuntu 22.04 LTS', '2026.2.24', 10003, 'online', datetime('now'))
  `);

  // 离线学员
  run(`
    INSERT OR REPLACE INTO students 
    (student_id, name, ip, username, ssh_port, system, openclaw_version, status, last_seen)
    VALUES 
    ('student-004', '赵六', '192.168.1.103', 'zhaoliu', 22, 'Windows 10', '2026.2.20', 'offline', '2026-03-02 18:30:00'),
    ('student-005', '孙七', '192.168.1.104', 'sunqi', 22, 'macOS Ventura 13.6', '2026.2.23', 'offline', '2026-03-01 14:20:00')
  `);

  // 添加一些连接日志
  run(`
    INSERT INTO connection_logs (student_id, event_type, frp_port, details, created_at)
    VALUES 
    ('student-001', 'login', 10001, '[student-001] login success', datetime('now', '-5 minutes')),
    ('student-001', 'port_assigned', 10001, 'proxy [student-001] start, remote port [10001]', datetime('now', '-5 minutes')),
    ('student-002', 'login', 10002, '[student-002] login success', datetime('now', '-10 minutes')),
    ('student-002', 'port_assigned', 10002, 'proxy [student-002] start, remote port [10002]', datetime('now', '-10 minutes')),
    ('student-003', 'login', 10003, '[student-003] login success', datetime('now', '-15 minutes')),
    ('student-004', 'logout', NULL, '[student-004] connection closed', datetime('now', '-2 hours'))
  `);

  console.log('✅ 测试数据添加完成');
}

module.exports = { addTestData };
