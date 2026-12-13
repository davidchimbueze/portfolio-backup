import { redirect } from 'next/navigation';

export default function SiteSettingsIndexPage() {
  redirect('/admin/site/profile');
}
