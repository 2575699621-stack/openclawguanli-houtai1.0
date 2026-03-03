# OpenClaw 远程诊断修复系统

远程诊断和修复学员 OpenClaw 问题的管理系统。

## 项目结构

```
├── openclaw-admin/          # 管理端
│   ├── src/
│   │   ├── services/        # AI助手、SSH执行、监控等服务
│   │   ├── database/        # SQLite 数据库
│   │   ├── commands/        # 命令模块
│   │   └── routes/          # 路由
│   ├── public/              # 前端页面
│   └── package.json
│
├── openclaw-client-web/     # 学员端
│   ├── public/              # 前端页面
│   ├── server.js            # 服务入口
│   └── package.json
```

## 功能特性

### 管理端（openclaw-admin）
- 🖥️ 设备管理（查看在线学员、硬件信息）
- 💬 AI 聊天远程控制（自然语言 → SSH 命令执行）
- 🔐 连接审批工作流
- 📊 实时设备状态监控
- 🔑 SSH 密钥认证

### 学员端（openclaw-client-web）
- 📱 自动检测设备信息（IP、系统、OpenClaw 版本）
- 🖥️ 硬件信息检测（CPU、GPU、内存、存储）
- 🔗 一键连接管理端
- 支持 Windows / macOS / Linux

## 快速开始

### 管理端
```bash
cd openclaw-admin
npm install
npm start
# 访问 http://localhost:3000
```

### 学员端
```bash
cd openclaw-client-web
npm install
npm start
# 访问 http://localhost:3031
```

## 技术栈
- **后端：** Express.js, sql.js (SQLite), ssh2
- **前端：** 原生 HTML/CSS/JavaScript
- **通信：** REST API, SSH
