import { permanentRedirect } from 'next/navigation';
import { MANAGED_SECURITY_COMPARE } from '@/content/packages';

// The package portfolio lives at Services > Managed Security > Compare (#183).
export default function OldPackagesPage() {
  permanentRedirect(MANAGED_SECURITY_COMPARE);
}
