const axios = require("axios");

function getGitHubConfig() {
  const config = global.noobCore.ncsetting.autogit || {};
  const token = process.env.GITHUB_TOKEN || config.GITHUB_TOKEN;
  const owner = process.env.GITHUB_OWNER || config.owner;
  const repo = process.env.GITHUB_REPO || config.repo;
  const branch = process.env.GITHUB_BRANCH || config.branch || "main";

  if (!token || token === "you_github_token" || !owner || !repo ||
      owner === "your_githb_username" || repo === "your_fork_name") {
    throw new Error("Configure GitHub token, owner, and repository first.");
  }

  return { token, owner, repo, branch };
}

function getGitHubClient(token) {
  return axios.create({
    baseURL: "https://api.github.com",
    timeout: 30000,
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28"
    }
  });
}

function getErrorMessage(error) {
  return error.response?.data?.message || error.message || "Unknown error";
}

module.exports = {
  config: {
    name: "agent",
    version: "1.0",
    author: "Camille uchiha",
    countDown: 30,
    role: 3,
    description: {
      en: "Chat with an AI, assign work to Copilot, or dispatch a GitHub Actions workflow",
      fr: "Discuter avec une IA, confier une tâche à Copilot ou lancer un workflow GitHub"
    },
    category: "owner",
    guide: {
      en:
        "{pn} chat <message>\n" +
        "{pn} issue <title> | <task details>\n" +
        "{pn} workflow list\n" +
        '{pn} workflow <file.yml> {"ref":"main","inputs":{"name":"value"}}',
      fr:
        "{pn} chat <message>\n" +
        "{pn} issue <titre> | <description de la tâche>\n" +
        "{pn} workflow list\n" +
        '{pn} workflow <fichier.yml> {"ref":"main","inputs":{"name":"value"}}'
    }
  },

  langs: {
    en: {
      usage: "Use: agent chat <message> | agent issue <title> | <details> | agent workflow list | agent workflow <file.yml> [JSON payload]",
      githubConfig: "❌ Configure GITHUB_TOKEN, GITHUB_OWNER, and GITHUB_REPO first.",
      aiConfig: "❌ Configure GEMINI_API_KEY. GEMINI_MODEL is optional (default: gemini-2.5-flash).",
      working: "⏳ Working on it…",
      issueCreated: "✅ Issue #%1 created and assigned to Copilot:\n%2",
      issueFormat: "❌ Format: agent issue <title> | <task details>",
      workflowsEmpty: "No active workflows were found in the configured repository.",
      workflowsList: "📋 Active workflows:\n%1",
      workflowDispatched: "✅ Workflow `%1` dispatched on `%2`.",
      invalidWorkflow: "❌ Active workflow not found: %1. Use `agent workflow list`.",
      invalidPayload: "❌ Workflow payload must be JSON with an optional `ref` and an `inputs` object.",
      aiFailed: "❌ AI request failed: %1",
      githubFailed: "❌ GitHub request failed: %1"
    },
    fr: {
      usage: "Utilisation : agent chat <message> | agent issue <titre> | <détails> | agent workflow list | agent workflow <fichier.yml> [JSON]",
      githubConfig: "❌ Configure d’abord GITHUB_TOKEN, GITHUB_OWNER et GITHUB_REPO.",
      aiConfig: "❌ Configure GEMINI_API_KEY. GEMINI_MODEL est facultative (par défaut : gemini-2.5-flash).",
      working: "⏳ Je m’en occupe…",
      issueCreated: "✅ Issue #%1 créée et assignée à Copilot :\n%2",
      issueFormat: "❌ Format : agent issue <titre> | <description de la tâche>",
      workflowsEmpty: "Aucun workflow actif n’a été trouvé dans le dépôt configuré.",
      workflowsList: "📋 Workflows actifs :\n%1",
      workflowDispatched: "✅ Workflow `%1` lancé sur la branche `%2`.",
      invalidWorkflow: "❌ Workflow actif introuvable : %1. Utilise `agent workflow list`.",
      invalidPayload: "❌ Le contenu doit être du JSON avec `ref` (facultatif) et un objet `inputs`.",
      aiFailed: "❌ Échec de la requête IA : %1",
      githubFailed: "❌ Échec de la requête GitHub : %1"
    }
  },

  ncStart: async function ({ args, message, getLang }) {
    const mode = args[0]?.toLowerCase();

    if (mode === "chat") {
      const prompt = args.slice(1).join(" ").trim();
      if (!prompt) return message.reply(getLang("usage"));

      const apiKey = process.env.GEMINI_API_KEY;
      const model = process.env.GEMINI_MODEL || "gemini-2.5-flash";
      if (!apiKey) return message.reply(getLang("aiConfig"));

      await message.reply(getLang("working"));
      try {
        const response = await axios.post(
          `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
          {
            systemInstruction: {
              parts: [{ text: "You are a concise, helpful assistant. Never claim to perform actions you did not perform." }]
            },
            contents: [{ role: "user", parts: [{ text: prompt }] }],
            generationConfig: { maxOutputTokens: 700 }
          },
          {
            timeout: 60000,
            headers: { "x-goog-api-key": apiKey }
          }
        );
        const answer = response.data?.candidates?.[0]?.content?.parts
          ?.map(part => part.text || "")
          .join("")
          .trim();
        if (!answer) throw new Error("The AI provider returned an empty response.");
        return message.reply(answer.slice(0, 1800));
      } catch (error) {
        return message.reply(getLang("aiFailed", getErrorMessage(error)));
      }
    }

    if (mode === "issue") {
      const input = args.slice(1).join(" ");
      const separator = input.indexOf("|");
      const title = separator < 0 ? "" : input.slice(0, separator).trim();
      const body = separator < 0 ? "" : input.slice(separator + 1).trim();
      if (!title || !body || title.length > 256 || body.length > 6000)
        return message.reply(getLang("issueFormat"));

      let config;
      try {
        config = getGitHubConfig();
      } catch {
        return message.reply(getLang("githubConfig"));
      }

      await message.reply(getLang("working"));
      try {
        const client = getGitHubClient(config.token);
        const target = `${encodeURIComponent(config.owner)}/${encodeURIComponent(config.repo)}`;
        const { data: issue } = await client.post(`/repos/${target}/issues`, {
          title,
          body,
          assignees: ["copilot-swe-agent[bot]"],
          agent_assignment: {
            target_repo: `${config.owner}/${config.repo}`,
            base_branch: config.branch,
            custom_instructions: "",
            custom_agent: "",
            model: ""
          }
        });
        return message.reply(getLang("issueCreated", issue.number, issue.html_url));
      } catch (error) {
        return message.reply(getLang("githubFailed", getErrorMessage(error)));
      }
    }

    if (mode === "workflow") {
      let config;
      try {
        config = getGitHubConfig();
      } catch {
        return message.reply(getLang("githubConfig"));
      }

      const client = getGitHubClient(config.token);
      const target = `${encodeURIComponent(config.owner)}/${encodeURIComponent(config.repo)}`;
      const selector = args[1];

      await message.reply(getLang("working"));
      try {
        const { data } = await client.get(`/repos/${target}/actions/workflows`, {
          params: { per_page: 100 }
        });
        const activeWorkflows = (data.workflows || []).filter(workflow => workflow.state === "active");

        if (selector === "list") {
          if (!activeWorkflows.length) return message.reply(getLang("workflowsEmpty"));
          const list = activeWorkflows
            .slice(0, 30)
            .map(workflow => `• ${workflow.name} — ${workflow.path}`)
            .join("\n");
          return message.reply(getLang("workflowsList", list));
        }

        if (!selector) return message.reply(getLang("usage"));
        const workflow = activeWorkflows.find(item =>
          item.path === `.github/workflows/${selector}` ||
          String(item.id) === selector ||
          item.name === selector
        );
        if (!workflow) return message.reply(getLang("invalidWorkflow", selector));

        let payload = {};
        if (args.length > 2) {
          try {
            payload = JSON.parse(args.slice(2).join(" "));
          } catch {
            return message.reply(getLang("invalidPayload"));
          }
          if (!payload || typeof payload !== "object" || Array.isArray(payload) ||
              (payload.inputs !== undefined &&
               (!payload.inputs || typeof payload.inputs !== "object" || Array.isArray(payload.inputs)))) {
            return message.reply(getLang("invalidPayload"));
          }
        }

        const ref = payload.ref || config.branch;
        if (typeof ref !== "string" || !ref.trim())
          return message.reply(getLang("invalidPayload"));

        await client.post(`/repos/${target}/actions/workflows/${workflow.id}/dispatches`, {
          ref,
          ...(payload.inputs ? { inputs: payload.inputs } : {})
        });
        return message.reply(getLang("workflowDispatched", workflow.name, ref));
      } catch (error) {
        return message.reply(getLang("githubFailed", getErrorMessage(error)));
      }
    }

    return message.reply(getLang("usage"));
  }
};
