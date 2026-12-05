import { requireAdminPage } from '@/lib/admin-page';
import Shell from '@/components/shell/Shell';

// Checked on the server for every admin page: non-admins never see the panel, not even briefly.
// (The middleware already sends signed-out visitors to /login with a callbackUrl.)
export default async function AdminLayout({ children }: { children: React.ReactNode }) {
    const me = await requireAdminPage();
    return <Shell me={me}>{children}</Shell>;
}
