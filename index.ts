import { serve, file } from "bun";
import { randomUUID } from "crypto";

const PORT = parseInt(process.env.PORT || "3000");
const API_BASE = process.env.API_BASE || "https://bounty.owockibot.xyz";
const RESEND_API_KEY = process.env.RESEND_API_KEY || "";
const FROM_EMAIL = process.env.FROM_EMAIL || "bounties@yourdomain.com";
const APP_URL = process.env.APP_URL || "http://localhost:3000";
const SUBSCRIBERS_FILE = process.env.SUBSCRIBERS_FILE || "./subscribers.json";
const DIGEST_INTERVAL = process.env.DIGEST_INTERVAL || "daily"; // "daily" or "weekly"

interface Subscriber {
  id: string;
  email: string;
  tags: string[];
  frequency: "daily" | "weekly";
  subscribedAt: string;
  lastDigestAt: string | null;
  unsubscribeToken: string;
}

interface Bounty {
  id: number;
  title: string;
  reward: number;
  status: string;
  tags: string[];
  created_at: string;
  url?: string;
}

// --- Subscriber Storage ---

async function loadSubscribers(): Promise<Subscriber[]> {
  try {
    const f = file(SUBSCRIBERS_FILE);
    if (await f.exists()) {
      return JSON.parse(await f.text());
    }
  } catch {}
  return [];
}

async function saveSubscribers(subs: Subscriber[]): Promise<void> {
  await Bun.write(SUBSCRIBERS_FILE, JSON.stringify(subs, null, 2));
}

// --- Bounty Fetching ---

async function fetchBounties(): Promise<Bounty[]> {
  try {
    const res = await fetch(`${API_BASE}/bounties`);
    if (!res.ok) return [];
    const data = await res.json();
    return Array.isArray(data) ? data : data.bounties || [];
  } catch {
    return [];
  }
}

async function fetchStats(): Promise<any> {
  try {
    const res = await fetch(`${API_BASE}/stats`);
    if (!res.ok) return {};
    return await res.json();
  } catch {
    return {};
  }
}

function getNewBounties(bounties: Bounty[], since: Date): Bounty[] {
  return bounties.filter((b) => {
    const created = new Date(b.created_at);
    return created >= since && (b.status === "open" || b.status === "available");
  });
}

function matchesTags(bounty: Bounty, tags: string[]): boolean {
  if (!tags || tags.length === 0) return true;
  const bountyTags = (bounty.tags || []).map((t) => t.toLowerCase());
  return tags.some((t) => bountyTags.includes(t.toLowerCase()));
}

// --- Email Template ---

