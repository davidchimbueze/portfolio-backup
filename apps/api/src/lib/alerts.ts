async function sendAlert(subject: string, text: string): Promise<void> {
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
      body: JSON.stringify({ from, to: [to], subject, text }),
    });
  } catch (err) {
    console.error('[alerts] Failed to send email alert:', err);
  }
}

export async function sendBackupFailureAlert(
  projectFullName: string,
  errorMessage: string
): Promise<void> {
  await sendAlert(
    `[Backup Failed] ${projectFullName}`,
    `Backup failed for ${projectFullName}.\n\nError:\n${errorMessage}\n\nCheck your Admin Studio dashboard for details.`
  );
}

/** Tells the owner that a monthly offsite export did not complete. */
export async function sendExportFailureAlert(errorMessage: string): Promise<void> {
  await sendAlert(
    '[Offsite Export Failed] Portfolio backups',
    `The monthly encrypted export to Google Drive did not complete.\n\n${errorMessage}\n\nThe database and object store still hold the normal snapshots. Retry from the API host with:\n  npm run restore:export --workspace=apps/api`
  );
}
