import ErrorScreen from '@/components/ErrorScreen';

export const metadata = { title: 'Page not found', robots: { index: false } };

/** Branded 404 for a bad URL or notFound() (#116). */
export default function NotFound() {
  return (
    <ErrorScreen
      code="Error 404"
      title="We can't find that page"
      message="The link may be old or mistyped. Search for the page below, go to the home page, or contact us and tell us what you were looking for."
    />
  );
}
