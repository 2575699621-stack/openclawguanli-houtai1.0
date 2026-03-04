const initSqlJs = require('sql.js');
const fs = require('fs');
const path = require('path');

let db = null;
let SQL = null;

// 确保 data 目录存在
const dataDir = path.join(__dirname, '../../data');
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

const dbPath = process.env.DATABASE_PATH || path.join(dataDir, 'openclaw.db');

async function initDatabase() {
  console.log('初始化数据库...');

  SQL = await initSqlJs();

  // 尝试加载现有数据库
  if (fs.existsSync(dbPath)) {
    const buffer = fs.readFileSync(dbPath);
    db = new SQL.Database(buffer);
    console.log('✅ 加载现有数据库');
  } else {
    db = new SQL.Database();
    console.log('✅ 创建新数据库');
  }

  // 创建学员表
  db.run(`
    CREATE TABLE IF NOT EXISTS students (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      student_id TEXT UNIQUE NOT NULL,
      name TEXT,
      ip TEXT,
      username TEXT,
      ssh_port INTEGER DEFAULT 22,
      system TEXT,
      openclaw_version TEXT,
      frp_port INTEGER,
      status TEXT DEFAULT 'offline',
      model TEXT,
      cpu TEXT,
      gpu TEXT,
      memory TEXT,
      storage TEXT,
      vnc_password TEXT,
      last_seen DATETIME,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);

  // 迁移：添加 vnc_password 字段
  try {
    db.run(`ALTER TABLE students ADD COLUMN vnc_password TEXT`);
    console.log('✅ 添加 vnc_password 字段');
  } catch (e) {
    // 字段已存在，忽略
  }

  // 迁移：添加 ssh_password 字段
  try {
    db.run(`ALTER TABLE students ADD COLUMN ssh_password TEXT`);
    console.log('✅ 添加 ssh_password 字段');
  } catch (e) {
    // 字段已存在，忽略
  }

  // 创建命令历史表
  db.run(`
    CREATE TABLE IF NOT EXISTS commands (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      student_id TEXT NOT NULL,
      command TEXT NOT NULL,
      executor TEXT,
      status TEXT DEFAULT 'pending',
      output TEXT,
      error TEXT,
      executed_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);

  // 创建问题记录表
  db.run(`
    CREATE TABLE IF NOT EXISTS issues (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      student_id TEXT NOT NULL,
      title TEXT NOT NULL,
      description TEXT,
      status TEXT DEFAULT 'open',
      priority TEXT DEFAULT 'medium',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      resolved_at DATETIME
    )
  `);

  // 创建连接日志表
  db.run(`
    CREATE TABLE IF NOT EXISTS connection_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      student_id TEXT NOT NULL,
      event_type TEXT NOT NULL,
      frp_port INTEGER,
      details TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);

  // 创建聊天记录表
  db.run(`
    CREATE TABLE IF NOT EXISTS chat_messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      student_id TEXT NOT NULL,
      role TEXT NOT NULL,
      message TEXT NOT NULL,
      command TEXT,
      output TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);

  // 创建待审批表
  db.run(`
    CREATE TABLE IF NOT EXISTS pending_approvals (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      student_id TEXT UNIQUE NOT NULL,
      name TEXT,
      ip TEXT,
      username TEXT,
      ssh_port INTEGER DEFAULT 22,
      system TEXT,
      openclaw_version TEXT,
      model TEXT,
      cpu TEXT,
      gpu TEXT,
      memory TEXT,
      storage TEXT,
      status TEXT DEFAULT 'pending',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);

  saveDatabase();
  console.log('✅ 数据库初始化完成');
}

// 保存数据库到文件
function saveDatabase() {
  if (db) {
    const data = db.export();
    const buffer = Buffer.from(data);
    fs.writeFileSync(dbPath, buffer);
  }
}

// 执行查询并返回结果
function query(sql, params = []) {
  const stmt = db.prepare(sql);
  stmt.bind(params);
  const results = [];
  while (stmt.step()) {
    results.push(stmt.getAsObject());
  }
  stmt.free();
  return results;
}

// 执行单条查询
function get(sql, params = []) {
  const results = query(sql, params);
  return results.length > 0 ? results[0] : null;
}

// 执行更新/插入
function run(sql, params = []) {
  db.run(sql, params);
  saveDatabase();
}

module.exports = { 
  initDatabase, 
  query, 
  get, 
  run,
  saveDatabase 
};
