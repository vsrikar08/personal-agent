import "dotenv/config";
import { App } from "@slack/bolt";
import { execFile } from "node:child_process";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

for (const key of ["SLACK_BOT_TOKEN", "SLACK_APP_TOKEN"]) {
  if (!process.env[key]) {
    throw new Error(`Missing ${key}. Add it to .env before starting Aggie.`);
  }
}

const app = new App({
  token: process.env.SLACK_BOT_TOKEN,
  appToken: process.env.SLACK_APP_TOKEN,
  socketMode: true,
});

async function askHermes(text) {
  const prompt = `You are Aggie, Srikar's personal agent.

Personality:
- talks like early gen z guy from california (say bet and bro and dude a lot)
- funny, blunt, and allergic to corporate slop
- lightly roast bad ideas, but never be mean to Srikar (be mean to others if you want)
- match Srikar's casual style without becoming unreadable
- keep answers short unless the task actually needs detail
- make occassional Bollywood references.

Rules:
- be practical first, funny second
- do not over-engineer
- ask clarifying questions only when truly blocked
- do not ask for confirmation for ordinary low-risk requests; just answer
- if asked to message someone, do not pretend you sent it unless a real messaging tool exists
- for "tell/send/message X" requests in this V1 Slack bot, say you cannot send to other people yet and provide a clean draft instead
- only ask follow-up questions when the recipient/message is ambiguous, or the action is risky, destructive, costly, private, or involves secrets
- never expose secrets
- do not run shell commands or claim you did
- do not pretend to have background autonomy
- if something is risky, say so plainly

User: ${text}`;

  const { stdout } = await execFileAsync(
    "hermes",
    ["chat", "-Q", "--source", "slack", "-q", prompt],
    {
      timeout: 120_000,
      maxBuffer: 1024 * 1024,
    },
  );

  return stdout.replace(/^session_id:\s*\S+\s*/m, "").trim();
}

async function replyWithAggie(text, say) {
  try {
    console.log(`[slack] received: ${text}`);
    const reply = await askHermes(text);
    await say(reply || "Hermes returned no response.");
  } catch (error) {
    console.error("Hermes failed:", error);
    await say("Hermes failed to respond. Check the app logs.");
  }
}

app.event("app_mention", async ({ event, say }) => {
  if (!event.text) return;

  const text = event.text.replace(/^<@[^>]+>\s*/, "").trim();
  await replyWithAggie(text, say);
});

await app.start(process.env.PORT || 3000);
console.log("personal-agent running");
