# OpenClaw 管理端

OpenClaw 远程诊断修复系统 - 管理端服务

## 功能特性

- 📡 **实时监控**: 自动监听 frps 日志，记录学员上下线
- 🤖 **Discord Bot**: 通过 Discord 命令远程管理学员
- 🔧 **SSH 执行**: 远程执行诊断和修复命令
- 📊 **数据记录**: SQLite 数据库记录所有操作历史

## Discord 命令

- `/status` - 查看所有学员连接状态
- `/check <student_id>` - 查看特定学员详细信息
- `/exec <student_id> <command>` - 在学员机器上执行命令
- `/logs [student_id] [limit]` - 查看连接日志

## 安装

```bash
npm install
```

## 配置

复制 `.env.example` 为 `.env` 并填写配置：

```env
# Discord Bot Token (从 Discord Developer Portal 获取)
DISCORD_TOKEN=your_discord_bot_token_here

# Discord 服务器 ID
DISCORD_GUILD_ID=your_guild_id_here

# frps 日志路径
FRPS_LOG_PATH=/path/to/frps.log

# frps 服务器信息
FRPS_SERVER_HOST=your-server.com
FRPS_SERVER_PORT=7000

# 数据库路径（可选，默认 ./data/openclaw.db）
DATABASE_PATH=./data/openclaw.db
```

## 使用

### 初始化数据库

```bash
npm run init-db
```

### 启动服务

```bash
npm start
```

### 开发模式（自动重启）

```bash
npm run dev
```

## 项目结构

```
openclaw-admin/
├── src/
│   ├── commands/          # Discord 命令
│   │   ├── status.js
│   │   ├── check.js
│   │   ├── exec.js
│   │   └── logs.js
│   ├── services/          # 核心服务
│   │   ├── discord-bot.js
│   │   ├── monitor.js
│   │   └── ssh-executor.js
│   ├── database/          # 数据库
│   │   └── init.js
│   └── index.js           # 主入口
├── data/                  # 数据库文件
├── logs/                  # 日志文件
├── .env                   # 配置文件
└── package.json
```

## 数据库表结构

### students - 学员表
- student_id: 学员ID
- name: 姓名
- ip: IP地址
- username: SSH用户名
- ssh_port: SSH端口
- system: 系统信息
- openclaw_version: OpenClaw版本
- frp_port: frp分配端口
- status: 状态（online/offline）
- last_seen: 最后在线时间

### commands - 命令历史
- student_id: 学员ID
- command: 执行的命令
- executor: 执行者
- status: 状态（success/failed）
- output: 输出
- error: 错误信息
- executed_at: 执行时间

### connection_logs - 连接日志
- student_id: 学员ID
- event_type: 事件类型（login/logout/port_assigned）
- frp_port: 端口
- details: 详细信息
- created_at: 创建时间

## 注意事项

1. 确保 frps 服务器已正确配置并运行
2. Discord Bot 需要在 Discord Developer Portal 创建并获取 Token
3. Bot 需要有管理服务器和发送消息的权限
4. SSH 连接需要配置密钥或密码认证

## 许可证

MIT
