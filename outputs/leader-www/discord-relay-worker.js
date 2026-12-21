// Cloudflare Worker relay: Google Apps Script -> Worker -> Discord Webhook
// Required Secrets (Workers & Pages -> Settings -> Variables and Secrets):
//   - DISCORD_WEBHOOK_URL: webhook for #codziennik (default)
//   - DISCORD_WEBHOOK_IMPORTANT_URL: webhook for #najważniejsze-info (optional, required for channel="important")
//   - RELAY_SECRET: long random shared secret matching FORGE_LEADER_DISCORD_RELAY_SECRET in GAS

function timingSafeEqual(a, b) {
  if (typeof a !== "string" || typeof b !== "string") return false;
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

function jsonResponse(body, status) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8" },
  });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (request.method !== "POST" || url.pathname !== "/send") {
      return jsonResponse({ error: "Not Found" }, 404);
    }

    const expectedSecret = String(env.RELAY_SECRET || "").trim();
    const providedSecret = String(request.headers.get("X-Relay-Secret") || "").trim();
    if (!expectedSecret || !timingSafeEqual(providedSecret, expectedSecret)) {
      return jsonResponse({ error: "Unauthorized" }, 401);
    }

    let payload;
    try {
      payload = await request.json();
    } catch (_) {
      return jsonResponse({ error: "Invalid JSON body" }, 400);
    }
    if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
      return jsonResponse({ error: "Payload must be a JSON object" }, 400);
    }

    const channel = payload.channel === "important" ? "important" : "codziennik";
    const { channel: _ignoredChannel, ...discordPayload } = payload;

    const rawWebhook = channel === "important"
      ? env.DISCORD_WEBHOOK_IMPORTANT_URL
      : env.DISCORD_WEBHOOK_URL;
    const webhookUrl = String(rawWebhook || "").trim();
    if (!/^https:\/\/(discord|discordapp)\.com\/api\/webhooks\/\d+\/[A-Za-z0-9._-]+$/.test(webhookUrl)) {
      return jsonResponse({
        error: channel === "important"
          ? "Important channel webhook is not configured"
          : "Relay webhook is not configured",
      }, 500);
    }

    // Force safe mentions even if caller omits allowed_mentions.
    const forwardPayload = {
      ...discordPayload,
      allowed_mentions: discordPayload.allowed_mentions || { parse: ["users"] },
    };
    const discordUrl = webhookUrl + (webhookUrl.includes("?") ? "&" : "?") + "wait=true";

    const resp = await fetch(discordUrl, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(forwardPayload),
    });

    if (resp.status === 429) {
      const retryAfter = resp.headers.get("Retry-After") || resp.headers.get("X-RateLimit-Reset-After");
      let bodyRetry = null;
      try {
        const data = await resp.json();
        if (data && typeof data.retry_after === "number") bodyRetry = data.retry_after;
      } catch (_) {}
      const out = { error: "Rate limited by Discord" };
      if (bodyRetry !== null) out.retry_after = bodyRetry;
      const headers = { "content-type": "application/json; charset=utf-8" };
      if (retryAfter) headers["Retry-After"] = retryAfter;
      return new Response(JSON.stringify(out), { status: 429, headers });
    }

    if (!resp.ok) {
      return jsonResponse({ error: "Discord rejected request", status: resp.status }, resp.status);
    }

    let messageId = "";
    try {
      const data = await resp.json();
      if (data && typeof data.id === "string") messageId = data.id;
    } catch (_) {}

    return jsonResponse({ ok: true, status: resp.status, id: messageId }, 200);
  },
};
