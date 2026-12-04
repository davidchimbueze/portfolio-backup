export async function sendBackupFailureAlert(
  projectFullName: string,
  errorMessage: string
): Promise<void> {
  const apiKey = process.env.RESEND_API_KEY;
  const to = process.env.ALERT_EMAIL_TO;
  const from = process.env.ALERT_EMAIL_FROM ?? 'Portfolio Backup <onboarding@resend.dev>';
  if (!apiKey || !to) return;

  try {
    await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from,
        to: [to],
        subject: `[Backup Failed] ${projectFullName}`,
        text: `Backup failed for ${projectFullName}.\n\nError:\n${errorMessage}\n\nCheck your Admin Studio dashboard for details.`,
      }),
    });
  } catch (err) {
    console.error('[alerts] Failed to send email alert:', err);
  }
}
