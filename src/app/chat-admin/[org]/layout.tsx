import { Container } from '@/components';
import { SUSPENDED_NOTICE } from '@/modules/chat';
import { member, orgPath } from '../member';

// A suspended organization (#105) sees why nothing can be changed, on every page.
export default async function OrgLayout({ children, params }: { children: React.ReactNode; params: Promise<{ org: string }> }) {
  const { org } = await params;
  const { ctx } = await member(org, orgPath(org));
  return (
    <>
      {ctx.suspended && (
        <div className="border-b border-amber-300 bg-amber-50">
          <Container className="py-3">
            <p role="alert" className="text-sm text-amber-900">
              <strong>Suspended.</strong> {SUSPENDED_NOTICE}
            </p>
          </Container>
        </div>
      )}
      {children}
    </>
  );
}