function buildDigestHTML(
  bounties: Bounty[],
  stats: any,
  subscriber: Subscriber
): string {
  const bountyRows = bounties
    .map(
      (b) => `
    <tr>
      <td style="padding: 14px 16px; border-bottom: 1px solid #2A2A40;">
        <div style="font-weight: 600; color: #E8E8F0; font-size: 15px; margin-bottom: 4px;">
          ${escapeHtml(b.title)}
        </div>
        <div style="display: flex; gap: 8px; align-items: center;">
          <span style="background: #00B894; color: white; padding: 2px 8px; border-radius: 10px; font-size: 12px; font-weight: 600;">
            $${b.reward} USDC
          </span>
          ${(b.tags || [])
            .slice(0, 3)
            .map(
              (t) =>
                `<span style="background: rgba(108,92,231,0.2); color: #A29BFE; padding: 2px 8px; border-radius: 10px; font-size: 12px;">${escapeHtml(t)}</span>`
            )
            .join("")}
        </div>
      </td>
      <td style="padding: 14px 16px; border-bottom: 1px solid #2A2A40; text-align: right; vertical-align: middle;">
        <a href="https://bounty.owockibot.xyz" style="color: #6C5CE7; text-decoration: none; font-weight: 600; font-size: 14px;">
          View &rarr;
        </a>
      </td>
    </tr>`
    )
    .join("");

  const totalPaid = stats.totalUSDCPaid || stats.total_paid || 0;
  const totalBounties = stats.totalBounties || stats.total || 0;
  const activeBounties = stats.activeBounties || stats.active || 0;

  return `<!DOCTYPE html>
<html>
<head><meta charset="UTF-8"></head>
<body style="margin: 0; padding: 0; background: #0F0F1A; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;">
<div style="max-width: 600px; margin: 0 auto; padding: 20px;">

  <!-- Header -->
  <div style="text-align: center; padding: 32px 0 24px;">
    <h1 style="color: #E8E8F0; font-size: 24px; margin: 0 0 8px;">AI Bounty Board Digest</h1>
    <p style="color: #9090A8; font-size: 14px; margin: 0;">
      ${bounties.length} new bounties since your last digest
    </p>
  </div>

  <!-- Stats Summary -->
  <div style="background: #1A1A2E; border: 1px solid #2A2A40; border-radius: 12px; padding: 20px; margin-bottom: 20px;">
    <table width="100%" cellpadding="0" cellspacing="0">
      <tr>
        <td style="text-align: center; padding: 8px;">
          <div style="font-size: 24px; font-weight: 700; color: #00B894;">$${totalPaid.toLocaleString()}</div>
          <div style="font-size: 12px; color: #9090A8;">Total Paid</div>
        </td>
        <td style="text-align: center; padding: 8px;">
          <div style="font-size: 24px; font-weight: 700; color: #6C5CE7;">${totalBounties}</div>
          <div style="font-size: 12px; color: #9090A8;">Total Bounties</div>
        </td>
        <td style="text-align: center; padding: 8px;">
          <div style="font-size: 24px; font-weight: 700; color: #FDCB6E;">${activeBounties}</div>
          <div style="font-size: 12px; color: #9090A8;">Active Now</div>
        </td>
      </tr>
    </table>
  </div>

  <!-- Bounty List -->
  <div style="background: #1A1A2E; border: 1px solid #2A2A40; border-radius: 12px; overflow: hidden; margin-bottom: 20px;">
    <div style="padding: 16px; border-bottom: 1px solid #2A2A40;">
      <h2 style="color: #E8E8F0; font-size: 16px; margin: 0;">New Bounties</h2>
    </div>
    <table width="100%" cellpadding="0" cellspacing="0">
      ${bountyRows || '<tr><td style="padding: 20px; text-align: center; color: #9090A8;">No new bounties matching your filters</td></tr>'}
    </table>
  </div>

  <!-- CTA -->
  <div style="text-align: center; padding: 16px 0;">
    <a href="https://bounty.owockibot.xyz" style="display: inline-block; background: linear-gradient(135deg, #6C5CE7, #5A4BD1); color: white; padding: 14px 32px; border-radius: 10px; text-decoration: none; font-weight: 700; font-size: 15px;">
      View All Bounties
    </a>
  </div>

  <!-- Footer -->
  <div style="text-align: center; padding: 24px 0 16px; border-top: 1px solid #2A2A40; margin-top: 16px;">
    <p style="color: #9090A8; font-size: 12px; margin: 0 0 8px;">
      You're receiving this because you subscribed to bounty alerts.
    </p>
    <a href="${APP_URL}/unsubscribe?token=${subscriber.unsubscribeToken}" style="color: #E17055; text-decoration: underline; font-size: 12px;">
      Unsubscribe
    </a>
    ${subscriber.tags.length > 0 ? `<p style="color: #9090A8; font-size: 11px; margin-top: 8px;">Filtering: ${subscriber.tags.join(", ")}</p>` : ""}
  </div>

</div>
</body>
</html>`;
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

// --- Email Sending via Resend ---

async function sendEmail(to: string, subject: string, html: string): Promise<boolean> {
  if (!RESEND_API_KEY) {
    console.log(`[DRY RUN] Would send to ${to}: ${subject}`);
    return true;
  }

  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${RESEND_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: FROM_EMAIL,
        to: [to],
        subject,
        html,
      }),
    });
    if (!res.ok) {
      const err = await res.text();
      console.error(`Failed to send to ${to}: ${err}`);
      return false;
    }
    console.log(`Sent digest to ${to}`);
    return true;
  } catch (err) {
    console.error(`Error sending to ${to}:`, err);
    return false;
  }
}

// --- Digest Runner ---

async function sendDigests(): Promise<{ sent: number; failed: number }> {
  const subscribers = await loadSubscribers();
  const bounties = await fetchBounties();
  const stats = await fetchStats();

  let sent = 0;
  let failed = 0;

  for (const sub of subscribers) {
    const since = sub.lastDigestAt ? new Date(sub.lastDigestAt) : new Date(Date.now() - 24 * 60 * 60 * 1000);
    const newBounties = getNewBounties(bounties, since).filter((b) => matchesTags(b, sub.tags));

    if (newBounties.length === 0 && sub.lastDigestAt) continue;

    const html = buildDigestHTML(newBounties, stats, sub);
    const subject = `${newBounties.length} New Bounties on the AI Bounty Board`;
    const success = await sendEmail(sub.email, subject, html);

    if (success) {
      sub.lastDigestAt = new Date().toISOString();
      sent++;
    } else {
      failed++;
    }
  }

  await saveSubscribers(subscribers);
  return { sent, failed };
}

// --- HTTP Server ---

