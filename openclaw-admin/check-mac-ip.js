const initSqlJs = require('sql.js');
const fs = require('fs');
const path = require('path');

const dbPath = path.join(__dirname, 'data', 'openclaw.db');

async function checkAndFixIP() {
  console.log('🔍 检查数据库中的设备信息...\n');
  
  const SQL = await initSqlJs();
  const buffer = fs.readFileSync(dbPath);
  const db = new SQL.Database(buffer);
  
  // 查询 Mac Mini 设备信息
  const result = db.exec(`
    SELECT student_id, name, ip, username, ssh_port, status
    FROM students
    WHERE student_id = 'student-dashixiongdeMac-mini.local'
  `);
  
  if (result.length === 0 || result[0].values.length === 0) {
    console.log('❌ 未找到 Mac Mini 设备');
    return;
  }
  
  const [student_id, name, ip, username, ssh_port, status] = result[0].values[0];
  
  console.log('📱 当前设备信息:');
  console.log('  学员ID:', student_id);
  console.log('  名称:', name);
  console.log('  IP:', ip);
  console.log('  用户名:', username);
  console.log('  SSH端口:', ssh_port);
  console.log('  状态:', status);
  
  if (ip !== '192.168.9.44') {
    console.log('\n⚠️ IP 地址错误！正在修复...');
    
    db.run(`
      UPDATE students
      SET ip = '192.168.9.44', updated_at = datetime('now')
      WHERE student_id = 'student-dashixiongdeMac-mini.local'
    `);
    
    // 保存数据库
    const data = db.export();
    fs.writeFileSync(dbPath, data);
    
    console.log('✅ IP 地址已更新为: 192.168.9.44');
    
    // 验证更新
    const verify = db.exec(`
      SELECT ip FROM students WHERE student_id = 'student-dashixiongdeMac-mini.local'
    `);
    console.log('✅ 验证: IP =', verify[0].values[0][0]);
  } else {
    console.log('\n✅ IP 地址正确');
  }
  
  db.close();
}

checkAndFixIP().catch(console.error);
