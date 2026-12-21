const autoPushGit = require("../../../git");

module.exports = {
  config: {
    name: "push",
    version: "1.0",
    author: "NoobCore Team",
    countDown: 60,
    role: 3,
    description: {
      en: "Push bot changes to the configured GitHub repository",
      vi: "Đẩy các thay đổi của bot lên kho GitHub đã cấu hình"
    },
    category: "owner",
    guide: {
      en: "{pn}",
      vi: "{pn}"
    }
  },

  langs: {
    en: {
      pushing: "⏳ Scanning bot files and pushing changes to GitHub…",
      pushed: "✅ Changes pushed to GitHub: %1",
      noChanges: "✅ The GitHub repository is already up to date.",
      missingConfig: "❌ Configure the GitHub token, owner, and repository in config.json or environment variables first.",
      failed: "❌ GitHub push failed: %1"
    },
    vi: {
      pushing: "⏳ Đang kiểm tra tệp bot và đẩy thay đổi lên GitHub…",
      pushed: "✅ Đã đẩy thay đổi lên GitHub: %1",
      noChanges: "✅ Kho GitHub đã được cập nhật.",
      missingConfig: "❌ Hãy cấu hình token GitHub, owner và repository trong config.json hoặc biến môi trường.",
      failed: "❌ Đẩy lên GitHub thất bại: %1"
    }
  },

  ncStart: async function ({ message, getLang }) {
    const config = global.noobCore.ncsetting.autogit || {};
    const token = process.env.GITHUB_TOKEN || config.GITHUB_TOKEN;
    const owner = process.env.GITHUB_OWNER || config.owner;
    const repo = process.env.GITHUB_REPO || config.repo;
    const branch = process.env.GITHUB_BRANCH || config.branch || "main";

    if (!token || token === "you_github_token" || !owner || !repo ||
        owner === "your_githb_username" || repo === "your_fork_name") {
      return message.reply(getLang("missingConfig"));
    }

    await message.reply(getLang("pushing"));

    try {
      const result = await autoPushGit.pushConfiguredRepository({
        token,
        owner,
        repo,
        branch
      });

      if (!result?.changed) return message.reply(getLang("noChanges"));
      return message.reply(getLang("pushed", result.message));
    } catch (error) {
      return message.reply(getLang("failed", error.message));
    }
  }
};
