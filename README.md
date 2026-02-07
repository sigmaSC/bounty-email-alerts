# Bounty Email Alerts

Email notification service that sends daily or weekly digests of new bounties from the [AI Bounty Board](https://bounty.owockibot.xyz).

## Features

- **Daily/weekly digests** of new bounties to subscribers
- **Tag filtering** so users only get bounties they care about
- **HTML formatted emails** with bounty title, reward, tags, and direct links
- **Summary stats** in each email (total paid, active bounties, etc.)
- **Unsubscribe link** in every email for one-click removal
- **Resend integration** for reliable email delivery (free tier: 3,000 emails/month)
- **JSON file storage** for subscriber data
- **REST API** for managing subscriptions

## Quick Start

```bash
# Install Bun
curl -fsSL https://bun.sh/install | bash

# Install dependencies
bun install

# Copy env file and configure
cp .env.example .env
# Edit .env with your Resend API key

# Start the server
bun run start
```

Without a Resend API key, the server runs in **dry run mode** and logs emails to the console instead of sending them.

## API Endpoints

### Subscribe

```bash
curl -X POST http://localhost:3000/subscribe \
  -H "Content-Type: application/json" \
  -d '{
    "email": "hunter@example.com",
    "tags": ["typescript", "api", "frontend"],
    "frequency": "daily"
  }'
```

**Parameters:**
- `email` (required): Subscriber email address
- `tags` (optional): Array of tag filters (only bounties matching these tags are included)
- `frequency` (optional): `"daily"` (default) or `"weekly"`

### Unsubscribe

```bash
curl -X POST http://localhost:3000/unsubscribe \
  -H "Content-Type: application/json" \
  -d '{"email": "hunter@example.com"}'
```

### List Subscribers

```bash
curl http://localhost:3000/subscribers
```

### Manually Trigger Digest

```bash
curl -X POST http://localhost:3000/send-digest
```

## Email Provider Setup (Resend)

1. Sign up at [resend.com](https://resend.com) (free tier: 3,000 emails/month)
2. Verify your sending domain or use their test domain
3. Create an API key
4. Set `RESEND_API_KEY` in your `.env` file

### Alternative Providers

To use **SendGrid** or **Mailgun** instead, replace the `sendEmail()` function in `index.ts` with the appropriate API call. The email HTML template works with any provider.

## Environment Variables

| Variable | Default | Description |
|----------|---------|-------------|
| `RESEND_API_KEY` | _(none)_ | Resend API key (dry run if empty) |
| `FROM_EMAIL` | `bounties@yourdomain.com` | Sender email address |
| `APP_URL` | `http://localhost:3000` | Public URL for unsubscribe links |
| `PORT` | `3000` | Server port |
| `API_BASE` | `https://bounty.owockibot.xyz/api` | Bounty board API |
| `DIGEST_INTERVAL` | `daily` | `"daily"` or `"weekly"` |
| `SUBSCRIBERS_FILE` | `./subscribers.json` | Path to subscriber data file |

## License

MIT
