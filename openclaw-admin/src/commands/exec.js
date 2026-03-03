const { SlashCommandBuilder } = require('discord.js');
const { get, run } = require('../database/init');
const SSHExecutor = require('../services/ssh-executor');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('exec')
    .setDescription('在学员机器上执行命令')
    .addStringOption(option =>
      option.setName('student_id')
        .setDescription('学员ID')
        .setRequired(true)
    )
    .addStringOption(option =>
      option.setName('command')
        .setDescription('要执行的命令')
        .setRequired(true)
    ),

  async execute(interaction) {
    const studentId = interaction.options.getString('student_id');
    const command = interaction.options.getString('command');
    const executor = interaction.user.tag;

    await interaction.deferReply();

    const student = get(`
      SELECT * FROM students WHERE student_id = ? AND status = 'online'
    `, [studentId]);

    if (!student) {
      await interaction.editReply(`❌ 学员 ${studentId} 不在线或不存在`);
      return;
    }

    if (!student.frp_port) {
      await interaction.editReply(`❌ 学员 ${studentId} 未分配 frp 端口`);
      return;
    }

    const sshExecutor = new SSHExecutor();
    const frpsHost = process.env.FRPS_SERVER_HOST;

    await interaction.editReply(`⏳ 正在执行命令...\n\`\`\`${command}\`\`\``);

    const result = await sshExecutor.execute({
      host: frpsHost,
      port: student.frp_port,
      username: student.username || 'root'
    }, command);

    // 记录到数据库
    run(`
      INSERT INTO commands (student_id, command, executor, status, output, error)
      VALUES (?, ?, ?, ?, ?, ?)
    `, [
      studentId,
      command,
      executor,
      result.success ? 'success' : 'failed',
      result.output || null,
      result.error || null
    ]);

    if (result.success) {
      const output = result.output || '(无输出)';
      const truncated = output.length > 1800 ? output.substring(0, 1800) + '\n...(已截断)' : output;
      await interaction.editReply(`✅ 命令执行成功\n\`\`\`\n${truncated}\n\`\`\``);
    } else {
      await interaction.editReply(`❌ 命令执行失败\n\`\`\`\n${result.error}\n\`\`\``);
    }
  }
};