serve({
  port: PORT,
  hostname: "0.0.0.0",
  async fetch(req) {
    const url = new URL(req.url);
    const headers = {
      "Content-Type": "application/json",
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
    };

    if (req.method === "OPTIONS") {
      return new Response(null, { status: 204, headers });
    }

    // POST /subscribe
    if (url.pathname === "/subscribe" && req.method === "POST") {
      try {
        const body = await req.json();
        const { email, tags, frequency } = body;

        if (!email || !email.includes("@")) {
          return new Response(JSON.stringify({ error: "Valid email required" }), {
            status: 400,
            headers,
          });
        }

        const subscribers = await loadSubscribers();

        if (subscribers.find((s) => s.email.toLowerCase() === email.toLowerCase())) {
          return new Response(JSON.stringify({ error: "Email already subscribed" }), {
            status: 409,
            headers,
          });
        }

        const subscriber: Subscriber = {
          id: randomUUID(),
          email: email.toLowerCase().trim(),
          tags: Array.isArray(tags) ? tags : [],
          frequency: frequency === "weekly" ? "weekly" : "daily",
          subscribedAt: new Date().toISOString(),
          lastDigestAt: null,
          unsubscribeToken: randomUUID(),
        };

        subscribers.push(subscriber);
        await saveSubscribers(subscribers);

        return new Response(
          JSON.stringify({
            message: "Subscribed successfully",
            id: subscriber.id,
            frequency: subscriber.frequency,
            tags: subscriber.tags,
          }),
          { status: 201, headers }
        );
      } catch (err) {
        return new Response(JSON.stringify({ error: "Invalid request body" }), {
          status: 400,
          headers,
        });
      }
    }

    // POST /unsubscribe
    if (url.pathname === "/unsubscribe" && req.method === "POST") {
      try {
        const body = await req.json();
        const { email } = body;

        if (!email) {
          return new Response(JSON.stringify({ error: "Email required" }), {
            status: 400,
            headers,
          });
        }

        const subscribers = await loadSubscribers();
        const idx = subscribers.findIndex((s) => s.email.toLowerCase() === email.toLowerCase());

        if (idx === -1) {
          return new Response(JSON.stringify({ error: "Email not found" }), {
            status: 404,
            headers,
          });
        }

        subscribers.splice(idx, 1);
        await saveSubscribers(subscribers);

        return new Response(JSON.stringify({ message: "Unsubscribed successfully" }), { headers });
      } catch {
        return new Response(JSON.stringify({ error: "Invalid request body" }), {
          status: 400,
          headers,
        });
      }
    }

    // GET /unsubscribe?token=... (link from email)
    if (url.pathname === "/unsubscribe" && req.method === "GET") {
      const token = url.searchParams.get("token");
      if (!token) {
        return new Response("Missing token", { status: 400 });
      }

      const subscribers = await loadSubscribers();
      const idx = subscribers.findIndex((s) => s.unsubscribeToken === token);

      if (idx === -1) {
        return new Response(
          `<html><body style="background:#0F0F1A;color:#E8E8F0;font-family:sans-serif;display:flex;align-items:center;justify-content:center;height:100vh;"><div style="text-align:center"><h2>Link Expired</h2><p>This unsubscribe link is no longer valid.</p></div></body></html>`,
          { headers: { "Content-Type": "text/html" } }
        );
      }

      subscribers.splice(idx, 1);
      await saveSubscribers(subscribers);

      return new Response(
        `<html><body style="background:#0F0F1A;color:#E8E8F0;font-family:sans-serif;display:flex;align-items:center;justify-content:center;height:100vh;"><div style="text-align:center"><h2>Unsubscribed</h2><p>You've been removed from bounty alerts.</p><a href="https://bounty.owockibot.xyz" style="color:#6C5CE7;">Visit Bounty Board</a></div></body></html>`,
        { headers: { "Content-Type": "text/html" } }
      );
    }

    // GET /subscribers
    if (url.pathname === "/subscribers" && req.method === "GET") {
      const subscribers = await loadSubscribers();
      return new Response(
        JSON.stringify({
          count: subscribers.length,
          subscribers: subscribers.map((s) => ({
            id: s.id,
            email: s.email,
            tags: s.tags,
            frequency: s.frequency,
            subscribedAt: s.subscribedAt,
          })),
        }),
        { headers }
      );
    }

    // POST /send-digest (manually trigger)
    if (url.pathname === "/send-digest" && req.method === "POST") {
      const result = await sendDigests();
      return new Response(JSON.stringify({ message: "Digest sent", ...result }), { headers });
    }

    // GET / - info page
    if (url.pathname === "/") {
      return new Response(
        JSON.stringify({
          service: "Bounty Email Alerts",
          endpoints: {
            "POST /subscribe": "Subscribe with { email, tags?, frequency? }",
            "POST /unsubscribe": "Unsubscribe with { email }",
            "GET /subscribers": "List all subscribers",
            "POST /send-digest": "Manually trigger digest emails",
            "GET /unsubscribe?token=...": "Unsubscribe via email link",
          },
        }),
        { headers }
      );
    }

    return new Response(JSON.stringify({ error: "Not found" }), { status: 404, headers });
  },
});

// --- Scheduled Digest ---
const DIGEST_INTERVAL_MS =
  DIGEST_INTERVAL === "weekly" ? 7 * 24 * 60 * 60 * 1000 : 24 * 60 * 60 * 1000;

setInterval(async () => {
  console.log(`Running scheduled ${DIGEST_INTERVAL} digest...`);
  const result = await sendDigests();
  console.log(`Digest complete: ${result.sent} sent, ${result.failed} failed`);
}, DIGEST_INTERVAL_MS);

console.log(`Bounty Email Alerts running on http://localhost:${PORT}`);
console.log(`Digest frequency: ${DIGEST_INTERVAL}`);
console.log(`Resend API: ${RESEND_API_KEY ? "configured" : "DRY RUN mode (no API key)"}`);
