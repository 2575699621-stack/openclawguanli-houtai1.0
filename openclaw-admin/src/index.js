require('dotenv').config();
const { initDatabase } = require('./database/init');
const { addTestData } = require('./database/test-data');
const MonitorService = require('./services/monitor');
const { startWebServer } = require('./web-server');

let server = null;
let monitor = null;

async function main() {
  console.log('🚀 OpenClaw 管理端启动中...\n');

  // 1. 初始化数据库
  console.log('📦 初始化数据库...');
  await initDatabase();

  // 不再添加测试数据
  // if (process.env.ADD_TEST_DATA === 'true') {
  //   await addTestData();
  // }

  // 2. 启动 Web 服务器
  console.log('\n🌐 启动 Web 服务器...');
  server = startWebServer();

  // 3. 启动监控服务（可选）
  if (process.env.FRPS_LOG_PATH) {
    console.log('\n📡 启动监控服务...');
    monitor = new MonitorService(process.env.FRPS_LOG_PATH);
    monitor.start();
  } else {
    console.log('\n⚠️ 未配置 FRPS_LOG_PATH，跳过监控服务');
  }

  console.log('\n✅ 所有服务已启动！\n');

  // 优雅退出
  process.on('SIGINT', () => {
    console.log('\n\n🛑 收到退出信号，正在关闭...');
    if (server) server.close();
    if (monitor) monitor.stop();
    process.exit(0);
  });
}

main().catch(error => {
  console.error('❌ 启动失败:', error);
  process.exit(1);
});
