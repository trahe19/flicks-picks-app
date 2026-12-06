interface InviteEmailOptions {
  guildName: string;
  invitedName?: string;
  inviteUrl: string;
}

function esc(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function buildInviteEmail({ guildName, invitedName, inviteUrl }: InviteEmailOptions): string {
  const greeting = invitedName ? `Hi ${esc(invitedName)},` : "Hi there,";
  const year = new Date().getFullYear();

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>You're invited to Flicks Picks</title>
</head>
<body style="margin:0;padding:0;background:#09090b;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" role="presentation" style="padding:48px 16px;">
    <tr>
      <td align="center">
        <table width="560" cellpadding="0" cellspacing="0" role="presentation"
          style="background:#18181b;border:1px solid #27272a;border-radius:16px;overflow:hidden;max-width:560px;width:100%;">

          <!-- Header gradient band -->
          <tr>
            <td style="background:linear-gradient(135deg,#7c3aed 0%,#4f46e5 100%);padding:36px 40px 32px;">
              <p style="margin:0 0 6px;font-size:11px;font-weight:700;letter-spacing:0.14em;text-transform:uppercase;color:rgba(255,255,255,0.55);">
                Flicks Picks
              </p>
              <h1 style="margin:0;font-size:22px;font-weight:700;color:#ffffff;line-height:1.35;">
                You've been invited to join<br />
                <span style="color:rgba(255,255,255,0.9);">${esc(guildName)}</span>
              </h1>
            </td>
          </tr>

          <!-- Body -->
          <tr>
            <td style="padding:36px 40px 28px;">
              <p style="margin:0 0 16px;font-size:15px;color:#a1a1aa;line-height:1.65;">
                ${greeting}
              </p>
              <p style="margin:0 0 28px;font-size:15px;color:#a1a1aa;line-height:1.65;">
                You've been invited to <strong style="color:#e4e4e7;">${esc(guildName)}</strong> — a fantasy film
                league where critics compete to build the best roster of movies each season. Draft films,
                score points on box office, awards, and ratings, and climb the standings.
              </p>

              <!-- CTA button -->
              <table cellpadding="0" cellspacing="0" role="presentation" style="margin-bottom:28px;">
                <tr>
                  <td style="background:#7c3aed;border-radius:10px;">
                    <a href="${inviteUrl}"
                      style="display:inline-block;padding:14px 32px;font-size:15px;font-weight:600;color:#ffffff;text-decoration:none;letter-spacing:0.01em;">
                      Accept Invitation &rarr;
                    </a>
                  </td>
                </tr>
              </table>

              <!-- Fallback link -->
              <p style="margin:0 0 6px;font-size:12px;color:#52525b;">
                Button not working? Copy this link:
              </p>
              <p style="margin:0;font-size:12px;color:#7c3aed;word-break:break-all;">
                <a href="${inviteUrl}" style="color:#7c3aed;text-decoration:none;">${inviteUrl}</a>
              </p>
            </td>
          </tr>

          <!-- Divider -->
          <tr>
            <td style="padding:0 40px;">
              <hr style="border:none;border-top:1px solid #27272a;margin:0;" />
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td style="padding:20px 40px 28px;">
              <p style="margin:0 0 4px;font-size:12px;color:#3f3f46;line-height:1.6;">
                This invitation expires in 14 days. If you weren't expecting this email, you can safely ignore it.
              </p>
              <p style="margin:0;font-size:12px;color:#3f3f46;">&copy; ${year} Flicks Picks</p>
            </td>
          </tr>

        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}
