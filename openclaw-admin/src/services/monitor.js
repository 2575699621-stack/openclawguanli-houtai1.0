const { Tail } = require('tail');
const { run } = require('../database/init');

class MonitorService {
  constructor(logPath) {
    this.logPath = logPath;
    this.tail = null;
    this.isRunning = false;
  }

  /**
   * 启动监控
   */
  start() {
    if (this.isRunning) {
      console.log('⚠️ 监控服务已在运行');
      return;
    }

    console.log(`📡 启动 frps 日志监控: ${this.logPath}`);
    
    this.tail = new Tail(this.logPath, {
      follow: true,
      useWatchFile: true
    });

    this.tail.on('line', (line) => {
      this.parseLine(line);
    });

    this.tail.on('error', (error) => {
      console.error('❌ 日志监控错误:', error);
    });

    this.isRunning = true;
  }

  /**
   * 停止监控
   */
  stop() {
    if (this.tail) {
      this.tail.unwatch();
      this.isRunning = false;
      console.log('🛑 监控服务已停止');
    }
  }

  /**
   * 解析日志行
   */
  parseLine(line) {
    // 匹配新连接: [student-xxx] login success
    const loginMatch = line.match(/\[([^\]]+)\]\s+login\s+success/);
    if (loginMatch) {
      const studentId = loginMatch[1];
      this.handleLogin(studentId, line);
      return;
    }

    // 匹配断开连接: [student-xxx] connection closed
    const logoutMatch = line.match(/\[([^\]]+)\]\s+connection\s+closed/);
    if (logoutMatch) {
      const studentId = logoutMatch[1];
      this.handleLogout(studentId, line);
      return;
    }

    // 匹配端口分配: proxy [student-xxx] start, remote port [12345]
    const portMatch = line.match(/proxy\s+\[([^\]]+)\]\s+start.*remote\s+port\s+\[(\d+)\]/);
    if (portMatch) {
      const studentId = portMatch[1];
      const port = parseInt(portMatch[2]);
      this.handlePortAssignment(studentId, port, line);
      return;
    }
  }

  /**
   * 处理学员登录
   */
  handleLogin(studentId, logLine) {
    console.log(`✅ 学员上线: ${studentId}`);
    
    run(`
      INSERT INTO students (student_id, status, last_seen)
      VALUES (?, 'online', datetime('now'))
      ON CONFLICT(student_id) DO UPDATE SET
        status = 'online',
        last_seen = datetime('now'),
        updated_at = datetime('now')
    `, [studentId]);

    run(`
      INSERT INTO connection_logs (student_id, event_type, details)
      VALUES (?, 'login', ?)
    `, [studentId, logLine]);
  }

  /**
   * 处理学员登出
   */
  handleLogout(studentId, logLine) {
    console.log(`❌ 学员下线: ${studentId}`);
    
    run(`
      UPDATE students
      SET status = 'offline', updated_at = datetime('now')
      WHERE student_id = ?
    `, [studentId]);

    run(`
      INSERT INTO connection_logs (student_id, event_type, details)
      VALUES (?, 'logout', ?)
    `, [studentId, logLine]);
  }

  /**
   * 处理端口分配
   */
  handlePortAssignment(studentId, port, logLine) {
    console.log(`🔌 端口分配: ${studentId} -> ${port}`);
    
    run(`
      UPDATE students
      SET frp_port = ?, updated_at = datetime('now')
      WHERE student_id = ?
    `, [port, studentId]);

    run(`
      INSERT INTO connection_logs (student_id, event_type, frp_port, details)
      VALUES (?, 'port_assigned', ?, ?)
    `, [studentId, port, logLine]);
  }
}

module.exports = MonitorService;
